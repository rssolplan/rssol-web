import { useCallback, useEffect, useRef, useState } from "react";
import { attendanceSync, getAttendanceScope } from "../services/AttendanceService.js";
import { getSessionVersion, SESSION_EVENT } from "../services/session.js";
import { AttendanceContextChanged } from "../services/attendanceSync.js";

const initial = { attendance: null, records: [], pending: null, unconfirmed: [], message: "", canRequestNow: false };
const ACTION_TIMEOUT_MS = 30000;

export default function useAttendance(storeId) {
  const [data, setData] = useState(initial);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const scope = useRef(null);
  const expectedStore = useRef(null);
  const generation = useRef(0);
  const running = useRef(false);
  const cancelAction = useRef(null);

  const run = useCallback(async (operation, mutation = false) => {
    if (!expectedStore.current || running.current) return;
    const current = generation.current;
    const version = getSessionVersion();
    const valid = () => current === generation.current && version === getSessionVersion();
    const controller = mutation ? new AbortController() : null;
    const deadline = mutation ? Date.now() + ACTION_TIMEOUT_MS : null;
    let interrupted = null, rejectCancellation, timer;
    const cancelled = mutation ? new Promise((_, reject) => { rejectCancellation = reject; }) : null;
    const cancel = () => {
      if (interrupted) return;
      interrupted = new Error("요청 대기가 취소됐습니다. 연결과 화면을 확인한 뒤 직접 다시 눌러 주세요. 이미 전송한 요청은 서버 기록으로 확인해 주세요.");
      controller.abort();
      rejectCancellation(interrupted);
    };
    const assertActive = () => {
      if (!valid()) throw new AttendanceContextChanged();
      if (mutation && (interrupted || navigator.onLine === false || document.visibilityState === "hidden" || Date.now() >= deadline)) {
        cancel(); throw interrupted;
      }
    };
    assertActive.requestConfig = () => {
      assertActive();
      return mutation ? { signal: controller.signal, timeout: Math.max(1, deadline - Date.now()) } : {};
    };
    const onHidden = () => { if (document.visibilityState === "hidden") cancel(); };
    if (mutation) {
      cancelAction.current = cancel;
      timer = setTimeout(cancel, ACTION_TIMEOUT_MS);
      window.addEventListener("offline", cancel);
      window.addEventListener("pagehide", cancel);
      window.addEventListener(SESSION_EVENT, cancel);
      document.addEventListener("visibilitychange", onHidden);
    }
    running.current = true;
    setBusy(true);
    setError("");
    try {
      const work = (async () => {
        assertActive();
        if (!scope.current) {
          const verified = await getAttendanceScope();
          assertActive();
          if (Number(verified.storeId) !== Number(expectedStore.current)) throw new Error("현재 매장 정보를 다시 확인해주세요.");
          scope.current = verified;
        }
        return operation(scope.current, assertActive);
      })();
      const result = await (mutation ? Promise.race([work, cancelled]) : work);
      if (valid()) setData(result);
    } catch (cause) {
      if (valid()) setError(cause.message || "서버 근태를 확인하지 못했습니다.");
    } finally {
      if (mutation) {
        clearTimeout(timer);
        window.removeEventListener("offline", cancel);
        window.removeEventListener("pagehide", cancel);
        window.removeEventListener(SESSION_EVENT, cancel);
        document.removeEventListener("visibilitychange", onHidden);
        if (cancelAction.current === cancel) cancelAction.current = null;
      }
      if (current === generation.current) running.current = false;
      if (valid()) setBusy(false);
    }
  }, []);

  const refresh = useCallback(() => run((current, assertActive) => attendanceSync.refresh(current, assertActive)), [run]);

  useEffect(() => {
    generation.current += 1;
    scope.current = null;
    expectedStore.current = storeId;
    running.current = false;
    setData(initial);
    setBusy(true);
    setError("");
    if (storeId) {
      void refresh();
    }
    // These events only GET receipts and the ledger; reconnecting never POSTs.
    const onFocus = () => { void refresh(); };
    const onVisible = () => { if (document.visibilityState === "visible") void refresh(); };
    window.addEventListener("focus", onFocus);
    window.addEventListener("online", onFocus);
    window.addEventListener("rssol-native-attendance-return", onFocus);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      generation.current += 1;
      cancelAction.current?.();
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("online", onFocus);
      window.removeEventListener("rssol-native-attendance-return", onFocus);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [storeId, refresh]);

  function startAttendance(action) {
    const bridge = window.ReactNativeWebView;
    if (typeof bridge?.postMessage === "function") {
      if (expectedStore.current && !running.current) {
        bridge.postMessage(JSON.stringify({ type: "RSSOL_NAVIGATE", action: "goToGPS" }));
      }
      return;
    }
    return run((current, assertActive) => attendanceSync.submit(current, action, assertActive), true);
  }

  return {
    ...data,
    busy,
    error,
    refresh,
    checkIn: () => startAttendance("CHECK_IN"),
    checkOut: () => startAttendance("CHECK_OUT"),
    requestNow: () => run((current, assertActive) => attendanceSync.requestNow(current, assertActive), true),
  };
}
