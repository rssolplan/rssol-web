import { useState } from "react";

const TABS = [
  { key: "STORE", field: "storeTodos", label: "매장전체" },
  { key: "HANDOVER", field: "handoverTodos", label: "인수인계" },
  { key: "PERSONAL", field: "personalTodos", label: "내 할일" },
];

function TasksCard({ tasks, onCardClick }) {
  const [tabIndex, setTabIndex] = useState(0);
  const currentTab = TABS[tabIndex];
  const currentTodos = tasks.list?.[currentTab.field] || [];

  const handleTabClick = (e) => {
    e.stopPropagation();
    setTabIndex((prev) => (prev + 1) % TABS.length);
  };

  return (
    <div
      className="border-[1px] border-[#E7EAF3] rounded-[25px] overflow-hidden mb-[16px] cursor-pointer"
      onClick={onCardClick}
    >
      <div className="px-[16px] py-[14px]">
        <div className="flex items-center justify-between mb-[12px]">
          <p className="text-[16px] font-[600]">오늘 해야할 일</p>
          <span
            className="inline-flex items-center justify-center min-w-[70px] h-[30px] bg-white text-black border border-[#3370FF] rounded-[20px] px-[12px] text-[12px] font-[500] cursor-pointer select-none"
            onClick={(e) => handleTabClick(e)}
          >
            {currentTab.label}
          </span>
        </div>
        <div className="flex flex-col gap-[8px]">
          {tasks.error && <p role="alert" className="ui-notice">{tasks.error}{' '}
            <button type="button" disabled={tasks.busy} onClick={event => { event.stopPropagation(); tasks.reload(); }}>다시 확인</button></p>}
          {tasks.loading && <p role="status">할 일을 불러오는 중…</p>}
          {tasks.list && currentTodos.length === 0 && (
            <p className="text-[13px] text-[#87888c] text-center py-[8px]">등록된 할 일이 없습니다.</p>
          )}
          {currentTodos.map((todo) => (
            <button
              type="button" key={todo.id} role="checkbox" aria-checked={todo.completed}
              aria-label={todo.content + " 완료"}
              disabled={tasks.busy || !tasks.allowed(currentTab.key, todo)}
              className="flex items-center gap-[8px] text-left"
              onClick={(e) => {
                e.stopPropagation();
                tasks.toggle(currentTab.key, todo);
              }}
            >
              <div
                className={`w-[20px] h-[20px] rounded-full border-[2px] shrink-0 flex items-center justify-center ${
                  todo.completed
                    ? "bg-[#3370FF] border-[#3370FF]"
                    : "border-[#D9D9D9] bg-white"
                }`}
              >
                {todo.completed && (
                  <svg width="10" height="8" viewBox="0 0 10 8" fill="none">
                    <path
                      d="M1 4L3.5 6.5L9 1"
                      stroke="white"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                )}
              </div>
              <span className="text-[14px]">{todo.content}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

export default TasksCard;
