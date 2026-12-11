import api from "./Api.js";
import { getSessionVersion } from "./session.js";
import { createAttendanceSync } from "./attendanceSync.js";
import { prepareAttendanceLocation } from "./LocationService.js";

export const getAttendanceScope = async () => {
  const { data } = await api.get("auth/me");
  if (!data.activeStoreId) throw new Error("매장 소속을 먼저 설정해주세요.");
  return { userId: Number(data.userId), storeId: Number(data.activeStoreId) };
};

export const attendanceSync = createAttendanceSync({
  api,
  storage: localStorage,
  getVersion: getSessionVersion,
  isOnline: () => navigator.onLine !== false,
  now: () => new Date(),
  createId: () => crypto.randomUUID(),
  prepareLocation: prepareAttendanceLocation,
});
