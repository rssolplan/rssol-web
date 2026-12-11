import useHomePage from "../../hooks/useHomePage.js";
import BellIcon from "../../assets/icons/BellIcon.jsx";
import Footer from "../../components/layout/footer/Footer.jsx";
import HomeHeader from "../../components/home/HomeHeader.jsx";
import WorkInfoCard from "../../components/home/WorkInfoCard.jsx";
import TasksCard from "../../components/home/TasksCard.jsx";
import MiniTimeline from "../../components/home/MiniTimeline.jsx";
import HomeSidebar from "../../components/home/HomeSidebar.jsx";
import AppOnlyModal from "../../components/home/AppOnlyModal.jsx";
import "../../styles/scheduleWorkspace.css";
import "../../styles/shiftChanges.css";

function EmpHome() {
  const {
    today,
    activeStore,
    setActiveStore,
    todaySchedules,
    todayShift,
    todos,
    toggleTodo,
    sidebarOpen,
    setSidebarOpen,
    isAppModalOpen,
    setIsAppModalOpen,
    attendance,
    attendanceState,
    handleCheckIn,
    handleCheckOut,
    navigate,
  } = useHomePage("employee");

  return (
    <div className="w-full h-full flex flex-col bg-white font-Pretendard">
      <HomeHeader
        storeName={activeStore?.name}
        onMenuClick={() => setSidebarOpen(true)}
        rightIcon={<BellIcon />}
        onRightClick={() => navigate("/employee/notification")}
      />

      <main className="flex-1 flex flex-col overflow-y-auto overflow-x-hidden px-[16px] pt-[8px] pb-[16px]">
        <p className="text-[14px] font-[600] leading-[20px] mb-[12px] text-left">
          {today.format("M월 D일")}
        </p>

        <div className="shift-change-links">
          <button type="button" className="schedule-button" onClick={() => navigate('/employee/shift-changes')}>대타 요청·추가 근무 수락</button>
          <button type="button" className="schedule-button" onClick={() => navigate('/employee/schedule/modifying')}>가능시간·확정 근무 조회</button>
          <button type="button" className="schedule-button" onClick={() => navigate('/employee/manage')}>근무 기록·예상 급여</button>
        </div>
        <WorkInfoCard
          todayShift={todayShift}
          onCheckIn={handleCheckIn}
          onCheckOut={handleCheckOut}
          attendance={attendance}
          sync={attendanceState}
          onCorrection={() => navigate("/employee/attendance-corrections")}
        />
        <TasksCard
          todos={todos}
          onToggle={toggleTodo}
          onCardClick={() => navigate("/employee/todo")}
        />
        <MiniTimeline className="flex-1" schedules={todaySchedules} />
      </main>

      <Footer />

      <HomeSidebar
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        activeStore={activeStore}
        setActiveStore={setActiveStore}
        setSidebarOpen={setSidebarOpen}
        role="EMPLOYEE"
      />

      <AppOnlyModal
        isOpen={isAppModalOpen}
        onClose={() => setIsAppModalOpen(false)}
      />
    </div>
  );
}

export default EmpHome;
