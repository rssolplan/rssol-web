import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createHash } from 'node:crypto';
import { transformSync } from '../node_modules/esbuild/lib/main.js';
import * as draft from '../src/services/schedulePlanDraft.js';
import { createSchedulePlanClient, createSchedulePlanOutbox } from '../src/services/schedulePlanClient.js';

const compile = file => transformSync(fs.readFileSync(new URL(file, import.meta.url), 'utf8'), { loader: 'jsx', format: 'cjs', jsx: 'automatic' }).code;
const workspaceCode = compile('../src/pages/schedule/ScheduleWorkspace.jsx');
const id = '00000000-0000-4000-8000-000000000001';
const clone = value => JSON.parse(JSON.stringify(value));
const deferred = () => { let resolve; const promise = new Promise(done => { resolve = done; }); return { promise, resolve }; };
const notFound = () => Object.assign(Error('missing'), { response: { status: 404 } });

function runtime() {
  const hooks = [], effects = []; let cursor = 0, current, component;
  const equal = (a, b) => a?.length === b?.length && a.every((value, index) => value === b[index]);
  const react = {
    useState(initial) { const at = cursor++; if (!hooks[at]) hooks[at] = { value: typeof initial === 'function' ? initial() : initial }; return [hooks[at].value, value => { hooks[at].value = typeof value === 'function' ? value(hooks[at].value) : value; }]; },
    useRef(initial) { const at = cursor++; if (!hooks[at]) hooks[at] = { current: initial }; return hooks[at]; },
    useCallback(callback, deps) { const at = cursor++; if (!hooks[at] || !equal(hooks[at].deps, deps)) hooks[at] = { callback, deps }; return hooks[at].callback; },
    useEffect(setup, deps) {
      const at = cursor++;
      if (!hooks[at] || !equal(hooks[at].deps, deps)) { const prior = hooks[at], next = { setup, deps, effect: true }; hooks[at] = next; effects.push(() => { prior?.cleanup?.(); next.cleanup = setup(); }); }
    },
  };
  const jsx = (type, props) => ({ type, props });
  const load = (code, modules, globals = {}) => {
    const module = { exports: {} };
    vm.runInNewContext(code, { module, exports: module.exports, require: name => {
      if (name === 'react') return { __esModule: true, ...react };
      if (name === 'react/jsx-runtime') return { __esModule: true, jsx, jsxs: jsx, Fragment: 'fragment' };
      assert.ok(Object.hasOwn(modules, name), `mock ${name}`); return { __esModule: true, ...modules[name] };
    }, navigator: { onLine: true }, Date, ...globals }); return module.exports.default;
  };
  const all = node => node == null || typeof node !== 'object' ? [] : Array.isArray(node) ? node.flatMap(all) : [node, ...all(node.props?.children)];
  const render = () => { cursor = 0; current = component(); };
  const find = predicate => all(current).find(predicate);
  return {
    load, render, start(next) { component = next; render(); },
    async flush() { for (let step = 0; step < 12; step++) { while (effects.length) effects.shift()(); await new Promise(resolve => setImmediate(resolve)); render(); } },
    input(label) { const node = find(node => node.props?.['aria-label'] === label); assert.ok(node, `input ${label}`); return node; },
    button(label) { const node = find(node => node.type === 'button' && node.props.children === label); assert.ok(node, `button ${label}`); return node; },
    form() { return find(node => node.type === 'form'); },
    candidateGrid() { return find(node => typeof node.props?.onSelect === 'function'); },
    hasText(value) { const text = node => node == null ? '' : typeof node === 'object' ? Array.isArray(node) ? node.map(text).join(' ') : text(node.props?.children) : String(node); return text(current).includes(value); },
    replayEffects() { for (const hook of hooks) if (hook.effect) { hook.cleanup?.(); hook.cleanup = hook.setup(); } },
  };
}

