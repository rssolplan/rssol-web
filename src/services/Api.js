import axios from "axios";
import { refreshToken } from "./AuthService.js";
import { authConfig } from "./authConfig.js";
import { clearSession, getSessionVersion } from "./session.js";
import { getAuthStorage } from './authStorage.js';

const api = axios.create({
  baseURL: authConfig.apiBaseUrl,
  headers: { "Content-Type": "application/json" },
});

api.interceptors.request.use((config) => {
  const token = getAuthStorage().getItem("accessToken");
  config._sessionToken = token;
  config._sessionVersion = getSessionVersion();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (response) => {
    if (
      response.config._sessionToken !== getAuthStorage().getItem("accessToken") ||
      response.config._sessionVersion !== getSessionVersion()
    ) {
      return Promise.reject(
        new axios.CanceledError("로그인 상태가 변경되었습니다."),
      );
    }
    return response;
  },
  async (error) => {
    const request = error.config;
    if (
      !request ||
      request._sessionToken !== getAuthStorage().getItem("accessToken") ||
      request._sessionVersion !== getSessionVersion()
    ) {
      return Promise.reject(
        new axios.CanceledError("로그인 상태가 변경되었습니다."),
      );
    }
    const isDemoWrite = request.method?.toLowerCase() === 'post' && ['demo/bootstrap', 'demo/reset'].includes(request.url);
    // Receipt recovery may refresh a GET, but demo writes require another user action.
    if (error.response?.status === 401 && !request._retry && !isDemoWrite) {
      request._retry = true;
      try {
        const token = await refreshToken();
        if (request._sessionVersion !== getSessionVersion()) {
          return Promise.reject(new axios.CanceledError("매장 또는 로그인 상태가 변경되었습니다."));
        }
        request.headers.Authorization = `Bearer ${token}`;
        return api(request);
      } catch (error) {
        if ([401, 403].includes(error.response?.status) &&
            request._sessionVersion === getSessionVersion() &&
            request._sessionToken === getAuthStorage().getItem("accessToken"))
          clearSession();
        return Promise.reject(error);
      }
    }
    // Do not forward Axios config/headers to UI error logs.
    const safeError = new Error(
      error.response?.data?.message || "요청을 완료하지 못했습니다.",
    );
    safeError.response = error.response
      ? {
          status: error.response.status,
          data: { message: safeError.message, code: error.response.data?.code || error.response.data?.error },
        }
      : undefined;
    if (safeError.response?.status === 429 && request.url === 'demo/reset') {
      const seconds = Number(error.response.headers?.['retry-after']);
      if (Number.isSafeInteger(seconds) && seconds > 0 && seconds <= 900)
        safeError.response.retryAfterSeconds = seconds;
    }
    if (safeError.response && /^(schedule-plans|shift-changes)(\/|$)/.test(request.url || '') && Array.isArray(error.response?.data?.data?.issues)) {
      safeError.response.data.issues = error.response.data.data.issues.slice(0, 200).map(issue => ({
        code: typeof issue.code === 'string' ? issue.code.slice(0, 100) : '',
        message: typeof issue.message === 'string' ? issue.message.slice(0, 1000) : '',
        seatId: typeof issue.seatId === 'string' ? issue.seatId.slice(0, 100) : null,
        memberId: Number.isSafeInteger(issue.memberId) ? issue.memberId : null,
        severity: ['ERROR', 'WARNING'].includes(issue.severity) ? issue.severity : 'ERROR',
      }));
    }
    return Promise.reject(safeError);
  },
);

export default api;
