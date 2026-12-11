import api from "./Api.js";
import { createOwnerRegistrationClient, createOwnerRegistrationOutbox } from "./ownerRegistrationClient.js";

export const searchStoreCandidates = async params => (await api.get("store-candidates", { params })).data;
export async function getOwnerRegistrationUser() {
  const { data } = await api.get("auth/me");
  if (!Number.isSafeInteger(data.userId) || data.userId < 1) throw new Error("로그인 계정을 확인해 주세요.");
  return data.userId;
}
export const ownerRegistrationClient = createOwnerRegistrationClient({ api,
  outbox: createOwnerRegistrationOutbox(localStorage), createId: () => crypto.randomUUID(),
  hashBody: async body => {
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(body)));
    return Array.from(new Uint8Array(digest), value => value.toString(16).padStart(2, "0")).join("");
  },
});
