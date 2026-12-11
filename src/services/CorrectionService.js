import api from "./Api.js";
import { getSessionVersion } from "./session.js";
import { createCorrectionClient } from "./correctionClient.js";
import { createCorrectionOutbox } from "./correctionOutbox.js";
export const correctionClient = createCorrectionClient({ api, getVersion: getSessionVersion, createId: () => crypto.randomUUID() });
export const correctionOutbox = createCorrectionOutbox(localStorage);

export async function getCorrectionScope() {
  const { data } = await api.get("auth/me");
  if (!data.userId || !data.activeStoreId) throw new Error("활성 매장에 참여한 뒤 정정을 요청해 주세요.");
  return { userId: Number(data.userId), storeId: Number(data.activeStoreId), position: data.position };
}
