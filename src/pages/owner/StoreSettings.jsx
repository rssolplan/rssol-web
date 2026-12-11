import { useState, useEffect, useCallback, useRef } from "react";
import { useNavigate } from "react-router-dom";
import {
  ClockCircleOutlined,
  PlusCircleOutlined,
} from "@ant-design/icons";

import {
  getOwnerStore,
  updateOwnerStore,
  getOwnerProfile,
  updateOwnerProfile,
} from "../../services/MypageService.js";

import PillToggle from "../../components/common/PillToggle.jsx";
import TopBar from "../../components/layout/header/TopBar.jsx";
import TimeRangeSelect from "../../components/common/TimeRangeSelect.jsx";
import ToggleHeader from "../../components/common/ToggleHeader.jsx";
import StoreLocationSettings from "../../components/mypage/StoreLocationSettings.jsx";
import { getSessionVersion, SESSION_EVENT } from "../../services/session.js";
import "../../styles/storeRegistration.css";
import {
  getActiveStoreSettings,
  updateActiveStoreSettings,
} from "../../services/StoreSettingService.js";

const createPartTime = (start, end, label = "") => ({
  id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
  start,
  end,
  label,
});

// 파트 타임 라벨
const getPartTimeLabel = (index) => {
  if (index === 0) return "오픈";
  if (index === 1) return "미들";
  if (index === 2) return "마감";
  return `구간 ${index + 1}`;
};

