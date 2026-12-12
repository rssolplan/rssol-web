import { useEffect, useMemo, useRef, useState } from 'react';
import { buildPlanAvailability, getPartTimeLabel } from '../../services/schedulePlanDraft.js';
import RolePortrait from '../../components/common/RolePortrait.jsx';
import {
  assignmentIndex, availabilityIndex, availabilitySelection, continuousWindows, dayLabel, membersCovering, moveDay, segmentWindow,
  shortDay, timeLabel, toggleAvailabilityWindow, weekDates, weekday, weekStart,
} from './scheduleReviewGrid.js';
import './scheduleReviewPanels.css';

const hues = ['#2866cf', '#138571', '#9b5b16', '#915399', '#596ab0', '#a8455f', '#387389'];

function Portrait({ member }) {
  const role = member.position === 'OWNER' ? 'owner' : member.position === 'MANAGER' ? 'manager' : 'employee';
  return <RolePortrait role={role} photo={member.profileImageUrl} className="schedule-roster-photo" />;
}

function WeekPicker({ plan, start, onChange }) {
  const label = shortDay(start) + ' – ' + shortDay(moveDay(start, 6));
  return <div className="schedule-week-pager">
    <button type="button" aria-label="이전 주" disabled={start <= weekStart(plan.startDate)} onClick={() => onChange(moveDay(start, -7))}>‹</button>
    <strong aria-live="polite">{label}</strong>
    <button type="button" aria-label="다음 주" disabled={moveDay(start, 7) > plan.endDate} onClick={() => onChange(moveDay(start, 7))}>›</button>
  </div>;
}

function DayHead({ day }) {
  return <th scope="col"><span>{weekday(day)}</span><small>{shortDay(day)}</small></th>;
}

function ReviewDialog({ title, children, onClose, actionLabel = '닫기', onAction = onClose, returnFocus }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog.open) dialog.showModal();
    return () => {
      if (dialog.open) dialog.close();
      if (returnFocus?.isConnected) returnFocus.focus({ preventScroll: true });
    };
  }, [returnFocus]);
  return <dialog className="schedule-review-dialog" ref={ref} aria-label={title}
    onCancel={event => { event.preventDefault(); onClose(); }}
    onClick={event => { if (event.target === ref.current) onClose(); }}>
    <div><h3>{title}</h3>{children}
      <button className="schedule-button schedule-button--primary" type="button" autoFocus onClick={onAction}>{actionLabel}</button>
    </div>
  </dialog>;
}

export function AvailabilityInputGrid({ plan, blocks, disabled, onChange }) {
  const [week, setWeek] = useState(() => weekStart(plan.startDate));
  const normalized = useMemo(() => {
    try { return buildPlanAvailability(blocks); } catch { return null; }
  }, [blocks]);
  const windows = useMemo(() => continuousWindows(normalized), [normalized]);
  if (!plan.segments?.length) return null;
  const days = weekDates(week);
  return <div className="schedule-reference-panel availability-input-grid">
    <h3>근무 가능한 시간대</h3>
    <WeekPicker plan={plan} start={week} onChange={setWeek} />
    <div className="schedule-reference-scroll"><table className="schedule-time-matrix">
      <caption className="schedule-sr-only">날짜와 파트별 근무 가능시간 선택</caption>
      <thead><tr><th scope="col">파트</th>{days.map(day => <DayHead day={day} key={day} />)}</tr></thead>
      <tbody>{plan.segments.map((part, index) => {
        const name = getPartTimeLabel(index);
        return <tr key={index}><th scope="row">{name}<small>{part.startTime.slice(0, 5)}–</small><small>{part.endTime < part.startTime && '익일 '}{part.endTime.slice(0, 5)}</small></th>
          {days.map(day => {
            if (day < plan.startDate || day > plan.endDate) return <td key={day} aria-label="요청 기간 밖">–</td>;
            const window = segmentWindow(day, part);
            const selected = availabilitySelection(windows, window);
            return <td key={day}><button type="button" disabled={disabled || !normalized} aria-pressed={selected}
              aria-label={dayLabel(day) + ' ' + name + ' ' + timeLabel(window.startDatetime, window.endDatetime)}
              onClick={() => onChange(toggleAvailabilityWindow(normalized, window, selected))}>
              <span aria-hidden="true">{selected === true ? '✓' : selected === 'mixed' ? '◐' : ''}</span>
            </button></td>;
          })}</tr>;
      })}</tbody>
    </table></div>
    {!normalized && <p className="schedule-muted">직접 입력한 날짜와 시각을 확인하면 표에서 다시 선택할 수 있어요.</p>}
  </div>;
}

