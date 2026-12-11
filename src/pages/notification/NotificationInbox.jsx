import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import TopBar from '../../components/layout/header/TopBar.jsx';
import {
  getNotificationScope, getNotification, getNotificationUnreadCount,
  markNotificationRead, markAllNotificationsRead, retryNotificationInbox,
} from '../../services/NotificationService.js';
import { getSessionVersion } from '../../services/session.js';
import { planDateTimeLabel, planConflictMessage } from '../../services/schedulePlanDraft.js';
import { notificationRoute } from '../../services/shiftChangeDraft.js';
import '../../styles/scheduleWorkspace.css';
import '../../styles/shiftChanges.css';

const PAGE_SIZE = 50;
export default function NotificationInbox() {
  const navigate = useNavigate(), location = useLocation();
  const [scope, setScope] = useState(null), [items, setItems] = useState(null), [count, setCount] = useState(null);
  const [page, setPage] = useState(0), [reload, setReload] = useState(0), [initialRetry, setInitialRetry] = useState(0);
  const [loading, setLoading] = useState(true), [busy, setBusy] = useState(false), [error, setError] = useState(''), [message, setMessage] = useState('');
  const mounted = useRef(false), scopeRef = useRef(null), generation = useRef(0), locked = useRef(false), pageRef = useRef(page);
  pageRef.current = page;
  const resetScope = useCallback(() => { scopeRef.current = null; generation.current += 1; setScope(null); setItems(null); setCount(null); setPage(0); setLoading(false); }, []);
  useEffect(() => {
    mounted.current = true; let cancelled = false; const version = getSessionVersion();
    const valid = () => !cancelled && mounted.current && version === getSessionVersion();
    setLoading(true); setError('');
    void (async () => {
      try { const current = await getNotificationScope(); if (valid()) { scopeRef.current = { ...current, version }; setScope(current); } }
      catch (failure) { if (valid()) setError(planConflictMessage(failure)); }
      finally { if (valid()) setLoading(false); }
    })();
    return () => { cancelled = true; mounted.current = false; generation.current += 1; };
  }, [initialRetry]);
  useEffect(() => {
    if (!scope) return;
    const current = scopeRef.current, token = ++generation.current;
    const valid = () => mounted.current && scopeRef.current === current && current.version === getSessionVersion() && generation.current === token && pageRef.current === page;
    setLoading(true); setError(''); setItems(null); setCount(null);
    void (async () => {
      try {
        const [notifications, unread] = await Promise.all([
          getNotification({ expectedStoreId: scope.storeId, page, size: PAGE_SIZE }), getNotificationUnreadCount(scope.storeId),
        ]);
        if (!valid()) return;
        if (!Array.isArray(notifications) || !Number.isSafeInteger(unread?.count) || unread.count < 0) throw new Error('알림 목록을 확인할 수 없습니다.');
        if (notifications.some(item => item.storeId !== scope.storeId) || unread.storeId !== scope.storeId) {
          resetScope(); setError('활성 매장이 변경됐습니다. 매장 상태를 다시 확인해 주세요.'); return;
        }
        setItems(notifications); setCount(unread.count);
      } catch (failure) { if (valid()) { if (failure.response?.status === 409) resetScope(); setError(planConflictMessage(failure)); } }
      finally { if (valid()) setLoading(false); }
    })();
    return () => { generation.current += 1; };
  }, [scope, page, reload, resetScope]);
  const run = async action => {
    if (locked.current || !scopeRef.current) return;
    const current = scopeRef.current;
    const valid = () => mounted.current && scopeRef.current === current && current.version === getSessionVersion();
    if (!valid()) return;
    if (navigator.onLine === false) { setError('연결 후 다시 눌러 주세요. 읽음 처리를 자동 전송하지 않습니다.'); return; }
    locked.current = true; setBusy(true); setError(''); setMessage('');
    try {
      await action(current, valid);
      if (valid()) { setItems(null); setCount(null); setReload(value => value + 1); }
    } catch (failure) { if (valid()) { if (failure.response?.status === 409) resetScope(); setError(planConflictMessage(failure)); } }
    finally { locked.current = false; if (mounted.current && current.version === getSessionVersion()) setBusy(false); }
  };
  const readOne = id => run(async (current, valid) => {
    const result = await markNotificationRead(id);
    if (!valid()) return;
    if (result.id !== id || result.storeId !== current.storeId || result.isRead !== true) throw new Error('읽음 처리 결과를 확인할 수 없습니다. 목록을 다시 불러와 주세요.');
    setMessage('알림을 읽음으로 표시했습니다.');
  });
  const readAll = () => run(async (current, valid) => {
    const result = await markAllNotificationsRead(current.storeId);
    if (!valid()) return;
    if (result.storeId !== current.storeId || !Number.isSafeInteger(result.updated) || result.updated < 0) throw new Error('읽음 처리 결과를 확인할 수 없습니다. 목록을 다시 불러와 주세요.');
    setMessage('현재 매장의 내 알림을 읽음으로 표시했습니다.');
  });
  const retryInbox = () => run(async (current, valid) => {
    const result = await retryNotificationInbox(current.storeId);
    if (!valid()) return;
    if (result.storeId !== current.storeId || !Number.isSafeInteger(result.attempted) || result.attempted < 0) throw new Error('알림 재시도 결과를 확인할 수 없습니다. 목록을 다시 불러와 주세요.');
    setMessage('미전달 알림의 재시도를 요청했습니다. 기기 수신 완료를 뜻하지 않습니다. 업무 처리 결과는 연결된 요청에서 확인해 주세요.');
  });
  const owner = scope ? scope.position === 'OWNER' : location.pathname.startsWith('/owner');
  return <>
    <TopBar title="알림함" onBack={() => navigate(owner ? '/owner' : '/employee')} />
    <div className="schedule-workspace shift-change-workspace inbox-workspace">
      <h1>알림함</h1>
      <p className="schedule-muted">현재 매장의 본인 알림입니다. 알림을 읽거나 수신했다고 근무 변경이 확정되지는 않습니다. 요청 화면에서 최신 상태를 확인해 주세요.</p>
      {error && <p role="alert" className="schedule-error">{error}</p>}
      {message && <p role="status" className="schedule-success">{message}</p>}
      {loading && <p role="status">알림을 불러오고 있습니다...</p>}
      {!scope && !loading && <button type="button" className="schedule-button" onClick={() => setInitialRetry(value => value + 1)}>매장 상태 다시 확인</button>}
      {scope && <>
        {count != null && <div className="work-summary inbox-count"><span>읽지 않은 알림</span><strong>{count}개</strong></div>}
        <div className="shift-change-toolbar">
          <button type="button" className="schedule-button" disabled={busy || loading} onClick={() => setReload(value => value + 1)}>알림 목록 새로고침</button>
          <button type="button" className="schedule-button" disabled={busy || loading || count == null || count === 0} onClick={readAll}>이 매장의 내 알림 모두 읽음</button>
          <button type="button" className="schedule-button" disabled={busy || loading} onClick={retryInbox}>미전달 알림 다시 시도</button>
          <button type="button" className="schedule-button" onClick={() => navigate(owner ? '/owner/shift-changes' : '/employee/shift-changes')}>대타·추가 인력 요청 보기</button>
        </div>
        {items && <section className="schedule-panel" aria-label="알림 목록">
          {!items.length && <p>{page ? '이 페이지에 알림이 없습니다.' : '알림이 없습니다.'}</p>}
          <h2>근무 변경 알림</h2><ul className="shift-change-list">{items.map(item => { const route = notificationRoute(item, scope); return <li key={item.id}>
            <span className="shift-change-badge">{item.isRead ? '읽음' : '읽지 않음'}</span>
            <span className="shift-change-muted">{planDateTimeLabel(item.createdAt)}</span>
            <p>{item.message}</p>
            {['SHIFT_SWAP_REQUEST', 'EXTRA_SHIFT_REQUEST', 'EXTRA_SHIFT_RESPONSE'].includes(item.targetType) && <p className="schedule-muted">이전 방식의 요청 알림입니다. 변경 요청 목록에서 현재 요청을 확인해 주세요.</p>}
            <div className="shift-change-toolbar">
              {!item.isRead && <button type="button" className="schedule-button" disabled={busy || loading || !Number.isSafeInteger(item.id)} onClick={() => readOne(item.id)}>읽음으로 표시</button>}
              {route && <button type="button" className="schedule-button" disabled={busy || loading} onClick={() => navigate(route)}>연결된 요청 보기</button>}
            </div>
          </li>; })}</ul>
        </section>}
        <div className="shift-change-toolbar">
          <button type="button" className="schedule-button" disabled={busy || loading || page === 0} onClick={() => setPage(value => value - 1)}>이전 알림 페이지</button>
          <span>{page + 1}페이지</span>
          <button type="button" className="schedule-button" disabled={busy || loading || !items || items.length < PAGE_SIZE} onClick={() => setPage(value => value + 1)}>다음 알림 페이지</button>
        </div>
      </>}
    </div>
  </>;
}
