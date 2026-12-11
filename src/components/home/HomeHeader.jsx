import { Menu } from "lucide-react";

export default function HomeHeader({
  storeName,
  onMenuClick,
  rightIcon,
  onRightClick,
}) {
  return (
    <header className="store-header">
      <button
        type="button"
        className="circle-action"
        onClick={onMenuClick}
        aria-label="매장 메뉴"
      >
        <Menu size={17} />
      </button>
      <strong>{storeName || "내 매장"}</strong>
      {rightIcon && (
        <button
          type="button"
          className="circle-action"
          onClick={onRightClick}
          aria-label="알림 열기"
        >
          {rightIcon}
        </button>
      )}
    </header>
  );
}
