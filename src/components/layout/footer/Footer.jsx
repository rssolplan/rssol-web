import { NavLink, useLocation } from "react-router-dom";
import { House, Calendar, SquarePen, UserRound } from "lucide-react";

const items = [
  ["", "홈", House],
  ["/calendar", "캘린더", Calendar],
  ["/todo", "할 일", SquarePen],
  ["/mypage", "내 정보", UserRound],
];
export default function Footer() {
  const { pathname } = useLocation();
  const base = pathname.startsWith("/employee") ? "/employee" : "/owner";
  return (
    <nav className="bottom-nav" aria-label="주요 메뉴">
      {items.map(([suffix, label, Icon]) => (
        <NavLink end={!suffix} key={label} to={base + suffix}>
          <Icon aria-hidden size={22} strokeWidth={1.8} />
          <span>{label}</span>
        </NavLink>
      ))}
    </nav>
  );
}
