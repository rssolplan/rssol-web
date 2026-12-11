import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createShiftChangeClient, createShiftChangeOutbox } from '../src/services/shiftChangeClient.js';
import { buildShiftChangeDraft, notificationRoute, shiftRangeLabel, shiftInstantLabel } from '../src/services/shiftChangeDraft.js';

const scope = { userId: 3, storeId: 7, position: 'STAFF' }, uuid = '00000000-0000-4000-8000-000000000001';
const hash = body => createHash('sha256').update(JSON.stringify(body)).digest('hex');
const failure = (status, code) => Object.assign(Error('server failure'), { response: { status, data: { code } } });
const receipt = () => ({ operationId: uuid, changeId: 41, storeId: 7, action: 'ACCEPT', revision: 2, state: 'OPEN' });
const memory = () => { const values = new Map(); return { values, getItem: key => values.get(key) || null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) }; };
const factory = (api, storage = memory()) => { const outbox = createShiftChangeOutbox(storage); return { storage, outbox, client: createShiftChangeClient({ api, outbox, createId: () => uuid, hashBody: async body => hash(body) }) }; };

test('lost POST response recovers immutable receipt with GET, preserving one UUID and no duplicate POST', async () => {
  const calls = [];
  const { client, storage } = factory({ async post(path, body) { calls.push(['POST', path, body]); throw Error('disconnected'); }, async get(path) { calls.push(['GET', path]); return { data: receipt() }; } });
  const result = await client.submit(scope, 'change:41', 'shift-changes/41/respond', { expectedStoreId: 7, expectedRevision: 1, decision: 'ACCEPT' });
  assert.equal(result.revision, 2); assert.equal(calls.filter(c => c[0] === 'POST').length, 1); assert.equal(calls[0][2].operationId, uuid); assert.equal(storage.values.size, 0);
});

test('uncertain operation survives restart as IDs and hash only; scope and endpoint never cross', async () => {
  const storage = memory(), api = { async post() { throw Error('offline'); }, async get() { throw failure(404); } };
  const { client } = factory(api, storage), body = { expectedStoreId: 7, kind: 'SWAP', shiftId: 99, headcount: 1, reason: 'private reason' };
  await assert.rejects(client.submit(scope, 'create', 'shift-changes', body), /처리 결과/);
  const saved = [...storage.values.values()][0]; assert.equal(saved.includes('private'), false); assert.equal(saved.includes('shiftId'), false);
  let posts = 0; const recovered = factory({ get: api.get, async post() { posts++; } }, storage);
  await recovered.client.recover(scope, 'create'); assert.equal(posts, 0);
  await assert.rejects(recovered.client.submit(scope, 'create', 'shift-changes', { ...body, reason: 'different' }), /내용이 다릅니다/);
  assert.equal(recovered.client.pending({ ...scope, storeId: 8 }, 'create'), null);
  assert.equal(recovered.client.pending({ ...scope, userId: 4 }, 'create'), null);
  await assert.rejects(recovered.client.submit(scope, 'change:41', 'shift-changes/42/review', { expectedStoreId: 7 }), /대상/);
  await assert.rejects(recovered.client.submit(scope, 'create', 'shift-changes', { ...body, expectedStoreId: 8 }), /매장/);
  assert.equal(posts, 0);
});

test('operation ID conflict stays pending, definite revision rejection clears it, and storage failure blocks POST', async () => {
  let code = 'SHIFT_CHANGE_OPERATION_CONFLICT';
  const { client, outbox } = factory({ async get() { throw failure(404); }, async post() { throw failure(409, code); } });
  const body = { expectedStoreId: 7, expectedRevision: 1, decision: 'ACCEPT' };
  await assert.rejects(client.submit(scope, 'change:41', 'shift-changes/41/respond', body), /처리 결과/); assert.ok(outbox.read(scope, 'change:41'));
  code = 'SHIFT_CHANGE_REVISION_CHANGED'; await assert.rejects(client.submit(scope, 'change:41', 'shift-changes/41/respond', body), /server failure/); assert.equal(outbox.read(scope, 'change:41'), null);
  let posts = 0;
  const blocked = factory({ async post() { posts++; } }, { getItem: () => null, setItem() { throw Error('storage blocked'); } });
  await assert.rejects(blocked.client.submit(scope, 'create', 'shift-changes', { expectedStoreId: 7 }), /storage blocked/); assert.equal(posts, 0);
});

