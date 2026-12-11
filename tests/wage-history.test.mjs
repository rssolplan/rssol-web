import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { transformSync } from '../node_modules/esbuild/lib/main.js';
import { screenRuntime } from './helpers/screen-runtime.mjs';
import { createWageHistoryClient, wageHistoryDraft } from '../src/services/wageHistoryClient.js';
import * as planDraft from '../src/services/schedulePlanDraft.js';

const scope = { userId: 3, storeId: 7, position: 'OWNER' }, uuid = '00000000-0000-4000-8000-000000000001';
const digest = body => createHash('sha256').update(JSON.stringify(body)).digest('hex');
const failure = status => Object.assign(Error('server failure'), { response: { status, data: {} } });
const receipt = () => ({ operationId: uuid, storeId: 7, memberId: 101, rateId: 9, revision: 1, effectiveFrom: '2026-12-15', hourlyWage: 12000 });
const body = () => ({ expectedStoreId: 7, expectedRevision: 0, effectiveFrom: '2026-12-15', hourlyWage: 12000 });
function fixture(api) {
  const values = new Map(), storage = { getItem: key => values.get(key) || null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) };
  return { values, storage, client: createWageHistoryClient({ api, storage, createId: () => uuid, hashBody: async value => digest(value) }) };
}

test('wage history requires explicit valid effective date and integer amount without choosing a minimum wage', () => {
  for (const date of ['', '2026-02-30']) assert.throws(() => wageHistoryDraft(date, 12000), /시작일/);
  for (const amount of ['', 0, '1.2']) assert.throws(() => wageHistoryDraft('2026-12-15', amount), /정수/);
  assert.deepEqual(wageHistoryDraft('2026-12-15', '12000'), { effectiveFrom: '2026-12-15', hourlyWage: 12000 });
});

test('lost wage registration response recovers with GET and retains only scope IDs/hash while uncertain', async () => {
  let saved = null, posts = 0;
  const f = fixture({ async post() { posts++; throw Error('connection lost'); }, async get() { if (saved) return { data: saved }; throw failure(404); } });
  await assert.rejects(f.client.submit(scope, 101, body()), /아직 확인/); assert.equal(posts, 1);
  const stored = [...f.values.values()][0]; assert.equal(stored.includes('12000'), false); assert.equal(stored.includes('2026-12-15'), false);
  saved = receipt(); assert.equal((await f.client.recover(scope, 101)).rateId, 9); assert.equal(posts, 1); assert.equal(f.values.size, 0);
});

test('wage scope/body changes cannot repurpose unknown registration and 403 definite failure permits another input', async () => {
  let status = 500, posts = 0;
  const f = fixture({ async get() { throw failure(404); }, async post() { posts++; throw failure(status); } });
  await assert.rejects(f.client.submit(scope, 101, body()), /아직 확인/);
  await assert.rejects(f.client.submit(scope, 101, { ...body(), hourlyWage: 13000 }), /내용이 다릅니다/); assert.equal(posts, 1);
  assert.equal(f.client.pending({ ...scope, userId: 4 }, 101), null); assert.equal(f.client.pending({ ...scope, storeId: 8 }, 101), null); assert.equal(f.client.pending(scope, 102), null);
  status = 403; await assert.rejects(f.client.submit(scope, 101, body()), /server failure/); assert.equal(f.client.pending(scope, 101), null);
  await assert.rejects(f.client.submit({ ...scope, position: 'STAFF' }, 101, body()), /점주 권한/);
});

function screen({ owner = true } = {}) {
  const s = screenRuntime(), calls = [], store = { history: { storeId: 7, memberId: 101, userId: 11, name: '직원 A', revision: 0, rates: [] }, receipt: null };
  const current = owner ? scope : { userId: 11, storeId: 7, position: 'STAFF' };
  const api = {
    async get(path, config) { calls.push(['GET', path, config]); if (path.includes('/operations/')) { if (store.receipt) return { data: store.receipt }; throw failure(404); } return { data: store.history }; },
    async post(path, payload) { calls.push(['POST', path, payload]); store.receipt = receipt(); store.history = { ...store.history, revision: 1, rates: [{ id: 9, effectiveFrom: payload.effectiveFrom, hourlyWage: payload.hourlyWage }] }; return { data: store.receipt }; },
  };
  const f = fixture(api), code = transformSync(fs.readFileSync(new URL('../src/components/payroll/WageHistoryEditor.jsx', import.meta.url), 'utf8'), { loader: 'jsx', format: 'cjs', jsx: 'automatic' }).code;
  const component = s.load(code, { '../../services/WageHistoryService.js': { wageHistoryClient: f.client }, '../../services/session.js': { getSessionVersion: () => 0 }, '../../services/schedulePlanDraft.js': planDraft });
  s.start(() => component({ scope: current, memberId: 101, blocked: false })); return { ...s, calls, store, ...f };
}

test('actual owner form requires an entered date/wage and guards double submit before showing fresh server history', async () => {
  const s = screen(); await s.flush(); assert.equal(s.input('시간당 시급(원)').props.value, '');
  await s.button('새 적용일 시급 등록').props.onClick(); await s.flush(); assert.equal(s.calls.filter(c => c[0] === 'POST').length, 0);
  s.change('시급 적용 시작일', '2026-12-15'); s.change('시간당 시급(원)', '12000'); const action = s.button('새 적용일 시급 등록').props.onClick;
  await Promise.all([action(), action()]); await s.flush(); const post = s.calls.find(c => c[0] === 'POST');
  assert.equal(s.calls.filter(c => c[0] === 'POST').length, 1); assert.equal(post[2].expectedRevision, 0); assert.equal(post[2].expectedStoreId, 7); assert.equal(post[2].operationId, uuid);
  assert.ok(s.hasText('2026-12-15')); assert.ok(s.hasText('12,000')); assert.equal(s.values.size, 0);
});

test('actual staff history only reads own server endpoint and has no wage-write controls', async () => {
  const s = screen({ owner: false }); await s.flush(); assert.equal(s.hasButton('새 적용일 시급 등록'), false);
  assert.equal(s.calls[0][1], 'payroll/wage-history/me'); assert.equal(s.calls[0][2].params.expectedStoreId, 7); assert.equal(s.calls.some(c => c[0] === 'POST'), false);
});
