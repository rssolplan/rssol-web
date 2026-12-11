import { validCoordinates } from "./locationSecurity.js";

// Loading or replacing a candidate never carries a prior confirmation forward.
export function locationDraftFromCoordinates(candidate) {
  return { latitude: candidate?.latitude == null ? "" : String(candidate.latitude),
    longitude: candidate?.longitude == null ? "" : String(candidate.longitude), confirmed: false };
}

export function locationAddressMatches(address, savedAddress) {
  return typeof savedAddress === "string" && savedAddress.trim().length > 0 && String(address || "").trim() === savedAddress;
}

export function buildConfirmedStoreCoordinates({ latitude, longitude, confirmed }) {
  if (String(latitude ?? "").trim() === "" || String(longitude ?? "").trim() === "" ||
      !validCoordinates(Number(latitude), Number(longitude)) || confirmed !== true)
    throw new Error("실제 매장 좌표와 확인 항목을 확인해 주세요.");
  return { latitude: Number(latitude), longitude: Number(longitude) };
}

export function buildStoreLocationUpdate({ address, savedAddress, latitude, longitude, confirmed, expectedVersion }) {
  if (!locationAddressMatches(address, savedAddress))
    throw new Error("변경한 매장 주소를 먼저 저장하고 이 화면에서 다시 확인해 주세요.");
  const coordinates = buildConfirmedStoreCoordinates({ latitude, longitude, confirmed });
  if (!Number.isSafeInteger(expectedVersion) || expectedVersion < 0)
    throw new Error("매장 위치 버전을 다시 확인해 주세요.");
  return { address: savedAddress, ...coordinates, confirmed: true, expectedVersion };
}
