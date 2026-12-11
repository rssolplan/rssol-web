import { planDateTimeLabel } from './schedulePlanDraft.js';

export const shiftRangeLabel = item => `${planDateTimeLabel(item.startDatetime)} ~ ${planDateTimeLabel(item.endDatetime)}`;
export const shiftChangeStateLabel = value => ({ OPEN: '진행 중', FILLED: '승인 완료', CANCELLED: '취소됨', EXPIRED: '근무 시작으로 만료', STALE: '기준 근무가 바뀌어 종료' })[value] || '상태 확인 필요';
export const shiftResponseLabel = value => ({ ACCEPTED: '점주 승인 대기', REJECTED: '참여 거절', WITHDRAWN: '수락 철회', APPROVED: '승인됨 · 근무 반영', DECLINED: '점주 승인 거절', CLOSED: '요청 종료' })[value] || '응답 없음';
export function shiftInstantLabel(value) {
  const date = new Date(value);
  return value && !Number.isNaN(date.valueOf()) ? `${new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', dateStyle: 'short', timeStyle: 'short', hour12: false }).format(date)} (한국시간)` : '기록 시각 확인 필요';
}
export function notificationRoute(item, scope) {
  const role = scope.position === 'OWNER' ? 'owner' : 'employee';
  if (item.storeId !== scope.storeId) return null;
  if (item.targetType === 'SCHEDULE_CHANGE' && Number.isSafeInteger(item.targetId) && item.targetId > 0)
    return `/${role}/shift-changes?change=${item.targetId}`;
  if (item.targetType === 'SCHEDULE_PLAN' && Number.isSafeInteger(item.targetId) && item.targetId > 0)
    return role === 'owner' ? `/owner/schedule/list?plan=${item.targetId}` : `/employee/schedule/modifying?plan=${item.targetId}`;
  if (['SHIFT_SWAP_REQUEST', 'EXTRA_SHIFT_REQUEST', 'EXTRA_SHIFT_RESPONSE'].includes(item.targetType)) return `/${role}/shift-changes`;
  if (item.type === 'SCHEDULE_INPUT_REQUEST') return role === 'owner' ? '/owner/schedule/list' : '/employee/schedule/modifying';
  return null;
}
export function buildShiftChangeDraft(scope, context, draft) {
  if (context.storeId !== scope.storeId) throw new Error('활성 매장이 변경됐습니다. 매장 상태를 다시 확인해 주세요.');
  if (!['SWAP', 'EXTRA'].includes(draft.kind)) throw new Error('요청 종류를 확인해 주세요.');
  const shiftId = Number(draft.shiftId), shift = context.shifts.find(item => item.id === shiftId);
  if (!shift || (draft.kind === 'SWAP' ? shift.canRequestSwap !== true : shift.canRequestExtra !== true))
    throw new Error('현재 요청할 수 있는 확정 근무를 선택해 주세요.');
  const headcount = draft.kind === 'SWAP' ? 1 : Number(draft.headcount);
  if (draft.kind === 'EXTRA' && (String(draft.headcount).trim() === '' || !Number.isInteger(headcount) || headcount < 1 || headcount > 50))
    throw new Error('추가 필요 인원을 1~50명의 정수로 직접 입력해 주세요.');
  const reason = String(draft.reason || '').trim(); if (reason.length > 500) throw new Error('사유는 500자 이내로 입력해 주세요.');
  return { expectedStoreId: scope.storeId, kind: draft.kind, shiftId, headcount, reason };
}
