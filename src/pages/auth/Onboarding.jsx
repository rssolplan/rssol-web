import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { logout } from "../../services/AuthService.js";
import { onboardingStaff } from "../../services/OnboardingService.js";
import {
  CaretDownFilled,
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

const createPartTime = (start, end, label) => ({
  id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
  start,
  end,
  label,
});

// 은행 드롭다운 목록
const bankItems = [
  { label: "국민은행", key: 1 },
  { label: "신한은행", key: 2 },
  { label: "우리은행", key: 3 },
  { label: "하나은행", key: 4 },
  { label: "농협은행", key: 5 },
  { label: "기업은행", key: 6 },
  { label: "카카오은행", key: 7 },
  { label: "토스은행", key: 8 },
];

export default function Onboarding() {
  const [step, setStep] = useState(1);
  const [role, setRole] = useState(null);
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
  const [bankDropdownOpen, setBankDropdownOpen] = useState(false);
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
  const [partTimeEnabled, setPartTimeEnabled] = useState(true);
  const [breakTimeEnabled, setBreakTimeEnabled] = useState(true);
  const [breakTime, setBreakTime] = useState({
    start: "14:00",
    end: "15:00",
  });

  const navigate = useNavigate();
  const registration = useOwnerRegistration(() => navigate("/owner", { replace: true }));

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
    if (isLoading || registration.busy || staffLocked.current) return;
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
        if (!storeCode || !bankId || bankId === 0 || !account || !hireDate) {
          alert("모든 정보를 입력해주세요.");
          return;
        }

        // 계좌번호 숫자 검증
        if (!/^\d+$/.test(account)) {
          setError("계좌번호는 숫자만 입력 가능합니다.");
          return;
        }

        staffLocked.current = true;
        setIsLoading(true);
        setError("");
        try {
          await onboardingStaff(storeCode, bankId, account, hireDate);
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
    if (isLoading || registration.busy) return;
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
          storeCode &&
          bankId &&
          bankId !== 0 &&
          account &&
          /^\d+$/.test(account) &&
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
    <div className="relative w-full min-h-screen bg-white flex flex-col items-center py-10 font-Pretendard overflow-x-hidden">
      {/* 상단 이전 버튼 */}
      <div className="absolute top-10 left-5 flex justify-start w-full">
        <BackButton onClick={handleBack} />
      </div>

      {/* 컨텐츠 영역 */}
      <div className="w-full mt-8 flex flex-col items-center px-[24px] pb-[80px]">
        {(error || (role === "owner" && registration.message)) && (
          <div role="status" className="w-full mb-4 p-3 bg-red-100 border border-red-400 text-red-700 rounded-lg text-sm">
            {error || registration.message}
            {role === "owner" && !registration.ready && registration.message && <button type="button" onClick={registration.initialize} className="rssol-registration-button mt-2">등록 상태 다시 확인</button>}
          </div>
        )}
        {role === "owner" && registration.pending && <div className="w-full border rounded-lg p-3 mb-4 text-sm">
          <p>확인 중인 매장 등록이 있습니다. 새 요청을 만들기 전에 같은 등록의 결과를 확인합니다. 입력 내용은 기기에 저장하지 않아 새로고침 후에는 동일하게 다시 입력해야 합니다.</p>
          <button type="button" disabled={registration.busy} onClick={registration.check} className="rssol-registration-button mt-2">매장 등록 처리 결과 다시 확인</button>
        </div>}

        {/* --- STEP 1: 역할 선택 --- */}
        {step === 1 && (
          <>
            <h2 className="text-[30px] font-[700] mb-2 w-full text-left">
              회원님
            </h2>
            <p className="text-[20px] font-[400] mb-20 w-full text-left">
              계정 유형을 선택해주세요
            </p>

            <div className="flex flex-col gap-7 w-full">
              <OnboardingBtn
                value="owner"
                role={role}
                onClick={(selectedRole) => setRole(selectedRole)}
              >
                <div className="flex flex-col items-start">
                  <p className="text-[20px] font-[400] text-left">사장님</p>
                  <p className="text-[14px] font-[400] text-left">
                    매장 및 직원 관리를 할 수 있어요!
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
                    월급 확인과 대타 신청을 할 수 있어요!
                  </p>
                </div>
              </OnboardingBtn>
            </div>
          </>
        )}

        {/* --- STEP 2: 사장님 매장 정보 --- */}
        {step === 2 && role === "owner" && (
          <>
            <h2 className="text-3xl font-bold mb-2 w-full text-left">회원님</h2>
            <p className="text-base mb-6 w-full text-left">
              매장 정보를 입력해주세요
            </p>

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
                    name={item.name}
                    type="text"
                    value={formData[item.name]}
                    disabled={registration.busy}
                    onChange={handleChange}
                    placeholder={item.placeholder}
                    className="border h-[61px] py-[17.5px] px-[26.25px] rounded-[11px] w-full text-sm"
                  />
                  {item.name === "storePhone" && errors.storePhone && (
                    <p className="text-[10px] text-[#f74a4a] text-left mt-1">
                      {errors.storePhone}
                    </p>
                  )}
                  {item.name === "businessNumber" && errors.businessNumber && (
                    <p className="text-[10px] text-[#f74a4a] text-left mt-1">
                      {errors.businessNumber}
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
            <h2 className="text-3xl font-bold mb-2 w-full text-left">회원님</h2>
            <p className="text-base mb-6 w-full text-left">
              매장 정보, 급여 계좌 정보를 등록해주세요
            </p>

            <div className="flex flex-col gap-4 w-full">
              <div>
                <p className="text-sm mb-1 text-left">매장 등록번호</p>
                <input
                  name="storeCode"
                  value={formData.storeCode}
                  onChange={handleChange}
                  placeholder="매장 등록번호"
                  className="border p-2 rounded-lg w-full"
                />
              </div>

              <div>
                <p className="text-sm mb-1 text-left">입사날짜</p>
                <input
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
                    <p className="text-sm mb-1 text-left">은행</p>
                    <div
                      className={`flex w-full items-center justify-between py-2 px-3 bg-white border rounded-lg cursor-pointer ${
                        bankDropdownOpen
                          ? "border-b-0 rounded-b-none"
                          : "border"
                      }`}
                      onClick={() => setBankDropdownOpen(!bankDropdownOpen)}
                    >
                      <span className="text-sm">
                        {formData.bankId === 0
                          ? "은행 선택"
                          : bankItems.find(
                              (item) => item.key === formData.bankId,
                            )?.label || "은행 선택"}
                      </span>
                      <CaretDownFilled
                        style={{
                          fontSize: "12px",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      />
                    </div>
                    {bankDropdownOpen && (
                      <div className="absolute left-0 top-full mt-0 w-full border border-t-0 rounded-b-lg overflow-hidden z-10 bg-white">
                        {bankItems.map((item) => (
                          <div
                            key={item.key}
                            className="flex items-center justify-start w-full py-2 px-3 bg-white hover:bg-gray-100 cursor-pointer"
                            onClick={() => {
                              setFormData((prev) => ({
                                ...prev,
                                bankId: item.key,
                              }));
                              setBankDropdownOpen(false);
                            }}
                          >
                            <span className="text-sm">{item.label}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex-[7]">
                    <p className="text-sm mb-1 text-left">계좌번호</p>
                    <input
                      name="account"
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
                  <p className="text-[10px] text-[#f74a4a] text-left mt-1">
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
            <h2 className="text-[30px] font-[700] mb-2 w-full text-left">
              {storeDraft.name}
            </h2>
            <p className="text-[20px] font-[400] mb-8 w-full text-left">
              매장 정보를 입력해주세요.
            </p>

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
                      {partTimes.map((pt) => (
                        <div
                          key={pt.id}
                          className="flex items-center gap-3 ml-7"
                        >
                          <input
                            type="text"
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
                            start={pt.start}
                            end={pt.end}
                            onStartChange={(val) =>
                              handlePartTimeChange(pt.id, "start", val)
                            }
                            onEndChange={(val) =>
                              handlePartTimeChange(pt.id, "end", val)
                            }
                          />
                          <div
                            onClick={() => handleRemovePartTime(pt.id)}
                            className={`w-[22px] h-[22px] rounded-full bg-[#555] text-white flex items-center justify-center text-[10px] shrink-0 ${partTimes.length <= 1 ? "opacity-30 cursor-not-allowed" : "cursor-pointer"}`}
                          >
                            ✕
                          </div>
                        </div>
                      ))}
                    </div>

                    <div
                      onClick={handleAddPartTime}
                      className="flex items-center justify-center gap-1 w-full mt-4 py-2 text-[14px] text-[#87888c] cursor-pointer"
                    >
                      <PlusCircleOutlined /> 추가하기
                    </div>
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
        <div className="w-full mt-8">
          <button
            type="button"
            onClick={handleNext}
            disabled={!isStepComplete() || isLoading || registration.busy || (role === "owner" && step === 3 && !registration.ready)}
            className="rssol-registration-button rssol-registration-button--primary"
          >
            {isLoading || registration.busy ? "등록 확인 중..." : getButtonText()}
          </button>
        </div>
      </div>
    </div>
  );
}
