import { useEffect, useRef, useState } from "react";
import { getOwnerRegistrationContext, ownerRegistrationClient } from "../services/StoreCandidateService.js";
import { getSessionVersion, invalidateStoreSession } from "../services/session.js";

export default function useOwnerRegistration(onSuccess) {
  const [ready, setReady] = useState(false), [busy, setBusy] = useState(false);
  const [pending, setPending] = useState(false), [message, setMessage] = useState("");
  const [initialization, setInitialization] = useState(0);
  const scope = useRef(null), mounted = useRef(false), locked = useRef(false), callback = useRef(onSuccess);
  callback.current = onSuccess;
  useEffect(() => {
    mounted.current = true;
    let cancelled = false;
    const version = getSessionVersion();
    const valid = () => !cancelled && mounted.current && version === getSessionVersion();
    void (async () => {
      try {
        const actor = await getOwnerRegistrationContext();
        if (!valid()) return;
        scope.current = { ...actor, version };
        const result = await ownerRegistrationClient.recover(actor.userId, valid);
        if (!valid()) return;
        setPending(Boolean(ownerRegistrationClient.pending(actor.userId)));
        setReady(true);
        if (result) { invalidateStoreSession(); callback.current(result); }
      } catch (error) {
        if (valid()) {
          setMessage(error.message || "매장 등록 결과를 확인하지 못했습니다.");
          try { setPending(Boolean(scope.current && ownerRegistrationClient.pending(scope.current.userId))); setReady(Boolean(scope.current)); }
          catch { setReady(false); }
        }
      }
    })();
    return () => { cancelled = true; mounted.current = false; };
  }, [initialization]);
  const run = async body => {
    if (locked.current || !scope.current) return;
    const { userId, version } = scope.current;
    const valid = () => mounted.current && getSessionVersion() === version;
    if (!valid()) { setMessage("로그인 또는 매장 상태가 변경됐습니다. 화면을 다시 열어 주세요."); return; }
    if (navigator.onLine === false) { setMessage("연결 후 다시 눌러 주세요. 등록을 자동 전송하지 않습니다."); return; }
    locked.current = true; setBusy(true); setMessage("");
    try {
      const result = body ? await ownerRegistrationClient.submit(userId, body, valid) : await ownerRegistrationClient.recover(userId, valid);
      if (!valid()) return;
      setPending(Boolean(ownerRegistrationClient.pending(userId)));
      if (result) { setBusy(false); invalidateStoreSession(); callback.current(result); }
      else setMessage("아직 완료된 등록을 찾지 못했습니다. 이전과 같은 정보를 입력하고 등록 버튼을 눌러 주세요. 같은 요청 번호로 다시 확인합니다.");
    } catch (error) {
      if (valid()) {
        setMessage(error.response?.data?.message || error.message || "매장 등록을 확인하지 못했습니다.");
        try { setPending(Boolean(ownerRegistrationClient.pending(userId))); } catch { setReady(false); }
      }
    } finally { locked.current = false; if (valid()) setBusy(false); }
  };
  return { ready, busy, pending, message, userId: ready ? scope.current?.userId : null,
    storeId: ready ? scope.current?.storeId ?? null : null, submit: run, check: () => run(null),
    initialize: () => { if (!locked.current) { setReady(false); setMessage(""); setInitialization(previous => previous + 1); } } };
}
