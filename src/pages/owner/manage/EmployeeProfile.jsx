import { useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import dayjs from "dayjs";
import RolePortrait from "../../../components/common/RolePortrait.jsx";
import TopBar from "../../../components/layout/header/TopBar.jsx";
import { endEmployeeEmployment, getEmployeeProfile } from "../../../services/ViewProfileService.js";
import { getEmployeeAttendance } from "../../../services/ViewAttendanceService.js";

const employment = { HIRED: "재직 중", ON_LEAVE: "휴직", ON_LEAVING: "휴직", RESIGNED: "퇴사" };
const positions = { OWNER: "사장님", MANAGER: "매니저", STAFF: "알바생" };
const attendanceLabels = { NORMAL: "정상", ATTENDANCE: "정상", LATE: "지각", ABSENT: "결근", OFF: "" };

function lookupFailure(error, fallback) {
  switch (error?.response?.status) {
    case 403: return "현재 활성 매장에서 이 직원을 조회할 권한이 없어요.";
    case 404: return "직원의 매장 소속을 찾을 수 없어요.";
    default: return fallback;
  }
}

function AttendanceCalendar({ member }) {
  const [month, setMonth] = useState(() => dayjs().startOf("month"));
  const [result, setResult] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const key = month.format("YYYY-MM");
  useEffect(() => {
    let current = true;
    const today = dayjs();
    const end = month.isSame(today, "month") ? today : month.endOf("month");
    getEmployeeAttendance(member, month.format("YYYY-MM-DD"), end.format("YYYY-MM-DD"))
      .then(data => {
        if (!Array.isArray(data?.attendances)) throw new Error();
        if (current) setResult({ key, data });
      })
      .catch(error => { if (current) setResult({ key, error: lookupFailure(error, "근태 기록을 불러오지 못했어요.") }); });
    return () => { current = false; };
  }, [member, key, month, attempt]);

  const visible = result?.key === key ? result : null;
  const data = visible?.data;
  const days = Object.fromEntries((data?.attendances || []).map(d => [d.workDate, d.attendanceStatus]));
  return <section className="profile-section">
    <div className="period-heading">
      <button type="button" aria-label="이전 달" onClick={() => setMonth(month.subtract(1, "month"))}>‹</button>
      <strong>{month.format("YYYY년 M월")}</strong>
      <button type="button" aria-label="다음 달" disabled={month.isSame(dayjs(), "month")} onClick={() => setMonth(month.add(1, "month"))}>›</button>
    </div>
    {!visible ? <p role="status">근태 기록을 불러오고 있어요.</p> : visible.error ?
      <p role="alert" className="ui-notice">{visible.error} <button onClick={() => { setResult(null); setAttempt(n => n + 1); }}>다시 확인</button></p> :
      <>
        <div className="days-grid attendance-grid">
          {["일","월","화","수","목","금","토"].map(label => <span className="weekday" key={label}>{label}</span>)}
          {Array.from({length:month.day()}, (_, i) => <span key={"blank" + i} />)}
          {Array.from({length:month.daysInMonth()}, (_, i) => {
            const day = month.date(i + 1);
            const status = days[day.format("YYYY-MM-DD")];
            return <span key={i}>{day.date()}<small>{attendanceLabels[status] ?? (status ? "확인 필요" : "")}</small></span>;
          })}
        </div>
        <p>정상 출근 {data.totalAttendance ?? "–"}회 · 지각 {data.totalLateCount ?? "–"}회 · 결근 {data.totalAbsentCount ?? "–"}회</p>
      </>}
  </section>;
}

export default function EmployeeProfile() {
  const { userStoreId } = useParams();
  const [tab, setTab] = useState("정보");
  const [person, setPerson] = useState(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let current = true;
    setPerson(null);
    setError("");
    getEmployeeProfile(userStoreId).then(profile => {
      if (!profile?.position || !profile.status) throw new Error();
      if (current) setPerson(profile);
    }).catch(cause => {
      if (current) setError(lookupFailure(cause, "직원 정보를 불러오지 못했어요."));
    });
    return () => { current = false; };
  }, [userStoreId, attempt]);
  const [confirming, setConfirming] = useState(false);
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState("");
  const [mustRefresh, setMustRefresh] = useState(false);
  const inFlight = useRef(false);

  async function confirmResignation() {
    if (inFlight.current || !confirming || !person || mustRefresh) return;
    inFlight.current = true;
    setSending(true);
    setNotice("");
    try {
      await endEmployeeEmployment(userStoreId);
      setNotice("퇴사 처리했어요. 기존 근무 기록은 보존됩니다.");
      setAttempt(n => n + 1);
    } catch (cause) {
      const status = cause.response?.status;
      if (status === 409) setNotice(cause.message);
      else if (status === 403 || status === 404) setNotice(lookupFailure(cause, "퇴사 처리 권한을 확인해 주세요."));
      else {
        setNotice("처리 결과를 확인할 수 없어요. 직원 상태를 다시 조회해 주세요.");
        setMustRefresh(true);
      }
    } finally {
      inFlight.current = false;
      setSending(false);
      setConfirming(false);
    }
  }

  function refreshEmployment() {
    setPerson(null);
    setMustRefresh(false);
    setNotice("");
    setAttempt(n => n + 1);
  }

  const position = person?.displayRole || person?.position;
  return <main className="staff-directory">
    <TopBar title="직원 관리" />
    <h1>직원 상세</h1>
    {error ? <p role="alert" className="ui-notice">{error} <button onClick={() => setAttempt(n => n + 1)}>다시 확인</button></p>
      : !person ? <p role="status">직원 정보를 확인하고 있어요.</p> :
      <>
        <div className="work-hero">
          <div><p>{person.storeName}</p><h2>{person.username || "이름 미등록"}</h2><p>{positions[position] || "직급 확인 필요"} · {employment[person.status] || "재직 상태 확인 필요"}</p></div>
          <RolePortrait role={position === "MANAGER" ? "manager" : position === "OWNER" ? "owner" : "employee"} photo={person.profileImageUrl} />
        </div>
        <div className="calendar-modes staff-tabs">{["정보","근태"].map(label => <button key={label} type="button" aria-pressed={tab === label} onClick={() => setTab(label)}>{label}</button>)}</div>
        {tab === "근태" ? <AttendanceCalendar member={userStoreId} /> : <section className="profile-section">
          <h3>직원 정보</h3><dl className="staff-fields">
            <dt>재직 상태</dt><dd>{employment[person.status] || "확인 필요"}</dd>
            <dt>직급</dt><dd>{positions[position] || "확인 필요"}</dd>
            <dt>입사일</dt><dd>{person.hireDate || "미등록"}{person.daysWorked != null && " · " + person.daysWorked + "일"}</dd>
            <dt>이메일</dt><dd>{person.email || "미등록"}</dd>
            <dt>계좌</dt><dd>{[person.bankName,person.accountNumber].filter(Boolean).join(" ") || "미등록"}</dd>
          </dl></section>}
        {notice && <p className="ui-notice" role="status">{notice}</p>}
        {mustRefresh ? <button type="button" className="secondary-action" onClick={refreshEmployment}>직원 상태 다시 조회</button>
          : person.position === "STAFF" && person.status !== "RESIGNED" && (confirming ?
            <section className="profile-section" aria-label="퇴사 확인">
              <p>{person.username || "이 직원"} 님을 이 매장에서 퇴사 처리할까요? 기존 근무·근태·급여 기록은 보존됩니다.</p>
              <button type="button" className="secondary-action" disabled={sending} onClick={() => setConfirming(false)}>취소</button>
              <button type="button" className="secondary-action" disabled={sending} onClick={confirmResignation}>{sending ? "처리 중…" : "퇴사 처리 확인"}</button>
            </section>
            : <button type="button" className="secondary-action" onClick={() => {setNotice(""); setConfirming(true);}}>직원 퇴사 처리</button>)}
      </>}
  </main>;
}
