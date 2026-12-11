import axios from "axios";
import { authConfig } from "./authConfig.js";
import { clearSession, getSessionVersion, saveSession } from "./session.js";
import { refreshToken } from "./AuthService.js";

const OAUTH_KEY = "rssol.oauth";
const MAX_AGE = 10 * 60 * 1000;
const base64url = (bytes) =>
  btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");

export async function createOAuthRequest(location = window.location) {
  const verifier = base64url(crypto.getRandomValues(new Uint8Array(32)));
  const state = base64url(crypto.getRandomValues(new Uint8Array(32)));
  const challenge = base64url(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)),
    ),
  );
  const url = new URL("/api/auth/kakao/login", authConfig.authOrigin);
  url.searchParams.set(
    "redirect_uri",
    new URL("/auth/kakao/callback", location.origin).href,
  );
  url.searchParams.set("state", state);
  url.searchParams.set("code_challenge", challenge);
  sessionStorage.setItem(
    OAUTH_KEY,
    JSON.stringify({ verifier, state, createdAt: Date.now() }),
  );
  return url.href;
}

export const goToKakaoLogin = async (event) => {
  event?.preventDefault();
  clearSession();
  try {
    window.location.assign(await createOAuthRequest());
  } catch {
    window.alert("로그인을 시작하지 못했습니다. 잠시 후 다시 시도해주세요.");
  }
};

export function consumeOAuthCallback(
  hash,
  storage = sessionStorage,
  now = Date.now(),
) {
  const saved = storage.getItem(OAUTH_KEY);
  storage.removeItem(OAUTH_KEY);
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  let request;
  try {
    request = JSON.parse(saved);
  } catch {
    request = null;
  }
  if (
    !request ||
    !request.state ||
    !request.verifier ||
    !Number.isFinite(request.createdAt) ||
    now - request.createdAt > MAX_AGE ||
    now < request.createdAt ||
    params.get("state") !== request.state ||
    !params.get("ticket") ||
    params.has("error")
  ) {
    throw new Error(
      "로그인 요청이 만료되었거나 일치하지 않습니다. 다시 로그인해주세요.",
    );
  }
  return {
    ticket: params.get("ticket"),
    codeVerifier: request.verifier,
    state: request.state,
  };
}

export const exchangeOAuthTicket = async (payload) => {
  const version = getSessionVersion();
  try {
    const { data } = await axios.post(
      `${authConfig.authOrigin}/api/auth/exchange`,
      payload,
    );
    if (version !== getSessionVersion()) {
      throw new axios.CanceledError("로그인 상태가 변경되었습니다.");
    }
    const sessionVersion = saveSession(data);
    return { ...data, sessionVersion };
  } catch (error) {
    if (version !== getSessionVersion()) {
      throw new axios.CanceledError("로그인 상태가 변경되었습니다.");
    }
    if (axios.isCancel(error)) throw error;
    throw new Error("로그인을 완료하지 못했습니다. 다시 로그인해주세요.");
  }
};

export const handleKakaoSession = (session) => {
  saveSession(session);
  return session;
};
export const refreshAccessToken = refreshToken;
