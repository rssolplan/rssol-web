import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { transformSync } from 'esbuild';
import { createDemoClient, DEMO_CONFIRMATIONS } from '../src/services/demoClient.js';
import { clearDemoStoreCache } from '../src/services/demoStoreCache.js';
import { screenRuntime } from './helpers/screen-runtime.mjs';

const operationId = '00000000-0000-4000-8000-000000000001';
const status = { enabled: true, eligible: true, canCreate: false, canReset: true,
  storeId: 7, storeName: '알솔 시연 카페', revision: 2, anchorDate: '2026-12-12',
  summary: { staffCount: 8, workShiftCount: 48, attendanceCount: 12 } };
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

test('reset requires explicit confirmation and the selected server-authorized demo store', async () => {
  const s = setup();
  for (const [storeId, state, phrase] of [
    [7, status, '초기화'], [8, status, DEMO_CONFIRMATIONS.reset],
    [7, { ...status, canReset: false }, DEMO_CONFIRMATIONS.reset],
    [7, { ...status, eligible: false }, DEMO_CONFIRMATIONS.reset],
    [7, { ...status, enabled: false }, DEMO_CONFIRMATIONS.reset],
  ]) await assert.rejects(s.client.submit(12, storeId, state, 'reset', phrase));
  assert.equal(s.calls.length, 0); assert.equal(s.storage.length, 0);
});

test('reset binds exact store and revision and confirms its own operation receipt', async () => {
  const s = setup();
  const result = await s.client.submit(12, 7, status, 'reset', DEMO_CONFIRMATIONS.reset);
  assert.deepEqual(s.calls[0], ['POST', 'demo/reset', {
    operationId, confirmation: DEMO_CONFIRMATIONS.reset, expectedStoreId: 7, expectedRevision: 2,
  }]);
  assert.equal(result.status.revision, 3); assert.equal(s.storage.length, 0);
});

test('bootstrap creates a separate store without sending the selected real store ID', async () => {
  const s = setup();
  await s.client.submit(12, 99, { ...status, canCreate: true, canReset: false, storeId: null }, 'bootstrap', DEMO_CONFIRMATIONS.bootstrap);
  assert.deepEqual(s.calls[0], ['POST', 'demo/bootstrap', {
    operationId, confirmation: DEMO_CONFIRMATIONS.bootstrap,
  }]);
});

test('lost response is reconciled with GET and does not repeat a committed reset', async () => {
  const s = setup(); let committed = false;
  s.api.post = async (path, body) => { s.calls.push(['POST', path, body]); committed = true; throw Error('response lost'); };
  s.api.get = async path => { s.calls.push(['GET', path]); return response({ ...status, lastOperationId: committed ? operationId : null }); };
  const result = await s.client.submit(12, 7, status, 'reset', DEMO_CONFIRMATIONS.reset);
  assert.equal(result.status.lastOperationId, operationId);
  assert.equal(s.calls.filter(call => call[0] === 'POST').length, 1);
  assert.equal(s.storage.length, 0);
});

test('unconfirmed request survives reload, recovery is GET-only, explicit retry preserves UUID and revision', async () => {
  const s = setup();
  s.api.post = async (path, body) => { s.calls.push(['POST', path, body]); throw Error('offline'); };
  await assert.rejects(s.client.submit(12, 7, status, 'reset', DEMO_CONFIRMATIONS.reset), /아직 확인/);
  const reloaded = createDemoClient({ api: s.api, storage: s.storage, createId: () => { throw Error('must reuse ID'); } });
  assert.equal(await reloaded.recover(12, 7), null);
  assert.equal(s.calls.filter(call => call[0] === 'POST').length, 1);
  assert.deepEqual(Object.keys(JSON.parse([...s.storage.values.values()][0])).sort(),
    ['expectedRevision', 'operation', 'operationId', 'storeId', 'version']);
  assert.equal(reloaded.pending(13), null);
  await assert.rejects(reloaded.retry(12, 70, DEMO_CONFIRMATIONS.reset), /이전 요청/);
  s.api.post = async (path, body) => { s.calls.push(['POST', path, body]); return response({ ...status, lastOperationId: operationId }); };
  await reloaded.retry(12, 7, DEMO_CONFIRMATIONS.reset);
  const posts = s.calls.filter(call => call[0] === 'POST');
  assert.equal(posts.length, 2); assert.deepEqual(posts[0][2], posts[1][2]);
  assert.equal(s.storage.length, 0);
});

