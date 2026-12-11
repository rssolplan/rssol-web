// 시간 옵션 (30분 단위)
const timeOptions = [];
for (let h = 0; h < 24; h++) {
  for (let m = 0; m < 60; m += 30) {
    timeOptions.push(
      `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`,
    );
  }
}

function TimeSelect({ label, value, onChange }) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="min-h-8 bg-transparent border-0 py-1 text-[14px] cursor-pointer focus-visible:outline-2 focus-visible:outline-blue-700"
    >
      <option value="" disabled>시간 선택</option>
      {value && !timeOptions.includes(value) && <option value={value}>{value}</option>}
      {timeOptions.map((t) => (
        <option key={t} value={t}>
          {t}
        </option>
      ))}
    </select>
  );
}

export { timeOptions };
export default TimeSelect;
