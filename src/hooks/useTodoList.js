import { useEffect, useRef, useState } from 'react';
import { addTodo, canManageTodo, deleteTodo, getTodos, updateTodo } from '../services/TodoService.js';
import { getSessionVersion } from '../services/session.js';

export default function useTodoList(date, storeId) {
  const [list, setList] = useState(null);
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const locked = useRef(false);
  const active = useRef(null);
  const session = getSessionVersion();
  const current = list?.date === date && list?.storeId === storeId ? list : null;

  useEffect(() => {
    const request = { date, storeId, session };
    active.current = request;
    setList(null);
    setError('');
    setBusy(false);
    locked.current = false;
    if (storeId) {
      getTodos(date, storeId).then(data => {
        if (active.current === request && session === getSessionVersion()) setList(data);
      }).catch(failure => {
        if (active.current === request && session === getSessionVersion()) setError(failure.message);
      });
    }
    return () => { active.current = null; };
  }, [date, storeId, session, revision]);

  async function run(action) {
    const request = active.current;
    if (!current || !request || request.date !== date || request.storeId !== storeId ||
        request.session !== getSessionVersion() || locked.current) return false;
    if (navigator.onLine === false) {
      setError('인터넷 연결 후 다시 시도해 주세요.');
      return false;
    }
    locked.current = true;
    setBusy(true);
    setError('');
    let closeEditor = false;
    try {
      await action();
      closeEditor = true;
    } catch (failure) {
      // A missing response can follow a committed write. Re-read before a new action.
      closeEditor = !failure.response;
      if (active.current === request) {
        setError(failure.response ? failure.message : '저장 응답을 확인하지 못했어요. 목록에서 결과를 확인해 주세요.');
      }
    }
    if (active.current !== request || request.session !== getSessionVersion()) return false;
    try {
      const latest = await getTodos(date, storeId);
      if (active.current === request) setList(latest);
    } catch (failure) {
      if (active.current === request) {
        setList(null);
        setError(failure.message || '할 일 목록을 다시 확인해 주세요.');
      }
    } finally {
      if (active.current === request) {
        locked.current = false;
        setBusy(false);
      }
    }
    return closeEditor && active.current === request;
  }

  const allowed = (type, todo) => canManageTodo(current, type, todo);
  return {
    list: current, busy, error, loading: !current && !error,
    reload: () => setRevision(n => n + 1), allowed,
    create: (type, content) => allowed(type) && run(() => addTodo(content, type, date, storeId)),
    edit: (type, todo, content) => allowed(type, todo) && run(() => updateTodo(todo.id, { content })),
    toggle: (type, todo) => allowed(type, todo) && run(() => updateTodo(todo.id, { completed: !todo.completed })),
    remove: (type, todo) => allowed(type, todo) && run(() => deleteTodo(todo.id)),
  };
}
