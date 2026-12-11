import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import PencilIcon from "../../assets/icons/PencilIcon.jsx";
import InfoItem from "./InfoItem.jsx";
import RightArrowIcon from "../../assets/icons/RightArrowIcon.jsx";

function InfoBox({ head, myData, onDataUpdate, role }) {
  const [isEdit, setIsEdit] = useState(false);
  const [tempData, setTempData] = useState(myData);
  const [saving,setSaving] = useState(false);
  const [error,setError] = useState("");
  const navigate = useNavigate();

  useEffect(() => {
    setTempData(myData);
  }, [myData]);

  const handleUpdate = (title, newValue, id) => {
    const updatedData = tempData.map((d) => {
      if (d.title === title) {
        if (d.title === "은행 계좌번호") {
          return { ...d, id: id, content: newValue };
        } else {
          return { ...d, content: newValue };
        }
      }
      return d;
    });
    setTempData(updatedData);
  };

  const handleSave = async () => {
    if (saving) return;
    setSaving(true); setError("");
    try { await onDataUpdate(tempData); setIsEdit(false); }
    catch (cause) { setError(cause.message || "저장 결과를 확인하지 못했어요. 내 정보를 다시 확인해 주세요."); }
    finally { setSaving(false); }
  };

  if (!myData.length) return null;

  return (
    <div className="profile-section">
      {error && <p role="alert" className="ui-notice">{error}</p>}
      <div className="flex flex-row justify-between items-center">
        <p className="text-[18px] font-[500]">{head}</p>
        {isEdit ? (
          <button type="button" disabled={saving}
            className="flex items-center justify-center h-[25px] rounded-full px-[9px] border border-[#3370FF] text-[14px] font-[400] bg-[#fefffe] cursor-pointer"
            onClick={handleSave}
          >
            {saving ? "저장 중…" : "수정완료"}
          </button>
        ) : (
          <button type="button" aria-label={head + " 수정"} onClick={() => setIsEdit(true)}>
            <PencilIcon filled={true} />
          </button>
        )}
      </div>
      <div className="flex flex-col w-full gap-3">
        {tempData.map((d) =>
          d.title === "내 매장 관리" || d.title === "등록 매장 관리" ? (
            <div
              key={d.title}
              className="flex flex-row w-full items-center gap-2"
            >
              <div className="flex flex-shrink-0 items-center justify-center size-[40px]">
                {d.icon}
              </div>
              <div className="flex flex-col w-full items-start gap-2">
                <p className="text-[14px] font-[600] text-[#87888c] text-left">
                  {d.title}
                </p>
                <p className="w-full text-black text-[18px] font-[600] text-left">
                  {d.content}
                </p>
              </div>
              <div
                className="flex items-center justify-center cursor-pointer p-2"
                onClick={() => navigate(`/${role}/mypage/managestore`)}
              >
                <RightArrowIcon />
              </div>
            </div>
          ) : (
            <InfoItem
              key={d.title}
              data={d}
              isEdit={isEdit}
              onUpdate={handleUpdate}
            />
          ),
        )}
      </div>
    </div>
  );
}

export default InfoBox;
