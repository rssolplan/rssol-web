import { useNavigate } from "react-router-dom";
import { useState, useEffect } from "react";
import dayjs from "dayjs";
import EmployeeInfo from "../../../components/manage/EmployeeInfo";
import Box from "../../../components/common/Box";
import { getAllWorkerSummary } from "../../../services/StoreService";
import TopBar from "../../../components/layout/header/TopBar";

function AllStaff() {
  const today = dayjs();
  const navigate = useNavigate();
  const [employees, setEmployees] = useState(null);
  const [error,setError] = useState(false);
  const [retry,setRetry] = useState(0);

  useEffect(() => {
    let current = true;
    setError(false);
    getAllWorkerSummary(today.format("YYYY"), today.format("M"))
      .then(result => {
        if (!Array.isArray(result?.staffList)) throw new Error("직원 목록 형식을 확인할 수 없습니다.");
        if (current) setEmployees(result.staffList);
      })
      .catch(() => { if (current) setError(true); });
    return () => { current = false; };
  }, [retry]);

  return (
    <div className="staff-directory">
      <TopBar title="매장 운영" /><h1>직원 관리</h1>
      {error ? <p role="alert" className="ui-notice">직원 목록을 불러오지 못했어요. <button onClick={()=>setRetry(n=>n+1)}>다시 확인</button></p> : employees === null ? <p role="status">직원 목록 확인 중…</p> : null}
      {employees?.some(emp => emp.role !== 'OWNER') ? (
        <div className="staff-tiles flex flex-col w-full h-full items-center mt-5 pb-5 px-3 gap-5 overflow-y-auto">
          {employees.map(
            (emp) =>
              emp.role !== "OWNER" && (
                <Box
                  key={emp.userStoreId}
                  disabled={false}
                  onClick={() => {
                    navigate(`/owner/manage/employee/${emp.userStoreId}`);
                  }}
                >
                  <EmployeeInfo
                    tab={0}
                    profileImageUrl={emp.profileImageUrl}
                    username={emp.username}
                    role={emp.role}
                    employmentStatus={emp.employmentStatus}
                    lateCount={emp.lateCount}
                    absenceCount={emp.absenceCount}
                    onPayroll={() => navigate(`/owner/manage/wage?member=${emp.userStoreId}`)}
                    tel={emp.tel}
                    bankName={emp.bankName}
                    accountNumber={emp.accountNumber}
                  />
                </Box>
              ),
          )}
        </div>
      ) : employees && !error && (
        <div className="w-full h-full flex items-center justify-center mt-20">
          <p className="text-[16px] text-gray-500 font-[400]">
            등록된 직원이 없습니다
          </p>
        </div>
      )}
    </div>
  );
}

export default AllStaff;
