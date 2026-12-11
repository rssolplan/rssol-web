import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { transformSync } from '../node_modules/esbuild/lib/main.js';
import { screenRuntime } from './helpers/screen-runtime.mjs';
import * as draft from '../src/services/shiftChangeDraft.js';
import * as planDraft from '../src/services/schedulePlanDraft.js';
import { createShiftChangeClient, createShiftChangeOutbox } from '../src/services/shiftChangeClient.js';

const code = path => transformSync(fs.readFileSync(new URL(path, import.meta.url), 'utf8'), { loader: 'jsx', format: 'cjs', jsx: 'automatic' }).code;
const workspaceCode = code('../src/pages/shiftChanges/ShiftChangesWorkspace.jsx'), inboxCode = code('../src/pages/notification/NotificationInbox.jsx');
const clone = value => JSON.parse(JSON.stringify(value)), uuid = '00000000-0000-4000-8000-000000000001';
const failure = (status, code) => Object.assign(Error('server failure'), { response: { status, data: { code, message: '서버 조회 실패' } } });
const defer = () => { let resolve; const promise = new Promise(done => { resolve = done; }); return { resolve, promise }; };
function fixture() {
  return { id: 41, storeId: 7, kind: 'SWAP', state: 'OPEN', revision: 3, shiftId: 99, planId: 12, requesterName: '직원 A', requesterMemberId: 101,
    startDatetime: '2026-12-14T23:00:00', endDatetime: '2026-12-15T00:00:00', headcount: 1, approvedCount: 0, reason: '개인 사정', myResponse: null,
    actions: { canRespond: true, canWithdraw: false, canCancel: false, canReview: false }, responses: [], history: [] };
}
function changeScreen({ owner = false, query = 'change=41', online = true } = {}) {
  const s = screenRuntime(), calls = [], values = new Map(), navigation = [];
  const currentScope = { userId: owner ? 3 : 11, storeId: 7, position: owner ? 'OWNER' : 'STAFF' };
  const store = { detail: fixture(), receipt: null, context: { storeId: 7, position: currentScope.position, myMemberId: 102,
    shifts: [{ id: 99, planId: 12, memberId: 101, name: '직원 A', startDatetime: '2026-12-14T23:00:00', endDatetime: '2026-12-15T00:00:00', canRequestSwap: !owner, canRequestExtra: owner },
      { id: 100, planId: 12, memberId: 101, name: '직원 A', startDatetime: '2026-12-14T10:00:00', endDatetime: '2026-12-14T12:00:00', canRequestSwap: !owner, canRequestExtra: owner }] } };
  let version = 0;
  const outbox = createShiftChangeOutbox({ getItem: key => values.get(key) || null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) });
  const api = {
    async get(path) { calls.push(['GET', path]); if (store.receipt) return { data: clone(store.receipt) }; throw failure(404); },
    async post(path, body) {
      calls.push(['POST', path, clone(body)]);
      if (path.endsWith('/respond')) { store.detail.myResponse = { memberId: 102, name: '직원 B', status: body.decision === 'ACCEPT' ? 'ACCEPTED' : body.decision === 'WITHDRAW' ? 'WITHDRAWN' : 'REJECTED' }; store.detail.actions.canRespond = false; store.detail.actions.canWithdraw = body.decision === 'ACCEPT'; }
      if (path.endsWith('/review')) { store.detail.state = 'FILLED'; store.detail.approvedCount = 1; store.detail.responses[0].status = 'APPROVED'; store.detail.actions.canReview = false; }
      if (path.endsWith('/cancel')) { store.detail.state = 'CANCELLED'; store.detail.actions.canCancel = false; }
      store.detail.revision++;
      store.receipt = { operationId: body.operationId, storeId: 7, changeId: 41, revision: 1, state: 'OPEN', action: body.decision || 'CREATE' };
      return { data: clone(store.receipt) };
    },
  };
  const client = createShiftChangeClient({ api, outbox, createId: () => uuid, hashBody: async body => createHash('sha256').update(JSON.stringify(body)).digest('hex') });
  const services = {
    async getShiftChangeScope() { calls.push(['scope']); return clone(currentScope); },
    async getShiftChangeContext() { calls.push(['context']); return clone(store.context); },
    async listShiftChanges() { calls.push(['list']); return [clone(store.detail)]; },
    async getShiftChange(id) { calls.push(['detail', id]); return clone({ ...store.detail, id }); },
  };
  const component = s.load(workspaceCode, {
    'react-router-dom': { useNavigate: () => route => navigation.push(route), useSearchParams: () => [new URLSearchParams(query), next => { query = new URLSearchParams(next).toString(); }] },
    '../../components/layout/header/TopBar.jsx': { default: () => null },
    '../../services/ShiftChangeService.js': { ...Object.fromEntries(Object.keys(services).map(key => [key, (...args) => services[key](...args)])), shiftChangeClient: client },
    '../../services/session.js': { getSessionVersion: () => version }, '../../services/shiftChangeDraft.js': draft, '../../services/schedulePlanDraft.js': planDraft,
    '../../styles/scheduleWorkspace.css': {}, '../../styles/shiftChanges.css': {},
  }, { navigator: { onLine: online } });
  s.start(component);
  return { ...s, calls, store, api, services, outbox, values, navigation, scope: currentScope, client,
    setVersion(value) { version = value; }, setQuery(value) { query = value; s.render(); } };
}

