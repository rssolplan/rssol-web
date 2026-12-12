import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { transformSync } from 'esbuild';
import { createDemoClient, DEMO_CONFIRMATIONS, isDemoResetPin } from '../src/services/demoClient.js';
import { clearDemoStoreCache } from '../src/services/demoStoreCache.js';
import { screenRuntime } from './helpers/screen-runtime.mjs';

const operationId = '00000000-0000-4000-8000-000000000001';
const status = { enabled: true, eligible: true, canCreate: false, canReset: true,
  storeId: 7, storeName: '요거트월드 마포점', resetPinConfigured: true, resetPinRequired: true, revision: 2, anchorDate: '2026-12-12',
  summary: { staffCount: 8, workShiftCount: 48, attendanceCount: 12 } };
const fakePin = '6841';
const resetConsent = { pin: fakePin };
const bootstrapConsent = { confirmation: DEMO_CONFIRMATIONS.bootstrap };
const response = data => ({ data: { data } });
function memory(values = new Map()) {
  return { get length() { return values.size; }, key: i => [...values.keys()][i],
    getItem: key => values.get(key) || null, setItem: (key, value) => values.set(key, value),
    removeItem: key => values.delete(key), values };
}
function setup() {
  const storage = memory(), calls = [];
  const api = {
    async get(path, config) { calls.push(['GET', path, config]); return response(status); },
    async post(path, body) { calls.push(['POST', path, body]); return response({ ...status, revision: 3, lastOperationId: body.operationId }); },
  };
  return { storage, calls, api, client: createDemoClient({ api, storage, createId: () => operationId }) };
}

test('reset requires a nonempty password and the selected server-authorized demo store', async () => {
  const s = setup();
  for (const [storeId, state, phrase] of [
    [7, status, { pin: '' }], [8, status, resetConsent],
    [7, { ...status, resetPinConfigured: false }, resetConsent],
    [7, { ...status, canReset: false }, resetConsent],
    [7, { ...status, eligible: false }, resetConsent],
    [7, { ...status, enabled: false }, resetConsent],
  ]) await assert.rejects(s.client.submit(12, storeId, state, 'reset', phrase));
  assert.equal(s.calls.length, 0); assert.equal(s.storage.length, 0);
});

test('reset binds exact store and revision and confirms its own operation receipt', async () => {
  const s = setup();
  const result = await s.client.submit(12, 7, status, 'reset', resetConsent);
  assert.deepEqual(s.calls[0], ['POST', 'demo/reset', {
    operationId, confirmation: DEMO_CONFIRMATIONS.reset, expectedStoreId: 7, expectedRevision: 2, pin: fakePin,
  }]);
  assert.equal(result.status.revision, 3); assert.equal(s.storage.length, 0);
});

test('reset password validation accepts only ASCII digits of the agreed length', async () => {
  for (const pin of [undefined, null, 6841, '', '684', '6841000000000', ' 6841', '６８４１', 'abcd']) {
    const s = setup();
    await assert.rejects(s.client.submit(12, 7, status, 'reset', { pin }), /비밀번호/);
    assert.equal(s.calls.length, 0); assert.equal(s.storage.length, 0);
  }
});

test('wrong PIN, rate limit and verification outage are noncommitted errors with no automatic replay', async () => {
  for (const [httpStatus, code, message] of [
    [403, 'DEMO_RESET_PIN_INVALID', /맞지 않아요/],
    [429, 'DEMO_RESET_PIN_RATE_LIMITED', /2분 후/],
    [503, 'DEMO_RESET_PIN_UNAVAILABLE', /확인 서비스를/],
  ]) {
    const s = setup();
    s.api.post = async path => {
      s.calls.push(['POST', path]);
      throw Object.assign(Error('untrusted error detail'), { response: {
        status: httpStatus, data: { code }, retryAfterSeconds: 120,
      } });
    };
    await assert.rejects(s.client.submit(12, 7, status, 'reset', resetConsent), message);
    assert.equal(s.calls.length, 1); assert.equal(s.storage.length, 0);
  }
});

