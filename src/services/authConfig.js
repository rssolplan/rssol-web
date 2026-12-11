export function createAuthConfig(env = {}, location = {}) {
  const origin = (value, fallback) => {
    const url = new URL(value?.trim() || fallback);
    if (
      !["http:", "https:"].includes(url.protocol) ||
      url.username ||
      url.password ||
      url.pathname !== "/" ||
      url.search ||
      url.hash
    ) {
      throw new Error("API 주소에는 origin만 입력해주세요.");
    }
    if (
      !env.DEV &&
      url.protocol !== "https:" &&
      !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)
    ) {
      throw new Error("배포 API에는 HTTPS 주소가 필요합니다.");
    }
    return url.origin;
  };
  const apiOrigin = origin(
    env.VITE_API_URL,
    env.DEV
      ? "http://localhost:8080"
      : location.origin || "http://localhost:8080",
  );
  return {
    apiOrigin,
    apiBaseUrl: `${apiOrigin}/api/`,
    authOrigin: origin(env.VITE_API_BASE_URL, apiOrigin),
    devLoginEnabled: Boolean(env.DEV) && env.VITE_ENABLE_DEV_LOGIN === "true",
  };
}

export const authConfig = createAuthConfig(
  import.meta.env || {},
  typeof window === "undefined" ? {} : window.location,
);
