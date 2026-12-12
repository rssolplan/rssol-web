import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Steps, RangeCalendar, Estimate } from './CreationSteps.jsx';
import useDesktop from '../../hooks/useDesktop.js';
import TopBar from '../../components/layout/header/TopBar.jsx';
import {
  getSchedulePlanScope, listSchedulePlans, getSchedulePlan, putPlanAvailability,
  generateSchedulePlan, saveSchedulePlanCandidate, schedulePlanClient, previewSchedulePlan,
} from '../../services/SchedulePlanService.js';
import { getActiveStoreSettings } from '../../services/StoreSettingService.js';
import { getSessionVersion } from '../../services/session.js';
import {
  validPlanDate, buildPlanAvailability, buildPlanSegments,
  weeklyHoursToMinutes, planDateTimeLabel, planConflictMessage,
} from '../../services/schedulePlanDraft.js';
import '../../styles/scheduleWorkspace.css';

const emptySegment = () => ({ startTime: '', endTime: '', requiredStaff: '' });
const statusText = value => ({ REQUESTED: '가능시간 제출 중', GENERATED: '배정안 검토 중', CONFIRMED: '확정됨' })[value] || '상태 확인 필요';
const shiftStatusText = value => ({ SCHEDULED: '예정', SWAPPED: '대타 변경', CANCELED: '취소됨', LATE: '지각' })[value] || '상태 확인 필요';
const assignmentsFor = plan => (plan.seats || []).map(seat => {
  const assignment = plan.candidate?.assignments?.find(item => item.seatId === seat.seatId);
  return { seatId: seat.seatId, memberId: assignment?.memberId ?? null, fixed: assignment?.fixed === true };
});
const editorFor = plan => ({
  blocks: (plan.myAvailability?.blocks || []).map(block => ({ ...block })),
  assignments: assignmentsFor(plan),
  capMode: plan.policy?.commonWeeklyCapMinutes == null && plan.policy ? 'individual' : 'common',
  commonCap: plan.policy?.commonWeeklyCapMinutes == null ? '' : String(plan.policy.commonWeeklyCapMinutes / 60),
  perCap: Object.fromEntries((plan.roster || []).map(member => [member.memberId,
    plan.policy?.weeklyCapMinutesByMember?.[member.memberId] == null ? '' : String(plan.policy.weeklyCapMinutesByMember[member.memberId] / 60)])),
});

function Issues({ items, seats = [], roster = [] }) {
  if (!items?.length) return null;
  return <div className="schedule-warning" aria-label="배정 검증 내역"><ul>
    {items.map((issue, index) => { const seat = seats.find(item => item.seatId === issue.seatId); const member = roster.find(item => item.memberId === issue.memberId); return <li key={`${issue.code}-${issue.seatId || index}-${index}`}>
      {seat && `${planDateTimeLabel(seat.startDatetime)} ~ ${planDateTimeLabel(seat.endDatetime)} · `}{member && `${member.name} · `}{issue.message || '배정 내용을 다시 확인해 주세요.'}
    </li>; })}
  </ul></div>;
}

