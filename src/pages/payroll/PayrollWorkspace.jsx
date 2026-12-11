import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import TopBar from '../../components/layout/header/TopBar.jsx';
import { getWorkRecordReport, getWorkRecordScope, getWorkRecordCsv } from '../../services/WorkRecordService.js';
import { getSessionVersion } from '../../services/session.js';
import { currentWorkRecordMonth, workRecordTime, baseOnlySwitches } from '../../services/workRecordDraft.js';
import { planConflictMessage } from '../../services/schedulePlanDraft.js';
import PersonRecords, { RecordSummary, ReportIssues } from '../../components/payroll/WorkRecordDetails.jsx';
import { EstimateSummary } from '../../components/payroll/EstimateDetails.jsx';
import PayrollRuleEditor from '../../components/payroll/PayrollRuleEditor.jsx';
import '../../styles/scheduleWorkspace.css';
import '../../styles/payrollWorkspace.css';

const positiveMember = value => value == null ? null : /^[1-9]\d*$/.test(value) && Number.isSafeInteger(Number(value)) ? Number(value) : NaN;
export default function PayrollWorkspace() {
  const navigate = useNavigate(), [params, setParams] = useSearchParams();
  const memberId = positiveMember(params.get('member'));
  const [month, setMonth] = useState(currentWorkRecordMonth), [scope, setScope] = useState(null), [loadedReport, setReport] = useState(null);
  const [switches, setSwitches] = useState(baseOnlySwitches);
  const [loading, setLoading] = useState(true), [scopeLoading, setScopeLoading] = useState(true), [error, setError] = useState('');
  const [retry, setRetry] = useState(0), [reload, setReload] = useState(0);
  const [csvBusy, setCsvBusy] = useState(false), [message, setMessage] = useState('');
  const mounted = useRef(false), scopeRef = useRef(null), generation = useRef(0), monthRef = useRef(month), memberRef = useRef(memberId), paramsRef = useRef(setParams);
  const switchesRef = useRef(switches); switchesRef.current = switches;
  const reportKeyRef = useRef('');
  const csvLocked = useRef(false);
  const requestKey = `${scope?.userId}:${scope?.storeId}:${month}:${memberId}:${JSON.stringify(switches)}`;
  monthRef.current = month; memberRef.current = memberId; paramsRef.current = setParams;
  const resetScope = useCallback(() => {
    scopeRef.current = null; generation.current += 1; setScope(null); setReport(null); setSwitches(baseOnlySwitches()); setLoading(false); setScopeLoading(false); paramsRef.current({}, { replace: true });
  }, []);
  useEffect(() => {
    mounted.current = true; let cancelled = false; const version = getSessionVersion();
    const valid = () => !cancelled && mounted.current && version === getSessionVersion();
    setScopeLoading(true); setError('');
    void (async () => {
      try { const current = await getWorkRecordScope(); if (valid()) { scopeRef.current = { ...current, version }; setScope(current); } }
      catch (failure) { if (valid()) setError(planConflictMessage(failure)); }
      finally { if (valid()) { setScopeLoading(false); setLoading(false); } }
    })();
    return () => { cancelled = true; mounted.current = false; generation.current += 1; };
  }, [retry]);
  useEffect(() => {
    if (!scope) return;
    const current = scopeRef.current, token = ++generation.current;
    const valid = () => mounted.current && scopeRef.current === current && current.version === getSessionVersion() && generation.current === token && monthRef.current === month && Object.is(memberRef.current, memberId) && switchesRef.current === switches;
    setLoading(true); if (reportKeyRef.current !== requestKey) setReport(null); setError('');
    void (async () => {
      try { const next = await getWorkRecordReport(current, month, memberId, switches); if (valid()) { reportKeyRef.current = requestKey; setReport(next); } }
      catch (failure) {
        if (valid()) {
          setReport(null);
          if (failure.code === 'WORK_RECORD_SCOPE_CHANGED' || failure.response?.status === 403 || /STORE_CHANGED$/.test(failure.response?.data?.code || '')) resetScope();
          setError(planConflictMessage(failure));
        }
      } finally { if (valid()) setLoading(false); }
    })();
    return () => { generation.current += 1; };
  }, [scope, month, memberId, switches, reload, resetScope, requestKey]);
  useEffect(() => {
    const refresh = () => { if (document.visibilityState !== 'hidden') setReload(value => value + 1); };
    window.addEventListener('focus', refresh); window.addEventListener('online', refresh); document.addEventListener('visibilitychange', refresh);
    return () => { window.removeEventListener('focus', refresh); window.removeEventListener('online', refresh); document.removeEventListener('visibilitychange', refresh); };
  }, []);
  const owner = scope?.position === 'OWNER', pending = loading || scopeLoading;
  const report = reportKeyRef.current === requestKey ? loadedReport : null;
  const downloadCsv = async () => {
    if (!owner || !report || pending || csvLocked.current) return;
    const current = scopeRef.current, selectedMonth = month, selectedMember = memberId, selectedSwitches = switches;
    const valid = () => mounted.current && scopeRef.current === current && current.version === getSessionVersion() && monthRef.current === selectedMonth && Object.is(memberRef.current, selectedMember) && switchesRef.current === selectedSwitches;
    csvLocked.current = true; setCsvBusy(true); setError(''); setMessage('');
    try {
      const blob = await getWorkRecordCsv(current, selectedMonth, selectedMember, selectedSwitches); if (!valid()) return;
      const url = URL.createObjectURL(blob), anchor = document.createElement('a'); anchor.href = url; anchor.download = `rssol-work-records-${selectedMonth}.csv`; document.body.appendChild(anchor); anchor.click(); anchor.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
      setMessage('선택한 계산월·반영 항목의 CSV를 준비했습니다. 예상 비교 자료이며 지급 확정 자료가 아닙니다.');
      setReload(value => value + 1);
    } catch (failure) { if (valid()) { if (failure.response?.status === 403 || /STORE_CHANGED$/.test(failure.response?.data?.code || '')) resetScope(); setError(planConflictMessage(failure)); } }
    finally { csvLocked.current = false; if (mounted.current && current.version === getSessionVersion()) setCsvBusy(false); }
  };
  return <>
    <TopBar title="근무 기록·예상 급여" onBack={() => navigate(owner ? '/owner' : '/employee')} />
    <div className="schedule-workspace payroll-workspace">
      <h1>근무 기록·예상 급여</h1>
      <p className="schedule-muted">현재 매장의 서버 기록입니다. 예정 근무와 실제 출퇴근 기록을 구분합니다. 관측한 시간은 급여 인정 시간이나 정산 확정을 뜻하지 않습니다.</p>
      <label>급여 계산월<input aria-label="급여 계산월" type="month" value={month} onChange={event => { setMonth(event.target.value); setSwitches(baseOnlySwitches()); }} /></label>
      {report && <div className="work-summary"><EstimateSummary value={report.calculation} /></div>}
      {scope && <fieldset className="payroll-switches"><legend>예상 급여 반영 비교</legend>
        {[['breaks', '예정 휴게'], ['weekly', '주휴수당'], ['night', '야간수당'], ['overtime', '연장수당'], ['holiday', '휴일수당'], ['deductions', '공제']].map(([key, label]) => <label key={key} className="payroll-switch">
          <input type="checkbox" role="switch" aria-label={`${label} 반영`} checked={switches[key]} onChange={event => setSwitches(previous => ({ ...previous, [key]: event.target.checked }))} />
          <span className="payroll-switch-track" aria-hidden="true"><span className="payroll-switch-thumb" /></span>
          <span className="payroll-switch-caption">{label} 반영</span>
        </label>)}
      </fieldset>}
      {error && <p role="alert" className="schedule-error">{error}</p>}
      {message && <p role="status" className="schedule-success">{message}</p>}
      {pending && <p role="status">서버 근무 기록을 확인하고 있습니다...</p>}
      {report && pending && <p className="schedule-muted">다시 조회 중입니다. 아래는 같은 조건으로 확인한 이전 서버 기록이며 저장·다운로드는 잠시 기다려 주세요.</p>}
      {!scope && !pending && <button type="button" className="schedule-button" onClick={() => setRetry(value => value + 1)}>매장 상태 다시 확인</button>}
      {scope && <div className="payroll-actions">
        <button type="button" className="schedule-button" disabled={pending} onClick={() => setReload(value => value + 1)}>서버 기록 다시 조회</button>
        {owner && memberId != null && <button type="button" className="schedule-button" onClick={() => setParams({})}>현재 매장의 전체 직원 조회</button>}
        <button type="button" className="schedule-button" onClick={() => navigate(owner ? '/owner/attendance-corrections' : '/employee/attendance-corrections')}>근태 정정 요청·이력</button>
        <button type="button" className="schedule-button" onClick={() => navigate(owner ? '/owner/schedule/list' : '/employee/schedule/modifying')}>예정·확정 근무표 조회</button>
        {owner && <button type="button" className="schedule-button" disabled={pending || csvBusy || !report} onClick={downloadCsv}>현재 조건의 점주용 CSV 내려받기</button>}
      </div>}
      {owner && memberId == null && <PayrollRuleEditor key={`${scope.userId}-${scope.storeId}-${month}`} scope={scope} month={month} people={report?.people || []} blocked={pending} onUpdated={() => setReload(value => value + 1)} onScopeChanged={() => { resetScope(); setError('활성 매장이 변경됐습니다. 매장 상태를 다시 확인해 주세요.'); }} />}
      {report && <>
        <section className="schedule-panel" aria-label="급여 계산월 기록 요약">
          <h2>{report.year}년 {report.month}월 기록 요약</h2>
          <p className="schedule-muted">계산 기간은 매월 1일~말일입니다. 한국시간 · {workRecordTime(report.periodStart)}부터 {workRecordTime(report.periodEnd)} 전까지 시작한 근무를 조회합니다. 지급일 표시는 계산 기간에 영향을 주지 않습니다.</p>
          <p className="schedule-muted">예정 근무는 예정 시작일, 출퇴근 기록은 실제 출근일에 전체 근무를 귀속합니다. 자정을 넘는 근무도 시작일 기준으로 조회하며, 시간은 초 단위로 유지합니다.</p>
          <RecordSummary value={report.summary} />
          <ReportIssues items={report.issues} />
        </section>
        {!report.people.length && <p>이 계산월에 조회할 직원·근무 기록이 없습니다.</p>}
        {report.people.map(person => <PersonRecords key={`${report.storeId}-${report.year}-${report.month}-${person.memberId}`} person={person} scope={scope} blocked={pending} calculation={report.calculation?.people?.find(value => value.memberId === person.memberId)} owner={owner && memberId == null} onSelect={() => setParams({ member: String(person.memberId) })}
          onUpdated={() => setReload(value => value + 1)} onScopeChanged={() => { resetScope(); setError('활성 매장이 변경됐습니다. 매장 상태를 다시 확인해 주세요.'); }} />)}
      </>}
    </div>
  </>;
}
