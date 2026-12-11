import { locationDraftFromCoordinates, buildConfirmedStoreCoordinates } from "./storeLocationDraft.js";

// Provider display text is always rendered as text, never inserted as HTML.
export function plainPlaceText(value) {
  if (typeof value !== "string") return "";
  return value.replace(/<[^>]*>/g, "").replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi, (match, entity) => {
    const named = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
    if (named[entity.toLowerCase()] != null) return named[entity.toLowerCase()];
    const code = entity[1]?.toLowerCase() === "x" ? parseInt(entity.slice(2), 16) : parseInt(entity.slice(1), 10);
    return Number.isSafeInteger(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : match;
  }).trim();
}

export function emptyStoreCandidateDraft() {
  return { name: "", address: "", category: "", ...locationDraftFromCoordinates(null) };
}

export function draftFromStoreCandidate(candidate) {
  return { name: plainPlaceText(candidate?.name), address: plainPlaceText(candidate?.address),
    category: plainPlaceText(candidate?.category), ...locationDraftFromCoordinates(candidate) };
}

export function editStoreCandidateDraft(draft, field, value) {
  return { ...draft, [field]: value, ...(["address", "latitude", "longitude"].includes(field) ? { confirmed: false } : {}) };
}

export function safeNaverReference(value) {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password || url.port ||
        !["naver.me", "map.naver.com", "m.map.naver.com"].includes(url.hostname)) return null;
    return url.href;
  } catch { return null; }
}

export function buildOwnerRegistration(draft, details) {
  const name = String(draft.name || "").trim(), address = String(draft.address || "").trim();
  const category = String(draft.category || "").trim();
  const phoneNumber = String(details.phoneNumber || "").trim();
  const businessRegistrationNumber = String(details.businessRegistrationNumber || "").trim();
  if (!name || !address || !phoneNumber || phoneNumber.length < 8 || !/^\d{10}$/.test(businessRegistrationNumber) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(details.hireDate || ""))
    throw new Error("매장 이름·주소·전화번호, 10자리 사업자 등록 번호와 입사 날짜를 확인해 주세요.");
  if (name.length > 100 || address.length > 255 || category.length > 100)
    throw new Error("매장 이름과 업종은 100자, 주소는 255자 이내로 입력해 주세요.");
  const hasCoordinates = String(draft.latitude ?? "").trim() !== "" || String(draft.longitude ?? "").trim() !== "";
  const location = hasCoordinates ? { ...buildConfirmedStoreCoordinates(draft), locationConfirmed: true }
    : { latitude: null, longitude: null, locationConfirmed: false };
  return { name, address, category: category || null, ...location, phoneNumber, businessRegistrationNumber,
    hireDate: details.hireDate, ...(details.storeSetting ? { storeSetting: details.storeSetting } : {}) };
}
