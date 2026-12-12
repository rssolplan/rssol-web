import { useCallback, useEffect, useRef, useState } from 'react';
import { RotateCcw, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { demoClient } from '../../services/DemoService.js';
import { DEMO_CONFIRMATIONS, isDemoResetPin } from '../../services/demoClient.js';
import { clearDemoStoreCache } from '../../services/demoStoreCache.js';
import { changeActiveStore } from '../../services/MypageService.js';
import { getSessionVersion, invalidateStoreSession } from '../../services/session.js';
import { createDemoLoginCode } from '../../services/DemoSessionService.js';
import '../../styles/demoPanel.css';

export default function DemoResetPanel({ userId, storeId, blocked = false, onAvailabilityChange, onActivityChange }) {
  const [status, setStatus] = useState(null);
  const [pending, setPending] = useState(null);
  const [operation, setOperation] = useState(null);
  const [pin, setPin] = useState('');
  const [retryAt, setRetryAt] = useState(null);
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
    setPin('');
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
    if (!Number.isSafeInteger(userId) || userId < 1 ||
        storeId != null && (!Number.isSafeInteger(storeId) || storeId < 1)) {
      return () => { mounted.current = false; generation.current += 1; };
    }
    void (async () => {
      try {
        const value = await demoClient.load(storeId, valid);
        if (!valid()) return;
        setStatus(value);
        onAvailabilityChange?.(value.enabled && value.eligible ? 'available' : 'unavailable');
        if (!value.enabled || !value.eligible) return;
        const record = demoClient.pending(userId);
        setPending(record);
        if (record) {
          const found = await demoClient.recover(userId, storeId, valid);
          if (valid() && found) await finish(found);
        }
      } catch (failure) {
        // Ordinary stores do not gain a demo control when availability is unverified.
        if (valid()) {
          setError('시연 기능 상태를 확인하지 못했어요. 화면을 다시 열어 주세요.');
          onAvailabilityChange?.([403, 404].includes(failure.response?.status) ? 'unavailable' : 'error');
        }
      }
    })();
    return () => { mounted.current = false; generation.current += 1; };
  }, [userId, storeId, finish, onAvailabilityChange]);

  useEffect(() => {
    if (!operation || !dialog.current) return;
    const element = dialog.current;
    element.showModal();
    return () => { element.close(); trigger.current?.focus({ preventScroll: true }); };
  }, [operation]);

  useEffect(() => {
    if (retryAt == null) return;
    const timer = setTimeout(() => setRetryAt(null), Math.max(0, retryAt - Date.now()));
    return () => clearTimeout(timer);
  }, [retryAt]);

  if (status?.enabled !== true || status.eligible !== true) return null;
  const selectedDemo = Number.isSafeInteger(storeId) && status.storeId === storeId;
  const canReset = status.canReset === true && status.resetPinConfigured === true && selectedDemo;
  const personas = Array.isArray(status.personas) ? status.personas : [];
  const selectedPersona = personaId || String(personas[0]?.memberId || '');
  const bootstrapLabel = storeId == null ? '요거트월드 마포점 시연 매장 만들기' : '시연 매장 만들기';
  const consentReady = operation === 'reset' ? isDemoResetPin(pin) && retryAt == null && canReset : operation === 'bootstrap';
  const open = next => {
    if (lock.current || blocked) return;
    setError(''); setPin(''); setOperation(next);
  };
  const close = () => {
    if (!lock.current) { setOperation(null); setPin(''); }
  };

  async function act(mode) {
    if (lock.current || blocked) return;
    if (mode === 'submit' && !consentReady) return;
    lock.current = true; setBusy(true); setError(''); onActivityChange?.(true);
    const version = getSessionVersion(), current = generation.current;
    const valid = () => mounted.current && current === generation.current && version === getSessionVersion();
    try {
      if (mode === 'switch') {
        await changeActiveStore(status.storeId);
      } else if (mode === 'recover') {
        const found = await demoClient.recover(userId, storeId, valid);
        if (found) await finish(found);
        else if (valid()) setError('처리 결과가 아직 확인되지 않았어요. 잠시 후 다시 확인하거나 같은 요청을 직접 다시 보낼 수 있어요.');
      } else {
        // Secrets live only in this invocation and are never part of the saved receipt metadata.
        const consent = operation === 'reset' ? { pin } : { confirmation: DEMO_CONFIRMATIONS.bootstrap };
        setPin('');
        const found = pending
          ? await demoClient.retry(userId, storeId, consent, valid)
          : await demoClient.submit(userId, storeId, status, operation, consent, valid);
        if (valid()) await finish(found);
      }
    } catch (failure) {
      if (valid()) {
        setError(failure.message || '시연 작업을 완료하지 못했어요.');
        if (failure.response?.data?.code === 'DEMO_RESET_PIN_RATE_LIMITED')
          setRetryAt(Date.now() + (failure.response.retryAfterSeconds || 900) * 1000);
        try { setPending(demoClient.pending(userId)); }
        catch { setError('시연 요청의 대기 기록을 확인할 수 없어요. 기존 기록을 보존했어요.'); }
        if (failure.response?.status === 409) {
          setOperation(null);
          try { setStatus(await demoClient.load(storeId, valid)); } catch { /* Keep the error visible. */ }
        }
      }
    } finally {
      if (mounted.current) { lock.current = false; setBusy(false); onActivityChange?.(false); }
    }
  }

  async function openPersona() {
    if (lock.current || blocked || !selectedDemo || !personas.some(person => String(person.memberId) === selectedPersona)) return;
    // Open during the user gesture, then navigate after obtaining a one-use code.
    const popup = window.open('about:blank', '_blank');
    if (!popup) { setError('팝업을 허용한 뒤 직원 시연을 다시 열어 주세요.'); return; }
    popup.opener = null;
    lock.current = true; setBusy(true); setError(''); onActivityChange?.(true);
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
      if (mounted.current) { lock.current = false; setBusy(false); onActivityChange?.(false); }
    }
  }

  return (
    <section className="demo-panel" aria-label="시연 데이터 관리">
      <div className="demo-heading">
        <span className="demo-badge">시연용</span>
        <h3>{status.storeName || '요거트월드 마포점'}</h3>
      </div>
      <p>가상 직원·근무 기록으로 시연을 반복할 수 있어요.</p>
      {status.canCreate && <p className="demo-date">서울특별시 마포구 도화길 27, 1층<br />시연 설정 시간 11:00–23:00 · 실제 영업시간과 다를 수 있어요.</p>}
      {status.canCreate && !status.summary && <p className="demo-date">가상 직원 6명 · 근무표 · 출퇴근 · 요청 기록을 함께 준비해요.</p>}
      {status.anchorDate && <p className="demo-date">시연 기준일 {status.anchorDate} · 한국 시간</p>}
      {status.summary && <div className="demo-counts" aria-label="시연 데이터 구성">
        <span>직원 <strong>{status.summary.staffCount}명</strong></span>
        <span>근무 <strong>{status.summary.workShiftCount}건</strong></span>
        <span>출퇴근 <strong>{status.summary.attendanceCount}건</strong></span>
      </div>}
      {selectedDemo && status.historyMonth && <p className="demo-date">지난 근무·급여 예시: {status.historyMonth}</p>}
      {selectedDemo && status.locationConfigured === false && <p className="demo-location-note">
        GPS 출퇴근 시연 전에 <Link to="/owner/store-settings">매장 위치를 설정해 주세요.</Link>
      </p>}
      {selectedDemo && status.resetPinConfigured !== true && <p className="demo-location-note" role="status">
        초기화 비밀번호의 서버 설정을 기다리고 있어요. 설정이 완료되면 초기화할 수 있어요.
      </p>}
      {notice && <p role="status">{notice}</p>}
      {!operation && error && <p role="alert" className="demo-error">{error}</p>}
      {pending ? <div className="demo-pending">
        <p role="status">앞서 보낸 시연 요청의 처리 결과를 확인해 주세요.</p>
        <div className="action-pair">
          <button className="secondary-action" type="button" disabled={busy || blocked} onClick={() => act('recover')}>결과 다시 확인</button>
          <button className="secondary-action" type="button" ref={trigger} disabled={busy || blocked || pending.operation === 'reset' && !canReset}
            onClick={() => open(pending.operation)}>같은 요청 다시 보내기</button>
        </div>
      </div> : status.canCreate ? <button className="secondary-action" type="button" ref={trigger} disabled={busy || blocked}
        onClick={() => open('bootstrap')}>{bootstrapLabel}</button>
        : selectedDemo ? <button className="secondary-action demo-reset-button" type="button" ref={trigger} disabled={busy || blocked || !canReset}
          onClick={() => open('reset')}><RotateCcw size={16} aria-hidden="true" />시연 데이터 초기화</button>
          : status.storeId && <button className="secondary-action" type="button" disabled={busy || blocked}
            onClick={() => act('switch')}>시연 매장 열기</button>}
      {selectedDemo && !pending && personas.length > 0 && !window.ReactNativeWebView && <div className="demo-persona">
        <label htmlFor="demo-persona">직원 시연</label>
        <div className="demo-persona-controls">
          <select id="demo-persona" aria-label="시연 직원" value={selectedPersona} disabled={busy || blocked}
            onChange={event => setPersonaId(event.target.value)}>
            {personas.map(person => <option key={person.memberId} value={String(person.memberId)}>{person.name}</option>)}
          </select>
          <button type="button" className="secondary-action" disabled={busy || blocked} onClick={openPersona}>직원 화면 열기</button>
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
            : storeId == null ? '요거트월드 마포점 시연 매장 한 곳과 사장님 소속을 함께 만들어요. 가상 직원·근무 기록이 준비돼요.'
              : '기존 매장과 별도로 가상 직원·근무 기록이 있는 시연 매장을 만들어요.'}</p>
          <ul>
            <li>근무표 · 출퇴근 · 근태 정정</li>
            <li>대타 요청 · 예상 급여 · 할 일 · 알림</li>
          </ul>
          <p className="demo-preserved">{operation === 'reset'
            ? '로그인 계정과 다른 매장은 유지돼요. 저장한 시연 매장의 GPS 기준 위치도 유지돼요.'
            : '현재 카카오 계정으로 시연 매장의 사장님이 돼요. 전화번호와 사업자번호는 미등록 상태로 시작해요.'}</p>
          {operation === 'reset' ? <>
            <label className="demo-confirm-label" htmlFor="demo-reset-pin">초기화 비밀번호</label>
            <input id="demo-reset-pin" aria-label="초기화 비밀번호" type="password" inputMode="numeric"
              value={pin} minLength={4} maxLength={12} pattern="[0-9]{4,12}" autoComplete="off"
              aria-describedby="demo-pin-hint" disabled={busy || retryAt != null}
              onChange={event => setPin(event.target.value)} />
            <p id="demo-pin-hint" className="demo-preserved">숫자 4~12자리 비밀번호로 확인해요. 이 창에 저장되지 않아요.</p>
            {retryAt != null && <p role="status">입력 횟수 제한이 풀리면 다시 입력해 주세요.</p>}
          </> : null}
          {error && <p role="alert" className="demo-error">{error}</p>}
          {busy && <p role="status">시연 데이터를 준비하고 있어요.</p>}
          <div className="action-pair demo-dialog-actions">
            <button type="button" className="secondary-action" disabled={busy} onClick={close}>취소</button>
            <button type="button" className="primary-action" disabled={busy || blocked || !consentReady}
              onClick={() => act('submit')}>{busy ? '처리 중…' : pending ? '같은 요청 다시 보내기' : operation === 'reset' ? '초기화하기' : '시연 매장 만들기'}</button>
          </div>
        </div>
      </dialog>}
    </section>
  );
}
