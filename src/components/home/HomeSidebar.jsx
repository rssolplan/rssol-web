import { AnimatePresence, motion } from "framer-motion";
import { useNavigate } from "react-router-dom";
import { Settings } from "lucide-react";
import { useEffect, useState } from "react";
import { X, ChevronRight } from "lucide-react";
import RolePortrait from "../common/RolePortrait.jsx";

import { logout } from "../../services/AuthService.js";
import {
  changeActiveStore,
  getOwnerStoreList,
  getOwnerProfile,
  getStaffProfile,
  getStaffStoreList,
} from "../../services/MypageService.js";

function HomeSidebar({
  isOpen,
  onClose,
  activeStore,
  setActiveStore,
  role,
  setSidebarOpen,
}) {
  const navigate = useNavigate();
  const [storeList, setStoreList] = useState(null);
  const [profile, setProfile] = useState(null);
  const [error, setError] = useState("");
  const [switching, setSwitching] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const portraitRole = profile?.displayRole === "MANAGER" ? "manager" : role === "OWNER" ? "owner" : "employee";
  const menuItems =
    role === "OWNER"
      ? [
          {
            label: "직원관리",
            onClick: () => {
              setSidebarOpen(false);
              navigate("/owner/manage/employee");
            },
          },
          {
            label: "근무 기록·예상 급여",
            onClick: () => {
              setSidebarOpen(false);
              navigate("/owner/manage/wage");
            },
          },
        ]
      : [
          {
            label: "근무 기록·예상 급여",
            onClick: () => {
              setSidebarOpen(false);
              navigate("/employee/manage");
            },
          },
        ];

  useEffect(() => {
    if (!isOpen) return;
    let current = true;
    const owner = role === "OWNER";
    setError("");
    setStoreList(null);
    setProfile(null);
    Promise.allSettled([
      owner ? getOwnerStoreList() : getStaffStoreList(),
      owner ? getOwnerProfile() : getStaffProfile(),
    ]).then(([stores, person]) => {
      if (!current) return;
      if (stores.status === "fulfilled") setStoreList(stores.value);
      if (person.status === "fulfilled") setProfile(person.value);
      if (stores.status === "rejected" || person.status === "rejected")
        setError("매장 또는 프로필 정보를 불러오지 못했어요.");
    });
    return () => { current = false; };
  }, [isOpen, role, attempt]);

  const handleLogout = async () => {
    try {
      await logout();
      setSidebarOpen(false);
      navigate("/");
    } catch (error) {
      console.error("로그아웃 실패:", error?.response?.status ?? "unknown");
    }
  };

  const handleMypage = () => {
    setSidebarOpen(false);
    navigate(`/${role.toLowerCase()}/mypage`);
  };

  const handleStoreChange = async (newStore) => {
    if (switching) return;
    if (activeStore?.storeId === newStore.storeId) { onClose(); return; }
    setSwitching(true);
    try {
      const active = await changeActiveStore(newStore.storeId);
      setSidebarOpen(false);
      setActiveStore(active);
    } catch {
      setError("매장을 전환하지 못했어요. 연결 상태를 확인한 뒤 다시 선택해 주세요.");
    } finally {
      setSwitching(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    const close = e => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown",close);
  }, [isOpen,onClose]);

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 0.5 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black z-40"
            onClick={onClose}
          />
          <motion.aside
            initial={{ x: "-100%" }}
            animate={{ x: 0 }}
            exit={{ x: "-100%" }}
            transition={{ type: "tween", duration: 0.25 }}
            aria-label="매장 전환 메뉴" className="store-drawer">
            <div className="drawer-heading"><h2>내 매장</h2><button className="circle-action" type="button" aria-label="닫기" onClick={onClose}><X size={19}/></button></div>
            <div className="drawer-hero"><RolePortrait role={portraitRole} photo={profile?.profileImageUrl}/><div>
              <small>{{ owner: "사장님", manager: "매니저", employee: "알바생" }[portraitRole]}</small>
              <strong>{profile?.username}</strong><span>{activeStore?.name}</span>
            </div></div>
            {error && <p role="alert" className="ui-notice">{error} <button onClick={() => setAttempt(n => n + 1)}>다시 확인</button></p>}
            <h3>등록 매장 {storeList && storeList.length + "곳"}</h3><div className="link-list">{storeList?.map(store =>
              <button type="button" key={store.storeId} disabled={switching} onClick={() => handleStoreChange(store)}>{store.name}
                {Number(store.storeId) === Number(activeStore?.storeId) ? <small>현재 매장</small> : <ChevronRight size={16}/>}</button>)}</div>
            <h3>관리 메뉴</h3><div className="link-list">
              {menuItems.map(item => <button type="button" key={item.label} onClick={item.onClick}>{item.label}<ChevronRight size={16}/></button>)}
              {role === "OWNER" && <button type="button" onClick={() => navigate("/owner/store-settings")}>매장 설정<Settings size={16}/></button>}
              <button type="button" onClick={() => navigate(role === "OWNER" ? "/owner/mypage/managestore" : "/employee/mypage/managestore")}>등록 매장 관리<ChevronRight size={16}/></button>
              <button type="button" onClick={handleMypage}>내 정보 수정<ChevronRight size={16}/></button>
              <button type="button" onClick={handleLogout}>로그아웃</button></div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}

export default HomeSidebar;
