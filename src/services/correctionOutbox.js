const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const localTime = value => typeof value === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,9})?)?$/.test(value);

export function correctionPendingKey(scope) {
  if (!Number.isSafeInteger(Number(scope?.userId)) || Number(scope.userId) < 1 || !Number.isSafeInteger(Number(scope?.storeId)) || Number(scope.storeId) < 1)
    throw new Error("정정 요청의 계정·매장 정보를 확인해 주세요.");
  return `rssol.correction.pending.v1:${scope.userId}:${scope.storeId}`;
}

function proposal(body) {
  if (!body || !UUID.test(body.requestId || "") || !/^\d{4}-\d{2}-\d{2}$/.test(body.workDate || "") ||
      typeof body.baseRevision !== "string" || !/^[0-9a-f]{64}$/i.test(body.baseRevision) || !localTime(body.proposedCheckInTime) ||
      (body.proposedCheckOutTime != null && !localTime(body.proposedCheckOutTime)) || typeof body.reason !== "string" || !body.reason.trim() || body.reason.length > 1000)
    throw new Error("저장된 정정 요청을 확인할 수 없습니다. 원본을 보존했으며 새 요청을 보내지 않았습니다.");
  return { requestId: body.requestId, workDate: body.workDate, baseRevision: body.baseRevision,
    proposedCheckInTime: body.proposedCheckInTime, proposedCheckOutTime: body.proposedCheckOutTime ?? null, reason: body.reason };
}

export function createCorrectionOutbox(storage) {
  return {
    read(scope) {
      const raw = storage.getItem(correctionPendingKey(scope));
      if (!raw) return null;
      let saved; try { saved = JSON.parse(raw); } catch { throw new Error("저장된 정정 요청을 읽지 못했습니다. 원본은 보존됩니다."); }
      if (saved.version !== 1 || Number(saved.userId) !== Number(scope.userId) || Number(saved.storeId) !== Number(scope.storeId))
        throw new Error("정정 대기 기록의 계정·매장이 일치하지 않습니다.");
      if (saved.acceptedId != null && (!Number.isSafeInteger(saved.acceptedId) || saved.acceptedId < 1))
        throw new Error("정정 대기 기록의 서버 요청 번호를 확인할 수 없습니다.");
      return { body: proposal(saved.body), ...(saved.acceptedId ? { acceptedId: saved.acceptedId } : {}) };
    },
    save(scope, pending) {
      const body = proposal(pending.body);
      const previous = this.read(scope);
      if (previous && previous.body.requestId !== body.requestId) throw new Error("기존 정정 요청의 처리 결과를 먼저 확인해 주세요.");
      if (previous && JSON.stringify(previous.body) !== JSON.stringify(body)) throw new Error("기존 정정 요청의 내용을 바꾸지 않고 처리 결과를 먼저 확인해 주세요.");
      if (pending.acceptedId != null && (!Number.isSafeInteger(pending.acceptedId) || pending.acceptedId < 1)) throw new Error("정정 서버 요청 번호를 확인할 수 없습니다.");
      storage.setItem(correctionPendingKey(scope), JSON.stringify({ version: 1, userId: Number(scope.userId), storeId: Number(scope.storeId), body,
        ...(pending.acceptedId ? { acceptedId: pending.acceptedId } : {}) }));
      return { body, ...(pending.acceptedId ? { acceptedId: pending.acceptedId } : {}) };
    },
    complete(scope, requestId) {
      const pending = this.read(scope);
      if (pending?.body.requestId === requestId) storage.removeItem(correctionPendingKey(scope));
    },
  };
}
