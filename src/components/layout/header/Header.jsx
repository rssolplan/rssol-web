import { useNavigate, useLocation } from "react-router-dom";
import LogoImage from "../../../assets/Logo.jsx";
import HeaderMenu from "./HeaderMenu.jsx";
import CalAddIcon from "../../../assets/icons/CalendarAddIcon.jsx";
import BellIcon from "../../../assets/icons/BellIcon.jsx";

function Header() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const employee = pathname.startsWith("/employee");
  return (
    <div className="w-full h-[60px] bg-white flex flex-row justify-between items-center p-5 shadow-[0_2px_7px_0_rgba(0,0,0,0.1)]">
      <div className="flex items-center"><LogoImage onClick={() => navigate(employee ? "/employee" : "/owner")} /></div>
      <div className="flex flex-row items-center gap-4">
        <HeaderMenu MenuIcon={<CalAddIcon />} onClick={() => navigate(employee ? "/employee/schedule/modifying" : "/owner/schedule/list")} />
        <HeaderMenu MenuIcon={<BellIcon />} onClick={() => navigate(employee ? "/employee/notification" : "/owner/notification/home")} />
      </div>
    </div>
  );
}
export default Header;
