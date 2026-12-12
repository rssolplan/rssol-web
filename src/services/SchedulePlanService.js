import api from './Api.js';
import { createSchedulePlanClient, createSchedulePlanOutbox } from './schedulePlanClient.js';

export async function getSchedulePlanScope() {
  const { data } = await api.get('auth/me');
  if (!Number.isSafeInteger(data.userId) || !Number.isSafeInteger(data.activeStoreId) || !['OWNER', 'STAFF'].includes(data.position))
    throw new Error('로그인한 매장과 역할을 확인해 주세요.');
  return { userId: data.userId, storeId: data.activeStoreId, position: data.position };
}
export const previewSchedulePlan = async body => (await api.post("schedule-plans/preview", body)).data;
export const listSchedulePlans = async () => (await api.get('schedule-plans')).data;
export const getSchedulePlan = async id => (await api.get(`schedule-plans/${id}`)).data;
export const getAvailabilityDraft = async id =>
  (await api.get(`schedule-plans/${id}/availability-draft`)).data;
export const putPlanAvailability = async (id, body) => (await api.put(`schedule-plans/${id}/availability`, body)).data;
export const generateSchedulePlan = async (id, body) => (await api.post(`schedule-plans/${id}/generate`, body)).data;
export const selectSchedulePlanCandidate = async (id, body) => (await api.put(`schedule-plans/${id}/candidate-selection`, body)).data;
export const saveSchedulePlanCandidate = async (id, body) => (await api.put(`schedule-plans/${id}/candidate`, body)).data;
export const schedulePlanClient = createSchedulePlanClient({ api,
  outbox: createSchedulePlanOutbox(localStorage), createId: () => crypto.randomUUID(),
  hashBody: async body => {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(body)));
    return Array.from(new Uint8Array(digest), value => value.toString(16).padStart(2, '0')).join('');
  },
});
