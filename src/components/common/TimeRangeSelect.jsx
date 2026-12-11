import TimeSelect from "./TimeSelect.jsx";

function TimeRangeSelect({ label, start, end, onStartChange, onEndChange }) {
  return (
    <div className="flex items-center gap-2">
      <TimeSelect label={`${label} 시작 시간`} value={start} onChange={onStartChange} />
      <span className="text-[14px] text-[#87888c]">-</span>
      <TimeSelect label={`${label} 종료 시간`} value={end} onChange={onEndChange} />
    </div>
  );
}

export default TimeRangeSelect;
