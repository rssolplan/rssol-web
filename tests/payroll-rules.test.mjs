import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { transformSync } from '../node_modules/esbuild/lib/main.js';
import { screenRuntime } from './helpers/screen-runtime.mjs';
import { createPayrollRuleClient } from '../src/services/payrollRuleClient.js';
import * as ruleDraft from '../src/services/payrollRuleDraft.js';
import * as workDraft from '../src/services/workRecordDraft.js';
import * as planDraft from '../src/services/schedulePlanDraft.js';

const scope = { userId: 3, storeId: 7, position: 'OWNER' }, period = { year: 2026, month: 12 }, uuid = '00000000-0000-4000-8000-000000000001';
const clone = value => JSON.parse(JSON.stringify(value)), digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const failure = (status, code) => Object.assign(Error('server failure'), { response: { status, data: { code } } });
function fixture() {
  const values = new Map(), calls = [], store = { receipt: null, mode: 'OK', view: { storeId: 7, ...period, revision: 0, paymentDay: null, settings: ruleDraft.emptyPayrollRules() } };
  const storage = { getItem: key => values.get(key) || null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) };
  const api = {
    async get(path, config) { calls.push(['GET', path, config]); if (path.includes('/operations/')) { if (!store.receipt) throw failure(404); return { data: clone(store.receipt) }; } return { data: clone(store.view) }; },
    async put(path, body) { calls.push(['PUT', path, clone(body)]); if (store.mode === 'LOST') throw Error('connection lost'); if (store.mode === 'CONFLICT') throw failure(409, 'PAYROLL_RULE_OPERATION_CONFLICT');
      store.view = { ...store.view, settings: body.settings, paymentDay: body.paymentDay, revision: store.view.revision + 1 };
      store.receipt = { operationId: body.operationId, storeId: 7, ...period, revision: store.view.revision, paymentDay: body.paymentDay }; return { data: clone(store.receipt) }; },
  };
  return { values, calls, store, api, client: createPayrollRuleClient({ api, storage, createId: () => uuid, hashBody: async value => digest(value) }) };
}

test('rule draft preserves unknown settings and nullable display-only payment day; percentage parsing is exact', () => {
  const empty = ruleDraft.payrollRulePayload(ruleDraft.emptyPayrollRules(), ''); assert.equal(empty.paymentDay, null); assert.equal(empty.settings.fiveOrMoreEmployees, null); assert.equal(empty.settings.breaksConfirmed, null);
  assert.equal(ruleDraft.percentageBasisPoints('3.33'), 333); assert.equal(ruleDraft.percentageBasisPoints('0'), 0); assert.equal(ruleDraft.percentageBasisPoints(''), null);
  assert.throws(() => ruleDraft.percentageBasisPoints('3.333'), /소수/); assert.throws(() => ruleDraft.payrollRulePayload(empty.settings, 32), /지급일/);
  const contract = ruleDraft.emptyPayrollContract(101); assert.equal(contract.weeklyContractMinutes, null); assert.deepEqual(contract.dailyContractMinutes, {});
  assert.throws(() => ruleDraft.payrollRulePayload({ ...empty.settings, breaks: [{ workShiftId: 1, startDatetime: '2026-12-14T13:00', endDatetime: '2026-12-14T12:00' }] }, ''), /순서/);
});

test('lost rules PUT keeps hash/UUID only, survives scope separation, and recovers with GET without another write', async () => {
  const f = fixture(), body = { expectedRevision: 0, ...ruleDraft.payrollRulePayload(ruleDraft.emptyPayrollRules(), '') }; f.store.mode = 'LOST';
  await assert.rejects(f.client.submit(scope, period, body), /아직 확인/); assert.ok(f.client.pending(scope, period));
  const raw = [...f.values.values()][0]; assert.equal(raw.includes('fiveOrMore'), false); assert.equal(raw.includes('paymentDay'), false);
  assert.equal(f.client.pending({ ...scope, storeId: 8 }, period), null); assert.equal(f.client.pending(scope, { year: 2026, month: 11 }), null);
  f.store.receipt = { operationId: uuid, storeId: 7, ...period, revision: 1, paymentDay: null };
  await f.client.recover(scope, period); assert.equal(f.calls.filter(call => call[0] === 'PUT').length, 1); assert.equal(f.values.size, 0);
});

function screen() {
  const f = fixture(), s = screenRuntime(), code = transformSync(fs.readFileSync(new URL('../src/components/payroll/PayrollRuleEditor.jsx', import.meta.url), 'utf8'), { loader: 'jsx', format: 'cjs', jsx: 'automatic' }).code;
  const component = s.load(code, { '../../services/PayrollRuleService.js': { payrollRuleClient: f.client }, '../../services/session.js': { getSessionVersion: () => 0 },
    '../../services/workRecordDraft.js': workDraft, '../../services/payrollRuleDraft.js': ruleDraft, '../../services/schedulePlanDraft.js': planDraft });
  s.start(() => component({ scope, month: '2026-12', people: [], blocked: false })); return { ...s, ...f };
}
test('actual settings form does not invent a payday and waits for one PUT before showing saved conditions', async () => {
  const s = screen(); await s.flush(); assert.equal(s.component('NumberField', '지급일 표시(일)').props.value, '');
  s.component('TruthField', '상시 근로자 5인 이상 매장').props.onChange(true); s.render();
  const action = s.button('계산 조건 저장').props.onClick; await Promise.all([action(), action()]); await s.flush();
  const writes = s.calls.filter(call => call[0] === 'PUT'); assert.equal(writes.length, 1); assert.equal(writes[0][2].paymentDay, null); assert.equal(writes[0][2].settings.fiveOrMoreEmployees, true); assert.equal(writes[0][2].settings.holidayDatesConfirmed, null);
  s.component('NumberField', '지급일 표시(일)').props.onChange('25'); s.render(); await s.button('계산 조건 저장').props.onClick(); await s.flush();
  const body = s.calls.filter(call => call[0] === 'PUT').at(-1)[2]; assert.equal(body.paymentDay, 25); assert.equal(body.year, 2026); assert.equal(body.month, 12); assert.equal(body.expectedRevision, 1);
});

test('actual result-check recovers a saved operation even if the current unsent draft is invalid', async () => {
  const s = screen(); await s.flush(); s.store.mode = 'LOST'; await s.button('계산 조건 저장').props.onClick(); await s.flush(); assert.ok(s.client.pending(scope, period));
  s.button('예정 휴게 구간 추가').props.onClick(); s.render();
  s.store.receipt = { operationId: uuid, storeId: 7, ...period, revision: 1, paymentDay: null };
  await s.button('계산 조건 저장 결과 확인').props.onClick(); await s.flush(); assert.equal(s.values.size, 0); assert.equal(s.calls.filter(call => call[0] === 'PUT').length, 1);
});
