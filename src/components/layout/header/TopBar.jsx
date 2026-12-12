import { useLocation, useNavigate } from "react-router-dom";
import { ChevronLeft } from "lucide-react";
export default function TopBar({ title, onBack, children }) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const back =
    onBack ||
    (() =>
      window.history.state?.idx > 0
        ? navigate(-1)
        : navigate(pathname.startsWith("/owner") ? "/owner" : "/employee", {
            replace: true,
          }));
  return (
    <header className="detail-header">
      <button
        className="circle-action"
        type="button"
        aria-label="뒤로 가기"
        onClick={back}
      >
        <ChevronLeft size={20} />
      </button>
      <strong>{title}</strong>
      {children}
    </header>
  );
}
