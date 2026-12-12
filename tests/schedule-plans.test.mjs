import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { buildPlanAvailability, buildPlanSegments, validPlanDate, weeklyHoursToMinutes } from '../src/services/schedulePlanDraft.js';
import { createSchedulePlanClient, createSchedulePlanOutbox } from '../src/services/schedulePlanClient.js';

const scope = { userId: 3, storeId: 7 }, id = '00000000-0000-4000-8000-000000000001';
const hashBody = async body => createHash('sha256').update(JSON.stringify(body)).digest('hex');
const notFound = () => Object.assign(Error('missing'), { response: { status: 404 } });
function setup() {
  const values = new Map(), calls = [];
  const outbox = createSchedulePlanOutbox({ getItem: key => values.get(key) || null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) });
  const api = {
    async get(path) { calls.push(['GET', path]); throw notFound(); },
    async post(path, body) { calls.push(['POST', path, body]); return { data: path === 'schedule-plans' ? { id: 41, storeId: 7 } : { requestId: body.requestId, planId: 41, scheduleId: 5, workShiftIds: [11] } }; },
  };
  return { outbox, api, calls, values, client: createSchedulePlanClient({ api, outbox, hashBody, createId: () => id }) };
}

test('disjoint and overnight availability blocks retain exact dates, minutes, and the gap', () => {
  assert.deepEqual(buildPlanAvailability([
    { startDatetime: '2026-12-14T23:30', endDatetime: '2026-12-15T00:30' },
    { startDatetime: '2026-12-14T09:30', endDatetime: '2026-12-14T10:00' },
  ]), [
    { startDatetime: '2026-12-14T09:30:00', endDatetime: '2026-12-14T10:00:00' },
    { startDatetime: '2026-12-14T23:30:00', endDatetime: '2026-12-15T00:30:00' },
  ]);
  assert.deepEqual(buildPlanAvailability([]), []);
  assert.throws(() => buildPlanAvailability([{ startDatetime: '2026-12-14T23:30', endDatetime: '2026-12-14T00:30' }]), /종료/);
  assert.throws(() => buildPlanAvailability([{ startDatetime: '2026-12-14T09:00', endDatetime: '2026-12-14T11:00' }, { startDatetime: '2026-12-14T10:00', endDatetime: '2026-12-14T12:00' }]), /겹칩니다/);
});

test('calendar validation rejects rollover and offsets without introducing a browser timezone', () => {
  assert.equal(validPlanDate('2026-02-29'), false); assert.equal(validPlanDate('2028-02-29'), true);
  assert.equal(validPlanDate('2026-13-01'), false);
  assert.throws(() => buildPlanAvailability([{ startDatetime: '2026-12-14T09:00Z', endDatetime: '2026-12-14T10:00' }]), /시각/);
});

test('minimum staffing and weekly caps require explicit numbers; zero cap means no assignment', () => {
  assert.throws(() => buildPlanSegments([{ startTime: '02:00', endTime: '02:00:00', requiredStaff: '1' }]), /시작과 종료가 같을 수 없습니다/);
  assert.throws(() => buildPlanSegments([{ startTime: '09:00', endTime: '18:00', requiredStaff: '' }]), /필요 인원/);
  assert.deepEqual(buildPlanSegments([{ startTime: '22:00', endTime: '02:30', requiredStaff: '2' }]), [{ startTime: '22:00:00', endTime: '02:30:00', requiredStaff: 2 }]);
  assert.equal(buildPlanSegments([{ startTime: '09:00', endTime: '10:00', requiredStaff: '0' }, { startTime: '10:00', endTime: '11:00', requiredStaff: '1' }])[0].requiredStaff, 0);
  assert.throws(() => buildPlanSegments([{ startTime: '09:00', endTime: '10:00', requiredStaff: '0' }]), /한 개 이상/);
  assert.throws(() => weeklyHoursToMinutes(''), /상한/); assert.throws(() => weeklyHoursToMinutes('168.5'), /상한/);
  for (let minutes = 0; minutes <= 7 * 24 * 60; minutes++)
    assert.equal(weeklyHoursToMinutes(String(minutes / 60)), minutes);
  assert.throws(() => weeklyHoursToMinutes('1.001'), /상한/);
  assert.equal(weeklyHoursToMinutes('0'), 0); assert.equal(weeklyHoursToMinutes('19.5'), 1170);
});

test('new request retries use the original UUID and never replay POST during recovery', async () => {
  const s = setup(), body = { expectedStoreId: 7, startDate: '2026-12-14', endDate: '2026-12-14', segments: [{ startTime: '09:00:00', endTime: '10:00:00', requiredStaff: 1 }] };
  s.api.post = async (path, payload) => { s.calls.push(['POST', path, payload]); throw Error('response lost'); };
  await assert.rejects(s.client.submit(scope, 'create', null, body), /아직 확인/);
  await s.client.recover(scope, 'create', null);
  assert.equal(s.calls.filter(call => call[0] === 'POST').length, 1);
  await assert.rejects(s.client.submit(scope, 'create', null, { ...body, endDate: '2026-12-15' }), /입력이 다릅니다/);
  s.api.post = async (path, payload) => { s.calls.push(['POST', path, payload]); return { data: { id: 41, storeId: 7 } }; };
  await s.client.submit(scope, 'create', null, body);
  const posts = s.calls.filter(call => call[0] === 'POST'); assert.equal(posts.length, 2); assert.deepEqual(posts[0][2], posts[1][2]);
  assert.equal(s.values.size, 0);
});

