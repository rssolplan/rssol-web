import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import dayjs from "dayjs";
import "dayjs/locale/ko";
import DayCalendar from "../../../components/calendar/DayCalendar.jsx";
import WeekCalendar from "../../../components/calendar/WeekCalendar.jsx";
import DateNavigation from "../../../components/common/DateNavigation.jsx";
import PillToggle from "../../../components/common/PillToggle.jsx";
import RoundTag from "../../../components/common/RoundTag.jsx";
import MessageModal from "../../../components/common/MessageModal.jsx";
import Toast from "../../../components/common/Toast.jsx";
import Button from "../../../components/common/Button.jsx";
import HomeHeader from "../../../components/home/HomeHeader.jsx";
import HomeSidebar from "../../../components/home/HomeSidebar.jsx";
import BellIcon from "../../../assets/icons/BellIcon.jsx";
import Footer from "../../../components/layout/footer/Footer.jsx";
import { getMyScheduleByPeriod } from "../../../services/WorkShiftService.js";
import { getActiveStore } from "../../../services/MypageService.js";

dayjs.locale("ko");

function EmpCalendar() {
  const navigate = useNavigate();
  const today = dayjs();
  const [selectedKey, setSelectedKey] = useState("1");
  const [currentDate, setCurrentDate] = useState(today);

  const formattedCurrentDate = currentDate.format("YYYY.MM.DD(dd)");
  const startOfWeek = currentDate.startOf("week");
  const formattedCurrentWeek = `${startOfWeek.format("YYYY.MM.DD")} - ${startOfWeek.add(6, "day").format("YYYY.MM.DD")}`;

  // 데이터 상태
  const [activeStore, setActiveStore] = useState({ storeId: null, name: "" });
  const [selectedCalendarEvent, setSelectedCalendarEvent] = useState(null);
  const [eventData, setEventData] = useState();
  const [dayWorkers, setDayWorkers] = useState([]);
  const [dayEvents, setDayEvents] = useState([]);
  const [weekWorkers, setWeekWorkers] = useState([]);
  const [weekEvents, setWeekEvents] = useState([]);

  // 모달/토스트 상태
  const [isEventToastOpen, setIsEventToastOpen] = useState(false);
  const [isMsgOpen, setIsMsgOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // 활성 매장 로딩
  useEffect(() => {
    (async () => {
      try {
        const active = await getActiveStore();
        setActiveStore(active);
      } catch (error) {
        console.error("활성 매장 조회 실패:", error?.response?.status ?? "unknown");
      }
    })();
  }, []);

  // 일간: 내 스케줄 조회 → 매장별 데이터로 변환
  useEffect(() => {
    if (selectedKey !== "1") return;
    (async () => {
      try {
        const dateStr = currentDate.format("YYYY-MM-DD");
        const response = await getMyScheduleByPeriod(dateStr, dateStr);
        if (response && response.length > 0) {
          const uniqueStores = Array.from(
            new Map(
              response.map((s) => [
                s.storeId,
                { userStoreId: s.storeId, username: s.storeName },
              ]),
            ).values(),
          );
          setDayWorkers(uniqueStores);
          setDayEvents(
            response.map((s) => ({
              id: s.id,
              userStoreId: s.storeId,
              username: s.storeName,
              start: s.startDatetime,
              end: s.endDatetime,
            })),
          );
        }
      } catch (error) {
        console.error("일간 스케줄 조회 실패:", error?.response?.status ?? "unknown");
      }
    })();
  }, [currentDate, selectedKey]);

  // 주간: 내 스케줄 조회 → 매장별 데이터로 변환
  useEffect(() => {
    if (selectedKey !== "2") return;
    (async () => {
      try {
        const weekStart = currentDate.startOf("week");
        const response = await getMyScheduleByPeriod(
          weekStart.format("YYYY-MM-DD"),
          weekStart.add(6, "day").format("YYYY-MM-DD"),
        );
        if (response && response.length > 0) {
          const uniqueStores = Array.from(
            new Map(
              response.map((s) => [
                s.storeId,
                { userStoreId: s.storeId, username: s.storeName },
              ]),
            ).values(),
          );
          setWeekWorkers(uniqueStores);
          setWeekEvents(
            response.map((s) => ({
              id: s.id,
              userStoreId: s.storeId,
              username: s.storeName,
              start: s.startDatetime,
              end: s.endDatetime,
            })),
          );
        }
      } catch (error) {
        console.error("주간 스케줄 조회 실패:", error?.response?.status ?? "unknown");
      }
    })();
  }, [currentDate, selectedKey]);

  const handleViewChange = (key) => {
    setSelectedKey(key);
    setCurrentDate(today);
  };

  const handleEventClick = (e) => {
    setSelectedCalendarEvent(e);
    setEventData({
      id: e.id,
      storeName: e.username,
      start: dayjs(e.start),
      end: dayjs(e.end),
    });
    setIsEventToastOpen(true);
  };

  const handleRequestSub = () => {
    setIsEventToastOpen(false);
    navigate(`/employee/shift-changes?shift=${encodeURIComponent(eventData.id)}&kind=SWAP`);
  };

  return (
    <div className="w-full h-full flex flex-col bg-white font-Pretendard relative">
      <HomeHeader
        storeName={activeStore?.name || ""}
        onMenuClick={() => setSidebarOpen(true)}
        rightIcon={<BellIcon />}
        onRightClick={() => navigate("/employee/notification")}
      />

      <main className="flex-1 flex flex-col overflow-y-auto overflow-x-hidden scrollbar-hide">
        <div className="flex-1 flex flex-col">
          {selectedKey === "1" ? (
            <div className="w-full h-full flex flex-col py-5 px-[16px]">
              <DateNavigation
                label={formattedCurrentDate}
                onPrev={() => setCurrentDate(currentDate.subtract(1, "day"))}
                onNext={() => setCurrentDate(currentDate.add(1, "day"))}
              />
              <DayCalendar
                className="flex-1"
                key={`day-${currentDate.format("YYYY-MM-DD")}`}
                date={currentDate}
                onEventClick={handleEventClick}
                selectedEventProp={selectedCalendarEvent}
                setSelectedEventProp={setSelectedCalendarEvent}
                externalWorkers={dayWorkers}
                externalEvents={dayEvents}
                hideLabels
              />
            </div>
          ) : (
            <div className="w-full h-full flex flex-col py-5 px-[16px]">
              <DateNavigation
                label={formattedCurrentWeek}
                onPrev={() => setCurrentDate(currentDate.subtract(1, "week"))}
                onNext={() => setCurrentDate(currentDate.add(1, "week"))}
              />
              <WeekCalendar
                className="flex-1"
                key={`week-${currentDate.format("YYYY-MM-DD")}`}
                date={currentDate}
                onEventClick={handleEventClick}
                selectedEventProp={selectedCalendarEvent}
                setSelectedEventProp={setSelectedCalendarEvent}
                externalWorkers={weekWorkers}
                externalEvents={weekEvents}
              />
            </div>
          )}

          {/* 대타 요청 토스트 */}
          {isEventToastOpen && (
            <Toast
              isOpen={isEventToastOpen}
              onClose={() => setIsEventToastOpen(false)}
            >
              <div className="flex flex-col gap-4">
                <div className="flex flex-col justify-center items-center gap-2">
                  <p className="text-[16px] font-[600]">대타 요청하기</p>
                  <p className="text-[12px] font-[400]">
                    서버의 확정 근무를 확인하고 대타 요청을 등록합니다.
                  </p>
                </div>
                <div className="flex flex-row items-center justify-center w-full gap-5">
                  <RoundTag className="!text-[12px] !font-[400] !px-2 !py-[1.5px]">
                    {eventData.storeName}
                  </RoundTag>
                  <span className="text-[14px] font-[500]">
                    {eventData.start.format("dd(DD) HH:mm-")}
                    {eventData.end.format("HH:mm")}
                  </span>
                </div>
                <Button
                  className="w-full h-[48px] text-[16px] font-[600]"
                  onClick={handleRequestSub}
                >
                  요청 화면 열기
                </Button>
              </div>
            </Toast>
          )}
          <MessageModal
            message="요청이 완료되었어요."
            isOpen={isMsgOpen}
            onClose={() => setIsMsgOpen(false)}
          />
        </div>
      </main>

      {/* 일간/주간 토글 + 추가 버튼 (네비바 위 플로팅) */}
      <div className="absolute bottom-[68px] left-0 w-full flex flex-row items-center justify-center px-4 pointer-events-none z-10">
        <div className="flex-1" />
        <div className="pointer-events-auto">
          <PillToggle
            tabs={[
              { key: "1", label: "일간" },
              { key: "2", label: "주간" },
            ]}
            activeKey={selectedKey}
            onChange={handleViewChange}
          />
        </div>
        <div className="flex-1" />
      </div>

      <Footer />
      <HomeSidebar
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        activeStore={activeStore}
        setActiveStore={setActiveStore}
        setSidebarOpen={setSidebarOpen}
        role="EMPLOYEE"
      />
    </div>
  );
}

export default EmpCalendar;
