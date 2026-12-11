import api from "./Api.js";
export async function getNotificationScope() {
  const { data } = await api.get('auth/me');
  if (!Number.isSafeInteger(data.userId) || !Number.isSafeInteger(data.activeStoreId) || !['OWNER', 'STAFF'].includes(data.position))
    throw new Error('로그인한 매장과 역할을 확인해 주세요.');
  return { userId: data.userId, storeId: data.activeStoreId, position: data.position };
}
export const getNotification = async params => (await api.get('notifications', { params })).data;
export const getNotificationUnreadCount = async expectedStoreId =>
  (await api.get('notifications/unread-count', { params: { expectedStoreId } })).data;
export const markNotificationRead = async id => (await api.patch(`notifications/${id}/read`)).data;
export const markAllNotificationsRead = async expectedStoreId => (await api.post('notifications/read-all', { expectedStoreId })).data;
export const retryNotificationInbox = async expectedStoreId => (await api.post('notifications/retry', { expectedStoreId })).data;
