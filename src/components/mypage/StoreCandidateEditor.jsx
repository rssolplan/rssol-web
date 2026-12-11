import { useEffect, useRef, useState } from "react";
import { searchStoreCandidates } from "../../services/StoreCandidateService.js";
import { observeBrowserLocation, validCoordinates } from "../../services/locationSecurity.js";
import { draftFromStoreCandidate, editStoreCandidateDraft, plainPlaceText, safeNaverReference } from "../../services/storeCandidateDraft.js";
import { getSessionVersion } from "../../services/session.js";
import "../../styles/storeRegistration.css";

const inputClass = "border rounded-lg p-3 w-full mt-1 text-sm";
const buttonClass = "rssol-registration-button";

export default function StoreCandidateEditor({ value, onChange, disabled = false }) {
  const [query, setQuery] = useState("");
  const [center, setCenter] = useState({ latitude: "", longitude: "" });
  const [radius, setRadius] = useState("1000");
  const [reference, setReference] = useState("");
  const [results, setResults] = useState(null), [busy, setBusy] = useState(false), [message, setMessage] = useState("");
  const request = useRef(0), mounted = useRef(false), locked = useRef(false), search = useRef(null);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; request.current += 1; }; }, []);
  const resetSearch = () => {
    request.current += 1; locked.current = false; setBusy(false); setResults(null); setMessage(""); search.current = null;
  };
  const lookup = async ({ currentLocation = false, nextPage = false } = {}) => {
    if (disabled || locked.current) return;
    const name = query.trim();
    if (!nextPage && (name.length < 2 || name.length > 80)) { setMessage("검색할 매장 이름을 2~80자로 입력해 주세요."); return; }
    locked.current = true;
    const id = ++request.current, version = getSessionVersion();
    const valid = () => mounted.current && request.current === id && getSessionVersion() === version;
    setBusy(true); setMessage("");
    try {
      let params = nextPage ? { ...search.current, page: results.page + 1 } : null;
      if (!nextPage) {
        let coordinates = center;
        if (currentLocation) {
          coordinates = await observeBrowserLocation({ geolocation: navigator.geolocation, secure: window.isSecureContext });
          if (!valid()) return;
          setCenter({ latitude: String(coordinates.latitude), longitude: String(coordinates.longitude) });
        }
        if (String(coordinates.latitude).trim() === "" || String(coordinates.longitude).trim() === "" ||
            !validCoordinates(Number(coordinates.latitude), Number(coordinates.longitude))) throw new Error("검색 중심 위도·경도를 입력하거나 내 위치 주변 검색을 눌러 주세요.");
        const radiusMeters = Number(radius);
        if (!Number.isInteger(radiusMeters) || radiusMeters < 1 || radiusMeters > 2000) throw new Error("검색 반경을 1~2000m로 입력해 주세요.");
        params = { name, latitude: Number(coordinates.latitude), longitude: Number(coordinates.longitude), radiusMeters, page: 1 };
      }
      const response = await searchStoreCandidates(params);
      if (!valid()) return;
      if (!response || !Array.isArray(response.items) || !Number.isInteger(response.page)) throw new Error("검색 결과를 확인할 수 없습니다. 직접 입력할 수 있습니다.");
      search.current = params;
      setResults({ ...response, items: nextPage ? [...(results?.items || []), ...response.items] : response.items });
      setMessage(response.items.length ? "주소와 업종을 비교해 실제 매장을 선택하세요. 선택 후 내용을 수정하고 위치를 확인할 수 있습니다." : "이 페이지에 일치하는 매장이 없습니다. 다음 결과를 더 조회하거나 직접 입력해 주세요.");
    } catch (error) {
      if (valid()) setMessage(error.response?.status === 503 ? "매장 검색을 현재 사용할 수 없습니다. 아래에서 직접 입력해 등록할 수 있습니다." : error.message || "검색하지 못했습니다. 직접 입력할 수 있습니다.");
    } finally { if (valid()) { locked.current = false; setBusy(false); } }
  };
  const link = safeNaverReference(reference.trim());
  const coordinatesValid = String(value.latitude).trim() !== "" && String(value.longitude).trim() !== "" && validCoordinates(Number(value.latitude), Number(value.longitude));
  const edit = (field, next) => { if (!disabled) onChange(editStoreCandidateDraft(value, field, next)); };
  return <section aria-label="매장 검색 및 확인" className="w-full text-left space-y-4">
    <div className="rounded-xl border border-blue-100 bg-blue-50 p-4 space-y-3">
      <h3 className="font-semibold">매장 정보를 찾아 입력하기</h3>
      <p className="text-xs text-gray-700">소상공인시장진흥공단의 주변 상가 정보에서 찾습니다. 정보가 오래됐거나 일부만 조회될 수 있어요. 검색 없이 아래에 직접 입력해도 됩니다.</p>
      <label className="block text-sm">찾을 매장 이름<input aria-label="찾을 매장 이름" value={query} maxLength={80} disabled={disabled}
        onChange={event => { resetSearch(); setQuery(event.target.value); }} className={inputClass} placeholder="매장명 또는 지점명" /></label>
      <p className="text-xs">내 위치는 버튼을 누른 때에만 검색 중심으로 사용하며 저장하지 않습니다. 매장의 출퇴근 좌표로 자동 설정되지 않습니다.</p>
      <button type="button" onClick={() => lookup({ currentLocation: true })} disabled={disabled || busy} className={buttonClass}>내 위치 주변 검색</button>
      <details>
        <summary className="text-sm cursor-pointer">검색 중심과 반경 직접 입력</summary>
        <div className="grid grid-cols-2 gap-2 mt-2">
          <label className="text-sm">검색 중심 위도<input aria-label="검색 중심 위도" inputMode="decimal" value={center.latitude} disabled={disabled} className={inputClass}
            onChange={event => { resetSearch(); setCenter(previous => ({ ...previous, latitude: event.target.value })); }} /></label>
          <label className="text-sm">검색 중심 경도<input aria-label="검색 중심 경도" inputMode="decimal" value={center.longitude} disabled={disabled} className={inputClass}
            onChange={event => { resetSearch(); setCenter(previous => ({ ...previous, longitude: event.target.value })); }} /></label>
        </div>
        <label className="block text-sm mt-2">검색 반경(m)<input aria-label="검색 반경" inputMode="numeric" value={radius} disabled={disabled} className={inputClass}
          onChange={event => { resetSearch(); setRadius(event.target.value); }} /></label>
        <button type="button" onClick={() => lookup()} disabled={disabled || busy} className={`${buttonClass} mt-2`}>입력한 중심 주변 검색</button>
      </details>
      {busy && <p role="status" className="text-sm">주변 매장을 확인하고 있습니다...</p>}
      {message && <p role="status" className="text-sm">{message}</p>}
      {results && <div className="space-y-2">
        {results.items.map((candidate, index) => <button type="button" key={`${candidate.sourceId || "candidate"}-${index}`} disabled={disabled || busy}
          aria-label={`후보 선택: ${plainPlaceText(candidate.name)} / ${plainPlaceText(candidate.address)}`}
          onClick={() => { onChange(draftFromStoreCandidate(candidate)); setMessage("후보를 입력했습니다. 실제 매장인지 확인하고 아래 내용을 수정해 주세요. 위치 확인은 아직 완료되지 않았습니다."); }}
          className="rssol-registration-button rssol-registration-button--candidate">
          <span className="block font-semibold text-sm">{plainPlaceText(candidate.name) || "이름 정보 없음"}</span>
          <span className="block text-xs mt-1">{plainPlaceText(candidate.address) || "주소 정보 없음 — 직접 입력 필요"}</span>
          <span className="block text-xs text-gray-600">{plainPlaceText(candidate.category) || "업종 정보 없음"}{candidate.referenceMonth ? ` · 기준 ${plainPlaceText(candidate.referenceMonth)}` : ""}</span>
        </button>)}
        <p className="text-xs text-gray-600">제공: 소상공인시장진흥공단 상가(상권)정보. {results.partial || results.hasNext ? "전체 매장 중 일부 페이지를 조회했습니다. 검색 결과가 없다고 매장이 없는 것은 아닙니다." : "실제 주소·위치와 다르면 수정해 주세요."}</p>
        {results.hasNext && <button type="button" disabled={disabled || busy} onClick={() => lookup({ nextPage: true })} className={buttonClass}>다음 결과 더 조회</button>}
      </div>}
      <details>
        <summary className="text-sm cursor-pointer">네이버 지도 공유 링크 참고</summary>
        <p className="text-xs mt-2">공유 링크는 외부 지도에서 참고하는 용도입니다. 링크의 매장 정보를 자동으로 가져오지 않습니다. 아래에는 점주가 확인한 본인 매장의 정보를 입력해 주세요.</p>
        <input aria-label="네이버 지도 공유 링크" type="url" value={reference} disabled={disabled} onChange={event => setReference(event.target.value)} placeholder="https://naver.me/..." className={inputClass} />
        {link ? <a href={link} target="_blank" rel="noopener noreferrer" className="text-blue-700 underline text-sm">네이버 지도에서 참고하기 (새 창)</a>
          : reference ? <p className="text-xs">https://naver.me 또는 map.naver.com의 공유 링크를 입력해 주세요.</p> : null}
      </details>
    </div>
    <h3 className="font-semibold">매장 정보 확인·수정</h3>
    {[["name", "매장 이름", 100], ["address", "매장 주소", 255], ["category", "업종 (선택)", 100]].map(([field, label, maxLength]) =>
      <label key={field} className="block text-sm">{label}<input aria-label={label} value={value[field]} disabled={disabled} maxLength={maxLength} onChange={event => edit(field, event.target.value)} className={inputClass} /></label>)}
    <div className="grid grid-cols-2 gap-2">
      <label className="block text-sm">매장 위도<input aria-label="매장 위도" inputMode="decimal" value={value.latitude} disabled={disabled} onChange={event => edit("latitude", event.target.value)} className={inputClass} /></label>
      <label className="block text-sm">매장 경도<input aria-label="매장 경도" inputMode="decimal" value={value.longitude} disabled={disabled} onChange={event => edit("longitude", event.target.value)} className={inputClass} /></label>
    </div>
    <label className="flex gap-2 text-sm items-start"><input aria-label="매장 위치 확인" type="checkbox" checked={value.confirmed} disabled={disabled || !coordinatesValid}
      onChange={event => edit("confirmed", event.target.checked)} className="mt-1" />입력한 주소와 좌표가 실제 매장 위치임을 확인했습니다.</label>
    <button type="button" disabled={disabled} onClick={() => onChange({ ...value, latitude: "", longitude: "", confirmed: false })} className={buttonClass}>위치는 나중에 설정하기</button>
    <p className="text-xs text-gray-600">주소나 좌표를 수정하면 위치 확인이 해제됩니다. 좌표 없이도 등록할 수 있으며, 매장 설정에서 위치를 확인하기 전까지 출퇴근 위치 확인을 사용할 수 없습니다.</p>
  </section>;
}