test('late hash/session change and wrong-target receipt do not complete or submit across context', async () => {
  let current = true, release, posts = 0;
  const storage = memory(), outbox = createShiftChangeOutbox(storage);
  const client = createShiftChangeClient({ outbox, createId: () => uuid, hashBody: () => new Promise(resolve => { release = () => resolve('a'.repeat(64)); }), api: { async post() { posts++; } } });
  const action = client.submit(scope, 'create', 'shift-changes', { expectedStoreId: 7 }, () => current); current = false; release(); await assert.rejects(action, /로그인 또는 매장/); assert.equal(posts, 0);
  outbox.save(scope, 'change:41', { operationId: uuid, hash: 'a'.repeat(64) });
  const wrong = createShiftChangeClient({ outbox, api: { async get() { return { data: { ...receipt(), changeId: 42 } }; } } });
  await assert.rejects(wrong.recover(scope, 'change:41'), /처리 결과/); assert.ok(outbox.read(scope, 'change:41'));
});

test('typed notification routes never infer action from text or conflate legacy and new ID namespaces', () => {
  assert.equal(notificationRoute({ storeId: 7, targetType: 'SCHEDULE_CHANGE', targetId: 41, message: '추가근무 대타' }, scope), '/employee/shift-changes?change=41');
  assert.equal(notificationRoute({ storeId: 7, targetType: 'SHIFT_SWAP_REQUEST', targetId: 41 }, scope), '/employee/shift-changes');
  assert.equal(notificationRoute({ storeId: 7, targetType: 'EXTRA_SHIFT_RESPONSE', targetId: 41 }, { ...scope, position: 'OWNER' }), '/owner/shift-changes');
  assert.equal(notificationRoute({ storeId: 7, targetType: 'SCHEDULE_PLAN', targetId: 41 }, scope), '/employee/schedule/modifying?plan=41');
  assert.equal(notificationRoute({ storeId: 8, targetType: 'SCHEDULE_CHANGE', targetId: 41 }, scope), null);
  assert.equal(notificationRoute({ storeId: 7, message: '대타', targetId: 41, url: 'https://untrusted.example/' }, scope), null);
});

test('draft requires explicit extra count and current eligible server shift; all absolute endpoints remain visible', () => {
  const context = { storeId: 7, shifts: [{ id: 99, name: 'A', canRequestExtra: true, canRequestSwap: false, startDatetime: '2026-12-14T23:00:00', endDatetime: '2026-12-15T00:00:00' }] };
  assert.throws(() => buildShiftChangeDraft(scope, context, { kind: 'EXTRA', shiftId: '99', headcount: '' }), /직접 입력/);
  assert.throws(() => buildShiftChangeDraft(scope, context, { kind: 'SWAP', shiftId: '99' }), /확정 근무/);
  assert.throws(() => buildShiftChangeDraft(scope, { ...context, storeId: 8 }, { kind: 'EXTRA', shiftId: '99', headcount: 1 }), /매장/);
  assert.equal(buildShiftChangeDraft(scope, context, { kind: 'EXTRA', shiftId: '99', headcount: '2' }).headcount, 2);
  assert.equal(shiftRangeLabel(context.shifts[0]), '2026-12-14 23:00 ~ 2026-12-15 00:00');
  assert.ok(shiftInstantLabel('2026-12-14T15:00:00Z').includes('한국시간'));
});
