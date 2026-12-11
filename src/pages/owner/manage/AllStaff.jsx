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
  const [employees, setEmployees] = useState();

  useEffect(() => {
    (async () => {
      const response = await getAllWorkerSummary(
        today.format("YYYY"),
        today.format("M"),
      );
      setEmployees(response.staffList);
    })();
  }, []);

  return (
    <div className="w-full scrollbar-hide">
      <TopBar title="직원관리" />
      {employees?.some(emp => emp.role !== 'OWNER') ? (
        <div className="flex flex-col w-full h-full items-center mt-5 pb-5 px-3 gap-5 overflow-y-auto">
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
      ) : (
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
