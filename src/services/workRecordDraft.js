export function currentWorkRecordMonth(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit' }).formatToParts(now);
  return `${parts.find(part => part.type === 'year').value}-${parts.find(part => part.type === 'month').value}`;
}

export const estimateSwitchKeys = ['breaks', 'weekly', 'night', 'overtime', 'holiday', 'deductions'];
export const baseOnlySwitches = () => Object.fromEntries(estimateSwitchKeys.map(key => [key, false]));
export function validatedEstimateSwitches(value = baseOnlySwitches()) {
  if (estimateSwitchKeys.some(key => typeof value?.[key] !== 'boolean')) throw new Error('급여 비교 항목을 다시 선택해 주세요.');
  return Object.fromEntries(estimateSwitchKeys.map(key => [key, value[key]]));
}

export function parseWorkRecordMonth(value) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(String(value)) || Number(String(value).slice(0, 4)) < 1)
    throw new Error('조회할 연도와 월을 선택해 주세요.');
  return { year: Number(value.slice(0, 4)), month: Number(value.slice(5, 7)) };
}

export function workRecordDuration(seconds) {
  if (seconds === null) return '미산정';
  if (!Number.isSafeInteger(seconds) || seconds < 0) return '확인 필요';
  const hours = Math.floor(seconds / 3600), minutes = Math.floor(seconds % 3600 / 60), rest = seconds % 60;
  return `${hours}시간 ${minutes}분 ${rest}초`;
}

export const workRecordTime = value => value ? String(value).replace('T', ' ') : '미기록';
export const recordStateLabel = value => ({ NOT_RECORDED: '출퇴근 미기록', OPEN: '퇴근 미기록', COMPLETE: '출퇴근 기록 완료', INVALID: '시각 확인 필요', AMBIGUOUS: '기록 연결 확인 필요' })[value] || '기록 상태 확인 필요';
export const recordLinkageLabel = value => ({ LINKED: '근무표에 연결됨', UNLINKED: '근무표에 연결되지 않음', MISMATCHED: '연결 정보 불일치', AMBIGUOUS: '여러 기록의 연결 확인 필요', NOT_RECORDED: '연결할 출퇴근 기록 없음' })[value] || '연결 상태 확인 필요';

export function workRecordPath(scope, memberId) {
  if (![scope.userId, scope.storeId].every(value => Number.isSafeInteger(value) && value > 0) || !['OWNER', 'STAFF'].includes(scope.position))
    throw new Error('로그인한 매장과 역할을 확인해 주세요.');
  if (memberId != null && (!Number.isSafeInteger(memberId) || memberId < 1 || scope.position !== 'OWNER'))
    throw new Error('현재 매장에서 조회할 수 있는 직원 기록을 선택해 주세요.');
  return scope.position === 'STAFF' ? 'payroll/work-records/me' : memberId ? `payroll/work-records/store/members/${memberId}` : 'payroll/work-records/store';
}

export function assertWorkRecordReport(report, scope, period, memberId, switches = baseOnlySwitches()) {
  if (report?.storeId !== scope.storeId) throw Object.assign(new Error('활성 매장이 변경됐습니다. 매장 상태를 다시 확인해 주세요.'), { code: 'WORK_RECORD_SCOPE_CHANGED' });
  if (report.year !== period.year || report.month !== period.month || report.zoneId !== 'Asia/Seoul' || !Array.isArray(report.people))
    throw new Error('선택한 월의 서버 기록을 확인할 수 없습니다. 다시 조회해 주세요.');
  if (report.people.some(person => !Number.isSafeInteger(person.memberId) || !Number.isSafeInteger(person.userId) || !Array.isArray(person.rows) ||
      scope.position === 'STAFF' && person.userId !== scope.userId || memberId != null && person.memberId !== memberId))
    throw new Error('현재 계정·직원의 서버 기록을 확인할 수 없습니다. 다시 조회해 주세요.');
  if (report.calculation && estimateSwitchKeys.some(key => report.calculation.switches?.[key] !== switches[key]))
    throw new Error('선택한 급여 비교 항목의 계산 결과를 다시 조회해 주세요.');
  if (!report.calculation && estimateSwitchKeys.some(key => switches[key])) throw new Error('급여 비교 계산 결과를 아직 확인하지 못했습니다.');
  return report;
}
