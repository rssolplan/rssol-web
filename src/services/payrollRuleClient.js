const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const pendingError = () => new Error('계산 조건 저장 결과를 아직 확인하지 못했습니다. 서버 결과를 다시 확인해 주세요. 자동 전송하지 않습니다.');
export function createPayrollRuleClient({ api, storage, createId, hashBody }) {
  const key = (scope, period) => {
    if (![scope.userId, scope.storeId].every(value => Number.isSafeInteger(value) && value > 0) || scope.position !== 'OWNER' || !Number.isSafeInteger(period.year) || !Number.isSafeInteger(period.month) || period.month < 1 || period.month > 12) throw new Error('현재 매장의 점주 권한과 계산월을 확인해 주세요.');
    return `rssol.payroll-rule.pending.v1:${scope.userId}:${scope.storeId}:${period.year}:${period.month}`;
  };
  const read = (scope, period) => {
    const raw = storage.getItem(key(scope, period)); if (!raw) return null;
    let value; try { value = JSON.parse(raw); } catch { throw new Error('계산 조건 대기 기록을 읽을 수 없습니다. 기존 기록을 보존했습니다.'); }
    if (value?.version !== 1 || !UUID.test(value.operationId || '') || !/^[0-9a-f]{64}$/.test(value.hash || '')) throw new Error('계산 조건 대기 기록을 확인할 수 없습니다. 기존 기록을 보존했습니다.'); return { operationId: value.operationId, hash: value.hash };
  };
  const current = valid => { if (!valid()) throw new Error('계정·매장·계산월이 변경됐습니다. 화면을 다시 확인해 주세요.'); };
  const same = (scope, period, value) => value?.storeId === scope.storeId && value.year === period.year && value.month === period.month;
  const clear = (scope, period, operationId) => { if (read(scope, period)?.operationId === operationId) storage.removeItem(key(scope, period)); };
  async function recover(scope, period, valid) {
    const record = read(scope, period); if (!record) return null; current(valid);
    try {
      const { data } = await api.get(`payroll/rules/operations/${record.operationId}`, { params: { expectedStoreId: scope.storeId } }); current(valid);
      if (!same(scope, period, data) || data.operationId !== record.operationId) throw pendingError(); clear(scope, period, record.operationId); return data;
    } catch (failure) { current(valid); if (failure.response?.status === 404) return null; throw failure; }
  }
  return {
    pending: read,
    recover: (scope, period, valid = () => true) => recover(scope, period, valid),
    async load(scope, period, valid = () => true) {
      key(scope, period); current(valid); const { data } = await api.get('payroll/rules', { params: { expectedStoreId: scope.storeId, ...period } }); current(valid);
      if (data?.storeId !== scope.storeId) throw Object.assign(new Error('활성 매장이 변경됐습니다. 매장 상태를 다시 확인해 주세요.'), { code: 'WORK_RECORD_SCOPE_CHANGED' });
      if (!same(scope, period, data) || !Number.isSafeInteger(data.revision) || data.revision < 0 || !data.settings) throw new Error('현재 매장·계산월의 계산 조건을 확인할 수 없습니다.'); return data;
    },
    async submit(scope, period, body, valid = () => true) {
      key(scope, period); current(valid); const payload = { expectedStoreId: scope.storeId, ...period, expectedRevision: body.expectedRevision, settings: body.settings, paymentDay: body.paymentDay };
      if (!Number.isSafeInteger(payload.expectedRevision) || payload.expectedRevision < 0) throw new Error('최신 계산 조건을 먼저 조회해 주세요.');
      let record = read(scope, period); if (record) { const found = await recover(scope, period, valid); if (found) return found; }
      const hash = await hashBody(payload); current(valid);
      if (record && record.hash !== hash) throw new Error('결과 확인 중인 계산 조건과 내용이 다릅니다. 이전 저장 결과를 먼저 확인해 주세요.');
      if (!record) { record = { operationId: createId(), hash }; if (!UUID.test(record.operationId) || !/^[0-9a-f]{64}$/.test(hash) || read(scope, period)) throw new Error('계산 조건 저장을 준비하지 못했습니다.'); storage.setItem(key(scope, period), JSON.stringify({ version: 1, ...record })); }
      try {
        const { data } = await api.put('payroll/rules', { operationId: record.operationId, ...payload }); current(valid);
        if (!same(scope, period, data) || data.operationId !== record.operationId) throw pendingError(); clear(scope, period, record.operationId); return data;
      } catch (failure) {
        current(valid); const status = failure.response?.status, code = failure.response?.data?.code || failure.response?.data?.error;
        if ([400, 403, 422].includes(status) || status === 409 && code !== 'PAYROLL_RULE_OPERATION_CONFLICT') { clear(scope, period, record.operationId); throw failure; }
        try { const found = await recover(scope, period, valid); if (found) return found; } catch { current(valid); } throw pendingError();
      }
    },
  };
}
