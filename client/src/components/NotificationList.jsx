function formatDate(value) {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.valueOf()) ? date.toLocaleString() : 'Date unavailable';
}

// Each notification links to its own page, where the full message and related actions are shown.
export function NotificationList({ notifications }) {
  return (
    <ul className="notification-list" aria-label="Your notifications">
      {notifications.map((notification) => {
        return (
          <li key={notification.id} className={`card notification-card${notification.readAt ? '' : ' is-unread'}`}>
            <div className="notification-content">
              <div className="notification-meta">
                <span className={`badge ${notification.readAt ? 'badge-mint' : 'badge-butter'}`}>
                  {notification.readAt ? 'Read' : 'Unread'}
                </span>
                <time dateTime={notification.createdAt}>{formatDate(notification.createdAt)}</time>
              </div>
              <h2>
                <a className="notification-title" href={`#notifications/${encodeURIComponent(notification.id)}`}>
                  {notification.title}
                </a>
              </h2>
              <p className="notification-message is-clamped">{notification.message}</p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
