import test from "node:test";
import assert from "node:assert/strict";
import axios from "axios";
import { authConfig, createAuthConfig } from "../src/services/authConfig.js";
import { createDemoClient, DEMO_CONFIRMATIONS } from '../src/services/demoClient.js';

class Storage {
  values = new Map();
  get length() {
    return this.values.size;
  }
  key(index) {
    return [...this.values.keys()][index] ?? null;
  }
  getItem(key) {
    return this.values.get(key) ?? null;
  }
  setItem(key, value) {
    this.values.set(key, String(value));
  }
  removeItem(key) {
    this.values.delete(key);
  }
  clear() {
    this.values.clear();
  }
}

globalThis.localStorage = new Storage();
globalThis.sessionStorage = new Storage();
const native = [];
globalThis.window = Object.assign(new EventTarget(), {
  location: { origin: "http://localhost:5174" },
  ReactNativeWebView: {
    postMessage: (message) => native.push(JSON.parse(message)),
  },
});
let adapter = () => {
  throw new Error("Unexpected network request");
};
axios.defaults.adapter = (config) => adapter(config);
const session = await import("../src/services/session.js");
const { refreshToken, logout } = await import("../src/services/AuthService.js");
const { default: api } = await import("../src/services/Api.js");
const oauth = await import("../src/services/kakaoLogin.js");
const { getDevToken } = await import("../src/services/DevTokenService.js");
const ok = (config, data) => ({
  data,
  config,
  status: 200,
  statusText: "OK",
  headers: {},
});
const reject = (config, status, message = "denied") =>
  Promise.reject(
    new axios.AxiosError("request failed", "ERR_BAD_RESPONSE", config, null, {
      config,
      status,
      data: { message },
      headers: {},
    }),
  );

test.beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  native.length = 0;
});

test('demo reset 401 never replays the PIN; receipt GET may refresh before a manual resend', async () => {
  session.saveSession({ accessToken: 'expired', refreshToken: 'refresh-a', userId: 12 });
  const operationId = '00000000-0000-4000-8000-000000000001';
  const state = { enabled: true, eligible: true, canCreate: false, canReset: true,
    resetPinConfigured: true, resetPinRequired: true, storeId: 7, revision: 2 };
  const fakePin = '6841';
  const calls = [];
  adapter = async config => {
    calls.push([config.method, config.url]);
    if (config.url === 'auth/refresh-token') return ok(config, { accessToken: 'renewed' });
    if (config.headers.Authorization === 'Bearer expired') return reject(config, 401);
    if (config.url === 'demo/status') return ok(config, { data: state });
    if (config.url === 'demo/reset') return ok(config, { data: { ...state, lastOperationId: operationId } });
    throw Error('unexpected request');
  };
  const client = createDemoClient({ api, storage: localStorage, createId: () => operationId });
  await assert.rejects(client.submit(12, 7, state, 'reset', { pin: fakePin }), /아직 확인/);
  assert.deepEqual(calls.map(value => value[1]), ['demo/reset', 'demo/status', 'auth/refresh-token', 'demo/status']);
  assert.equal(calls.filter(value => value[0] === 'post' && value[1] === 'demo/reset').length, 1);
  const saved = localStorage.getItem('rssol.demo.pending.v1:12');
  assert.ok(saved); assert.equal(saved.includes(fakePin), false); assert.equal(saved.includes('pin'), false);
  await assert.rejects(client.retry(12, 7, { pin: '' }), /비밀번호/);
  assert.equal(calls.length, 4);
  await client.retry(12, 7, { pin: fakePin });
  assert.equal(calls.filter(value => value[0] === 'post' && value[1] === 'demo/reset').length, 2);
  assert.equal(localStorage.getItem('rssol.demo.pending.v1:12'), null);
});

test('demo bootstrap 401 does not automatically replay the creation request', async () => {
  session.saveSession({ accessToken: 'expired', refreshToken: 'refresh-a' });
  const calls = [];
  adapter = config => { calls.push(config.url); return reject(config, 401); };
  await assert.rejects(api.post('demo/bootstrap', { confirmation: DEMO_CONFIRMATIONS.bootstrap }));
  assert.deepEqual(calls, ['demo/bootstrap']);
});

