import axios from 'axios';
import api from './Api.js';
import { authConfig } from './authConfig.js';

const exchangeApi = axios.create({ baseURL: authConfig.apiBaseUrl });
const unwrap = response => response.data?.data ?? response.data;
const positive = value => Number.isSafeInteger(value) && value > 0;

export async function createDemoLoginCode(memberId, storeId, revision) {
  if (!positive(memberId) || !positive(storeId) || !Number.isSafeInteger(revision) || revision < 0)
    throw new Error('시연 매장과 직원을 다시 확인해 주세요.');
  const result = unwrap(await api.post(`demo/personas/${memberId}/login-code`, {
    expectedStoreId: storeId, expectedRevision: revision,
  }));
  if (result.storeId !== storeId || result.memberId !== memberId ||
      !/^[A-Za-z0-9_-]{20,200}$/.test(result.code || ''))
    throw new Error('직원 시연 창을 준비하지 못했어요.');
  return result.code;
}

export async function exchangeDemoLoginCode(code) {
  if (!/^[A-Za-z0-9_-]{20,200}$/.test(code || ''))
    throw new Error('시연 링크를 확인할 수 없어요. 사장님 화면에서 직원 시연을 다시 열어 주세요.');
  let result;
  try { result = unwrap(await exchangeApi.post('demo/exchange', { code })); }
  catch { throw new Error('시연 링크가 만료됐거나 이미 사용됐어요. 사장님 화면에서 다시 열어 주세요.'); }
  if (typeof result?.accessToken !== 'string' || !result.accessToken || result.role !== 'STAFF' ||
      !positive(result.userId) || !positive(result.storeId) || result.refreshToken != null)
    throw new Error('직원 시연 정보를 확인하지 못했어요.');
  return { accessToken: result.accessToken, userId: result.userId, storeId: result.storeId };
}
