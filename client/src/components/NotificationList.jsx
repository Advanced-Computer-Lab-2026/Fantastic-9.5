function formatDate(value) {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.valueOf()) ? date.toLocaleString() : 'Date unavailable';
}

export function NotificationList({ notifications, pendingId, onMarkAsRead }) {
  return (
    <ul className="notification-list" aria-label="Your notifications">
      {notifications.map((notification) => (
        <li key={notification.id} className="card notification-card">
          <div className="notification-content">
            <div className="notification-meta">
              <span className={`badge ${notification.readAt ? 'badge-mint' : 'badge-butter'}`}>
                {notification.readAt ? 'Read' : 'Unread'}
              </span>
              <time dateTime={notification.createdAt}>{formatDate(notification.createdAt)}</time>
            </div>
            <h2>{notification.title}</h2>
            <p className="notification-message">{notification.message}</p>
            {notification.readAt && <p className="notification-read-time">Read on {formatDate(notification.readAt)}</p>}
          </div>
          {!notification.readAt && (
            <button type="button" className="btn-primary" disabled={Boolean(pendingId)}
              aria-label={`Mark ${notification.title} as read`} onClick={() => onMarkAsRead(notification.id)}>
              {pendingId === notification.id ? 'Marking as read…' : 'Mark as read'}
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}
