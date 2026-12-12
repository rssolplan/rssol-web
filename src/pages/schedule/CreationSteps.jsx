import { useState } from 'react';
import dayjs from 'dayjs';
import { ChevronLeft, ChevronRight, Check } from 'lucide-react';
import { DaysGrid } from '../../components/calendar/CalendarControls.jsx';
import { dayKey, tone } from '../../services/ownerCalendar.js';

export function Steps({ labels, stage }) {
  return (
    <ol className="plan-steps" aria-label="진행 상태">
      {labels.map((label, i) => (
        <li
          key={label}
          aria-current={stage === i + 1 ? 'step' : undefined}
          className={stage >= i + 1 ? 'reached' : ''}
        >
          <span>
            {stage > i + 1 ? <Check aria-label="완료" size={15} /> : i + 1}
          </span>
          {label}
        </li>
      ))}
    </ol>
  );
}

export function RangeCalendar({ start, end, onChange }) {
  const [month, setMonth] = useState(() => dayjs(start || undefined));
  const [pickingEnd, setPickingEnd] = useState(false);
  const first = dayjs(start || undefined);
  function select(date) {
    const key = dayKey(date);
    if (pickingEnd && key >= start && date.diff(first, 'day') < 31) {
      onChange(start, key);
      setPickingEnd(false);
    } else {
      onChange(key, key);
      setPickingEnd(true);
    }
  }
  return (
    <div className="range-calendar">
      <div className="period-heading">
        <button
          type="button"
          aria-label="이전 달"
          onClick={() => setMonth(month.subtract(1, 'month'))}
        >
          <ChevronLeft size={18} />
        </button>
        <strong>{month.format('YYYY년 M월')}</strong>
        <button
          type="button"
          aria-label="다음 달"
          onClick={() => setMonth(month.add(1, 'month'))}
        >
          <ChevronRight size={18} />
        </button>
      </div>
      <DaysGrid
        month={month}
        selected={first}
        rangeEnd={end}
        onSelect={select}
      />
      <div className="range-presets">
        {[1, 7, 14, 30].map((count) => (
          <button
            type="button"
            key={count}
            aria-pressed={
              Boolean(start) && end === dayKey(first.add(count - 1, 'day'))
            }
            onClick={() => {
              onChange(dayKey(first), dayKey(first.add(count - 1, 'day')));
              setPickingEnd(false);
            }}
          >
            {count === 1 ? '하루' : count + '일간'}
          </button>
        ))}
      </div>
      <p className="ui-hint" aria-live="polite">
        {pickingEnd
          ? '종료일을 선택하세요. 같은 날을 누르면 하루만 선택해요.'
          : '시작일과 종료일을 차례로 선택하세요. 최대 31일까지 가능해요.'}
      </p>
    </div>
  );
}

export function Estimate({ result, busy, reroll }) {
  const { roster, seats, candidate, existingShifts } = result;
  const names = new Map(roster.map((m) => [m.memberId, m.name]));
  const assigned = new Map(
    candidate.assignments.map((a) => [a.seatId, a.memberId]),
  );
  const days = new Map();
  for (const seat of seats) {
    const date = seat.startDatetime.slice(0, 10);
    if (!days.has(date)) days.set(date, new Map());
    const slots = days.get(date);
    const time =
      seat.startDatetime.slice(11, 16) +
      ' – ' +
      (seat.endDatetime.slice(0, 10) !== date ? '익일 ' : '') +
      seat.endDatetime.slice(11, 16);
    if (!slots.has(time)) slots.set(time, []);
    slots.get(time).push(assigned.get(seat.seatId));
  }
  return (
    <section className="plan-estimate" aria-label="배정 미리보기">
      <div className="estimate-title">
        <h2>
          예상 배정{' '}
          <span>
            {seats.length - candidate.shortageCount} / {seats.length}건
          </span>
        </h2>
        <button
          type="button"
          className="secondary-action"
          onClick={reroll}
          disabled={busy || roster.length < 2}
        >
          다시 배정
        </button>
      </div>
      <p className="ui-hint">
        직원 모두가 근무할 수 있다고 가정한 예상표예요. 실제 배정은 직원의
        가능시간과 주간 상한을 반영해요.
      </p>
      {existingShifts && (
        <p className="ui-notice">
          이 기간에 등록된 근무가 있어요. 기존 근무는 유지돼요.
        </p>
      )}
      {candidate.shortageCount > 0 && (
        <p className="ui-notice" role="status">
          필요 인원을 채우지 못한 자리가 {candidate.shortageCount}개 있어요.
        </p>
      )}
      <div className="estimate-days">
        {Array.from(days, ([date, slots]) => (
          <article key={date}>
            <h3>{dayjs(date).format('M월 D일 (dd)')}</h3>
            {Array.from(slots, ([time, ids]) => (
              <div key={time} className="estimate-row">
                <strong>
                  {time} · {ids.length}명
                </strong>
                <div>
                  {ids.map((id, i) => (
                    <span key={i} className={id == null ? 'vacant' : tone(id)}>
                      {names.get(id) ?? '미배정'}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </article>
        ))}
      </div>
    </section>
  );
}
