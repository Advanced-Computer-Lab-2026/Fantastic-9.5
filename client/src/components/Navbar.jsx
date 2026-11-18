import { useEffect, useId, useRef, useState } from 'react';
import { NotificationNavLink } from './NotificationNavLink.jsx';
import { useAppPage } from '../hooks/useAppPage.js';
import { useAuth } from '../hooks/useAuth.js';
import './Navbar.css';

// The same links are shown on every page (the current one is highlighted), so the bar never
// shifts while moving around. Each role sees only the pages it may open.
const STUDENT_DIRECTORY_LINK = { page: 'students', label: 'Student directory' };
const SCHEDULE_LINK = { page: 'schedule', label: 'My schedule' };
const CALENDAR_LINK = { page: 'calendar', label: 'Calendar' };
const SCHEDULE_HISTORY_LINK = { page: 'scheduleActivity', label: 'Schedule history' };
const FINANCE_LINK = { page: 'extraHoursFinance', label: 'Extra hours finance' };
const PLAN_REQUESTS_LINK = { page: 'submittedPlans', label: 'Graduation plans' };
const SLOT_REQUESTS_LINK = { page: 'slotRequests', label: 'Slot changes' };

const ROLE_GROUPS = {
  admin: [
    { label: 'Students', links: [STUDENT_DIRECTORY_LINK] },
    { label: 'Academic setup', links: [
      { page: 'terms', label: 'Terms' },
      { page: 'catalogue', label: 'Catalogue' },
      { page: 'courseOfferings', label: 'Course offerings' },
      SCHEDULE_HISTORY_LINK,
    ] },
    { label: 'Finance', links: [FINANCE_LINK] },
  ],
  coordinator: [
    { label: 'Scheduling', links: [
      { page: 'pendingWork', label: 'Pending work' },
      STUDENT_DIRECTORY_LINK,
      { page: 'templates', label: 'Templates' },
      { page: 'advisors', label: 'Advisors' },
      SCHEDULE_HISTORY_LINK,
    ] },
    { label: 'Requests', links: [
      PLAN_REQUESTS_LINK,
      SLOT_REQUESTS_LINK,
      { page: 'removalRequests', label: 'Course removals' },
      { page: 'extraHoursRequests', label: 'Extra hours requests' },
      FINANCE_LINK,
    ] },
  ],
  advisor: [
    { label: 'Advising', links: [STUDENT_DIRECTORY_LINK, PLAN_REQUESTS_LINK, SLOT_REQUESTS_LINK] },
  ],
};
const STUDENT_GROUPS = {
  normal: [
    { label: 'Scheduling', links: [SCHEDULE_LINK, { page: 'swapGroups', label: 'Swap groups' }, CALENDAR_LINK] },
  ],
  advising: [
    { label: 'Scheduling', links: [SCHEDULE_LINK, SLOT_REQUESTS_LINK, CALENDAR_LINK, { page: 'preferences', label: 'Preferences' }] },
    { label: 'Academics', links: [
      { page: 'academicHistory', label: 'Academic history' },
      { page: 'myGraduationPlan', label: 'Graduation plan' },
    ] },
    { label: 'Finance', links: [{ page: 'wallet', label: 'Wallet' }, { page: 'extraHours', label: 'Extra hours' }] },
  ],
};

const ROLE_LABELS = {
  admin: 'Administrator',
  coordinator: 'Coordinator',
  advisor: 'Advisor',
  student: 'Student',
};

// First and last initials for the account avatar, e.g. "Mona Saleh" -> "MS".
function initials(fullName = '') {
  const words = fullName.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return '?';
  return (words[0][0] + (words.length > 1 ? words[words.length - 1][0] : '')).toUpperCase();
}

// Site navigation: a sidebar from 1200px, a top bar below it. On narrow screens the links
// collapse behind a menu button; the menu closes on Escape, on an outside click and whenever
// the page (hash route) changes.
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
  const groups = user.role === 'student' ? STUDENT_GROUPS[user.profile?.studentType] : ROLE_GROUPS[user.role];
  const route = page.split('?')[0];
  // Keep the parent link highlighted on detail pages.
  const isCurrent = (target) => route === target || route.startsWith(`${target}/`)
    || (target === 'templates' && ['createTemplate', 'editTemplate'].includes(route))
    || (target === 'students' && (['assignGroup', 'studentSchedule'].includes(route)
      || route.startsWith('graduationPlan/') || route.startsWith('academicHistory/')));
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
              <li><a href="#home" className="site-nav-link" aria-current={isCurrent('home') ? 'page' : undefined}>Dashboard</a></li>
              <li><NotificationNavLink userId={user.id} active={isCurrent('notifications')} /></li>
            </ul>
            {groups?.map(({ label, links }) => (
              <div className="site-nav-group" key={label}>
                <h2 className="site-nav-group-label">{label}</h2>
                <ul className="site-nav-links" aria-label={label}>
                  {links.map((link) => (
                    <li key={link.page}>
                      <a href={`#${link.page}`} className="site-nav-link"
                        aria-current={isCurrent(link.page) ? 'page' : undefined}>{link.label}</a>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>

          <div className="site-nav-account">
            <div className="site-nav-user">
              <span className="site-nav-avatar" aria-hidden="true">{initials(user.fullName)}</span>
              <span className="site-nav-identity">
                <span className="site-nav-user-name">{user.fullName}</span>
                <span className="site-nav-role">{roleLabel}</span>
                <span className="site-nav-email" title={user.email}>{user.email}</span>
              </span>
            </div>
            <button type="button" onClick={logout} className="site-nav-logout">
              Log out
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}
