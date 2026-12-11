const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const pendingError = () => Object.assign(new Error("등록 결과를 아직 확인하지 못했습니다. 아래에서 처리 결과를 다시 확인하거나 같은 입력으로 다시 눌러 주세요. 다른 내용으로 새 등록을 보내지 않습니다."), { code: "OWNER_REGISTRATION_PENDING" });

export function createOwnerRegistrationOutbox(storage) {
  const key = userId => {
    if (!Number.isSafeInteger(userId) || userId < 1) throw new Error("로그인 계정을 확인해 주세요.");
    return `rssol.owner-registration.pending.v1:${userId}`;
  };
  return {
    read(userId) {
      const raw = storage.getItem(key(userId));
      if (!raw) return null;
      let saved; try { saved = JSON.parse(raw); } catch { throw new Error("등록 대기 기록을 읽지 못했습니다. 기록은 보존됩니다."); }
      if (saved.version !== 1 || !UUID.test(saved.requestId || "") || !/^[0-9a-f]{64}$/.test(saved.hash || ""))
        throw new Error("등록 대기 기록을 확인할 수 없습니다. 기록은 보존됩니다.");
      return { requestId: saved.requestId, hash: saved.hash };
    },
    save(userId, pending) {
      const previous = this.read(userId);
      if (!UUID.test(pending.requestId || "") || !/^[0-9a-f]{64}$/.test(pending.hash || "") ||
          (previous && (previous.requestId !== pending.requestId || previous.hash !== pending.hash)))
        throw new Error("기존 매장 등록 결과를 먼저 확인해 주세요.");
      storage.setItem(key(userId), JSON.stringify({ version: 1, requestId: pending.requestId, hash: pending.hash }));
    },
    complete(userId, requestId) {
      if (this.read(userId)?.requestId === requestId) storage.removeItem(key(userId));
    },
  };
}

export function createOwnerRegistrationClient({ api, outbox, hashBody, createId }) {
  const assertValid = valid => { if (!valid()) throw new Error("로그인 또는 매장 상태가 변경됐습니다. 화면을 다시 열어 주세요."); };
  const accepted = (data, requestId) => data?.requestId === requestId && Number.isSafeInteger(data.storeId) && data.storeId > 0;
  async function lookup(userId, pending, valid) {
    assertValid(valid);
    try {
      const { data } = await api.get(`owner-registrations/${pending.requestId}`);
      assertValid(valid);
      if (!accepted(data, pending.requestId)) throw pendingError();
      outbox.complete(userId, pending.requestId);
      return data;
    } catch (error) {
      assertValid(valid);
      if (error.response?.status === 404) return null;
      throw error;
    }
  }
  return {
    pending: userId => outbox.read(userId),
    async recover(userId, valid = () => true) {
      const pending = outbox.read(userId);
      return pending ? lookup(userId, pending, valid) : null;
    },
    async submit(userId, body, valid = () => true) {
      assertValid(valid);
      let pending = outbox.read(userId);
      if (pending) {
        const result = await lookup(userId, pending, valid);
        if (result) return result;
      }
      const hash = await hashBody(body);
      assertValid(valid);
      if (pending && pending.hash !== hash) throw new Error("확인 중인 매장 등록과 입력이 다릅니다. 이전 등록과 동일한 정보를 다시 입력한 뒤 눌러 주세요. 저장한 요청 번호로 결과를 먼저 확인합니다.");
      if (!pending) { pending = { requestId: createId(), hash }; outbox.save(userId, pending); }
      try {
        assertValid(valid);
        const { data } = await api.post("owner-registrations", { ...body, requestId: pending.requestId });
        assertValid(valid);
        if (!accepted(data, pending.requestId)) throw pendingError();
        outbox.complete(userId, pending.requestId);
        return data;
      } catch (error) {
        assertValid(valid);
        // Definite input rejection is safe to edit. A conflict or uncertain response keeps its UUID.
        if ([400, 422].includes(error.response?.status)) {
          outbox.complete(userId, pending.requestId); throw error;
        }
        try { const recovered = await lookup(userId, pending, valid); if (recovered) return recovered; }
        catch { assertValid(valid); }
        throw pendingError();
      }
    },
  };
}