export function OwnerAvailabilityGrid({ plan }) {
  const [week, setWeek] = useState(() => weekStart(plan.startDate));
  const [selected, setSelected] = useState(null);
  const days = weekDates(week);
  const index = useMemo(() => availabilityIndex(plan), [plan]);
  const slots = plan.segments || [];
  const tally = index.filter(item => item.submission?.submitted).length;
  return <section className="schedule-panel schedule-reference-panel" aria-label="직원 스케줄 목록">
    <div className="schedule-reference-heading"><h2>직원 스케줄 목록</h2><span>{tally}/{index.length}명 제출</span></div>
    <WeekPicker plan={plan} start={week} onChange={setWeek} />
    <div className="schedule-reference-scroll"><table className="schedule-time-matrix">
      <caption className="schedule-sr-only">요청 시간대 전체에 근무 가능한 직원 수</caption>
      <thead><tr><th scope="col">시간대</th>{days.map(day => <DayHead day={day} key={day} />)}</tr></thead>
      <tbody>{slots.map((slot, row) => <tr key={row}><th scope="row">{slot.startTime.slice(0, 5)}<small>{slot.endTime < slot.startTime && '익일 '}{slot.endTime.slice(0, 5)}</small></th>
        {days.map(day => {
          if (day < plan.startDate || day > plan.endDate) return <td key={day} aria-label="요청 기간 밖">–</td>;
          const window = segmentWindow(day, slot);
          const staff = membersCovering(index, window);
          const range = timeLabel(window.startDatetime, window.endDatetime);
          return <td key={day}><button type="button" aria-label={dayLabel(day) + ' ' + range + ' 가능 직원 ' + staff.length + '명'} className={staff.length ? 'has-availability' : ''}
            onClick={event => setSelected({ title: dayLabel(day) + ' ' + range, members: staff, trigger: event.currentTarget })}>{staff.length}명</button></td>;
        })}</tr>)}</tbody>
    </table></div>
    <h3>전체 직원 가능 근무 시간대</h3>
    {!index.length && <p className="schedule-muted">이 요청에 포함된 직원이 없습니다.</p>}
    <ul className="schedule-submissions">{index.map(({ member, submission }) => <li key={member.memberId}>
      <Portrait member={member} /><div><strong>{member.name}</strong>
        {!submission?.submitted ? <p>미제출</p> : !submission.blocks?.length ? <p>제출 완료 · 가능한 시간 없음</p> :
          <details><summary>제출 완료 · {submission.blocks.length}구간</summary><ul>{submission.blocks.map((block, i) =>
            <li key={i}>{dayLabel(block.startDatetime.slice(0, 10))} {timeLabel(block.startDatetime, block.endDatetime)}</li>)}</ul></details>}
      </div>
    </li>)}</ul>
    {selected && <ReviewDialog title={selected.title + ' 근무 가능 직원'} returnFocus={selected.trigger} onClose={() => setSelected(null)}>
      {selected.members.length ? <ul className="schedule-available-roster">{selected.members.map(member => <li key={member.memberId}><Portrait member={member} /><strong>{member.name}</strong></li>)}</ul>
        : <p>이 시간대 전체에 근무 가능한 직원이 없습니다.</p>}
    </ReviewDialog>}
  </section>;
}

