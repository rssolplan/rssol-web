import BankSelect from "../../components/mypage/BankSelect.jsx";
import { useCallback, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { logout } from "../../services/AuthService.js";
import { onboardingStaff } from "../../services/OnboardingService.js";
import {
  ClockCircleOutlined,
  PlusCircleOutlined,
} from "@ant-design/icons";
import StoreCandidateEditor from "../../components/mypage/StoreCandidateEditor.jsx";
import useOwnerRegistration from "../../hooks/useOwnerRegistration.js";
import { buildOwnerRegistration, emptyStoreCandidateDraft } from "../../services/storeCandidateDraft.js";
import BackButton from "../../components/common/BackButton.jsx";
import OnboardingBtn from "../../components/login/OnboardingBtn.jsx";
import TimeRangeSelect from "../../components/common/TimeRangeSelect.jsx";
import ToggleHeader from "../../components/common/ToggleHeader.jsx";
import DemoResetPanel from "../../components/home/DemoResetPanel.jsx";

const createPartTime = (start, end, label) => ({
  id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
  start,
  end,
  label,
});

export default function Onboarding() {
  const [step, setStep] = useState(1);
  const [role, setRole] = useState(null);
  const [demoAccess, setDemoAccess] = useState('checking');
  const [demoAttempt, setDemoAttempt] = useState(0);
  const [standardRegistration, setStandardRegistration] = useState(false);
  const [demoBusy, setDemoBusy] = useState(false);
  const demoLocked = useRef(false);
  const onDemoActivity = useCallback(active => { demoLocked.current = active; setDemoBusy(active); }, []);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [storeDraft, setStoreDraft] = useState(emptyStoreCandidateDraft);
  const staffLocked = useRef(false);
  const [formData, setFormData] = useState({
    storePhone: "",
    businessNumber: "",
    storeCode: "",
    bankId: 0,
    account: "",
    hireDate: "",
  });
  const [errors, setErrors] = useState({
    storePhone: "",
    businessNumber: "",
    account: "",
  });

  // Step 3: 매장 운영 정보
  const [operatingHours, setOperatingHours] = useState({
    start: "09:00",
    end: "22:00",
  });
  const [partTimes, setPartTimes] = useState([
    createPartTime("09:00", "14:00", "오픈조"),
    createPartTime("14:00", "22:00", "구간 2"),
  ]);
  const addPartTimeButton = useRef(null);
  const [partTimeEnabled, setPartTimeEnabled] = useState(true);
  const [breakTimeEnabled, setBreakTimeEnabled] = useState(true);
  const [breakTime, setBreakTime] = useState({
    start: "14:00",
    end: "15:00",
  });

  const navigate = useNavigate();
  const registration = useOwnerRegistration(() => navigate("/owner", { replace: true }));
  const demoEntry = step === 1 && !standardRegistration;
  const ordinaryEntry = !demoEntry || demoAccess === 'unavailable' || (!registration.ready && Boolean(registration.message));

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    setError("");

    // Validation 체크
    if (name === "storePhone") {
      if (value.length > 0 && value.length <= 7) {
        setErrors((prev) => ({
          ...prev,
          storePhone: "*최소 8자리부터 입력가능합니다",
        }));
      } else {
        setErrors((prev) => ({ ...prev, storePhone: "" }));
      }
    } else if (name === "businessNumber") {
      if (value.length > 0 && value.length !== 10) {
        setErrors((prev) => ({
          ...prev,
          businessNumber: "*총 10자리를 입력해주세요.",
        }));
      } else {
        setErrors((prev) => ({ ...prev, businessNumber: "" }));
      }
    } else if (name === "account") {
      if (value.length > 0 && !/^\d+$/.test(value)) {
        setErrors((prev) => ({
          ...prev,
          account: "*계좌번호는 숫자만 입력 가능합니다.",
        }));
      } else {
        setErrors((prev) => ({ ...prev, account: "" }));
      }
    }
  };

  const handleNext = async () => {
    if (isLoading || registration.busy || staffLocked.current || demoLocked.current || !ordinaryEntry) return;
    if (step === 1 && !role) {
      alert("역할을 선택해주세요!");
      return;
    }

    if (step === 2) {
      if (role === "owner") {
        try { buildOwnerRegistration(storeDraft, { phoneNumber: formData.storePhone, businessRegistrationNumber: formData.businessNumber, hireDate: formData.hireDate }); }
        catch (validation) { setError(validation.message); return; }

        // Step 3 매장 운영 정보 입력으로 이동
        setStep(3);
        return;
      } else {
        const { storeCode, bankId, account, hireDate } = formData;
        if (!storeCode.trim() || !hireDate) {
          setError("매장 등록 코드와 입사일을 입력해주세요.");
          return;
        }

        // 계좌번호 숫자 검증
        if ((account || bankId) && (!bankId || !/^\d+$/.test(account))) {
          setError("은행과 숫자로 된 계좌번호를 함께 입력해주세요.");
          return;
        }

        staffLocked.current = true;
        setIsLoading(true);
        setError("");
        try {
          await onboardingStaff(storeCode.trim(), bankId || null, account || null, hireDate);
          navigate("/employee");
        } catch (err) {
          console.error("온보딩(알바생) 실패:", err?.response?.status ?? "unknown");
          setError(err.response?.data?.message || "온보딩 등록에 실패했습니다.");
        } finally {
          staffLocked.current = false;
          setIsLoading(false);
        }
        return;
      }
    }

    if (step === 3) {
      setError("");
      try {
        const storeSetting = {
          openTime: operatingHours.start,
          closeTime: operatingHours.end,
          useSegments: partTimeEnabled && partTimes.length > 0,
          segments: partTimeEnabled
            ? partTimes.map((pt) => ({
                startTime: pt.start,
                endTime: pt.end,
              }))
            : [],
          hasBreakTime: breakTimeEnabled,
          breakStartTime: breakTimeEnabled ? breakTime.start : null,
          breakEndTime: breakTimeEnabled ? breakTime.end : null,
        };
        const body = buildOwnerRegistration(storeDraft, { phoneNumber: formData.storePhone,
          businessRegistrationNumber: formData.businessNumber, hireDate: formData.hireDate, storeSetting });
        await registration.submit(body);
      } catch (err) {
        console.error("온보딩(사장님) 실패:", err?.response?.status ?? "unknown");
        setError(err.response?.data?.message || err.message || "온보딩 등록에 실패했습니다.");
      }
      return;
    }

    if (step < 2) setStep(step + 1);
  };

  const handleBack = async () => {
    if (isLoading || registration.busy || demoLocked.current) return;
    if (step === 1) {
      await logout();
      navigate("/login", { replace: true });
      return;
    }
    setStep(step - 1);
  };

  // Step 3 handlers
  const handleAddPartTime = () => {
    const lastEnd =
      partTimes.length > 0
        ? partTimes[partTimes.length - 1].end
        : operatingHours.start;
    const newIndex = partTimes.length;
    setPartTimes((prev) => [
      ...prev,
      createPartTime(lastEnd, operatingHours.end, `구간 ${newIndex + 1}`),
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

  // 완료 조건 체크
  const isStepComplete = () => {
    if (step === 1) {
      return role !== null;
    } else if (step === 2) {
      if (role === "owner") {
        const {
          storePhone,
          businessNumber,
          hireDate,
        } = formData;
        return (
          storeDraft.name.trim() &&
          storeDraft.address.trim() &&
          storePhone &&
          storePhone.length >= 8 &&
          businessNumber &&
          /^\d{10}$/.test(businessNumber) &&
          (!(storeDraft.latitude || storeDraft.longitude) || storeDraft.confirmed) &&
          hireDate
        );
      } else if (role === "employee") {
        const { storeCode, bankId, account, hireDate } = formData;
        return (
          storeCode.trim() &&
          ((!bankId && !account) || (bankId && /^\d+$/.test(account))) &&
          hireDate
        );
      }
    } else if (step === 3) {
      return (
        operatingHours.start &&
        operatingHours.end &&
        (!partTimeEnabled || (partTimes.length > 0 && partTimes.every((pt) => pt.start && pt.end))) &&
        (!breakTimeEnabled || (breakTime.start && breakTime.end))
      );
    }
    return false;
  };

  // 버튼 텍스트
  const getButtonText = () => {
    if (step === 1) return "선택 완료";
    if (step === 2 && role === "owner") return "다음";
    return "입력 완료";
  };

  return (
    <div className="onboarding-page">
      {/* 상단 이전 버튼 */}
      <div className="join-header">
        <BackButton onClick={handleBack} /><strong>회원가입</strong>
      </div>

      {/* 컨텐츠 영역 */}
      <div className="join-body flex flex-col items-center">
        {demoEntry && <div className="demo-onboarding-entry">
          {demoAccess === 'available' && <>
            <h1>시연 매장을 준비해 볼까요?</h1>
            <p>카카오 로그인을 확인했어요. 아래 시연 매장 한 곳으로 바로 시작할 수 있어요.</p>
          </>}
          {registration.userId && <DemoResetPanel key={demoAttempt}
            userId={registration.userId} storeId={registration.storeId}
            blocked={!registration.ready || registration.busy || registration.pending}
            onAvailabilityChange={setDemoAccess} onActivityChange={onDemoActivity} />}
          {demoAccess === 'checking' && !registration.message && <p role="status">시작 화면을 준비하고 있어요.</p>}
          {demoAccess === 'error' && <div>
            <p role="alert">시연 시작 권한을 확인하지 못했어요. 연결 상태를 확인하고 다시 시도해 주세요.</p>
            <button type="button" className="secondary-action" onClick={() => {
              setDemoAccess('checking'); setDemoAttempt(value => value + 1);
            }}>시연 권한 다시 확인</button>
          </div>}
          {['available', 'error'].includes(demoAccess) && <button type="button" className="demo-standard-link"
            disabled={registration.busy || demoBusy} onClick={() => { if (!demoLocked.current) setStandardRegistration(true); }}>
            {registration.pending ? '기존 매장 등록 이어하기' : '일반 매장 직접 등록하기'}
          </button>}
        </div>}
        {(error || (role === "owner" && registration.message)) && (
          <div role="status" className="w-full mb-4 p-3 bg-red-100 border border-red-400 text-red-700 rounded-lg text-sm">
            {error || registration.message}
            {role === "owner" && !registration.ready && registration.message && <button type="button" onClick={registration.initialize} className="rssol-registration-button mt-2">등록 상태 다시 확인</button>}
          </div>
        )}
        {(role === "owner" || demoAccess === 'available') && registration.pending && <div className="w-full border rounded-lg p-3 mb-4 text-sm">
          <p>확인 중인 매장 등록이 있습니다. 새 요청을 만들기 전에 같은 등록의 결과를 확인합니다. 입력 내용은 기기에 저장하지 않아 새로고침 후에는 동일하게 다시 입력해야 합니다.</p>
          <button type="button" disabled={registration.busy} onClick={registration.check} className="rssol-registration-button mt-2">매장 등록 처리 결과 다시 확인</button>
        </div>}

        {/* --- STEP 1: 역할 선택 --- */}
        {step === 1 && ordinaryEntry && (
          <>
            <h1>어떤 역할로 시작할까요?</h1>

            <div className="flex flex-col gap-3 w-full">
              <OnboardingBtn
                value="owner"
                role={role}
                onClick={(selectedRole) => setRole(selectedRole)}
              >
                <div className="flex flex-col items-start">
                  <p className="text-[20px] font-[400] text-left">사장님</p>
                  <p className="text-[14px] font-[400] text-left">
                    매장과 직원을 관리해요.
                  </p>
                </div>
              </OnboardingBtn>

              <OnboardingBtn
                value="employee"
                role={role}
                onClick={(selectedRole) => setRole(selectedRole)}
              >
                <div className="flex flex-col items-start">
                  <p className="text-[20px] font-[400] text-left">알바생</p>
                  <p className="text-[14px] font-[400] text-left">
                    근무표와 급여를 확인해요.
                  </p>
                </div>
              </OnboardingBtn>
            </div>
          </>
        )}

        {/* --- STEP 2: 사장님 매장 정보 --- */}
        {step === 2 && role === "owner" && (
          <>
            <h1>매장을 등록해 주세요</h1>

            <div className="flex flex-col gap-[17.5px] w-full">
              <StoreCandidateEditor value={storeDraft} onChange={setStoreDraft} disabled={registration.busy} />
              {[
                {
                  label: "매장 전화번호",
                  name: "storePhone",
                  placeholder: "매장 전화번호를 입력해주세요.",
                },
                {
                  label: "사업자 등록 번호",
                  name: "businessNumber",
                  placeholder: "사업자 등록 번호를 입력해주세요.",
                },
              ].map((item) => (
                <div key={item.name} className="flex flex-col">
                  <p className="text-sm mb-1 text-left">{item.label}</p>
                  <input
                    aria-label={item.label}
                    aria-invalid={Boolean(errors[item.name])}
                    aria-describedby={errors[item.name] ? `${item.name}-error` : undefined}
                    name={item.name}
                    type="text"
                    value={formData[item.name]}
                    disabled={registration.busy}
                    onChange={handleChange}
                    placeholder={item.placeholder}
                    className="border h-[61px] py-[17.5px] px-[26.25px] rounded-[11px] w-full text-sm"
                  />
                  {errors[item.name] && (
                    <p id={`${item.name}-error`} role="alert" className="text-[10px] text-[#f74a4a] text-left mt-1">
                      {errors[item.name]}
                    </p>
                  )}
                </div>
              ))}
              <div className="flex flex-col">
                <p className="text-sm mb-1 text-left">입사 날짜</p>
                <input
                  aria-label="입사 날짜"
                  name="hireDate"
                  type="date"
                  value={formData.hireDate}
                  onChange={handleChange}
                  className="border h-[61px] py-[17.5px] px-[26.25px] rounded-[11px] w-full text-sm"
                />
              </div>
            </div>
          </>
        )}

        {/* --- STEP 2: 알바생 정보 --- */}
        {step === 2 && role === "employee" && (
          <>
            <h1>직원 정보를 등록해 주세요</h1>

            <div className="flex flex-col gap-4 w-full">
              <div>
                <label htmlFor="employee-storeCode" className="block text-sm mb-1 text-left">매장 등록번호</label>
                <input
                  id="employee-storeCode"
                  name="storeCode"
                  value={formData.storeCode}
                  onChange={handleChange}
                  placeholder="매장 등록번호"
                  className="border p-2 rounded-lg w-full"
                />
              </div>

              <div>
                <label htmlFor="employee-hireDate" className="block text-sm mb-1 text-left">입사 날짜</label>
                <input
                  id="employee-hireDate"
                  name="hireDate"
                  type="date"
                  value={formData.hireDate}
                  onChange={handleChange}
                  className="border p-2 rounded-lg w-full"
                />
              </div>

              <div className="flex flex-col">
                <div className="flex gap-2 w-full">
                  <div className="flex-[3] relative">
                    <p className="text-sm mb-1 text-left">은행 (선택)</p>
                    <BankSelect
                      value={formData.bankId}
                      onChange={bankId => setFormData(prev => ({ ...prev, bankId }))}
                    />
                  </div>

                  <div className="flex-[7]">
                    <label htmlFor="employee-account" className="block text-sm mb-1 text-left">계좌번호</label>
                    <input
                      id="employee-account"
                      name="account"
                      aria-invalid={Boolean(errors.account)}
                      aria-describedby={errors.account ? "account-error" : undefined}
                      type="text"
                      inputMode="numeric"
                      value={formData.account}
                      onChange={handleChange}
                      placeholder="계좌번호를 입력해주세요"
                      className="border p-2 rounded-lg w-full"
                    />
                  </div>
                </div>
                {errors.account && (
                  <p id="account-error" role="alert" className="text-[10px] text-[#f74a4a] text-left mt-1">
                    {errors.account}
                  </p>
                )}
              </div>
            </div>
          </>
        )}

        {/* --- STEP 3: 사장님 매장 운영 정보 --- */}
        {step === 3 && role === "owner" && (
          <>
            <h1>운영 시간을 설정해 주세요</h1>
            <p className="ui-hint">{storeDraft.name}</p>
            <div className="flex flex-col gap-6 w-full">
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
                          <input
                            type="text"
                            aria-label={`구간 ${idx + 1} 이름`}
                            value={pt.label}
                            onChange={(e) =>
                              handlePartTimeChange(
                                pt.id,
                                "label",
                                e.target.value,
                              )
                            }
                            className="text-[14px] font-[500] w-[70px] shrink-0 text-left bg-transparent border-b border-transparent focus:border-[#3370FF] outline-none"
                          />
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
          </>
        )}

        {/* --- Bottom Fixed Button --- */}
        {ordinaryEntry && <div className="join-submit">
          <button
            type="button"
            onClick={handleNext}
            disabled={!isStepComplete() || isLoading || registration.busy || (role === "owner" && step === 3 && !registration.ready)}
            className="rssol-registration-button rssol-registration-button--primary"
          >
            {isLoading || registration.busy ? "등록 확인 중..." : step === 1 ? (role ? (role === "owner" ? "사장님으로 계속하기" : "알바생으로 계속하기") : "역할을 선택해 주세요") : getButtonText()}
          </button>
        </div>}
      </div>
    </div>
  );
}
