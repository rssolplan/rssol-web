import { Routes, Route, useLocation, useNavigate } from "react-router-dom";
import "./App.css";
import "./index.css";

import OwnerNavigation from "./components/layout/OwnerNavigation.jsx";
import Header from "./components/layout/header/Header.jsx";
import Footer from "./components/layout/footer/Footer.jsx";

import Login from "./pages/auth/Login.jsx";
import Onboarding from "./pages/auth/Onboarding.jsx";
import KakaoCallback from "./pages/auth/KakaoCallback.jsx";
import OwnerPage from "./pages/owner/mypage/OwnerPage.jsx";
import OwnerManageStore from "./pages/owner/mypage/ManageStore.jsx";
import OwnerCalendar from "./pages/owner/calendar/OwnerCalendar.jsx";
import EmpCalendar from "./pages/employee/calendar/EmpCalendar.jsx";
import EmployeePage from "./pages/employee/mypage/EmployeePage.jsx";
import EmpManageStore from "./pages/employee/mypage/ManageStore.jsx";
import EmpNotification from "./pages/employee/notification/EmpNotification.jsx";
import NotificationHome from "./pages/owner/notification/NotificationHome.jsx";
import NotificationCheck from "./pages/owner/notification/NotificationCheck.jsx";
import EmpModifying from "./pages/employee/schedule/EmpModifying.jsx";
import AddSchedule from "./pages/owner/schedule/AddSchedule.jsx";
import GenSchedule from "./pages/owner/schedule/GenSchedule.jsx";
import CandidateSchedule from "./pages/owner/schedule/CandidateSchedule.jsx";
import OwnerSchedule from "./pages/owner/schedule/OwnerSchedule.jsx";
import ScheduleList from "./pages/owner/schedule/ScheduleList.jsx";
import AllStaff from "./pages/owner/manage/AllStaff.jsx";
import ManageWage from "./pages/owner/manage/ManageWage.jsx";
import EmployeeProfile from "./pages/owner/manage/EmployeeProfile.jsx";
import ManageSalary from "./pages/employee/manage/manageSalary.jsx";
import OwnerHome from "./pages/owner/OwnerHome.jsx";
import StoreSettings from "./pages/owner/StoreSettings.jsx";
import EmpHome from "./pages/employee/EmpHome.jsx";
import OwnerTodo from "./pages/owner/OwnerTodo.jsx";
import EmployeeTodo from "./pages/employee/EmployeeTodo.jsx";

import SessionBoundary from "./components/login/SessionBoundary.jsx";
import AttendanceCorrections from "./pages/attendance/AttendanceCorrections.jsx";
import ShiftChangesWorkspace from "./pages/shiftChanges/ShiftChangesWorkspace.jsx";
import DemoSession from './pages/auth/DemoSession.jsx';
import { isDemoTab } from './services/authStorage.js';
import { clearSession } from './services/session.js';

