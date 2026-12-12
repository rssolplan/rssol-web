import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { transformSync } from '../node_modules/esbuild/lib/main.js';
import { screenRuntime } from './helpers/screen-runtime.mjs';
import { getPartTimeLabel } from '../src/services/schedulePlanDraft.js';
import * as locationDraft from '../src/services/storeLocationDraft.js';

const compile = path => transformSync(fs.readFileSync(new URL(path, import.meta.url), 'utf8'), { loader: 'jsx', format: 'cjs', jsx: 'automatic' }).code;
const storeCode = compile('../src/pages/owner/StoreSettings.jsx');
const locationCode = compile('../src/components/mypage/StoreLocationSettings.jsx');
const deferred = () => { let resolve; const promise = new Promise(done => { resolve = done; }); return { promise, resolve }; };
const stored = (overrides = {}) => ({ storeId: 12, name: '시험 매장', address: '저장된 주소', phoneNumber: '0212345678', ...overrides });
const point = (overrides = {}) => ({ storeId: 12, address: '저장된 주소', configured: false, latitude: null, longitude: null, version: 0,
  policy: { radiusMeters: 100, maxAccuracyMeters: 50, maxAgeSeconds: 30 }, ...overrides });

function storeScreen(overrides = {}) {
  const s = screenRuntime(), navigation = [], writes = [], listeners = new Map();
  let version = 0;
  const service = {
    getOwnerStore: async () => stored(),
    getOwnerProfile: async () => ({ username: '점주', email: 'synthetic@example.invalid', businessRegistrationNumber: '1234567890' }),
    updateOwnerStore: async (name, address, phoneNumber) => { writes.push(['store', name, address, phoneNumber]); return stored({ name, address, phoneNumber }); },
    updateOwnerProfile: async (...args) => { writes.push(['profile', ...args]); },
    getActiveStoreSettings: async () => ({ openTime: '09:00', closeTime: '22:00', segments: [] }),
    updateActiveStoreSettings: async body => { writes.push(['settings', body]); },
    ...overrides,
  };
  function StoreLocationSettings() {}
  function PillToggle() {}
  const Component = s.load(storeCode, {
    'react-router-dom': { useNavigate: () => (...args) => navigation.push(args) },
    '@ant-design/icons': { ClockCircleOutlined: 'Icon', PlusCircleOutlined: 'Icon' },
    '../../services/MypageService.js': Object.fromEntries(['getOwnerStore', 'getOwnerProfile', 'updateOwnerStore', 'updateOwnerProfile'].map(name => [name, (...args) => service[name](...args)])),
    '../../services/schedulePlanDraft.js': { getPartTimeLabel },
    '../../services/StoreSettingService.js': Object.fromEntries(['getActiveStoreSettings', 'updateActiveStoreSettings'].map(name => [name, (...args) => service[name](...args)])),
    '../../services/session.js': { getSessionVersion: () => version, SESSION_EVENT: 'session-changed' },
    '../../styles/storeRegistration.css': {},
    '../../components/layout/header/TopBar.jsx': { default: 'TopBar' },
    '../../components/common/TimeRangeSelect.jsx': { default: 'TimeRangeSelect' },
    '../../components/common/ToggleHeader.jsx': { default: 'ToggleHeader' },
    '../../components/common/PillToggle.jsx': { default: PillToggle },
    '../../components/mypage/StoreLocationSettings.jsx': { default: StoreLocationSettings },
  }, { window: { addEventListener: (name, callback) => listeners.set(name, callback), removeEventListener: name => listeners.delete(name) } });
  s.start(Component);
  return { ...s, service, navigation, writes, switchSession() { version++; listeners.get('session-changed')?.(); s.render(); } };
}

function locationScreen(overrides = {}) {
  const s = screenRuntime(), writes = [];
  let version = 0, observations = 0, props = { storeId: 12, address: '저장된 주소', savedAddress: '저장된 주소' };
  const service = {
    getStoreLocation: async () => point(),
    updateStoreLocation: async (storeId, body) => { writes.push([storeId, body]); return point({ ...body, configured: true, version: 1 }); },
    observeBrowserLocation: async () => { observations++; return { latitude: 37.5, longitude: 127, accuracyMeters: 12 }; },
    ...overrides,
  };
  const Component = s.load(locationCode, {
    '../../services/LocationService.js': { getStoreLocation: (...args) => service.getStoreLocation(...args), updateStoreLocation: (...args) => service.updateStoreLocation(...args) },
    '../../services/locationSecurity.js': { observeBrowserLocation: (...args) => service.observeBrowserLocation(...args) },
    '../../services/storeLocationDraft.js': locationDraft,
    '../../services/session.js': { getSessionVersion: () => version },
    '../../styles/storeRegistration.css': {},
  }, { window: { isSecureContext: true }, navigator: { geolocation: {} } });
  s.start(() => Component(props));
  return { ...s, service, writes, observations: () => observations, setVersion(value) { version = value; },
    setProps(next) { props = { ...props, ...next }; s.render(); } };
}

