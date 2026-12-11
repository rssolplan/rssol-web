import { useCallback, useEffect, useRef, useState } from "react";
import { getStoreLocation, updateStoreLocation } from "../../services/LocationService.js";
import { observeBrowserLocation } from "../../services/locationSecurity.js";
import { buildStoreLocationUpdate, locationAddressMatches, locationDraftFromCoordinates } from "../../services/storeLocationDraft.js";
import { getSessionVersion } from "../../services/session.js";

import "../../styles/storeRegistration.css";

export default function StoreLocationSettings({ storeId, address, savedAddress, addressSaving = false }) {
  const [location, setLocation] = useState(null);
  const [draft, setDraft] = useState(() => locationDraftFromCoordinates(null));
  const { latitude, longitude, confirmed } = draft;
  const [action, setAction] = useState("");
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);
  const request = useRef(0);
  const mounted = useRef(false);
  const lock = useRef(false);
  const currentStore = useRef(storeId);
  currentStore.current = storeId;
  const busy = action !== "";
  const run = useCallback(async (name, operation) => {
    if (lock.current) return;
    lock.current = true;
    const current = ++request.current;
    const version = getSessionVersion();
    const valid = () => mounted.current && current === request.current && version === getSessionVersion() && currentStore.current === storeId;
    setAction(name); setMessage(""); setFailed(false);
    try { await operation(valid); }
    catch (error) { if (valid()) { setFailed(true); setMessage(error.message || "매장 위치를 확인하지 못했습니다. 다시 시도해 주세요."); } }
    finally { if (valid()) { lock.current = false; setAction(""); } }
  }, [storeId]);
  const load = useCallback(() => run("load", async valid => {
    setLocation(null); setDraft(locationDraftFromCoordinates(null));
    const result = await getStoreLocation(storeId);
    if (!valid()) return;
    if (result?.storeId !== storeId || typeof result.configured !== "boolean")
      throw new Error("현재 매장 위치 정보를 확인하지 못했습니다. 다시 조회해 주세요.");
    setLocation(result);
    setDraft(locationDraftFromCoordinates(result));
  }), [run, storeId]);
  useEffect(() => {
    mounted.current = true; lock.current = false; setAction("");
    if (storeId) void load();
    return () => { mounted.current = false; request.current += 1; lock.current = false; };
  }, [load, savedAddress, storeId]);
  useEffect(() => { setDraft(previous => ({ ...previous, confirmed: false })); }, [address]);
  const addressMatches = Boolean(location && locationAddressMatches(address, location.address));
  const save = () => {
    if (addressSaving || !location) return;
    return run("save", async valid => {
      const body = buildStoreLocationUpdate({ address, savedAddress: location.address, ...draft, expectedVersion: location.version });
      const result = await updateStoreLocation(storeId, body);
      if (!valid()) return;
      if (result?.storeId !== storeId || result.configured !== true || result.address !== body.address)
        throw new Error("서버에서 위치 저장 완료를 확인하지 못했습니다. ‘위치 설정 다시 확인’으로 저장 상태를 확인해 주세요.");
      setLocation(result); setDraft(locationDraftFromCoordinates(result));
      setMessage("매장 위치를 저장했습니다. 이제 출퇴근 위치 확인에 이 위치가 사용됩니다.");
    });
  };
  const useCurrent = () => {
    if (addressSaving || !location) return;
    return run("observe", async valid => {
      const observation = await observeBrowserLocation({ geolocation: navigator.geolocation, secure: window.isSecureContext });
      if (!valid()) return;
      setDraft(locationDraftFromCoordinates(observation));
      setMessage(`현재 기기 위치를 입력했습니다. 표시 오차 약 ${Math.round(observation.accuracyMeters)}m입니다. 실제 매장 위치인지 확인 항목을 선택한 뒤 ‘매장 위치 저장’을 눌러 주세요.`);
    });
  };
  const disabled = busy || addressSaving || !location;
  return <section aria-label="매장 위치 설정" className="rssol-location-panel" aria-busy={busy}>
    <h3>매장 위치 설정</h3>
    <p role="status" className="rssol-location-status">{action === "load" ? "저장된 매장 위치를 불러오는 중..." : !location ? "저장 상태를 확인하지 못했습니다." : location.configured ? "저장 완료 · 출퇴근 위치 확인에 사용 중" : "미설정 · 매장 위치 저장이 필요합니다"}</p>
    <p>저장된 주소: {location?.address || "조회 후 표시됩니다"}</p>
    <p>주소는 ‘매장 정보 저장’, 좌표는 이 영역의 ‘매장 위치 저장’으로 각각 저장합니다.</p>
    {!addressMatches && location ? <p role="alert">주소가 저장된 주소와 다릅니다. 아래 ‘매장 정보 저장’으로 주소를 먼저 저장한 뒤 위치를 다시 확인해 주세요.</p> : null}
    <p>매장 현장에서 현재 기기 위치를 입력하거나 확인한 매장 좌표를 직접 입력하세요. 입력만으로 저장되지 않습니다.</p>
    <button type="button" onClick={useCurrent} disabled={disabled} className="rssol-registration-button rssol-location-current">{action === "observe" ? "현재 위치 확인 중..." : "현재 기기 위치 입력"}</button>
    <div className="rssol-location-coordinates">
      <label>매장 위도<input aria-label="매장 위도" inputMode="decimal" value={latitude} disabled={disabled}
        onChange={event => { setMessage(""); setDraft(previous => ({ ...previous, latitude: event.target.value, confirmed: false })); }} /></label>
      <label>매장 경도<input aria-label="매장 경도" inputMode="decimal" value={longitude} disabled={disabled}
        onChange={event => { setMessage(""); setDraft(previous => ({ ...previous, longitude: event.target.value, confirmed: false })); }} /></label>
    </div>
    <label className="rssol-location-confirm"><input aria-label="실제 매장 위치 확인" type="checkbox" checked={confirmed} disabled={disabled || !addressMatches}
      onChange={event => setDraft(previous => ({ ...previous, confirmed: event.target.checked }))} />입력한 주소와 좌표가 실제 매장 위치임을 확인했습니다.</label>
    {!confirmed && location && addressMatches ? <p>위치 확인 항목을 선택하면 저장 버튼을 사용할 수 있습니다.</p> : null}
    <button type="button" onClick={save} disabled={disabled || !addressMatches || !confirmed} className="rssol-registration-button rssol-registration-button--primary">{action === "save" ? "매장 위치 저장 중..." : "매장 위치 저장"}</button>
    <button type="button" onClick={load} disabled={busy || addressSaving} className="rssol-registration-button rssol-location-current">위치 설정 다시 확인</button>
    {message ? <p role={failed ? "alert" : "status"}>{message}</p> : null}
    {location?.policy ? <p className="rssol-location-policy">출근·퇴근 모두 {location.policy.radiusMeters}m 이내, 위치 오차 {location.policy.maxAccuracyMeters}m 이하, {location.policy.maxAgeSeconds}초 이내의 새 위치로 확인합니다. 직원의 원시 좌표는 저장하지 않습니다.</p> : null}
  </section>;
}
