import api from './Api.js';
import { createPayrollRuleClient } from './payrollRuleClient.js';
export const payrollRuleClient = createPayrollRuleClient({ api, storage: localStorage, createId: () => crypto.randomUUID(), hashBody: async body => {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(body)));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
} });
