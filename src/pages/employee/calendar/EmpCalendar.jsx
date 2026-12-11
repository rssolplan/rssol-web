import { useState } from "react";
import { useNavigate } from "react-router-dom";
import dayjs from "dayjs";
import "dayjs/locale/ko";
import WorkCalendarView from "../../../components/calendar/WorkCalendarView.jsx";
import CalendarControls from "../../../components/calendar/CalendarControls.jsx";

import RoundTag from "../../../components/common/RoundTag.jsx";
import MessageModal from "../../../components/common/MessageModal.jsx";
import Toast from "../../../components/common/Toast.jsx";
import Button from "../../../components/common/Button.jsx";
import HomeHeader from "../../../components/home/HomeHeader.jsx";
import HomeSidebar from "../../../components/home/HomeSidebar.jsx";
import BellIcon from "../../../assets/icons/BellIcon.jsx";
import Footer from "../../../components/layout/footer/Footer.jsx";
import useCalendarStore from "../../../hooks/useCalendarStore.js";

dayjs.locale("ko");

function EmpCalendar() {
  const navigate = useNavigate();
  const today = dayjs();
  const [selectedKey, setSelectedKey] = useState("1");
  const [currentDate, setCurrentDate] = useState(today);


  // 데이터 상태
  const { activeStore, setActiveStore, error: storeError, retry } = useCalendarStore();
  const [eventData, setEventData] = useState();

  // 모달/토스트 상태
  const [isEventToastOpen, setIsEventToastOpen] = useState(false);
  const [isMsgOpen, setIsMsgOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);



  const handleViewChange = (key) => {
    setSelectedKey(key);
  };

  const handleEventClick = (e) => {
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
        <CalendarControls value={currentDate} onDate={setCurrentDate} mode={selectedKey} onMode={handleViewChange} owner={false} />
        {storeError ? <p role="alert" className="ui-notice">{storeError} <button onClick={retry}>매장 다시 확인</button></p>
          : !activeStore && <p role="status">매장을 확인하고 있어요.</p>}
        <div className="flex-1 flex flex-col">
          <WorkCalendarView date={currentDate} mode={selectedKey} onDate={setCurrentDate} storeId={activeStore?.storeId} owner={false} onEventClick={handleEventClick} />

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
        <section className="calendar-links"><h3>근무표</h3><button className="secondary-action" onClick={() => navigate("/employee/schedule/modifying")}>확정된 내 근무</button></section>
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
    </div>
  );
}

export default EmpCalendar;