test('demo reset errors expose only bounded retry-after metadata, never the PIN or Axios request', async () => {
  session.saveSession({ accessToken: 'owner-access' });
  adapter = config => Promise.reject(new axios.AxiosError('denied', 'ERR_BAD_RESPONSE', config, null, {
    config, status: 429, data: { success: false, message: '잠시 후 다시 시도해 주세요.', error: 'DEMO_RESET_PIN_RATE_LIMITED', data: null },
    headers: { 'retry-after': '120' },
  }));
  await assert.rejects(api.post('demo/reset', { pin: '6841' }), error => {
    assert.equal(error.response.retryAfterSeconds, 120);
    assert.equal(error.response.data.code, 'DEMO_RESET_PIN_RATE_LIMITED');
    assert.equal(error.config, undefined);
    assert.equal(JSON.stringify(error).includes('6841'), false);
    return true;
  });
});

test("auth origins and development login do not silently target the former production API", () => {
  const local = createAuthConfig({
    DEV: true,
    VITE_API_URL: "http://localhost:18084",
    VITE_ENABLE_DEV_LOGIN: "true",
  });
  assert.equal(local.apiBaseUrl, "http://localhost:18084/api/");
  assert.equal(local.authOrigin, "http://localhost:18084");
  assert.equal(local.devLoginEnabled, true);
  assert.equal(
    createAuthConfig({
      DEV: false,
      VITE_API_URL: "https://example.invalid",
      VITE_ENABLE_DEV_LOGIN: "true",
    }).devLoginEnabled,
    false,
  );
  assert.throws(() =>
    createAuthConfig({ DEV: true, VITE_API_URL: "http://localhost:18084/api" }),
  );
  assert.throws(() =>
    createAuthConfig({ VITE_API_URL: "http://remote.invalid" }),
  );
});

test("new account and logout clear account caches while unrelated settings remain", () => {
  localStorage.setItem("scheduleConfig", "old-account");
  localStorage.setItem("employee_notifications_1", "old-account");
  localStorage.setItem("appearance", "large");
  sessionStorage.setItem("rssol.native.bootstrap", "view-instance-marker");
  sessionStorage.setItem("previous-account-draft", "old-account");
  session.saveSession({
    accessToken: "access-account-b",
    refreshToken: "refresh-account-b",
    userId: 2,
  });
  assert.equal(localStorage.getItem("scheduleConfig"), null);
  assert.equal(localStorage.getItem("employee_notifications_1"), null);
  assert.equal(localStorage.getItem("appearance"), "large");
  assert.equal(native.at(-1).action, "session");
  session.clearSession();
  assert.equal(sessionStorage.getItem("rssol.native.bootstrap"), "view-instance-marker");
  assert.equal(sessionStorage.getItem("previous-account-draft"), null);
  assert.equal(localStorage.getItem("accessToken"), null);
  assert.equal(localStorage.getItem("refreshToken"), null);
  assert.equal(native.at(-1).action, "logout");
});

test("server role and non-resigned membership determine route, not a guessed profile", () => {
  assert.equal(
    session.getHomePath({
      storeId: 1,
      position: "OWNER",
      employmentStatus: "HIRED",
    }),
    "/owner",
  );
  assert.equal(
    session.getHomePath({
      storeId: 1,
      position: "STAFF",
      employmentStatus: "ON_LEAVE",
    }),
    "/employee",
  );
  assert.equal(
    session.getHomePath({
      storeId: 1,
      position: "STAFF",
      employmentStatus: "RESIGNED",
    }),
    "/onboarding",
  );
  assert.equal(
    session.getHomePath({ activeStoreId: null, position: "GUEST" }),
    "/onboarding",
  );
  assert.throws(() =>
    session.getHomePath({ storeId: 1, position: "UNRECOGNIZED" }),
  );
});

test("OAuth callback consumes matching PKCE request once and rejects replay, expiry and mismatch", async () => {
  const url = new URL(await oauth.createOAuthRequest());
  const request = JSON.parse(sessionStorage.getItem("rssol.oauth"));
  assert.equal(url.pathname, "/api/auth/kakao/login");
  assert.equal(
    url.searchParams.get("redirect_uri"),
    "http://localhost:5174/auth/kakao/callback",
  );
  assert.equal(url.searchParams.get("state"), request.state);
  assert.ok(url.searchParams.get("code_challenge"));
  assert.equal(url.searchParams.has("accessToken"), false);
  const payload = oauth.consumeOAuthCallback(
    "#ticket=opaque-one-time&state=" + request.state,
  );
  assert.equal(payload.codeVerifier, request.verifier);
  assert.throws(() =>
    oauth.consumeOAuthCallback(
      "#ticket=opaque-one-time&state=" + request.state,
    ),
  );
  sessionStorage.setItem(
    "rssol.oauth",
    JSON.stringify({ ...request, createdAt: 0 }),
  );
  assert.throws(() =>
    oauth.consumeOAuthCallback("#ticket=opaque&state=" + request.state),
  );
  sessionStorage.setItem("rssol.oauth", JSON.stringify(request));
  assert.throws(() => oauth.consumeOAuthCallback("#ticket=opaque&state=wrong"));
});

