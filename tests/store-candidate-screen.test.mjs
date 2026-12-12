import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { createHash } from "node:crypto";
import { transformSync } from "../node_modules/esbuild/lib/main.js";
import * as drafts from "../src/services/storeCandidateDraft.js";
import { createOwnerRegistrationClient, createOwnerRegistrationOutbox } from "../src/services/ownerRegistrationClient.js";
import { validCoordinates } from "../src/services/locationSecurity.js";

const compile = path => transformSync(fs.readFileSync(new URL(path, import.meta.url), "utf8"), { loader: "jsx", format: "cjs", jsx: "automatic" }).code;
const editorCode = compile("../src/components/mypage/StoreCandidateEditor.jsx");
const hookCode = compile("../src/hooks/useOwnerRegistration.js");
const onboardingCode = compile("../src/pages/auth/Onboarding.jsx");
const manageCode = compile("../src/pages/owner/mypage/ManageStore.jsx");
const id = "00000000-0000-4000-8000-000000000001";
const notFound = () => Object.assign(Error("not found"), { response: { status: 404 } });
const deferred = () => { let resolve; const promise = new Promise(done => { resolve = done; }); return { promise, resolve }; };

function runtime() {
  const hooks = [], effects = [];
  let cursor = 0, current, renderComponent;
  const equal = (a, b) => a?.length === b?.length && a.every((value, index) => value === b[index]);
  const react = {
    useState(initial) {
      const index = cursor++;
      if (!hooks[index]) hooks[index] = { value: typeof initial === "function" ? initial() : initial };
      return [hooks[index].value, value => { hooks[index].value = typeof value === "function" ? value(hooks[index].value) : value; }];
    },
    useRef(initial) { const index = cursor++; if (!hooks[index]) hooks[index] = { current: initial }; return hooks[index]; },
    useCallback(callback, deps) { const index = cursor++; if (!hooks[index] || !equal(hooks[index].deps, deps)) hooks[index] = { callback, deps }; return hooks[index].callback; },
    useEffect(setup, deps) {
      const index = cursor++;
      if (!hooks[index] || !equal(hooks[index].deps, deps)) {
        const previous = hooks[index]; hooks[index] = { setup, deps, effect: true };
        effects.push(() => { previous?.cleanup?.(); hooks[index].cleanup = setup(); });
      }
    },
  };
  const jsx = (type, props) => ({ type, props });
  const load = (code, modules, globals = {}) => {
    const module = { exports: {} };
    vm.runInNewContext(code, { module, exports: module.exports,
      require: name => { if (name === "react") return { __esModule: true, ...react };
        if (name === "react/jsx-runtime") return { __esModule: true, jsx, jsxs: jsx, Fragment: "fragment" };
        assert.ok(Object.hasOwn(modules, name), `mock ${name}`); return { __esModule: true, ...modules[name] }; },
      navigator: { onLine: true }, alert() {}, ...globals });
    return module.exports.default;
  };
  const all = node => !node || typeof node !== "object" ? [] : Array.isArray(node) ? node.flatMap(all) : [node, ...all(node.props?.children)];
  const find = predicate => all(current).find(predicate);
  const render = () => { cursor = 0; current = renderComponent(); return current; };
  const flush = async () => { for (let i = 0; i < 5; i++) { while (effects.length) effects.shift()(); await new Promise(resolve => setImmediate(resolve)); render(); } };
  return { load, find, render, flush,
    start(component) { renderComponent = component; render(); },
    input(label) { const node = find(node => node.props?.["aria-label"] === label); assert.ok(node, `input ${label}`); return node; },
    button(label) { const node = find(node => node.type === "button" && node.props.children === label); assert.ok(node, `button ${label}`); return node; },
    replayEffects() { for (const hook of hooks) if (hook.effect) { hook.cleanup?.(); hook.cleanup = hook.setup(); } },
  };
}

