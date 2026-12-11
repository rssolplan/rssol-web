import api from './Api.js';
import { createWageHistoryClient } from './wageHistoryClient.js';

export const wageHistoryClient = createWageHistoryClient({ api, storage: localStorage, createId: () => crypto.randomUUID(),
  hashBody: async body => {
    const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(body)));
    return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, '0')).join('');
  },
});
