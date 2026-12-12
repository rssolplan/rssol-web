import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { beginDemoTab } from '../../services/authStorage.js';
import { clearSession, getSessionVersion, saveSession } from '../../services/session.js';
import { exchangeDemoLoginCode } from '../../services/DemoSessionService.js';
import '../../styles/demoPanel.css';

export default function DemoSession() {
  const navigate = useNavigate();
  const task = useRef(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    if (!task.current) {
      const hash = window.location.hash;
      // Consume the short-lived code before requests and remove it from history.
      window.history.replaceState(null, '', window.location.pathname);
      if (window.ReactNativeWebView) {
        setError('직원 시연은 일반 브라우저에서 열어 주세요. 앱의 GPS 출퇴근은 앱에 로그인한 계정으로 동작해요.');
        return;
      }
      try {
        beginDemoTab();
        clearSession();
        const code = new URLSearchParams(hash.replace(/^#/, '')).get('code');
        task.current = { version: getSessionVersion(), promise: code
          ? exchangeDemoLoginCode(code)
          : Promise.reject(new Error('직원 시연이 종료됐어요. 사장님 화면에서 직원을 선택하면 새 시연 창을 열 수 있어요.')) };
      } catch {
        setError('직원 시연 전용 창을 준비하지 못했어요. 브라우저의 저장 공간 설정을 확인해 주세요.');
        return;
      }
    }
    const { version, promise } = task.current;
    promise.then(result => {
      if (!active || version !== getSessionVersion()) return;
      saveSession({ accessToken: result.accessToken, userId: result.userId });
      navigate('/employee', { replace: true });
    }).catch(failure => {
      if (active && version === getSessionVersion()) setError(failure.message);
    });
    return () => { active = false; };
  }, [navigate]);
  return <main className="demo-session-page">
    <span className="demo-badge">직원 시연</span>
    <h1>알솔</h1>
    <p role={error ? 'alert' : 'status'}>{error || '가상 직원의 시연 화면을 준비하고 있어요.'}</p>
    {error && <button type="button" className="secondary-action" onClick={() => window.close()}>시연 창 닫기</button>}
  </main>;
}