function App() {
  const location = useLocation();
  const navigate = useNavigate();
  const demoTab = isDemoTab();
  const ownerRoute = location.pathname === "/owner" ||
    location.pathname.startsWith("/owner/") || location.pathname === "/calAdd";
  const hideLayoutPages = [
    "/",
    "/login",
    "/onboarding",
    "/auth/kakao/callback",
    "/demo/session",
    "/owner/schedule/add",
    "/calAdd",
    "/owner/schedule/gen",
    "/owner/schedule/candidate",
    "/employee/schedule/modifying",
    "/owner/schedule/my",
    "/owner/schedule/list",
    "/employee/notification",
    "/owner/notification/home",
    "/owner/notification/check",
    "/employee/notification",
    "/owner/store-settings",
    "/owner/manage/employee",
    "/owner/attendance-corrections",
    "/employee/attendance-corrections",
    "/owner/shift-changes",
    "/employee/shift-changes",
    "/owner/manage/wage",
    "/employee/manage",
    "/owner/calendar",
    "/employee/calendar",
    "/owner/todo",
    "/employee/todo",
    "/owner/mypage",
    "/employee/mypage",
  ];

  const hideLayout =
    location.pathname === "/employee" ||
    location.pathname === "/owner" ||
    location.pathname.startsWith("/owner/manage/employee/") ||
    hideLayoutPages.some((p) =>
      p === "/" ? location.pathname === "/" : location.pathname.startsWith(p),
    );

  return (
    <SessionBoundary>
    <div className="app-shell" data-route={location.pathname} data-demo-session={demoTab} data-owner={ownerRoute || undefined}>
      {ownerRoute && <OwnerNavigation />}
      {demoTab && location.pathname !== '/demo/session' && <aside className="demo-session-bar">
        <span>직원 시연 · 가상 계정</span>
        <button type="button" onClick={() => { clearSession(); navigate('/demo/session', { replace: true }); }}>시연 종료</button>
      </aside>}
      {!hideLayout && <Header />}

      <div className="route-view" key={location.pathname}>
        <Routes>
          <Route path="/" element={<Login />} />
          <Route path="/login" element={<Login />} />
          <Route path="/onboarding" element={<Onboarding />} />
          <Route path="/auth/kakao/callback" element={<KakaoCallback />} />
          <Route path="/demo/session" element={<DemoSession />} />

          {/* 홈화면 */}
          <Route path="/owner" element={<OwnerHome />} />
          <Route path="/employee" element={<EmpHome />} />
          <Route path="/owner/attendance-corrections" element={<AttendanceCorrections />} />
          <Route path="/employee/attendance-corrections" element={<AttendanceCorrections />} />
          <Route path="/owner/shift-changes" element={<ShiftChangesWorkspace />} />
          <Route path="/employee/shift-changes" element={<ShiftChangesWorkspace />} />

          {/* 매장 설정 */}
          <Route path="/owner/store-settings" element={<StoreSettings />} />

          {/* 마이페이지 */}
          <Route path="/owner/mypage" element={<OwnerPage />} />
          <Route
            path="/owner/mypage/managestore"
            element={<OwnerManageStore />}
          />
          <Route path="/employee/mypage" element={<EmployeePage />} />
          <Route
            path="/employee/mypage/managestore"
            element={<EmpManageStore />}
          />

          {/* 캘린더 */}
          <Route path="/employee/calendar" element={<EmpCalendar />} />
          <Route path="/owner/calendar" element={<OwnerCalendar />} />

          {/* 할 일 */}
          <Route path="/employee/todo" element={<EmployeeTodo />} />
          <Route path="/owner/todo" element={<OwnerTodo />} />

          {/* 근무표생성 */}
          <Route
            path="/employee/schedule/modifying"
            element={<EmpModifying />}
          />
          <Route path="/calAdd" element={<AddSchedule />} />
          <Route path="/owner/schedule/add" element={<AddSchedule />} />
          <Route path="/owner/schedule/gen" element={<GenSchedule />} />
          <Route
            path="/owner/schedule/candidate"
            element={<CandidateSchedule />}
          />
          <Route path="/owner/schedule/my" element={<OwnerSchedule />} />
          <Route path="/owner/schedule/list" element={<ScheduleList />} />

          {/* 알림 */}
          <Route path="/employee/notification" element={<EmpNotification />} />
          <Route
            path="/owner/notification/home"
            element={<NotificationHome />}
          />
          <Route
            path="/owner/notification/check"
            element={<NotificationCheck />}
          />

          {/*관리 페이지 */}
          <Route path="/owner/manage/employee" element={<AllStaff />} />
          <Route
            path="/owner/manage/employee/:userStoreId"
            element={<EmployeeProfile />}
          />
          <Route path="/owner/manage/wage" element={<ManageWage />} />
          <Route path="/employee/manage" element={<ManageSalary />} />
        </Routes>
      </div>

      {!hideLayout && <Footer />}
    </div>
    </SessionBoundary>
  );
}

export default App;
