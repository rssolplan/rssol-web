import api from './Api.js';
import { getSchedulePlanScope } from './SchedulePlanService.js';
import { assertWorkRecordReport, parseWorkRecordMonth, workRecordPath, validatedEstimateSwitches } from './workRecordDraft.js';

export const getWorkRecordScope = getSchedulePlanScope;
export async function getWorkRecordReport(scope, month, memberId = null, selected) {
  const period = parseWorkRecordMonth(month);
  const switches = validatedEstimateSwitches(selected);
  const { data } = await api.get(workRecordPath(scope, memberId), { params: { ...period, expectedStoreId: scope.storeId, ...switches } });
  return assertWorkRecordReport(data, scope, period, memberId, switches);
}
export async function getWorkRecordCsv(scope, month, memberId = null, selected) {
  if (scope.position !== 'OWNER') throw new Error('현재 매장의 점주만 CSV를 내려받을 수 있습니다.');
  const period = parseWorkRecordMonth(month), switches = validatedEstimateSwitches(selected);
  const { data, headers } = await api.get(`${workRecordPath(scope, memberId)}/export.csv`, { params: { ...period, expectedStoreId: scope.storeId, ...switches }, responseType: 'blob' });
  if (!(data instanceof Blob) || !String(headers?.['content-type'] || '').toLowerCase().startsWith('text/csv')) throw new Error('CSV 파일을 확인하지 못했습니다. 서버 기록을 다시 조회해 주세요.');
  return data;
}