test('a first Kakao user with no active store loads eligibility without guessing a store ID', async () => {
  const s = setup(); await s.client.load(null);
  assert.deepEqual(s.calls[0], ['GET', 'demo/status', { params: {} }]);
});

test('bootstrap creates a separate store without sending the selected real store ID', async () => {
  const s = setup();
  await s.client.submit(12, 99, { ...status, canCreate: true, canReset: false, storeId: null }, 'bootstrap', bootstrapConsent);
  assert.deepEqual(s.calls[0], ['POST', 'demo/bootstrap', {
    operationId, confirmation: DEMO_CONFIRMATIONS.bootstrap,
  }]);
});

test('lost response is reconciled with GET and does not repeat a committed reset', async () => {
  const s = setup(); let committed = false;
  s.api.post = async (path, body) => { s.calls.push(['POST', path, body]); committed = true; throw Error('response lost'); };
  s.api.get = async path => { s.calls.push(['GET', path]); return response({ ...status, lastOperationId: committed ? operationId : null }); };
  const result = await s.client.submit(12, 7, status, 'reset', resetConsent);
  assert.equal(result.status.lastOperationId, operationId);
  assert.equal(s.calls.filter(call => call[0] === 'POST').length, 1);
  assert.equal(s.storage.length, 0);
});

test('unconfirmed request survives reload, recovery is GET-only, explicit retry preserves UUID and revision', async () => {
  const s = setup();
  s.api.post = async (path, body) => { s.calls.push(['POST', path, body]); throw Error('offline'); };
  await assert.rejects(s.client.submit(12, 7, status, 'reset', resetConsent), /아직 확인/);
  const reloaded = createDemoClient({ api: s.api, storage: s.storage, createId: () => { throw Error('must reuse ID'); } });
  assert.equal(await reloaded.recover(12, 7), null);
  assert.equal(s.calls.filter(call => call[0] === 'POST').length, 1);
  assert.deepEqual(Object.keys(JSON.parse([...s.storage.values.values()][0])).sort(),
    ['expectedRevision', 'operation', 'operationId', 'storeId', 'version']);
  assert.equal(reloaded.pending(13), null);
  await assert.rejects(reloaded.retry(12, 70, resetConsent), /이전 요청/);
  s.api.post = async (path, body) => { s.calls.push(['POST', path, body]); return response({ ...status, lastOperationId: operationId }); };
  await reloaded.retry(12, 7, resetConsent);
  const posts = s.calls.filter(call => call[0] === 'POST');
  assert.equal(posts.length, 2); assert.deepEqual(posts[0][2], posts[1][2]);
  assert.equal(s.storage.length, 0);
});

test('session change cannot accept a stale receipt or clear another account pending data', async () => {
  const s = setup(); let valid = true;
  s.api.post = async () => { valid = false; return response({ ...status, lastOperationId: operationId }); };
  await assert.rejects(s.client.submit(12, 7, status, 'reset', resetConsent, () => valid), /변경/);
  assert.equal(s.client.pending(12).operationId, operationId);
});

test('known revision conflict clears only its pending operation and never retries POST', async () => {
  const s = setup(); s.api.post = async () => { s.calls.push(['POST']); throw Object.assign(Error('새로 확인'), { response: { status: 409 } }); };
  await assert.rejects(s.client.submit(12, 7, status, 'reset', resetConsent), /새로 확인/);
  assert.equal(s.calls.length, 1); assert.equal(s.storage.length, 0);
});

test('pending metadata storage failure prevents an untracked reset', async () => {
  const s = setup(); const client = createDemoClient({ api: s.api, storage: {
    getItem: () => null, setItem: () => { throw Error('storage full'); },
  }, createId: () => operationId });
  await assert.rejects(client.submit(12, 7, status, 'reset', resetConsent), /storage full/);
  assert.equal(s.calls.length, 0);
});

