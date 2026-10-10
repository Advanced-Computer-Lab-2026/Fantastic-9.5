import { useEffect, useId, useRef, useState } from 'react';
import { NotificationNavLink } from './NotificationNavLink.jsx';
import { useAppPage } from '../hooks/useAppPage.js';
import { useAuth } from '../hooks/useAuth.js';
import './Navbar.css';

const ROLE_LABELS = {
  admin: 'Administrator',
  coordinator: 'Coordinator',
  advisor: 'Advisor',
  student: 'Student',
};

// Top navigation bar. On narrow screens the links collapse behind a menu button; the menu
// closes on Escape, on an outside click and whenever the page (hash route) changes.
export function Navbar() {
  const { user, logout } = useAuth();
  const page = useAppPage();
  // The menu is open for one page only, so navigating closes it without an effect.
  const [openPage, setOpenPage] = useState(null);
  const open = openPage === page;
  const navRef = useRef(null);
  const toggleRef = useRef(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (event) => {
      if (event.key !== 'Escape') return;
      setOpenPage(null);
      toggleRef.current?.focus();
    };
    const onPointerDown = (event) => {
      if (!navRef.current?.contains(event.target)) setOpenPage(null);
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [open]);

  if (!user) return null;

  const roleLabel = ROLE_LABELS[user.role] || user.role;
  // Following a link to the page already open does not change the hash, so close explicitly.
  const closeOnLinkClick = (event) => {
    if (event.target.closest('a')) setOpenPage(null);
  };

  return (
    <header className="site-nav" ref={navRef}>
      <div className="site-nav-inner">
        <div className="site-nav-brand">
          <svg className="site-nav-mark" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <rect x="2" y="2" width="9" height="12" rx="1.5" />
            <rect x="13" y="2" width="9" height="7" rx="1.5" />
            <rect x="2" y="16" width="9" height="6" rx="1.5" />
            <rect x="13" y="11" width="9" height="11" rx="1.5" />
          </svg>
          <span className="site-nav-name">GUC Schedule</span>
          <span className="badge badge-mint site-nav-role">{roleLabel}</span>
        </div>

        <button
          ref={toggleRef}
          type="button"
          className="site-nav-toggle"
          aria-expanded={open}
          aria-controls={menuId}
          aria-label={open ? 'Close menu' : 'Open menu'}
          onClick={() => setOpenPage(open ? null : page)}
        >
          <span className="site-nav-toggle-bars" aria-hidden="true" />
        </button>

        <div id={menuId} className={`site-nav-menu${open ? ' is-open' : ''}`} onClick={closeOnLinkClick}>
          <nav aria-label="Main">
            <ul className="site-nav-links">
              {page !== 'home' && (
                <li><a href="#home" className="site-nav-link">Dashboard</a></li>
              )}
              {user.role === 'coordinator' && page !== 'advisingStudents' && (
                <li><a href="#advisingStudents" className="site-nav-link">Advising students</a></li>
              )}
              {user.role === 'admin' && page !== 'courseOfferings' && (
                <li><a href="#courseOfferings" className="site-nav-link">Course offerings</a></li>
              )}
              {page !== 'profile' && (
                <li><a href="#profile" className="site-nav-link">My profile</a></li>
              )}
              <li><NotificationNavLink userId={user.id} active={page === 'notifications'} /></li>
            </ul>
          </nav>

          <div className="site-nav-account">
            <span className="site-nav-email" title={user.email}>{user.email}</span>
            <button type="button" onClick={logout} className="btn-primary site-nav-logout">
              Log Out
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}
