import { Clock3, ChevronRight } from 'lucide-react';
import {
  boardScale,
  visibleDay,
  minutesText,
  tone,
} from '../../services/ownerCalendar.js';
import './ownerBoard.css';

const time = (n) =>
  Math.floor(n / 60) + (n % 60 ? ':' + String(n % 60).padStart(2, '0') : '');
const worker = (shift) => shift.username || '근무자';

function Month({ date, shifts, filter, onDate, desktop }) {
  const first = date.startOf('month');
  return (
    <div className="oc-month">
      {Array.from('일월화수목금토', (label) => (
        <span key={label}>{label}</span>
      ))}
      {Array.from({ length: first.day() }, (_, i) => (
        <span aria-hidden key={i} />
      ))}
      {Array.from({ length: first.daysInMonth() }, (_, i) => {
        const day = visibleDay(first.date(i + 1), shifts, filter);
        return (
          <button
            key={day.key}
            onClick={() => onDate(day.date)}
            aria-label={day.key}
            aria-pressed={date.isSame(day.date, 'day')}
          >
            <b>{i + 1}</b>
            <span className="oc-mini">
              {day.items.slice(0, 3).map(({ shift, from }) => (
                <span key={shift.id} className={tone(shift.userStoreId)}>
                  {desktop && (
                    <>
                      <strong>{worker(shift)}</strong> {time(from)}
                    </>
                  )}
                </span>
              ))}
              {day.items.length > 3 && <small>+{day.items.length - 3}</small>}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function Timeline({ date, mode, shifts, filter, onDate, onShift }) {
  const days =
    mode === '1'
      ? [visibleDay(date, shifts, filter)]
      : Array.from({ length: 7 }, (_, i) =>
          visibleDay(date.startOf('week').add(i, 'day'), shifts, filter),
        );
  const { begin, length, stacked, labels } = boardScale(days);
  return (
    <div
      className={
        'oc-board ' +
        (stacked ? 'oc-stack ' : '') +
        (days.length === 7 ? 'oc-week' : 'oc-day')
      }
      style={{ '--cols': days.length, '--steps': labels.length - 1 }}
    >
      <div className="oc-header">
        <span className="oc-clock">
          <Clock3 size={18} />
        </span>
        {days.map((day) => (
          <button
            key={day.key}
            aria-label={day.key}
            aria-pressed={date.isSame(day.date, 'day')}
            onClick={() => onDate(day.date)}
          >
            <span>{day.date.format('dd')}</span>
            <b>{day.date.date()}</b>
          </button>
        ))}
      </div>
      <div className="oc-body">
        <div className="oc-axis">
          {labels.map((label, i) => (
            <span
              key={label}
              style={{ top: (i / (labels.length - 1)) * 100 + '%' }}
            >
              {label}
            </span>
          ))}
        </div>
        {days.map((day) => (
          <div
            key={day.key}
            className="oc-column"
            data-selected={date.isSame(day.date, 'day')}
          >
            {day.items.map(({ shift, from, to, label }) => (
              <button
                key={shift.id}
                className={'oc-shift ' + tone(shift.userStoreId)}
                title={worker(shift) + ' ' + label}
                aria-label={day.key + ' ' + worker(shift) + ' ' + label}
                style={{
                  '--start': ((from - begin) / length) * 100 + '%',
                  '--height': ((to - from) / length) * 100 + '%',
                }}
                onClick={() => {
                  onDate(day.date);
                  onShift(shift);
                }}
              >
                <strong>{worker(shift)}</strong>
                <span>{label}</span>
                <small>
                  {time(from)}–<wbr />
                  {time(to)}
                </small>
              </button>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export default function OwnerBoard(props) {
  const { date, mode, shifts, filter, onShift } = props;
  const { items, minutes } = visibleDay(date, shifts, filter);
  return (
    <section className="oc" aria-label="매장 근무표">
      {mode === '3' ? <Month {...props} /> : <Timeline {...props} />}
      <div className="oc-summary" aria-live="polite">
        <h3>{date.format('M월 D일 dddd')}</h3>
        <b>{new Set(items.map(({ shift }) => shift.userStoreId)).size}명</b>
        <span>
          <Clock3 size={16} />총 {minutesText(minutes)}
        </span>
      </div>
      <div className="oc-details">
        {items.map(({ shift, label }) => (
          <button key={shift.id} onClick={() => onShift(shift)}>
            <span className={tone(shift.userStoreId)}>
              {worker(shift).slice(-2)}
            </span>
            <span>
              <strong>{worker(shift)}</strong>
              <small>{label}</small>
            </span>
            <ChevronRight size={18} />
          </button>
        ))}
      </div>
      {!items.length && (
        <p className="empty-shifts">
          {filter ? '선택한 직원의 근무가 없어요.' : '예정된 근무가 없어요.'}
        </p>
      )}
    </section>
  );
}