test('confirmed demo cache cleanup preserves login, unrelated stores and unknown keys', () => {
  const storage = memory();
  for (const prefix of ['attendance', 'correction', 'schedule-plan', 'shift-change', 'payroll-rule', 'wage-history']) {
    storage.setItem(`rssol.${prefix}.pending.v1:12:7:record`, 'demo');
    storage.setItem(`rssol.${prefix}.pending.v1:13:7`, 'demo');
    storage.setItem(`rssol.${prefix}.pending.v1:12:70:record`, 'real');
  }
  for (const key of ['accessToken', 'refreshToken', 'userId', 'rssol.owner-registration.pending.v1:12', 'unrelated:12:7']) storage.setItem(key, 'keep');
  clearDemoStoreCache(storage, 7);
  assert.equal(storage.length, 11);
  assert.ok([...storage.values.values()].every(value => value !== 'demo'));
  assert.equal(storage.getItem('accessToken'), 'keep');
  assert.throws(() => clearDemoStoreCache(storage, '7'));
});

const source = readFileSync(new URL('../src/components/home/DemoResetPanel.jsx', import.meta.url), 'utf8');
const code = transformSync(source, { loader: 'jsx', format: 'cjs', jsx: 'automatic' }).code;
async function mount(initial = status, options = {}) {
  const screen = screenRuntime(); let invalidations = 0, submits = 0, cleanup = 0, switched = null, finish;
  const submissionArgs = [], loads = [], availability = [];
  const client = {
    async load(storeId) { loads.push(storeId); if (options.loadFailure) throw options.loadFailure; return initial; }, pending() { return null; }, async recover() { return null; },
    async submit(...args) {
      submits++; submissionArgs.push(args);
      if (options.failure) throw options.failure;
      return new Promise(resolve => { finish = () => resolve({ status: options.result || initial, operation: args[3] }); });
    },
  };
  const Component = screen.load(code, {
    'lucide-react': { RotateCcw: 'reset-icon', X: 'close-icon' },
    'react-router-dom': { Link: 'a' },
    '../../services/DemoService.js': { demoClient: client },
    '../../services/demoClient.js': { DEMO_CONFIRMATIONS, isDemoResetPin },
    '../../services/demoStoreCache.js': { clearDemoStoreCache: () => { cleanup++; } },
    '../../services/MypageService.js': { changeActiveStore: async storeId => { switched = storeId; } },
    '../../services/session.js': { getSessionVersion: () => 1, invalidateStoreSession: () => { invalidations++; } },
    '../../services/DemoSessionService.js': { createDemoLoginCode: async () => { throw Error('unexpected code request'); } },
    '../../styles/demoPanel.css': {},
  }, { localStorage: memory(), window: {}, setTimeout, clearTimeout });
  const onAvailabilityChange = value => availability.push(value);
  screen.start(() => Component({ userId: 12, storeId: 7, ...options.props, onAvailabilityChange })); await screen.flush();
  return { screen, loads, availability, submissionArgs, finish: () => finish(), get submits() { return submits; },
    get invalidations() { return invalidations; }, get cleanup() { return cleanup; }, get switched() { return switched; } };
}

test('UI hides demo panel for ordinary or disabled stores', async () => {
  for (const state of [{ ...status, eligible: false }, { ...status, enabled: false }]) {
    const s = await mount(state);
    assert.equal(s.screen.hasButton('시연 데이터 초기화'), false);
    assert.equal(s.screen.hasText('시연용'), false);
  }
});

test('missing or forbidden demo API hides the panel and permits ordinary onboarding; outages remain recoverable', async () => {
  for (const statusCode of [403, 404, 503]) {
    const s = await mount(status, { loadFailure: Object.assign(Error('unavailable'), { response: { status: statusCode } }) });
    assert.equal(s.screen.hasText('시연용'), false);
    assert.equal(s.screen.hasButton('시연 데이터 초기화'), false);
    assert.ok(s.availability.includes(statusCode === 503 ? 'error' : 'unavailable'));
    assert.equal(s.submits, 0);
  }
});

