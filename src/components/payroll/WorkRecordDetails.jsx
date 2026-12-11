import { useState } from 'react';
import { workRecordDuration, workRecordTime, recordStateLabel, recordLinkageLabel } from '../../services/workRecordDraft.js';
import WageHistoryEditor from './WageHistoryEditor.jsx';
import EstimateDetails from './EstimateDetails.jsx';

const count = value => Number.isSafeInteger(value) && value >= 0 ? `${value}건` : '확인 필요';
export function RecordSummary({ value }) {
  return <dl className="payroll-summary">
    <div><dt>예정 근무시간</dt><dd>{workRecordDuration(value?.plannedSeconds)}</dd></div>
    <div><dt>근무표에 연결된 완료 기록 시간</dt><dd>{workRecordDuration(value?.observedSeconds)}</dd></div>
    <div><dt>예정 근무</dt><dd>{count(value?.shiftCount)}</dd></div>
    <div><dt>출퇴근 미기록</dt><dd>{count(value?.notRecordedCount)}</dd></div>
    <div><dt>퇴근 미기록</dt><dd>{count(value?.openCount)}</dd></div>
    <div><dt>출퇴근 기록 완료</dt><dd>{count(value?.completeCount)}</dd></div>
    <div><dt>근무표 미연결 기록</dt><dd>{count(value?.unlinkedCount)}</dd></div>
    <div><dt>취소된 근무</dt><dd>{count(value?.canceledCount)}</dd></div>
  </dl>;
}
export function ReportIssues({ items }) {
  return items?.length ? <ul className="schedule-warning">{items.map((issue, index) => <li key={`${issue.code}-${index}`}>{issue.message || '서버 기록을 다시 확인해 주세요.'}</li>)}</ul> : null;
}
export default function PersonRecords({ person, scope, blocked, owner, calculation, onSelect, onUpdated, onScopeChanged }) {
  const [visible, setVisible] = useState(50);
  return <section className="schedule-panel" aria-label={`${person.name} 근무 기록`}>
    <h2>{person.name}</h2>
    {owner && <button type="button" className="schedule-button" onClick={onSelect}>이 직원 기록만 조회</button>}
    <RecordSummary value={person.summary} />
    {scope && <WageHistoryEditor scope={scope} memberId={person.memberId} blocked={blocked} onUpdated={onUpdated} onScopeChanged={onScopeChanged} />}
    <EstimateDetails value={calculation} />
    {!person.rows.length && <p>이 정산기간에 조회된 근무표·출퇴근 기록이 없습니다.</p>}
    <ul className="payroll-records">{person.rows.slice(0, visible).map(row => <li key={row.key}>
      <h3>근무일 {row.workDate}{row.canceled ? ' · 취소된 근무' : ''}</h3>
      <p className="payroll-state">{recordStateLabel(row.recordState)} · {recordLinkageLabel(row.linkageState)}</p>
      <dl className="payroll-times">
        <div><dt>예정 시작</dt><dd>{workRecordTime(row.plannedStart)}</dd></div>
        <div><dt>예정 종료</dt><dd>{workRecordTime(row.plannedEnd)}</dd></div>
        <div><dt>실제 출근 기록</dt><dd>{workRecordTime(row.checkInTime)}</dd></div>
        <div><dt>실제 퇴근 기록</dt><dd>{workRecordTime(row.checkOutTime)}</dd></div>
        <div><dt>정산기간에 귀속된 예정시간</dt><dd>{workRecordDuration(row.periodPlannedSeconds)}</dd></div>
        <div><dt>정산기간에 귀속된 완료 기록 시간</dt><dd>{workRecordDuration(row.periodObservedSeconds)}</dd></div>
      </dl>
      {row.approvedCorrectionId != null && <p className="schedule-success">승인된 근태 정정이 반영된 기록입니다.</p>}
      {row.recordState === 'OPEN' && <p className="schedule-muted">퇴근 기록이 없어 완료된 시간으로 계산하지 않았습니다.</p>}
      {row.linkageState !== 'LINKED' && row.attendanceId != null && <p className="schedule-muted">근무표 연결을 확인해야 하는 출퇴근 기록입니다. 날짜가 같다는 이유로 다른 근무에 합치지 않습니다.</p>}
      <ReportIssues items={row.issues} />
    </li>)}</ul>
    {visible < person.rows.length && <button type="button" className="schedule-button" onClick={() => setVisible(value => value + 50)}>근무 기록 더 보기 ({person.rows.length - visible}건)</button>}
  </section>;
}

