import { workRecordDuration, workRecordTime } from '../../services/workRecordDraft.js';
import { estimateMoney, estimateComponentLabel, estimateStatusLabel, estimateIssueLabel } from '../../services/payrollEstimateDisplay.js';

function EstimateIssues({ items }) {
  return items?.length ? <ul className="schedule-warning">{items.map((code, index) => <li key={`${code}-${index}`}>{estimateIssueLabel(code)}</li>)}</ul> : null;
}
export function EstimateBasis({ title, value }) {
  if (!value) return <section><h4>{title}</h4><p>예상 금액을 아직 확인하지 못했습니다.</p></section>;
  return <section className="payroll-estimate-basis" aria-label={title}>
    <h4>{title} · {estimateStatusLabel(value.status)}</h4>
    <p>기본시급 예상액: <strong>{estimateMoney(value.basePay)}</strong></p>
    <div className="schedule-table-wrap"><table><caption>선택한 항목의 반영 내역</caption><thead><tr><th>항목</th><th>상태</th><th>금액</th><th>시간</th></tr></thead><tbody>
      {(value.components || []).map(component => <tr key={component.code}><td>{estimateComponentLabel(component.code)}</td><td>{estimateStatusLabel(component.status)}</td>
        <td>{component.selected ? estimateMoney(component.amount) : '미반영'}</td><td>{component.seconds == null ? '—' : workRecordDuration(component.seconds)}</td></tr>)}
    </tbody></table></div>
    <p>서버 계산 예상 합계: <strong>{estimateMoney(value.total)}</strong></p>
    <EstimateIssues items={value.issues} />
    {(value.rateSlices || []).length > 0 && <details><summary>근무 시작일별 시급 적용 근거</summary>
      <p className="schedule-muted">각 근무의 시작일에 적용되는 시급으로 전체 근무를 계산합니다. 직원별 계산월 합계의 원 미만은 마지막에 버립니다.</p>
      <div className="schedule-table-wrap"><table><thead><tr><th>시작·종료</th><th>시간</th><th>적용 시작일·시급</th><th>계산액</th></tr></thead><tbody>
        {value.rateSlices.map((slice, index) => <tr key={`${slice.workShiftId}-${index}`}><td>{workRecordTime(slice.start)}<br />~ {workRecordTime(slice.end)}</td><td>{workRecordDuration(slice.seconds)}</td><td>{slice.effectiveFrom}<br />{estimateMoney(slice.hourlyWage)}/시간</td><td>{estimateMoney(slice.amount)}</td></tr>)}
      </tbody></table></div>
      <p>원 미만 처리 전 합계: {estimateMoney(value.unroundedTotal)}</p>
    </details>}
  </section>;
}
export default function EstimateDetails({ value }) {
  return <section className="payroll-person-estimate" aria-label="직원별 예상 급여 비교">
    <h3>예상 급여 비교</h3>
    <EstimateBasis title="예정 근무표 기준" value={value?.planned} />
    <EstimateBasis title="실제 출퇴근 기록 기준" value={value?.observed} />
  </section>;
}
export function EstimateSummary({ value }) {
  return <section className="schedule-panel" aria-label="예상 급여 계산 상태">
    <h2>예상 급여 비교</h2>
    {value ? <><p>예정 근무표 기준 예상 합계: <strong>{estimateMoney(value.plannedTotal)}</strong></p><p>실제 출퇴근 기록 기준 예상 합계: <strong>{estimateMoney(value.observedTotal)}</strong></p></>
      : <p className="schedule-warning">미산정 · 급여 계산 규칙과 적용 시급 확인 대기</p>}
    {value && <p>지급일 표시: {value.paymentDay == null ? '미설정' : `매월 ${value.paymentDay}일`} · 계산 기간은 매월 1일~말일입니다.</p>}
    <p className="schedule-muted">반영 스위치는 조회할 때 비교하는 선택입니다. 점주가 저장한 계산 조건을 바꾸거나 지급 기록·정산 확정·실제 송금을 처리하지 않습니다.</p>
    <p className="schedule-muted">휴게는 근무표의 예정 구간입니다. 자동 비교 결과와 실제 휴게 기록을 구분해 주세요. 설정이나 기록이 부족하면 미산정 사유를 표시합니다.</p>
  </section>;
}
