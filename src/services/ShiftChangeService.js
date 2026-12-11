import api from './Api.js';
import { getSchedulePlanScope } from './SchedulePlanService.js';
import { createShiftChangeClient, createShiftChangeOutbox } from './shiftChangeClient.js';

export const getShiftChangeScope = getSchedulePlanScope;
export const getShiftChangeContext = async () => (await api.get('shift-changes/context')).data;
export const listShiftChanges = async () => (await api.get('shift-changes')).data;
export const getShiftChange = async id => (await api.get(`shift-changes/${id}`)).data;
export const shiftChangeClient = createShiftChangeClient({ api,
  outbox: createShiftChangeOutbox(localStorage), createId: () => crypto.randomUUID(),
  hashBody: async body => {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(body)));
    return Array.from(new Uint8Array(digest), value => value.toString(16).padStart(2, '0')).join('');
  },
});
