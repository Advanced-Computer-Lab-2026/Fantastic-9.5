import { NotificationNavLink } from './NotificationNavLink.jsx';
import { useAppPage } from '../hooks/useAppPage.js';
import { useAuth } from '../hooks/useAuth.js';

export function Navbar() {
  const { user, logout } = useAuth();
  const page = useAppPage();

  if (!user) return null;

  const roleLabel = {
    admin: 'Administrator',
    coordinator: 'Coordinator',
    advisor: 'Advisor',
    student: 'Student',
  }[user.role] || user.role;

  return (
    <header className="nav-capsule-wrapper">
      <div className="nav-capsule">
        <div className="nav-left">
          <span className="brand-logo">GUC Schedule</span>
          <span className="badge badge-mint">{roleLabel}</span>
        </div>

        <div className="nav-center">
          <span className="user-email">{user.email}</span>
        </div>

        <div className="nav-right">
          {page !== 'home' && (
            <a href="#home" className="btn-ghost nav-logout-btn nav-page-link">Dashboard</a>
          )}
          {user.role === 'coordinator' && page !== 'advisingStudents' && (
            <a href="#advisingStudents" className="btn-ghost nav-logout-btn nav-page-link">Advising students</a>
          )}
          {user.role === 'admin' && page !== 'courseOfferings' && (
            <a href="#courseOfferings" className="btn-ghost nav-logout-btn nav-page-link">Course offerings</a>
          )}
          {page !== 'profile' && (
            <a href="#profile" className="btn-ghost nav-logout-btn nav-page-link">My profile</a>
          )}
          <NotificationNavLink userId={user.id} active={page === 'notifications'} />
          <button type="button" onClick={logout} className="btn-ghost nav-logout-btn">
            Log Out
          </button>
        </div>
      </div>

      <style>{`
        .nav-capsule-wrapper {
          position: fixed;
          bottom: 24px;
          left: 0;
          right: 0;
          display: flex;
          justify-content: center;
          align-items: center;
          z-index: 1000;
          padding: 0 16px;
        }

        .nav-capsule {
          background-color: var(--snow);
          border-radius: var(--radius-pill);
          box-shadow: var(--shadow-nav);
          border: 1px solid var(--cloud);
          padding: 10px 24px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 24px;
          width: 100%;
          max-width: 1200px;
          flex-wrap: wrap;
        }

        .nav-left, .nav-right {
          display: flex;
          align-items: center;
          gap: 12px;
        }

        .nav-right { flex-wrap: wrap; justify-content: center; }
        .nav-center { min-width: 0; }
        .nav-notification-count { margin-left: 8px; padding: 2px 6px; }
        .nav-page-link[aria-current="page"] { background: var(--cloud); }

        .brand-logo {
          font-family: var(--font-display);
          font-size: 24px;
          color: var(--navy);
          white-space: nowrap;
        }

        .user-email {
          font-size: 14px;
          color: var(--slate);
          font-weight: 500;
        }

        .nav-page-link { text-decoration: none; white-space: nowrap; }

        .nav-logout-btn {
          padding: 6px 16px;
          font-size: 13px;
          white-space: nowrap;
        }

        @media (max-width: 1000px) {
          .nav-center { display: none; }
        }

        @media (max-width: 600px) {
          .nav-center {
            display: none;
          }
          .nav-capsule {
            padding: 8px 16px;
            flex-wrap: wrap;
            justify-content: center;
            gap: 8px;
          }
          .nav-right {
            min-width: 0;
            flex-wrap: wrap;
            justify-content: center;
          }
        }
      `}</style>
    </header>
  );
}
