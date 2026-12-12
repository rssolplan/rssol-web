const utcDay = day => new Date(day + 'T00:00:00Z');
const clock = value => value.slice(0, 5);

export function moveDay(day, offset) {
  const date = utcDay(day);
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

export function weekStart(day) {
  return moveDay(day, -((utcDay(day).getUTCDay() + 6) % 7));
}

export function weekDates(start) {
  return Array.from({ length: 7 }, (_, i) => moveDay(start, i));
}

export const weekday = day => '일월화수목금토'[utcDay(day).getUTCDay()];
export const shortDay = day => Number(day.slice(5, 7)) + '/' + Number(day.slice(8, 10));
export const dayLabel = day => shortDay(day) + ' (' + weekday(day) + ')';

const stamp = value => value.length === 16 ? value + ':00' : value;
const fullTime = value => value.length === 5 ? value + ':00' : value;

export function segmentWindow(day, segment) {
  const start = fullTime(segment.startTime), end = fullTime(segment.endTime);
  return { startDatetime: day + 'T' + start, endDatetime: (end < start ? moveDay(day, 1) : day) + 'T' + end };
}

export function timeLabel(startDatetime, endDatetime) {
  return clock(startDatetime.slice(11)) + '–' + (endDatetime.slice(0, 10) > startDatetime.slice(0, 10) ? '익일 ' : '') + clock(endDatetime.slice(11));
}

// The solver treats adjoining availability windows as continuous and requires full shift coverage.
export function continuousWindows(blocks) {
  const ordered = (blocks || []).map(b => [stamp(b.startDatetime), stamp(b.endDatetime)])
    .sort((a, b) => a[0].localeCompare(b[0]));
  const result = [];
  for (const pair of ordered) {
    const last = result[result.length - 1];
    if (!last || last[1] < pair[0]) result.push(pair);
    else if (last[1] < pair[1]) last[1] = pair[1];
  }
  return result;
}

export function availabilitySelection(windows, { startDatetime, endDatetime }) {
  if (windows.some(([start, end]) => start <= startDatetime && end >= endDatetime)) return true;
  return windows.some(([start, end]) => start < endDatetime && end > startDatetime) ? 'mixed' : false;
}

export function toggleAvailabilityWindow(blocks, window, selected) {
  if (selected !== true) {
    return continuousWindows([...blocks, window]).map(([startDatetime, endDatetime]) => ({ startDatetime, endDatetime }));
  }
  const result = [];
  for (const block of blocks) {
    if (block.endDatetime <= window.startDatetime || block.startDatetime >= window.endDatetime) {
      result.push(block);
      continue;
    }
    if (block.startDatetime < window.startDatetime) result.push({ ...block, endDatetime: window.startDatetime });
    if (block.endDatetime > window.endDatetime) result.push({ ...block, startDatetime: window.endDatetime });
  }
  return result;
}

export function availabilityIndex(plan) {
  const submissions = new Map((plan.submissions || []).map(s => [s.memberId, s]));
  return (plan.roster || []).map(member => {
    const submission = submissions.get(member.memberId);
    return { member, submission, windows: submission?.submitted ? continuousWindows(submission.blocks) : [] };
  });
}

export function membersCovering(index, window) {
  return index.filter(item => item.windows.some(pair => pair[0] <= window.startDatetime && pair[1] >= window.endDatetime))
    .map(item => item.member);
}

export function assignmentIndex(seats, assignments) {
  const bySeat = new Map(seats.map(s => [s.seatId, s]));
  const byMemberDay = new Map(), byDate = new Map();
  for (const assignment of assignments || []) {
    const seat = bySeat.get(assignment.seatId);
    if (!seat || assignment.memberId == null) continue;
    const day = seat.startDatetime.slice(0, 10);
    const key = assignment.memberId + '/' + day;
    if (!byMemberDay.has(key)) byMemberDay.set(key, []);
    byMemberDay.get(key).push(seat);
    if (!byDate.has(day)) byDate.set(day, new Set());
    byDate.get(day).add(assignment.memberId);
  }
  for (const shifts of byMemberDay.values()) shifts.sort((a, b) => a.startDatetime.localeCompare(b.startDatetime));
  return { byMemberDay, byDate };
}