function planFixture() {
  return { id: 41, storeId: 7, startDate: '2026-12-14', endDate: '2026-12-15', revision: 3, status: 'REQUESTED',
    segments: [{ startTime: '22:00:00', endTime: '02:00:00', requiredStaff: 1 }],
    seats: [{ seatId: 'night', startDatetime: '2026-12-14T22:00:00', endDatetime: '2026-12-15T02:00:00' }, { seatId: 'day', startDatetime: '2026-12-15T09:00:00', endDatetime: '2026-12-15T10:00:00' }],
    roster: [{ memberId: 101, userId: 11, name: '직원 A' }, { memberId: 102, userId: 12, name: '직원 B' }],
    myMemberId: null, submissions: [{ memberId: 101, submitted: true, revision: 1, blocks: [] }, { memberId: 102, submitted: true, revision: 1, blocks: [] }], myAvailability: null,
    policy: null, candidate: null, confirmation: null, myConfirmedShifts: [], contextChanged: false, rosterChanged: false };
}
const candidate = () => ({ assignments: [{ seatId: 'night', memberId: 101, fixed: false }, { seatId: 'day', memberId: null, fixed: false }], issues: [], metrics: [{ memberId: 101, totalMinutes: 240, nightMinutes: 240 }], shortageCount: 1, hardValid: true, searchStatus: 'SEARCH_COMPLETE' });

function screen({ desktop = false, owner = true, selected = true, empty = false, generated = false, online = true, creationScreen = false, settings } = {}) {
  const s = runtime(), calls = [], values = new Map(), store = { plan: planFixture(), receipt: null }, navigation = [];
  let version = 0, query = selected ? 'plan=41' : '', currentScope = { userId: owner ? 3 : 11, storeId: 7, position: owner ? 'OWNER' : 'STAFF' };
  if (generated) { store.plan.status = 'GENERATED'; store.plan.candidate = candidate(); store.plan.policy = { commonWeeklyCapMinutes: 1200, weeklyCapMinutesByMember: { 101: 1200, 102: 1200 } }; }
  if (!owner) { store.plan.roster = []; store.plan.submissions = []; store.plan.myMemberId = 101; store.plan.myAvailability = null; }
  const outbox = createSchedulePlanOutbox({ getItem: key => values.get(key) || null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) });
  const api = {
    async get(path) { calls.push(['GET', path]); if (path.includes('/confirmations/') && store.receipt) return { data: store.receipt }; throw notFound(); },
    async post(path, body) {
      calls.push(['POST', path, body]);
      if (path === 'schedule-plans') return { data: clone(store.plan) };
      store.receipt = { requestId: body.requestId, planId: 41, scheduleId: 5, workShiftIds: [11] }; store.plan.status = 'CONFIRMED'; store.plan.confirmation = store.receipt; return { data: clone(store.receipt) };
    },
  };
  const client = createSchedulePlanClient({ api, outbox, createId: () => id, hashBody: async body => createHash('sha256').update(JSON.stringify(body)).digest('hex') });
  const services = {
    async previewSchedulePlan(body) {
      calls.push(['preview', clone(body)]);
      return { ...clone(store.plan), candidate: candidate() };
    },
    async getSchedulePlanScope() { calls.push(['scope']); return clone(currentScope); },
    async listSchedulePlans() { calls.push(['list']); return empty ? [] : [{ ...clone(store.plan), submitted: store.plan.myAvailability?.submitted || false }]; },
    async getSchedulePlan(planId) { calls.push(['detail', planId]); return clone(store.plan); },
    async getAvailabilityDraft(planId) { calls.push(['draft', planId]); return { sourcePlanId: null, blocks: [] }; },
    async putPlanAvailability(planId, body) { calls.push(['availability', planId, body]); store.plan.myAvailability = { memberId: 101, submitted: true, revision: 1, blocks: body.blocks }; return clone(store.plan); },
    async generateSchedulePlan(planId, body) { calls.push(['generate', planId, body]); store.plan.status = 'GENERATED'; store.plan.candidate = candidate(); store.plan.policy = body.policy; return clone(store.plan); },
    async selectSchedulePlanCandidate(planId, body) {
      calls.push(['select', planId, body]); store.plan.selectedCandidateIndex = body.candidateIndex; return clone(store.plan);
    },
    async saveSchedulePlanCandidate(planId, body) { calls.push(['candidate', planId, body]); store.plan.candidate.assignments = body.assignments; return clone(store.plan); },
    schedulePlanClient: client,
  };
  const Component = s.load(workspaceCode, {
    'react-router-dom': { useNavigate: () => route => navigation.push(route), useSearchParams: () => [new URLSearchParams(query), next => { query = new URLSearchParams(next).toString(); }] },
    '../../components/layout/header/TopBar.jsx': { default: () => null },
    '../../services/SchedulePlanService.js': Object.fromEntries(Object.entries(services).map(([key, value]) => [key, typeof value === 'function' ? (...args) => services[key](...args) : value])),
    '../../services/StoreSettingService.js': { getActiveStoreSettings: async () => settings || { useSegments: false, openTime: '22:00:00', closeTime: '02:00:00' } },
    '../../services/session.js': { getSessionVersion: () => version },
    '../../services/schedulePlanDraft.js': draft,
    './ScheduleReviewPanels.jsx': { OwnerAvailabilityGrid: () => null, CandidateReviewGrid: () => null, ConfirmScheduleNotice: () => null },
    '../../hooks/useDesktop.js': { default: () => desktop },
    './CreationSteps.jsx': { Steps: () => null, Estimate: () => null, RangeCalendar: () => null },
    '../../styles/scheduleWorkspace.css': {},
  }, { navigator: { onLine: online } });
  s.start(() => Component({ creationScreen }));
  return { ...s, calls, values, services, api, client, outbox, store, navigation, scope: () => currentScope,
    setVersion(value) { version = value; }, setQuery(value) { query = value; s.render(); },
    change(label, value) { s.input(label).props.onChange({ target: { value, checked: value } }); s.render(); },
  };
}