test('actual settings renders the normal server storeId independently of a failed profile', async () => {
  const wait = deferred();
  const s = storeScreen({ getOwnerProfile: () => wait.promise });
  await s.flush();
  assert.equal(s.component('StoreLocationSettings').props.storeId, 12);
  assert.equal(s.component('StoreLocationSettings').props.address, '저장된 주소');
  s.service.getOwnerProfile = async () => { throw Error('profile unavailable'); };
  wait.resolve(null); await s.flush();
  assert.ok(s.hasText('사업자 정보를 불러오지 못했습니다'));
  assert.equal(s.component('StoreLocationSettings').props.storeId, 12);
  assert.equal(s.button('매장 정보 저장').props.disabled, false);
  assert.equal(s.input('사업자 등록 번호').props.disabled, true);
  assert.equal(s.writes.length, 0);
});

test('failed or invalid store responses show an explicit location notice and recover by retry', async () => {
  for (const getOwnerStore of [async () => { throw Error('store unavailable'); }, async () => stored({ storeId: null })]) {
    const s = storeScreen({ getOwnerStore }); await s.flush();
    assert.ok(s.hasText('위치 설정을 표시하려면 매장 정보를 다시 조회'));
    assert.equal(s.button('매장 정보 저장').props.disabled, true);
    s.service.getOwnerStore = async () => stored();
    s.button('매장 정보 다시 조회').props.onClick(); await s.flush();
    assert.equal(s.component('StoreLocationSettings').props.storeId, 12);
    assert.equal(s.button('매장 정보 저장').props.disabled, false);
  }
});

test('late old-store/profile loads cannot overwrite a newly selected session/store', async () => {
  const storeWait = deferred(), profileWait = deferred();
  const s = storeScreen({ getOwnerStore: () => storeWait.promise, getOwnerProfile: () => profileWait.promise }); await s.flush();
  s.service.getOwnerStore = async () => stored({ storeId: 33, address: '새 매장 주소' });
  s.service.getOwnerProfile = async () => ({ businessRegistrationNumber: 'new-business' });
  s.switchSession(); await s.flush();
  storeWait.resolve(stored()); profileWait.resolve({ businessRegistrationNumber: 'old-business' }); await s.flush();
  assert.equal(s.component('StoreLocationSettings').props.storeId, 33);
  assert.equal(s.component('StoreLocationSettings').props.address, '새 매장 주소');
  assert.equal(s.input('사업자 등록 번호').props.value, 'new-business');
});

test('general save stays on screen, saves an address once, and reports a partial profile failure', async () => {
  const wait = deferred(), s = storeScreen(); await s.flush();
  s.change('매장 주소', '변경된 주소');
  s.service.updateOwnerStore = async (...args) => { s.writes.push(['store', ...args]); await wait.promise; return stored({ address: args[1] }); };
  s.service.updateOwnerProfile = async () => { throw Error('profile write failed'); };
  const save = s.button('매장 정보 저장').props.onClick;
  const first = save(), second = save();
  assert.equal(s.writes.length, 1);
  wait.resolve(); await Promise.all([first, second]); await s.flush();
  assert.equal(s.component('StoreLocationSettings').props.savedAddress, '변경된 주소');
  assert.ok(s.hasText('매장 정보와 주소는 저장했지만 사업자 정보 저장에 실패'));
  assert.equal(s.navigation.length, 0);
  assert.ok(s.hasText('매장 위치는 별도로 저장'));
});

