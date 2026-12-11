import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { transformSync } from '../node_modules/esbuild/lib/main.js';
import { screenRuntime } from './helpers/screen-runtime.mjs';
import * as helpers from '../src/services/workRecordDraft.js';
import * as planDraft from '../src/services/schedulePlanDraft.js';

const clone = value => JSON.parse(JSON.stringify(value));
const code = transformSync(fs.readFileSync(new URL('../src/pages/payroll/PayrollWorkspace.jsx', import.meta.url), 'utf8'), { loader: 'jsx', format: 'cjs', jsx: 'automatic' }).code;
const deferred = () => { let resolve; const promise = new Promise(done => { resolve = done; }); return { promise, resolve }; };
const scope = { userId: 11, storeId: 7, position: 'STAFF' };
const summary = () => ({ plannedSeconds: 7200, observedSeconds: 3601, shiftCount: 2, notRecordedCount: 1, openCount: 0, completeCount: 1, unlinkedCount: 0, canceledCount: 0 });
const report = (month = '2026-12') => ({ storeId: 7, ...helpers.parseWorkRecordMonth(month), zoneId: 'Asia/Seoul', policyStatus: 'D11_REQUIRED', estimatedPay: null,
  periodStart: `${month}-01T00:00:00`, periodEnd: '2027-01-01T00:00:00', summary: summary(), people: [{ memberId: 101, userId: 11, name: '직원 A', summary: summary(), rows: [] }], issues: [] });

test('record query uses explicit year/month/store and prohibits staff member lookup paths', () => {
  assert.deepEqual(helpers.parseWorkRecordMonth('2026-12'), { year: 2026, month: 12 });
  for (const value of ['', '2026-0', '2026-13', '0000-01', '26-12']) assert.throws(() => helpers.parseWorkRecordMonth(value), /조회할/);
  assert.equal(helpers.workRecordPath(scope, null), 'payroll/work-records/me');
  assert.throws(() => helpers.workRecordPath(scope, 102), /직원 기록/);
  assert.equal(helpers.workRecordPath({ ...scope, position: 'OWNER' }, 102), 'payroll/work-records/store/members/102');
});

test('report acceptance rejects other store/month/person and preserves zero vs unavailable durations without rounding seconds', () => {
  assert.throws(() => helpers.assertWorkRecordReport({ ...report(), storeId: 8 }, scope, { year: 2026, month: 12 }), /매장/);
  assert.throws(() => helpers.assertWorkRecordReport(report(), scope, { year: 2026, month: 11 }), /월/);
  const foreign = report(); foreign.people[0].userId = 12;
  assert.throws(() => helpers.assertWorkRecordReport(foreign, scope, { year: 2026, month: 12 }), /계정/);
  assert.equal(helpers.workRecordDuration(null), '미산정'); assert.equal(helpers.workRecordDuration(0), '0시간 0분 0초');
  assert.equal(helpers.workRecordDuration(3601), '1시간 0분 1초');
  assert.equal(helpers.workRecordTime('2026-12-15T00:00:01'), '2026-12-15 00:00:01');
  assert.equal(helpers.currentWorkRecordMonth(new Date('2026-12-31T16:00:00Z')), '2027-01');
});

function screen() {
  const s = screenRuntime(), calls = [], events = new EventTarget(), document = Object.assign(new EventTarget(), { visibilityState: 'visible' });
  let currentScope = clone(scope), version = 0, query = '';
  const services = { async getWorkRecordScope() { calls.push(['scope']); return clone(currentScope); }, async getWorkRecordReport(current, month, memberId, switches) { calls.push(['report', clone(current), month, memberId, clone(switches)]); return { ...report(month), calculation: { switches: clone(switches), people: [], plannedTotal: null, observedTotal: null } }; },
    async getWorkRecordCsv(current, month, memberId, switches) { calls.push(['csv', clone(current), month, memberId, clone(switches)]); return new Blob(['records']); } };
  document.createElement = () => ({ href: '', download: '', click() { calls.push(['download', this.download]); }, remove() {} }); document.body = { appendChild() {} };
  const component = s.load(code, {
    'react-router-dom': { useNavigate: () => () => {}, useSearchParams: () => [new URLSearchParams(query), next => { query = new URLSearchParams(next).toString(); }] },
    '../../components/layout/header/TopBar.jsx': { default: () => null },
    '../../services/WorkRecordService.js': Object.fromEntries(Object.keys(services).map(key => [key, (...args) => services[key](...args)])),
    '../../services/session.js': { getSessionVersion: () => version }, '../../services/workRecordDraft.js': { ...helpers, currentWorkRecordMonth: () => '2026-12' },
    '../../services/schedulePlanDraft.js': planDraft, '../../styles/scheduleWorkspace.css': {}, '../../styles/payrollWorkspace.css': {},
    '../../components/payroll/WorkRecordDetails.jsx': { default: () => null, RecordSummary: () => null, ReportIssues: () => null },
    '../../components/payroll/EstimateDetails.jsx': { EstimateSummary: () => null }, '../../components/payroll/PayrollRuleEditor.jsx': { default: () => null },
  }, { window: events, document, URL: { createObjectURL: () => 'blob:scoped-csv', revokeObjectURL() {} }, setTimeout: callback => callback() });
  s.start(component); return { ...s, calls, services, events, document, setScope(value) { currentScope = value; }, setVersion(value) { version = value; } };
}

