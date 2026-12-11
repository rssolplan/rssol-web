import axios from "axios";
import { authConfig } from "./authConfig.js";
import { clearSession, getSessionVersion, saveSession } from "./session.js";
import { getAuthStorage } from './authStorage.js';

const authApi = axios.create({ baseURL: authConfig.apiBaseUrl });
let pendingRefresh = null;
let pendingToken = null;
let pendingVersion;

export const refreshToken = () => {
  const token = getAuthStorage().getItem("refreshToken");
  const version = getSessionVersion();
  if (pendingRefresh && pendingToken === token && pendingVersion === version) return pendingRefresh;
  if (!token) {
    const error = new Error("다시 로그인해주세요.");
    error.response = { status: 401 };
    return Promise.reject(error);
  }
  pendingVersion = version;
  pendingToken = token;
  const task = authApi
    .post(
      "auth/refresh-token",
      {},
      {
        headers: { Authorization: `Bearer ${token}` },
      },
    )
    .then(({ data }) => {
      if (
        version !== getSessionVersion() ||
        token !== getAuthStorage().getItem("refreshToken")
      ) {
        throw new Error("로그인 계정이 변경되었습니다.");
      }
      if (!data?.accessToken)
        throw new Error("인증 응답을 확인할 수 없습니다.");
      saveSession({ accessToken: data.accessToken }, false);
      return data.accessToken;
    })
    .catch((cause) => {
      const status = cause.response?.status;
      const expired = status === 401 || status === 403;
      const error = new Error(expired
        ? "로그인이 만료되었습니다. 다시 로그인해주세요."
        : "로그인을 갱신하지 못했습니다. 연결 상태를 확인하고 다시 시도해주세요.");
      if (status) error.response = { status };
      throw error;
    })
    .finally(() => {
      if (pendingRefresh === task) {
        pendingRefresh = null;
        pendingToken = null;
      }
    });
  pendingRefresh = task;
  return task;
};

export const logout = async () => {
  const accessToken = getAuthStorage().getItem("accessToken");
  clearSession();
  if (accessToken) {
    try {
      await authApi.post(
        "auth/logout",
        {},
        {
          headers: { Authorization: `Bearer ${accessToken}` },
        },
      );
    } catch {
      return { serverRevoked: false };
    }
  }
  return { serverRevoked: true };
};