test('location input is explicit, confirmation is required, and duplicate save taps make one PUT', async () => {
  const s = locationScreen(); await s.flush();
  assert.equal(s.observations(), 0); assert.equal(s.writes.length, 0);
  assert.ok(s.hasText('미설정'));
  assert.ok(s.button('매장 위치 저장').props.className.includes('rssol-registration-button--primary'));
  await s.button('매장 위치 저장').props.onClick(); await s.flush();
  assert.equal(s.writes.length, 0);
  await s.button('현재 기기 위치 입력').props.onClick(); await s.flush();
  assert.equal(s.observations(), 1); assert.equal(s.input('매장 위도').props.value, '37.5');
  assert.equal(s.input('실제 매장 위치 확인').props.checked, false);
  assert.equal(s.button('매장 위치 저장').props.disabled, true); assert.equal(s.writes.length, 0);
  s.change('실제 매장 위치 확인', true);
  const wait = deferred();
  s.service.updateStoreLocation = async (storeId, body) => { s.writes.push([storeId, body]); await wait.promise; return point({ ...body, configured: true, version: 1 }); };
  const save = s.button('매장 위치 저장').props.onClick;
  const first = save(), second = save(); assert.equal(s.writes.length, 1);
  wait.resolve(); await Promise.all([first, second]); await s.flush();
  assert.deepEqual(JSON.parse(JSON.stringify(s.writes[0])), [12, { address: '저장된 주소', latitude: 37.5, longitude: 127, confirmed: true, expectedVersion: 0 }]);
  assert.ok(s.hasText('저장 완료 · 출퇴근 위치 확인에 사용 중'));
  assert.equal(s.input('실제 매장 위치 확인').props.checked, false);
});

test('failed location PUT retains the draft and never reports a configured save', async () => {
  const s = locationScreen({ updateStoreLocation: async () => { throw Error('연결 실패'); } }); await s.flush();
  s.change('매장 위도', '37.5'); s.change('매장 경도', '127'); s.change('실제 매장 위치 확인', true);
  await s.button('매장 위치 저장').props.onClick(); await s.flush();
  assert.ok(s.hasText('연결 실패')); assert.ok(s.hasText('미설정'));
  assert.equal(s.input('매장 위도').props.value, '37.5');
  assert.equal(s.button('매장 위치 저장').props.disabled, false);
});

test('a 200 response without configured:true or with another store cannot claim save success', async () => {
  for (const result of [point(), point({ configured: true, storeId: 33 })]) {
    const s = locationScreen({ updateStoreLocation: async () => result }); await s.flush();
    s.change('매장 위도', '37.5'); s.change('매장 경도', '127'); s.change('실제 매장 위치 확인', true);
    await s.button('매장 위치 저장').props.onClick(); await s.flush();
    assert.ok(s.hasText('서버에서 위치 저장 완료를 확인하지 못했습니다'));
    assert.equal(s.hasText('저장 완료 · 출퇴근 위치 확인에 사용 중'), false);
  }
});

test('an unsaved address blocks PUT; a separately saved address reloads without auto-confirming', async () => {
  const s = locationScreen(); await s.flush();
  s.change('매장 위도', '37.5'); s.change('매장 경도', '127'); s.change('실제 매장 위치 확인', true);
  s.setProps({ address: '새 주소' }); await s.flush();
  assert.equal(s.input('실제 매장 위치 확인').props.checked, false);
  await s.button('매장 위치 저장').props.onClick(); await s.flush();
  assert.equal(s.writes.length, 0); assert.ok(s.hasText('매장 정보 저장’으로 주소를 먼저 저장'));
  s.service.getStoreLocation = async () => point({ address: '새 주소', version: 1 });
  s.setProps({ savedAddress: '새 주소' }); await s.flush();
  assert.equal(s.input('실제 매장 위치 확인').props.checked, false);
  assert.equal(s.writes.length, 0);
  assert.ok(s.hasText('새 주소'));
});

test('failed location GET has a visible retry and late old-store responses are ignored', async () => {
  const s = locationScreen({ getStoreLocation: async () => { throw Error('위치 조회 실패'); } }); await s.flush();
  assert.ok(s.hasText('저장 상태를 확인하지 못했습니다')); assert.ok(s.hasText('위치 조회 실패'));
  s.service.getStoreLocation = async () => point();
  await s.button('위치 설정 다시 확인').props.onClick(); await s.flush();
  const wait = deferred(); s.service.getStoreLocation = () => wait.promise;
  s.button('위치 설정 다시 확인').props.onClick(); await s.flush();
  s.service.getStoreLocation = async () => point({ storeId: 33, address: '다른 매장', latitude: 38, longitude: 128 });
  s.setProps({ storeId: 33, address: '다른 매장', savedAddress: '다른 매장' }); await s.flush();
  wait.resolve(point({ configured: true, latitude: 37.5, longitude: 127 })); await s.flush();
  assert.equal(s.input('매장 위도').props.value, '38');
  assert.ok(s.hasText('다른 매장'));
});
