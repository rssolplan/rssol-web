import { useCallback, useEffect, useRef, useState } from 'react';
import { RotateCcw, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { demoClient } from '../../services/DemoService.js';
import { DEMO_CONFIRMATIONS } from '../../services/demoClient.js';
import { clearDemoStoreCache } from '../../services/demoStoreCache.js';
import { changeActiveStore } from '../../services/MypageService.js';
import { getSessionVersion, invalidateStoreSession } from '../../services/session.js';
import { createDemoLoginCode } from '../../services/DemoSessionService.js';
import '../../styles/demoPanel.css';

export default function DemoResetPanel({ userId, storeId }) {
  const [status, setStatus] = useState(null);
  const [pending, setPending] = useState(null);
  const [operation, setOperation] = useState(null);
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [personaId, setPersonaId] = useState('');
  const mounted = useRef(false);
  const generation = useRef(0);
  const lock = useRef(false);
  const dialog = useRef(null);
  const trigger = useRef(null);

  const finish = useCallback(async result => {
    setPending(null);
    setOperation(null);
    setStatus(result.status);
    if (result.operation === 'reset') clearDemoStoreCache(localStorage, result.status.storeId);
    if (result.status.storeId !== storeId) {
      try { await changeActiveStore(result.status.storeId); }
      catch {
        if (mounted.current) setNotice('시연 데이터를 준비했어요. ‘시연 매장 열기’를 눌러 이동해 주세요.');
      }
    } else {
      invalidateStoreSession();
    }
  }, [storeId]);

  useEffect(() => {
    mounted.current = true;
    const current = ++generation.current;
    const version = getSessionVersion();
    const valid = () => mounted.current && current === generation.current && version === getSessionVersion();
    if (!Number.isSafeInteger(userId) || !Number.isSafeInteger(storeId)) {
      return () => { mounted.current = false; generation.current += 1; };
    }
    void (async () => {
      try {
        const value = await demoClient.load(storeId, valid);
        if (!valid()) return;
        setStatus(value);
        if (!value.enabled || !value.eligible) return;
        const record = demoClient.pending(userId);
        setPending(record);
        if (record) {
          const found = await demoClient.recover(userId, storeId, valid);
          if (valid() && found) await finish(found);
        }
      } catch {
        // Ordinary stores do not gain a demo control when availability is unverified.
        if (valid()) setError('시연 기능 상태를 확인하지 못했어요. 홈을 다시 열어 주세요.');
      }
    })();
    return () => { mounted.current = false; generation.current += 1; };
  }, [userId, storeId, finish]);

  useEffect(() => {
    if (!operation || !dialog.current) return;
    const element = dialog.current;
    element.showModal();
    return () => { element.close(); trigger.current?.focus({ preventScroll: true }); };
  }, [operation]);

  if (status?.enabled !== true || status.eligible !== true) return null;
  const canReset = status.canReset === true && status.storeId === storeId;
  const personas = Array.isArray(status.personas) ? status.personas : [];
  const selectedPersona = personaId || String(personas[0]?.memberId || '');
  const phrase = DEMO_CONFIRMATIONS[operation];
  const open = next => {
    if (lock.current) return;
    setError(''); setConfirmation(''); setOperation(next);
  };
  const close = () => {
    if (!lock.current) { setOperation(null); setConfirmation(''); }
  };

  async function act(mode) {
    if (lock.current) return;
    if (mode === 'submit' && confirmation !== phrase) return;
    lock.current = true; setBusy(true); setError('');
    const version = getSessionVersion(), current = generation.current;
    const valid = () => mounted.current && current === generation.current && version === getSessionVersion();
    try {
      if (mode === 'switch') {
        await changeActiveStore(status.storeId);
      } else if (mode === 'recover') {
        const found = await demoClient.recover(userId, storeId, valid);
        if (found) await finish(found);
        else if (valid()) setError('처리 결과가 아직 확인되지 않았어요. 잠시 후 다시 확인하거나 확인 문구를 입력해 같은 요청을 다시 보낼 수 있어요.');
      } else {
        const found = pending
          ? await demoClient.retry(userId, storeId, confirmation, valid)
          : await demoClient.submit(userId, storeId, status, operation, confirmation, valid);
        if (valid()) await finish(found);
      }
    } catch (failure) {
      if (valid()) {
        setError(failure.message || '시연 작업을 완료하지 못했어요.');
        try { setPending(demoClient.pending(userId)); }
        catch { setError('시연 요청의 대기 기록을 확인할 수 없어요. 기존 기록을 보존했어요.'); }
        if (failure.response?.status === 409) {
          setOperation(null);
          try { setStatus(await demoClient.load(storeId, valid)); } catch { /* Keep the error visible. */ }
        }
      }
    } finally {
      if (mounted.current) { lock.current = false; setBusy(false); }
    }
  }

  async function openPersona() {
    if (lock.current || !canReset || !personas.some(person => String(person.memberId) === selectedPersona)) return;
    // Open during the user gesture, then navigate after obtaining a one-use code.
    const popup = window.open('about:blank', '_blank');
    if (!popup) { setError('팝업을 허용한 뒤 직원 시연을 다시 열어 주세요.'); return; }
    popup.opener = null;
    lock.current = true; setBusy(true); setError('');
    const version = getSessionVersion(), current = generation.current;
    const valid = () => mounted.current && current === generation.current && version === getSessionVersion();
    try {
      const code = await createDemoLoginCode(Number(selectedPersona), storeId, status.revision);
      if (!valid() || popup.closed) { popup.close(); return; }
      const destination = new URL('/demo/session', window.location.origin);
      destination.hash = `code=${encodeURIComponent(code)}`;
      popup.location.replace(destination.href);
    } catch (failure) {
      popup.close();
      if (valid()) setError(failure.message || '직원 시연 창을 열지 못했어요.');
    } finally {
      if (mounted.current) { lock.current = false; setBusy(false); }
    }
  }

  return (
    <section className="demo-panel" aria-label="시연 데이터 관리">
      <div className="demo-heading">
        <span className="demo-badge">시연용</span>
        <h3>{status.storeName || '알솔 시연 매장'}</h3>
      </div>
      <p>가상 직원·근무 기록으로 시연을 반복할 수 있어요.</p>
      {status.anchorDate && <p className="demo-date">시연 기준일 {status.anchorDate} · 한국 시간</p>}
      {status.summary && <div className="demo-counts" aria-label="시연 데이터 구성">
        <span>직원 <strong>{status.summary.staffCount}명</strong></span>
        <span>근무 <strong>{status.summary.workShiftCount}건</strong></span>
        <span>출퇴근 <strong>{status.summary.attendanceCount}건</strong></span>
      </div>}
      {canReset && status.historyMonth && <p className="demo-date">지난 근무·급여 예시: {status.historyMonth}</p>}
      {canReset && status.locationConfigured === false && <p className="demo-location-note">
        GPS 출퇴근 시연 전에 <Link to="/owner/store-settings">매장 위치를 설정해 주세요.</Link>
      </p>}
      {notice && <p role="status">{notice}</p>}
      {!operation && error && <p role="alert" className="demo-error">{error}</p>}
      {pending ? <div className="demo-pending">
        <p role="status">앞서 보낸 시연 요청의 처리 결과를 확인해 주세요.</p>
        <div className="action-pair">
          <button className="secondary-action" type="button" disabled={busy} onClick={() => act('recover')}>결과 다시 확인</button>
          <button className="secondary-action" type="button" ref={trigger} disabled={busy}
            onClick={() => open(pending.operation)}>같은 요청 다시 보내기</button>
        </div>
      </div> : status.canCreate ? <button className="secondary-action" type="button" ref={trigger} disabled={busy}
        onClick={() => open('bootstrap')}>시연 매장 만들기</button>
        : canReset ? <button className="secondary-action demo-reset-button" type="button" ref={trigger} disabled={busy}
          onClick={() => open('reset')}><RotateCcw size={16} aria-hidden="true" />시연 데이터 초기화</button>
          : status.storeId && <button className="secondary-action" type="button" disabled={busy}
            onClick={() => act('switch')}>시연 매장 열기</button>}
      {canReset && !pending && personas.length > 0 && !window.ReactNativeWebView && <div className="demo-persona">
        <label htmlFor="demo-persona">직원 시연</label>
        <div className="demo-persona-controls">
          <select id="demo-persona" aria-label="시연 직원" value={selectedPersona} disabled={busy}
            onChange={event => setPersonaId(event.target.value)}>
            {personas.map(person => <option key={person.memberId} value={String(person.memberId)}>{person.name}</option>)}
          </select>
          <button type="button" className="secondary-action" disabled={busy} onClick={openPersona}>직원 화면 열기</button>
        </div>
        <p>새 창에서 30분 동안 사용할 수 있어요. 사장님 로그인은 유지돼요.</p>
      </div>}

      {operation && <dialog className="date-dialog demo-dialog" ref={dialog}
        aria-labelledby="demo-dialog-title" aria-describedby="demo-dialog-description"
        onCancel={event => { event.preventDefault(); close(); }}
        onClick={event => { if (event.target === dialog.current) close(); }}>
        <div className="dialog-body">
          <div className="dialog-title">
            <h3 id="demo-dialog-title">{operation === 'reset' ? '시연 데이터 초기화' : '시연 매장 만들기'}</h3>
            <button type="button" aria-label="닫기" disabled={busy} onClick={close}><X size={20} /></button>
          </div>
          <p id="demo-dialog-description">{operation === 'reset'
            ? `${status.storeName}의 시연 중 변경한 기록을 지우고 오늘 기준의 가상 데이터로 되돌려요.`
            : '기존 매장과 별도로 가상 직원·근무 기록이 있는 시연 매장을 만들어요.'}</p>
          <ul>
            <li>근무표 · 출퇴근 · 근태 정정</li>
            <li>대타 요청 · 예상 급여 · 할 일 · 알림</li>
          </ul>
          <p className="demo-preserved">로그인 계정과 다른 매장은 유지돼요. 저장한 시연 매장의 GPS 기준 위치도 유지돼요.</p>
          <label className="demo-confirm-label" htmlFor="demo-confirmation">계속하려면 <strong>{phrase}</strong>를 입력해 주세요.</label>
          <input id="demo-confirmation" aria-label="시연 확인 문구" value={confirmation}
            autoComplete="off" spellCheck={false} disabled={busy}
            onChange={event => setConfirmation(event.target.value)} />
          {error && <p role="alert" className="demo-error">{error}</p>}
          {busy && <p role="status">시연 데이터를 준비하고 있어요.</p>}
          <div className="action-pair demo-dialog-actions">
            <button type="button" className="secondary-action" disabled={busy} onClick={close}>취소</button>
            <button type="button" className="primary-action" disabled={busy || confirmation !== phrase}
              onClick={() => act('submit')}>{busy ? '처리 중…' : pending ? '같은 요청 다시 보내기' : operation === 'reset' ? '초기화하기' : '시연 매장 만들기'}</button>
          </div>
        </div>
      </dialog>}
    </section>
  );
}
