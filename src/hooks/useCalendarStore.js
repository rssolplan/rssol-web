import { useEffect, useState } from "react";
import { getActiveStore } from "../services/MypageService.js";

export default function useCalendarStore() {
  const [activeStore, setActiveStore] = useState(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let current = true;
    setError("");
    getActiveStore().then(store => {
      if (!store?.storeId) throw new Error();
      if (current) setActiveStore(store);
    }).catch(() => {
      if (current) setError("활성 매장을 불러오지 못했어요.");
    });
    return () => { current = false; };
  }, [attempt]);
  return { activeStore, setActiveStore, error, retry: () => setAttempt(n => n + 1) };
}
