import { useCallback, useEffect, useRef, useState } from 'react';
import { wageHistoryClient } from '../../services/WageHistoryService.js';
import { getSessionVersion } from '../../services/session.js';
import { planConflictMessage } from '../../services/schedulePlanDraft.js';

export default function WageHistoryEditor({ scope, memberId, blocked, onUpdated, onScopeChanged }) {
  const [history, setHistory] = useState(null), [loading, setLoading] = useState(true), [busy, setBusy] = useState(false), [pending, setPending] = useState(false);
  const [date, setDate] = useState(''), [wage, setWage] = useState(''), [reload, setReload] = useState(0), [message, setMessage] = useState(''), [error, setError] = useState('');
  const mounted = useRef(false), generation = useRef(0), locked = useRef(false), scopeRef = useRef(scope), memberRef = useRef(memberId), callbacks = useRef({ onUpdated, onScopeChanged });
  scopeRef.current = scope; memberRef.current = memberId; callbacks.current = { onUpdated, onScopeChanged };
  const owner = scope.position === 'OWNER';
  const fail = useCallback(failure => {
    if (failure.code === 'WORK_RECORD_SCOPE_CHANGED' || failure.response?.status === 403 || /STORE_CHANGED$/.test(failure.response?.data?.code || '')) callbacks.current.onScopeChanged?.();
    setError(planConflictMessage(failure));
  }, []);
  useEffect(() => {
    mounted.current = true; const token = ++generation.current, version = getSessionVersion(); let live = true;
    const valid = () => live && mounted.current && generation.current === token && scopeRef.current === scope && memberRef.current === memberId && version === getSessionVersion();
    setLoading(true); setHistory(null); setError('');
    void (async () => {
      try {
        if (owner) {
          const receipt = await wageHistoryClient.recover(scope, memberId, valid); if (!valid()) return;
          setPending(Boolean(wageHistoryClient.pending(scope, memberId)));
          if (receipt) setMessage('이전 시급 등록 결과를 확인했습니다. 아래는 최신 이력입니다.');
        }
        const result = await wageHistoryClient.load(scope, memberId, valid); if (valid()) setHistory(result);
      } catch (failure) { if (valid()) fail(failure); }
      finally { if (valid()) setLoading(false); }
    })();
    return () => { live = false; mounted.current = false; generation.current += 1; };
  }, [scope, memberId, owner, reload, fail]);
  const run = async recovery => {
    if (locked.current || !owner || blocked || loading) return;
    const current = scope, member = memberId, version = getSessionVersion(), token = generation.current;
    const valid = () => mounted.current && generation.current === token && scopeRef.current === current && memberRef.current === member && version === getSessionVersion();
    if (navigator.onLine === false) { setError('연결 후 다시 눌러 주세요. 시급 등록을 자동 전송하지 않습니다.'); return; }
    locked.current = true; setBusy(true); setError(''); setMessage('');
    try {
      const receipt = recovery ? await wageHistoryClient.recover(current, member, valid)
        : await wageHistoryClient.submit(current, member, { expectedStoreId: current.storeId, expectedRevision: history?.revision, effectiveFrom: date, hourlyWage: wage }, valid);
      if (!valid()) return;
      if (!receipt) { setMessage('아직 완료된 등록이 없습니다. 이전과 같은 입력으로 직접 등록을 다시 눌러 주세요.'); return; }
      setHistory(null); setMessage('시급 등록을 서버에서 확인했습니다. 최신 이력을 다시 조회합니다.'); setDate(''); setWage('');
      callbacks.current.onUpdated?.();
      const latest = await wageHistoryClient.load(current, member, valid); if (valid()) setHistory(latest);
    } catch (failure) {
      if (valid()) { fail(failure); if ([403, 409].includes(failure.response?.status)) { setHistory(null); setReload(value => value + 1); } }
    } finally {
      locked.current = false;
      if (valid()) { setBusy(false); try { setPending(Boolean(wageHistoryClient.pending(current, member))); } catch (failure) { setError(failure.message); } }
    }
  };
  return <section className="payroll-wage" aria-label="적용 시작일별 시급 이력">
    <h3>적용 시작일별 시급 이력</h3>
    <p className="schedule-muted">점주가 입력한 적용 시작일부터 사용합니다. 기존 시급 이력을 덮어쓰거나 현재 시급을 과거에 자동 적용하지 않습니다.</p>
    {loading && <p role="status">시급 이력을 확인하고 있습니다...</p>}
    {message && <p role="status" className="schedule-success">{message}</p>}
    {error && <p role="alert" className="schedule-error">{error}</p>}
    {history && (!history.rates.length ? <p>등록된 시급 이력이 없습니다. 적용 시급이 없는 기간의 예상 금액은 산정할 수 없습니다.</p> : <ul>{history.rates.map(rate => <li key={rate.id}>{rate.effectiveFrom}부터 · 시간당 {rate.hourlyWage.toLocaleString('ko-KR')}원</li>)}</ul>)}
    <button type="button" className="schedule-button" disabled={blocked || loading || busy} onClick={() => setReload(value => value + 1)}>시급 이력 다시 조회</button>
    {owner && <>
      {pending && <div className="schedule-warning"><p>결과 확인 중인 시급 등록이 있습니다. 자동으로 다시 전송하지 않습니다.</p><button type="button" className="schedule-button" disabled={blocked || loading || busy} onClick={() => run(true)}>시급 등록 결과 확인</button></div>}
      <div className="schedule-fields">
        <label>시급 적용 시작일<input aria-label="시급 적용 시작일" type="date" disabled={blocked || loading || busy} value={date} onChange={event => setDate(event.target.value)} /></label>
        <label>시간당 시급(원)<input aria-label="시간당 시급(원)" type="number" min="1" max="1000000000" step="1" disabled={blocked || loading || busy} value={wage} onChange={event => setWage(event.target.value)} /></label>
      </div>
      <button type="button" className="schedule-button schedule-button--primary" disabled={blocked || loading || busy || !history} onClick={() => run(false)}>새 적용일 시급 등록</button>
    </>}
  </section>;
}
