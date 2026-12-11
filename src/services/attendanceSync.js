const PREFIX = "rssol.attendance.pending.v1:";

export class AttendanceContextChanged extends Error {
  constructor() {
    super("매장 또는 로그인 상태가 변경되었습니다.");
    this.name = "AttendanceContextChanged";
  }
}

export function attendancePendingKey(scope) {
  if (!Number.isSafeInteger(Number(scope?.userId)) || Number(scope.userId) < 1 ||
      !Number.isSafeInteger(Number(scope?.storeId)) || Number(scope.storeId) < 1) {
    throw new Error("로그인과 매장 정보를 먼저 확인해주세요.");
  }
  return `${PREFIX}${scope.userId}:${scope.storeId}`;
}

function validateEnvelope(envelope, scope) {
  if (!envelope || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(envelope.requestId) ||
      Number(envelope.storeId) !== Number(scope.storeId) ||
      !["CHECK_IN", "CHECK_OUT"].includes(envelope.action) || envelope.source !== "WEB" ||
      typeof envelope.clientObservedAt !== "string" ||
      (envelope.locationCheckId != null && !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(envelope.locationCheckId)) ||
      !/(Z|[+-]\d{2}:\d{2})$/.test(envelope.clientObservedAt) || !Number.isFinite(Date.parse(envelope.clientObservedAt))) {
    throw new Error("저장된 전송 대기 기록을 확인할 수 없습니다. 새 요청을 보내지 않았습니다.");
  }
  return envelope;
}

function sameReceipt(receipt, envelope) {
  return receipt?.requestId === envelope.requestId && receipt.action === envelope.action &&
    receipt.source === envelope.source && Number(receipt.storeId) === Number(envelope.storeId) &&
    Date.parse(receipt.clientObservedAt) === Date.parse(envelope.clientObservedAt) &&
    ["APPLIED", "REJECTED"].includes(receipt.outcome);
}

