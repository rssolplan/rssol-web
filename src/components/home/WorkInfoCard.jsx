import dayjs from "dayjs";
import ClockIcon from "../../assets/icons/ClockIcon.jsx";
import UtensilsIcon from "../../assets/icons/UtensilsIcon.jsx";

const time = (value) => value ? value.slice(11, 16) : "미기록";

function WorkInfoCard({ todayShift, onCheckIn, onCheckOut, onCorrection, attendance, sync }) {
  const isCheckedIn = attendance?.isCheckedIn || attendance?.checkedIn;
  const isCheckedOut = attendance?.isCheckedOut || attendance?.checkedOut;
  const blocked = !attendance || sync?.busy || Boolean(sync?.error) || Boolean(sync?.pending);

  return (
    <div className="border-[1px] border-[#E7EAF3] rounded-[25px] overflow-hidden mb-[12px]">
      <div className="px-[16px] py-[14px] flex flex-col gap-[8px]">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-[8px]">
            <ClockIcon />
            <span className="text-[14px] font-[500]">근무시간</span>
          </div>
          <span className="inline-flex items-center justify-center min-w-[70px] h-[30px] bg-[#F0F0F0] text-[#87888c] rounded-[20px] px-[12px] text-[12px] font-[500]">
            {todayShift
              ? `${dayjs(todayShift.startDatetime).format("HH:mm")} - ${dayjs(todayShift.endDatetime).format("HH:mm")}`
              : "오늘 근무 없음"}
          </span>
        </div>
        <div className="flex items-center gap-[8px]">
          <UtensilsIcon />
          <span className="text-[14px] font-[500]">휴게시간</span>
        </div>
      </div>

      <div className="flex mx-[16px] mb-[14px] h-[44px] rounded-full border-[1px] border-[#B0B0B0] overflow-hidden">
        <button
          type="button"
          disabled={blocked || isCheckedIn || attendance?.status === "NO_SCHEDULE"}
          onClick={onCheckIn}
          className={`flex-1 flex items-center justify-center text-[14px] font-[500] border-r-[1px] border-[#B0B0B0] ${
            isCheckedIn
              ? "bg-[#3370FF] text-white cursor-default"
              : "cursor-pointer"
          }`}
        >
          {isCheckedIn ? "출근 완료" : "출근하기"}
        </button>
        <button
          type="button"
          disabled={blocked || !isCheckedIn || isCheckedOut}
          onClick={onCheckOut}
          className={`flex-1 flex items-center justify-center text-[14px] font-[500] ${
            isCheckedOut
              ? "bg-[#3370FF] text-white cursor-default"
              : isCheckedIn
                ? "cursor-pointer"
                : "text-[#B0B0B0] cursor-default"
          }`}
        >
          {isCheckedOut ? "퇴근 완료" : "퇴근하기"}
        </button>
      </div>

      <section aria-label="서버 근태 기록" className="px-[16px] pb-[16px] text-left text-[12px]">
        <p className="mb-2">출근·퇴근 시 새 위치를 확인합니다. 위치 권한·정확도·매장 범위 확인에 실패하면 출퇴근을 저장하지 않습니다.</p>
        <p role="status" aria-live="polite">
          {sync?.busy ? "서버 근태 확인 중..." : sync?.error ? "서버 근태 재확인 필요 · 이전 조회 기록" : sync?.pending ? "서버 처리 확인 대기 · 완료 여부 미확인" : attendance ? "서버 기록 확인됨" : "서버 근태 미확인"}
        </p>
        {attendance && (
          <p className="mt-1">
            근무일 {attendance.workDate} · 출근 {time(attendance.checkInTime)} · 퇴근 {time(attendance.checkOutTime)}
          </p>
        )}
        {attendance?.status === "NO_SCHEDULE" && <p className="mt-1">등록된 근무표가 없습니다. 매장의 근무표를 먼저 확인해주세요.</p>}
        {sync?.error && <p role="alert" className="mt-2 text-[#B42318]">{sync.error}</p>}
        {sync?.message && <p className="mt-2">{sync.message}</p>}
        {sync?.pending && (
          <p className="mt-2">
            {sync.pending.action === "CHECK_IN" ? "출근" : "퇴근"} 요청 결과를 먼저 확인해주세요.
            연결이 돌아와도 과거 요청을 자동 전송하지 않습니다.
          </p>
        )}
        <div className="flex flex-wrap gap-2 mt-2">
          <button type="button" onClick={sync?.refresh} disabled={sync?.busy} className="border rounded-full px-3 py-2 disabled:opacity-50">
            서버 기록 다시 확인
          </button>
          <button type="button" onClick={onCorrection} className="border rounded-full px-3 py-2">근태 정정 요청·이력</button>
          {sync?.pending && sync.canRequestNow && (
            <button type="button" onClick={sync.requestNow} disabled={sync.busy} className="border rounded-full px-3 py-2 disabled:opacity-50">
              지금 시각으로 다시 요청
            </button>
          )}
        </div>
        {sync?.pending && sync.canRequestNow && <p className="mt-2">서버 처리 기록을 찾지 못했습니다. 다시 누르면 새 요청을 보내며, 서버가 받은 시각으로 기록합니다. 이전 미확인 요청은 보존합니다.</p>}
        {sync?.unconfirmed?.length > 0 && <p className="mt-2">이전 미확인 요청 {sync.unconfirmed.length}건을 별도로 보존했습니다. 해당 요청을 완료로 간주하거나 자동 전송하지 않으며, 근태는 위 서버 기록을 기준으로 확인해주세요.</p>}
        {sync?.records?.length > 0 && (
          <details className="mt-3">
            <summary className="cursor-pointer">최근 7일 서버 근태</summary>
            <ul className="mt-2 space-y-1">
              {sync.records.map((record) => (
                <li key={record.attendanceId ?? record.workDate}>
                  {record.workDate} · 출근 {time(record.checkInTime)} · 퇴근 {time(record.checkOutTime)}
                </li>
              ))}
            </ul>
          </details>
        )}
      </section>
    </div>
  );
}

export default WorkInfoCard;
