import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import axios from 'axios';
import { transformSync } from '../node_modules/esbuild/lib/main.js';
import { screenRuntime } from './helpers/screen-runtime.mjs';
import { AttendanceContextChanged, attendancePendingKey, createAttendanceSync } from '../src/services/attendanceSync.js';
import { createLocationPreparer } from '../src/services/locationSecurity.js';

const compile = path => transformSync(fs.readFileSync(new URL(path, import.meta.url), 'utf8'), { loader: 'js', format: 'cjs' }).code;
const hookCode = compile('../src/hooks/useAttendance.js'), apiCode = compile('../src/services/Api.js');
const deferred = () => { let resolve; const promise = new Promise(done => { resolve = done; }); return { promise, resolve }; };
const id = value => `00000000-0000-4000-8000-${String(value).padStart(12, '0')}`;

class Storage {
  values = new Map([['accessToken', 'synthetic-access'], ['refreshToken', 'synthetic-refresh']]);
  get length() { return this.values.size; }
  key(index) { return [...this.values.keys()][index] ?? null; }
  getItem(key) { return this.values.get(key) ?? null; }
  setItem(key, value) { this.values.set(key, String(value)); }
  removeItem(key) { this.values.delete(key); }
}

function harness() {
  const s = screenRuntime(), storage = new Storage(), calls = [], receipts = new Map(), timers = new Map();
  const window = new EventTarget(), document = Object.assign(new EventTarget(), { visibilityState: 'visible' }), navigator = { onLine: true };
  let clock = Date.parse('2030-01-01T00:00:00Z'), nextTimer = 0, version = 0, storeId = 11, sequence = 1, value, mounted = true, checkedOut = false;
  const control = { scope: null, location: null, observe: null, command: null, refresh: null, unauthorized: null, failScopeOnce: false };
  class ClockDate extends Date { static now() { return clock; } }
  const globals = { window, document, navigator, localStorage: storage, AbortController, Date: ClockDate,
    setTimeout: (callback, delay) => { const timer = ++nextTimer; timers.set(timer, { at: clock + delay, callback }); return timer; }, clearTimeout: timer => timers.delete(timer) };
  const api = s.load(apiCode, {
    axios: { default: axios }, './AuthService.js': { refreshToken: async () => { calls.push({ method: 'REFRESH' }); if (control.refresh) await control.refresh.promise; return 'synthetic-renewed'; } },
    './authConfig.js': { authConfig: { apiBaseUrl: 'https://synthetic.invalid/api/' } },
    './session.js': { getSessionVersion: () => version, clearSession: () => { throw Error('unexpected logout'); } },
    './authStorage.js': { getAuthStorage: () => storage },
  }, globals);
  const response = (config, data) => ({ config, data, status: 200, statusText: 'OK', headers: {} });
  const rejected = (config, status) => new axios.AxiosError('synthetic rejection', 'ERR_BAD_RESPONSE', config, null, { config, status, data: { message: 'synthetic rejection' }, headers: {} });
  const ledger = () => ({ storeId, attendanceId: 2, workDate: '2030-01-01', isCheckedIn: true, isCheckedOut: checkedOut, checkInTime: '2030-01-01T08:00:00', checkOutTime: checkedOut ? '2030-01-01T09:00:00' : null });
  api.defaults.adapter = async config => {
    const body = typeof config.data === 'string' ? JSON.parse(config.data) : config.data;
    calls.push({ method: config.method.toUpperCase(), url: config.url, signal: config.signal, timeout: config.timeout });
    if (config.url === 'auth/me') {
      if (control.failScopeOnce) { control.failScopeOnce = false; throw rejected(config, 503); }
      if (control.scope) await control.scope.promise;
      return response(config, { userId: 7, activeStoreId: storeId });
    }
    if (control.unauthorized === config.url && !config._retry) throw rejected(config, 401);
    if (config.url.startsWith('stores/')) {
      if (control.location) await control.location.promise;
      return response(config, { storeId, configured: true, version: 1, policy: { requiresLocationCheck: true, maxAccuracyMeters: 50, maxAgeSeconds: 30 } });
    }
    if (config.url === 'attendance/location-checks') return response(config, { storeId, passed: true, checkId: id(999), locationVersion: 1, expiresAt: new Date(clock + 60000).toISOString() });
    if (config.url === 'attendance/commands') {
      assert.equal(JSON.parse(storage.getItem(attendancePendingKey({ userId: 7, storeId }))).envelope.requestId, body.requestId);
      checkedOut = true; receipts.set(body.requestId, { ...body, outcome: 'APPLIED', serverReceivedAt: new Date(clock).toISOString() });
      if (control.command) await control.command.promise;
      return response(config, receipts.get(body.requestId));
    }
    if (config.url.startsWith('attendance/requests/')) {
      const saved = receipts.get(config.url.split('/').at(-1)); if (!saved) throw rejected(config, 404);
      return response(config, saved);
    }
    if (config.url === 'attendance/today') return response(config, ledger());
    if (config.url === 'attendance/records') return response(config, [ledger()]);
    throw Error('unmocked transport');
  };
  const sync = createAttendanceSync({ api, storage, getVersion: () => version, isOnline: () => navigator.onLine,
    now: () => new Date(clock), createId: () => id(sequence++),
    prepareLocation: createLocationPreparer({ api, now: () => clock, observe: async () => {
      calls.push({ method: 'OBSERVE' }); if (control.observe) await control.observe.promise;
      return { latitude: 37, longitude: 127, accuracyMeters: 10, observedAt: new Date(clock).toISOString() };
    } }) });
  const Hook = s.load(hookCode, {
    '../services/AttendanceService.js': { attendanceSync: sync, getAttendanceScope: async () => { const { data } = await api.get('auth/me'); return { userId: data.userId, storeId: data.activeStoreId }; } },
    '../services/session.js': { getSessionVersion: () => version, SESSION_EVENT: 'rssol-session-changed' }, '../services/attendanceSync.js': { AttendanceContextChanged },
  }, globals);
  s.start(() => { if (mounted) value = Hook(storeId); return null; });
  const pending = () => storage.getItem(attendancePendingKey({ userId: 7, storeId }));
  return { ...s, calls, control, storage, sync, api, receipts, value: () => value, pending,
    posts: () => calls.filter(call => call.method === 'POST'),
    advance(ms) { clock += ms; for (const [timer, entry] of [...timers]) if (entry.at <= clock) { timers.delete(timer); entry.callback(); } },
    offline() { navigator.onLine = false; window.dispatchEvent(new Event('offline')); },
    online() { navigator.onLine = true; window.dispatchEvent(new Event('online')); },
    hide() { document.visibilityState = 'hidden'; document.dispatchEvent(new Event('visibilitychange')); },
    show() { document.visibilityState = 'visible'; document.dispatchEvent(new Event('visibilitychange')); },
    pagehide() { window.dispatchEvent(new Event('pagehide')); }, focus() { window.dispatchEvent(new Event('focus')); },
    window,
    blur() { window.dispatchEvent(new Event('blur')); },
    changeStore() { storeId = 22; s.render(); }, changeSession() { version++; window.dispatchEvent(new Event('rssol-session-changed')); },
    unmount() { s.unmount(); mounted = false; }, timerCount: () => timers.size,
  };
}

