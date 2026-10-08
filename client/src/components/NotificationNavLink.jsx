import { useUnreadNotificationCount } from '../hooks/useUnreadNotificationCount.js';

export function NotificationNavLink({ userId, active }) {
  const unreadCount = useUnreadNotificationCount(userId);
  return (
    <a href="#notifications" className="btn-ghost nav-logout-btn nav-page-link"
      aria-current={active ? 'page' : undefined}
      aria-label={unreadCount === null ? 'Notifications' : `Notifications, ${unreadCount} unread`}>
      Notifications
      {unreadCount > 0 && (
        <span className="badge badge-butter nav-notification-count" aria-hidden="true">
          {unreadCount > 99 ? '99+' : unreadCount}
        </span>
      )}
    </a>
  );
}
