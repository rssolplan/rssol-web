import { useNavigate } from "react-router-dom";
import { ChevronLeft } from "lucide-react";
export default function BackButton({ onClick }) {
  const navigate = useNavigate();
  return <button type="button" className="circle-action" aria-label="뒤로 가기" onClick={onClick || (() => navigate(-1))}><ChevronLeft size={20}/></button>;
}
