import BankSelect from "./BankSelect.jsx";
import { useState, useEffect } from "react";
import CopyIcon from "../../assets/icons/CopyIcon.jsx";
import MessageModal from "../common/MessageModal.jsx";

function InfoItem({ data, isEdit = false, onUpdate }) {
  const [value, setValue] = useState(data.content);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setValue(data.content);
  }, [data.content]);

  const handleCopy = async () => {
    if (!value) return;

    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);

      setTimeout(() => {
        setCopied(false);
      }, 1000);
    } catch (err) {
      console.error("Copy failed", err?.response?.status ?? "unknown");
    }
  };

  const handleChange = (e) => {
    const newValue = e.target.value;
    setValue(newValue);
    if (data.check) {
      const isValid = data.check(newValue);
      setError(isValid ? "" : `*${data.msg}`);
    }
    if (onUpdate) {
      if (data.title === "은행 계좌번호")
        onUpdate(data.title, newValue, data.id);
      else onUpdate(data.title, newValue);
    }
  };

  return (
    <div>
      <div className="flex flex-row w-full items-center gap-2">
        <div className="flex flex-shrink-0 items-center justify-center size-[40px]">
          {data.icon}
        </div>
        <div className="flex flex-col w-full items-start gap-2">
          <p className="text-[14px] font-[600] text-[#87888c] text-left">
            {data.title}
          </p>
          {(() => {
            if (data.title === "매장 등록 코드" || data.title === "등록 매장") {
              return (
                <div className="flex flex-row items-center">
                  <p className="text-black text-[18px] font-[600]">
                    {data.content}
                  </p>
                  {data.title === "매장 등록 코드" && (
                    <CopyIcon
                      className="mx-2 cursor-pointer"
                      onClick={handleCopy}
                    />
                  )}
                </div>
              );
            }
            if (data.title === "은행 계좌번호") {
              return isEdit ? (
                <div className="flex flex-row items-center gap-2">
                  <BankSelect value={data.id} onChange={id => onUpdate(data.title, value, id)} />
                  <input
                    className="text-black text-[18px] font-[600]"
                    aria-label={data.title}
                    value={value ?? ""}
                    onChange={handleChange}
                  />
                </div>
              ) : (
                <div className="flex flex-row items-center gap-2">
                  <p className="text-black text-[18px] font-[600]">
                    {data.content ? [data.bankName, data.content].filter(Boolean).join(" ") : "미등록"}
                  </p>
                </div>
              );
            } else {
              return (
                <input
                  className="text-black text-[18px] font-[600]"
                  aria-label={data.title}
                    value={value ?? ""}
                  placeholder={!isEdit ? "미등록" : undefined}
                  disabled={!isEdit}
                  onChange={handleChange}
                />
              );
            }
          })()}
        </div>
      </div>
      {isEdit &&
      data.title !== "매장 등록 코드" &&
      data.title !== "등록 매장" ? (
        <div className="h-[12px] border-b border-[#87888c] ml-11 text-[10px] font-[400] text-[#f74a7a] text-left">
          {error}
        </div>
      ) : (
        <div className="h-[12px]  ml-11"></div>
      )}
      {copied && (
        <MessageModal isOpen={copied} onClose={() => setCopied(false)}>
          <p className="text-[16px] font-[400]">복사 완료되었습니다.</p>
        </MessageModal>
      )}
    </div>
  );
}

export default InfoItem;
