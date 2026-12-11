import { useState, useEffect } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import { goToKakaoLogin } from "../../services/kakaoLogin.js";
import { getDevToken } from "../../services/DevTokenService.js";
import { authConfig } from "../../services/authConfig.js";
import {
  clearSession,
  getSessionVersion,
  getHomePath,
  saveSession,
} from "../../services/session.js";
import api from "../../services/Api.js";
import Splash from "../common/Splash.jsx";
import KakaoIcon from "../../assets/icons/KakaoIcon.jsx";
import NaverIcon from "../../assets/icons/NaverIcon.jsx";
import GoogleIcon from "../../assets/icons/GoogleIcon.jsx";
import LoginButton from "../../components/login/LoginButton.jsx";
import logoWhite from "../../assets/images/logo-white.svg";

export default function Login() {
  const navigate = useNavigate();
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [email, setEmail] = useState("");

  useEffect(() => {
    if (
      !localStorage.getItem("accessToken") &&
      !localStorage.getItem("refreshToken")
    )
      return;
    let active = true;
    (async () => {
      try {
        const { data } = await api.get("auth/me");
        if (active)
          navigate(getHomePath({ ...data, storeId: data.activeStoreId }), {
            replace: true,
          });
      } catch {
        if (active)
          setError("로그인 상태를 확인하지 못했습니다. 다시 로그인해주세요.");
      }
    })();
    return () => {
      active = false;
    };
  }, [navigate]);

  const devLogin = async (event) => {
    event.preventDefault();
    if (isLoading || !email.trim()) return;
    setIsLoading(true);
    setError("");
    clearSession();
    let version = getSessionVersion();
    try {
      const accessToken = await getDevToken(email.trim());
      if (version !== getSessionVersion()) return;
      version = saveSession({ accessToken });
      const { data } = await api.get("auth/me");
      localStorage.setItem("userId", String(data.userId));
      navigate(getHomePath({ ...data, storeId: data.activeStoreId }), {
        replace: true,
      });
    } catch (cause) {
      if (axios.isCancel(cause) || version !== getSessionVersion()) return;
      clearSession();
      setError(
        "개발 로그인에 실패했습니다. 시험 계정과 서버 설정을 확인해주세요.",
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-gradient-to-b from-[#004DFF] to-[#001E66] flex flex-col items-center z-40">
      {isLoading && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <Splash />
        </div>
      )}
      <div className="flex-1 flex items-center justify-center">
        <img src={logoWhite} alt="알솔 로고" className="w-[200px] h-[200px]" />
      </div>
      {error && (
        <p
          role="alert"
          className="w-[80%] max-w-[360px] mb-4 p-3 bg-red-50 text-red-600 rounded-lg"
        >
          {error}
        </p>
      )}
      <div className="flex flex-col gap-[10px] w-full px-[40px] pb-[30px]">
        <LoginButton
          className="!bg-[#fee500]"
          onClick={goToKakaoLogin}
          icon={<KakaoIcon />}
        >
          카카오 로그인
        </LoginButton>
        <LoginButton
          className="!bg-[#03C75A]"
          icon={<NaverIcon />}
          color="text-white"
        >
          네이버 로그인
        </LoginButton>
        <LoginButton className="!bg-white" icon={<GoogleIcon />}>
          구글 로그인
        </LoginButton>
      </div>
      {authConfig.devLoginEnabled && (
        <form
          onSubmit={devLogin}
          className="flex flex-col gap-2 px-10 pb-6 w-full"
        >
          <label htmlFor="dev-email" className="text-white text-sm">
            개발 시험 계정 이메일
          </label>
          <input
            id="dev-email"
            type="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            autoComplete="off"
            className="bg-white rounded p-2"
          />
          <button
            type="submit"
            disabled={isLoading}
            className="bg-white rounded p-2"
          >
            개발 로그인
          </button>
        </form>
      )}
    </div>
  );
}