test('actual create uses selected absolute server shift, explicit extra count and one POST under double tap', async () => {
  const s = changeScreen({ owner: true, query: 'shift=99&kind=EXTRA' }); await s.flush();
  assert.equal(s.input('대상 확정 근무').props.value, '99'); assert.equal(s.input('추가 필요 인원').props.value, '');
  assert.ok(s.hasText('2026-12-14 23:00 ~ 2026-12-15 00:00')); assert.ok(s.hasText('2026-12-14 10:00 ~ 2026-12-14 12:00'));
  await s.button('추가 인력 요청 등록').props.onClick(); await s.flush(); assert.equal(s.calls.filter(c => c[0] === 'POST').length, 0);
  s.change('추가 필요 인원', '2'); s.change('요청 사유', '추가 필요'); const action = s.button('추가 인력 요청 등록').props.onClick;
  await Promise.all([action(), action()]); await s.flush(); const post = s.calls.find(c => c[0] === 'POST');
  assert.deepEqual(post[2], { operationId: uuid, expectedStoreId: 7, kind: 'EXTRA', shiftId: 99, headcount: 2, reason: '추가 필요' }); assert.equal(s.calls.filter(c => c[0] === 'POST').length, 1);
});

test('actual staff accept is pending approval and fresh GET wins over immutable old receipt', async () => {
  const s = changeScreen(); await s.flush();
  await s.button('수락하고 점주 승인 요청').props.onClick(); await s.flush();
  assert.ok(s.hasText('아직 내 확정 근무에 반영되지 않았습니다.')); assert.equal(s.hasButton('수락하고 점주 승인 요청'), false); assert.equal(s.hasButton('수락 철회'), true);
  const post = s.calls.find(c => c[0] === 'POST'); assert.equal(post[2].expectedRevision, 3); assert.equal(post[2].expectedStoreId, 7);
  s.store.detail.state = 'FILLED'; s.store.detail.myResponse.status = 'APPROVED'; s.store.detail.actions.canWithdraw = false;
  await s.button('서버 상태 다시 조회').props.onClick(); await s.flush(); assert.ok(s.hasText('승인됨 · 근무 반영')); assert.equal(s.hasButton('수락 철회'), false);
});

test('actual owner approval targets exact member and revision; partial cancellation preserves approved-work notice', async () => {
  const s = changeScreen({ owner: true }); s.store.detail.kind = 'EXTRA'; s.store.detail.headcount = 2;
  s.store.detail.actions = { canRespond: false, canWithdraw: false, canCancel: true, canReview: true };
  s.store.detail.responses = [{ memberId: 102, name: '직원 B', status: 'ACCEPTED', canApprove: true, canReject: true }];
  s.store.detail.history = [{ id: 1, action: 'RESPOND_ACCEPT', actorName: '직원 B', targetMemberId: 102, toResponseStatus: 'ACCEPTED', createdAt: '2026-12-14T04:00:00Z' }];
  await s.flush(); await s.button('직원 B 최종 승인').props.onClick(); await s.flush();
  assert.ok(s.hasText('수락 · 승인 대기')); assert.ok(s.hasText('처리 대상:  직원 B'));
  assert.deepEqual(s.calls.find(c => c[0] === 'POST')[2], { operationId: uuid, expectedStoreId: 7, expectedRevision: 3, memberId: 102, decision: 'APPROVE' });
  s.store.detail.state = 'CANCELLED'; s.store.detail.actions.canCancel = false;
  await s.button('서버 상태 다시 조회').props.onClick(); await s.flush(); assert.ok(s.hasText('이미 승인된 추가 근무는 유지됩니다.')); assert.equal(s.hasButton('요청 취소'), false);
});

