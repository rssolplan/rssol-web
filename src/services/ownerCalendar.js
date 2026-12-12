import dayjs from 'dayjs';

export const dayKey = (date) => date.format('YYYY-MM-DD');
export const tone = (id) => 'tone-' + (Math.abs(Number(id) || 0) % 6);
export const minutesText = (n) =>
  [
    Math.floor(n / 60) ? Math.floor(n / 60) + '시간' : '',
    n % 60 ? (n % 60) + '분' : '',
  ]
    .filter(Boolean)
    .join(' ') || '0시간';

// Use wall-clock minutes. The period API also returns overnight shifts which began yesterday.
export function visibleDay(date, shifts, filter = '') {
  const key = dayKey(date);
  const items = (shifts[key] || [])
    .filter((s) => !filter || String(s.userStoreId) === filter)
    .map((shift) => {
      const start = dayjs(shift.startDatetime),
        end = dayjs(shift.endDatetime);
      const from = dayKey(start) < key ? 0 : start.hour() * 60 + start.minute();
      const to = dayKey(end) > key ? 1440 : end.hour() * 60 + end.minute();
      const label =
        (dayKey(start) < key ? '전일 ' : '') +
        start.format('HH:mm') +
        ' – ' +
        (dayKey(end) > key ? '익일 ' : '') +
        end.format('HH:mm');
      return { shift, from, to, label };
    });
  return {
    date,
    key,
    items,
    minutes: items.reduce((sum, item) => sum + item.to - item.from, 0),
  };
}

export function boardScale(days) {
  const slots = days.flatMap((day) => day.items);
  const begin = Math.min(4, ...slots.map((s) => Math.floor(s.from / 120)));
  const finish = Math.max(11, ...slots.map((s) => Math.ceil(s.to / 120)));
  const stacked =
    !slots.length ||
    days.some((day) =>
      day.items.some(
        (s, i) =>
          s.to - s.from < 150 || (i > 0 && day.items[i - 1].to > s.from),
      ),
    );
  return {
    begin: begin * 120,
    length: (finish - begin) * 120,
    stacked,
    labels: Array.from(
      { length: finish - begin + 1 },
      (_, i) => String((begin + i) * 2).padStart(2, '0') + ':00',
    ),
  };
}
