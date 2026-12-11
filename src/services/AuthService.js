import axios from "axios";
import { authConfig } from "./authConfig.js";
import { clearSession, getSessionVersion, saveSession } from "./session.js";

const authApi = axios.create({ baseURL: authConfig.apiBaseUrl });
let pendingRefresh = null;
let pendingToken = null;

export const refreshToken = () => {
  const token = localStorage.getItem("refreshToken");
  if (pendingRefresh && pendingToken === token) return pendingRefresh;
  const version = getSessionVersion();
  if (!token) return Promise.reject(new Error("다시 로그인해주세요."));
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
        token !== localStorage.getItem("refreshToken")
      ) {
        throw new Error("로그인 계정이 변경되었습니다.");
      }
      if (!data?.accessToken)
        throw new Error("인증 응답을 확인할 수 없습니다.");
      saveSession({ accessToken: data.accessToken }, false);
      return data.accessToken;
    })
    .catch(() => {
      throw new Error("로그인을 갱신하지 못했습니다. 다시 로그인해주세요.");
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
  const accessToken = localStorage.getItem("accessToken");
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
