const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const pendingError = () => Object.assign(new Error('처리 결과를 아직 확인하지 못했습니다. 서버 결과를 다시 확인하거나 이전과 같은 입력으로 직접 다시 눌러 주세요. 자동 전송하지 않습니다.'), { code: 'SCHEDULE_RESULT_PENDING' });

export function createSchedulePlanOutbox(storage) {
  const key = (scope, operation, planId) => {
    if (![scope.userId, scope.storeId].every(value => Number.isSafeInteger(value) && value > 0) ||
        !['create', 'confirm'].includes(operation) || operation === 'confirm' && (!Number.isSafeInteger(planId) || planId < 1))
      throw new Error('로그인 계정과 매장·근무표를 확인해 주세요.');
    return `rssol.schedule-plan.pending.v1:${scope.userId}:${scope.storeId}:${operation}${operation === 'confirm' ? `:${planId}` : ''}`;
  };
  return {
    read(scope, operation, planId) {
      const raw = storage.getItem(key(scope, operation, planId));
      if (!raw) return null;
      let value; try { value = JSON.parse(raw); } catch { throw new Error('근무표 대기 기록을 읽을 수 없습니다. 기록을 보존했습니다.'); }
      if (![1, 2].includes(value.version) || !UUID.test(value.requestId || '') || !/^[0-9a-f]{64}$/.test(value.hash || ''))
        throw new Error('근무표 대기 기록을 확인할 수 없습니다. 기록을 보존했습니다.');
      return { version: value.version, requestId: value.requestId, hash: value.hash };
    },
    save(scope, operation, planId, value) {
      const prior = this.read(scope, operation, planId);
      if (!UUID.test(value.requestId || '') || !/^[0-9a-f]{64}$/.test(value.hash || '') ||
          prior && (prior.requestId !== value.requestId || prior.hash !== value.hash))
        throw new Error('이전 근무표 요청의 결과를 먼저 확인해 주세요.');
      storage.setItem(key(scope, operation, planId), JSON.stringify({ version: 2, requestId: value.requestId, hash: value.hash }));
    },
    complete(scope, operation, planId, requestId) {
      if (this.read(scope, operation, planId)?.requestId === requestId) storage.removeItem(key(scope, operation, planId));
    },
  };
}

export function createSchedulePlanClient({ api, outbox, hashBody, createId }) {
  const assertCurrent = valid => { if (!valid()) throw new Error('로그인 또는 매장이 변경됐습니다. 화면을 다시 열어 주세요.'); };
  const path = (operation, requestId) => operation === 'create'
    ? `schedule-plans/requests/${requestId}` : `schedule-plans/confirmations/${requestId}`;
  const accepted = (operation, scope, planId, requestId, data) => operation === 'create'
    ? Number.isSafeInteger(data?.id) && data.id > 0 && data.storeId === scope.storeId
    : data?.requestId === requestId && data.planId === planId && Number.isSafeInteger(data.scheduleId) && Array.isArray(data.workShiftIds);
  async function lookup(scope, operation, planId, pending, valid) {
    assertCurrent(valid);
    try {
      const { data } = await api.get(path(operation, pending.requestId));
      assertCurrent(valid);
      if (!accepted(operation, scope, planId, pending.requestId, data)) throw pendingError();
      outbox.complete(scope, operation, planId, pending.requestId);
      return data;
    } catch (error) {
      assertCurrent(valid);
      if (error.response?.status === 404) return null;
      throw error;
    }
  }
  return {
    pending: (scope, operation, planId) => outbox.read(scope, operation, planId),
    async recover(scope, operation, planId, valid = () => true) {
      const pending = outbox.read(scope, operation, planId);
      return pending ? lookup(scope, operation, planId, pending, valid) : null;
    },
    async submit(scope, operation, planId, body, valid = () => true) {
      assertCurrent(valid);
      if (operation === 'create' && body.expectedStoreId !== scope.storeId)
        throw new Error('요청할 매장과 현재 화면의 매장이 다릅니다. 매장 상태를 다시 확인해 주세요.');
      let pending = outbox.read(scope, operation, planId);
      if (pending) { const found = await lookup(scope, operation, planId, pending, valid); if (found) return found; }
      // Version 1 creation hashes predate the required store context. Only GET may recover them.
      if (operation === 'create' && pending?.version === 1)
        throw new Error('이전 형식의 요청 등록 결과가 아직 확인되지 않았습니다. 원래 요청 번호로 서버 결과를 확인해 주세요. 새 형식으로 자동 변환하거나 전송하지 않습니다.');
      const hash = await hashBody(body);
      assertCurrent(valid);
      if (pending && pending.hash !== hash) throw new Error('확인 중인 요청과 입력이 다릅니다. 이전과 같은 내용으로 다시 확인해 주세요.');
      if (!pending) { pending = { requestId: createId(), hash }; outbox.save(scope, operation, planId, pending); }
      try {
        assertCurrent(valid);
        const { data } = await api.post(operation === 'create' ? 'schedule-plans' : `schedule-plans/${planId}/confirm`, { requestId: pending.requestId, ...body });
        assertCurrent(valid);
        if (!accepted(operation, scope, planId, pending.requestId, data)) throw pendingError();
        outbox.complete(scope, operation, planId, pending.requestId);
        return data;
      } catch (error) {
        assertCurrent(valid);
        const status = error.response?.status;
        const code = error.response?.data?.code || error.response?.data?.error || '';
        if ([400, 422].includes(status) || status === 409 && !['SCHEDULE_CONFIRMATION_ID_CONFLICT', 'SCHEDULE_REQUEST_ID_CONFLICT'].includes(code)) {
          outbox.complete(scope, operation, planId, pending.requestId);
          throw error;
        }
        try { const result = await lookup(scope, operation, planId, pending, valid); if (result) return result; }
        catch { assertCurrent(valid); }
        throw pendingError();
      }
    },
  };
}