export default function ScheduleWorkspace({ creationScreen = false, calendarState } = {}) {
  const desktop = useDesktop();
  const startedWide = useRef(desktop);
  const initialDate = desktop && validPlanDate(calendarState?.calendarDate) ? calendarState.calendarDate : '';
  const [stage, setStage] = useState(1);
  const [estimate, setEstimate] = useState(null);
  const [previewCap, setPreviewCap] = useState('');
  const createPage = useRef(null);
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const selectedId = Number(params.get('plan')) || null;
  const [scope, setScope] = useState(null), [plans, setPlans] = useState([]), [plan, setPlan] = useState(null);
  const [listReady, setListReady] = useState(false);
  const [editor, setEditor] = useState(null), [loading, setLoading] = useState(true), [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(''), [error, setError] = useState(''), [errorIssues, setErrorIssues] = useState([]);
  const [initialRetry, setInitialRetry] = useState(0), [reload, setReload] = useState(0);
  const [newOpen, setNewOpen] = useState(false), [startDate, setStartDate] = useState(initialDate), [endDate, setEndDate] = useState(initialDate);
  const [segments, setSegments] = useState([emptySegment()]);
  const [acceptShortages, setAcceptShortages] = useState(false), [visibleSeats, setVisibleSeats] = useState(100);
  const [createPending, setCreatePending] = useState(false), [confirmPending, setConfirmPending] = useState(false);
  const mounted = useRef(false), locked = useRef(false), generation = useRef(0), scopeRef = useRef(null), selectedRef = useRef(selectedId);
  const paramsRef = useRef(setParams); paramsRef.current = setParams;
  selectedRef.current = selectedId;
  const owner = scope?.position === 'OWNER';

  const applyPlan = useCallback(next => {
    setPlan(next); setEditor(editorFor(next)); setAcceptShortages(false); setVisibleSeats(100); setErrorIssues([]);
  }, []);
  const resetScope = useCallback(() => {
    scopeRef.current = null; generation.current += 1;
    setScope(null); setPlans([]); setListReady(false); setPlan(null); setEditor(null);
    setStage(1); setEstimate(null); setPreviewCap('');
    setNewOpen(false); setStartDate(''); setEndDate(''); setSegments([emptySegment()]);
    setCreatePending(false); setConfirmPending(false); setAcceptShortages(false);
    paramsRef.current({}, { replace: true });
  }, []);
  useEffect(() => {
    mounted.current = true;
    let cancelled = false;
    const version = getSessionVersion();
    const valid = () => !cancelled && mounted.current && version === getSessionVersion();
    setLoading(true); setError('');
    void (async () => {
      try {
        const current = await getSchedulePlanScope();
        if (!valid()) return;
        scopeRef.current = { ...current, version }; setScope(current);
        const items = await listSchedulePlans();
        if (!valid()) return;
        if (!Array.isArray(items)) throw new Error('근무표 요청 목록을 확인할 수 없습니다.');
        if (items.some(item => item.storeId !== current.storeId)) {
          resetScope();
          throw new Error('활성 매장이 변경됐습니다. 매장 상태를 다시 확인해 주세요.');
        }
        setPlans(items); setListReady(true); setNewOpen(current.position === 'OWNER' && items.length === 0 && !startedWide.current);
        if (current.position === 'OWNER') {
          try {
            const recovered = await schedulePlanClient.recover(current, 'create', null, valid);
            if (!valid()) return;
            setCreatePending(Boolean(schedulePlanClient.pending(current, 'create', null)));
            if (recovered && creationScreen) { navigate('/owner/schedule/list?plan=' + recovered.id, {replace:true}); return; }
            if (recovered) { paramsRef.current({ plan: String(recovered.id) }, { replace: true }); setMessage('이전 요청 등록 결과를 서버에서 복구했습니다.'); }
          } catch (failure) { if (valid()) { setError(failure.message); setCreatePending(true); } }
          try {
            const settings = await getActiveStoreSettings(current.storeId);
            if (!valid()) return;
            const source = settings?.useSegments && settings.segments?.length ? settings.segments
              : settings?.openTime && settings?.closeTime ? [{ startTime: settings.openTime, endTime: settings.closeTime }] : [];
            if (source.length) setSegments((creationScreen ? source.slice(0, 1) : source).map(item => ({ startTime: item.startTime, endTime: item.endTime, requiredStaff: '' })));
          } catch { /* Explicit manual time entry remains available if settings are absent. */ }
        }
      } catch (failure) { if (valid()) setError(planConflictMessage(failure)); }
      finally { if (valid()) setLoading(false); }
    })();
    return () => { cancelled = true; mounted.current = false; generation.current += 1; };
  }, [initialRetry, resetScope, creationScreen]);

  useEffect(() => {
    if (!scope || !selectedId) { setPlan(null); setEditor(null); return; }
    const current = scopeRef.current, token = ++generation.current;
    const valid = () => mounted.current && scopeRef.current === current && current.version === getSessionVersion() && token === generation.current && selectedRef.current === selectedId;
    setLoading(true); setError(''); setPlan(null); setEditor(null); setConfirmPending(false);
    void (async () => {
      try {
        const detail = await getSchedulePlan(selectedId);
        if (!valid()) return;
        if (detail.id !== selectedId || detail.storeId !== scope.storeId) throw new Error('현재 매장의 근무표 요청을 확인해 주세요.');
        applyPlan(detail);
        if (scope.position === 'OWNER') {
          const recovered = await schedulePlanClient.recover(scope, 'confirm', selectedId, valid);
          if (!valid()) return;
          setConfirmPending(Boolean(schedulePlanClient.pending(scope, 'confirm', selectedId)));
          if (recovered) {
            setPlan(previous => previous ? { ...previous, status: 'CONFIRMED', confirmation: recovered } : previous);
            setMessage('이전 확정 결과를 서버에서 복구했습니다.');
            const refreshed = await getSchedulePlan(selectedId);
            if (!valid()) return;
            applyPlan(refreshed); setMessage('이전 확정 결과를 서버에서 복구했습니다.');
          }
        }
      } catch (failure) { if (valid()) setError(planConflictMessage(failure)); }
      finally { if (valid()) setLoading(false); }
    })();
    return () => { generation.current += 1; };
  }, [scope, selectedId, reload, applyPlan]);

  const run = async (action, operation) => {
    if (locked.current || !scopeRef.current) return;
    const current = scopeRef.current, selected = selectedId;
    const valid = () => mounted.current && scopeRef.current === current && current.version === getSessionVersion() && (operation === 'create' || selectedRef.current === selected);
    if (!valid()) return;
    if (navigator.onLine === false) { setError('연결 후 다시 눌러 주세요. 요청을 자동 전송하지 않습니다.'); return; }
    locked.current = true; setBusy(true); setError(''); setMessage(''); setErrorIssues([]);
    try { await action(valid); }
    catch (failure) {
      if (valid()) { createPage.current?.scrollTo(0, 0); setError(planConflictMessage(failure)); setErrorIssues(failure.response?.data?.issues || []); }
    } finally {
      locked.current = false;
      if (mounted.current && current.version === getSessionVersion()) {
        setBusy(false);
        if (valid()) {
          try { setCreatePending(Boolean(schedulePlanClient.pending(current, 'create', null))); setConfirmPending(Boolean(selected && schedulePlanClient.pending(current, 'confirm', selected))); }
          catch (failure) { setError(failure.message); }
        }
      }
    }
  };
  const refreshList = async valid => {
    try {
      const items = await listSchedulePlans();
      if (!valid()) return;
      if (!Array.isArray(items) || items.some(item => item.storeId !== scope.storeId)) {
        resetScope();
        setError('활성 매장이 변경됐습니다. 매장 상태를 다시 확인해 주세요.'); return;
      }
      setPlans(items); setListReady(true);
    }
    catch { if (valid()) setError('요청 목록을 갱신하지 못했습니다. 선택한 요청의 상세 결과를 확인하고 다시 불러와 주세요.'); }
  };
  const duration = () => {
    if (!validPlanDate(startDate) || !validPlanDate(endDate) || endDate < startDate) throw new Error('요청 시작일과 종료일을 확인해 주세요.');
    const days = (Date.parse(`${endDate}T00:00:00Z`) - Date.parse(`${startDate}T00:00:00Z`)) / 86400000 + 1;
    if (days > 31) throw new Error('요청 기간은 1~31일로 입력해 주세요.');
    return days;
  };
  const requestBody = () => {
    const days = duration();
    const slots = buildPlanSegments(segments);
    if (days * slots.reduce((total, row) => total + row.requiredStaff, 0) > 2000)
      throw new Error('전체 배정 건수가 2,000건을 넘어요. 기간이나 인원을 줄여 주세요.');
    return { expectedStoreId: scope.storeId, startDate, endDate, segments: slots };
  };
  const goTo = next => {
    setError(''); setErrorIssues([]); setStage(next);
    if (next !== 3) setEstimate(null);
    createPage.current?.scrollTo(0, 0);
  };
  const preview = (variant = 0) => run(async valid => {
    const body = { ...requestBody(), variant,
      commonWeeklyCapMinutes: previewCap === '' ? null : weeklyHoursToMinutes(previewCap) };
    let result;
    try {
      result = await previewSchedulePlan(body);
    } catch (failure) {
      // The web client can roll out before the preview endpoint. Never send a write on fallback.
      if (!valid()) return;
      if (![404, 405].includes(failure.response?.status)) throw failure;
      setEstimate(null);
      goTo(3);
      return;
    }
    if (!valid()) return;
    if (result?.storeId !== scope.storeId || result.startDate !== startDate || result.endDate !== endDate ||
        !Array.isArray(result.seats) || !Array.isArray(result.roster) || !Array.isArray(result.candidate?.assignments))
      throw new Error('현재 매장과 기간에 맞는 배정 결과를 확인할 수 없어요.');
    setEstimate({ ...result, variant }); goTo(3);
  });
  const createPlan = () => run(async valid => {
    const body = requestBody();
    const result = await schedulePlanClient.submit(scope, 'create', null, body, valid);
    if (!valid()) return;
    setNewOpen(false); setStartDate(''); setEndDate('');
    if (creationScreen) { navigate('/owner/schedule/list?plan=' + result.id, { replace: true }); return; }
    setParams({ plan: String(result.id) });
    setMessage('가능시간 요청을 등록했습니다. 직원은 근무표 메뉴에서 요청을 확인할 수 있습니다.'); await refreshList(valid);
  }, 'create');
  const recoverCreate = () => run(async valid => {
    const result = await schedulePlanClient.recover(scope, 'create', null, valid);
    if (!valid()) return;
    if (result && creationScreen) { navigate('/owner/schedule/list?plan=' + result.id, { replace: true }); return; }
    if (result) { setParams({ plan: String(result.id) }); setMessage('요청 등록 결과를 복구했습니다.'); await refreshList(valid); }
    else setMessage('아직 완료된 요청이 없습니다. 이전과 같은 입력으로 직접 등록을 다시 눌러 주세요.');
  }, 'create');
  const submitAvailability = () => run(async valid => {
    const result = await putPlanAvailability(plan.id, { expectedRevision: plan.myAvailability?.revision || 0, blocks: buildPlanAvailability(editor.blocks) });
    if (!valid()) return;
    applyPlan(result); setMessage('가능시간 제출을 확인했습니다. 점주가 확정하기 전까지 근무표는 바뀌지 않습니다.'); await refreshList(valid);
  });
  const generate = () => run(async valid => {
    const policy = editor.capMode === 'common'
      ? { commonWeeklyCapMinutes: weeklyHoursToMinutes(editor.commonCap), weeklyCapMinutesByMember: {} }
      : { commonWeeklyCapMinutes: null, weeklyCapMinutesByMember: Object.fromEntries(plan.roster.map(member => [member.memberId, weeklyHoursToMinutes(editor.perCap[member.memberId])])) };
    const result = await generateSchedulePlan(plan.id, { expectedRevision: plan.revision, policy,
      fixedAssignments: editor.assignments.filter(item => item.fixed) });
    if (!valid()) return;
    applyPlan(result); setMessage('배정안을 생성했습니다. 부족 인원과 검증 내역을 확인해 주세요.'); await refreshList(valid);
  });
  const saveCandidate = () => run(async valid => {
    const result = await saveSchedulePlanCandidate(plan.id, { expectedRevision: plan.revision, assignments: editor.assignments });
    if (!valid()) return;
    applyPlan(result); setMessage('수동 배정안을 저장하고 조건을 다시 확인했습니다.'); await refreshList(valid);
  });
  const confirm = () => run(async valid => {
    const receipt = await schedulePlanClient.submit(scope, 'confirm', plan.id, { expectedRevision: plan.revision, acceptShortages }, valid);
    if (!valid()) return;
    setPlan(previous => ({ ...previous, status: 'CONFIRMED', confirmation: receipt }));
    setMessage('근무표 확정을 확인했습니다. 아래 서버의 확정 상태와 배정 내역을 확인해 주세요.');
    try { const result = await getSchedulePlan(plan.id); if (valid()) applyPlan(result); }
    catch { if (valid()) setError('확정 완료는 확인했습니다. 상세 상태를 다시 불러오지 못했으므로 서버 상태 다시 불러오기로 확인해 주세요.'); }
    if (valid()) await refreshList(valid);
  });
  const recoverConfirm = () => run(async valid => {
    const result = await schedulePlanClient.recover(scope, 'confirm', plan.id, valid);
    if (!valid()) return;
    if (result) {
      setPlan(previous => ({ ...previous, status: 'CONFIRMED', confirmation: result })); setMessage('근무표 확정 결과를 복구했습니다.');
      try { const detail = await getSchedulePlan(plan.id); if (valid()) applyPlan(detail); }
      catch { if (valid()) setError('확정 완료는 확인했습니다. 상세 상태를 다시 불러와 주세요.'); }
      if (valid()) await refreshList(valid);
    }
    else setMessage('아직 확정 결과가 없습니다. 이전과 같은 입력으로 직접 확정을 다시 눌러 주세요.');
  });
  const refreshMyConfirmedShifts = () => run(async valid => {
    setPlan(previous => ({ ...previous, myConfirmedShifts: null }));
    const detail = await getSchedulePlan(plan.id);
    if (!valid()) return;
    applyPlan(detail); setMessage('확정된 내 근무 목록을 서버에서 다시 확인했습니다.');
  });
  const editAssignment = (index, memberId, fixed) => setEditor(previous => ({ ...previous, assignments: previous.assignments.map((item, at) => at === index
    ? { ...item, memberId, fixed: memberId != null && fixed } : item) }));
  const updateBlock = (index, field, value) => setEditor(previous => ({ ...previous, blocks: previous.blocks.map((block, at) => at === index ? { ...block, [field]: value } : block) }));
  const dirty = Boolean(plan && editor && JSON.stringify(editor.assignments) !== JSON.stringify(assignmentsFor(plan)));
  const closed = plan?.status === 'CONFIRMED';
  const frozen = busy || loading || closed || plan?.rosterChanged;
  const mySubmission = plan?.myAvailability;
  const showMyAvailability = scope?.position === 'STAFF' || Boolean(plan?.roster?.some(member => member.memberId === plan.myMemberId));
  const candidate = plan?.candidate;
  const myConfirmedShifts = Array.isArray(plan?.myConfirmedShifts) ? plan.myConfirmedShifts : null;

  if (creationScreen) {
    const blocked = busy || loading || !owner || !listReady;
    const update = (index, key, value) => setSegments(rows => rows.map((row,i) => i === index ? { ...row, [key]:value } : row));
    const advance = () => {
      if (blocked) return;
      if (stage === 3 || !desktop) return createPlan();
      if (stage === 2) return preview();
      try { duration(); goTo(2); } catch (failure) { setError(failure.message); }
    };
    const back = () => {
      if (busy) return;
      if (stage > 1 && (desktop || stage === 3)) goTo(stage - 1);
      else navigate('/owner/calendar', { state: calendarState });
    };
    return <div className="create-page" ref={createPage}><TopBar title="근무표" onBack={back} />
      <form className="create-form" data-stage={stage} noValidate onSubmit={event => { event.preventDefault(); advance(); }}>
        <h1>시간표 생성</h1>
        <Steps labels={['적용일자', '근무 시간대', '미리보기']} stage={stage === 1 && !desktop && startDate && endDate ? 2 : stage} />
        {loading && <p role="status">매장 설정을 확인하고 있어요.</p>}
        {error && <p role="alert" className="ui-notice">{error}</p>}
        {message && <p role="status">{message}</p>}
        {!listReady && !loading && <button type="button" className="secondary-action" onClick={() => setInitialRetry(value => value+1)}>매장 상태 다시 확인</button>}
        {createPending && <button type="button" className="secondary-action" disabled={busy} onClick={recoverCreate}>요청 등록 결과 확인</button>}
        <Issues items={errorIssues}/>
        <fieldset className="creation-dates" disabled={blocked}><legend>적용일자</legend>
          <RangeCalendar start={startDate} end={endDate} onChange={(start,end)=>{ setStartDate(start); setEndDate(end); }} />
          <div>
          <label>시작일<input type="date" aria-label="요청 시작일" value={startDate} required onChange={e=>setStartDate(e.target.value)}/></label>
          <label>종료일<input type="date" aria-label="요청 종료일" min={startDate} value={endDate} required onChange={e=>setEndDate(e.target.value)}/></label>
          </div>
        </fieldset>
        <fieldset className="creation-slots" disabled={blocked}><legend>근무 시간대</legend>
          <p className="desktop-step">{startDate} – {endDate}</p>
          <div className="slot-head"><span>시작 · 종료</span><span>필요 인원</span></div>
          {segments.map((row,i) => <div className="slot-row" key={i}>
            <div className="slot-time"><input type="time" aria-label={`시간대 ${i+1} 시작`} value={row.startTime} required onChange={e=>update(i,'startTime',e.target.value)}/><span>–</span>
              <input type="time" aria-label={`시간대 ${i+1} 종료`} value={row.endTime} required onChange={e=>update(i,'endTime',e.target.value)}/></div>
            <input type="number" aria-label={`시간대 ${i+1} 필요 인원`} min="0" max="50" step="1" placeholder="인원 입력" required value={row.requiredStaff} onChange={e=>update(i,'requiredStaff',e.target.value)}/>
            <button type="button" className="desktop-step remove-slot" disabled={segments.length===1} aria-label={`시간대 ${i+1} 삭제`} onClick={()=>setSegments(rows=>rows.filter((_,at)=>at!==i))}>−</button>
          </div>)}
          <div className="action-pair">
            {segments.length > 1 && <button type="button" className="secondary-action mobile-step" onClick={() => setSegments(rows => rows.length > 1 ? rows.slice(0,-1) : rows)}>− 마지막 시간대 삭제</button>}
            <button type="button" className="secondary-action" disabled={segments.length >= 8} onClick={() => setSegments(rows => rows.length < 8 ? [...rows,emptySegment()] : rows)}>＋ 시간대 추가</button>
          </div>
          <p className="ui-hint">종료가 시작보다 이르면 다음 날 근무로 처리해요.</p>
          <label className="preview-cap">미리보기용 주간 상한 (선택)
            <input type="number" placeholder="제한 없음 · 시간 단위" value={previewCap} min="0" max="168" step="any" onChange={e=>setPreviewCap(e.target.value)}/>
          </label>
          <button type="button" className="secondary-action mobile-step" disabled={blocked} onClick={()=>preview()}>배정 미리보기</button>
        </fieldset>
        {stage === 3 && !estimate && <section className="plan-estimate">
          <h2>가능시간 요청 확인</h2>
          <p className="ui-notice">현재 서버에서 예상 배정을 볼 수 없어요. 입력 내용을 확인한 뒤 직원에게 가능시간을 요청할 수 있어요.</p>
          <p>{startDate} – {endDate}</p>
          <ul>{segments.map(({startTime, endTime, requiredStaff}, i) => <li key={i}>
            {startTime.slice(0,5)} – {endTime < startTime ? '익일 ' : ''}{endTime.slice(0,5)} · {requiredStaff}명
          </li>)}</ul>
          <button type="button" className="secondary-action" disabled={blocked} onClick={()=>preview()}>미리보기 다시 시도</button>
        </section>}
        {estimate && <Estimate result={estimate} busy={blocked} reroll={()=>preview((estimate.variant+1)%Math.min(200,estimate.roster.length))}/>}
        <div className="create-submit">
          <p className={stage===3?'':'mobile-step'}>직원에게 가능시간을 요청해요. 배정안을 검토한 뒤 근무표를 확정할 수 있어요.</p>
          <div>
            {stage>1 && <button type="button" className={'secondary-action '+(stage===2?'desktop-step':'')} onClick={back} disabled={busy}>이전</button>}
            {stage<3 && <button type="submit" className="primary-action desktop-step" disabled={blocked}>{stage===1?'다음':busy?'배정 중…':'배정 미리보기'}</button>}
            <button type="submit" className={'primary-action '+(stage===3?'':'mobile-step')} disabled={blocked}>{busy ? "요청 중…" : stage===3 ? "가능시간 요청 등록" : "시간표 생성"}</button>
          </div>
        </div>
      </form></div>;
  }

  return <>
    <TopBar title="근무표" onBack={() => navigate(owner ? '/owner' : '/employee')} />
    <div className="schedule-workspace">
      <h1>{plan ? owner ? closed ? '확정된 근무표' : candidate ? '배정안 검토' : '가능시간 제출 현황' : closed ? '확정된 내 근무' : '가능시간 제출' : owner ? '근무표 요청' : '내 근무표'}</h1>
      <p className="schedule-muted">현재 매장의 서버 기록을 조회합니다. 생성된 배정안과 확정된 근무표를 구분해서 확인해 주세요.</p>
      {error && <p role="alert" className="schedule-error">{error}</p>}
      {message && <p role="status" className="schedule-success">{message}</p>}
      <Issues items={errorIssues} seats={plan?.seats} roster={plan?.roster} />
      {loading && <p role="status">서버 상태를 확인하고 있습니다...</p>}
      {!listReady && !loading && <button type="button" className="schedule-button" onClick={() => setInitialRetry(value => value + 1)}>매장 상태 다시 확인</button>}
      {scope && <section className="schedule-panel" aria-label="근무표 요청 목록">
        {plans.length > 0 && <div className="work-summary">
          <span>{selectedId && plan ? '선택한 요청' : '최근 요청'}</span>
          <strong>{(plan || plans[0]).startDate} – {(plan || plans[0]).endDate}</strong>
          <small>{statusText((plan || plans[0]).status)}</small>
        </div>}
        <h2>근무표 요청 목록</h2>
        {!plans.length && !loading && listReady && <p>등록된 근무표 요청이 없습니다.</p>}
        {plans.map(item => <button key={item.id} type="button" className={`schedule-button${item.id === selectedId ? ' schedule-button--primary' : ''}`}
          disabled={busy || loading} onClick={() => { setParams({ plan: String(item.id) }); setMessage(''); }}>
          {item.startDate} ~ {item.endDate} · {statusText(item.status)}{!owner ? item.submitted ? ' · 제출 완료' : ' · 미제출' : ''}
        </button>)}
        <div>
          <button type="button" className="schedule-button" disabled={busy || loading} onClick={() => run(async valid => { await refreshList(valid); if (valid()) setReload(value => value + 1); })}>서버 상태 다시 불러오기</button>
          {owner && <button type="button" className="schedule-button" disabled={busy || loading} onClick={() => desktop && !newOpen ? navigate('/owner/schedule/add') : setNewOpen(value => !value)}>{newOpen ? '새 요청 닫기' : '새 가능시간 요청'}</button>}
        </div>
      </section>}
      {owner && createPending && <div className="schedule-warning"><p>결과 확인 중인 요청 등록이 있습니다. 입력 내용은 기기에 보관하지 않습니다.</p>
        <button type="button" className="schedule-button" disabled={busy || loading} onClick={recoverCreate}>요청 등록 결과 확인</button></div>}
      {owner && newOpen && <section className="schedule-panel" aria-label="새 근무표 요청">
        <h2>새 가능시간 요청</h2>
        <div className="schedule-fields">
          <label>요청 시작일<input aria-label="요청 시작일" type="date" value={startDate} disabled={busy || loading} onChange={event => setStartDate(event.target.value)} /></label>
          <label>요청 종료일<input aria-label="요청 종료일" type="date" value={endDate} disabled={busy || loading} onChange={event => setEndDate(event.target.value)} /></label>
        </div>
        <p className="schedule-muted">1~31일의 각 날짜에 같은 시간대를 적용합니다. 종료 시각이 시작보다 이르면 다음 날에 종료합니다. 매장 설정 시각은 초깃값이며 필요 인원은 직접 입력해 주세요. 0명인 시간대에는 배정하지 않습니다.</p>
        {segments.map((segment, index) => <div key={index} className="schedule-fields">
          <label>시간대 {index + 1} 시작<input aria-label={`시간대 ${index + 1} 시작`} type="time" step="60" value={segment.startTime} disabled={busy || loading}
            onChange={event => setSegments(previous => previous.map((item, at) => at === index ? { ...item, startTime: event.target.value } : item))} /></label>
          <label>시간대 {index + 1} 종료<input aria-label={`시간대 ${index + 1} 종료`} type="time" step="60" value={segment.endTime} disabled={busy || loading}
            onChange={event => setSegments(previous => previous.map((item, at) => at === index ? { ...item, endTime: event.target.value } : item))} /></label>
          <label>시간대 {index + 1} 필요 인원<input aria-label={`시간대 ${index + 1} 필요 인원`} type="number" min="0" max="50" step="1" value={segment.requiredStaff} disabled={busy || loading}
            onChange={event => setSegments(previous => previous.map((item, at) => at === index ? { ...item, requiredStaff: event.target.value } : item))} /></label>
          <button type="button" className="schedule-button" disabled={busy || loading} onClick={() => setSegments(previous => previous.filter((_, at) => at !== index))}>시간대 {index + 1} 삭제</button>
        </div>)}
        <button type="button" className="schedule-button" disabled={busy || loading} onClick={() => setSegments(previous => [...previous, emptySegment()])}>시간대 추가</button>
        <button type="button" className="schedule-button schedule-button--primary" disabled={busy || loading} onClick={createPlan}>요청 등록</button>
      </section>}
      {plan && editor && <>
        <section className="schedule-panel" aria-label="선택한 근무표 요청">
          <h2>{plan.startDate} ~ {plan.endDate}</h2>
          {owner ? <Steps labels={['가능시간 제출','배정안 검토','확정']} stage={closed?3:candidate?2:1}/> : <p>{statusText(plan.status)}</p>}
          {owner && closed && <button className="schedule-button schedule-button--primary" onClick={()=>navigate('/owner/calendar',{state:{calendarDate:plan.startDate,calendarMode:'2',refresh:true}})}>캘린더에서 보기</button>}
          {plan.rosterChanged && <p className="schedule-error">요청 이후 직원 구성이 바뀌었습니다. 현재 직원 명단으로 새 요청을 등록해 주세요.</p>}
          {plan.contextChanged && !closed && <p className="schedule-warning">직원 정보나 기존 근무가 변경됐습니다. 서버 상태를 다시 확인하고 새 배정안을 생성해 주세요.</p>}
          {closed && <p className="schedule-success">확정된 근무표입니다. 확정된 요청을 다시 저장하지 않습니다.</p>}
          {owner && <>
            <h3>직원 제출 현황</h3>
            <ul>{plan.roster.map(member => { const submission = plan.submissions.find(item => item.memberId === member.memberId); return <li key={member.memberId}>
              {member.name} · {submission?.submitted ? submission.blocks.length ? `제출 완료 (${submission.blocks.length}구간)` : '제출 완료 (가능시간 없음)' : '미제출'}
              {submission?.submitted && submission.blocks.length > 0 && <details><summary>제출한 가능시간 보기</summary><ul>{submission.blocks.map((block, index) => <li key={index}>{planDateTimeLabel(block.startDatetime)} ~ {planDateTimeLabel(block.endDatetime)}</li>)}</ul></details>}
            </li>; })}</ul>
          </>}
        </section>
        {!owner && closed && <section className="schedule-panel" aria-label="확정된 내 근무">
          <h2>확정된 내 근무</h2>
          <p className="schedule-muted">서버에 저장된 본인의 실제 확정 근무 구간입니다. 같은 날의 여러 구간과 다음 날에 끝나는 근무도 각각 표시합니다.</p>
          {myConfirmedShifts ? myConfirmedShifts.length ? <ul>
            {myConfirmedShifts.map(shift => <li key={shift.id}>{planDateTimeLabel(shift.startDatetime)} ~ {planDateTimeLabel(shift.endDatetime)} · {shiftStatusText(shift.shiftStatus)}</li>)}
          </ul> : <p>이 요청에서 확정된 내 근무가 없습니다.</p>
            : <p role={busy ? 'status' : 'alert'}>{busy ? '확정된 내 근무를 다시 조회하고 있습니다...' : '확정된 내 근무 목록을 확인하지 못했습니다. 서버 기록을 다시 조회해 주세요.'}</p>}
          <button type="button" className="schedule-button" disabled={busy || loading} onClick={refreshMyConfirmedShifts}>확정 근무 다시 조회</button>
          <button type="button" className="schedule-button" disabled={busy || loading} onClick={() => navigate(`/employee/shift-changes?plan=${plan.id}`)}>대타 요청·추가 근무 수락</button>
        </section>}
        {showMyAvailability && <section className="schedule-panel" aria-label="내 가능시간 제출">
          <h2>내 가능시간 제출</h2>
          <p>{mySubmission?.submitted ? mySubmission.blocks.length ? '제출 완료' : '제출 완료 · 가능한 시간 없음' : '아직 제출하지 않았습니다.'}</p>
          <p className="schedule-muted">실제로 가능한 날짜·시각 구간만 입력해 주세요. 떨어진 구간은 각각 추가하고, 자정을 넘으면 종료 날짜를 다음 날로 입력하세요. 빈 목록으로 제출하면 가능한 시간이 없다는 뜻입니다.</p>
          {editor.blocks.map((block, index) => <div key={index} className="schedule-fields">
            <label>가능시간 {index + 1} 시작<input aria-label={`가능시간 ${index + 1} 시작`} type="datetime-local" step="60" value={block.startDatetime} disabled={frozen}
              onChange={event => updateBlock(index, 'startDatetime', event.target.value)} /></label>
            <label>가능시간 {index + 1} 종료<input aria-label={`가능시간 ${index + 1} 종료`} type="datetime-local" step="60" value={block.endDatetime} disabled={frozen}
              onChange={event => updateBlock(index, 'endDatetime', event.target.value)} /></label>
            <button type="button" className="schedule-button" disabled={frozen} onClick={() => setEditor(previous => ({ ...previous, blocks: previous.blocks.filter((_, at) => at !== index) }))}>가능시간 {index + 1} 삭제</button>
          </div>)}
          <button type="button" className="schedule-button" disabled={frozen} onClick={() => setEditor(previous => ({ ...previous, blocks: [...previous.blocks, { startDatetime: '', endDatetime: '' }] }))}>가능시간 구간 추가</button>
          <button type="button" className="schedule-button schedule-button--primary" disabled={frozen} onClick={submitAvailability}>{editor.blocks.length ? '가능시간 제출' : '가능시간 없음으로 제출'}</button>
        </section>}
        {owner && <section className="schedule-panel" aria-label="배정안 생성 및 검토">
          <h2>{closed ? '확정 당시 배정안' : '배정안 생성·검토'}</h2>
          {closed && <><p className="schedule-warning">아래 배정안은 최초 확정 당시 기록입니다. 이후 승인된 대타·추가 근무는 변경 요청 내역에서 확인해 주세요.</p><button type="button" className="schedule-button" disabled={busy || loading} onClick={() => navigate(`/owner/shift-changes?plan=${plan.id}`)}>이 근무표의 변경 요청·처리 내역</button></>}
          <p>가능시간과 주간 근무 상한은 필수입니다. 부족 인원은 경고를 확인한 뒤 확정할 수 있습니다. 총 배정시간, 야간 배정시간 순으로 편중을 줄입니다.</p>
          <p className="schedule-muted">주간 상한은 이 매장의 월요일~일요일 예정 근무시간 합계이며 휴게 차감 전입니다. 기존 확정 근무도 함께 검사합니다. 야간 구간은 22:00~다음 날 06:00입니다.</p>
          <p className="schedule-muted">상한을 0시간으로 입력한 직원은 배정하지 않습니다. 상한의 기본 숫자는 정해 두지 않았습니다.</p>
          <label>주간 상한 입력 방식<select aria-label="주간 상한 입력 방식" value={editor.capMode} disabled={frozen} onChange={event => setEditor(previous => ({ ...previous, capMode: event.target.value }))}>
            <option value="common">모든 직원에게 같은 상한</option><option value="individual">직원별 상한</option>
          </select></label>
          {editor.capMode === 'common' ? <label>공통 주간 상한(시간)<input aria-label="공통 주간 상한(시간)" type="number" min="0" max="168" step="0.5" value={editor.commonCap} disabled={frozen} onChange={event => setEditor(previous => ({ ...previous, commonCap: event.target.value }))} /></label>
            : <div className="schedule-fields">{plan.roster.map(member => <label key={member.memberId}>{member.name} 주간 상한(시간)<input aria-label={`${member.name} 주간 상한(시간)`} type="number" min="0" max="168" step="0.5" value={editor.perCap[member.memberId] || ''} disabled={frozen}
              onChange={event => setEditor(previous => ({ ...previous, perCap: { ...previous.perCap, [member.memberId]: event.target.value } }))} /></label>)}</div>}
          <p className="schedule-muted">고정 배정은 직원과 고정 체크를 선택한 뒤 생성해 주세요. 고정도 가능시간·상한·겹침 검사를 통과해야 합니다. 고정하지 않은 배정은 자동 생성 때 다시 배정합니다.</p>
          <button type="button" className="schedule-button schedule-button--primary" disabled={frozen} onClick={generate}>{candidate ? '배정안 다시 생성' : '배정안 생성'}</button>
          {candidate && <>
            <p>{candidate.shortageCount ? `필요 인원 중 ${candidate.shortageCount}개 배정이 비어 있습니다.` : '모든 필요 인원에 배정했습니다.'}</p>
            {!candidate.hardValid && <p className="schedule-error">필수 조건을 통과하지 못한 배정안은 확정할 수 없습니다.</p>}
            {/LIMIT/.test(candidate.searchStatus || '') && <p className="schedule-warning">탐색 한도에 도달했습니다. 미배정과 검증 내역을 확인하고 수동으로 조정할 수 있습니다.</p>}
            <Issues items={candidate.issues} seats={plan.seats} roster={plan.roster} />
            <div className="schedule-table-wrap"><table><caption>직원별 이번 배정시간</caption><thead><tr><th>직원</th><th>이번 배정 전체</th><th>이번 배정 야간</th></tr></thead><tbody>
              {(candidate.metrics || []).map(metric => <tr key={metric.memberId}><td>{plan.roster.find(member => member.memberId === metric.memberId)?.name || '직원'}</td><td>{metric.totalMinutes / 60}시간</td><td>{metric.nightMinutes / 60}시간</td></tr>)}
            </tbody></table></div>
          </>}
          <div className="schedule-table-wrap"><table><caption>필요 인원별 배정·고정</caption><thead><tr><th>근무 날짜·시각</th><th>직원</th><th>고정</th></tr></thead><tbody>
            {plan.seats.slice(0, visibleSeats).map((seat, index) => { const assignment = editor.assignments[index]; return <tr key={seat.seatId}>
              <td>{planDateTimeLabel(seat.startDatetime)}<br />~ {planDateTimeLabel(seat.endDatetime)}</td>
              <td><select aria-label={`배정 ${index + 1} 직원`} value={assignment.memberId ?? ''} disabled={frozen} onChange={event => editAssignment(index, event.target.value ? Number(event.target.value) : null, assignment.fixed)}>
                <option value="">미배정</option>{plan.roster.map(member => <option key={member.memberId} value={member.memberId}>{member.name}</option>)}
              </select></td>
              <td><input aria-label={`배정 ${index + 1} 고정`} type="checkbox" checked={assignment.fixed} disabled={frozen || assignment.memberId == null} onChange={event => editAssignment(index, assignment.memberId, event.target.checked)} /></td>
            </tr>; })}
          </tbody></table></div>
          {visibleSeats < plan.seats.length && <button type="button" className="schedule-button" onClick={() => setVisibleSeats(value => value + 100)}>나머지 배정 더 보기 ({plan.seats.length - visibleSeats}개)</button>}
          {candidate && <>
            {dirty && <p className="schedule-warning">수정한 배정이 있습니다. 수동 배정안을 저장해 조건을 다시 검사한 뒤 확정하세요.</p>}
            <button type="button" className="schedule-button" disabled={frozen || !dirty} onClick={saveCandidate}>수동 배정안 저장·검사</button>
            {candidate.shortageCount > 0 && !closed && <label className="schedule-check"><input aria-label="부족 인원 확인" type="checkbox" checked={acceptShortages} disabled={busy || dirty}
              onChange={event => setAcceptShortages(event.target.checked)} />부족 인원 {candidate.shortageCount}개를 확인했으며, 현재 배정된 근무만 확정하겠습니다.</label>}
            <button type="button" className="schedule-button schedule-button--primary" disabled={frozen || dirty || plan.contextChanged || !candidate.hardValid || candidate.shortageCount > 0 && !acceptShortages} onClick={confirm}>검토한 근무표 확정</button>
          </>}
          {confirmPending && <div className="schedule-warning"><p>확정 결과를 확인하고 있습니다. 새로고침·재연결에서 자동으로 다시 전송하지 않습니다.</p>
            <button type="button" className="schedule-button" disabled={busy || loading} onClick={recoverConfirm}>확정 처리 결과 확인</button></div>}
        </section>}
      </>}
    </div>
  </>;
}