test('actual request handler uses settings times, requires staffing, and guards immediate double submission', async () => {
  const s = screen({ selected: false, empty: true }); await s.flush();
  assert.equal(s.input('시간대 1 시작').props.value, '22:00'); assert.equal(s.input('시간대 1 필요 인원').props.value, '');
  s.change('요청 시작일', '2026-12-14'); s.change('요청 종료일', '2026-12-15');
  await s.button('스케줄 입력 요청').props.onClick(); await s.flush(); assert.equal(s.calls.filter(c => c[0] === 'POST').length, 0);
  s.change('시간대 1 필요 인원', '2'); const submit = s.button('스케줄 입력 요청').props.onClick;
  await Promise.all([submit(), submit()]); await s.flush();
  const posts = s.calls.filter(c => c[0] === 'POST'); assert.equal(posts.length, 1);
  assert.deepEqual(clone(posts[0][2].segments), [{ startTime: '22:00:00', endTime: '02:00:00', requiredStaff: 2 }]);
  assert.equal(posts[0][2].requestId, id); assert.equal(s.values.size, 0);
  assert.equal(posts[0][2].expectedStoreId, 7);
  s.button('새 가능시간 요청').props.onClick(); s.render();
  assert.equal(s.input('시간대 1 필요 인원').props.value, '');
});

test('actual staff submission distinguishes empty submission and preserves separated overnight blocks', async () => {
  const s = screen({ owner: false }); await s.flush(); assert.ok(s.hasText('아직 제출하지 않았습니다.'));
  await s.button('가능시간 없음으로 제출').props.onClick(); await s.flush();
  assert.deepEqual(clone(s.calls.find(c => c[0] === 'availability')[2]), { expectedRevision: 0, blocks: [] });
  assert.ok(s.hasText('제출 완료 · 가능한 시간 없음'));
  for (const [start, end] of [['2026-12-14T09:30', '2026-12-14T10:00'], ['2026-12-14T23:30', '2026-12-15T00:30']]) {
    s.button('가능시간 구간 추가').props.onClick(); s.render(); const count = start.includes('09:30') ? 1 : 2;
    s.change(`가능시간 ${count} 시작`, start); s.change(`가능시간 ${count} 종료`, end);
  }
  await s.button('가능시간 제출').props.onClick(); await s.flush();
  const body = s.calls.filter(c => c[0] === 'availability').at(-1)[2]; assert.equal(body.blocks.length, 2); assert.equal(body.blocks[1].endDatetime, '2026-12-15T00:30:00');
  assert.equal(body.expectedRevision, 1); assert.equal(s.values.size, 0);
});

test('actual generation handler sends entered cap and fixed assignments without stale per-member overrides', async () => {
  const s = screen(); await s.flush();
  await s.button('배정안 생성').props.onClick(); await s.flush(); assert.equal(s.calls.filter(c => c[0] === 'generate').length, 0);
  s.change('공통 주간 상한(시간)', '19.5'); s.change('배정 1 직원', '101'); s.change('배정 1 고정', true);
  await s.button('배정안 생성').props.onClick(); await s.flush();
  const body = s.calls.find(c => c[0] === 'generate')[2]; assert.deepEqual(clone(body.policy), { commonWeeklyCapMinutes: 1170, weeklyCapMinutesByMember: {} });
  assert.deepEqual(clone(body.fixedAssignments), [{ seatId: 'night', memberId: 101, fixed: true }]);
});