test('actual report view separates loading/error/empty and never represents uncalculated pay as zero', async () => {
  const s = screen(); const pending = deferred(); s.services.getWorkRecordReport = () => pending.promise;
  await s.flush(); assert.ok(s.hasText('서버 근무 기록을 확인하고 있습니다...')); assert.equal(s.hasText('미산정'), false); assert.equal(s.hasText('0원'), false);
  pending.resolve(report()); await s.flush(); assert.ok(s.hasText('월 기록 요약')); assert.equal(s.hasText('0원'), false);
  s.services.getWorkRecordReport = async () => { throw Error('현재 월 서버 조회 실패'); };
  s.change('급여 계산월', '2026-11'); await s.flush(); assert.ok(s.hasText('현재 월 서버 조회 실패')); assert.equal(s.hasText('기록 요약'), false);
  s.services.getWorkRecordReport = async () => ({ ...report('2026-11'), people: [], summary: { ...summary(), plannedSeconds: 0, observedSeconds: 0 } });
  s.button('서버 기록 다시 조회').props.onClick(); await s.flush(); assert.ok(s.hasText('이 계산월에 조회할 직원·근무 기록이 없습니다.'));
});

test('actual person records retain multiple same-day and midnight-ended intervals, missing checkout and approved correction', () => {
  const source = transformSync(fs.readFileSync(new URL('../src/components/payroll/WorkRecordDetails.jsx', import.meta.url), 'utf8'), { loader: 'jsx', format: 'cjs', jsx: 'automatic' }).code;
  const s = screenRuntime(), component = s.load(source, { '../../services/workRecordDraft.js': helpers, './WageHistoryEditor.jsx': { default: () => null }, './EstimateDetails.jsx': { default: () => null } });
  const row = (key, start, end) => ({ key, workDate: '2026-12-14', attendanceId: 1, plannedStart: start, plannedEnd: end, checkInTime: start, checkOutTime: end,
    periodPlannedSeconds: 3600, periodObservedSeconds: end ? 3600 : null, recordState: end ? 'COMPLETE' : 'OPEN', linkageState: 'LINKED', issues: [] });
  const person = { name: '직원 A', rows: [row('SHIFT:1', '2026-12-14T09:00:01', '2026-12-14T10:00:01'), { ...row('SHIFT:2', '2026-12-14T23:00:00', '2026-12-15T00:00:00'), approvedCorrectionId: 7 }, row('SHIFT:3', '2026-12-14T15:00:00', null)] };
  s.start(() => component({ person, owner: false }));
  for (const time of ['2026-12-14 09:00:01', '2026-12-14 10:00:01', '2026-12-14 23:00:00', '2026-12-15 00:00:00']) assert.ok(s.hasText(time));
  assert.ok(s.hasText('승인된 근태 정정이 반영된 기록')); assert.ok(s.hasText('퇴근 기록이 없어 완료된 시간으로 계산하지 않았습니다.')); assert.ok(s.hasText('미산정'));
});