test('old location GET or GPS completion cannot POST after a latched interruption, even after reconnect/refocus', async () => {
  for (const phase of ['location', 'observe']) for (const boundary of ['deadline', 'offline', 'hidden', 'pagehide', 'store', 'session', 'unmount']) {
    const h = harness(); await h.flush(); const gate = deferred(); h.control[phase] = gate;
    const action = h.value().checkOut(); await h.flush();
    if (boundary === 'deadline') h.advance(30000);
    if (boundary === 'offline') h.offline();
    if (boundary === 'hidden') h.hide();
    if (boundary === 'pagehide') h.pagehide();
    if (boundary === 'store') h.changeStore();
    if (boundary === 'session') h.changeSession();
    if (boundary === 'unmount') h.unmount();
    await h.flush();
    h.control[phase] = null; h.online(); h.show(); h.focus(); gate.resolve(); await h.flush(); await action;
    assert.equal(h.posts().length, 0, `${phase}/${boundary}`);
    assert.equal([...h.storage.values.keys()].some(key => key.startsWith('rssol.attendance.pending')), false);
    assert.equal(h.timerCount(), 0);
  }
});

test('the 30-second click deadline includes an unresolved initial scope check', async () => {
  const h = harness(); h.control.failScopeOnce = true; await h.flush();
  const gate = deferred(); h.control.scope = gate;
  const action = h.value().checkOut(); await h.flush(); h.advance(30000); await h.flush(); await action;
  assert.equal(h.value().busy, false); assert.match(h.value().error, /직접 다시/);
  h.control.scope = null; gate.resolve(); await h.flush(); assert.equal(h.posts().length, 0);
});

