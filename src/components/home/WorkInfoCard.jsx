const time = (value) => (value ? value.slice(11, 16) : "미기록");

function WorkInfoCard({
  onCheckIn,
  onCheckOut,
  onCorrection,
  attendance,
  sync,
}) {
  const isCheckedIn = attendance?.isCheckedIn || attendance?.checkedIn;
  const isCheckedOut = attendance?.isCheckedOut || attendance?.checkedOut;
  const blocked =
    !attendance || sync?.busy || Boolean(sync?.error) || Boolean(sync?.pending);

  return (
    <section className="attendance-card" aria-label="서버 근태 기록">
      <h3>출퇴근 기록</h3>
      <div className="attendance-times">
        <span>
          출근{" "}
          <strong className={attendance?.checkInTime ? "" : "attention"}>
            {attendance ? time(attendance.checkInTime) : "확인 중"}
          </strong>
        </span>
        <span>
          퇴근{" "}
          <strong className={attendance?.checkOutTime ? "" : "attention"}>
            {attendance ? time(attendance.checkOutTime) : "확인 중"}
          </strong>
        </span>
      </div>
      <p role={sync?.error ? "alert" : "status"} className="ui-notice">
        {sync?.error ||
          sync?.message ||
          (sync?.busy
            ? "서버 근태 확인 중…"
            : sync?.pending
              ? "서버 저장 여부를 확인해 주세요."
              : attendance?.status === "NO_SCHEDULE"
                ? "등록된 근무표가 없어요."
                : "출퇴근할 때 위치 권한이 필요해요")}
      </p>
      <div className="action-pair">
        <button
          type="button"
          className="primary-action"
          disabled={
            blocked || isCheckedIn || attendance?.status === "NO_SCHEDULE"
          }
          onClick={onCheckIn}
        >
          {isCheckedIn ? "출근 완료" : "출근하기"}
        </button>
        <button
          type="button"
          className="primary-action"
          disabled={blocked || !isCheckedIn || isCheckedOut}
          onClick={onCheckOut}
        >
          {isCheckedOut ? "퇴근 완료" : "퇴근하기"}
        </button>
      </div>
      <details
        className="attendance-details"
        open={sync?.pending || sync?.error ? true : undefined}
      >
        <summary>서버 기록·복구</summary>
        {sync?.pending && (
          <p className="mt-2">
            {sync.pending.action === "CHECK_IN" ? "출근" : "퇴근"} 요청 결과를
            먼저 확인해주세요. 연결이 돌아와도 과거 요청을 자동 전송하지
            않습니다.
          </p>
        )}
        <div className="flex flex-wrap gap-2 mt-2">
          <button
            type="button"
            onClick={sync?.refresh}
            disabled={sync?.busy}
            className="border rounded-full px-3 py-2 disabled:opacity-50"
          >
            서버 기록 다시 확인
          </button>
          <button
            type="button"
            onClick={onCorrection}
            className="border rounded-full px-3 py-2"
          >
            근태 정정 요청·이력
          </button>
          {sync?.pending && sync.canRequestNow && (
            <button
              type="button"
              onClick={sync.requestNow}
              disabled={sync.busy}
              className="border rounded-full px-3 py-2 disabled:opacity-50"
            >
              지금 시각으로 다시 요청
            </button>
          )}
        </div>
        {sync?.pending && sync.canRequestNow && (
          <p className="mt-2">
            서버 처리 기록을 찾지 못했습니다. 다시 누르면 새 요청을 보내며,
            서버가 받은 시각으로 기록합니다. 이전 미확인 요청은 보존합니다.
          </p>
        )}
        {sync?.unconfirmed?.length > 0 && (
          <p className="mt-2">
            이전 미확인 요청 {sync.unconfirmed.length}건을 별도로 보존했습니다.
            해당 요청을 완료로 간주하거나 자동 전송하지 않으며, 근태는 위 서버
            기록을 기준으로 확인해주세요.
          </p>
        )}
        {sync?.records?.length > 0 && (
          <details className="mt-3">
            <summary className="cursor-pointer">최근 7일 서버 근태</summary>
            <ul className="mt-2 space-y-1">
              {sync.records.map((record) => (
                <li key={record.attendanceId ?? record.workDate}>
                  {record.workDate} · 출근 {time(record.checkInTime)} · 퇴근{" "}
                  {time(record.checkOutTime)}
                </li>
              ))}
            </ul>
          </details>
        )}
      </details>
    </section>
  );
}

export default WorkInfoCard;
