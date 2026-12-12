import { useState, useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import dayjs from "dayjs";
import "dayjs/locale/ko";
import { TimePicker, ConfigProvider, DatePicker } from "antd";
import MonthCalendar from "../../../components/calendar/MonthCalendar.jsx";
import WorkCalendarView from "../../../components/calendar/WorkCalendarView.jsx";
import CalendarIcon from "../../../assets/icons/CalendarIcon.jsx";
import CalendarControls from "../../../components/calendar/CalendarControls.jsx";
import RoundTag from "../../../components/common/RoundTag.jsx";
import MessageModal from "../../../components/common/MessageModal.jsx";
import Button from "../../../components/common/Button.jsx";
import Modal from "../../../components/common/Modal.jsx";
import Toast from "../../../components/common/Toast.jsx";
import useCalendarStore from "../../../hooks/useCalendarStore.js";
import {
  addWorkShift,
  deleteWorkShift,
} from "../../../services/WorkShiftService.js";
import { getAllWorker } from "../../../services/StoreService.js";
import HomeHeader from "../../../components/home/HomeHeader.jsx";
import HomeSidebar from "../../../components/home/HomeSidebar.jsx";
import BellIcon from "../../../assets/icons/BellIcon.jsx";
import Footer from "../../../components/layout/footer/Footer.jsx";

dayjs.locale("ko");

const globalStyles = `
  .ant-picker-dropdown {
    z-index: 10000 !important;
  }
`;

/* ── 근무자 드롭다운 (컴포넌트 외부 정의) ── */
function WorkersDropDown({ selected, onSelect }) {
  const [workers, setWorkers] = useState(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [dropdownOpen, setDropdownOpen] = useState(false);

  useEffect(() => {
    let active = true;
    setFailed(false);
    getAllWorker().then(items => {
      if (!Array.isArray(items)) throw new Error();
      if (active) setWorkers(items);
    }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [attempt]);

  if (failed) return <button type="button" onClick={() => setAttempt(value => value + 1)}>근무자 목록 재조회</button>;
  if (!workers) return <span role="status">근무자 조회 중</span>;
  if (!workers.length) return <span>등록된 근무자 없음</span>;
  return (
    <div className="relative">
      <div
        className={`flex w-[70px] h-[30px] items-center justify-center border-[#87888C] py-[2px] bg-white gap-1 cursor-pointer ${dropdownOpen ? "border border-b-[#87888c] rounded-t-[7px]" : "border rounded-[7px]"}`}
        onClick={() => setDropdownOpen(!dropdownOpen)}
      >
        <span className="text-[12px] font-[400]">{selected}</span>
      </div>
      {dropdownOpen && (
        <div className="absolute left-0 mt-0 rounded-b-[12px] border-x-1 border-b-1 overflow-hidden">
          {workers?.map((worker) => (
            <div
              key={worker.userStoreId}
              className="flex items-center justify-center w-[70px] py-[2px] bg-white gap-1 cursor-pointer"
              onClick={() => {
                onSelect(worker);
                setDropdownOpen(false);
              }}
            >
              <span className="text-[12px] font-[400]">{worker.username}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ── 메인 컴포넌트 ── */
function OwnerCalendar() {
  const location = useLocation();
  const navigate = useNavigate();
  const [selectedKey, setSelectedKey] = useState("1");
  const today = dayjs();
  const [currentDate, setCurrentDate] = useState(today);
  const [refreshKey, setRefreshKey] = useState(0);


  // 근무표 확정 후 캘린더로 이동 시 데이터 새로고침
  useEffect(() => {
    if (location.state?.refresh || location.state?.confirmedSchedule) {
      setRefreshKey((prev) => prev + 1);
      window.history.replaceState({}, document.title);
    }
  }, [location.state]);

  // 모달/토스트 상태
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isMsgOpen, setIsMsgOpen] = useState(false);
  const [isEventToastOpen, setIsEventToastOpen] = useState(false);
  const [isSubToastOpen, setIsSubToastOpen] = useState(false);
  const [isMsgOpen1, SetIsMsgOpen1] = useState(false);
  const [addShiftToastOpen, setAddShiftToastOpen] = useState(false);
  const [isMsgOpen2, setIsMsgOpen2] = useState(false);
  const [isDeleteShift, setIsDeleteShift] = useState(false);
  const [isMsgOpen3, setIsMsgOpen3] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const pendingShift = useRef(false);
  const [savingShift, setSavingShift] = useState(false);
  const [shiftError, setShiftError] = useState("");

  // 데이터 상태
  const [eventData, setEventData] = useState();
  const { activeStore, setActiveStore, error: storeError, retry } = useCalendarStore();
  const [newTime, setNewTime] = useState({
    userStoreId: "",
    username: "",
    date: "",
    start: "",
    end: "",
  });



  /* ── 이벤트 핸들러 ── */

  const handleEventClick = (e) => {
    setEventData({
      id: e.id,
      userStoreId: e.userStoreId,
      username: e.username,
      start: dayjs(e.start),
      end: dayjs(e.end),
    });
    setIsEventToastOpen(true);
  };

  const handleViewChange = (key) => {
    setSelectedKey(key);
  };

  const handleRequestSub = () => {
    setIsSubToastOpen(false);
    navigate('/owner/shift-changes');
  };

  const handleRequestWork = () => {
    setAddShiftToastOpen(false);
    navigate(`/owner/shift-changes?shift=${encodeURIComponent(eventData.id)}&kind=EXTRA`);
  };

  const canAddShift = newTime.userStoreId && newTime.date?.isValid?.() &&
    newTime.start?.isValid?.() && newTime.end?.isValid?.() &&
    newTime.start.format("HH:mm") !== newTime.end.format("HH:mm");
  const handleAddWorkshift = async () => {
    if (pendingShift.current || !canAddShift) return;
    pendingShift.current = true; setSavingShift(true); setShiftError("");
    try {
      const start = newTime.start.format("HH:mm");
      const end = newTime.end.format("HH:mm");
      const startDatetime = newTime.date.format("YYYY-MM-DD") + "T" + start + ":00";
      const endDate = end < start ? newTime.date.add(1, "day") : newTime.date;
      const endDatetime = endDate.format("YYYY-MM-DD") + "T" + end + ":00";
      await addWorkShift(newTime.userStoreId, startDatetime, endDatetime);
      setCurrentDate(newTime.date);
      setNewTime({
        userStoreId: "",
        username: "",
        date: "",
        start: "",
        end: "",
      });
      setIsModalOpen(false);
      setIsMsgOpen(true);
      setRefreshKey((prev) => prev + 1);
    } catch (error) {
      console.error("근무 블록 추가 실패:", error?.response?.status ?? "unknown");
      const uncertain = !error.response || error.response.status >= 500;
      setShiftError(uncertain ? "저장 결과를 확인하지 못했어요. 캘린더에서 해당 근무를 다시 확인해 주세요." : error.message);
      if (uncertain) {
        setCurrentDate(newTime.date); setIsModalOpen(false); setRefreshKey(value => value + 1);
      }
    } finally { pendingShift.current = false; setSavingShift(false); }
  };

  const handleDeleteWorkshift = async () => {
    if (pendingShift.current) return;
    pendingShift.current = true; setSavingShift(true); setShiftError("");
    try {
      await deleteWorkShift(eventData.id);
      setIsDeleteShift(false);
      setIsMsgOpen3(true);
      setRefreshKey((prev) => prev + 1);
    } catch (error) {
      console.error("근무 블록 삭제 실패:", error?.response?.status ?? "unknown");
      const uncertain = !error.response || error.response.status >= 500;
      setShiftError(uncertain ? "삭제 결과를 확인하지 못했어요. 캘린더에서 해당 근무를 다시 확인해 주세요." : error.message);
      setIsDeleteShift(false); setRefreshKey(value => value + 1);
    } finally { pendingShift.current = false; setSavingShift(false); }
  };

  return (
    <div className="w-full h-full flex flex-col bg-white font-Pretendard relative">
      <HomeHeader
        storeName={activeStore?.name || "내 매장"}
        onMenuClick={() => setSidebarOpen(true)}
        rightIcon={<BellIcon />}
        onRightClick={() => navigate("/owner/notification/home")}
      />

      <main className="flex-1 flex flex-col overflow-y-auto overflow-x-hidden scrollbar-hide">
        <CalendarControls value={currentDate} onDate={setCurrentDate} mode={selectedKey} onMode={handleViewChange} owner={true} />
        {storeError ? <p role="alert" className="ui-notice">{storeError} <button onClick={retry}>매장 다시 확인</button></p>
          : !activeStore && <p role="status">매장을 확인하고 있어요.</p>}
        {shiftError && !isModalOpen && <p role="alert" className="ui-notice">{shiftError}</p>}
        <ConfigProvider
          theme={{
            token: { fontFamily: "var(--font-sans)" },
            components: {
              TimePicker: {
                zIndexPopup: 10001,
              },
            },
          }}
        >
          <div className="flex-1 flex flex-col">
            <style>{globalStyles}</style>
            {selectedKey === "3" ? <MonthCalendar date={currentDate} onDate={setCurrentDate} storeId={activeStore?.storeId} refreshKey={refreshKey} onEventClick={handleEventClick}/> :
              <WorkCalendarView date={currentDate} mode={selectedKey} onDate={setCurrentDate} storeId={activeStore?.storeId} owner refreshKey={refreshKey} onEventClick={handleEventClick} />}

            {/* 근무일정 추가 모달 */}
            {isModalOpen && (
              <Modal xx={true} onClose={() => setIsModalOpen(false)}>
                <div className="flex flex-col w-full items-center justify-center my-2 gap-3">
                  <div className="flex flex-col w-full items-center justify-center">
                    <p className="text-[16px] font-[400]">근무일정추가</p>
                    <p className="text-[12px] font-[400]">
                      추가할 근무 일정을 선택해주세요!
                    </p>
                  </div>
                  <div className="flex flex-col w-full gap-2">
                    <div className="flex flex-row w-[285px] items-center gap-1">
                      <p className="flex-shrink-0 w-[30px] items-center text-[14px] font-[500] text-right">
                        날짜
                      </p>
                      <DatePicker
                        className="w-full"
                        style={{ borderColor: "#87888C" }}
                        disabledDate={(current) =>
                          current && current < dayjs().startOf("day")
                        }
                        suffixIcon={
                          <CalendarIcon
                            className="size-[15px]"
                            color="#87888c"
                          />
                        }
                        onChange={(e) =>
                          setNewTime({ ...newTime, date: dayjs(e) })
                        }
                      />
                    </div>
                    <div className="flex flex-row w-[285px] items-center gap-1">
                      <p className="w-[30px] items-center text-[14px] font-[500] text-right">
                        시간
                      </p>
                      <TimePicker
                        className="w-[61px] h-[30px]"
                        style={{ borderColor: "#87888C" }}
                        format="HH:mm"
                        minuteStep={5}
                        placeholder=""
                        suffixIcon=""
                        needConfirm={false}
                        onChange={(e) =>
                          setNewTime({ ...newTime, start: dayjs(e) })
                        }
                      />
                      <p>-</p>
                      <TimePicker
                        className="w-[61px] h-[30px]"
                        style={{ borderColor: "#87888C" }}
                        format="HH:mm"
                        minuteStep={5}
                        placeholder=""
                        suffixIcon=""
                        needConfirm={false}
                        onChange={(e) =>
                          setNewTime({ ...newTime, end: dayjs(e) })
                        }
                      />
                      <p className="w-[40px] flex-shrink-0 text-[14px] font-[500] text-right gap-1">
                        근무자
                      </p>
                      <WorkersDropDown
                        selected={newTime.username}
                        onSelect={(worker) =>
                          setNewTime((prev) => ({
                            ...prev,
                            userStoreId: worker.userStoreId,
                            username: worker.username,
                          }))
                        }
                      />
                    </div>
                  </div>
                  {shiftError && <p role="alert">{shiftError}</p>}
                  <Button
                    disabled={savingShift || !canAddShift}
                    className="w-full h-[32px] text-[14px] font-[500]"
                    onClick={handleAddWorkshift}
                  >
                    추가하기
                  </Button>
                </div>
              </Modal>
            )}

            {/* 이벤트 클릭 토스트 */}
            {isEventToastOpen && (
              <Toast
                isOpen={isEventToastOpen}
                onClose={() => setIsEventToastOpen(false)}
              >
                <div className="flex flex-col gap-2">
                  <div className="flex flex-row items-center justify-center">
                    <p className="text-[16px] font-[600] mb-2">
                      {eventData.start.format("dd")}({eventData.username}){" "}
                      {eventData.start.format("HH:mm")}-
                      {eventData.end.format("HH:mm")}
                    </p>
                  </div>
                  <Button
                    className="w-full h-[48px] text-[16px] font-[600]"
                    onClick={() => {
                      setIsEventToastOpen(false);
                      setAddShiftToastOpen(true);
                    }}
                  >
                    추가 근무 요청
                  </Button>
                  <Button
                    className="w-full h-[48px] text-[16px] font-[600]"
                    onClick={() => {
                      setIsEventToastOpen(false);
                      setIsDeleteShift(true);
                    }}
                  >
                    근무 일정 삭제하기
                  </Button>
                </div>
              </Toast>
            )}

            {/* 대타 요청 토스트 */}
            {isSubToastOpen && (
              <Toast
                isOpen={isSubToastOpen}
                onClose={() => setIsSubToastOpen(false)}
              >
                <div className="flex flex-col gap-4">
                  <div className="flex flex-col justify-center items-center gap-2">
                    <p className="text-[16px] font-[600]">대타·추가 인력 요청 조회</p>
                    <p className="text-[12px] font-[400]">
                      직원의 대타 요청과 수락 상태를 확인하고 최종 승인합니다.
                    </p>
                  </div>
                  <div className="flex flex-row items-center justify-center w-full gap-5">
                    <RoundTag> {activeStore.name}</RoundTag>
                    <span className="text-[14px] font-[500]">
                      {eventData.start.format("dd(DD) HH:mm-")}
                      {eventData.end.format("HH:mm")}
                    </span>
                  </div>
                  <Button
                    className="h-[48px] text-[16px] font-[600] items-center relative"
                    onClick={handleRequestSub}
                  >
                    요청하기
                  </Button>
                </div>
              </Toast>
            )}

            {/* 추가 근무 요청 토스트 */}
            {addShiftToastOpen && (
              <Toast
                isOpen={addShiftToastOpen}
                onClose={() => setAddShiftToastOpen(false)}
              >
                <div className="flex flex-col gap-4">
                  <div className="flex flex-col justify-center items-center gap-2">
                    <p className="text-[16px] font-[600]">추가 근무 요청하기</p>
                    <p className="text-[12px] font-[400]">
                      서버에서 대상 근무를 확인하고 필요한 인원을 직접 입력합니다.
                    </p>
                  </div>
                  <div className="flex flex-row items-center justify-center w-full gap-3">
                    <RoundTag className="!text-[12px] !font-[400] !px-2 !py-[1.5px]">
                      {activeStore.name}
                    </RoundTag>
                    <span className="text-[14px] font-[500]">
                      {eventData.start.format("dd(DD) HH:mm-")}
                      {eventData.end.format("HH:mm")}
                    </span>
                  </div>
                  <Button
                    className="w-full h-[48px] text-[16px] font-[600] items-center"
                    onClick={handleRequestWork}
                  >
                    요청하기
                  </Button>
                </div>
              </Toast>
            )}

            {/* 근무 일정 삭제 모달 */}
            {isDeleteShift && (
              <Modal>
                <div className="flex flex-col items-center justify-center gap-3 my-2">
                  <div className="flex flex-col items-center justify-center gap-1">
                    <p className="text-[16px] font-[400]">근무 일정 삭제</p>
                    <p className="text-[12px] font-[400]">
                      선택한 근무 일정을 삭제할까요?
                    </p>
                  </div>
                  <div className="flex flex-row items-center gap-3">
                    <RoundTag>{activeStore.name}</RoundTag>
                    <span className="text-[14px] font-[500]">
                      {eventData.start.format("dd(DD) HH:mm-")}
                      {eventData.end.format("HH:mm")}
                    </span>
                  </div>
                  <div className="flex flex-row w-full items-center gap-2">
                    <Button
                      className="h-[33px] bg-[#fdfffe] !text-black border-[1px] border-[#26272a] flex-1/2 text-[14px] font-[400]"
                      onClick={() => setIsDeleteShift(false)}
                    >
                      아니오
                    </Button>
                    <Button
                      className="h-[33px] flex-1/2 text-[14px] font-[400]"
                      disabled={savingShift}
                      onClick={handleDeleteWorkshift}
                    >
                      예
                    </Button>
                  </div>
                </div>
              </Modal>
            )}

            <MessageModal
              message="근무 일정이 추가 완료되었어요!"
              isOpen={isMsgOpen}
              onClose={() => setIsMsgOpen(false)}
            />
            <MessageModal
              message="요청이 완료되었어요."
              isOpen={isMsgOpen2}
              onClose={() => setIsMsgOpen2(false)}
            />
            <MessageModal
              message="근무 일정이 삭제되었어요!"
              isOpen={isMsgOpen3}
              onClose={() => setIsMsgOpen3(false)}
            />
            <MessageModal
              message="요청이 완료되었어요."
              isOpen={isMsgOpen1}
              onClose={() => SetIsMsgOpen1(false)}
            />
          </div>
        </ConfigProvider>
        <section className="calendar-links"><h3>근무표</h3><button className="secondary-action" onClick={() => navigate("/owner/schedule/list")}>근무표 요청 보기</button><button className="secondary-action" type="button" onClick={() => { setShiftError(""); setIsModalOpen(true); }}>개별 근무 추가</button></section>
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
    </div>
  );
}

export default OwnerCalendar;