test('actual month switch ignores a previous request and rejects late results after a session change', async () => {
  const s = screen(); const old = deferred(); s.services.getWorkRecordReport = async () => old.promise;
  await s.flush(); s.services.getWorkRecordReport = async () => ({ ...report('2026-11'), issues: [{ code: 'NEW', message: '새 월 결과' }] });
  s.change('급여 계산월', '2026-11'); await s.flush(); assert.ok(s.hasText('11 월 기록 요약'));
  old.resolve(report('2026-12')); await s.flush(); assert.ok(s.hasText('11 월 기록 요약'));
  const delayed = deferred(); s.services.getWorkRecordReport = () => delayed.promise; s.change('급여 계산월', '2026-10'); await s.flush();
  s.setVersion(1); delayed.resolve(report('2026-10')); await s.flush(); assert.equal(s.hasText('10 월 기록 요약'), false);
});

test('actual focus refresh only reads, and remote store conflict removes the old report and asks to recheck scope', async () => {
  const s = screen(); await s.flush(); const before = s.calls.filter(call => call[0] === 'report').length;
  s.events.dispatchEvent(new Event('focus')); await s.flush(); assert.equal(s.calls.filter(call => call[0] === 'report').length, before + 1);
  s.services.getWorkRecordReport = async () => { throw Object.assign(Error('활성 매장 변경'), { response: { status: 409, data: { code: 'PAYROLL_STORE_CHANGED' } } }); };
  s.events.dispatchEvent(new Event('focus')); await s.flush(); assert.equal(s.hasButton('매장 상태 다시 확인'), true); assert.equal(s.hasText('기록 요약'), false);
  s.setScope({ ...scope, storeId: 8 }); s.services.getWorkRecordReport = async current => ({ ...report(), storeId: current.storeId });
  s.button('매장 상태 다시 확인').props.onClick(); await s.flush(); assert.equal(s.calls.filter(call => call[0] === 'scope').length, 2);
});

test('actual comparison switches only GET selected flags, ignore an earlier result and reset for a new calculation month', async () => {
  const s = screen(); await s.flush(); assert.equal(s.input('야간수당 반영').props.role, 'switch');
  const old = deferred(); s.services.getWorkRecordReport = () => old.promise; s.change('야간수당 반영', true); await s.flush();
  s.services.getWorkRecordReport = async (current, month, member, switches) => ({ ...report(month), calculation: { switches, people: [] } });
  s.change('예정 휴게 반영', true); await s.flush(); old.resolve({ ...report(), calculation: { switches: helpers.baseOnlySwitches(), people: [] } }); await s.flush();
  assert.equal(s.component('EstimateSummary').props.value.switches.night, true); assert.equal(s.component('EstimateSummary').props.value.switches.breaks, true);
  s.change('급여 계산월', '2026-11'); await s.flush(); assert.equal(s.input('야간수당 반영').props.checked, false); assert.equal(s.input('예정 휴게 반영').props.checked, false);
  assert.equal(s.calls.some(call => ['PUT', 'POST', 'PATCH'].includes(call[0])), false);
});

test('actual CSV button is owner-only, sends current switches once and never downloads a late prior-month response', async () => {
  const staff = screen(); await staff.flush(); assert.equal(staff.hasButton('현재 조건의 점주용 CSV 내려받기'), false);
  const s = screen(); s.setScope({ userId: 3, storeId: 7, position: 'OWNER' }); await s.flush(); s.change('공제 반영', true); await s.flush();
  const action = s.button('현재 조건의 점주용 CSV 내려받기').props.onClick; await Promise.all([action(), action()]); await s.flush();
  assert.equal(s.calls.filter(call => call[0] === 'csv').length, 1); assert.equal(s.calls.find(call => call[0] === 'csv')[4].deductions, true); assert.equal(s.calls.find(call => call[0] === 'download')[1], 'rssol-work-records-2026-12.csv');
  const delayed = deferred(); s.services.getWorkRecordCsv = () => delayed.promise;
  const pending = s.button('현재 조건의 점주용 CSV 내려받기').props.onClick(); s.change('급여 계산월', '2026-11'); await s.flush(); delayed.resolve(new Blob(['old records'])); await pending; await s.flush();
  assert.equal(s.calls.filter(call => call[0] === 'download').length, 1);
  s.services.getWorkRecordCsv = async () => { throw Object.assign(Error('권한 변경'), { response: { status: 403, data: {} } }); };
  await s.button('현재 조건의 점주용 CSV 내려받기').props.onClick(); await s.flush(); assert.equal(s.hasButton('매장 상태 다시 확인'), true); assert.equal(s.hasText('기록 요약'), false);
});
