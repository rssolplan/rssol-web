import test from 'node:test';
import assert from 'node:assert/strict';
import { assignmentIndex, availabilityIndex, availabilitySelection, continuousWindows, toggleAvailabilityWindow, dayLabel, membersCovering, segmentWindow, timeLabel, weekDates, weekStart } from '../src/pages/schedule/scheduleReviewGrid.js';

test('hourly coverage accepts touching submitted blocks and rejects gaps, partial availability and unsubmitted rows', () => {
  const overnight = segmentWindow('2026-12-31', { startTime: '22:00', endTime: '02:00:00' });
  const window = (startDatetime, endDatetime) => ({ startDatetime, endDatetime });
  const a = '2026-12-31T22:00', b = '2027-01-01T00:00', c = '2027-01-01T02:00';
  const roster = [1,2,3,4].map(memberId => ({ memberId, name: '직원' + memberId }));
  const index = availabilityIndex({ roster, submissions: [
    {memberId:1, submitted:true, blocks:[window(b,c),window(a,b)]},
    {memberId:2, submitted:true, blocks:[window(a,b),window('2027-01-01T00:01',c)]},
    {memberId:3, submitted:true, blocks:[window(a,b)]},
    {memberId:4, submitted:false, blocks:[window(a,c)]},
  ]});
  assert.deepEqual(membersCovering(index, overnight).map(m => m.memberId), [1]);
  assert.equal(overnight.endDatetime, '2027-01-01T02:00:00');
  assert.equal(timeLabel(overnight.startDatetime, overnight.endDatetime), '22:00–익일 02:00');
});

test('weeks span calendar boundaries, and multiple assignments stay with the starting work date and employee', () => {
  const week = weekDates(weekStart('2027-01-03'));
  assert.deepEqual([week[0], week[6], dayLabel(week[0])], ['2026-12-28','2027-01-03','12/28 (월)']);
  const seats = [
    { seatId:'night',startDatetime:'2026-12-31T22:00',endDatetime:'2027-01-01T02:00' },
    { seatId:'day',startDatetime:'2026-12-31T08:00',endDatetime:'2026-12-31T12:00' },
    { seatId:'vacant',startDatetime:'2027-01-01T08:00',endDatetime:'2027-01-01T12:00' },
  ];
  const index = assignmentIndex(seats, [{seatId:'night',memberId:5},{seatId:'day',memberId:5},{seatId:'vacant',memberId:null}]);
  assert.deepEqual(index.byMemberDay.get('5/2026-12-31').map(s=>s.seatId), ['day','night']);
  assert.equal(index.byMemberDay.has('5/2027-01-01'), false);
  assert.deepEqual([...index.byDate.get('2026-12-31')], [5]);
});

test('staff toggles preserve manual time outside the chosen part, including around midnight', () => {
  const block = (start, end) => ({ startDatetime: start, endDatetime: end });
  const evening = '2026-12-31T20:00:00', late = '2026-12-31T22:00:00';
  const midnight = '2027-01-01T00:00:00', end = '2027-01-01T02:00:00', after = '2027-01-01T04:00:00';
  const part = block(late, end);
  const manual = [block(evening, midnight), block(end, after)];
  assert.equal(availabilitySelection(continuousWindows(manual), part), 'mixed');
  const full = toggleAvailabilityWindow(manual, part, 'mixed');
  assert.deepEqual(full, [block(evening, after)]);
  assert.equal(availabilitySelection(continuousWindows(full), part), true);
  const cleared = toggleAvailabilityWindow(full, part, true);
  assert.deepEqual(cleared, [block(evening, late), block(end, after)]);
  assert.equal(availabilitySelection(continuousWindows(cleared), part), false);
});
