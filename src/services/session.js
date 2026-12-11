export const SESSION_EVENT = "rssol-session-changed";
const AUTH_KEYS = ["accessToken", "refreshToken", "userId"];
const CACHE_KEYS = [
  "scheduleConfig",
  "hasScheduleRequest",
  "scheduleGenerationCompleted",
];
export const STORE_CHANGE_KEY = 'rssol.store.revision';
let sessionVersion = 0;
let observedStoreRevision;

export function clearAccountCache(storage) {
  const keys = [];
  for (let index = 0; index < storage.length; index += 1)
    keys.push(storage.key(index));
  keys
    .filter(
      (key) =>
        CACHE_KEYS.includes(key) || key?.startsWith("employee_notifications_"),
    )
    .forEach((key) => storage.removeItem(key));
}

function notifyNative(message) {
  window.ReactNativeWebView?.postMessage(JSON.stringify(message));
}

export function getSessionVersion() {
  const revision = localStorage.getItem(STORE_CHANGE_KEY);
  if (observedStoreRevision !== undefined && observedStoreRevision !== revision) {
    sessionVersion += 1;
  }
  observedStoreRevision = revision;
  return sessionVersion;
}

export function invalidateStoreSession() {
  observedStoreRevision = Array.from(crypto.getRandomValues(new Uint32Array(2))).join("-");
  localStorage.setItem(STORE_CHANGE_KEY, observedStoreRevision);
  sessionVersion += 1;
  clearAccountCache(localStorage);
  window.dispatchEvent(new Event(SESSION_EVENT));
}

export function clearSession() {
  sessionVersion += 1;
  AUTH_KEYS.forEach((key) => localStorage.removeItem(key));
  clearAccountCache(localStorage);
  // Keep only the native WebView's non-credential bootstrap marker. Without it,
  // a later OAuth navigation could re-inject the original native account.
  const nativeBootstrap = sessionStorage.getItem("rssol.native.bootstrap");
  sessionStorage.clear();
  if (nativeBootstrap) sessionStorage.setItem("rssol.native.bootstrap", nativeBootstrap);
  notifyNative({ type: "RSSOL_AUTH", action: "logout" });
  window.dispatchEvent(new Event(SESSION_EVENT));
}

export function saveSession(
  { accessToken, refreshToken, userId },
  replace = true,
) {
  if (typeof accessToken !== "string" || !accessToken)
    throw new Error("인증 응답을 확인할 수 없습니다.");
  if (replace) {
    sessionVersion += 1;
    AUTH_KEYS.forEach((key) => localStorage.removeItem(key));
    clearAccountCache(localStorage);
  }
  localStorage.setItem("accessToken", accessToken);
  if (refreshToken) localStorage.setItem("refreshToken", refreshToken);
  if (userId) localStorage.setItem("userId", String(userId));
  const savedVersion = sessionVersion;
  notifyNative({
    type: "RSSOL_AUTH",
    action: "session",
    accessToken,
    refreshToken: localStorage.getItem("refreshToken") || undefined,
  });
  window.dispatchEvent(new Event(SESSION_EVENT));
  return savedVersion;
}

export function getHomePath(activeStore) {
  if (!activeStore?.storeId) return "/onboarding";
  if (
    activeStore.employmentStatus &&
    !["HIRED", "ON_LEAVE"].includes(activeStore.employmentStatus)
  )
    return "/onboarding";
  if (activeStore.position === "OWNER") return "/owner";
  if (activeStore.position === "STAFF") return "/employee";
  throw new Error("매장 접근 권한을 확인할 수 없습니다.");
}
