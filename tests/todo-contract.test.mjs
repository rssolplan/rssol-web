import test from 'node:test';
import assert from 'node:assert/strict';
import api from '../src/services/Api.js';
import { canManageTodo, getTodos, updateTodo } from '../src/services/TodoService.js';

test('todo actions follow active role and authorship even for completed rows', () => {
  const owner = { position: 'OWNER', userId: 14 };
  const staff = { position: 'STAFF', userId: 15 };
  const own = { authorId: 15, completed: true };
  const another = { authorId: 16 };
  assert.equal(canManageTodo(staff, 'STORE', own), false);
  assert.equal(canManageTodo(staff, 'HANDOVER', own), true);
  assert.equal(canManageTodo(staff, 'HANDOVER', another), false);
  assert.equal(canManageTodo(owner, 'HANDOVER', another), true);
  assert.equal(canManageTodo(owner, 'PERSONAL', another), false);
  assert.equal(canManageTodo(staff, 'PERSONAL'), true);
});

test('a todo list for another store or date is discarded', async t => {
  const date = '2026-12-11';
  const list = { date, storeId: 7, userId: 15, position: 'STAFF', storeTodos: [], handoverTodos: [], personalTodos: [] };
  const read = t.mock.method(api, 'get', async (_url, { params }) => {
    assert.deepEqual(params, { date, expectedStoreId: 7 });
    return { data: list };
  });
  assert.deepEqual(await getTodos(date, 7), list);
  read.mock.mockImplementation(async () => ({ data: { ...list, storeId: 9 } }));
  await assert.rejects(getTodos(date, 7));
  read.mock.mockImplementation(async () => ({ data: { ...list, date: '2026-12-10' } }));
  await assert.rejects(getTodos(date, 7));
});

test('completion sends the desired value to the existing PUT endpoint', async t => {
  const sent = t.mock.method(api, 'put', async (_path, data) => ({ data }));
  assert.deepEqual(await updateTodo(23, { completed: true }), { completed: true });
  assert.deepEqual(sent.mock.calls[0].arguments, ['todos/23', { completed: true }]);
});