test("a response begun by a previous account is not delivered to the new account", async () => {
  session.saveSession({ accessToken: "account-a" });
  let finish;
  adapter = (config) =>
    new Promise((resolve) => {
      finish = () => resolve(ok(config, { owner: "a" }));
    });
  const pending = api.get("probe");
  await new Promise((resolve) => setTimeout(resolve, 0));
  session.saveSession({ accessToken: "account-b" });
  finish();
  await assert.rejects(pending, (error) => axios.isCancel(error));
});

test("logout during refresh cannot restore the previous session", async () => {
  session.saveSession({ accessToken: "expired", refreshToken: "refresh-a" });
  let finish;
  adapter = (config) =>
    new Promise((resolve) => {
      finish = () => resolve(ok(config, { accessToken: "refreshed-a" }));
    });
  const pending = refreshToken();
  await new Promise((resolve) => setTimeout(resolve, 0));
  session.clearSession();
  finish();
  await assert.rejects(pending);
  assert.equal(localStorage.getItem("accessToken"), null);
});

test("an old store response is ignored after switching stores without changing the token", async () => {
  session.saveSession({ accessToken: "same-account" });
  let finish;
  adapter = (config) => new Promise((resolve) => {
    finish = () => resolve(ok(config, { storeId: "previous" }));
  });
  const pending = api.get("probe");
  await new Promise((resolve) => setTimeout(resolve, 0));
  session.invalidateStoreSession();
  finish();
  await assert.rejects(pending, (error) => axios.isCancel(error));
});

test("concurrent expired requests share one refresh and retry with the renewed token", async () => {
  session.saveSession({ accessToken: "expired", refreshToken: "refresh-a" });
  let refreshes = 0;
  adapter = async (config) => {
    if (config.url === "auth/refresh-token") {
      refreshes += 1;
      await new Promise((resolve) => setTimeout(resolve, 5));
      return ok(config, { accessToken: "renewed" });
    }
    if (config.headers.Authorization === "Bearer expired")
      return reject(config, 401);
    return ok(config, { safe: true });
  };
  const results = await Promise.all([api.get("probe"), api.get("probe")]);
  assert.equal(refreshes, 1);
  assert.equal(results.length, 2);
  assert.equal(localStorage.getItem("accessToken"), "renewed");
});

test("UI errors omit request headers and logout always clears local credentials on network failure", async () => {
  session.saveSession({
    accessToken: "do-not-log",
    refreshToken: "do-not-log-refresh",
  });
  adapter = (config) => reject(config, 500);
  await assert.rejects(
    api.get("probe"),
    (error) => !error.config && !JSON.stringify(error).includes("do-not-log"),
  );
  assert.deepEqual(await logout(), { serverRevoked: false });
  assert.equal(localStorage.getItem("accessToken"), null);
});

test("shift-change policy failures preserve bounded typed issues without leaking response or credential fields", async () => {
  session.saveSession({ accessToken: "secret-do-not-copy", refreshToken: "refresh-do-not-copy" });
  adapter = config => Promise.reject(new axios.AxiosError("request failed", "ERR_BAD_RESPONSE", config, null, {
    config, status: 422, headers: {}, data: { error: "SCHEDULE_CONSTRAINT_VIOLATION", message: "근무 조건을 확인해주세요.",
      accessToken: "response-secret", data: { issues: [{ code: "WEEKLY_CAP", message: "주간 상한을 초과했습니다.", memberId: 102, severity: "ERROR", privateValue: "do-not-copy" }] } },
  }));
  await assert.rejects(api.post("shift-changes/41/review", {}), error => {
    assert.equal(error.response.data.code, "SCHEDULE_CONSTRAINT_VIOLATION");
    assert.deepEqual(error.response.data.issues, [{ code: "WEEKLY_CAP", message: "주간 상한을 초과했습니다.", seatId: null, memberId: 102, severity: "ERROR" }]);
    assert.equal(JSON.stringify(error).includes("do-not-copy"), false); assert.equal(error.config, undefined); return true;
  });
});

