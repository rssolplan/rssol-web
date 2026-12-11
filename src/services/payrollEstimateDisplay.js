export const estimateMoney = value => typeof value === 'number' && Number.isFinite(value) ? `${value.toLocaleString('ko-KR', { maximumFractionDigits: 20 })}원` : '미산정';
export const estimateComponentLabel = code => ({ BREAK: '예정 휴게시간 차감', WEEKLY: '주휴수당', NIGHT: '야간수당', OVERTIME: '연장수당', HOLIDAY: '휴일수당', DEDUCTION: '공제' })[code] || '추가 계산 항목';
export const estimateStatusLabel = status => ({ READY: '계산됨', NEEDS_INPUT: '설정·기록 확인 필요', NOT_SELECTED: '미반영', NOT_APPLICABLE: '현재 설정상 해당 없음' })[status] || '계산 상태 확인 필요';
export const estimateIssueLabel = code => ({
  UNLINKED_ATTENDANCE: '근무표에 연결되지 않은 출퇴근 기록이 있습니다.', INCOMPLETE_ATTENDANCE: '출근 또는 퇴근 기록이 완성되지 않았습니다.',
  OVERLAPPING_RECORDS: '서로 겹치는 근무 기록을 확인해 주세요.', HOURLY_WAGE_REQUIRED: '근무 시작일에 적용할 시급을 등록해 주세요.',
  PLANNED_BREAKS_REQUIRED: '근무표의 예정 휴게 구간과 확인 여부를 설정해 주세요.', BASE_ESTIMATE_INCOMPLETE: '기본시급 예상액을 계산할 조건이 부족합니다.',
  PLANNED_BREAK_IS_NOT_ACTUAL_REST: '반영한 휴게는 근무표의 예정 구간입니다. 실제 휴게를 확인한 기록과 구분해 주세요.',
  WORKPLACE_SIZE_REQUIRED: '매장의 상시 근로자 규모를 설정해 주세요.', ORDINARY_WAGE_CONFIRMATION_REQUIRED: '기본시급을 통상시급으로 사용할 수 있는지 확인해 주세요.',
  FIXED_CONTRACT_REQUIRED: '계약 근무시간과 계약 유형을 설정해 주세요.', HOLIDAY_CALENDAR_REQUIRED: '해당 정산기간의 휴일 날짜와 확인 여부를 설정해 주세요.',
  OVERTIME_CONTEXT_INCOMPLETE: '연장수당 비교에 필요한 같은 주의 다른 근무·이전 달 출퇴근 기록도 완성되어야 합니다.',
  STATUTORY_PREMIUM_SCOPE_ONLY: '현재 매장 규모 설정에 따른 수당 적용 범위로 비교했습니다.', DEDUCTION_RULE_REQUIRED: '적용할 공제 방식과 비율을 설정해 주세요.',
  GROSS_ESTIMATE_INCOMPLETE: '공제 전 예상 합계를 먼저 계산할 수 있어야 합니다.', INVALID_DEDUCTION_RULE: '공제 방식과 비율을 확인해 주세요.',
  OWNER_CONFIGURED_DEDUCTION_NOT_TAX_SETTLEMENT: '점주가 설정한 공제 비교이며 세금 정산을 완료한 금액이 아닙니다.',
  WEEKLY_CONTRACT_AND_REFERENCE_REQUIRED: '주휴 비교에 필요한 계약시간·평균 계약시간·주 시작일·주휴일을 설정해 주세요.',
  UNSUPPORTED_CONTRACT_TYPE: '현재 자동 비교를 지원하는 계약 유형을 확인해 주세요.', WEEKLY_EMPLOYMENT_AND_ATTENDANCE_FACTS_REQUIRED: '해당 주의 재직 여부와 계약 근무일 출근 여부를 확인해 주세요.',
})[code] || '자동 계산에 필요한 설정 또는 근무 기록을 확인해 주세요.';
