import axios from "axios";
import { authConfig } from "./authConfig.js";
import { getSessionVersion } from "./session.js";

export const getDevToken = async (email) => {
  if (!authConfig.devLoginEnabled)
    throw new Error("개발 로그인이 비활성화되어 있습니다.");
  const version = getSessionVersion();
  try {
    const response = await axios.post(
      `${authConfig.apiBaseUrl}auth/dev-token`,
      { email },
    );
    if (version !== getSessionVersion()) {
      throw new axios.CanceledError("로그인 상태가 변경되었습니다.");
    }
    return response.data;
  } catch (error) {
    if (version !== getSessionVersion()) {
      throw new axios.CanceledError("로그인 상태가 변경되었습니다.");
    }
    if (axios.isCancel(error)) throw error;
    throw new Error(
      "개발 로그인에 실패했습니다. 시험 계정과 서버 설정을 확인해주세요.",
    );
  }
};
