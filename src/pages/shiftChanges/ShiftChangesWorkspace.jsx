import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import TopBar from '../../components/layout/header/TopBar.jsx';
import { getShiftChangeScope, getShiftChangeContext, listShiftChanges, getShiftChange, shiftChangeClient } from '../../services/ShiftChangeService.js';
import { getSessionVersion } from '../../services/session.js';
import { planConflictMessage } from '../../services/schedulePlanDraft.js';
import { buildShiftChangeDraft, shiftRangeLabel, shiftChangeStateLabel, shiftResponseLabel, shiftInstantLabel } from '../../services/shiftChangeDraft.js';
import '../../styles/scheduleWorkspace.css';
import '../../styles/shiftChanges.css';

const positiveId = value => /^[1-9]\d*$/.test(String(value || '')) && Number.isSafeInteger(Number(value)) ? Number(value) : null;
const kindLabel = value => value === 'SWAP' ? '대타 요청' : '추가 인력 요청';
const historyLabel = value => ({ CREATE: '요청 등록', RESPOND_ACCEPT: '수락 · 승인 대기', RESPOND_REJECT: '참여 거절', RESPOND_WITHDRAW: '수락 철회', REVIEW_APPROVE: '점주 승인 · 근무 반영', REVIEW_REJECT: '점주 승인 거절', CANCEL: '요청 취소', EXPIRED: '만료', STALE: '기준 근무 변경으로 종료', CLOSE_RESPONSE: '남은 응답 종료' })[value] || '요청 상태 변경';
const emptyDraft = position => ({ kind: position === 'OWNER' ? 'EXTRA' : 'SWAP', shiftId: '', headcount: '', reason: '' });
const storeChanged = failure => ['SCHEDULE_STORE_CHANGED', 'SHIFT_CHANGE_STORE_CHANGED'].includes(failure.response?.data?.code);

