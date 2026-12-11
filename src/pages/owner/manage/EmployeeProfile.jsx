import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import dayjs from "dayjs";
import RolePortrait from "../../../components/common/RolePortrait.jsx";
import TopBar from "../../../components/layout/header/TopBar.jsx";
import { getEmployeeProfile } from "../../../services/ViewProfileService.js";
import { getEmployeeAttendance } from "../../../services/ViewAttendanceService.js";

const employment = { HIRED: "재직 중", ON_LEAVE: "휴가", ON_LEAVING: "휴가", RESIGNED: "퇴사" };
const positions = { OWNER: "사장님", MANAGER: "매니저", STAFF: "알바생" };
const attendanceLabels = { NORMAL: "정상", ATTENDANCE: "정상", LATE: "지각", ABSENT: "결근", OFF: "" };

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
      .catch(() => { if (current) setResult({ key, error: true }); });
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
      <p role="alert" className="ui-notice">근태 기록을 불러오지 못했어요. <button onClick={() => { setResult(null); setAttempt(n => n + 1); }}>다시 확인</button></p> :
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
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let current = true;
    setPerson(null);
    setFailed(false);
    getEmployeeProfile(userStoreId).then(profile => {
      if (!profile?.username) throw new Error();
      if (current) setPerson(profile);
    }).catch(() => { if (current) setFailed(true); });
    return () => { current = false; };
  }, [userStoreId, attempt]);
  const position = person?.displayRole || person?.position;
  return <main className="staff-directory">
    <TopBar title="직원 관리" />
    <h1>직원 상세</h1>
    {failed ? <p role="alert" className="ui-notice">직원 정보를 불러오지 못했어요. <button onClick={() => setAttempt(n => n + 1)}>다시 확인</button></p>
      : !person ? <p role="status">직원 정보를 확인하고 있어요.</p> :
      <>
        <div className="work-hero">
          <div><p>{person.storeName}</p><h2>{person.username}</h2><p>{positions[position] || "직급 확인 필요"} · {employment[person.status] || "재직 상태 확인 필요"}</p></div>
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
        <p className="ui-hint staff-delete-note">직원 삭제는 현재 지원 준비 중이에요.</p>
        <button type="button" className="secondary-action" disabled>직원 삭제</button>
      </>}
  </main>;
}