function editorScreen() {
  const s = runtime(), calls = [];
  let draft = drafts.emptyStoreCandidateDraft(), version = 0, observeCount = 0;
  const service = { async searchStoreCandidates(params) { calls.push(params); return { provider: "SBIZ", items: [
    { sourceId: "a", name: "<b>같은카페</b>", address: "서울 강남구", category: "카페", latitude: 37.5, longitude: 127 },
    { sourceId: "b", name: "같은카페", address: "서울 중구", category: "카페", latitude: 37.6, longitude: 126.9 }], page: params.page, hasNext: true, partial: true }; } };
  const Component = s.load(editorCode, {
    "../../services/StoreCandidateService.js": { searchStoreCandidates: params => service.searchStoreCandidates(params) },
    "../../services/storeCandidateDraft.js": drafts,
    "../../services/locationSecurity.js": { validCoordinates, observeBrowserLocation: async () => { observeCount++; return { latitude: 37.4, longitude: 127.1 }; } },
    "../../services/session.js": { getSessionVersion: () => version },
    "../../styles/storeRegistration.css": {},
  }, { window: { isSecureContext: true } });
  s.start(() => Component({ value: draft, onChange: value => { draft = value; } }));
  const change = (label, value) => { s.input(label).props.onChange({ target: { value } }); s.render(); };
  return { ...s, calls, service, change, draft: () => draft, observations: () => observeCount, setVersion: value => { version = value; } };
}

test("actual candidate editor observes location only on explicit search, keeps ambiguous candidates separate, and requires location confirmation", async () => {
  const s = editorScreen(); await s.flush(); assert.equal(s.observations(), 0);
  s.change("찾을 매장 이름", "같은카페"); s.button("내 위치 주변 검색").props.onClick(); await s.flush();
  assert.equal(s.observations(), 1); assert.equal(s.calls[0].latitude, 37.4); assert.equal(s.draft().name, "");
  s.input("후보 선택: 같은카페 / 서울 중구").props.onClick(); s.render();
  assert.equal(s.draft().address, "서울 중구"); assert.equal(s.draft().latitude, "37.6"); assert.equal(s.draft().confirmed, false);
  s.input("매장 위치 확인").props.onChange({ target: { checked: true } }); s.render();
  assert.equal(s.draft().confirmed, true);
  s.change("매장 주소", "직접 확인한 중구 주소"); assert.equal(s.draft().confirmed, false);
  s.input("매장 위치 확인").props.onChange({ target: { checked: true } }); s.render();
  s.change("매장 위도", "37.61"); assert.equal(s.draft().confirmed, false);
  s.button("다음 결과 더 조회").props.onClick(); await s.flush(); assert.equal(s.calls[1].page, 2);
  s.change("네이버 지도 공유 링크", "https://naver.me/example");
  assert.equal(s.find(node => node.type === "a").props.rel, "noopener noreferrer"); assert.equal(s.calls.length, 2);
  s.button("위치는 나중에 설정하기").props.onClick(); s.render();
  assert.equal(s.draft().name, "같은카페"); assert.equal(s.draft().latitude, ""); assert.equal(s.draft().confirmed, false);
  assert.equal(s.input("매장 위치 확인").props.disabled, true);
});

test("actual candidate editor ignores late responses after a query edit and keeps manual input on lookup failure", async () => {
  const s = editorScreen(); await s.flush(); const pending = deferred();
  s.service.searchStoreCandidates = () => pending.promise;
  s.change("찾을 매장 이름", "첫번째"); s.change("검색 중심 위도", "37.5"); s.change("검색 중심 경도", "127");
  s.button("입력한 중심 주변 검색").props.onClick();
  s.change("찾을 매장 이름", "두번째");
  pending.resolve({ items: [{ name: "첫번째", address: "옛 결과" }], page: 1 }); await s.flush();
  assert.equal(s.find(node => node.props?.["aria-label"]?.startsWith("후보 선택:")), undefined);
  s.change("매장 이름", "수동 매장");
  s.service.searchStoreCandidates = async () => { throw Object.assign(Error("unavailable"), { response: { status: 503 } }); };
  s.button("입력한 중심 주변 검색").props.onClick(); await s.flush();
  assert.equal(s.draft().name, "수동 매장"); assert.ok(s.find(node => typeof node.props?.children === "string" && node.props.children.includes("직접 입력해 등록")));
});