test('actual manual edit requires save and shortages require acknowledgement before confirmation', async () => {
  const s = screen({ generated: true }); await s.flush();
  assert.equal(s.button('검토한 근무표 확정').props.disabled, true);
  s.change('배정 2 직원', '102'); assert.equal(s.button('검토한 근무표 확정').props.disabled, true);
  await s.button('수동 배정안 저장·검사').props.onClick(); await s.flush(); assert.equal(s.calls.filter(c => c[0] === 'candidate').length, 1);
  s.change('부족 인원 확인', true); assert.equal(s.button('검토한 근무표 확정').props.disabled, false);
  const submit = s.button('검토한 근무표 확정').props.onClick; await Promise.all([submit(), submit()]); await s.flush();
  const posts = s.calls.filter(c => c[0] === 'POST'); assert.equal(posts.length, 1); assert.equal(posts[0][2].acceptShortages, true); assert.equal(posts[0][2].expectedRevision, 3);
  assert.ok(s.hasText('확정된 근무표입니다.')); assert.equal(s.values.size, 0);
});

test('changed and incomplete limits block selecting, saving or confirming stale candidates', async () => {
  const s = screen({ generated: true }); await s.flush();
  s.change('부족 인원 확인', true);
  for (const value of ['0', '10', '']) {
    s.change('공통 주간 상한(시간)', value);
    assert.ok(s.hasText('변경한 주간 상한으로 배정안을 다시 생성해 주세요.'));
    assert.equal(s.candidateGrid().props.disabled, true);
    assert.equal(s.button('검토한 근무표 확정').props.disabled, true);
    s.change('배정 2 직원', '102');
    assert.equal(s.button('수동 배정안 저장·검사').props.disabled, true);
    await s.candidateGrid().props.onSelect(1);
    await s.button('수동 배정안 저장·검사').props.onClick();
    await s.button('검토한 근무표 확정').props.onClick();
    s.change('배정 2 직원', '');
  }
  assert.ok(s.calls.every(call => !['select', 'candidate', 'POST'].includes(call[0])));
  s.change('공통 주간 상한(시간)', '20.0');
  assert.equal(s.button('검토한 근무표 확정').props.disabled, false);
  assert.equal(s.candidateGrid().props.disabled, false);
  s.change('주간 상한 입력 방식', 'individual');
  assert.equal(s.button('검토한 근무표 확정').props.disabled, false);
  s.change('직원 B 주간 상한(시간)', '');
  assert.equal(s.candidateGrid().props.disabled, true);
  s.change('직원 B 주간 상한(시간)', '10');
  await s.button('배정안 다시 생성').props.onClick(); await s.flush();
  const body = s.calls.find(call => call[0] === 'generate')[2];
  assert.deepEqual(clone(body.policy), { commonWeeklyCapMinutes: null, weeklyCapMinutesByMember: {101: 1200, 102: 600} });
  assert.equal(s.candidateGrid().props.disabled, false);
  await s.candidateGrid().props.onSelect(1); await s.flush();
  assert.equal(s.calls.filter(call => call[0] === 'select').length, 1);
  assert.equal(s.input('직원 B 주간 상한(시간)').props.value, '10');
});

test('stored mixed common and individual limits restore the effective value of each roster member', () => {
  const roster = [{memberId: 1}, {memberId: 2}];
  const saved = {commonWeeklyCapMinutes: 600, weeklyCapMinutesByMember: {2: 0}};
  const fields = draft.weeklyCapFields(saved, roster);
  assert.deepEqual(fields, {capMode: 'individual', commonCap: '10', perCap: {1: '10', 2: '0'}});
  assert.equal(draft.weeklyPolicyChanged(fields, saved, roster), false);
  assert.equal(draft.weeklyPolicyChanged({...fields, capMode:'common'}, saved, roster), true);
});

