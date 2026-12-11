import { DEMO_TAB_KEY, getAuthStorage, isDemoTab } from './authStorage.js';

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
  if (isDemoTab()) return;
  window.ReactNativeWebView?.postMessage(JSON.stringify(message));
}

export function getSessionVersion() {
  const revision = getAuthStorage().getItem(STORE_CHANGE_KEY);
  if (observedStoreRevision !== undefined && observedStoreRevision !== revision) {
    sessionVersion += 1;
  }
  observedStoreRevision = revision;
  return sessionVersion;
}

export function invalidateStoreSession() {
  observedStoreRevision = Array.from(crypto.getRandomValues(new Uint32Array(2))).join("-");
  getAuthStorage().setItem(STORE_CHANGE_KEY, observedStoreRevision);
  sessionVersion += 1;
  clearAccountCache(getAuthStorage());
  window.dispatchEvent(new Event(SESSION_EVENT));
}

export function clearSession() {
  const demoTab = isDemoTab();
  const storage = getAuthStorage();
  sessionVersion += 1;
  AUTH_KEYS.forEach((key) => storage.removeItem(key));
  clearAccountCache(storage);
  // Retain only session-mode markers, never old credentials or account drafts.
  // Native bootstrap prevents reinjection; the demo marker prevents owner fallback.
  const nativeBootstrap = sessionStorage.getItem("rssol.native.bootstrap");
  sessionStorage.clear();
  if (demoTab) sessionStorage.setItem(DEMO_TAB_KEY, 'true');
  if (nativeBootstrap) sessionStorage.setItem("rssol.native.bootstrap", nativeBootstrap);
  notifyNative({ type: "RSSOL_AUTH", action: "logout" });
  window.dispatchEvent(new Event(SESSION_EVENT));
}

export function saveSession(
  { accessToken, refreshToken, userId },
  replace = true,
) {
  const storage = getAuthStorage();
  if (typeof accessToken !== "string" || !accessToken)
    throw new Error("인증 응답을 확인할 수 없습니다.");
  if (replace) {
    sessionVersion += 1;
    AUTH_KEYS.forEach((key) => storage.removeItem(key));
    clearAccountCache(storage);
  }
  storage.setItem("accessToken", accessToken);
  if (refreshToken) storage.setItem("refreshToken", refreshToken);
  if (userId) storage.setItem("userId", String(userId));
  const savedVersion = sessionVersion;
  notifyNative({
    type: "RSSOL_AUTH",
    action: "session",
    accessToken,
    refreshToken: storage.getItem("refreshToken") || undefined,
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
