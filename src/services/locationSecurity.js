const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export class LocationFailure extends Error {
  constructor(code, message) { super(message); this.name = "LocationFailure"; this.code = code; }
}

export function validCoordinates(latitude, longitude) {
  return typeof latitude === "number" && Number.isFinite(latitude) && Math.abs(latitude) <= 90 &&
    typeof longitude === "number" && Number.isFinite(longitude) && Math.abs(longitude) <= 180;
}

export function observationFromPosition(position) {
  const coords = position?.coords;
  if (!validCoordinates(coords?.latitude, coords?.longitude) ||
      typeof coords?.accuracy !== "number" || !Number.isFinite(coords.accuracy) || coords.accuracy < 0 ||
      typeof position.timestamp !== "number" || !Number.isFinite(position.timestamp) ||
      !Number.isFinite(new Date(position.timestamp).getTime())) {
    throw new LocationFailure("LOCATION_INVALID", "위치 좌표·정확도·관측 시각을 확인할 수 없습니다. 위치를 다시 확인해 주세요.");
  }
  return { latitude: coords.latitude, longitude: coords.longitude, accuracyMeters: coords.accuracy,
    observedAt: new Date(position.timestamp).toISOString() };
}

export function observeBrowserLocation({ geolocation, secure = true } = {}) {
  if (!secure) return Promise.reject(new LocationFailure("LOCATION_INSECURE", "보안 연결에서 위치를 확인해 주세요."));
  if (!geolocation?.getCurrentPosition) return Promise.reject(new LocationFailure("LOCATION_UNSUPPORTED", "이 환경에서 위치를 확인할 수 없습니다. 위치를 지원하는 브라우저나 앱에서 다시 시도해 주세요."));
  return new Promise((resolve, reject) => {
    geolocation.getCurrentPosition(position => {
      try { resolve(observationFromPosition(position)); } catch (error) { reject(error); }
    }, error => {
      const messages = {
        1: ["LOCATION_DENIED", "위치 권한이 거절됐습니다. 브라우저·기기 설정에서 위치 권한을 허용한 뒤 다시 눌러 주세요."],
        2: ["LOCATION_UNAVAILABLE", "기기 위치 기능이 꺼져 있거나 위치를 수신할 수 없습니다. 위치 기능을 켜고 창가 등 수신이 나은 곳에서 다시 시도해 주세요."],
        3: ["LOCATION_TIMEOUT", "위치 확인 시간이 초과됐습니다. 위치 기능과 연결 상태를 확인한 뒤 다시 눌러 주세요."],
      };
      const [code, message] = messages[error?.code] || ["LOCATION_FAILED", "위치를 확인하지 못했습니다. 기기 상태를 확인한 뒤 다시 시도해 주세요."];
      reject(new LocationFailure(code, message));
    }, { enableHighAccuracy: true, maximumAge: 0, timeout: 10000 });
  });
}

export function checkObservation(observation, policy, now = Date.now()) {
  const age = now - Date.parse(observation?.observedAt);
  if (!policy?.requiresLocationCheck || !Number.isFinite(policy.maxAccuracyMeters) || !Number.isFinite(policy.maxAgeSeconds))
    throw new LocationFailure("LOCATION_POLICY_MISSING", "매장의 위치 인정 기준을 확인하지 못했습니다. 관리자에게 확인해 주세요.");
  if (!validCoordinates(observation?.latitude, observation?.longitude) || !Number.isFinite(observation?.accuracyMeters) || observation.accuracyMeters < 0 || !Number.isFinite(age))
    throw new LocationFailure("LOCATION_INVALID", "위치 정보를 다시 확인해 주세요.");
  if (observation.accuracyMeters > policy.maxAccuracyMeters)
    throw new LocationFailure("LOCATION_INACCURATE", `위치 오차가 ${policy.maxAccuracyMeters}m를 넘습니다. 실내 오차가 작아지는 곳에서 다시 시도해 주세요.`);
  if (age < 0 || age > policy.maxAgeSeconds * 1000)
    throw new LocationFailure("LOCATION_STALE", "관측 시각이 오래됐거나 기기 시각이 맞지 않습니다. 자동 시각 설정을 확인하고 새 위치를 받아 주세요.");
  return observation;
}

export function requirePassedLocationCheck(result, storeId, now = Date.now()) {
  if (Number(result?.storeId) !== Number(storeId) || result?.passed !== true || !UUID.test(result?.checkId || "") ||
      !Number.isFinite(Date.parse(result.expiresAt)) || Date.parse(result.expiresAt) <= now) {
    throw new LocationFailure(result?.code || "LOCATION_CHECK_FAILED", result?.message || "매장 위치 확인에 실패했습니다. 새 위치로 다시 시도해 주세요.");
  }
  return result.checkId;
}

export function createLocationPreparer({ api, observe, now = () => Date.now() }) {
  return async (scope, check) => {
    const requestConfig = () => { check(); return check.requestConfig?.() || {}; };
    const { data: location } = await api.get(`stores/${scope.storeId}/location`, requestConfig());
    check();
    if (Number(location.storeId) !== Number(scope.storeId) || location.configured !== true)
      throw new LocationFailure("STORE_LOCATION_UNCONFIRMED", location.message || "매장의 주소와 위치 확인이 필요합니다. 점주에게 위치 설정을 요청해 주세요.");
    const observation = await observe();
    check();
    checkObservation(observation, location.policy, now());
    // Raw employee location is transient and never returned to a caller's outbox.
    const { data } = await api.post("attendance/location-checks", { storeId: Number(scope.storeId), ...observation }, requestConfig());
    check();
    if (data.locationVersion !== location.version)
      throw new LocationFailure("STORE_LOCATION_CHANGED", "확인 중 매장 위치가 바뀌었습니다. 새 위치로 다시 확인해 주세요.");
    return requirePassedLocationCheck(data, scope.storeId, now());
  };
}