test('reload uses confirmation GET recovery only and offline confirmation sends nothing', async () => {
  const s = screen({ generated: true });
  s.outbox.save(s.scope(), 'confirm', 41, { requestId: id, hash: 'a'.repeat(64) });
  s.store.plan.status = 'CONFIRMED'; s.store.receipt = { requestId: id, planId: 41, scheduleId: 5, workShiftIds: [11] };
  await s.flush(); assert.ok(s.hasText('이전 확정 결과를 서버에서 복구했습니다.')); assert.equal(s.calls.filter(c => c[0] === 'POST').length, 0); assert.equal(s.values.size, 0);
  const offline = screen({ generated: true, online: false }); await offline.flush(); offline.change('부족 인원 확인', true);
  await offline.button('검토한 근무표 확정').props.onClick(); await offline.flush(); assert.equal(offline.calls.filter(c => c[0] === 'POST').length, 0); assert.ok(offline.hasText('연결 후 다시 눌러 주세요.'));
});

test('old session result cannot update the workspace or trigger follow-up reads', async () => {
  const s = screen({ owner: false }), pending = deferred(); await s.flush();
  s.services.putPlanAvailability = async (planId, body) => { s.calls.push(['availability', planId, body]); return pending.promise; };
  const task = s.button('가능시간 없음으로 제출').props.onClick(); s.setVersion(1); const reads = s.calls.filter(c => c[0] === 'list').length;
  pending.resolve({ ...s.store.plan, myAvailability: { submitted: true, revision: 1, blocks: [] } }); await task; await s.flush();
  assert.equal(s.calls.filter(c => c[0] === 'list').length, reads); assert.equal(s.hasText('가능시간 제출을 확인했습니다.'), false);
});

test('a confirmed receipt stays terminal when a later detail refresh fails', async () => {
  const s = screen({ generated: true }); await s.flush(); s.change('부족 인원 확인', true);
  s.services.getSchedulePlan = async () => { throw Error('detail offline'); };
  await s.button('검토한 근무표 확정').props.onClick(); await s.flush();
  assert.ok(s.hasText('확정된 근무표입니다.')); assert.ok(s.hasText('확정 완료는 확인했습니다.'));
  assert.equal(s.button('검토한 근무표 확정').props.disabled, true); assert.equal(s.calls.filter(c => c[0] === 'POST').length, 1);
});

test('navigating to another request while a mutation finishes releases busy state without applying the old result', async () => {
  const s = screen(), pending = deferred(); await s.flush(); s.change('공통 주간 상한(시간)', '20');
  s.services.generateSchedulePlan = async () => pending.promise;
  const task = s.button('배정안 생성').props.onClick(); s.setQuery('plan=42'); await s.flush();
  pending.resolve({ ...s.store.plan, status: 'GENERATED', candidate: candidate() }); await task; await s.flush();
  assert.equal(s.button('서버 상태 다시 불러오기').props.disabled, false); assert.equal(s.hasText('배정안을 생성했습니다.'), false);
});

test('StrictMode cancelled initial lookup cannot replace the current scope', async () => {
  const s = screen(), old = deferred(); let first = true;
  s.services.getSchedulePlanScope = () => { if (first) { first = false; return old.promise; } return Promise.resolve(s.scope()); };
  await s.flush(); s.replayEffects(); await s.flush(); const reads = s.calls.filter(c => c[0] === 'list').length;
  old.resolve({ userId: 99, storeId: 99, position: 'OWNER' }); await s.flush();
  assert.equal(s.calls.filter(c => c[0] === 'list').length, reads); assert.ok(s.hasText('직원 제출 현황'));
});

test('a remote active-store change between scope and list reads cannot populate the old workspace', async () => {
  const s = screen({ selected: false, empty: true });
  s.services.listSchedulePlans = async () => [{ id: 99, storeId: 8, startDate: '2026-12-14', endDate: '2026-12-14', status: 'REQUESTED' }];
  await s.flush(); assert.ok(s.hasText('활성 매장이 변경됐습니다.')); assert.ok(s.button('매장 상태 다시 확인'));
  assert.equal(s.calls.filter(call => call[0] === 'POST').length, 0); assert.equal(s.hasText('새 가능시간 요청'), false);
});