function onboardingScreen({ saved = new Map(), initialUser, manage = false, routeState = null, demoAvailability = 'unavailable' } = {}) {
  const s = runtime(), calls = [], navigation = [], navigator = { onLine: true };
  const location = { pathname: "/owner/mypage/managestore", state: routeState };
  const navigate = (...args) => { navigation.push(args); location.state = args[1]?.state ?? null; };
  let version = 0, invalidations = 0;
  const outbox = createOwnerRegistrationOutbox({ getItem: key => saved.get(key) || null, setItem: (key, value) => saved.set(key, value), removeItem: key => saved.delete(key) });
  const api = {
    async get(path) { calls.push(["get", path]); throw notFound(); },
    async post(path, payload) { calls.push(["post", path, payload]); return { data: { requestId: payload.requestId, storeId: 20, storeName: payload.name } }; },
  };
  const client = createOwnerRegistrationClient({ api, outbox, createId: () => id,
    hashBody: async body => createHash("sha256").update(JSON.stringify(body)).digest("hex") });
  const service = { ownerRegistrationClient: client,
    getOwnerRegistrationContext: async () => ({ userId: initialUser ? await initialUser() : 7, storeId: null }) };
  const session = { getSessionVersion: () => version, invalidateStoreSession: () => { version++; invalidations++; } };
  const useOwnerRegistration = s.load(hookCode, { "../services/StoreCandidateService.js": service, "../services/session.js": session }, { navigator });
  const Component = s.load(manage ? manageCode : onboardingCode, manage ? {
    "react-router-dom": { useLocation: () => location, useNavigate: () => navigate },
    "../../../services/MypageService.js": { getOwnerStoreList: async () => [], deleteOwnerStore: async () => {} },
    "../../../components/mypage/StoreCandidateEditor.jsx": { default: "StoreCandidateEditor" },
    "../../../hooks/useOwnerRegistration.js": { default: useOwnerRegistration },
    "../../../services/storeCandidateDraft.js": drafts,
    "../../../components/layout/header/TopBar.jsx": { default: "TopBar" },
    "../../../components/mypage/StoreItem.jsx": { default: "StoreItem" },
    "../../../assets/icons/AddIcon.jsx": { default: "AddIcon" },
    "../../../components/common/Modal.jsx": { default: "Modal" },
    "../../../components/common/Button.jsx": { default: "OldButton" },
    "../../../components/common/Toast.jsx": { default: "Toast" },
  } : {
    "react-router-dom": { useNavigate: () => navigate },
    "../../services/AuthService.js": { logout: async () => {} },
    "../../services/OnboardingService.js": { onboardingStaff: async () => { calls.push(["staff"]); } },
    "../../components/mypage/BankSelect.jsx": { default: "BankSelect" },
    "../../components/mypage/StoreCandidateEditor.jsx": { default: "StoreCandidateEditor" },
    "../../hooks/useOwnerRegistration.js": { default: useOwnerRegistration },
    "../../services/storeCandidateDraft.js": drafts,
    "@ant-design/icons": { CaretDownFilled: "Icon", ClockCircleOutlined: "Icon", PlusCircleOutlined: "Icon" },
    "../../components/common/BackButton.jsx": { default: "BackButton" },
    "../../components/login/OnboardingBtn.jsx": { default: "RoleButton" },
    "../../components/common/TimeRangeSelect.jsx": { default: "TimeRangeSelect" },
    "../../components/common/ToggleHeader.jsx": { default: "ToggleHeader" },
    "../../components/home/DemoResetPanel.jsx": { default: "DemoResetPanel" },
  });
  s.start(() => Component());
  const change = (label, value) => { const input = s.input(label); input.props.onChange({ target: { name: input.props.name, value } }); s.render(); };
  const fillOwner = async ({ confirmed = true } = {}) => {
    s.find(node => node.type === "RoleButton" && node.props.value === "owner").props.onClick("owner"); s.render();
    await s.button("사장님으로 계속하기").props.onClick(); s.render();
    s.find(node => node.type === "StoreCandidateEditor").props.onChange({ ...drafts.draftFromStoreCandidate({ name: "매장", address: "서울 중구", latitude: 37.5, longitude: 127 }), confirmed }); s.render();
    change("매장 전화번호", "0212345678"); change("사업자 등록 번호", "1234567890"); change("입사 날짜", "2026-12-09");
    await s.button("다음").props.onClick(); s.render();
  };
  const flush = async () => {
    await s.flush();
    const panel = s.find(node => node.type === 'DemoResetPanel');
    if (panel) { panel.props.onAvailabilityChange(demoAvailability); await s.flush(); }
  };
  return { ...s, flush, calls, api, service, outbox, saved, navigation, navigator, fillOwner,
    setVersion: value => { version = value; }, invalidations: () => invalidations };
}