test('accepted operation with failed latest GET hides stale detail and offers GET-only recovery', async () => {
  const s = changeScreen(); await s.flush();
  s.services.getShiftChange = async () => { throw failure(503); };
  await s.button('수락하고 점주 승인 요청').props.onClick(); await s.flush();
  assert.equal(s.hasButton('수락하고 점주 승인 요청'), false); assert.equal(s.hasButton('수락 철회'), false); assert.ok(s.hasText('이전 상태로 처리할 수 없습니다.')); assert.ok(s.hasText('서버가 처리를 확인했습니다.'));
  const count = s.calls.filter(c => c[0] === 'POST').length;
  s.services.getShiftChange = async () => clone(s.store.detail); s.button('선택한 요청 다시 조회').props.onClick(); await s.flush();
  assert.equal(s.calls.filter(c => c[0] === 'POST').length, count); assert.ok(s.hasText('점주 승인 대기'));
});

test('mounted pending work uses GET only; remote store change clears draft and late previous detail cannot overwrite selection', async () => {
  const s = changeScreen(); const old = defer(); s.services.getShiftChange = id => id === 41 ? old.promise : Promise.resolve(clone({ ...s.store.detail, id: 42, reason: '새로 선택한 요청' }));
  s.outbox.save(s.scope, 'change:41', { operationId: uuid, hash: 'a'.repeat(64) }); await s.flush();
  assert.equal(s.calls.filter(c => c[0] === 'POST').length, 0); s.setQuery('change=42'); await s.flush();
  old.resolve({ ...fixture(), reason: '이전 요청은 숨김' }); await s.flush(); assert.ok(s.hasText('새로 선택한 요청')); assert.equal(s.hasText('이전 요청은 숨김'), false);
  s.change('요청 사유', '이전 매장 입력'); s.store.context.storeId = 8;
  await s.button('서버 상태 다시 조회').props.onClick(); await s.flush(); assert.equal(s.hasText('이전 매장 입력'), false); assert.equal(s.hasButton('매장 상태 다시 확인'), true);
});

test('offline actions and invalid/ineligible linked shift make no POST', async () => {
  const s = changeScreen({ online: false, query: 'shift=999&kind=SWAP' }); await s.flush();
  assert.equal(s.input('대상 확정 근무').props.value, ''); assert.ok(s.hasText('현재 요청 대상이 아닙니다.'));
  s.setQuery('change=41'); await s.flush(); await s.button('수락하고 점주 승인 요청').props.onClick(); await s.flush();
  assert.equal(s.calls.filter(c => c[0] === 'POST').length, 0); assert.ok(s.hasText('자동 전송하지 않습니다.'));
});

test('leaving pending detail clears loading and rejects a late response after selection or session changes', async () => {
  const s = changeScreen(); const delayed = defer(); s.services.getShiftChange = () => delayed.promise;
  await s.flush(); s.setQuery(''); await s.flush(); assert.equal(s.button('서버 상태 다시 조회').props.disabled, false);
  delayed.resolve({ ...fixture(), reason: '이전 상세는 표시하지 않음' }); await s.flush(); assert.equal(s.hasText('이전 상세는 표시하지 않음'), false);
  s.setQuery('change=41'); s.services.getShiftChange = () => delayed.promise; s.setVersion(1); await s.flush(); assert.equal(s.hasButton('수락하고 점주 승인 요청'), false);
});

