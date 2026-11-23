import { useState } from 'react';
import { useAuth } from '../hooks/useAuth.js';
import { notificationLink } from '../utils/notificationLinks.js';

function formatDate(value) {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.valueOf()) ? date.toLocaleString() : 'Date unavailable';
}

// Each notification is a card: clicking it opens its details (full message, times and a link to
// what it is about) and marks it as read; the title toggles them.
export function NotificationList({ notifications, pendingId, onMarkAsRead, onMarkAsUnread }) {
  const { user } = useAuth();
  const [openId, setOpenId] = useState('');
  // Opening an unread notification marks it as read.
  function openNotification(notification) {
    setOpenId(notification.id);
    if (!notification.readAt && !pendingId) onMarkAsRead(notification.id);
  }
  const toggle = (notification) => (openId === notification.id ? setOpenId('') : openNotification(notification));

  return (
    <ul className="notification-list" aria-label="Your notifications">
      {notifications.map((notification) => {
        const open = openId === notification.id;
        const link = notificationLink(notification.related, user);
        const detailsId = `notification-details-${notification.id}`;
        return (
          <li key={notification.id} className={`card notification-card${open ? ' is-open' : ''}${notification.readAt ? '' : ' is-unread'}`}
            onClick={(event) => { if (!open && !event.target.closest('a, button')) openNotification(notification); }}>
            <div className="notification-content">
              <div className="notification-meta">
                <span className={`badge ${notification.readAt ? 'badge-mint' : 'badge-butter'}`}>
                  {notification.readAt ? 'Read' : 'Unread'}
                </span>
                <time dateTime={notification.createdAt}>{formatDate(notification.createdAt)}</time>
              </div>
              <h2>
                <button type="button" className="notification-title" aria-expanded={open} aria-controls={detailsId}
                  onClick={() => toggle(notification)}>
                  {notification.title}
                </button>
              </h2>
              <p className={`notification-message${open ? '' : ' is-clamped'}`}>{notification.message}</p>
              <div id={detailsId} hidden={!open}>
                <dl className="notification-details">
                  <div><dt>Received</dt><dd>{formatDate(notification.createdAt)}</dd></div>
                  <div><dt>Status</dt><dd>{notification.readAt ? `Read on ${formatDate(notification.readAt)}` : 'Unread'}</dd></div>
                </dl>
                <div className="notification-actions">
                  {link && <a className="btn-primary btn-sm notification-open" href={link.href}>{link.label}</a>}
                  {notification.readAt && <button type="button" className="btn-ghost btn-sm" disabled={Boolean(pendingId)}
                    onClick={() => { setOpenId(''); onMarkAsUnread(notification.id); }}>Mark as unread</button>}
                </div>
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