test('eligible first Kakao signup offers one demo store before ordinary registration, using authenticated identity', async () => {
  const s = onboardingScreen({ demoAvailability: 'available' }); await s.flush();
  const panel = s.find(node => node.type === 'DemoResetPanel');
  assert.equal(panel.props.userId, 7); assert.equal(panel.props.storeId, null);
  assert.equal(panel.props.blocked, false);
  assert.equal(s.find(node => node.type === 'RoleButton'), undefined);
  assert.equal(s.find(node => node.type === 'StoreCandidateEditor'), undefined);
  assert.equal(s.calls.length, 0);
  const chooseOrdinary = s.button('일반 매장 직접 등록하기').props.onClick;
  panel.props.onActivityChange(true); chooseOrdinary(); s.render();
  assert.ok(s.find(node => node.type === 'DemoResetPanel'));
  assert.equal(s.button('일반 매장 직접 등록하기').props.disabled, true);
  panel.props.onActivityChange(false); s.render();
  s.button('일반 매장 직접 등록하기').props.onClick(); s.render();
  assert.equal(s.find(node => node.type === 'DemoResetPanel'), undefined);
  assert.ok(s.find(node => node.type === 'RoleButton'));
});

test('uncertain ordinary registration blocks demo bootstrap until the old result is resolved', async () => {
  const saved = new Map([['rssol.owner-registration.pending.v1:7', JSON.stringify({ version: 1, requestId: id, hash: 'f'.repeat(64) })]]);
  const s = onboardingScreen({ saved, demoAvailability: 'available' }); await s.flush();
  assert.equal(s.find(node => node.type === 'DemoResetPanel').props.blocked, true);
  assert.ok(s.button('매장 등록 처리 결과 다시 확인'));
  assert.equal(s.calls.filter(call => call[0] === 'post').length, 0);
});

test('ordinary onboarding remains accessible when the demo API is unsupported or temporarily unavailable', async () => {
  for (const demoAvailability of ['unavailable', 'error']) {
    const s = onboardingScreen({ demoAvailability }); await s.flush();
    if (demoAvailability === 'error') { s.button('일반 매장 직접 등록하기').props.onClick(); s.render(); }
    assert.ok(s.find(node => node.type === 'RoleButton'));
    await s.fillOwner();
    assert.ok(s.button('입력 완료'));
    assert.equal(s.calls.filter(call => call[0] === 'post').length, 0);
  }
});

test("actual owner onboarding rejects unconfirmed coordinates and locks same-tick double registration", async () => {
  const s = onboardingScreen(); await s.flush(); await s.fillOwner({ confirmed: false });
  assert.ok(s.find(node => node.type === "StoreCandidateEditor")); assert.equal(s.calls.length, 0);
  s.find(node => node.type === "StoreCandidateEditor").props.onChange({ ...drafts.draftFromStoreCandidate({ name: "매장", address: "서울 중구", latitude: 37.5, longitude: 127 }), confirmed: true }); s.render();
  await s.button("다음").props.onClick(); s.render();
  const pending = deferred(); s.api.post = async (path, payload) => { s.calls.push(["post", path, payload]); await pending.promise; return { data: { requestId: payload.requestId, storeId: 20 } }; };
  const click = s.button("입력 완료").props.onClick; click(); click(); await s.flush();
  assert.equal(s.calls.filter(call => call[0] === "post").length, 1);
  pending.resolve(); await s.flush();
  assert.equal(s.navigation.length, 1); assert.equal(s.invalidations(), 1); assert.equal(s.saved.size, 0);
  assert.equal(s.calls[0][2].locationConfirmed, true); assert.equal(s.calls[0][2].storeSetting.openTime, "09:00");
});

test("actual owner onboarding recovers a lost response with GET and never repeats POST on result-check click", async () => {
  const s = onboardingScreen(); await s.flush(); await s.fillOwner();
  s.api.post = async (path, payload) => { s.calls.push(["post", path, payload]); throw Error("response lost"); };
  s.api.get = async path => { s.calls.push(["get", path]); throw Error("temporary read failure"); };
  s.button("입력 완료").props.onClick(); await s.flush();
  assert.equal(s.saved.size, 1);
  s.api.get = async path => { s.calls.push(["get", path]); return { data: { requestId: id, storeId: 20 } }; };
  s.button("매장 등록 처리 결과 다시 확인").props.onClick(); await s.flush();
  assert.equal(s.calls.filter(call => call[0] === "post").length, 1); assert.equal(s.navigation.length, 1); assert.equal(s.saved.size, 0);
});

test("reloaded owner onboarding never automatically POSTs; an explicit unchanged submission uses the stored UUID", async () => {
  const first = onboardingScreen(); await first.flush(); await first.fillOwner();
  first.api.post = async (path, payload) => { first.calls.push(["post", path, payload]); throw Error("lost"); };
  first.button("입력 완료").props.onClick(); await first.flush();
  const restored = onboardingScreen({ saved: first.saved }); await restored.flush();
  assert.equal(restored.calls.filter(call => call[0] === "post").length, 0);
  await restored.fillOwner(); restored.button("입력 완료").props.onClick(); await restored.flush();
  const payload = restored.calls.find(call => call[0] === "post")[2];
  assert.equal(payload.requestId, first.calls.find(call => call[0] === "post")[2].requestId);
  assert.equal(restored.calls.filter(call => call[0] === "post").length, 1);
});

