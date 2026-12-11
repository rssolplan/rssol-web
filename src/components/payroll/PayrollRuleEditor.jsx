import { useCallback, useEffect, useRef, useState } from 'react';
import { payrollRuleClient } from '../../services/PayrollRuleService.js';
import { getSessionVersion } from '../../services/session.js';
import { parseWorkRecordMonth, workRecordTime } from '../../services/workRecordDraft.js';
import { emptyPayrollRules, emptyPayrollContract, payrollWeekdays, triStateValue, readTriState, payrollRulePayload, percentageBasisPoints } from '../../services/payrollRuleDraft.js';
import { planConflictMessage } from '../../services/schedulePlanDraft.js';

function TruthField({ label, value, onChange, disabled, yes = '예', no = '아니요' }) {
  return <label>{label}<select aria-label={label} value={triStateValue(value)} disabled={disabled} onChange={event => onChange(readTriState(event.target.value))}><option value="">미설정</option><option value="true">{yes}</option><option value="false">{no}</option></select></label>;
}
function NumberField({ label, value, onChange, disabled, min = 0, max = 2400 }) {
  return <label>{label}<input aria-label={label} type="number" min={min} max={max} step="1" value={value ?? ''} disabled={disabled} onChange={event => onChange(event.target.value)} /></label>;
}
function DayField({ label, value, onChange, disabled }) {
  return <label>{label}<select aria-label={label} value={value || ''} disabled={disabled} onChange={event => onChange(event.target.value || null)}><option value="">미설정</option>{payrollWeekdays.map(([day, name]) => <option value={day} key={day}>{name}요일</option>)}</select></label>;
}
function ContractFields({ contract, name, change, remove, disabled }) {
  const updateWeek = (index, field, value) => change('weeks', (contract.weeks || []).map((week, at) => at === index ? { ...week, [field]: value } : week));
  return <fieldset className="payroll-contract"><legend>{name} 계약·주별 확인</legend>
    <label>계약 유형<select aria-label={`${name} 계약 유형`} value={contract.employmentType || ''} disabled={disabled} onChange={event => change('employmentType', event.target.value || null)}><option value="">미설정</option><option value="STANDARD_FIXED">통상 근로 · 고정 계약</option><option value="PART_TIME_FIXED">단시간 근로 · 고정 계약</option><option value="OTHER">그 외 계약</option></select></label>
    <div className="schedule-fields">
      <NumberField label={`${name} 주 계약시간(분)`} value={contract.weeklyContractMinutes} disabled={disabled} onChange={value => change('weeklyContractMinutes', value)} />
      <NumberField label={`${name} 주 계약일수`} value={contract.weeklyContractDays} disabled={disabled} min={1} max={7} onChange={value => change('weeklyContractDays', value)} />
      <NumberField label={`${name} 4주 평균 주 계약시간(분)`} value={contract.fourWeekAverageContractMinutes} disabled={disabled} onChange={value => change('fourWeekAverageContractMinutes', value)} />
      <NumberField label={`${name} 비교 기준 주 근무일수`} value={contract.normalWeeklyContractDays} disabled={disabled} min={1} max={7} onChange={value => change('normalWeeklyContractDays', value)} />
      <DayField label={`${name} 주 시작 요일`} value={contract.weekStartsOn} disabled={disabled} onChange={value => change('weekStartsOn', value)} />
      <DayField label={`${name} 주휴일`} value={contract.weeklyHolidayDay} disabled={disabled} onChange={value => change('weeklyHolidayDay', value)} />
    </div>
    <TruthField label={`${name} 기본시급이 통상시급과 같음`} value={contract.baseWageIsOrdinaryWage} disabled={disabled} onChange={value => change('baseWageIsOrdinaryWage', value)} />
    <p className="schedule-muted">계약서의 요일별 시간을 분으로 입력합니다. 계약상 근무하지 않는 요일은 직접 0분으로 입력할 수 있습니다. 비어 있으면 미설정입니다.</p>
    <div className="schedule-fields">{payrollWeekdays.map(([day, label]) => <NumberField key={day} label={`${name} ${label}요일 계약시간(분)`} value={contract.dailyContractMinutes?.[day]} disabled={disabled} max={480} onChange={value => change('dailyContractMinutes', { ...contract.dailyContractMinutes, [day]: value })} />)}</div>
    {(contract.weeks || []).map((week, index) => <div className="payroll-week-fact" key={index}>
      <label>주 시작 날짜<input aria-label={`${name} 확인 주 ${index + 1} 시작일`} type="date" value={week.weekStart || ''} disabled={disabled} onChange={event => updateWeek(index, 'weekStart', event.target.value)} /></label>
      <TruthField label={`${name} 확인 주 ${index + 1} 전체 재직`} value={week.fullWeekEmployment} disabled={disabled} onChange={value => updateWeek(index, 'fullWeekEmployment', value)} />
      <TruthField label={`${name} 확인 주 ${index + 1} 계약 근무일 모두 출근`} value={week.allContractDaysWorked} disabled={disabled} onChange={value => updateWeek(index, 'allContractDaysWorked', value)} />
      <button type="button" className="schedule-button" disabled={disabled} onClick={() => change('weeks', contract.weeks.filter((_, at) => at !== index))}>확인 주 {index + 1} 삭제</button>
    </div>)}
    <button type="button" className="schedule-button" disabled={disabled} onClick={() => change('weeks', [...(contract.weeks || []), { weekStart: '', fullWeekEmployment: null, allContractDaysWorked: null }])}>{name} 확인 주 추가</button>
    <button type="button" className="schedule-button" disabled={disabled} onClick={remove}>{name} 계약 조건 삭제</button>
  </fieldset>;
}

