export default function PillToggle({ tabs, activeKey, onChange }) {
  return (
    <div className="calendar-modes" aria-label="보기 선택">
      {tabs.map(tab => (
        <button type="button" key={tab.key} aria-pressed={activeKey === tab.key} onClick={() => onChange(tab.key)}>
          {tab.label}
        </button>
      ))}
    </div>
  );
}