test('UI disables reset when server password configuration is missing', async () => {
  const s = await mount({ ...status, canReset: false, resetPinConfigured: false });
  assert.equal(s.screen.button('시연 데이터 초기화').props.disabled, true);
  assert.ok(s.screen.hasText('서버 설정을 기다리고'));
  assert.equal(s.screen.hasButton('시연 매장 열기'), false);
});

test('UI bootstraps a no-store Kakao user with a click and internal confirmation, then changes active store', async () => {
  const s = await mount({ ...status, canCreate: true, canReset: false, storeId: null, summary: null },
    { props: { storeId: null }, result: status });
  assert.deepEqual(s.loads, [null]); assert.ok(s.availability.includes('available'));
  s.screen.button('요거트월드 마포점 시연 매장 만들기').props.onClick(); await s.screen.flush();
  assert.equal(s.screen.button('시연 매장 만들기').props.disabled, false);
  assert.throws(() => s.screen.input('시연 확인 문구'));
  s.screen.button('시연 매장 만들기').props.onClick(); await s.screen.flush();
  assert.deepEqual(JSON.parse(JSON.stringify(s.submissionArgs[0].slice(0, 2))), [12, null]);
  assert.deepEqual(JSON.parse(JSON.stringify(s.submissionArgs[0][4])), bootstrapConsent);
  s.finish(); await s.screen.flush();
  assert.equal(s.switched, 7); assert.equal(s.cleanup, 0);
});

test('UI blocks bootstrap while an ordinary registration is unresolved', async () => {
  const s = await mount({ ...status, canCreate: true, canReset: false, storeId: null },
    { props: { storeId: null, blocked: true } });
  assert.equal(s.screen.button('요거트월드 마포점 시연 매장 만들기').props.disabled, true);
  s.screen.button('요거트월드 마포점 시연 매장 만들기').props.onClick(); await s.screen.flush();
  assert.equal(s.screen.hasButton('시연 매장 만들기'), false); assert.equal(s.submits, 0);
});

test('failed reset clears the password and requires a fresh entry on the next user action', async () => {
  const s = await mount(status, { failure: Object.assign(Error('비밀번호가 맞지 않아요.'),
    { response: { status: 403, data: { code: 'DEMO_RESET_PIN_INVALID' } } }) });
  s.screen.button('시연 데이터 초기화').props.onClick(); await s.screen.flush();
  s.screen.change('초기화 비밀번호', fakePin);
  await s.screen.button('초기화하기').props.onClick(); await s.screen.flush();
  assert.equal(s.screen.input('초기화 비밀번호').props.value, '');
  assert.equal(s.screen.button('초기화하기').props.disabled, true);
  await s.screen.button('초기화하기').props.onClick();
  assert.equal(s.submits, 1); assert.equal(s.cleanup, 0);
});

test('UI offers store switch and no reset while a real store is selected', async () => {
  const s = await mount({ ...status, canReset: false, storeId: 8 });
  assert.equal(s.screen.hasButton('시연 데이터 초기화'), false);
  await s.screen.button('시연 매장 열기').props.onClick();
  assert.equal(s.switched, 8);
});

test('UI requires a password, clears it on submit, locks double submit and refreshes only after success', async () => {
  const s = await mount();
  s.screen.button('시연 데이터 초기화').props.onClick(); await s.screen.flush();
  assert.equal(s.screen.button('초기화하기').props.disabled, true);
  await s.screen.button('초기화하기').props.onClick();
  assert.equal(s.submits, 0);
  assert.equal(s.screen.input('초기화 비밀번호').props.type, 'password');
  s.screen.change('초기화 비밀번호', fakePin);
  const press = s.screen.button('초기화하기').props.onClick;
  press(); press(); await s.screen.flush();
  assert.equal(s.submits, 1); assert.equal(s.cleanup, 0); assert.equal(s.invalidations, 0);
  assert.equal(s.screen.input('초기화 비밀번호').props.value, '');
  s.finish(); await s.screen.flush();
  assert.equal(s.cleanup, 1); assert.equal(s.invalidations, 1);
});
