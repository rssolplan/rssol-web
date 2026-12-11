const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const pendingError = () => Object.assign(new Error('처리 결과를 아직 확인하지 못했습니다. 서버 결과를 다시 확인하거나 이전과 같은 입력으로 직접 다시 눌러 주세요. 자동 전송하지 않습니다.'), { code: 'SHIFT_CHANGE_PENDING' });

export function createShiftChangeOutbox(storage) {
  const key = (scope, slot) => {
    if (![scope.userId, scope.storeId].every(value => Number.isSafeInteger(value) && value > 0) ||
        !/^(create|change:[1-9]\d*)$/.test(slot)) throw new Error('로그인한 계정·매장·요청을 확인해 주세요.');
    return `rssol.shift-change.pending.v1:${scope.userId}:${scope.storeId}:${slot}`;
  };
  return {
    read(scope, slot) {
      const raw = storage.getItem(key(scope, slot));
      if (!raw) return null;
      let value; try { value = JSON.parse(raw); } catch { throw new Error('변경 요청 대기 기록을 읽을 수 없습니다. 기록을 보존했습니다.'); }
      if (value.version !== 1 || !UUID.test(value.operationId || '') || !/^[0-9a-f]{64}$/.test(value.hash || ''))
        throw new Error('변경 요청 대기 기록을 확인할 수 없습니다. 기록을 보존했습니다.');
      return { operationId: value.operationId, hash: value.hash };
    },
    save(scope, slot, value) {
      const prior = this.read(scope, slot);
      if (!UUID.test(value.operationId || '') || !/^[0-9a-f]{64}$/.test(value.hash || '') || prior && (prior.operationId !== value.operationId || prior.hash !== value.hash))
        throw new Error('이전 변경 요청의 처리 결과를 먼저 확인해 주세요.');
      storage.setItem(key(scope, slot), JSON.stringify({ version: 1, operationId: value.operationId, hash: value.hash }));
    },
    complete(scope, slot, operationId) { if (this.read(scope, slot)?.operationId === operationId) storage.removeItem(key(scope, slot)); },
  };
}

export function createShiftChangeClient({ api, outbox, hashBody, createId }) {
  const assertCurrent = valid => { if (!valid()) throw new Error('로그인 또는 매장이 변경됐습니다. 화면을 다시 열어 주세요.'); };
  const accepted = (scope, slot, operationId, value) => value?.operationId === operationId && value.storeId === scope.storeId &&
    Number.isSafeInteger(value.changeId) && value.changeId > 0 && (slot === 'create' || slot === `change:${value.changeId}`);
  async function lookup(scope, slot, pending, valid) {
    assertCurrent(valid);
    try {
      const { data } = await api.get(`shift-changes/operations/${pending.operationId}`);
      assertCurrent(valid);
      if (!accepted(scope, slot, pending.operationId, data)) throw pendingError();
      outbox.complete(scope, slot, pending.operationId); return data;
    } catch (error) { assertCurrent(valid); if (error.response?.status === 404) return null; throw error; }
  }
  return {
    pending: (scope, slot) => outbox.read(scope, slot),
    async recover(scope, slot, valid = () => true) { const pending = outbox.read(scope, slot); return pending ? lookup(scope, slot, pending, valid) : null; },
    async submit(scope, slot, path, body, valid = () => true) {
      assertCurrent(valid);
      if (!(slot === 'create' ? path === 'shift-changes' : new RegExp(`^shift-changes/${slot.slice(7)}/(respond|review|cancel)$`).test(path)))
        throw new Error('변경 요청의 처리 대상을 다시 확인해 주세요.');
      if (body.expectedStoreId !== scope.storeId) throw new Error('화면에서 확인한 매장이 다릅니다. 현재 매장을 다시 확인해 주세요.');
      let pending = outbox.read(scope, slot);
      if (pending) { const result = await lookup(scope, slot, pending, valid); if (result) return result; }
      const hash = await hashBody({ path, body }); assertCurrent(valid);
      if (pending && pending.hash !== hash) throw new Error('확인 중인 처리와 내용이 다릅니다. 이전과 같은 입력으로 결과를 먼저 확인해 주세요.');
      if (!pending) { pending = { operationId: createId(), hash }; outbox.save(scope, slot, pending); }
      try {
        const { data } = await api.post(path, { operationId: pending.operationId, ...body }); assertCurrent(valid);
        if (!accepted(scope, slot, pending.operationId, data)) throw pendingError();
        outbox.complete(scope, slot, pending.operationId); return data;
      } catch (error) {
        assertCurrent(valid); const status = error.response?.status, code = error.response?.data?.code || error.response?.data?.error || '';
        if ([400, 403, 422].includes(status) || status === 409 && code !== 'SHIFT_CHANGE_OPERATION_CONFLICT') { outbox.complete(scope, slot, pending.operationId); throw error; }
        try { const recovered = await lookup(scope, slot, pending, valid); if (recovered) return recovered; } catch { assertCurrent(valid); }
        throw pendingError();
      }
    },
  };
}