export default function ShiftChangesWorkspace() {
  const navigate = useNavigate(), [params, setParams] = useSearchParams();
  const selectedId = positiveId(params.get('change')), linkedShiftId = positiveId(params.get('shift')), linkedKind = params.get('kind');
  const filterPlanId = positiveId(params.get('plan'));
  const [scope, setScope] = useState(null), [context, setContext] = useState(null), [items, setItems] = useState(null), [detail, setDetail] = useState(null);
  const [draft, setDraft] = useState(emptyDraft('STAFF')), [cancelReason, setCancelReason] = useState('');
  const [initialRetry, setInitialRetry] = useState(0), [reload, setReload] = useState(0);
  const [initialLoading, setInitialLoading] = useState(true), [listLoading, setListLoading] = useState(false), [detailLoading, setDetailLoading] = useState(false), [busy, setBusy] = useState(false);
  const [error, setError] = useState(''), [message, setMessage] = useState(''), [issues, setIssues] = useState([]);
  const [createPending, setCreatePending] = useState(false), [detailPending, setDetailPending] = useState(false);
  const [detailJump, setDetailJump] = useState(0);
  const mounted = useRef(false), scopeRef = useRef(null), locked = useRef(false), generation = useRef(0), selectedRef = useRef(selectedId), paramsRef = useRef(setParams);
  const detailRegion = useRef(null), pendingDetailJump = useRef(null);
  selectedRef.current = selectedId; paramsRef.current = setParams;
  const owner = scope?.position === 'OWNER', loading = initialLoading || listLoading || detailLoading;

  const resetScope = useCallback(() => {
    pendingDetailJump.current = null;
    scopeRef.current = null; generation.current += 1; setScope(null); setContext(null); setItems(null); setDetail(null);
    setDraft(emptyDraft('STAFF')); setCancelReason(''); setCreatePending(false); setDetailPending(false);
    setInitialLoading(false); setListLoading(false); setDetailLoading(false); paramsRef.current({}, { replace: true });
  }, []);
  const readOverview = useCallback(async (current, valid) => {
    const [nextContext, nextItems] = await Promise.all([getShiftChangeContext(), listShiftChanges()]);
    if (!valid()) return null;
    if (nextContext?.storeId !== current.storeId || nextContext.position !== current.position ||
        !Array.isArray(nextContext.shifts) || !Array.isArray(nextItems) || nextItems.some(item => item.storeId !== current.storeId)) {
      resetScope(); throw new Error('활성 매장이 변경됐습니다. 매장 상태를 다시 확인해 주세요.');
    }
    return { nextContext, nextItems };
  }, [resetScope]);
  useEffect(() => {
    mounted.current = true; let cancelled = false; const version = getSessionVersion();
    const valid = () => !cancelled && mounted.current && version === getSessionVersion();
    setInitialLoading(true); setError('');
    void (async () => {
      try {
        const current = await getShiftChangeScope(); if (!valid()) return;
        const overview = await readOverview(current, valid); if (!overview || !valid()) return;
        scopeRef.current = { ...current, version }; setScope(current); setContext(overview.nextContext); setItems(overview.nextItems); setDraft(emptyDraft(current.position));
        try {
          const receipt = await shiftChangeClient.recover(current, 'create', valid); if (!valid()) return;
          setCreatePending(Boolean(shiftChangeClient.pending(current, 'create')));
          if (receipt) { if (!selectedRef.current) paramsRef.current({ change: String(receipt.changeId) }, { replace: true }); setMessage('이전 요청 등록 결과를 확인했습니다. 최신 상태를 다시 조회합니다.'); }
        } catch (failure) { if (valid()) { if (storeChanged(failure)) resetScope(); setError(planConflictMessage(failure)); setCreatePending(true); } }
      } catch (failure) { if (valid()) setError(planConflictMessage(failure)); }
      finally { if (valid()) setInitialLoading(false); }
    })();
    return () => { cancelled = true; mounted.current = false; generation.current += 1; pendingDetailJump.current = null; };
  }, [initialRetry, readOverview, resetScope]);

  // Query selection (including an initial notification link) is a navigation
  // intent. A routine reload of that same request must not steal focus.
  useEffect(() => {
    pendingDetailJump.current = selectedId ? { id: selectedId, version: getSessionVersion(), scope: scopeRef.current } : null;
  }, [selectedId]);

  useEffect(() => {
    const intent = pendingDetailJump.current, current = scopeRef.current, node = detailRegion.current;
    if (!intent || !node || !mounted.current || !current || detailLoading ||
        intent.id !== selectedRef.current || detail?.id !== intent.id || detail.storeId !== current.storeId ||
        intent.version !== getSessionVersion() || current.version !== intent.version ||
        (intent.scope && intent.scope !== current)) return;
    pendingDetailJump.current = null;
    node.focus({ preventScroll: true });
    node.scrollIntoView({ block: 'start', behavior: 'auto' });
  }, [detail, detailLoading, detailJump]);

  const openDetail = id => {
    const current = scopeRef.current;
    if (!mounted.current || !current || current.version !== getSessionVersion()) return;
    pendingDetailJump.current = { id, version: current.version, scope: current };
    setDetailJump(value => value + 1);
    setParams({ change: String(id), ...(filterPlanId ? { plan: String(filterPlanId) } : {}) });
    setMessage('');
    if (id === selectedId && !detail && !detailLoading) setReload(value => value + 1);
  };

  useEffect(() => {
    if (!scope || !context || !linkedShiftId) return;
    const kind = scope.position === 'OWNER' ? 'EXTRA' : 'SWAP';
    if (linkedKind && linkedKind !== kind) { setError('현재 역할에서 등록할 수 있는 요청 종류를 확인해 주세요.'); return; }
    const shift = context.shifts.find(item => item.id === linkedShiftId && (kind === 'SWAP' ? item.canRequestSwap : item.canRequestExtra));
    if (shift) setDraft(previous => ({ ...previous, kind, shiftId: String(shift.id) }));
    else setError('선택한 근무는 현재 요청 대상이 아닙니다. 서버의 확정 근무 목록에서 다시 선택해 주세요.');
  }, [scope, context, linkedShiftId, linkedKind]);

  useEffect(() => {
    if (!scope || !selectedId) { setDetail(null); setDetailPending(false); setDetailLoading(false); return; }
    const current = scopeRef.current, token = ++generation.current;
    const valid = () => mounted.current && scopeRef.current === current && current.version === getSessionVersion() && token === generation.current && selectedRef.current === selectedId;
    setDetail(null); setCancelReason(''); setDetailLoading(true); setDetailPending(false); setError(''); setIssues([]);
    void (async () => {
      try {
        const receipt = await shiftChangeClient.recover(current, `change:${selectedId}`, valid); if (!valid()) return;
        setDetailPending(Boolean(shiftChangeClient.pending(current, `change:${selectedId}`)));
        if (receipt) setMessage('이전 처리 결과를 확인했습니다. 아래는 서버에서 다시 조회한 최신 상태입니다.');
        const next = await getShiftChange(selectedId); if (!valid()) return;
        if (next?.storeId !== current.storeId || next.id !== selectedId) { resetScope(); setError('현재 매장의 요청을 다시 확인해 주세요.'); return; }
        setDetail(next);
      } catch (failure) { if (valid()) { if (storeChanged(failure)) resetScope(); setError(planConflictMessage(failure)); } }
      finally { if (valid()) setDetailLoading(false); }
    })();
    return () => { generation.current += 1; };
  }, [scope, selectedId, reload, resetScope]);

  const refreshOverview = async (current, valid) => {
    setContext(null); setItems(null); setListLoading(true);
    try { const next = await readOverview(current, valid); if (next && valid()) { setContext(next.nextContext); setItems(next.nextItems); } }
    catch (failure) { if (valid()) { if (storeChanged(failure)) resetScope(); setError(planConflictMessage(failure)); } }
    finally { if (valid()) setListLoading(false); }
  };
  const run = async (action, creation = false) => {
    if (locked.current || !scopeRef.current) return;
    const current = scopeRef.current, selected = selectedId;
    const valid = () => mounted.current && scopeRef.current === current && current.version === getSessionVersion() && (creation || selectedRef.current === selected);
    if (!valid()) return;
    if (navigator.onLine === false) { setError('연결 후 다시 눌러 주세요. 요청을 자동 전송하지 않습니다.'); return; }
    locked.current = true; setBusy(true); setError(''); setMessage(''); setIssues([]);
    try { await action(current, valid); }
    catch (failure) {
      if (valid()) {
        if (storeChanged(failure)) resetScope();
        else if (failure.response?.status === 403) { setDetail(null); setReload(value => value + 1); await refreshOverview(current, valid); }
        else if (failure.response?.status === 409) { setDetail(null); setMessage('요청 상태가 바뀌어 최신 상태를 다시 조회합니다. 변경 내용을 확인한 뒤 다시 처리해 주세요.'); setReload(value => value + 1); }
        if (valid()) { setError(planConflictMessage(failure)); setIssues(failure.response?.data?.issues || []); }
      }
    } finally {
      locked.current = false;
      if (mounted.current && current.version === getSessionVersion()) {
        setBusy(false);
        if (valid()) try { setCreatePending(Boolean(shiftChangeClient.pending(current, 'create'))); setDetailPending(Boolean(selected && shiftChangeClient.pending(current, `change:${selected}`))); }
        catch (failure) { setError(failure.message); }
      }
    }
  };
  const accepted = async (receipt, current, valid) => {
    if (!valid()) return;
    setDetail(null); setMessage('서버가 처리를 확인했습니다. 최신 요청 상태와 근무 반영 여부를 다시 조회합니다.');
    paramsRef.current({ change: String(receipt.changeId) }); setReload(value => value + 1);
    await refreshOverview(current, valid);
  };
  const create = () => run(async (current, valid) => {
    if (!context) throw new Error('확정 근무 목록을 먼저 다시 불러와 주세요.');
    const body = buildShiftChangeDraft(current, context, draft);
    const receipt = await shiftChangeClient.submit(current, 'create', 'shift-changes', body, valid);
    if (valid()) { setDraft(emptyDraft(current.position)); await accepted(receipt, current, valid); }
  }, true);
  const mutate = (action, body) => run(async (current, valid) => {
    if (!detail || detail.id !== selectedId) throw new Error('최신 요청 상태를 먼저 조회해 주세요.');
    const receipt = await shiftChangeClient.submit(current, `change:${detail.id}`, `shift-changes/${detail.id}/${action}`,
      { expectedStoreId: current.storeId, expectedRevision: detail.revision, ...body }, valid);
    await accepted(receipt, current, valid);
  });
  const recover = slot => run(async (current, valid) => {
    const receipt = await shiftChangeClient.recover(current, slot, valid); if (!valid()) return;
    if (receipt) await accepted(receipt, current, valid);
    else setMessage('완료된 처리 결과가 아직 없습니다. 이전과 같은 입력으로 직접 다시 눌러 주세요. 자동 전송하지 않습니다.');
  }, slot === 'create');
  const refresh = () => run(async (current, valid) => { setDetail(null); setReload(value => value + 1); await refreshOverview(current, valid); });
  const eligible = context?.shifts.filter(shift => draft.kind === 'SWAP' ? shift.canRequestSwap : shift.canRequestExtra) || [];
  const selectedShift = eligible.find(shift => shift.id === Number(draft.shiftId));
  const visibleItems = items?.filter(item => !filterPlanId || item.planId === filterPlanId);
  const blocked = busy || loading;

  return <>
    <TopBar title={selectedId ? '대타 요청' : '근무 변경'} onBack={() => selectedId ? paramsRef.current({}) : navigate(owner ? '/owner' : '/employee')} />
    <div className="schedule-workspace shift-change-workspace" data-detail={Boolean(selectedId)}>
      <h1>{selectedId ? owner ? '대타 근무 검토' : '대타 요청에 응답' : owner ? '대타·추가 인력' : '대타·추가 근무'}</h1>
      <p className="schedule-muted">현재 매장의 확정된 미래 근무를 대상으로 합니다. 직원의 수락은 점주 승인 대기이며, 최종 승인 후 근무가 바뀝니다. 모든 근무 날짜·시각은 한국시간입니다.</p>
      {error && <p role="alert" className="schedule-error">{error}</p>}
      {message && <p role="status" className="schedule-success">{message}</p>}
      {!!issues.length && <ul className="schedule-warning" aria-label="근무 조건 검증 내역">{issues.map((issue, index) => <li key={`${issue.code}-${index}`}>{issue.message || '근무 가능시간·상한·겹침 조건을 다시 확인해 주세요.'}</li>)}</ul>}
      {loading && <p role="status">서버 상태를 확인하고 있습니다...</p>}
      {!scope && !loading && <button type="button" className="schedule-button" onClick={() => setInitialRetry(value => value + 1)}>매장 상태 다시 확인</button>}
      {scope && <>
        <div className="shift-change-toolbar">
          <button type="button" className="schedule-button" disabled={blocked} onClick={refresh}>서버 상태 다시 조회</button>
          <button type="button" className="schedule-button" disabled={busy} onClick={() => navigate(owner ? '/owner/notification/home' : '/employee/notification')}>알림함</button>
          <button type="button" className="schedule-button" disabled={busy} onClick={() => navigate(owner ? '/owner/schedule/list' : '/employee/schedule/modifying')}>근무표·확정 근무 조회</button>
        </div>
        <section className="schedule-panel" aria-label="변경 요청 목록">
          <h2>변경 요청 목록</h2>
          {filterPlanId && <><p>선택한 근무표의 변경 요청을 조회합니다.</p><button type="button" className="schedule-button" disabled={blocked} onClick={() => setParams(selectedId ? { change: String(selectedId) } : {})}>모든 변경 요청 보기</button></>}
          {visibleItems === null || visibleItems === undefined ? <p>요청 목록을 아직 확인하지 못했습니다.</p> : visibleItems.length === 0 ? <p>등록된 변경 요청이 없습니다.</p> : <ul className="shift-change-list">{visibleItems.map(item => <li key={item.id}>
            <span className={`shift-change-badge${item.state === 'CANCELLED' ? ' shift-change-badge--cancelled' : ''}`}>{kindLabel(item.kind)} · {shiftChangeStateLabel(item.state)}</span>
            <p>{shiftRangeLabel(item)}</p><p>요청자 {item.requesterName}{item.kind === 'EXTRA' ? ` · 승인 ${item.approvedCount}/${item.headcount}명` : ''}</p>
            {item.myResponse && <p>내 응답: {shiftResponseLabel(item.myResponse.status)}</p>}
            <button type="button" className={`schedule-button${item.id === selectedId ? ' schedule-button--primary' : ''}`} disabled={blocked} onClick={() => openDetail(item.id)}>요청 {item.id} 상세 보기</button>
          </li>)}</ul>}
        </section>
        {createPending && <div className="schedule-warning"><p>결과 확인 중인 요청 등록이 있습니다. 사유와 근무 입력은 기기에 저장하지 않습니다.</p><button type="button" className="schedule-button" disabled={blocked} onClick={() => recover('create')}>요청 등록 결과 확인</button></div>}
        <section className="schedule-panel" aria-label="새 변경 요청">
          <h2>{owner ? '추가 인력 요청 등록' : '내 근무 대타 요청 등록'}</h2>
          <p className="schedule-muted">직접 선택한 근무로 등록합니다. 근무 시작 시각에 만료되며, 수락 후에도 점주 승인이 필요합니다.</p>
          {!context ? <p>확정 근무 목록을 확인하지 못했습니다. 서버 상태를 다시 조회해 주세요.</p> : eligible.length === 0 ? <p>지금 요청할 수 있는 확정 근무가 없습니다. 새 근무표에서 확정한 미래 근무만 지원합니다.</p> : <>
            <label>대상 확정 근무<select aria-label="대상 확정 근무" value={draft.shiftId} disabled={blocked} onChange={event => setDraft(previous => ({ ...previous, shiftId: event.target.value }))}>
              <option value="">근무를 선택해 주세요</option>{eligible.map(shift => <option key={shift.id} value={shift.id}>{shift.name} · {shiftRangeLabel(shift)}</option>)}
            </select></label>
            {selectedShift && <p>선택한 근무: {selectedShift.name} · {shiftRangeLabel(selectedShift)}</p>}
            {owner && <label>추가 필요 인원<input aria-label="추가 필요 인원" type="number" min="1" max="50" step="1" value={draft.headcount} disabled={blocked} onChange={event => setDraft(previous => ({ ...previous, headcount: event.target.value }))} /></label>}
            <label>요청 사유(선택)<textarea className="shift-change-note" aria-label="요청 사유" maxLength={500} value={draft.reason} disabled={blocked} onChange={event => setDraft(previous => ({ ...previous, reason: event.target.value }))} /></label>
            <button type="button" className="schedule-button schedule-button--primary" disabled={blocked || !selectedShift} onClick={create}>{owner ? '추가 인력 요청 등록' : '대타 요청 등록'}</button>
          </>}
        </section>
        {selectedId && !detail && !detailLoading && <section className="schedule-panel"><p>요청의 최신 상세 상태를 확인하지 못했습니다. 이전 상태로 처리할 수 없습니다.</p><button type="button" className="schedule-button" disabled={blocked} onClick={() => setReload(value => value + 1)}>선택한 요청 다시 조회</button></section>}
        {detailPending && <div className="schedule-warning"><p>이 요청에 결과 확인 중인 처리가 있습니다. 화면을 다시 열어도 자동 전송하지 않습니다.</p><button type="button" className="schedule-button" disabled={blocked} onClick={() => recover(`change:${selectedId}`)}>선택한 요청 처리 결과 확인</button></div>}
        {detail && <section ref={detailRegion} tabIndex={-1} style={{ scrollMarginTop: 76 }} className="schedule-panel shift-change-detail" aria-label="변경 요청 상세">
          <h2>{kindLabel(detail.kind)} {detail.id}</h2>
          <p className={`shift-change-badge${detail.state === 'CANCELLED' ? ' shift-change-badge--cancelled' : ''}`}>{shiftChangeStateLabel(detail.state)}</p>
          <div className="work-summary"><span>요청된 근무</span><strong>{shiftRangeLabel(detail)}</strong><p>요청자 {detail.requesterName}{detail.kind === 'EXTRA' ? ` · 승인 ${detail.approvedCount}/${detail.headcount}명` : ''}</p></div>
          {detail.reason && <p>사유: {detail.reason}</p>}
          {detail.kind === 'EXTRA' && ['CANCELLED', 'EXPIRED', 'STALE'].includes(detail.state) && detail.approvedCount > 0 && <p className="schedule-warning">이미 승인된 추가 근무는 유지됩니다. 남은 모집만 종료됐습니다.</p>}
          <p>내 응답: {shiftResponseLabel(detail.myResponse?.status)}</p>
          {detail.myResponse?.status === 'ACCEPTED' && <p className="schedule-warning">수락했으며 점주 승인 대기 중입니다. 아직 내 확정 근무에 반영되지 않았습니다.</p>}
          {detail.actions?.canRespond && <>
            <p className="schedule-warning">수락한 뒤 점주가 승인하면 내 근무표에 반영돼요.</p>
            <div className="action-pair decision-actions">
              <button type="button" className="schedule-button" disabled={blocked} onClick={() => mutate('respond', { decision: 'REJECT' })}>참여 거절</button>
              <button type="button" className="schedule-button schedule-button--primary" disabled={blocked} onClick={() => mutate('respond', { decision: 'ACCEPT' })}>수락하고 점주 승인 요청</button>
            </div>
          </>}
          {detail.actions?.canWithdraw && <button type="button" className="schedule-button" disabled={blocked} onClick={() => mutate('respond', { decision: 'WITHDRAW' })}>수락 철회</button>}
          {detail.myResponse && ['REJECTED', 'WITHDRAWN', 'DECLINED', 'CLOSED'].includes(detail.myResponse.status) && <p className="schedule-muted">이 요청에는 다시 수락할 수 없습니다. 필요하면 새 요청을 등록해 주세요.</p>}
          {owner && <><h3>직원 응답·최종 승인</h3><p className="schedule-muted">승인하면 실제 근무가 바뀝니다. 승인 시 가능시간·근무 겹침·주간 상한을 서버에서 다시 검사합니다.</p>
            {!detail.responses?.length && <p>직원 응답이 없습니다.</p>}
            <ul className="shift-change-list">{(detail.responses || []).map(response => <li key={response.memberId}><p>{response.name} · {shiftResponseLabel(response.status)}</p>
              <div className="action-pair decision-actions">
                {detail.actions?.canReview && response.canReject && <button type="button" className="schedule-button" disabled={blocked} onClick={() => mutate('review', { memberId: response.memberId, decision: 'REJECT' })}>{response.name} 승인 거절</button>}
                {detail.actions?.canReview && response.canApprove && <button type="button" className="schedule-button schedule-button--primary" disabled={blocked} onClick={() => mutate('review', { memberId: response.memberId, decision: 'APPROVE' })}>{response.name} 최종 승인</button>}
              </div></li>)}</ul></>}
          {detail.actions?.canCancel && <><label>취소 사유(선택)<textarea className="shift-change-note" aria-label="취소 사유" maxLength={500} value={cancelReason} disabled={blocked} onChange={event => setCancelReason(event.target.value)} /></label>
            <p className="schedule-muted">요청을 취소해도 이미 승인된 추가 근무는 유지됩니다.</p><button type="button" className="schedule-button" disabled={blocked} onClick={() => mutate('cancel', { reason: cancelReason.trim() })}>요청 취소</button></>}
          <h3>처리 내역</h3>
          {!detail.history?.length && <p>처리 내역이 없습니다.</p>}
          <ul className="shift-change-list">{(detail.history || []).map(entry => <li key={entry.id}><p>{historyLabel(entry.action)} · {entry.actorName || '서버'}</p>
            <p className="schedule-muted">{shiftInstantLabel(entry.createdAt)}</p>
            {entry.targetMemberId && <p>처리 대상: {detail.responses?.find(response => response.memberId === entry.targetMemberId)?.name || `직원 #${entry.targetMemberId}`}</p>}
            {entry.toResponseStatus && <p>{shiftResponseLabel(entry.toResponseStatus)}</p>}{entry.reason && <p>{entry.reason}</p>}
          </li>)}</ul>
        </section>}
      </>}
    </div>
  </>;
}
