import dayjs from "dayjs";

// The period API returns overlapping intervals. A midnight end belongs only to the previous day.
export function shiftsByCalendarDay(items, first, last) {
  const days = {};
  for (const shift of [...items].sort((a, b) => a.startDatetime.localeCompare(b.startDatetime))) {
    if (shift.shiftStatus === "CANCELED") continue;
    const start = dayjs(shift.startDatetime);
    const end = dayjs(shift.endDatetime);
    if (!start.isValid() || !end.isAfter(start)) throw new Error("근무 시각을 확인해 주세요.");
    const from = start.format("YYYY-MM-DD");
    const until = end.subtract(1, "millisecond").format("YYYY-MM-DD");
    for (let day = dayjs(from > first ? from : first); ; day = day.add(1, "day")) {
      const key = day.format("YYYY-MM-DD");
      if (key > last || key > until) break;
      (days[key] ||= []).push(shift);
    }
  }
  return days;
}