test('staff sees every confirmed absolute interval and empty refresh removes stale same-day and overnight work', async () => {
  const s = screen({ owner: false }); s.store.plan.status = 'CONFIRMED';
  s.store.plan.myConfirmedShifts = [
    { id: 11, startDatetime: '2026-12-14T09:30:00', endDatetime: '2026-12-14T10:00:00', shiftStatus: 'SCHEDULED' },
    { id: 12, startDatetime: '2026-12-14T14:00:00', endDatetime: '2026-12-14T15:00:00', shiftStatus: 'SCHEDULED' },
    { id: 13, startDatetime: '2026-12-14T23:30:00', endDatetime: '2026-12-15T02:30:00', shiftStatus: 'SCHEDULED' },
  ];
  await s.flush();
  for (const value of ['2026-12-14 09:30', '2026-12-14 14:00', '2026-12-14 23:30', '2026-12-15 02:30']) assert.ok(s.hasText(value), value);
  assert.equal(s.hasText('확정 근무 캘린더 보기'), false);
  s.store.plan.myConfirmedShifts = [];
  await s.button('확정 근무 다시 조회').props.onClick(); await s.flush();
  assert.ok(s.hasText('이 요청에서 확정된 내 근무가 없습니다.'));
  assert.equal(s.hasText('2026-12-14 23:30'), false); assert.equal(s.hasText('2026-12-14 09:30'), false);
  assert.equal(s.calls.filter(call => call[0] === 'POST').length, 0);
});

test('schedule violation details survive safe API sanitization without forwarding headers or arbitrary fields', async () => {
  let rejectResponse; const instance = { interceptors: { request: { use() {} }, response: { use(_accept, reject) { rejectResponse = reject; } } } };
  const module = { exports: {} }, axios = { create: () => instance, CanceledError: class extends Error {} };
  vm.runInNewContext(compile('../src/services/Api.js'), { module, exports: module.exports, localStorage: { getItem: () => 'synthetic-token' }, require: name => ({
    axios: { __esModule: true, default: axios }, './AuthService.js': { refreshToken: async () => '' }, './authConfig.js': { authConfig: { apiBaseUrl: 'http://local.invalid/api/' } }, './session.js': { getSessionVersion: () => 5, clearSession() {} },
    './authStorage.js': { getAuthStorage: () => ({ getItem: () => 'synthetic-token' }) },
  })[name] });
  const error = await rejectResponse({ config: { url: 'schedule-plans/41/candidate', _sessionToken: 'synthetic-token', _sessionVersion: 5, headers: { Authorization: 'do-not-expose' } },
    response: { status: 422, data: { message: '배정 조건 위반', error: 'SCHEDULE_CONSTRAINT_VIOLATION', data: { issues: [{ code: 'OUTSIDE_AVAILABILITY', message: '가능시간 밖입니다.', seatId: 'night', memberId: 101, severity: 'ERROR', hidden: 'do-not-expose' }] } } } }).catch(value => value);
  assert.equal(error.response.data.issues[0].code, 'OUTSIDE_AVAILABILITY'); assert.equal(error.response.data.issues[0].memberId, 101);
  assert.equal(JSON.stringify(error).includes('do-not-expose'), false); assert.equal(error.config, undefined);
});

test('dedicated create screen keeps the same request ID available after an unrecorded POST', async () => {
  const s = screen({ selected: false, empty: true, creationScreen: true });
  await s.flush();
  s.change('요청 시작일', '2026-12-14');
  s.change('요청 종료일', '2026-12-15');
  s.change('시간대 1 필요 인원', '2');
  const post = s.api.post;
  const ids = [];
  s.api.post = async (path, body) => {
    ids.push(body.requestId);
    if (ids.length === 1) throw Error('offline before save');
    return post(path, body);
  };
  const submit = async () => {
    assert.equal(s.button('스케줄 입력 요청').props.disabled, false);
    s.form().props.onSubmit({ preventDefault() {} });
    await s.flush();
  };
  await submit();
  assert.equal(s.values.size, 1);
  await s.button('요청 등록 결과 확인').props.onClick();
  await s.flush();
  assert.equal(ids.length, 1);
  await submit();
  assert.deepEqual(ids, [id, id]);
  assert.equal(s.values.size, 0);
});


