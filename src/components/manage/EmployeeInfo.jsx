import RolePortrait from "../common/RolePortrait.jsx";
import RoundTag from "../common/RoundTag.jsx";
import CoinIcon from "../../assets/icons/CoinIcon.jsx";
import PhoneIcon from "../../assets/icons/PhoneIcon.jsx";
import DollarIcon from "../../assets/icons/DollarIcon.jsx";
import CheckOutlined from "@ant-design/icons/es/icons/CheckOutlined";
import '../../styles/scheduleWorkspace.css';

function EmployeeInfo({
  tab,
  profileImageUrl,
  username,
  role,
  employmentStatus,
  lateCount,
  absenceCount,
  onPayroll,
  tel,
  bankName,
  accountNumber,
  check,
  onCheck,
}) {
  return (
    <div className="flex flex-row w-full items-center">
      <RolePortrait className="staff-avatar" role={role === "MANAGER" ? "manager" : role === "OWNER" ? "owner" : "employee"} photo={profileImageUrl} />
      <div className="flex flex-col w-full gap-1">
        <div
          className={`flex-1 flex flex-row items-center justify-between ${tab === 0 && "mb-2"}`}
        >
          <div className="flex flex-row items-center min-w-0">
            <p className="text-[16px] font-[600] truncate mr-2">{username}</p>
            {tab === 0 && (
              <RoundTag className="!px-3 !py-[1px] !text-[12px] !font-[400]">
                {role === "MANAGER" ? "매니저" : role === "OWNER" ? "사장님" : "알바생"}
              </RoundTag>
            )}
            {tab === 0 && employmentStatus === "RESIGNED" && <span className="ml-2">퇴사</span>}
            {tab === 0 && employmentStatus === "ON_LEAVE" && <span className="ml-2">휴직</span>}
          </div>
          {tab === 0 && (
            <div className="flex-shrink-0 flex flex-row items-center gap-2">
              <p className="text-[12px] font-[400] text-[#26272A] whitespace-nowrap">
                지각 {lateCount}회
              </p>
              <p className="text-[12px] font-[400] text-[#26272A] whitespace-nowrap">
                결근 {absenceCount}회
              </p>
            </div>
          )}
        </div>
        <div className="flex flex-row items-center">
          <CoinIcon className="size-[18px]" />
          {onPayroll ? <button type="button" className="schedule-button" onClick={event => { event.stopPropagation(); onPayroll(); }}>예상 급여는 급여 화면에서 확인</button>
            : <p className="text-[14px] font-[500] pl-3">예상 급여는 급여 화면에서 확인</p>}
        </div>
        {tab === 0 && (
          <div className="flex flex-row items-center">
            <PhoneIcon className="size-[18px]" />
            <p className="text-[14px] font-[500] pl-3">{tel || "-"}</p>
          </div>
        )}
        <div className="flex flex-row items-center">
          <DollarIcon />
          <p className="text-[14px] font-[500] pl-3">
            {bankName} {accountNumber}
          </p>
        </div>
      </div>
      {tab === 1 && (
        <div className="flex flex-col items-center justify-center gap-2">
          <div
            className={`flex size-[30px] rounded-full border-[1px] ${check ? "border-[#3370FF]" : "border-[#606060]"} cursor-pointer items-center justify-center`}
            onClick={onCheck}
          >
            {check && (
              <CheckOutlined style={{ fontWeight: "bold", fontSize: "20px", color: "#3370FF" }} />
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default EmployeeInfo;
