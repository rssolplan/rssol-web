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
import { getAuthStorage } from '../../services/authStorage.js';
import Splash from "../common/Splash.jsx";
import KakaoIcon from "../../assets/icons/KakaoIcon.jsx";
import NaverIcon from "../../assets/icons/NaverIcon.jsx";
import GoogleIcon from "../../assets/icons/GoogleIcon.jsx";
import LoginButton from "../../components/login/LoginButton.jsx";
import RolePortrait from "../../components/common/RolePortrait.jsx";

export default function Login() {
  const navigate = useNavigate();
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [email, setEmail] = useState("");

  useEffect(() => {
    if (
      !getAuthStorage().getItem("accessToken") &&
      !getAuthStorage().getItem("refreshToken")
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
      getAuthStorage().setItem("userId", String(data.userId));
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
    <div className="login-page">
      <header className="auth-header">알솔</header>
      <main className="login-body">
        {isLoading && <Splash />}
        <div className="login-hero"><RolePortrait role="manager"/><h1>알솔</h1><p>매장과 근무를 한곳에서 관리해요.</p></div>
        {error && <p role="alert" className="ui-notice">{error}</p>}
        <div className="login-actions">
          <LoginButton className="oauth-kakao" onClick={goToKakaoLogin} icon={<KakaoIcon />}>카카오 로그인</LoginButton>
          <LoginButton className="oauth-naver" disabled icon={<NaverIcon />}>네이버 로그인</LoginButton>
          <LoginButton className="oauth-google" disabled icon={<GoogleIcon />}>구글 로그인</LoginButton>
          <p className="ui-hint">네이버·구글 로그인은 준비 중이에요.</p>
        </div>
      {authConfig.devLoginEnabled && (
        <form
          onSubmit={devLogin}
          className="flex flex-col gap-2 px-10 pb-6 w-full"
        >
          <label htmlFor="dev-email" className="text-sm">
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
      </main>
    </div>
  );
}