export default function PayrollRuleEditor({ scope, month, people, blocked, onUpdated, onScopeChanged }) {
  const [snapshot, setSnapshot] = useState(null), [draft, setDraft] = useState(emptyPayrollRules), [paymentDay, setPaymentDay] = useState(''), [holidayText, setHolidayText] = useState(''), [percent, setPercent] = useState('');
  const [loading, setLoading] = useState(true), [busy, setBusy] = useState(false), [pending, setPending] = useState(false), [reload, setReload] = useState(0);
  const [error, setError] = useState(''), [message, setMessage] = useState(''), [newMember, setNewMember] = useState('');
  const mounted = useRef(false), generation = useRef(0), locked = useRef(false), scopeRef = useRef(scope), monthRef = useRef(month), callbacks = useRef({ onUpdated, onScopeChanged });
  scopeRef.current = scope; monthRef.current = month; callbacks.current = { onUpdated, onScopeChanged };
  const apply = useCallback(value => {
    setSnapshot(value); setDraft(value.settings); setPaymentDay(value.paymentDay ?? ''); setHolidayText((value.settings.holidayDates || []).join('\n'));
    setPercent(value.settings.deduction?.rateBasisPoints == null ? '' : String(value.settings.deduction.rateBasisPoints / 100));
  }, []);
  const fail = useCallback(failure => {
    if (failure.code === 'WORK_RECORD_SCOPE_CHANGED' || failure.response?.status === 403 || /STORE_CHANGED$/.test(failure.response?.data?.code || '')) callbacks.current.onScopeChanged?.();
    setError(planConflictMessage(failure));
  }, []);
  useEffect(() => {
    mounted.current = true; let live = true; const token = ++generation.current, version = getSessionVersion();
    const valid = () => live && mounted.current && token === generation.current && scopeRef.current === scope && monthRef.current === month && version === getSessionVersion();
    setLoading(true); setSnapshot(null); setDraft(emptyPayrollRules()); setError(''); setMessage('');
    void (async () => {
      try {
        const period = parseWorkRecordMonth(month), receipt = await payrollRuleClient.recover(scope, period, valid); if (!valid()) return;
        setPending(Boolean(payrollRuleClient.pending(scope, period))); if (receipt) setMessage('이전 계산 조건 저장 결과를 확인했습니다. 최신 조건을 다시 조회합니다.');
        const result = await payrollRuleClient.load(scope, period, valid); if (valid()) apply(result);
      } catch (failure) { if (valid()) fail(failure); }
      finally { if (valid()) setLoading(false); }
    })();
    return () => { live = false; mounted.current = false; generation.current += 1; };
  }, [scope, month, reload, apply, fail]);
  const run = async recovery => {
    if (locked.current || loading || blocked || scope.position !== 'OWNER') return;
    const current = scope, currentMonth = month, version = getSessionVersion(), token = generation.current;
    const valid = () => mounted.current && token === generation.current && scopeRef.current === current && monthRef.current === currentMonth && version === getSessionVersion();
    if (navigator.onLine === false) { setError('연결 후 다시 눌러 주세요. 계산 조건을 자동 저장하지 않습니다.'); return; }
    locked.current = true; setBusy(true); setError(''); setMessage('');
    try {
      const period = parseWorkRecordMonth(currentMonth);
      let receipt;
      if (recovery) receipt = await payrollRuleClient.recover(current, period, valid);
      else {
        const settings = { ...draft, holidayDates: holidayText.split(/[\s,]+/).filter(Boolean), deduction: { ...draft.deduction, rateBasisPoints: draft.deduction?.method === 'PERCENTAGE' ? percentageBasisPoints(percent) : null } };
        const payload = payrollRulePayload(settings, paymentDay);
        receipt = await payrollRuleClient.submit(current, period, { expectedRevision: snapshot?.revision, ...payload }, valid);
      }
      if (!valid()) return; if (!receipt) { setMessage('아직 완료된 저장 결과가 없습니다. 이전과 같은 입력으로 직접 다시 눌러 주세요.'); return; }
      setSnapshot(null); setMessage('계산 조건 저장을 서버에서 확인했습니다. 최신 조건과 예상액을 다시 조회합니다.');
      callbacks.current.onUpdated?.(); const latest = await payrollRuleClient.load(current, period, valid); if (valid()) apply(latest);
    } catch (failure) { if (valid()) { fail(failure); if ([403, 409].includes(failure.response?.status)) { setSnapshot(null); setReload(value => value + 1); } } }
    finally { locked.current = false; if (valid()) { setBusy(false); try { setPending(Boolean(payrollRuleClient.pending(current, parseWorkRecordMonth(currentMonth)))); } catch (failure) { setError(failure.message); } } }
  };
  const disabled = blocked || loading || busy, change = (field, value) => setDraft(previous => ({ ...previous, [field]: value }));
  const shifts = people.flatMap(person => person.rows.filter(row => row.workShiftId && !row.canceled).map(row => ({ ...row, name: person.name }))).filter((row, index, rows) => rows.findIndex(item => item.workShiftId === row.workShiftId) === index);
  return <details className="schedule-panel payroll-rule-editor"><summary>점주용 계산 조건·지급일 표시 설정</summary>
    <p className="schedule-muted">이 계산월의 자동 비교에 사용할 조건입니다. 빈 항목은 미설정으로 남으며 근무표·직원 수로 추정하지 않습니다. 지급일 표시는 계산 기간과 무관합니다.</p>
    {loading && <p role="status">계산 조건을 확인하고 있습니다...</p>}{error && <p role="alert" className="schedule-error">{error}</p>}{message && <p role="status" className="schedule-success">{message}</p>}
    <button type="button" className="schedule-button" disabled={disabled} onClick={() => setReload(value => value + 1)}>저장된 계산 조건 다시 조회</button>
    {snapshot && <>
      <NumberField label="지급일 표시(일)" value={paymentDay} min={1} max={31} disabled={disabled} onChange={setPaymentDay} />
      <p className="schedule-muted">1~31일 중 표시할 날짜입니다. 비워 두어도 급여를 계산할 수 있습니다. 실제 송금이나 지급 완료를 뜻하지 않습니다.</p>
      <TruthField label="상시 근로자 5인 이상 매장" value={draft.fiveOrMoreEmployees} disabled={disabled} onChange={value => change('fiveOrMoreEmployees', value)} />
      <TruthField label="이 계산월의 휴일 날짜를 확인함" value={draft.holidayDatesConfirmed} disabled={disabled} onChange={value => change('holidayDatesConfirmed', value)} />
      <label>휴일 날짜(줄바꿈 또는 쉼표로 구분)<textarea className="shift-change-note" aria-label="휴일 날짜" value={holidayText} placeholder="YYYY-MM-DD" disabled={disabled} onChange={event => setHolidayText(event.target.value)} /></label>
      <TruthField label="근무표의 예정 휴게를 확인함" value={draft.breaksConfirmed} disabled={disabled} onChange={value => change('breaksConfirmed', value)} />
      <p className="schedule-muted">예정 휴게와 실제 휴게는 별개입니다. 예정 휴게가 없음을 확인했다면 구간을 비운 상태로 확인함을 선택할 수 있습니다.</p>
      {(draft.breaks || []).map((interval, index) => <div className="schedule-fields" key={index}>
        <label>휴게 대상 근무<select aria-label={`예정 휴게 ${index + 1} 근무`} value={interval.workShiftId || ''} disabled={disabled} onChange={event => change('breaks', draft.breaks.map((row, at) => at === index ? { ...row, workShiftId: event.target.value } : row))}><option value="">근무를 선택해 주세요</option>{shifts.map(shift => <option key={shift.workShiftId} value={shift.workShiftId}>{shift.name} · {workRecordTime(shift.plannedStart)} ~ {workRecordTime(shift.plannedEnd)}</option>)}</select></label>
        {['startDatetime', 'endDatetime'].map((field, at) => <label key={field}>{at ? '휴게 종료' : '휴게 시작'}<input aria-label={`예정 휴게 ${index + 1} ${at ? '종료' : '시작'}`} type="datetime-local" step="1" value={interval[field] || ''} disabled={disabled} onChange={event => change('breaks', draft.breaks.map((row, position) => position === index ? { ...row, [field]: event.target.value } : row))} /></label>)}
        <button type="button" className="schedule-button" disabled={disabled} onClick={() => change('breaks', draft.breaks.filter((_, at) => at !== index))}>예정 휴게 {index + 1} 삭제</button>
      </div>)}
      <button type="button" className="schedule-button" disabled={disabled} onClick={() => change('breaks', [...(draft.breaks || []), { workShiftId: '', startDatetime: '', endDatetime: '' }])}>예정 휴게 구간 추가</button>
      <h3>직원 계약 조건</h3>
      {(draft.contracts || []).map((contract, index) => <ContractFields key={contract.memberId} contract={contract} name={people.find(person => person.memberId === contract.memberId)?.name || `직원 #${contract.memberId}`} disabled={disabled}
        change={(field, value) => change('contracts', draft.contracts.map((row, at) => at === index ? { ...row, [field]: value } : row))} remove={() => change('contracts', draft.contracts.filter((_, at) => at !== index))} />)}
      <label>조건을 추가할 직원<select aria-label="조건을 추가할 직원" value={newMember} disabled={disabled} onChange={event => setNewMember(event.target.value)}><option value="">직원을 선택해 주세요</option>{people.filter(person => !draft.contracts?.some(contract => contract.memberId === person.memberId)).map(person => <option key={person.memberId} value={person.memberId}>{person.name}</option>)}</select></label>
      <button type="button" className="schedule-button" disabled={disabled || !newMember} onClick={() => { change('contracts', [...(draft.contracts || []), emptyPayrollContract(Number(newMember))]); setNewMember(''); }}>선택한 직원 계약 조건 추가</button>
      <h3>공제 비교 조건</h3>
      <label>공제 방식<select aria-label="공제 방식" value={draft.deduction?.method || 'UNCONFIGURED'} disabled={disabled} onChange={event => change('deduction', { ...draft.deduction, method: event.target.value })}><option value="UNCONFIGURED">미설정</option><option value="NONE">공제 없음</option><option value="PERCENTAGE">점주가 확인한 비율</option></select></label>
      {draft.deduction?.method === 'PERCENTAGE' && <label>공제 비율(%)<input aria-label="공제 비율(%)" type="text" inputMode="decimal" value={percent} disabled={disabled} onChange={event => setPercent(event.target.value)} /></label>}
      <p className="schedule-muted">공제는 설정한 비율의 비교이며 세금 신고·보험료 정산을 완료하지 않습니다.</p>
      <button type="button" className="schedule-button schedule-button--primary" disabled={disabled} onClick={() => run(false)}>계산 조건 저장</button>
    </>}
    {pending && <div className="schedule-warning"><p>결과 확인 중인 계산 조건 저장이 있습니다.</p><button type="button" className="schedule-button" disabled={disabled} onClick={() => run(true)}>계산 조건 저장 결과 확인</button></div>}
  </details>;
}