function MiniWeek({ byDate, colors, days }) {
  return <span className="schedule-mini-week" aria-hidden="true">{days.map(day => {
    const members = [...(byDate.get(day) || [])];
    return <span className="schedule-mini-day" key={day}>{members.slice(0, 4).map(id =>
      <i key={id} style={{ background: colors.get(id) }} />)}</span>;
  })}</span>;
}

export function CandidateReviewGrid({ plan, assignments, dirty, disabled, onSelect }) {
  const [week, setWeek] = useState(() => weekStart(plan.startDate));
  const days = weekDates(week);
  const options = Array.isArray(plan.candidates) && plan.candidates.length ? plan.candidates : [plan.candidate];
  const current = plan.selectedCandidateIndex ?? 0;
  const roster = plan.roster || [];
  const colors = new Map(roster.map((m, i) => [m.memberId, hues[i % hues.length]]));
  const active = useMemo(() => assignmentIndex(plan.seats, assignments), [plan.seats, assignments]);
  const miniatures = useMemo(() => (plan.candidates?.length ? plan.candidates : [plan.candidate])
    .map(option => assignmentIndex(plan.seats, option?.assignments).byDate), [plan.candidate, plan.candidates, plan.seats]);
  const confirmed = plan.status === 'CONFIRMED';
  return <div className="schedule-reference-panel schedule-candidate-review">
    <div className="schedule-reference-heading"><h3>{confirmed ? '확정 당시 주간 배정' : '근무표 배정안'}</h3>
      {!confirmed && <span>{options.length}개 후보</span>}</div>
    <WeekPicker plan={plan} start={week} onChange={setWeek} />
    {!confirmed && <div className="schedule-candidate-picks" aria-label="배정안 선택">{options.map((option, i) => <button type="button" key={i}
      aria-label={'배정안 ' + (i + 1) + ' 선택'} aria-pressed={i === current}
      disabled={disabled || dirty || i === current} onClick={() => onSelect(i)}>
      <strong>후보 {i + 1}</strong><MiniWeek byDate={miniatures[i]} colors={colors} days={days} /><small>{option.shortageCount ? '미배정 ' + option.shortageCount + '개' : '모두 배정'}</small>
    </button>)}</div>}
    <div className="schedule-reference-scroll"><table className="schedule-assignment-matrix">
      <caption className="schedule-sr-only">{dirty ? '편집 중인 주간 배정' : '선택한 주간 배정'}</caption>
      <thead><tr><th scope="col">직원</th>{days.map(day => <DayHead key={day} day={day} />)}</tr></thead>
      <tbody>{roster.map(member => <tr key={member.memberId}><th scope="row"><span className="schedule-member-dot" style={{ background: colors.get(member.memberId) }} />{member.name}</th>
        {days.map(day => <td key={day}>{(active.byMemberDay.get(member.memberId + '/' + day) || []).map(seat =>
          <span className="schedule-day-shift" key={seat.seatId}>
            <span>{seat.startDatetime.slice(11, 16)}</span><span className="schedule-sr-only">–</span>
            {seat.startDatetime.slice(0, 10) !== seat.endDatetime.slice(0, 10) && <small>익일 </small>}
            <span>{seat.endDatetime.slice(11, 16)}</span>
          </span>)}{!active.byMemberDay.has(member.memberId + '/' + day) && '–'}</td>)}</tr>)}</tbody>
    </table></div>
  </div>;
}

export function ConfirmScheduleNotice({ onView, onClose }) {
  return <ReviewDialog title="근무표를 확정했어요" onClose={onClose} actionLabel="근무표 보러 가기" onAction={onView}><p>선택한 배정안이 확정 근무표에 반영됐어요.</p>

  </ReviewDialog>;
}