test('request form imports each store part and sends one-off edits without changing settings', async () => {
  const settings = { useSegments: true, segments: [
    { startTime: '09:00:00', endTime: '13:00:00' }, { startTime: '13:00:00', endTime: '17:00:00' },
    { startTime: '17:00:00', endTime: '21:00:00' },
  ] };
  const s = screen({ selected: false, empty: true, creationScreen: true, settings });
  await s.flush();
  for (const [i, [startTime, endTime]] of [['09:00', '13:00'], ['13:00', '17:00'], ['17:00', '21:00']].entries()) {
    assert.equal(s.input(`시간대 ${i + 1} 시작`).props.value, startTime);
    assert.equal(s.input(`시간대 ${i + 1} 종료`).props.value, endTime);
    s.change(`시간대 ${i + 1} 필요 인원`, '1');
  }
  assert.ok(s.hasText('오픈')); assert.ok(s.hasText('미들')); assert.ok(s.hasText('마감'));
  s.change('요청 시작일', '2026-12-14'); s.change('요청 종료일', '2026-12-20');
  s.change('시간대 3 종료', '22:00');
  s.form().props.onSubmit({ preventDefault() {} }); await s.flush();
  const posts = s.calls.filter(([method]) => method === 'POST');
  assert.equal(posts.length, 1); assert.equal(posts[0][2].segments.length, 3);
  assert.equal(posts[0][2].segments[2].endTime, '22:00:00');
  assert.equal(settings.segments[2].endTime, '21:00:00');
});

test('request times remove zero seconds only and keep the source part order', () => {
  const segments = [
    { startTime: '21:00:30', endTime: '02:00:00' },
    { startTime: '08:00', endTime: '13:00:15' },
  ];
  const rows = draft.requestSegmentsFor({ useSegments: true, segments });
  assert.deepEqual(rows.map(({ startTime, endTime }) => [startTime, endTime]), [
    ['21:00:30', '02:00'], ['08:00', '13:00:15'],
  ]);
});

test('prior availability becomes an editable draft; reset can cancel or clear without a write', async () => {
  const s = screen({ owner: false });
  const saved = [{ startDatetime: '2026-12-14T22:00:00', endDatetime: '2026-12-15T02:00:00' }];
  s.services.getAvailabilityDraft = async () => ({ sourcePlanId: 40, blocks: clone(saved) });
  await s.flush();
  assert.equal(s.input('가능시간 1 시작').props.value, saved[0].startDatetime);
  assert.ok(s.hasText('이전 제출 시간을 이번 요청 기간에 맞춰 불러왔어요.'));
  s.button('초기화').props.onClick(); s.render();
  s.button('취소').props.onClick(); s.render();
  assert.equal(s.input('가능시간 1 종료').props.value, saved[0].endDatetime);
  s.change('가능시간 1 시작', '2026-12-14T21:00');
  await s.button('서버 상태 다시 불러오기').props.onClick(); await s.flush();
  assert.equal(s.input('가능시간 1 시작').props.value, '2026-12-14T21:00');
  s.button('초기화').props.onClick(); s.render(); s.button('입력 초기화').props.onClick(); s.render();
  assert.equal(s.button('초기화').props.disabled, true);
  assert.ok(s.button('가능시간 없음으로 제출'));
  assert.equal(s.calls.some(c => c[0] === 'availability' || c[0] === 'POST'), false);
  await s.button('가능시간 없음으로 제출').props.onClick(); await s.flush();
  assert.deepEqual(clone(s.store.plan.myAvailability.blocks), []);
  assert.equal(s.calls.filter(c => c[0] === 'availability').length, 1);
});

test('saved submissions including explicit empty bypass the previous-request lookup', async () => {
  for (const blocks of [[], [{ startDatetime: '2026-12-14T09:00', endDatetime: '2026-12-14T10:00' }]]) {
    const s = screen({ owner: false });
    s.store.plan.myAvailability = { submitted: true, revision: 3, blocks };
    await s.flush();
    assert.equal(s.calls.some(c => c[0] === 'draft'), false);
    if (blocks.length) assert.equal(s.input('가능시간 1 시작').props.value, blocks[0].startDatetime);
    else assert.ok(s.hasText('제출 완료 · 가능한 시간 없음'));
  }
});

test('an unavailable draft route keeps manual entry usable on older servers', async () => {
  for (const status of [404, 405, 403, 503]) {
    const s = screen({ owner: false });
    s.services.getAvailabilityDraft = async () => { throw {response: {status}}; };
    await s.flush();
    assert.equal(s.hasText('이전 시간을 불러오지 못했어요.'), status === 403 || status === 503);
    assert.equal(s.input('내 가능시간 제출').type, 'section');
    assert.equal(s.calls.some(call => call[0] === 'availability'), false);
    s.button('가능시간 구간 추가').props.onClick(); s.render();
    s.change('가능시간 1 시작', '2026-12-14T21:00');
    s.change('가능시간 1 종료', '2026-12-15T02:00');
    await s.button('가능시간 제출').props.onClick(); await s.flush();
    assert.deepEqual(clone(s.store.plan.myAvailability.blocks), [
      {startDatetime:'2026-12-14T21:00:00', endDatetime:'2026-12-15T02:00:00'},
    ]);
  }
});