test('session change cannot accept a stale receipt or clear another account pending data', async () => {
  const s = setup(); let valid = true;
  s.api.post = async () => { valid = false; return response({ ...status, lastOperationId: operationId }); };
  await assert.rejects(s.client.submit(12, 7, status, 'reset', DEMO_CONFIRMATIONS.reset, () => valid), /변경/);
  assert.equal(s.client.pending(12).operationId, operationId);
});

test('known revision conflict clears only its pending operation and never retries POST', async () => {
  const s = setup(); s.api.post = async () => { s.calls.push(['POST']); throw Object.assign(Error('새로 확인'), { response: { status: 409 } }); };
  await assert.rejects(s.client.submit(12, 7, status, 'reset', DEMO_CONFIRMATIONS.reset), /새로 확인/);
  assert.equal(s.calls.length, 1); assert.equal(s.storage.length, 0);
});

test('pending metadata storage failure prevents an untracked reset', async () => {
  const s = setup(); const client = createDemoClient({ api: s.api, storage: {
    getItem: () => null, setItem: () => { throw Error('storage full'); },
  }, createId: () => operationId });
  await assert.rejects(client.submit(12, 7, status, 'reset', DEMO_CONFIRMATIONS.reset), /storage full/);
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
async function mount(initial = status) {
  const screen = screenRuntime(); let invalidations = 0, submits = 0, cleanup = 0, switched = null, finish;
  const client = {
    async load() { return initial; }, pending() { return null; }, async recover() { return null; },
    async submit() { submits++; return new Promise(resolve => { finish = () => resolve({ status: initial, operation: 'reset' }); }); },
  };
  const Component = screen.load(code, {
    'lucide-react': { RotateCcw: 'reset-icon', X: 'close-icon' },
    'react-router-dom': { Link: 'a' },
    '../../services/DemoService.js': { demoClient: client },
    '../../services/demoClient.js': { DEMO_CONFIRMATIONS },
    '../../services/demoStoreCache.js': { clearDemoStoreCache: () => { cleanup++; } },
    '../../services/MypageService.js': { changeActiveStore: async storeId => { switched = storeId; } },
    '../../services/session.js': { getSessionVersion: () => 1, invalidateStoreSession: () => { invalidations++; } },
    '../../services/DemoSessionService.js': { createDemoLoginCode: async () => { throw Error('unexpected code request'); } },
    '../../styles/demoPanel.css': {},
  }, { localStorage: memory(), window: {} });
  screen.start(() => Component({ userId: 12, storeId: 7 })); await screen.flush();
  return { screen, finish: () => finish(), get submits() { return submits; },
    get invalidations() { return invalidations; }, get cleanup() { return cleanup; }, get switched() { return switched; } };
}

test('UI hides demo panel for ordinary or disabled stores', async () => {
  for (const state of [{ ...status, eligible: false }, { ...status, enabled: false }]) {
    const s = await mount(state);
    assert.equal(s.screen.hasButton('시연 데이터 초기화'), false);
    assert.equal(s.screen.hasText('시연용'), false);
  }
});

test('UI offers store switch and no reset while a real store is selected', async () => {
  const s = await mount({ ...status, canReset: false, storeId: 8 });
  assert.equal(s.screen.hasButton('시연 데이터 초기화'), false);
  await s.screen.button('시연 매장 열기').props.onClick();
  assert.equal(s.switched, 8);
});

test('UI requires typed phrase, prevents double submit and refreshes scoped data only after success', async () => {
  const s = await mount();
  s.screen.button('시연 데이터 초기화').props.onClick(); await s.screen.flush();
  assert.equal(s.screen.button('초기화하기').props.disabled, true);
  await s.screen.button('초기화하기').props.onClick();
  assert.equal(s.submits, 0);
  s.screen.change('시연 확인 문구', DEMO_CONFIRMATIONS.reset);
  const press = s.screen.button('초기화하기').props.onClick;
  press(); press(); await s.screen.flush();
  assert.equal(s.submits, 1); assert.equal(s.cleanup, 0); assert.equal(s.invalidations, 0);
  s.finish(); await s.screen.flush();
  assert.equal(s.cleanup, 1); assert.equal(s.invalidations, 1);
});
