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

function OwnerHome() {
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
  } = useHomePage("owner");

  return (
    <div className="w-full h-full flex flex-col bg-white font-Pretendard">
      <HomeHeader
        storeName={activeStore?.name || "매장 이름"}
        onMenuClick={() => setSidebarOpen(true)}
        rightIcon={<BellIcon />}
        onRightClick={() => navigate("/owner/notification/home")}
      />

      <main className="flex-1 flex flex-col overflow-y-auto overflow-x-hidden px-[16px] pt-[8px] pb-[16px]">
        <p className="text-[14px] font-[600] leading-[20px] mb-[12px] text-left">
          {today.format("M월 D일")}
        </p>

        <div className="shift-change-links">
          <button type="button" className="schedule-button" onClick={() => navigate('/owner/shift-changes')}>대타·추가 인력 요청·승인</button>
          <button type="button" className="schedule-button" onClick={() => navigate('/owner/schedule/list')}>근무표 요청·확정</button>
          <button type="button" className="schedule-button" onClick={() => navigate('/owner/manage/wage')}>근무 기록·예상 급여</button>
        </div>
        <WorkInfoCard
          todayShift={todayShift}
          onCheckIn={handleCheckIn}
          onCheckOut={handleCheckOut}
          attendance={attendance}
          sync={attendanceState}
          onCorrection={() => navigate("/owner/attendance-corrections")}
        />
        <TasksCard
          todos={todos}
          onToggle={toggleTodo}
          onCardClick={() => navigate("/owner/todo")}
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
        role="OWNER"
      />

      <AppOnlyModal
        isOpen={isAppModalOpen}
        onClose={() => setIsAppModalOpen(false)}
      />
    </div>
  );
}

export default OwnerHome;
