import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import dayjs from 'dayjs';
import 'dayjs/locale/ko';
import './todo.css';
import { Check, X } from 'lucide-react';
import { getActiveStore } from '../../services/MypageService.js';
import useTodoList from '../../hooks/useTodoList.js';
import HomeHeader from '../../components/home/HomeHeader.jsx';
import HomeSidebar from '../../components/home/HomeSidebar.jsx';
import Footer from '../../components/layout/footer/Footer.jsx';
import BellIcon from '../../assets/icons/BellIcon.jsx';
import TodoAllIcon from '../../assets/icons/TodoAllIcon.jsx';
import TodoPartnerIcon from '../../assets/icons/TodoPartnerIcon.jsx';
import TodoUserIcon from '../../assets/icons/TodoUserIcon.jsx';

const sections = [
  { type: 'STORE', field: 'storeTodos', label: '매장 전체', Icon: TodoAllIcon },
  { type: 'HANDOVER', field: 'handoverTodos', label: '인수인계', Icon: TodoPartnerIcon },
  { type: 'PERSONAL', field: 'personalTodos', label: '내 할 일', Icon: TodoUserIcon },
];

function TodoEditor({ initialText = '', label, onSave, onClose, busy }) {
  const [text, setText] = useState(initialText);
  async function submit(event) {
    event.preventDefault();
    if (text.trim() && await onSave(text.trim())) onClose();
  }
  return <form className="flex flex-1 gap-2" onSubmit={submit}>
    <input aria-label={label} placeholder="할 일을 입력하세요" autoFocus maxLength={500} disabled={busy}
      className="min-w-0 flex-1 rounded-lg border px-3 py-2 text-sm" value={text}
      onChange={event => setText(event.target.value)} onKeyDown={event => { if (event.key === 'Escape') onClose(); }} />
    <button type="submit" aria-label="할 일 저장" disabled={!text.trim() || busy}><Check size={18}/></button>
    <button type="button" aria-label="입력 취소" disabled={busy} onClick={onClose}><X size={16}/></button>
  </form>;
}

export default function TodoPage({ owner }) {
  const navigate = useNavigate();
  const [store, setStore] = useState(null);
  const [storeError, setStoreError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [sidebar, setSidebar] = useState(false);
  const [day, setDay] = useState(() => dayjs());
  const [editor, setEditor] = useState(null);
  const tasks = useTodoList(day.format('YYYY-MM-DD'), store?.storeId);

  useEffect(() => {
    let current = true;
    setStoreError('');
    getActiveStore().then(data => { if (current) setStore(data); })
      .catch(failure => { if (current) setStoreError(failure.message); });
    return () => { current = false; };
  }, [attempt]);

  function nextDay(delta) {
    setEditor(null);
    setDay(value => value.add(delta, 'day'));
  }
  return <div className="todo-page w-full h-full flex flex-col bg-white font-Pretendard">
    <HomeHeader storeName={store?.name || ''} onMenuClick={() => setSidebar(true)} rightIcon={<BellIcon/>}
      onRightClick={() => navigate(owner ? '/owner/notification/home' : '/employee/notification')} />
    <main className="flex-1 overflow-y-auto px-4 py-4">
      <h1 className="todo-heading">할 일</h1>
      <div className="todo-date flex justify-center items-center gap-3 mb-6">
        <button type="button" aria-label="이전 날짜" disabled={tasks.busy} onClick={() => nextDay(-1)}>‹</button>
        <span className="font-semibold">{day.locale('ko').format('YYYY.MM.DD(ddd)')}</span>
        <button type="button" aria-label="다음 날짜" disabled={tasks.busy} onClick={() => nextDay(1)}>›</button>
      </div>
      {(storeError || tasks.error) && <p role="alert" className="ui-notice">{storeError || tasks.error}{' '}
        <button type="button" disabled={tasks.busy} onClick={storeError ? () => setAttempt(n => n + 1) : tasks.reload}>다시 확인</button></p>}
      {tasks.loading && !storeError && <p role="status">할 일을 불러오는 중…</p>}
      {tasks.list && sections.map(({ type, field, label, Icon }) => <section key={type} aria-label={label} className="mb-8">
        <button type="button" disabled={tasks.busy || !tasks.allowed(type)} className="todo-section-button"
          onClick={() => setEditor(type)}><Icon/><span className="text-sm font-medium">{label}</span>{tasks.allowed(type) && ' +'}</button>
        {editor === type && <TodoEditor key={type} label={label + ' 추가'} busy={tasks.busy} onClose={() => setEditor(null)} onSave={text => tasks.create(type, text)} />}
        {!tasks.list[field].length && <p className="text-[13px] text-center text-gray-500 py-2">등록된 할 일이 없습니다.</p>}
        {tasks.list[field].map(todo => {
          const editable = tasks.allowed(type, todo);
          return <div key={todo.id} className="flex items-center gap-2 py-2 border-b border-gray-100">
            <button type="button" role="checkbox" aria-checked={todo.completed} aria-label={todo.content + ' 완료'} disabled={!editable || tasks.busy}
              className="todo-check"
              onClick={() => tasks.toggle(type, todo)}>{todo.completed && <Check size={13}/>}</button>
            {editor === todo.id ? <TodoEditor key={todo.id} label="할 일 수정" initialText={todo.content} busy={tasks.busy}
              onSave={text => tasks.edit(type, todo, text)} onClose={() => setEditor(null)} /> :
              <button type="button" className="todo-content" disabled={!editable || tasks.busy} onClick={() => setEditor(todo.id)}>{todo.content}</button>}
            {editable && <button type="button" aria-label={todo.content + ' 삭제'} disabled={tasks.busy}
              onClick={() => tasks.remove(type, todo)}><X size={16}/></button>}
          </div>;
        })}
      </section>)}
    </main>
    <Footer/>
    <HomeSidebar isOpen={sidebar} onClose={() => setSidebar(false)} activeStore={store}
      setActiveStore={setStore} setSidebarOpen={setSidebar} role={owner ? 'OWNER' : 'EMPLOYEE'}/>
  </div>;
}
