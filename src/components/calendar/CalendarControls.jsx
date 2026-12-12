import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, ChevronDown, Plus, X } from "lucide-react";
import dayjs from "dayjs";
import { isDesktop } from '../../hooks/useDesktop.js';
import createIcon from "../../assets/icons/schedule-create.svg";
import { Link, useLocation, useNavigate } from "react-router-dom";

const weekdays = ["일", "월", "화", "수", "목", "금", "토"];
export function DaysGrid({ month, selected, rangeEnd, onSelect, shifts = {} }) {
  const start = month.startOf("month");
  return (
    <div className="days-grid">
      {weekdays.map((label) => (
        <span key={label} className="weekday">
          {label}
        </span>
      ))}
      {Array.from({ length: start.day() }, (_, i) => (
        <span aria-hidden key={`space-${i}`} />
      ))}
      {Array.from({ length: month.daysInMonth() }, (_, index) => {
        const value = start.date(index + 1),
          key = value.format("YYYY-MM-DD");
        return (
          <button
            type="button"
            aria-label={key}
            aria-pressed={value.isSame(selected, "day") || (!!rangeEnd && key === rangeEnd)}
            data-in-range={rangeEnd && value.isAfter(selected, "day") && key < rangeEnd || undefined}
            key={key}
            onClick={() => onSelect(value)}
          >
            {index + 1}
            {shifts[key]?.length > 0 && (
              <i aria-label={`근무 ${shifts[key].length}건`} />
            )}
          </button>
        );
      })}
    </div>
  );
}
function CalendarDialog({ type, value, onSelect, onClose }) {
  const ref = useRef(null);
  const [view, setView] = useState(value);
  useEffect(() => {
    const d = ref.current;
    d.showModal();
    return () => d.close();
  }, []);
  const [monthChoice, setMonthChoice] = useState(type === "month");
  const unit = monthChoice ? "year" : "month";
  function select(day) {
    onSelect(day);
    onClose();
  }
  return (
    <dialog
      ref={ref}
      className="date-dialog"
      aria-label={monthChoice ? "월 선택" : "날짜 선택"}
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
    >
      <div className="dialog-body">
        <div className="dialog-title">
          <h3>{monthChoice ? "월 선택" : "날짜 선택"}</h3>
          <button type="button" aria-label="닫기" onClick={onClose}>
            <X size={20} />
          </button>
        </div>
        <div className="period-heading">
          <button
            aria-label="이전"
            onClick={() => setView(view.subtract(1, unit))}
          >
            <ChevronLeft size={18} />
          </button>
          {monthChoice ? (
            <strong>{view.format("YYYY년")}</strong>
          ) : (
            <button
              className="date-selector"
              aria-label="표시 기간 · 월 선택"
              onClick={() => setMonthChoice(true)}
            >
              {view.format("YYYY년 M월")}
            </button>
          )}
          <button aria-label="다음" onClick={() => setView(view.add(1, unit))}>
            <ChevronRight size={18} />
          </button>
        </div>
        {monthChoice ? (
          <div className="months-grid">
            {Array.from({ length: 12 }, (_, i) => {
              const chosen = view.date(1).month(i);
              return (
                <button
                  key={i}
                  aria-pressed={chosen.isSame(value, "month")}
                  onClick={() => {
                    const next = chosen.date(
                      Math.min(value.date(), chosen.daysInMonth()),
                    );
                    if (type === "date") {
                      setView(next);
                      setMonthChoice(false);
                    } else select(next);
                  }}
                >
                  {i + 1}월
                </button>
              );
            })}
          </div>
        ) : (
          <DaysGrid month={view} selected={value} onSelect={select} />
        )}
      </div>
    </dialog>
  );
}
export default function CalendarControls({
  value,
  onDate,
  mode,
  onMode,
  children,
  owner,
}) {
  const location = useLocation();
  const navigate = useNavigate();
  const dialog = location.state?.calendarPicker;
  const trigger = useRef(null);
  const wasOpen = useRef(false);
  useEffect(() => {
    if (!dialog && wasOpen.current) trigger.current?.focus({ preventScroll: true });
    wasOpen.current = Boolean(dialog);
  }, [dialog]);
  function openDialog() {
    navigate(location.pathname + location.search, {
      state: { ...location.state, calendarPicker: mode === "3" || (owner && mode === "2" && isDesktop()) ? "month" : "date" },
      preventScrollReset: true,
    });
  }
  const unit = { 1: "day", 2: "week", 3: "month" }[mode];
  const label =
    mode === "3"
      ? value.format("YYYY년 M월")
      : mode === "2"
        ? value.startOf("week").format("M월 D일") +
          " – " +
          value.endOf("week").format("M월 D일")
        : value.format("M월 D일 dddd");
  return (
    <div className="calendar-controls">
      <div className="calendar-title">
        <h1>근무 캘린더</h1>
        {owner && (
          <Link
            className="circle-action"
            to="/owner/schedule/add"
            state={{calendarDate: value.format("YYYY-MM-DD"), calendarMode: mode}}
            aria-label="시간표 생성"
          >
            <img src={createIcon} width="44" height="44" alt="" />
            <span className="create-desktop"><Plus size={21}/>시간표 생성</span>
          </Link>
        )}
      </div>
      {owner && <div className="period-actions">
        <button type="button" onClick={() => onDate(dayjs())}>오늘</button>
        {children}
      </div>}
      <div className="calendar-modes" aria-label="캘린더 보기">
        {(owner ? ["일간", "주간", "월간"] : ["일간", "주간"]).map(
          (label, i) => (
            <button
              key={label}
              aria-pressed={mode === String(i + 1)}
              onClick={() => onMode(String(i + 1))}
            >
              {label}
            </button>
          ),
        )}
      </div>
      <div className="period-heading">
        <button
          aria-label="이전 기간"
          onClick={() => onDate(value.subtract(1, unit))}
        >
          <ChevronLeft size={19} />
        </button>
        <button
          className="date-selector"
          ref={trigger}
          onClick={openDialog}
        >
          {owner && mode !== "3" && <span className="cal-year">{(mode === "2" ? value.startOf("week") : value).format("YYYY년")}</span>}
          {label}{owner && <ChevronDown className="cal-down" size={17}/>}
        </button>
        <button
          aria-label="다음 기간"
          onClick={() => onDate(value.add(1, unit))}
        >
          <ChevronRight size={19} />
        </button>
      </div>
      {dialog && (
        <CalendarDialog
          type={dialog}
          value={value}
          onSelect={onDate}
          onClose={() => navigate(-1)}
        />
      )}
    </div>
  );
}