test("actual onboarding stops navigation and follow-up GET after a session change during POST", async () => {
  const s = onboardingScreen(); await s.flush(); await s.fillOwner(); const pending = deferred();
  s.api.post = async (path, payload) => { s.calls.push(["post", path, payload]); await pending.promise; throw Error("late response"); };
  s.button("입력 완료").props.onClick(); await s.flush(); s.setVersion(1); pending.resolve(); await s.flush();
  assert.equal(s.navigation.length, 0); assert.equal(s.calls.filter(call => call[0] === "get").length, 0); assert.equal(s.saved.size, 1);
});

test("actual registration hook discards the first StrictMode setup's late auth result", async () => {
  const first = deferred(), second = deferred(); let authCalls = 0;
  const saved = new Map([["rssol.owner-registration.pending.v1:7", JSON.stringify({ version: 1, requestId: id, hash: "f".repeat(64) })]]);
  const s = onboardingScreen({ saved, initialUser: () => (++authCalls === 1 ? first.promise : second.promise) });
  await s.flush(); s.replayEffects();
  first.resolve(7); await s.flush(); assert.equal(s.navigation.length, 0);
  assert.equal(s.calls.length, 0);
  second.resolve(8); await s.flush();
  assert.equal(s.outbox.read(7).requestId, id); assert.equal(s.calls.length, 0); assert.equal(s.navigation.length, 0);
});

test("actual owner onboarding sends no request while offline", async () => {
  const s = onboardingScreen(); await s.flush(); await s.fillOwner(); s.navigator.onLine = false;
  s.button("입력 완료").props.onClick(); await s.flush();
  assert.equal(s.calls.length, 0); assert.equal(s.saved.size, 0);
});

test("actual add-store handler supports manual registration without coordinates and sends one atomic POST", async () => {
  const s = onboardingScreen({ manage: true }); await s.flush();
  s.input("매장 추가 등록").props.onClick(); s.render();
  s.find(node => node.type === "StoreCandidateEditor").props.onChange(drafts.draftFromStoreCandidate({ name: "수동 매장", address: "본인 확인 주소", category: "소매점" })); s.render();
  for (const [label, value] of [["매장 전화번호", "0212345678"], ["사업자 등록 번호", "1234567890"], ["입사 날짜", "2026-12-09"]]) {
    s.input(label).props.onChange({ target: { value } }); s.render();
  }
  const pending = deferred();
  s.api.post = async (path, payload) => { s.calls.push(["post", path, payload]); await pending.promise; return { data: { requestId: payload.requestId, storeId: 30, locationConfigured: false } }; };
  const submit = s.button("추가하기").props.onClick; submit(); submit(); await s.flush();
  assert.equal(s.calls.filter(call => call[0] === "post").length, 1);
  assert.equal(s.calls[0][1], "owner-registrations"); assert.equal(s.calls[0][2].locationConfirmed, false);
  pending.resolve(); await s.flush(); assert.equal(s.invalidations(), 1); assert.equal(s.saved.size, 0);
  assert.deepEqual(JSON.parse(JSON.stringify(s.navigation[0][1].state)), { ownerRegistrationComplete: true, ownerRegistrationLocationConfigured: false });
});

test("add-store completion notice survives the store-boundary remount using only one-time boolean route flags", async () => {
  const s = onboardingScreen({ manage: true, routeState: { ownerRegistrationComplete: true, ownerRegistrationLocationConfigured: false } });
  await s.flush();
  assert.ok(s.find(node => node.type === "p" && node.props?.role === "status" && node.props.children.includes("매장 설정에서 출퇴근 위치")));
  assert.equal(s.navigation.length, 1); assert.equal(s.navigation[0][1].state, null);
  assert.equal(s.calls.length, 0);
});

test("actual onboarding provides a safe initialization retry after auth-read failure", async () => {
  let attempts = 0;
  const s = onboardingScreen({ initialUser: async () => { if (++attempts === 1) throw Error("auth read unavailable"); return 7; } });
  await s.flush();
  s.find(node => node.type === "RoleButton" && node.props.value === "owner").props.onClick("owner"); s.render();
  s.button("등록 상태 다시 확인").props.onClick(); await s.flush();
  assert.equal(attempts, 2); assert.equal(s.calls.length, 0);
});
