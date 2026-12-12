import api from './Api.js';
import { createDemoClient } from './demoClient.js';

export const demoClient = createDemoClient({
  api,
  storage: localStorage,
  createId: () => crypto.randomUUID(),
});
