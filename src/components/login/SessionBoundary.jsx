import { useEffect, useState } from "react";
import { Navigate, useLocation } from "react-router-dom";
import api from "../../services/Api.js";
import { refreshToken } from "../../services/AuthService.js";
import { getAuthStorage, isDemoTab } from '../../services/authStorage.js';
import {
  clearSession,
  getHomePath,
  getSessionVersion,
  SESSION_EVENT,
  STORE_CHANGE_KEY,
} from "../../services/session.js";

export default function SessionBoundary({ children }) {
  const { pathname } = useLocation();
  const [revision, setRevision] = useState(getSessionVersion);
  const [retry, setRetry] = useState(0);
  const [check, setCheck] = useState(null);
  const isPublic = ["/", "/login", "/auth/kakao/callback", "/demo/session"].includes(pathname);
  const key = `${pathname}:${revision}:${retry}`;

  useEffect(() => {
    const changed = () => {
      setCheck(null);
      setRevision((value) => value + 1);
    };
    const storageChanged = (event) => {
      if (isDemoTab() && event.storageArea !== sessionStorage) return;
      if (["accessToken", "refreshToken", "userId", STORE_CHANGE_KEY, null].includes(event.key))
        changed();
    };
    window.addEventListener(SESSION_EVENT, changed);
    window.addEventListener("storage", storageChanged);
    return () => {
      window.removeEventListener(SESSION_EVENT, changed);
      window.removeEventListener("storage", storageChanged);
    };
  }, []);

  useEffect(() => {
    if (isPublic) return;
    let active = true;
    (async () => {
      try {
        if (!getAuthStorage().getItem("accessToken")) await refreshToken();
        const { data } = await api.get("auth/me");
        const home = getHomePath({ ...data, storeId: data.activeStoreId });
        const rolePath =
          pathname.startsWith("/owner") || pathname === "/calAdd"
            ? "/owner"
            : pathname.startsWith("/employee")
              ? "/employee"
              : null;
        let redirect = null;
        if (home === "/onboarding" && pathname !== "/onboarding")
          redirect = home;
        if (pathname === "/onboarding" && home !== "/onboarding")
          redirect = home;
        if (rolePath && home !== rolePath && home !== "/onboarding")
          redirect = home;
        if (active) setCheck({ key, redirect });
      } catch (error) {
        if (!active) return;
        if (
          (!getAuthStorage().getItem("accessToken") && !getAuthStorage().getItem("refreshToken")) ||
          [401, 403].includes(error.response?.status)
        ) {
          clearSession();
        } else {
          setCheck({
            key,
            error:
              "접근 권한을 확인하지 못했습니다. 연결 상태를 확인하고 다시 시도해주세요.",
          });
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [isPublic, key, pathname]);

  if (isPublic) return children;
  if (
    !getAuthStorage().getItem("accessToken") &&
    !getAuthStorage().getItem("refreshToken")
  ) {
    return <Navigate to={isDemoTab() ? '/demo/session' : '/login'} replace />;
  }
  if (check?.key !== key)
    return (
      <p role="status" className="p-8">
        접근 권한 확인 중...
      </p>
    );
  if (check.error)
    return (
      <div className="p-8">
        <p role="alert">{check.error}</p>
        <button onClick={() => setRetry((value) => value + 1)}>
          다시 확인
        </button>
        <button onClick={clearSession}>로그아웃</button>
      </div>
    );
  if (check.redirect) return <Navigate to={check.redirect} replace />;
  return <div key={revision}>{children}</div>;
}