test('confirmation response loss recovers one receipt with no second POST', async () => {
  const s = setup(); let committed = false;
  s.api.post = async (path, payload) => { s.calls.push(['POST', path, payload]); committed = true; throw Error('lost'); };
  s.api.get = async path => { s.calls.push(['GET', path]); if (!committed) throw notFound(); return { data: { requestId: id, planId: 41, scheduleId: 5, workShiftIds: [11] } }; };
  const receipt = await s.client.submit(scope, 'confirm', 41, { expectedRevision: 5, acceptShortages: true });
  assert.equal(receipt.planId, 41); assert.equal(s.calls.filter(call => call[0] === 'POST').length, 1); assert.equal(s.values.size, 0);
});

test('pending records contain only version UUID and hash and are separated by account/store/plan', async () => {
  const s = setup(); s.api.post = async () => { throw Error('lost'); };
  await assert.rejects(s.client.submit(scope, 'confirm', 41, { expectedRevision: 5, acceptShortages: true }));
  const saved = [...s.values.values()][0]; assert.deepEqual(Object.keys(JSON.parse(saved)).sort(), ['hash', 'requestId', 'version']);
  assert.equal(JSON.parse(saved).version, 2);
  assert.equal(s.outbox.read({ userId: 4, storeId: 7 }, 'confirm', 41), null);
  assert.equal(s.outbox.read({ userId: 3, storeId: 8 }, 'confirm', 41), null);
  assert.equal(s.outbox.read(scope, 'confirm', 42), null);
  assert.equal(saved.includes('expectedRevision'), false); assert.equal(saved.includes('acceptShortages'), false);
});

test('known stale rejection permits a revised confirmation while ID conflict retains its identity', async () => {
  const s = setup(), body = { expectedRevision: 5, acceptShortages: false };
  s.api.post = async () => { throw Object.assign(Error('stale'), { response: { status: 409, data: { code: 'SCHEDULE_PLAN_STALE' } } }); };
  await assert.rejects(s.client.submit(scope, 'confirm', 41, body), /stale/); assert.equal(s.values.size, 0);
  s.api.post = async () => { throw Object.assign(Error('id conflict'), { response: { status: 409, data: { code: 'SCHEDULE_CONFIRMATION_ID_CONFLICT' } } }); };
  await assert.rejects(s.client.submit(scope, 'confirm', 41, body), /아직 확인/); assert.equal(s.outbox.read(scope, 'confirm', 41).requestId, id);
});

test('storage failure and session change during hashing cannot send an untracked mutation', async () => {
  const s = setup(), blocked = createSchedulePlanClient({ api: s.api, createId: () => id, hashBody, outbox: createSchedulePlanOutbox({ getItem: () => null, setItem: () => { throw Error('full'); } }) });
  await assert.rejects(blocked.submit(scope, 'create', null, { expectedStoreId: 7 }), /full/); assert.equal(s.calls.length, 0);
  let valid = true, release;
  const client = createSchedulePlanClient({ api: s.api, createId: () => id, outbox: s.outbox, hashBody: async body => { await new Promise(resolve => { release = resolve; }); return hashBody(body); } });
  const task = client.submit(scope, 'confirm', 41, {}, () => valid); valid = false; release();
  await assert.rejects(task, /변경/); assert.equal(s.calls.length, 0); assert.equal(s.values.size, 0);
});

test('creation binds expected store before POST and legacy pending creation is GET-only', async () => {
  const s = setup();
  await assert.rejects(s.client.submit(scope, 'create', null, { expectedStoreId: 8 }), /매장/);
  assert.equal(s.calls.length, 0); assert.equal(s.values.size, 0);
  s.outbox.save(scope, 'create', null, { requestId: id, hash: 'a'.repeat(64) });
  const key = [...s.values.keys()][0]; s.values.set(key, JSON.stringify({ version: 1, requestId: id, hash: 'a'.repeat(64) }));
  assert.equal(await s.client.recover(scope, 'create', null), null);
  await assert.rejects(s.client.submit(scope, 'create', null, { expectedStoreId: 7 }), /이전 형식/);
  assert.equal(s.calls.filter(call => call[0] === 'POST').length, 0); assert.equal(JSON.parse(s.values.get(key)).version, 1);
  s.api.get = async () => ({ data: { id: 41, storeId: 7 } });
  assert.equal((await s.client.recover(scope, 'create', null)).id, 41); assert.equal(s.values.size, 0);
});

test('calendar includes overlapping overnight shifts on both dates, clips to displayed month and omits midnight ends and cancellations', async () => {
  const { shiftsByCalendarDay } = await import('../src/services/calendarShifts.js');
  const night = { id: 1, startDatetime: '2028-02-29T22:00:00', endDatetime: '2028-03-01T02:00:00' };
  const midnight = { id: 2, startDatetime: '2028-02-28T21:00:00', endDatetime: '2028-02-29T00:00:00' };
  const canceled = { ...night, id: 3, shiftStatus: 'CANCELED' };
  assert.deepEqual(shiftsByCalendarDay([night, midnight, canceled], '2028-02-01', '2028-02-29'), {
    '2028-02-28': [midnight], '2028-02-29': [night],
  });
  assert.deepEqual(shiftsByCalendarDay([night, canceled], '2028-03-01', '2028-03-31'), { '2028-03-01': [night] });
});
