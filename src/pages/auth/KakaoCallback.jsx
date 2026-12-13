import { useEffect, useRef, useState } from "react";
import { nativeAuthReturn } from "../../services/nativeAuthReturn.js";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import {
  consumeOAuthCallback,
  exchangeOAuthTicket,
} from "../../services/kakaoLogin.js";
import { clearSession, getHomePath, getSessionVersion } from "../../services/session.js";
import api from "../../services/Api.js";

export default function KakaoCallback() {
  const navigate = useNavigate();
  const started = useRef(false);
  const [appLink, setAppLink] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const hash = window.location.hash;
    // Remove callback material before asynchronous work or other requests.
    window.history.replaceState(null, "", window.location.pathname);
    const link = nativeAuthReturn(hash);
    if (link) {
      setAppLink(link);
      // Some browsers require a second, user-initiated tap to open the app.
      try { window.location.replace(link); } catch { /* Keep the explicit link. */ }
      return;
    }
    let ownedVersion = null;
    (async () => {
      try {
        const payload = consumeOAuthCallback(hash);
        const exchanged = await exchangeOAuthTicket(payload);
        ownedVersion = exchanged.sessionVersion;
        if (ownedVersion !== getSessionVersion()) return;
        const { data } = await api.get("auth/me");
        navigate(getHomePath({ ...data, storeId: data.activeStoreId }), {
          replace: true,
        });
      } catch (cause) {
        if (axios.isCancel(cause)) return;
        if (ownedVersion !== null && ownedVersion !== getSessionVersion()) return;
        if (ownedVersion !== null) clearSession();
        setError(cause.message || "로그인에 실패했습니다.");
      }
    })();
  }, [navigate]);

  if (appLink) return (
    <main className="login-page">
      <div className="login-hero"><h1>알솔</h1><p>앱으로 돌아가 로그인을 마쳐 주세요.</p></div>
      <a className="primary-action" href={appLink} rel="noreferrer">알솔 앱 열기</a>
    </main>
  );

  return (
    <div className="w-full h-screen bg-white flex flex-col justify-center items-center gap-4">
      <p role={error ? "alert" : "status"}>{error || "로그인 처리 중..."}</p>
      {error && (
        <button onClick={() => navigate("/login", { replace: true })}>
          다시 로그인
        </button>
      )}
    </div>
  );
}
