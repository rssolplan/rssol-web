import { useState } from 'react';
import { NavLink, Link, useLocation } from 'react-router-dom';
import { Bell, ChevronDown, Store } from 'lucide-react';
import useDesktop from '../../hooks/useDesktop.js';
import HomeSidebar from '../home/HomeSidebar.jsx';
import RolePortrait from '../common/RolePortrait.jsx';
import useCalendarStore from '../../hooks/useCalendarStore.js';

const menu = [
  ['', '홈'],
  ['/calendar', '근무 캘린더'],
  ['/schedule/list', '근무표 요청'],
  ['/manage/employee', '직원 관리'],
  ['/manage/wage', '급여'],
  ['/todo', '할 일'],
];

function DesktopBar() {
  const { activeStore, setActiveStore, error, retry } = useCalendarStore();
  const [open, setOpen] = useState(false);
  return (
    <>
      <header className="owner-bar">
        <div className="owner-bar-inner">
          <Link to="/owner" className="owner-wordmark">
            <RolePortrait role="manager" />
            알쏠
          </Link>
          <button
            type="button"
            className="owner-shop"
            onClick={error ? retry : () => setOpen(true)}
            aria-label={error ? '매장 다시 확인' : '매장 메뉴'}
            title={activeStore?.name}
          >
            <Store size={18} />
            <span>
              {error ? '매장 다시 확인' : activeStore?.name || '내 매장'}
            </span>
            <ChevronDown size={16} />
          </button>
          <nav aria-label="점주 메뉴">
            {menu.map(([path, label]) => (
              <NavLink key={path} end={!path} to={'/owner' + path}>
                {label}
              </NavLink>
            ))}
          </nav>
          <Link to="/owner/notification/home" aria-label="알림 열기">
            <Bell size={20} />
          </Link>
          <Link
            to="/owner/mypage"
            className="owner-profile"
            aria-label="내 정보"
          >
            <RolePortrait role="owner" />
            <span>사장님</span>
          </Link>
        </div>
      </header>
      <HomeSidebar
        role="OWNER"
        activeStore={activeStore}
        setActiveStore={setActiveStore}
        isOpen={open}
        onClose={() => setOpen(false)}
        setSidebarOpen={setOpen}
      />
    </>
  );
}

export default function OwnerNavigation() {
  const location = useLocation();
  return useDesktop() ? <DesktopBar key={location.pathname} /> : null;
}