test("late OAuth exchange cannot replace an account logged in after the exchange started", async () => {
  session.clearSession();
  let finish;
  adapter = (config) => new Promise((resolve) => {
    finish = () => resolve(ok(config, { accessToken: "old-oauth-account", refreshToken: "old-refresh" }));
  });
  const pending = oauth.exchangeOAuthTicket({ ticket: "ticket", codeVerifier: "verifier", state: "state" });
  await new Promise((resolve) => setTimeout(resolve, 0));
  session.saveSession({ accessToken: "new-account", refreshToken: "new-refresh" });
  finish();
  await assert.rejects(pending, (error) => axios.isCancel(error));
  assert.equal(localStorage.getItem("accessToken"), "new-account");
  assert.equal(localStorage.getItem("refreshToken"), "new-refresh");
});

test("late development-token response is cancelled after logout or account change", async () => {
  const enabled = authConfig.devLoginEnabled;
  authConfig.devLoginEnabled = true;
  try {
    let finish;
    adapter = (config) => new Promise((resolve) => {
      finish = () => resolve(ok(config, "previous-dev-account"));
    });
    const pending = getDevToken("synthetic@example.invalid");
    await new Promise((resolve) => setTimeout(resolve, 0));
    session.clearSession();
    session.saveSession({ accessToken: "new-account" });
    finish();
    await assert.rejects(pending, (error) => axios.isCancel(error));
    assert.equal(localStorage.getItem("accessToken"), "new-account");
  } finally { authConfig.devLoginEnabled = enabled; }
});

test("an old store mutation receiving 401 is cancelled instead of replayed in the new store", async () => {
  session.saveSession({ accessToken: "same-account", refreshToken: "refresh-a" });
  let fail;
  let calls = 0;
  adapter = (config) => {
    calls += 1;
    return new Promise((resolve, rejectResponse) => {
      fail = () => reject(config, 401).catch(rejectResponse);
    });
  };
  const pending = api.patch("store-settings", { previousStore: true });
  await new Promise((resolve) => setTimeout(resolve, 0));
  session.invalidateStoreSession();
  fail();
  await assert.rejects(pending, (error) => axios.isCancel(error));
  assert.equal(calls, 1);
  assert.equal(localStorage.getItem("accessToken"), "same-account");
});

test("switching stores while refresh is pending neither replays the old mutation nor clears the current session", async () => {
  session.saveSession({ accessToken: "expired", refreshToken: "refresh-a" });
  let finishRefresh;
  let mutations = 0;
  adapter = (config) => {
    if (config.url === "auth/refresh-token") return new Promise((resolve) => {
      finishRefresh = () => resolve(ok(config, { accessToken: "renewed-old-context" }));
    });
    mutations += 1;
    return reject(config, 401);
  };
  const pending = api.patch("store-settings", { previousStore: true });
  await new Promise((resolve) => setTimeout(resolve, 0));
  session.invalidateStoreSession();
  finishRefresh();
  await assert.rejects(pending);
  assert.equal(mutations, 1);
  assert.equal(localStorage.getItem("accessToken"), "expired");
  assert.equal(localStorage.getItem("refreshToken"), "refresh-a");
});

test("late OAuth rejection is cancelled without clearing the replacement account", async () => {
  session.clearSession();
  let fail;
  adapter = (config) => new Promise((resolve, rejectResponse) => {
    fail = () => rejectResponse(new axios.AxiosError("network failure", "ERR_NETWORK", config));
  });
  const pending = oauth.exchangeOAuthTicket({ ticket: "ticket", codeVerifier: "verifier", state: "state" });
  await new Promise((resolve) => setTimeout(resolve, 0));
  session.saveSession({ accessToken: "replacement", refreshToken: "replacement-refresh" });
  fail();
  await assert.rejects(pending, (error) => axios.isCancel(error));
  assert.equal(localStorage.getItem("accessToken"), "replacement");
  assert.equal(localStorage.getItem("refreshToken"), "replacement-refresh");
});

test("late development-login rejection is cancelled without clearing the replacement account", async () => {
  const enabled = authConfig.devLoginEnabled;
  authConfig.devLoginEnabled = true;
  try {
    let fail;
    adapter = (config) => new Promise((resolve, rejectResponse) => {
      fail = () => reject(config, 401).catch(rejectResponse);
    });
    const pending = getDevToken("synthetic@example.invalid");
    await new Promise((resolve) => setTimeout(resolve, 0));
    session.saveSession({ accessToken: "replacement", refreshToken: "replacement-refresh" });
    fail();
    await assert.rejects(pending, (error) => axios.isCancel(error));
    assert.equal(localStorage.getItem("accessToken"), "replacement");
    assert.equal(localStorage.getItem("refreshToken"), "replacement-refresh");
  } finally { authConfig.devLoginEnabled = enabled; }
});