function StoreSettings() {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState("info");

  // 매장 정보
  const [storeName, setStoreName] = useState("");
  const [storeId, setStoreId] = useState(null);
  const editNameButton = useRef(null);
  const [isEditingName, setIsEditingName] = useState(false);
  const [storeAddress, setStoreAddress] = useState("");
  const [storePhone, setStorePhone] = useState("");
  const [businessNumber, setBusinessNumber] = useState("");
  const [ownerName, setOwnerName] = useState("");
  const [ownerEmail, setOwnerEmail] = useState("");
  const [savedAddress, setSavedAddress] = useState("");
  const [storeState, setStoreState] = useState("loading");
  const [storeError, setStoreError] = useState("");
  const [profileState, setProfileState] = useState("loading");
  const [scheduleState, setScheduleState] = useState("loading");
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState("");
  const request = useRef(0);
  const mounted = useRef(false);
  const saveLock = useRef(false);
  const loadedVersion = useRef(null);

  // 스케줄 정보
  const [operatingHours, setOperatingHours] = useState({ start: "", end: "" });
  const addPartTimeButton = useRef(null);
  const [partTimeEnabled, setPartTimeEnabled] = useState(false);
  const [partTimes, setPartTimes] = useState([]);
  const [breakTimeEnabled, setBreakTimeEnabled] = useState(false);
  const [breakTime, setBreakTime] = useState({ start: "", end: "" });

  const load = useCallback(() => {
    if (saveLock.current) return;
    const current = ++request.current;
    const version = getSessionVersion();
    const valid = () => mounted.current && current === request.current && version === getSessionVersion();
    loadedVersion.current = null;
    setStoreId(null); setStoreName(""); setStoreAddress(""); setSavedAddress(""); setStorePhone("");
    setBusinessNumber(""); setOwnerName(""); setOwnerEmail("");
    setStoreState("loading"); setStoreError(""); setProfileState("loading"); setScheduleState("loading"); setSaveMessage("");
    setOperatingHours({start: "", end: ""}); setPartTimes([]); setPartTimeEnabled(false);
    setBreakTime({start: "", end: ""}); setBreakTimeEnabled(false);
    const storeRequest = getOwnerStore();
    // A profile failure must not hide or prevent loading the store's location.
    void (async () => {
      try {
        const store = await storeRequest;
        if (!valid()) return;
        if (!Number.isSafeInteger(store?.storeId) || store.storeId <= 0)
          throw new Error("매장 식별 정보를 확인하지 못했습니다. 현재 매장을 다시 확인해 주세요.");
        setStoreId(store.storeId); setStoreName(store.name || "");
        setStoreAddress(store.address || ""); setSavedAddress(store.address || ""); setStorePhone(store.phoneNumber || "");
        loadedVersion.current = version;
        setStoreState("ready");
      } catch (error) {
        if (valid()) { setStoreState("error"); setStoreError(error.message || "매장 정보를 불러오지 못했습니다."); }
      }
    })();
    void (async () => {
      try {
        const profile = await getOwnerProfile();
        if (!valid()) return;
        if (!profile) throw new Error("프로필을 확인하지 못했습니다.");
        setBusinessNumber(profile.businessRegistrationNumber || ""); setOwnerName(profile.username || ""); setOwnerEmail(profile.email || "");
        setProfileState("ready");
      } catch { if (valid()) setProfileState("error"); }
    })();
    void (async () => {
      try {
        const store = await storeRequest;
        if (!valid() || !Number.isSafeInteger(store?.storeId)) return;
        const settings = await getActiveStoreSettings(store.storeId);
        if (!valid()) return;
        if (settings) {
          if (settings.openTime && settings.closeTime) setOperatingHours({ start: settings.openTime.slice(0, 5), end: settings.closeTime.slice(0, 5) });
          setPartTimeEnabled(Boolean(settings.useSegments));
          if (settings.segments?.length) setPartTimes(settings.segments.map((seg, index) => createPartTime(seg.startTime.slice(0, 5), seg.endTime.slice(0, 5), getPartTimeLabel(index))));
          setBreakTimeEnabled(settings.hasBreakTime ?? false);
          if (settings.breakStartTime && settings.breakEndTime) setBreakTime({ start: settings.breakStartTime.slice(0, 5), end: settings.breakEndTime.slice(0, 5) });
        }
        setScheduleState("ready");
      } catch (error) {
        if (valid()) setScheduleState(error.response?.status === 404 ? "unconfigured" : "error");
      }
    })();
  }, []);

  useEffect(() => {
    mounted.current = true;
    const changed = () => {
      request.current += 1; saveLock.current = false; setSaving(false); void load();
    };
    load();
    window.addEventListener(SESSION_EVENT, changed);
    return () => { mounted.current = false; request.current += 1; window.removeEventListener(SESSION_EVENT, changed); };
  }, [load]);

  const handleAddPartTime = () => {
    const lastEnd =
      partTimes.length > 0
        ? partTimes[partTimes.length - 1].end
        : operatingHours.start;
    setPartTimes((prev) => [
      ...prev,
      createPartTime(lastEnd, operatingHours.end, getPartTimeLabel(prev.length)),
    ]);
  };

  const handleRemovePartTime = (partTimeId) => {
    if (partTimes.length <= 1) return;
    setPartTimes((prev) => prev.filter((pt) => pt.id !== partTimeId));
    addPartTimeButton.current?.focus();
  };

  const handlePartTimeChange = (partTimeId, field, value) => {
    setPartTimes((prev) =>
      prev.map((pt) => (pt.id === partTimeId ? { ...pt, [field]: value } : pt)),
    );
  };

  const handleSubmit = async () => {
    if (saveLock.current || storeState !== "ready" || loadedVersion.current !== getSessionVersion() ||
        (activeTab === "schedule" && !["ready", "unconfigured"].includes(scheduleState))) return;
    saveLock.current = true; setSaving(true); setSaveMessage("");
    const current = request.current, version = getSessionVersion();
    const valid = () => mounted.current && current === request.current && version === getSessionVersion();
    try {
      if (activeTab === "info") {
        const result = await updateOwnerStore(storeName, storeAddress, storePhone, storeId);
        if (!valid()) return;
        if (result?.storeId !== storeId) throw new Error("저장한 매장 정보를 확인하지 못했습니다. 다시 조회해 주세요.");
        setStoreAddress(result.address || ""); setSavedAddress(result.address || "");
        // Stay on this page so a changed address can be followed by location confirmation.
        setSaveMessage("매장 정보를 저장했습니다. 매장 위치는 아래에서 확인한 뒤 ‘매장 위치 저장’을 따로 눌러 주세요.");
        if (profileState === "ready") {
          try {
            await updateOwnerProfile(ownerName, ownerEmail, businessNumber, storeId);
          } catch {
            if (valid()) setSaveMessage("매장 정보와 주소는 저장했지만 사업자 정보 저장에 실패했습니다. 다시 시도해 주세요. 매장 위치는 별도로 저장해야 합니다.");
          }
        }
      } else {
        if (!operatingHours.start || !operatingHours.end ||
            (partTimeEnabled && (!partTimes.length || partTimes.some(row => !row.start || !row.end))) ||
            (breakTimeEnabled && (!breakTime.start || !breakTime.end))) {
          setSaveMessage("운영 시간과 사용 중인 구간의 시작·종료 시간을 입력해 주세요.");
          return;
        }
        await updateActiveStoreSettings({
          openTime: operatingHours.start,
          closeTime: operatingHours.end,
          useSegments: partTimeEnabled && partTimes.length > 0,
          segments: partTimeEnabled
            ? partTimes.map((pt) => ({ startTime: pt.start, endTime: pt.end }))
            : [],
          hasBreakTime: breakTimeEnabled,
          breakStartTime: breakTimeEnabled ? breakTime.start : null,
          breakEndTime: breakTimeEnabled ? breakTime.end : null,
        }, storeId);
        if (valid()) setScheduleState("ready");
        if (valid()) setSaveMessage("스케줄 설정을 저장했습니다. 매장 위치 저장과는 별개입니다.");
      }
    } catch (error) {
      if (valid()) setSaveMessage(error.message || "저장하지 못했습니다. 연결을 확인하고 다시 시도해 주세요.");
    } finally {
      if (valid()) { saveLock.current = false; setSaving(false); }
    }
  };

  return (
    <div className="store-management settings-page">
      <TopBar title="매장 관리" onBack={() => navigate('/owner')} />
      <div className="w-full flex flex-col items-stretch">
        <h1>매장 설정</h1>
        <PillToggle tabs={[{ key: "info", label: "정보" }, { key: "schedule", label: "스케줄" }]} activeKey={activeTab} onChange={setActiveTab} />
        {/* 매장 이름 + 편집 아이콘 */}
        <div className="work-summary settings-summary"><span>출퇴근 기준 매장</span>
          {isEditingName ? (
            <div className="flex items-center gap-[8px]">
              <input
                aria-label="매장 이름"
                value={storeName}
                onChange={(e) => setStoreName(e.target.value)}
                onBlur={() => setIsEditingName(false)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    setIsEditingName(false);
                    requestAnimationFrame(() => editNameButton.current?.focus());
                  }
                }}
                autoFocus
                className="text-[30px] font-[700] border-b border-black outline-none w-full text-left"
              />
            </div>
          ) : (
            <h2>
              <button
                type="button"
                ref={editNameButton}
                aria-label={`${storeName || "매장 이름"} 매장 이름 수정`}
                className="inline-flex items-center gap-2 text-left text-[30px] font-[700]"
                onClick={() => setIsEditingName(true)}
              >
                {storeName || "매장 이름"}
                <svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18" fill="none">
                <path
                  d="M13.5 1.5L16.5 4.5M1.5 16.5L2.25 13.5L13.5 2.25L15.75 4.5L4.5 15.75L1.5 16.5Z"
                  stroke="#87888c"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                </svg>
              </button>
            </h2>
          )}
        </div>

        {/* 정보 탭 */}
        {activeTab === "info" && (
          <div className="flex flex-col gap-[17.5px] w-full">
            {[
              {
                label: "매장 주소",
                value: storeAddress,
                onChange: (e) => setStoreAddress(e.target.value),
                placeholder: "매장 주소를 입력해주세요.",
              },
            ].map((item) => (
              <div key={item.label} className="flex flex-col">
                <p className="text-sm mb-1 text-left">{item.label}</p>
                <input
                  type="text"
                  aria-label={item.label}
                  disabled={storeState !== "ready" || saving}
                  value={item.value}
                  onChange={item.onChange}
                  placeholder={item.placeholder}
                  className="border h-[61px] py-[17.5px] px-[26.25px] rounded-[11px] w-full text-sm"
                />
              </div>
            ))}
            {storeState === "loading" ? <p role="status">매장 정보와 위치 설정을 불러오는 중입니다.</p> : null}
            {storeState === "error" ? <section className="rssol-location-panel" aria-label="매장 위치 설정 조회 실패">
              <h3>매장 위치 설정</h3><p role="alert">{storeError} 위치 설정을 표시하려면 매장 정보를 다시 조회해 주세요.</p>
              <button type="button" className="rssol-registration-button" onClick={load}>매장 정보 다시 조회</button>
            </section> : null}
            {storeState === "ready" && storeId ? <StoreLocationSettings key={storeId} storeId={storeId} address={storeAddress} savedAddress={savedAddress} addressSaving={saving} /> : null}
            <label className="flex flex-col text-sm">매장 전화번호<input aria-label="매장 전화번호" value={storePhone} onChange={e => setStorePhone(e.target.value)} disabled={storeState !== "ready" || saving} className="border h-[61px] px-6 rounded-[11px] w-full" /></label>
            <label className="flex flex-col text-sm">사업자 등록 번호<input aria-label="사업자 등록 번호" value={businessNumber} onChange={e => setBusinessNumber(e.target.value)} disabled={profileState !== "ready" || saving} className="border h-[61px] px-6 rounded-[11px] w-full" /></label>
            {profileState === "error" ? <div><p role="alert">사업자 정보를 불러오지 못했습니다. 매장 위치 설정과 매장 정보 저장은 사용할 수 있습니다. 사업자 정보는 저장하지 않습니다.</p><button type="button" className="rssol-registration-button" onClick={load} disabled={saving}>정보 다시 조회</button></div> : null}
          </div>
        )}

        {/* 스케줄 탭 */}
        {activeTab === "schedule" && (
          <div className="flex flex-col gap-6 w-full">
            {scheduleState === "loading" ? <p role="status">스케줄 설정을 불러오는 중입니다.</p> : null}
            {scheduleState === "unconfigured" ? <p>등록된 운영 시간이 없습니다. 시간을 입력하고 저장해 주세요.</p> : null}
            {scheduleState === "error" ? <div><p role="alert">스케줄 설정을 불러오지 못했습니다. 다시 조회한 뒤 저장해 주세요.</p><button type="button" className="rssol-registration-button" onClick={load} disabled={saving}>정보 다시 조회</button></div> : null}
            {/* 매장 운영 시간 */}
            <div className="flex items-center gap-2">
              <ClockCircleOutlined
                style={{ fontSize: "18px", color: "#87888c" }}
              />
              <p className="text-[16px] font-[600]">
                매장 운영 시간
                <span className="text-[#f74a4a]">*</span>
              </p>
              <div className="ml-auto">
                <TimeRangeSelect
                  label="매장 운영"
                  start={operatingHours.start}
                  end={operatingHours.end}
                  onStartChange={(val) =>
                    setOperatingHours((prev) => ({ ...prev, start: val }))
                  }
                  onEndChange={(val) =>
                    setOperatingHours((prev) => ({ ...prev, end: val }))
                  }
                />
              </div>
            </div>

            {/* 파트 타임 나누기 */}
            <div className="w-full text-left">
              <div className="mb-1">
                <ToggleHeader
                  enabled={partTimeEnabled}
                  onToggle={() => setPartTimeEnabled(!partTimeEnabled)}
                  title="파트 타임 나누기"
                />
              </div>

              {partTimeEnabled && (
                <>
                  <p className="text-[12px] text-[#87888c] mb-0.5 ml-7">
                    *오픈/마감 등 자유롭게 스케줄 단위를 나눌 수 있어요.
                  </p>
                  <p className="text-[12px] text-[#F74A4A] mb-4 ml-7">
                    *근무 시간을 입력해주세요!
                  </p>

                  <div className="flex flex-col gap-3">
                    {partTimes.map((pt, idx) => (
                      <div
                          key={pt.id}
                        className="flex items-center gap-3 ml-7"
                      >
                        <span className="text-[14px] font-[500] min-w-[60px] shrink-0 text-left">
                          {pt.label || getPartTimeLabel(idx)}
                        </span>
                        <TimeRangeSelect
                          label={`구간 ${idx + 1}`}
                          start={pt.start}
                          end={pt.end}
                          onStartChange={(val) =>
                              handlePartTimeChange(pt.id, "start", val)
                          }
                          onEndChange={(val) =>
                              handlePartTimeChange(pt.id, "end", val)
                          }
                        />
                        <button
                          type="button"
                          aria-label={`구간 ${idx + 1} 삭제`}
                          disabled={partTimes.length <= 1}
                          onClick={() => handleRemovePartTime(pt.id)}
                          className={`w-8 h-8 rounded-full bg-[#555] text-white flex items-center justify-center text-[10px] shrink-0 ${partTimes.length <= 1 ? "opacity-30 cursor-not-allowed" : "cursor-pointer"}`}
                        >
                          ✕
                        </button>
                      </div>
                    ))}
                  </div>

                  <button
                    type="button"
                    ref={addPartTimeButton}
                    onClick={handleAddPartTime}
                    className="flex items-center justify-center gap-1 w-full mt-4 py-2 text-[14px] text-[#87888c] cursor-pointer"
                  >
                    <PlusCircleOutlined aria-hidden="true" /> 추가하기
                  </button>
                </>
              )}
            </div>

            {/* 브레이크타임 */}
            <div className="w-full text-left">
              <ToggleHeader
                enabled={breakTimeEnabled}
                onToggle={() => setBreakTimeEnabled(!breakTimeEnabled)}
                title="브레이크타임"
              >
                {breakTimeEnabled && (
                  <div className="ml-auto shrink-0">
                    <TimeRangeSelect
                      label="브레이크타임"
                      start={breakTime.start}
                      end={breakTime.end}
                      onStartChange={(val) =>
                        setBreakTime((prev) => ({ ...prev, start: val }))
                      }
                      onEndChange={(val) =>
                        setBreakTime((prev) => ({ ...prev, end: val }))
                      }
                    />
                  </div>
                )}
              </ToggleHeader>
              <p className="text-[12px] text-[#87888c] mt-2 ml-7">
                * 브레이크 타임이 있다면, 해당 구간은 급여 계산에서 제외해요.
              </p>
            </div>
          </div>
        )}

        {/* 하단 고정: 탭 + 버튼 */}
        <div className="sticky bottom-0 bg-white py-3 w-full px-[8px] flex flex-col items-center gap-[12px]">
          {/* 입력 완료 버튼 */}
          {saveMessage ? <p role="status" className="text-sm w-full">{saveMessage}</p> : null}
          <button type="button"
            onClick={handleSubmit}
            disabled={saving || storeState !== "ready" || (activeTab === "schedule" && !["ready", "unconfigured"].includes(scheduleState))}
            className="rssol-registration-button rssol-registration-button--primary"
          >
            {saving ? "저장 중..." : activeTab === "info" ? "매장 정보 저장" : "스케줄 설정 저장"}
          </button>
        </div>
      </div>
    </div>
  );
}

export default StoreSettings;
