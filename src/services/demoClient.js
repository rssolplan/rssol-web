export const DEMO_CONFIRMATIONS = {
  bootstrap: '알솔 데모 생성',
  reset: '알솔 데모 초기화',
};

export const isDemoResetPin = value => typeof value === 'string' && /^[0-9]{4,12}$/.test(value);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const positive = value => Number.isSafeInteger(value) && value > 0;
const pendingError = () => Object.assign(new Error(
  '시연 데이터 처리 결과를 아직 확인하지 못했어요. 결과를 다시 확인해 주세요.',
), { code: 'DEMO_RESULT_PENDING' });
const assertCurrent = valid => {
  if (!valid()) throw new Error('로그인 또는 매장이 변경됐어요. 화면을 다시 열어 주세요.');
};
const unwrap = response => response.data?.data ?? response.data;
const assertConsent = (operation, consent) => {
  if (operation === 'reset') {
    if (!isDemoResetPin(consent?.pin)) throw new Error('초기화 비밀번호를 숫자 4~12자리로 입력해 주세요.');
  } else if (operation !== 'bootstrap' || consent?.confirmation !== DEMO_CONFIRMATIONS.bootstrap) {
    throw new Error('확인 문구를 정확하게 입력해 주세요.');
  }
};
const pinFailure = failure => {
  const code = failure.response?.data?.code;
  if (code === 'DEMO_RESET_PIN_INVALID') failure.message = '초기화 비밀번호가 맞지 않아요. 다시 입력해 주세요.';
  if (code === 'DEMO_RESET_PIN_RATE_LIMITED') {
    const seconds = failure.response.retryAfterSeconds;
    failure.message = `비밀번호 입력 횟수를 초과했어요. ${seconds ? `${Math.ceil(seconds / 60)}분 후` : '잠시 후'} 다시 시도해 주세요.`;
  }
  if (code === 'DEMO_RESET_PIN_UNAVAILABLE') failure.message = '비밀번호 확인 서비스를 사용할 수 없어요. 잠시 후 다시 시도해 주세요.';
  return failure;
};

export function createDemoClient({ api, storage, createId }) {
  const key = userId => {
    if (!positive(userId)) throw new Error('로그인한 사장님 정보를 먼저 확인해 주세요.');
    return `rssol.demo.pending.v1:${userId}`;
  };
  function pending(userId) {
    const raw = storage.getItem(key(userId));
    if (!raw) return null;
    let record;
    try { record = JSON.parse(raw); } catch { throw pendingError(); }
    if (record.version !== 1 || !UUID.test(record.operationId || '') ||
        !Object.hasOwn(DEMO_CONFIRMATIONS, record.operation) ||
        record.operation === 'reset' && (!positive(record.storeId) ||
          !Number.isSafeInteger(record.expectedRevision) || record.expectedRevision < 0))
      throw pendingError();
    return record;
  }
  function complete(userId, operationId) {
    if (pending(userId)?.operationId === operationId) storage.removeItem(key(userId));
  }
  async function load(storeId, valid = () => true) {
    assertCurrent(valid);
    const response = await api.get('demo/status', {
      params: positive(storeId) ? { storeId } : {},
    });
    assertCurrent(valid);
    const result = unwrap(response);
    if (typeof result?.enabled !== 'boolean' || typeof result?.eligible !== 'boolean')
      throw new Error('시연 매장 상태를 확인하지 못했어요.');
    if (result.enabled && result.eligible &&
        (typeof result.canCreate !== 'boolean' || typeof result.canReset !== 'boolean' ||
          result.storeId != null && !positive(result.storeId)))
      throw new Error('시연 매장 권한을 확인하지 못했어요.');
    return result;
  }
  const accepted = (result, record) => result?.lastOperationId === record.operationId &&
    positive(result.storeId) && (record.operation === 'bootstrap' || result.storeId === record.storeId);
  async function recover(userId, storeId, valid = () => true) {
    const record = pending(userId);
    if (!record) return null;
    const result = await load(storeId, valid);
    if (!accepted(result, record)) return null;
    complete(userId, record.operationId);
    return { status: result, operation: record.operation };
  }
  async function send(userId, record, consent, valid) {
    assertCurrent(valid);
    const body = {
      operationId: record.operationId,
      confirmation: DEMO_CONFIRMATIONS[record.operation],
      ...(record.operation === 'reset' ? {
        expectedStoreId: record.storeId,
        expectedRevision: record.expectedRevision,
        pin: consent.pin,
      } : {}),
    };
    try {
      const result = unwrap(await api.post(`demo/${record.operation}`, body));
      assertCurrent(valid);
      if (!accepted(result, record)) throw pendingError();
      complete(userId, record.operationId);
      return { status: result, operation: record.operation };
    } catch (failure) {
      assertCurrent(valid);
      if ([400, 403, 404, 409, 422, 429].includes(failure.response?.status) ||
          failure.response?.data?.code === 'DEMO_RESET_PIN_UNAVAILABLE') {
        complete(userId, record.operationId);
        throw pinFailure(failure);
      }
      // A response can be lost after commit. Read the receipt; never replay POST here.
      try {
        const found = await recover(userId, record.storeId, valid);
        if (found) return found;
      } catch { assertCurrent(valid); }
      throw pendingError();
    }
  }
  return {
    load, pending, recover,
    async submit(userId, storeId, status, operation, consent, valid = () => true) {
      assertCurrent(valid);
      assertConsent(operation, consent);
      if (status?.enabled !== true || status.eligible !== true ||
          operation === 'bootstrap' && status.canCreate !== true ||
          operation === 'reset' && (status.canReset !== true || status.resetPinConfigured !== true || status.storeId !== storeId ||
            !Number.isSafeInteger(status.revision) || status.revision < 0))
        throw new Error('현재 매장에서 이 시연 작업을 실행할 수 없어요.');
      if (pending(userId)) throw pendingError();
      const record = { version: 1, operationId: createId(), operation,
        ...(operation === 'reset' ? { storeId, expectedRevision: status.revision } : {}) };
      if (!UUID.test(record.operationId || '')) throw new Error('시연 요청을 준비하지 못했어요.');
      storage.setItem(key(userId), JSON.stringify(record));
      return send(userId, record, consent, valid);
    },
    async retry(userId, storeId, consent, valid = () => true) {
      assertCurrent(valid);
      const record = pending(userId);
      if (!record) throw new Error('확인할 시연 요청이 없어요.');
      assertConsent(record.operation, consent);
      if (record.operation === 'reset' && record.storeId !== storeId)
        throw new Error('이전 요청의 시연 매장으로 이동한 뒤 다시 확인해 주세요.');
      const found = await recover(userId, storeId, valid);
      return found || send(userId, record, consent, valid);
    },
  };
}