function recentRange(workDate) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(workDate)) throw new Error("서버 근무 날짜를 확인할 수 없습니다.");
  const date = new Date(`${workDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() - 6);
  return { startDate: date.toISOString().slice(0, 10), endDate: workDate };
}

/** The outbox contains request metadata only; tokens and private profiles are never copied. */
export function createAttendanceSync({ api, storage, getVersion, isOnline, now, createId, prepareLocation }) {
  const running = new Map();
  const guardIds = new WeakMap();
  const defaultGuard = () => {};
  let nextGuardId = 0;
  const read = (scope) => {
    const raw = storage.getItem(attendancePendingKey(scope));
    if (!raw) return null;
    try {
      const saved = JSON.parse(raw);
      if (saved.version !== 1) throw new Error("Unknown version");
      return validateEnvelope(saved.envelope, scope);
    } catch {
      throw new Error("저장된 전송 대기 기록을 확인할 수 없습니다. 새 요청을 보내지 않았습니다.");
    }
  };
  const unconfirmedFor = (scope) => {
    const prefix = `${attendancePendingKey(scope)}:unconfirmed:`;
    const saved = [];
    for (let index = 0; index < storage.length; index += 1) {
      const key = storage.key(index);
      if (key?.startsWith(prefix)) {
        try {
          const item = JSON.parse(storage.getItem(key));
          if (item.version === 1) saved.push(validateEnvelope(item.envelope, scope));
        } catch { /* Preserve malformed history without using it as a command. */ }
      }
    }
    return saved;
  };
  const locked = (scope, callback, assertActive = defaultGuard) => {
    const version = getVersion();
    if (!guardIds.has(assertActive)) guardIds.set(assertActive, ++nextGuardId);
    const key = `${attendancePendingKey(scope)}:${version}:${guardIds.get(assertActive)}`;
    if (running.has(key)) return running.get(key);
    const check = () => {
      assertActive();
      if (getVersion() !== version) throw new AttendanceContextChanged();
    };
    check.requestConfig = () => { check(); return assertActive.requestConfig?.() || {}; };
    const pending = Promise.resolve().then(() => callback(check)).finally(() => running.delete(key));
    running.set(key, pending);
    return pending;
  };
  const acknowledge = (scope, envelope, receipt) => {
    storage.setItem(`${attendancePendingKey(scope)}:request:${envelope.requestId}`,
      JSON.stringify({ version: 1, envelope, state: receipt.outcome, serverReceivedAt: receipt.serverReceivedAt }));
    if (read(scope)?.requestId === envelope.requestId) storage.removeItem(attendancePendingKey(scope));
  };
  const receiptFor = async (scope, envelope, check) => {
    try {
      const { data } = await api.get(`attendance/requests/${envelope.requestId}`, { ...check.requestConfig(), params: { storeId: scope.storeId } });
      check();
      if (!sameReceipt(data, envelope)) throw new Error("서버의 요청 확인 정보가 일치하지 않습니다.");
      acknowledge(scope, envelope, data);
      return data;
    } catch (error) {
      check();
      if (error.response?.status === 404) return null;
      throw error;
    }
  };
  const snapshot = async (scope, check) => {
    const { data } = await api.get("attendance/today", { ...check.requestConfig(), params: { storeId: scope.storeId } });
    check();
    if (Number(data.storeId) !== Number(scope.storeId)) throw new Error("서버의 매장 정보를 확인할 수 없습니다.");
    // A receipt is historical. Always display the fresh ledger, including later changes.
    const { data: records } = await api.get("attendance/records", {
      ...check.requestConfig(),
      params: { storeId: scope.storeId, ...recentRange(data.workDate) },
    });
    check();
    if (!Array.isArray(records) || records.some((record) => Number(record.storeId) !== Number(scope.storeId)))
      throw new Error("서버의 근태 기록을 확인할 수 없습니다.");
    return { attendance: data, records };
  };
  const refreshInside = async (scope, check, previousReceipt = null) => {
    check();
    const pending = read(scope);
    let receipt = previousReceipt;
    let recoveryError = "";
    let canRequestNow = false;
    if (pending) {
      try {
        receipt = await receiptFor(scope, pending, check);
        canRequestNow = receipt === null;
      }
      catch (error) {
        check();
        recoveryError = error.message || "전송 결과를 확인하지 못했습니다.";
      }
    }
    const current = await snapshot(scope, check);
    check();
    return {
      ...current,
      pending: read(scope),
      receipt,
      canRequestNow,
      unconfirmed: unconfirmedFor(scope),
      message: recoveryError || (receipt?.outcome === "REJECTED" ? receipt.message : ""),
    };
  };
  const sendInside = async (scope, action, check, preparedLocation = null) => {
      check();
      // Reconnection and restart only look up receipts. They never replay a past observation.
      if (read(scope)) return refreshInside(scope, check);
      if (!["CHECK_IN", "CHECK_OUT"].includes(action)) throw new Error("요청 종류를 확인해주세요.");
      if (!isOnline()) throw new Error("연결을 확인한 뒤 다시 시도해주세요. 오프라인 근태를 확정하지 않았습니다.");
      if (!prepareLocation) throw new Error("위치 확인 연결을 확인해 주세요. 근태 요청을 보내지 않았습니다.");
      const locationCheckId = preparedLocation || await prepareLocation(scope, check);
      check();
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(locationCheckId || ""))
        throw new Error("서버 위치 확인 결과를 확인할 수 없습니다. 근태 요청을 보내지 않았습니다.");
      const envelope = validateEnvelope({
        requestId: createId(), storeId: Number(scope.storeId), action,
        source: "WEB", clientObservedAt: now().toISOString(),
        locationCheckId,
      }, scope);
      // Persist before dispatch; a lost response must not cause a new request ID.
      storage.setItem(`${attendancePendingKey(scope)}:request:${envelope.requestId}`,
        JSON.stringify({ version: 1, envelope, state: "REQUEST_OBSERVED" }));
      storage.setItem(attendancePendingKey(scope), JSON.stringify({ version: 1, envelope }));
      check();
      let receipt = null;
      let sendError = null;
      try {
        const { data } = await api.post("attendance/commands", envelope, check.requestConfig());
        check();
        if (!sameReceipt(data, envelope)) throw new Error("서버의 요청 확인 정보가 일치하지 않습니다.");
        acknowledge(scope, envelope, data);
        receipt = data;
      } catch (error) {
        check();
        sendError = error;
      }
      const result = await refreshInside(scope, check, receipt);
      if (result.pending && !result.message) result.message = sendError?.message || "서버 처리 결과 확인을 기다리고 있습니다.";
      return result;
  };
  return {
    getPending: read,
    refresh: (scope, assertActive) => locked(scope, (check) => refreshInside(scope, check), assertActive),
    submit: (scope, action, assertActive) => locked(scope, (check) => sendInside(scope, action, check), assertActive),
    requestNow: (scope, assertActive) => locked(scope, async (check) => {
      check();
      const previous = read(scope);
      if (!previous) return refreshInside(scope, check);
      if (!isOnline()) throw new Error("연결을 확인한 뒤 다시 눌러주세요.");
      const receipt = await receiptFor(scope, previous, check);
      if (receipt) return refreshInside(scope, check, receipt);
      if (!prepareLocation) throw new Error("위치 확인 연결을 확인해 주세요. 근태 요청을 보내지 않았습니다.");
      const locationCheckId = await prepareLocation(scope, check);
      check();
      if (read(scope)?.requestId !== previous.requestId) return refreshInside(scope, check);
      // D10: the user presses again online. Preserve the unconfirmed original,
      // create a new observation/ID, and let server state reject any late duplicate.
      storage.setItem(`${attendancePendingKey(scope)}:unconfirmed:${previous.requestId}`,
        JSON.stringify({ version: 1, envelope: previous, state: "UNCONFIRMED_PREVIOUS_REQUEST" }));
      storage.removeItem(attendancePendingKey(scope));
      return sendInside(scope, previous.action, check, locationCheckId);
    }, assertActive),
  };
}
