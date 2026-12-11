import api from './Api.js';

export async function getTodos(date, expectedStoreId) {
  const { data } = await api.get('todos', { params: { date, expectedStoreId } });
  if (data?.date !== date || data.storeId !== expectedStoreId ||
      !Number.isSafeInteger(data.userId) || !['OWNER', 'STAFF'].includes(data.position) ||
      ![data.storeTodos, data.handoverTodos, data.personalTodos].every(Array.isArray)) {
    throw new Error('선택한 매장과 날짜의 할 일을 확인하지 못했어요.');
  }
  return data;
}

export async function addTodo(content, todoType, date, expectedStoreId) {
  return (await api.post('todos', { date, todoType, content }, { params: { expectedStoreId } })).data;
}

export async function updateTodo(id, changes) {
  return (await api.put(`todos/${id}`, changes)).data;
}

export async function deleteTodo(id) {
  await api.delete(`todos/${id}`);
}

export function canManageTodo(list, type, todo) {
  if (!list) return false;
  if (type === 'STORE') return list.position === 'OWNER';
  if (type === 'HANDOVER' && list.position === 'OWNER') return true;
  return ['HANDOVER', 'PERSONAL'].includes(type) && (todo == null || todo.authorId === list.userId);
}
