import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import api from "../../services/Api.js";
import { correctionClient, correctionOutbox, getCorrectionScope } from "../../services/CorrectionService.js";
import { getSessionVersion } from "../../services/session.js";

const showTime = value => value ? value.replace("T", " ") : "미기록";
const statusText = { PENDING: "검토 대기", APPROVED: "승인됨", REJECTED: "거절됨" };
const localTime = value => value ? value.length === 16 ? `${value}:00` : value : null;
const fieldClass = "border rounded-lg p-3 w-full disabled:opacity-60";
const buttonClass = "border rounded-lg px-4 py-2 disabled:opacity-50";

export default function AttendanceCorrections() {
  const navigate = useNavigate();
  const [scope, setScope] = useState(null);
  const [listScope, setListScope] = useState("MINE");
  const [items, setItems] = useState([]);
  const [workDate, setWorkDate] = useState("");
  const [context, setContext] = useState(null);
  const [checkIn, setCheckIn] = useState("");
  const [checkOut, setCheckOut] = useState("");
  const [reason, setReason] = useState("");
  const [detail, setDetail] = useState(null);
  const [reviewReason, setReviewReason] = useState("");
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [unknown, setUnknown] = useState(false);
  const [unknownReview, setUnknownReview] = useState(false);
  const generation = useRef(0);
  const running = useRef(false);
  const pendingCreate = useRef(null);
  const pendingReview = useRef(null);
  const run = useCallback(async callback => {
    if (running.current) return;
    const version = getSessionVersion();
    const current = generation.current;
    const valid = () => current === generation.current && version === getSessionVersion();
    running.current = true; setBusy(true); setError(""); setNotice("");
    try { await callback(valid); }
    catch (cause) { if (valid()) setError(cause.message || "정정 내용을 확인하지 못했습니다."); }
    finally { if (valid()) { running.current = false; setBusy(false); } }
  }, []);
  const applyContext = result => {
    setContext(result);
    setCheckIn(result.current?.checkInTime?.slice(0, 19) || "");
    setCheckOut(result.current?.checkOutTime?.slice(0, 19) || "");
  };
  useEffect(() => {
    generation.current += 1; running.current = false;
    void run(async valid => {
      const verified = await getCorrectionScope();
      if (!valid()) return;
      setScope(verified);
      const saved = correctionOutbox.read(verified);
      if (saved) {
        pendingCreate.current = saved; setUnknown(true);
        setWorkDate(saved.body.workDate); setCheckIn(saved.body.proposedCheckInTime);
        setCheckOut(saved.body.proposedCheckOutTime || ""); setReason(saved.body.reason);
      }
      const [today, requests] = await Promise.all([
        api.get("attendance/today", { params: { storeId: verified.storeId } }),
        correctionClient.list(verified, "MINE"),
      ]);
      if (!valid()) return;
      const requestedDate = saved?.body.workDate || today.data.workDate;
      setItems(requests); setWorkDate(requestedDate);
      const matching = saved && requests.find(item => item.requestId === saved.body.requestId);
      if (saved && (matching || saved.acceptedId)) {
        const restored = await correctionClient.detail(verified, matching?.id || saved.acceptedId);
        if (!valid()) return;
        correctionOutbox.complete(verified, saved.body.requestId);
        pendingCreate.current = null; setUnknown(false); setDetail(restored);
        setNotice("이전에 전송한 정정 요청의 서버 결과를 복구했습니다. 새 정정 요청은 보내지 않았습니다.");
      }
      const initial = await correctionClient.context(verified, requestedDate);
      if (valid()) {
        applyContext(initial);
        if (saved && pendingCreate.current) {
          setCheckIn(saved.body.proposedCheckInTime); setCheckOut(saved.body.proposedCheckOutTime || ""); setReason(saved.body.reason);
        }
      }
    });
    return () => { generation.current += 1; running.current = false; };
  }, [run]);
  const refreshList = target => run(async valid => {
    const result = await correctionClient.list(scope, target);
    if (valid()) { setItems(result); setListScope(target); }
  });
  const loadContext = () => run(async valid => {
    const result = await correctionClient.context(scope, workDate);
    if (valid()) { applyContext(result); pendingCreate.current = null; setUnknown(false); }
  });
  const submit = () => run(async valid => {
    if (!context?.hasSchedule || context.workDate !== workDate || !checkIn || !reason.trim())
      throw new Error("본인 근무표가 있는 날짜의 원본을 확인하고 출근 시각과 정정 사유를 입력해 주세요.");
    if (checkOut && checkOut < checkIn) throw new Error("퇴근 시각은 출근 시각보다 빠를 수 없습니다.");
    const body = pendingCreate.current?.body || { requestId: crypto.randomUUID(), workDate,
      baseRevision: context.baseRevision, proposedCheckInTime: localTime(checkIn),
      proposedCheckOutTime: localTime(checkOut), reason: reason.trim() };
    pendingCreate.current ||= { body };
    correctionOutbox.save(scope, pendingCreate.current);
    try {
      if (!pendingCreate.current.acceptedId) {
        const result = await correctionClient.create(scope, body);
        if (!valid()) return;
        pendingCreate.current.acceptedId = result.id;
        correctionOutbox.save(scope, pendingCreate.current);
      }
      const latest = await correctionClient.detail(scope, pendingCreate.current.acceptedId);
      if (!valid()) return;
      const requests = await correctionClient.list(scope, listScope);
      if (!valid()) return;
      correctionOutbox.complete(scope, body.requestId);
      pendingCreate.current = null; setUnknown(false); setItems(requests); setDetail(latest);
      setNotice("정정 요청을 접수했습니다. 점주가 승인하기 전에는 서버 근태가 바뀌지 않습니다.");
    } catch (cause) {
      if (valid()) {
        if ([400, 401, 403, 404, 409].includes(cause.response?.status) && !pendingCreate.current?.acceptedId) {
          correctionOutbox.complete(scope, body.requestId); pendingCreate.current = null; setUnknown(false);
        }
        else setUnknown(true);
      }
      throw cause;
    }
  });
  const openDetail = item => run(async valid => {
    const result = await correctionClient.detail(scope, item.id);
    if (valid()) { setDetail(result); setReviewReason(""); pendingReview.current = null; setUnknownReview(false); }
  });
  const review = decision => run(async valid => {
    if (!reviewReason.trim()) throw new Error("검토 사유를 입력해 주세요.");
    const body = pendingReview.current?.id === detail.id ? pendingReview.current.body
      : { requestId: crypto.randomUUID(), decision, reason: reviewReason.trim() };
    pendingReview.current ||= { id: detail.id, body };
    try {
      if (!pendingReview.current.accepted) {
        await correctionClient.review(scope, detail.id, body);
        if (!valid()) return;
        pendingReview.current.accepted = true;
      }
      const [latest, requests] = await Promise.all([correctionClient.detail(scope, detail.id), correctionClient.list(scope, listScope)]);
      if (!valid()) return;
      pendingReview.current = null; setUnknownReview(false); setDetail(latest); setItems(requests);
      setNotice(latest.status === "APPROVED" ? "승인한 정정을 서버 근태에 반영했습니다. 원본과 처리 사유는 이력에 남습니다." : "요청을 거절했습니다. 원본 근태는 유지됩니다.");
    } catch (cause) {
      if (valid()) {
        if (cause.response && !pendingReview.current?.accepted) { pendingReview.current = null; setUnknownReview(false); }
        else setUnknownReview(true);
      }
      throw cause;
    }
  });
  const editable = !busy && !unknown;
  const hasPendingForDate = items.some(item => item.workDate === workDate && item.status === "PENDING" && Number(item.requestedBy) === Number(scope?.userId));
  return <div className="corrections-page max-w-3xl mx-auto p-5 space-y-5 bg-white min-h-full text-left">
    <button type="button" onClick={() => navigate(-1)} className={buttonClass}>이전 화면</button>
    <h1 className="text-2xl font-semibold">근태 정정</h1>
    <p className="text-sm">본인 근무표의 누락·잘못된 시각을 요청합니다. 해당 매장의 점주가 검토하며 원본·제안·사유·처리 이력이 남습니다. 본인 요청은 직접 승인할 수 없습니다.</p>
    {busy ? <p role="status">서버 정정 기록 확인 중...</p> : null}
    {error ? <p role="alert" className="text-red-700">{error} 원본이 변경됐다면 날짜의 원본을 다시 확인해 주세요.</p> : null}
    {notice ? <p role="status">{notice}</p> : null}
    <section aria-label="내 근태 정정 요청" className="border rounded-xl p-4 space-y-3">
      <h2 className="text-lg font-semibold">내 근태 정정 요청</h2>
      <label className="block">정정할 근무일<input aria-label="정정할 근무일" type="date" value={workDate} disabled={!editable}
        onChange={event => { setWorkDate(event.target.value); setContext(null); }} className={fieldClass} /></label>
      <button type="button" onClick={loadContext} disabled={!scope || busy || !workDate || unknown} className={buttonClass}>이 날짜의 원본 확인</button>
      {context ? <div className="text-sm space-y-1">
        <p>본인 근무표: {context.hasSchedule ? "있음" : "없음 · 이 날짜에는 정정을 요청할 수 없습니다."}</p>
        <p>원본 출근: {showTime(context.current?.checkInTime)}</p><p>원본 퇴근: {showTime(context.current?.checkOutTime)}</p>
        <p>예정 근무: {showTime(context.current?.workStartTime)} ~ {showTime(context.current?.workEndTime)}</p>
      </div> : null}
      <label className="block">요청 출근 시각<input aria-label="요청 출근 시각" type="datetime-local" step="1" value={checkIn} disabled={!editable || !context?.hasSchedule} onChange={event => setCheckIn(event.target.value)} className={fieldClass} /></label>
      <label className="block">요청 퇴근 시각<input aria-label="요청 퇴근 시각" type="datetime-local" step="1" value={checkOut} disabled={!editable || !context?.hasSchedule} onChange={event => setCheckOut(event.target.value)} className={fieldClass} /></label>
      <label className="block">정정 요청 사유<textarea aria-label="정정 요청 사유" value={reason} maxLength={1000} disabled={!editable || !context?.hasSchedule} onChange={event => setReason(event.target.value)} className={fieldClass} /></label>
      <button type="button" onClick={submit} disabled={busy || !scope || !context?.hasSchedule || !checkIn || !reason.trim() || (!unknown && hasPendingForDate)} className={`${buttonClass} bg-blue-600 text-white`}>{unknown ? "같은 정정 요청 처리 다시 확인" : "정정 요청 보내기"}</button>
      {unknown ? <p className="text-sm">전송 응답을 확인하지 못했습니다. 계정·매장별로 원래 제안과 식별자를 보관해 새로고침 후에도 서버 목록에서 복구합니다. 새 요청을 자동 전송하지 않습니다.</p> : null}
      {!unknown && hasPendingForDate ? <p className="text-sm">이 근무일의 요청이 검토 중입니다. 아래 목록에서 기존 요청의 결과를 확인해 주세요.</p> : null}
    </section>
    <section aria-label="정정 요청 목록" className="space-y-3">
      <h2 className="text-lg font-semibold">정정 요청 목록</h2>
      <div className="flex gap-2"><button type="button" disabled={busy || !scope} onClick={() => refreshList("MINE")} aria-pressed={listScope === "MINE"} className={buttonClass}>내 요청</button>
        {scope?.position === "OWNER" ? <button type="button" disabled={busy} onClick={() => refreshList("REVIEW")} aria-pressed={listScope === "REVIEW"} className={buttonClass}>매장 검토할 요청</button> : null}</div>
      {!items.length && !busy ? <p>정정 요청이 없습니다.</p> : null}
      <ul className="space-y-2">{items.map(item => <li key={item.id}><button type="button" disabled={busy} onClick={() => openDetail(item)} className={`${buttonClass} w-full text-left`}>{item.workDate} · {statusText[item.status] || item.status} · 요청 #{item.id}</button></li>)}</ul>
    </section>
    {detail ? <section aria-label="정정 상세 이력" className="border rounded-xl p-4 space-y-3">
      <h2 className="font-semibold text-lg">정정 상세 이력 #{detail.id} · {statusText[detail.status] || detail.status}</h2>
      <p>근무일: {detail.workDate}</p>
      <p>원본 출근: {showTime(detail.original?.checkInTime)} / 퇴근: {showTime(detail.original?.checkOutTime)}</p>
      <p>예정 근무: {showTime(detail.original?.workStartTime)} ~ {showTime(detail.original?.workEndTime)}</p>
      <p>제안 출근: {showTime(detail.proposed?.checkInTime)} / 퇴근: {showTime(detail.proposed?.checkOutTime)}</p>
      <p>요청 사유: {detail.reason}</p>
      <p>요청자 #{detail.requestedBy} · {showTime(detail.requestedAt)}</p>
      {detail.reviewedBy ? <><p>처리자 #{detail.reviewedBy} · {showTime(detail.reviewedAt)}</p><p>처리 사유: {detail.reviewReason}</p></> : null}
      {scope?.position === "OWNER" && detail.status === "PENDING" && Number(detail.requestedBy) !== Number(scope.userId) ? <div className="space-y-3">
        <label className="block">검토 사유<textarea aria-label="검토 사유" maxLength={1000} disabled={busy || unknownReview} value={reviewReason} onChange={event => setReviewReason(event.target.value)} className={fieldClass} /></label>
        <div className="flex gap-2"><button type="button" disabled={busy || unknownReview || !reviewReason.trim()} onClick={() => review("APPROVE")} className={buttonClass}>정정 승인</button><button type="button" disabled={busy || unknownReview || !reviewReason.trim()} onClick={() => review("REJECT")} className={buttonClass}>정정 거절</button></div>
        {unknownReview ? <><p>검토 응답을 확인하지 못했습니다. 원래 검토 내용으로 처리 결과를 확인해 주세요.</p><button type="button" disabled={busy} onClick={() => review(pendingReview.current.body.decision)} className={buttonClass}>검토 처리 결과 다시 확인</button></> : null}
      </div> : detail.status === "PENDING" && Number(detail.requestedBy) === Number(scope?.userId) ? <p>본인의 요청은 다른 점주의 검토가 필요합니다.</p> : null}
    </section> : null}
  </div>;
}
