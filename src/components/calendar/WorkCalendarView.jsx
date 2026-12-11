import { useEffect, useState } from "react";
import dayjs from "dayjs";
import {
  getScheduleByPeriod,
  getMyScheduleByPeriod,
} from "../../services/WorkShiftService.js";
import { DaysGrid } from "./CalendarControls.jsx";

function timeSpan(shift) {
  const start = dayjs(shift.startDatetime),
    end = dayjs(shift.endDatetime);
  return (
    start.format("HH:mm") +
    " – " +
    (end.isSame(start, "day") ? "" : "다음 날 ") +
    end.format("HH:mm")
  );
}

export default function WorkCalendarView({
  date,
  mode,
  onDate,
  storeId,
  owner,
  refreshKey = 0,
  onEventClick,
}) {
  const unit = { 1: "day", 2: "week", 3: "month" }[mode];
  const first = date.startOf(unit).format("YYYY-MM-DD"),
    last = date.endOf(unit).format("YYYY-MM-DD");
  const [data, setData] = useState(null),
    [revision, setRevision] = useState(0);
  const key = [storeId, owner, first, last, refreshKey, revision].join("/");
  useEffect(() => {
    if (!storeId) return;
    let active = true;
    const get = owner ? getScheduleByPeriod : getMyScheduleByPeriod;
    get(first, last)
      .then((items) => {
        if (!active) return;
        const shifts = {};
        for (const shift of items
          .slice()
          .sort((a, b) => a.startDatetime.localeCompare(b.startDatetime))) {
          (shifts[shift.startDatetime.slice(0, 10)] ||= []).push(shift);
        }
        setData({ key, shifts });
      })
      .catch(() => {
        if (active) setData({ key, error: true });
      });
    return () => {
      active = false;
    };
  }, [first, last, storeId, key, owner]);
  const live = data?.key === key ? data : null;
  const selected = live?.shifts?.[date.format("YYYY-MM-DD")] || [];
  function open(shift) {
    onEventClick({
      id: shift.id,
      username: owner ? shift.username : shift.storeName,
      userStoreId: owner ? shift.userStoreId : shift.storeId,
      start: shift.startDatetime,
      end: shift.endDatetime,
    });
  }
  if (!storeId) return null;
  return (
    <section className="month-view">
      {mode === "3" && (
        <DaysGrid
          month={date}
          selected={date}
          onSelect={onDate}
          shifts={live?.shifts}
        />
      )}
      {mode === "2" && (
        <div className="week-grid">
          {Array.from({ length: 7 }, (_, i) => {
            const day = date.startOf("week").add(i, "day"),
              dateKey = day.format("YYYY-MM-DD");
            const shifts = live?.shifts?.[dateKey] || [];
            return (
              <button
                key={dateKey}
                aria-label={dateKey}
                aria-pressed={day.isSame(date, "day")}
                onClick={() => onDate(day)}
              >
                <span>{day.format("dd")}</span>
                <strong>{day.date()}</strong>
                {shifts.length > 0 && <small>근무 {shifts.length}</small>}
              </button>
            );
          })}
        </div>
      )}
      {mode !== "1" && <h3>{date.format("M월 D일 dddd")}</h3>}
      {!live ? (
        <p role="status">근무를 불러오는 중이에요.</p>
      ) : live.error ? (
        <p role="alert" className="ui-notice">
          근무를 불러오지 못했어요.{" "}
          <button onClick={() => setRevision((v) => v + 1)}>다시 확인</button>
        </p>
      ) : selected.length ? (
        <div className={mode === "1" ? "day-shifts" : "link-list"}>
          {selected.map((shift) => (
            <button type="button" key={shift.id} onClick={() => open(shift)}>
              {mode === "1" && (
                <time>{dayjs(shift.startDatetime).format("HH:mm")}</time>
              )}
              <span>
                <strong>
                  {owner
                    ? shift.username || "근무자"
                    : shift.storeName || "내 근무"}
                </strong>
                <small>{timeSpan(shift)}</small>
              </span>
            </button>
          ))}
        </div>
      ) : (
        <p className="empty-shifts">예정된 근무가 없어요.</p>
      )}
    </section>
  );
}
