import { validPlanDate } from './schedulePlanDraft.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const positive = value => Number.isSafeInteger(value) && value > 0;
const uncertain = () => Object.assign(new Error('시급 등록 결과를 아직 확인하지 못했습니다. 서버 결과를 다시 확인해 주세요. 자동 전송하지 않습니다.'), { code: 'WAGE_PENDING' });
export function wageHistoryPath(scope, memberId) {
  if (!positive(scope.userId) || !positive(scope.storeId) || !positive(memberId) || !['OWNER', 'STAFF'].includes(scope.position)) throw new Error('현재 매장과 직원을 확인해 주세요.');
  return scope.position === 'OWNER' ? `payroll/wage-history/store/members/${memberId}` : 'payroll/wage-history/me';
}
export function wageHistoryDraft(effectiveFrom, hourlyWage) {
  const amount = Number(hourlyWage);
  if (!validPlanDate(effectiveFrom)) throw new Error('시급 적용 시작일을 입력해 주세요.');
  if (String(hourlyWage ?? '').trim() === '' || !Number.isSafeInteger(amount) || amount < 1 || amount > 1000000000) throw new Error('시급을 1~1,000,000,000원의 정수로 입력해 주세요.');
  return { effectiveFrom, hourlyWage: amount };
}
export function createWageHistoryClient({ api, storage, hashBody, createId }) {
  const key = (scope, memberId) => { wageHistoryPath(scope, memberId); return `rssol.wage-history.pending.v1:${scope.userId}:${scope.storeId}:${memberId}`; };
  const assertCurrent = valid => { if (!valid()) throw new Error('로그인 또는 매장이 변경됐습니다. 화면을 다시 확인해 주세요.'); };
  const read = (scope, memberId) => {
    const raw = storage.getItem(key(scope, memberId)); if (!raw) return null;
    let value; try { value = JSON.parse(raw); } catch { throw new Error('시급 대기 기록을 읽을 수 없습니다. 기존 기록을 보존했습니다.'); }
    if (value?.version !== 1 || !UUID.test(value.operationId || '') || !/^[0-9a-f]{64}$/.test(value.hash || '')) throw new Error('시급 대기 기록을 확인할 수 없습니다. 기존 기록을 보존했습니다.');
    return { operationId: value.operationId, hash: value.hash };
  };
  const complete = (scope, memberId, operationId) => { if (read(scope, memberId)?.operationId === operationId) storage.removeItem(key(scope, memberId)); };
  const accepted = (scope, memberId, operationId, value) => value?.operationId === operationId && value.storeId === scope.storeId && value.memberId === memberId && positive(value.rateId);
  async function lookup(scope, memberId, pending, valid) {
    assertCurrent(valid);
    try {
      const { data } = await api.get(`payroll/wage-history/operations/${pending.operationId}`, { params: { expectedStoreId: scope.storeId } });
      assertCurrent(valid); if (!accepted(scope, memberId, pending.operationId, data)) throw uncertain();
      complete(scope, memberId, pending.operationId); return data;
    } catch (failure) { assertCurrent(valid); if (failure.response?.status === 404) return null; throw failure; }
  }
  return {
    pending: read,
    async load(scope, memberId, valid = () => true) {
      assertCurrent(valid); const { data } = await api.get(wageHistoryPath(scope, memberId), { params: { expectedStoreId: scope.storeId } }); assertCurrent(valid);
      if (data?.storeId !== scope.storeId) throw Object.assign(new Error('활성 매장이 변경됐습니다. 매장 상태를 다시 확인해 주세요.'), { code: 'WORK_RECORD_SCOPE_CHANGED' });
      if (data.memberId !== memberId || !positive(data.userId) || scope.position === 'STAFF' && data.userId !== scope.userId || !Number.isSafeInteger(data.revision) || data.revision < 0 || !Array.isArray(data.rates)) throw new Error('현재 직원의 시급 이력을 확인할 수 없습니다.');
      if (data.rates.some(rate => !positive(rate.id) || !validPlanDate(rate.effectiveFrom) || !positive(rate.hourlyWage))) throw new Error('시급 이력의 적용일과 금액을 확인할 수 없습니다.');
      return data;
    },
    async recover(scope, memberId, valid = () => true) { const pending = read(scope, memberId); return pending ? lookup(scope, memberId, pending, valid) : null; },
    async submit(scope, memberId, body, valid = () => true) {
      assertCurrent(valid); const path = wageHistoryPath(scope, memberId);
      if (scope.position !== 'OWNER' || body.expectedStoreId !== scope.storeId || !Number.isSafeInteger(body.expectedRevision) || body.expectedRevision < 0) throw new Error('점주 권한과 최신 매장·시급 이력을 확인해 주세요.');
      const payload = { expectedStoreId: scope.storeId, expectedRevision: body.expectedRevision, ...wageHistoryDraft(body.effectiveFrom, body.hourlyWage) };
      let pending = read(scope, memberId);
      if (pending) { const result = await lookup(scope, memberId, pending, valid); if (result) return result; }
      const hash = await hashBody({ path, payload }); assertCurrent(valid);
      if (pending && pending.hash !== hash) throw new Error('결과 확인 중인 시급 등록과 내용이 다릅니다. 이전 처리 결과를 먼저 확인해 주세요.');
      if (!pending) {
        pending = { operationId: createId(), hash }; if (!UUID.test(pending.operationId) || !/^[0-9a-f]{64}$/.test(hash)) throw new Error('시급 등록 식별자를 준비하지 못했습니다.');
        if (read(scope, memberId)) throw new Error('다른 화면의 시급 처리 결과를 먼저 확인해 주세요.');
        storage.setItem(key(scope, memberId), JSON.stringify({ version: 1, ...pending }));
      }
      try {
        const { data } = await api.post(path, { operationId: pending.operationId, ...payload }); assertCurrent(valid);
        if (!accepted(scope, memberId, pending.operationId, data)) throw uncertain();
        complete(scope, memberId, pending.operationId); return data;
      } catch (failure) {
        assertCurrent(valid); const status = failure.response?.status, code = failure.response?.data?.code || failure.response?.data?.error;
        if ([400, 403, 422].includes(status) || status === 409 && code !== 'PAYROLL_WAGE_OPERATION_CONFLICT') { complete(scope, memberId, pending.operationId); throw failure; }
        try { const result = await lookup(scope, memberId, pending, valid); if (result) return result; } catch { assertCurrent(valid); }
        throw uncertain();
      }
    },
  };
}
