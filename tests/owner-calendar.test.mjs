import test from 'node:test';
import assert from 'node:assert/strict';
import dayjs from 'dayjs';
import { boardScale, visibleDay, minutesText } from '../src/services/ownerCalendar.js';
import { shiftsByCalendarDay } from '../src/services/calendarShifts.js';

const overnight = {
  id: 1, userStoreId: 15, username: '테스트',
  startDatetime: '2026-12-31T21:30:00', endDatetime: '2027-01-01T02:00:00',
};
const second = {
  id: 2, userStoreId: 17, username: '테스트',
  startDatetime: '2026-12-31T18:00:00', endDatetime: '2027-01-01T00:00:00',
};
const days = shiftsByCalendarDay([overnight, second], '2026-12-31', '2027-01-01');

test('owner board clips overnight hours and filters by staff ID even for identical names', () => {
  const dec = visibleDay(dayjs('2026-12-31'), days, '15');
  const jan = visibleDay(dayjs('2027-01-01'), days);
  assert.equal(dec.items.length, 1);
  assert.equal(dec.items[0].label, '21:30 – 익일 02:00');
  assert.equal(dec.items[0].to, 1440);
  assert.equal(minutesText(dec.minutes), '2시간 30분');
  assert.equal(jan.items.length, 1);
  assert.equal(jan.items[0].label, '전일 21:30 – 02:00');
  assert.equal(jan.items[0].from, 0);
  assert.equal(jan.minutes, 120);
  assert.equal(visibleDay(dayjs('2027-01-01'), days, '17').items.length, 0);
});

test('overlapping or short shifts stack without hiding a card and the time axis extends when needed', () => {
  const dec = dayjs('2026-12-31');
  assert.equal(boardScale([visibleDay(dec, days)]).stacked, true);
  const scale = boardScale([visibleDay(dec, days, '17')]);
  assert.equal(scale.stacked, false);
  assert.equal(scale.labels.at(-1), '24:00');
  const jan = boardScale([visibleDay(dayjs('2027-01-01'), days)]);
  assert.equal(jan.stacked, true);
  assert.equal(jan.begin, 0);
  assert.equal(boardScale([visibleDay(dec, {})]).stacked, true);
});