test('reconnect, visibility and focus only GET; a later explicit click alone sends a new command', async () => {
  const h = harness(); await h.flush(); const gate = deferred(); h.control.observe = gate;
  const action = h.value().checkOut(); await h.flush(); h.offline(); await h.flush(); await action;
  h.control.observe = null; gate.resolve(); h.online(); h.show(); h.focus(); h.advance(30000); await h.flush();
  assert.equal(h.posts().length, 0);
  await h.value().checkOut(); await h.flush();
  assert.deepEqual(h.posts().map(call => call.url), ['attendance/location-checks', 'attendance/commands']);
  assert.ok(h.posts().every(call => call.signal && call.timeout > 0 && call.timeout <= 30000));
  assert.equal(h.pending(), null);
});

test('window blur from an OS permission prompt does not cancel an otherwise current explicit click', async () => {
  const h = harness(); await h.flush(); const gate = deferred(); h.control.observe = gate;
  const action = h.value().checkOut(); await h.flush(); h.blur(); h.control.observe = null; gate.resolve(); await action; await h.flush();
  assert.equal(h.posts().filter(call => call.url === 'attendance/commands').length, 1);
});

test('an already dispatched command retains its UUID/history on cancellation and recovers with GET only', async () => {
  const h = harness(); await h.flush(); const gate = deferred(); h.control.command = gate;
  const action = h.value().checkOut(); await h.flush(); const original = h.pending(); assert.ok(original);
  h.hide(); await h.flush(); await action;
  assert.equal(h.pending(), original); assert.ok(h.storage.getItem(`${attendancePendingKey({ userId: 7, storeId: 11 })}:request:${JSON.parse(original).envelope.requestId}`));
  gate.resolve(); h.control.command = null; await h.flush(); assert.equal(h.pending(), original);
  const count = h.posts().length; h.show(); await h.flush();
  assert.equal(h.posts().length, count); assert.equal(h.pending(), null); assert.equal(h.value().attendance.isCheckedOut, true);
});

test('real Axios interceptor retry preserves the aborted signal and never calls the mutation adapter again', async () => {
  for (const url of ['attendance/location-checks', 'attendance/commands']) {
    const h = harness(); await h.flush(); h.control.unauthorized = url; h.control.refresh = deferred();
    const action = h.value().checkOut(); await h.flush();
    assert.equal(h.calls.filter(call => call.method === 'REFRESH').length, 1);
    const before = h.posts().filter(call => call.url === url); assert.equal(before.length, 1);
    h.offline(); await h.flush(); await action; assert.equal(before[0].signal.aborted, true);
    h.control.refresh.resolve(); await h.flush();
    assert.equal(h.posts().filter(call => call.url === url).length, 1, url);
    if (url === 'attendance/commands') assert.ok(h.pending());
  }
});

test('cancelled explicit requestNow keeps the previous unconfirmed command without archiving or replacing it', async () => {
  const h = harness(); await h.flush();
  const envelope = { requestId: id(80), storeId: 11, action: 'CHECK_OUT', source: 'WEB', clientObservedAt: '2030-01-01T00:00:00.000Z', locationCheckId: id(999) };
  const key = attendancePendingKey({ userId: 7, storeId: 11 }), original = JSON.stringify({ version: 1, envelope }); h.storage.setItem(key, original);
  const gate = deferred(); h.control.observe = gate; const action = h.value().requestNow(); await h.flush();
  h.advance(30000); await h.flush(); await action; h.control.observe = null; gate.resolve(); await h.flush();
  assert.equal(h.storage.getItem(key), original); assert.equal(h.posts().length, 0);
  assert.equal([...h.storage.values.keys()].some(name => name.includes(':unconfirmed:')), false);
});

test('embedded attendance opens native GPS and rereads the server without a web mutation on return', async () => {
  const h = harness(); await h.flush();
  const messages = [];
  h.window.ReactNativeWebView = { postMessage: raw => messages.push(JSON.parse(raw)) };
  const start = h.calls.length;
  await h.value().checkOut();
  assert.deepEqual(messages, [{ type: 'RSSOL_NAVIGATE', action: 'goToGPS' }]);
  assert.equal(h.calls.length, start);
  h.window.dispatchEvent(new Event('rssol-native-attendance-return')); await h.flush();
  const reads = h.calls.slice(start);
  assert.ok(reads.some(call => call.url === 'attendance/today'));
  assert.ok(reads.every(call => call.method === 'GET'));
});