test("refresh service failure preserves the session and does not replay the mutation", async () => {
  session.saveSession({ accessToken: "expired", refreshToken: "valid-refresh" });
  const sent = [];
  adapter = (config) => {
    sent.push(config.url);
    return reject(config, config.url === "auth/refresh-token" ? 503 : 401);
  };
  await assert.rejects(api.post("todos", { content: "test" }), (e) => e.response.status === 503 && !e.config);
  assert.deepEqual(sent, ["todos", "auth/refresh-token"]);
  assert.equal(localStorage.getItem("refreshToken"), "valid-refresh");
});

test("a store switch from a second tab invalidates even an already resolving response", async () => {
  session.saveSession({ accessToken: "same-account" });
  let finish;
  adapter = (config) => new Promise((resolve) => { finish = () => resolve(ok(config, {})); });
  const pending = api.get("probe");
  await new Promise((resolve) => setTimeout(resolve, 0));
  localStorage.setItem(session.STORE_CHANGE_KEY, "new-tab-selection");
  finish();
  await assert.rejects(pending, (e) => axios.isCancel(e));
});

test('employee demo token stays in this tab and never overwrites the owner or native session', async () => {
  const { beginDemoTab, getAuthStorage } = await import('../src/services/authStorage.js');
  session.saveSession({ accessToken: 'owner-access', refreshToken: 'owner-refresh', userId: 12 });
  const ownerMessages = native.length;
  localStorage.setItem('scheduleConfig', 'owner-working-copy');
  beginDemoTab(); session.clearSession();
  session.saveSession({ accessToken: 'synthetic-staff-access', userId: 101 });
  assert.equal(localStorage.getItem('accessToken'), 'owner-access');
  assert.equal(localStorage.getItem('refreshToken'), 'owner-refresh');
  assert.equal(localStorage.getItem('userId'), '12');
  assert.equal(localStorage.getItem('scheduleConfig'), 'owner-working-copy');
  assert.equal(getAuthStorage(), sessionStorage);
  assert.equal(sessionStorage.getItem('accessToken'), 'synthetic-staff-access');
  assert.equal(sessionStorage.getItem('refreshToken'), null);
  assert.equal(native.length, ownerMessages);
  adapter = async config => {
    assert.equal(config.headers.Authorization, 'Bearer synthetic-staff-access');
    return ok(config, { safe: true });
  };
  await api.get('auth/me');
  session.clearSession();
  assert.equal(getAuthStorage(), sessionStorage);
  assert.equal(getAuthStorage().getItem('accessToken'), null);
  assert.equal(localStorage.getItem('accessToken'), 'owner-access');
  assert.equal(native.length, ownerMessages);
});

test('expired employee demo never refreshes with owner credentials or clears owner login', async () => {
  const { beginDemoTab } = await import('../src/services/authStorage.js');
  session.saveSession({ accessToken: 'owner-access', refreshToken: 'owner-refresh', userId: 12 });
  beginDemoTab(); session.clearSession();
  session.saveSession({ accessToken: 'expired-demo', userId: 101 });
  const requests = [];
  adapter = config => { requests.push(config.url); return reject(config, 401); };
  await assert.rejects(api.get('auth/me'));
  assert.deepEqual(requests, ['auth/me']);
  assert.equal(sessionStorage.getItem('accessToken'), null);
  assert.equal(localStorage.getItem('accessToken'), 'owner-access');
  assert.equal(localStorage.getItem('refreshToken'), 'owner-refresh');
});

test('store invalidation in employee demo remains tab-local', async () => {
  const { beginDemoTab } = await import('../src/services/authStorage.js');
  localStorage.setItem(session.STORE_CHANGE_KEY, 'owner-revision');
  beginDemoTab(); session.clearSession();
  session.saveSession({ accessToken: 'demo-access', userId: 101 });
  session.invalidateStoreSession();
  assert.equal(localStorage.getItem(session.STORE_CHANGE_KEY), 'owner-revision');
  assert.ok(sessionStorage.getItem(session.STORE_CHANGE_KEY));
});
