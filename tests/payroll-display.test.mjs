import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { transformSync } from '../node_modules/esbuild/lib/main.js';
import { screenRuntime } from './helpers/screen-runtime.mjs';
import * as workDraft from '../src/services/workRecordDraft.js';
import * as display from '../src/services/payrollEstimateDisplay.js';

const compile = file => transformSync(fs.readFileSync(new URL(file, import.meta.url), 'utf8'), { loader: 'jsx', format: 'cjs', jsx: 'automatic' }).code;
const code = compile('../src/components/payroll/EstimateDetails.jsx'), modules = { '../../services/workRecordDraft.js': workDraft, '../../services/payrollEstimateDisplay.js': display };
test('actual estimate summary distinguishes zero and missing amounts and payment day stays a display field', () => {
  const s = screenRuntime(), component = s.load(code, modules, {}, 'EstimateSummary');
  s.start(() => component({ value: { plannedTotal: 0, observedTotal: null, paymentDay: null } })); assert.ok(s.hasText('0원')); assert.ok(s.hasText('미산정')); assert.ok(s.hasText('미설정')); assert.ok(s.hasText('계산 기간은 매월 1일~말일'));
});
test('actual component display uses server total and marks unselected amounts rather than filling missing conditions with zero', () => {
  const s = screenRuntime(), component = s.load(code, modules, {}, 'EstimateBasis');
  s.start(() => component({ title: '예정 근무표 기준', value: { status: 'NEEDS_INPUT', basePay: null, total: null, components: [{ code: 'NIGHT', selected: false, status: 'NOT_SELECTED', amount: 0, seconds: null }], issues: [] } }));
  assert.ok(s.hasText('미산정')); assert.ok(s.hasText('미반영')); assert.equal(s.hasText('0원'), false);
  s.start(() => component({ title: '예정 근무표 기준', value: { status: 'READY', basePay: 10000, total: 12345, components: [{ code: 'NIGHT', selected: true, status: 'READY', amount: 2000, seconds: 3600 }], issues: [], rateSlices: [] } }));
  assert.ok(s.hasText('12,345원')); assert.equal(s.hasText('12,000원'), false);
});

test('actual legacy employee card hides old calculated money and opens the current payroll view without opening profile', () => {
  const s = screenRuntime(), source = compile('../src/components/manage/EmployeeInfo.jsx'); let selected = 0, stopped = 0;
  const component = s.load(source, { '../common/RolePortrait.jsx': { default: () => null }, '../common/RoundTag.jsx': { default: () => null }, '../../assets/icons/CoinIcon.jsx': { default: () => null }, '../../assets/icons/PhoneIcon.jsx': { default: () => null },
    '../../assets/icons/DollarIcon.jsx': { default: () => null }, '@ant-design/icons/es/icons/CheckOutlined': { default: () => null }, '../../styles/scheduleWorkspace.css': {} });
  s.start(() => component({ tab: 0, username: '직원 A', monthlypay: 987654321, onPayroll: () => { selected++; } }));
  assert.equal(s.hasText('987654321'), false); assert.equal(s.hasText('0원'), false);
  s.button('예상 급여는 급여 화면에서 확인').props.onClick({ stopPropagation() { stopped++; } }); assert.equal(selected, 1); assert.equal(stopped, 1);
});

test('CSV service permits only owner and binds member/month/store and all six comparison switches', async () => {
  const calls = [], s = screenRuntime(), source = compile('../src/services/WorkRecordService.js');
  const csv = s.load(source, { './Api.js': { default: { async get(path, config) { calls.push([path, config]); return { data: new Blob(['records'], { type: 'text/csv' }), headers: { 'content-type': 'text/csv;charset=UTF-8' } }; } } }, './SchedulePlanService.js': { getSchedulePlanScope() {} }, './workRecordDraft.js': workDraft }, { Blob }, 'getWorkRecordCsv');
  await assert.rejects(csv({ userId: 11, storeId: 7, position: 'STAFF' }, '2026-12'), /점주/); assert.equal(calls.length, 0);
  const switches = { ...workDraft.baseOnlySwitches(), night: true }; await csv({ userId: 3, storeId: 7, position: 'OWNER' }, '2026-12', 101, switches);
  assert.equal(calls[0][0], 'payroll/work-records/store/members/101/export.csv'); assert.equal(calls[0][1].params.expectedStoreId, 7); assert.equal(calls[0][1].params.month, 12); assert.equal(calls[0][1].params.night, true); assert.equal(calls[0][1].params.weekly, false);
});
