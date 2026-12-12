import dayjs from "dayjs";
import "dayjs/locale/ko";
import { Bell, ChevronRight } from "lucide-react";
import { Link } from "react-router-dom";
import useHomePage from "../../hooks/useHomePage.js";
import Footer from "../layout/footer/Footer.jsx";
import HomeHeader from "./HomeHeader.jsx";
import HomeSidebar from "./HomeSidebar.jsx";
import RolePortrait from "../common/RolePortrait.jsx";
import WorkInfoCard from "./WorkInfoCard.jsx";
import TasksCard from "./TasksCard.jsx";
import MiniTimeline from "./MiniTimeline.jsx";
import AppOnlyModal from "./AppOnlyModal.jsx";
import DemoResetPanel from "./DemoResetPanel.jsx";

export default function RoleHome({ role }) {
  const home = useHomePage(role);
  const { activeStore, todayShift, profile, loadError } = home;
  const owner = role === "owner";
  const displayRole = profile?.displayRole === "MANAGER" ? "manager" : role;
  const roleLabel = { owner: "사장님", manager: "매니저", employee: "알바생" }[
    displayRole
  ];
  const links = owner
    ? [
        ["대타·추가 인력 승인", "shift-changes"],
        ["근무표 요청·확정", "schedule/list"],
        ["근무 기록·예상 급여", "manage/wage"],
        ["근태 정정 요청", "attendance-corrections"],
      ]
    : [
        ["대타 요청·추가 근무", "shift-changes"],
        ["가능시간·확정 근무", "schedule/modifying"],
        ["근무 기록·예상 급여", "manage"],
        ["근태 정정 요청", "attendance-corrections"],
      ];
  return (
    <div className="home-page">
      <HomeHeader
        storeName={activeStore?.name}
        onMenuClick={() => home.setSidebarOpen(true)}
        rightIcon={<Bell size={19} />}
        onRightClick={() =>
          home.navigate(
            owner ? "/owner/notification/home" : "/employee/notification",
          )
        }
      />
      <main className="home-scroll">
        <div className="home-content">
          <h1>오늘의 근무</h1>
          <div className="home-grid">
            <div className="home-primary">
              <section className="work-hero">
                <div>
                  <p>{home.today.locale("ko").format("M월 D일 dddd")}</p>
                  <h2>
                    {todayShift
                      ? dayjs(todayShift.startDatetime).format("HH:mm") +
                        " – " +
                        dayjs(todayShift.endDatetime).format("HH:mm")
                      : loadError
                        ? "근무 조회 필요"
                        : home.ready
                          ? "오늘 근무 없음"
                          : "근무 확인 중"}
                  </h2>
                  <p>{roleLabel}님, 반가워요!</p>
                </div>
                <Link to={`/${role}/mypage`} aria-label="내 프로필">
                  <RolePortrait
                    role={displayRole}
                    photo={profile?.profileImageUrl}
                  />
                </Link>
              </section>
              {loadError && (
                <p role="alert" className="ui-notice">
                  {loadError} <button onClick={home.reload}>다시 확인</button>
                </p>
              )}
              <WorkInfoCard
                attendance={home.attendance}
                sync={home.attendanceState}
                onCheckIn={home.handleCheckIn}
                onCheckOut={home.handleCheckOut}
                onCorrection={() =>
                  home.navigate(`/${role}/attendance-corrections`)
                }
              />
            </div>
            <div className="home-secondary">
              <section>
                <h3>바로가기</h3>
                <div className="link-list">
                  {links.map(([label, path]) => (
                    <Link key={path} to={`/${role}/${path}`}>
                      {label}
                      <ChevronRight size={16} />
                    </Link>
                  ))}
                </div>
              </section>
              <TasksCard
                tasks={home.tasks}
                onCardClick={() => home.navigate(`/${role}/todo`)}
              />
              <MiniTimeline schedules={home.todaySchedules} />
              {owner && <DemoResetPanel userId={profile?.userId} storeId={activeStore?.storeId} />}
            </div>
          </div>
        </div>
      </main>
      <Footer />
      <HomeSidebar
        isOpen={home.sidebarOpen}
        onClose={() => home.setSidebarOpen(false)}
        activeStore={activeStore}
        setActiveStore={home.setActiveStore}
        setSidebarOpen={home.setSidebarOpen}
        role={owner ? "OWNER" : "EMPLOYEE"}
      />
      <AppOnlyModal
        isOpen={home.isAppModalOpen}
        onClose={() => home.setIsAppModalOpen(false)}
      />
    </div>
  );
}
