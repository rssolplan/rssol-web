import { CheckCircleFilled } from "@ant-design/icons";

function ToggleHeader({ enabled, onToggle, title, children }) {
  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        aria-pressed={enabled}
        onClick={onToggle}
        className="inline-flex min-h-8 items-center gap-2 shrink-0 text-[16px] font-[600] whitespace-nowrap"
      >
        <CheckCircleFilled
          aria-hidden="true"
          style={{ fontSize: "20px", color: enabled ? "#3370FF" : "#D9D9D9" }}
        />
        {title}
      </button>
      {children}
    </div>
  );
}

export default ToggleHeader;