test('stale swap ownership 403 clears definite-failure pending and reloads eligible shifts for a new request', async () => {
  const s = changeScreen({ query: 'shift=99&kind=SWAP' }); await s.flush();
  const post = s.api.post; let denied = true;
  s.api.post = async (...args) => { if (denied) { denied = false; s.store.context.shifts = s.store.context.shifts.filter(shift => shift.id !== 99); throw failure(403); } return post(...args); };
  await s.button('대타 요청 등록').props.onClick(); await s.flush(); assert.equal(s.values.size, 0);
  assert.equal(s.button('대타 요청 등록').props.disabled, true); s.change('대상 확정 근무', '100');
  await s.button('대타 요청 등록').props.onClick(); await s.flush(); assert.equal(s.calls.find(c => c[0] === 'POST')[2].shiftId, 100); assert.equal(s.values.size, 0);
});

function inboxScreen() {
  const s = screenRuntime(), calls = [], navigation = [];
  const scope = { userId: 3, storeId: 7, position: 'STAFF' };
  const store = { items: [{ id: 71, storeId: 7, message: '대타가 아닌 추가 근무', createdAt: '2026-12-14T13:00:00', isRead: false, targetType: 'SCHEDULE_CHANGE', targetId: 41 }], count: 1 };
  const services = {
    async getNotificationScope() { return clone(scope); },
    async getNotification(params) { calls.push(['list', clone(params)]); return clone(store.items); },
    async getNotificationUnreadCount() { return { storeId: 7, count: store.count }; },
    async markNotificationRead(id) { calls.push(['read', id]); store.items[0].isRead = true; store.count = 0; return { id, storeId: 7, isRead: true }; },
    async markAllNotificationsRead(expectedStoreId) { calls.push(['all', expectedStoreId]); store.count = 0; return { storeId: 7, updated: 1 }; },
    async retryNotificationInbox(expectedStoreId) { calls.push(['retry', expectedStoreId]); return { storeId: 7, attempted: 0 }; },
  };
  const component = s.load(inboxCode, {
    'react-router-dom': { useNavigate: () => route => navigation.push(route), useLocation: () => ({ pathname: '/employee/notification' }) },
    '../../components/layout/header/TopBar.jsx': { default: () => null },
    '../../services/NotificationService.js': Object.fromEntries(Object.keys(services).map(key => [key, (...args) => services[key](...args)])),
    '../../services/session.js': { getSessionVersion: () => 0 }, '../../services/shiftChangeDraft.js': draft, '../../services/schedulePlanDraft.js': planDraft,
    '../../styles/scheduleWorkspace.css': {}, '../../styles/shiftChanges.css': {},
  }); s.start(component); return { ...s, calls, navigation, services, store };
}

test('actual inbox binds store query, navigates typed target and only marks explicit notification ID', async () => {
  const s = inboxScreen(); await s.flush(); assert.deepEqual(s.calls[0][1], { expectedStoreId: 7, page: 0, size: 50 });
  s.button('연결된 요청 보기').props.onClick(); assert.equal(s.navigation[0], '/employee/shift-changes?change=41');
  const action = s.button('읽음으로 표시').props.onClick; await Promise.all([action(), action()]); await s.flush();
  assert.equal(s.calls.filter(c => c[0] === 'read').length, 1); assert.equal(s.calls.find(c => c[0] === 'read')[1], 71); assert.equal(s.hasButton('읽음으로 표시'), false);
});

test('actual inbox distinguishes unavailable vs empty, scopes bulk read/retry, and resets on remote-store conflict', async () => {
  const s = inboxScreen(); s.services.getNotification = async () => { throw failure(503); }; await s.flush(); assert.equal(s.hasText('알림이 없습니다.'), false); assert.ok(s.hasText('서버 조회 실패'));
  s.services.getNotification = async () => []; await s.button('알림 목록 새로고침').props.onClick(); await s.flush(); assert.ok(s.hasText('알림이 없습니다.'));
  await s.button('이 매장의 내 알림 모두 읽음').props.onClick(); await s.flush(); assert.equal(s.calls.find(c => c[0] === 'all')[1], 7);
  await s.button('미전달 알림 다시 시도').props.onClick(); await s.flush(); assert.equal(s.calls.find(c => c[0] === 'retry')[1], 7); assert.ok(s.hasText('기기 수신 완료를 뜻하지 않습니다.'));
  s.services.getNotification = async () => { throw failure(409, 'NOTIFICATION_STORE_CHANGED'); };
  s.button('알림 목록 새로고침').props.onClick(); await s.flush(); assert.equal(s.hasButton('매장 상태 다시 확인'), true); assert.equal(s.hasText('알림이 없습니다.'), false);
});
