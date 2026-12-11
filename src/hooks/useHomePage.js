/**
 * 홈 화면 공통 로직 훅 (OwnerHome, EmpHome 공유)
 *
 * @param {"owner"|"employee"} role - 사용자 역할
 */
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import dayjs from "dayjs";
import { logout } from "../services/AuthService.js";
import useAttendance from "./useAttendance.js";

import {
  getActiveStore,
  getOwnerProfile, getStaffProfile,
  getOwnerStoreList,
  getStaffStoreList,
  changeActiveStore,
} from "../services/MypageService.js";
import {
  getScheduleByPeriod,
  getMyScheduleByPeriod,
} from "../services/WorkShiftService.js";
import { getTodos, toggleTodoComplete } from "../services/TodoService.js";

export default function useHomePage(role) {
  const navigate = useNavigate();
  const today = dayjs();

  const [activeStore, setActiveStore] = useState({ storeId: null, name: "" });
  const [storeList, setStoreList] = useState([]);
  const [todaySchedules, setTodaySchedules] = useState([]);
  const [myTodayShift, setMyTodayShift] = useState(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isAppModalOpen, setIsAppModalOpen] = useState(false);
  const [todos, setTodos] = useState({ STORE: [], HANDOVER: [], PERSONAL: [] });
  const attendanceState = useAttendance(activeStore.storeId);

  const [profile, setProfile] = useState(null);
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [revision, setRevision] = useState(0);
  const date = today.format("YYYY-MM-DD");
  useEffect(() => {
    let current = true;
    setReady(false);
    setLoadError("");
    async function load() {
      try {
        const active = await getActiveStore();
        if (!current) return;
        setActiveStore(active);
        const results = await Promise.allSettled([
          getMyScheduleByPeriod(date, date), role === "owner" ? getScheduleByPeriod(date, date) : Promise.resolve(null),
          getTodos(date), role === "owner" ? getOwnerProfile() : getStaffProfile(),
          role === "owner" ? getOwnerStoreList() : getStaffStoreList(),
        ]);
        if (!current) return;
        const [mine, shifts, tasks, person, stores] = results.map(result => result.status === "fulfilled" ? result.value : null);
        setMyTodayShift(mine?.[0] || null);
        setTodaySchedules((role === "owner" ? shifts : mine) || []);
        if (tasks) setTodos({ STORE: tasks.storeTodos || [], HANDOVER: tasks.handoverTodos || [], PERSONAL: tasks.personalTodos || [] });
        setProfile(person); setStoreList(stores || []);
        if (results.some(result => result.status === "rejected")) setLoadError("일부 근무 정보를 불러오지 못했어요.");
      } catch {
        if (current) setLoadError("매장 정보를 불러오지 못했어요.");
      } finally { if (current) setReady(true); }
    }
    void load();
    return () => { current = false; };
  }, [date, role, revision]);

  const todayShift = myTodayShift;

  /* ── 할 일 토글 ── */
  const toggleTodo = async (id) => {
    try {
      await toggleTodoComplete(id);
      setTodos((prev) => {
        const updated = {};
        for (const key of Object.keys(prev)) {
          updated[key] = prev[key].map((t) =>
            t.id === id ? { ...t, completed: !t.completed } : t,
          );
        }
        return updated;
      });
    } catch (error) {
      console.error("할 일 토글 실패:", error?.response?.status ?? "unknown");
    }
  };


  /* ── 매장 전환 ── */
  const handleStoreChange = async (storeId) => {
    try {
      const res = await changeActiveStore(storeId);
      setActiveStore({ storeId: res.storeId, name: res.name });
      setSidebarOpen(false);
    } catch (error) {
      console.error("매장 전환 실패:", error?.response?.status ?? "unknown");
    }
  };

  /* ── 로그아웃 ── */
  const handleLogout = async () => {
    await logout();
    navigate("/login", { replace: true });
  };

  return {
    today, profile, ready, loadError, reload: () => setRevision(value => value + 1),
    activeStore,
    setActiveStore,
    storeList,
    todaySchedules,
    todayShift,
    todos,
    toggleTodo,
    attendance: attendanceState.attendance,
    attendanceState,
    sidebarOpen,
    setSidebarOpen,
    isAppModalOpen,
    setIsAppModalOpen,
    handleCheckIn: attendanceState.checkIn,
    handleCheckOut: attendanceState.checkOut,
    handleStoreChange,
    handleLogout,
    navigate,
  };
}
