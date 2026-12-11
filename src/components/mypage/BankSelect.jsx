import { useEffect, useState } from "react";
import api from "../../services/Api.js";

export default function BankSelect({ value, onChange }) {
  const [banks, setBanks] = useState(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let current = true;
    setFailed(false);
    api.get("banks").then(({ data }) => {
      if (current) setBanks(data);
    }).catch(() => {
      if (current) setFailed(true);
    });
    return () => { current = false; };
  }, [attempt]);

  if (failed || banks?.length === 0) {
    return <div>
      <span role={failed ? "alert" : "status"}>{failed ? "은행 목록을 불러오지 못했어요." : "등록된 은행이 없어요."}</span>
      <button type="button" onClick={() => setAttempt(n => n + 1)}>다시 확인</button>
    </div>;
  }
  return <select aria-label="은행" className="w-full rounded-lg border p-2"
    disabled={!banks} value={value || ""}
    onChange={event => onChange(Number(event.target.value))}>
    <option value="">{banks ? "은행 선택" : "은행 조회 중…"}</option>
    {banks?.map(bank => <option key={bank.id} value={bank.id}>{bank.name}</option>)}
  </select>;
}