test('a late previous-request lookup cannot populate another plan', async () => {
  const s = screen({ owner: false }), delayed = deferred();
  s.services.getAvailabilityDraft = async planId => planId === 41 ? delayed.promise : { sourcePlanId: null, blocks: [] };
  await s.flush();
  s.store.plan.id = 42; s.setQuery('plan=42'); await s.flush();
  delayed.resolve({ sourcePlanId: 40, blocks: [{ startDatetime: '2026-12-14T09:00', endDatetime: '2026-12-14T10:00' }] });
  await s.flush();
  assert.ok(s.button('가능시간 없음으로 제출'));
  assert.equal(s.hasText('이전 제출 시간을 이번 요청 기간에 맞춰 불러왔어요.'), false);
  assert.equal(s.calls.some(c => c[0] === 'availability'), false);
});

test('desktop preview is read-only until an explicit submission and uses the current store', async () => {
  const s = screen({ desktop: true, selected: false, empty: true, creationScreen: true });
  await s.flush();
  const submit = async () => {
    s.form().props.onSubmit({ preventDefault() {} });
    await s.flush();
  };
  s.change('요청 시작일', '2026-12-14');
  s.change('요청 종료일', '2027-01-14');
  await submit();
  assert.equal(s.form().props['data-stage'], 1);
  assert.ok(s.hasText('1~31일'));
  s.change('요청 종료일', '2026-12-15');
  await submit();
  assert.equal(s.form().props['data-stage'], 2);
  s.change('시간대 1 필요 인원', '2');
  await submit();
  assert.equal(s.form().props['data-stage'], 3);
  const body = s.calls.find(c => c[0] === 'preview')[1];
  assert.equal(body.expectedStoreId, 7);
  assert.equal(body.variant, 0);
  assert.equal(body.commonWeeklyCapMinutes, null);
  assert.equal(body.segments[0].requiredStaff, 2);
  assert.equal(s.values.size, 0);
  assert.ok(!s.calls.some(c => c[0] === 'POST'));
  await submit();
  const writes = s.calls.filter(c => c[0] === 'POST');
  assert.equal(writes.length, 1);
  assert.equal(writes[0][1], 'schedule-plans');
  assert.equal('variant' in writes[0][2], false);
  assert.equal('commonWeeklyCapMinutes' in writes[0][2], false);
  assert.equal(s.navigation.at(-1), '/owner/schedule/list?plan=41');
});

test('discard mismatched preview results and prevent preview from writing an outbox entry', async () => {
  const s = screen({ selected: false, empty: true, creationScreen: true });
  await s.flush();
  s.change('요청 시작일', '2026-12-14');
  s.change('요청 종료일', '2026-12-15');
  s.change('시간대 1 필요 인원', '1');
  s.services.previewSchedulePlan = async () => ({ ...planFixture(), storeId: 8, candidate: candidate() });
  await s.button('배정 미리보기').props.onClick();
  await s.flush();
  assert.ok(s.hasText('현재 매장과 기간'));
  assert.equal(s.form().props['data-stage'], 1);
  assert.equal(s.values.size, 0);
  assert.ok(!s.calls.some(c => c[0] === 'POST'));
});

test('an older server permits explicit request review only, and permission errors never fall back', async () => {
  const s = screen({ desktop: true, selected: false, empty: true, creationScreen: true });
  await s.flush();
  s.change('요청 시작일', '2026-12-14');
  s.change('요청 종료일', '2026-12-15');
  s.change('시간대 1 필요 인원', '1');
  const submit = async () => {
    s.form().props.onSubmit({ preventDefault() {} });
    await s.flush();
  };
  await submit();
  s.services.previewSchedulePlan = async () => { throw { response: { status: 403 } }; };
  await submit();
  assert.equal(s.form().props['data-stage'], 2);
  s.services.previewSchedulePlan = async () => { throw { response: { status: 405 } }; };
  await submit();
  assert.equal(s.form().props['data-stage'], 3);
  assert.ok(s.hasText('가능시간 요청 확인'));
  assert.ok(!s.calls.some(c => c[0] === 'POST'));
  await submit();
  assert.equal(s.calls.filter(c => c[0] === 'POST').length, 1);
});
