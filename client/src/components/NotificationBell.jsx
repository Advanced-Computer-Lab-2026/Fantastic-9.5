import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { getNotificationsApi, markAllNotificationsReadApi } from '../api/notificationsApi.js';
import { NOTIFICATION_REFRESH_MS, useUnreadNotificationCount } from '../hooks/useUnreadNotificationCount.js';

const PREVIEW_COUNT = 5;
const CLOSE_DELAY_MS = 180;

function timeAgo(value) {
  const date = new Date(value);
  if (!value || Number.isNaN(date.valueOf())) return '';
  const minutes = Math.round((Date.now() - date.getTime()) / 60000);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days} d ago`;
  return date.toLocaleDateString();
}

// Bell in the top-right corner of every page. Hover, focus or click opens the latest-five preview;
// opening the panel never marks anything read.
export function NotificationBell({ userId, active }) {
  const unreadCount = useUnreadNotificationCount(userId);
  const panelId = useId();
  const [open, setOpen] = useState(false);
  const [preview, setPreview] = useState({ loaded: false, notifications: [], error: '' });
  const [marking, setMarking] = useState({ busy: false, error: '' });
  const closeTimer = useRef(null);
  const controller = useRef(null);
  const bell = useRef(null);
  const returningFocus = useRef(false);
  const label = unreadCount === null ? 'Notifications' : `Notifications, ${unreadCount} unread`;

  useEffect(() => () => { clearTimeout(closeTimer.current); controller.current?.abort(); }, []);
  // Navigating away (e.g. via Show more) closes the panel.
  useEffect(() => {
    const close = () => setOpen(false);
    window.addEventListener('hashchange', close);
    return () => window.removeEventListener('hashchange', close);
  }, []);

  const load = useCallback(() => {
    controller.current?.abort();
    const request = new AbortController();
    controller.current = request;
    getNotificationsApi(1, 'all', request.signal)
      .then(({ notifications }) => {
        if (!request.signal.aborted) setPreview({ loaded: true, notifications: notifications.slice(0, PREVIEW_COUNT), error: '' });
      })
      .catch((error) => { if (!request.signal.aborted) setPreview((current) => ({ ...current, loaded: true, error: error.message })); });
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    const refresh = () => {
      if (document.visibilityState === 'visible' && !marking.busy) load();
    };
    refresh();
    const timer = setInterval(refresh, NOTIFICATION_REFRESH_MS);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [load, marking.busy, open]);

  function show() {
    clearTimeout(closeTimer.current);
    if (open || returningFocus.current) return;
    setOpen(true);
    setMarking({ busy: false, error: '' });
  }
  // Applies to every unread notification the user owns, not only the preview.
  async function markAll() {
    setMarking({ busy: true, error: '' });
    try {
      await markAllNotificationsReadApi();
      setPreview((current) => ({ ...current, notifications: current.notifications.map((item) => ({ ...item, readAt: item.readAt ?? new Date().toISOString() })) }));
      setMarking({ busy: false, error: '' });
    } catch (error) {
      setMarking({ busy: false, error: error.message });
    }
  }
  function hideSoon() {
    clearTimeout(closeTimer.current);
    closeTimer.current = setTimeout(() => setOpen(false), CLOSE_DELAY_MS);
  }

  return (
    <div className="notification-bell-wrap no-print"
      onPointerEnter={(event) => { if (event.pointerType === 'mouse') show(); }}
      onPointerLeave={(event) => { if (event.pointerType === 'mouse') hideSoon(); }}
      onFocus={show} onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) hideSoon(); }}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !open) return;
        setOpen(false);
        // Back to the bell without reopening the panel.
        returningFocus.current = true;
        bell.current?.focus();
        returningFocus.current = false;
      }}>
      <button ref={bell} type="button" className={`notification-bell${active ? ' is-active' : ''}`}
        aria-label={label} title={label} aria-expanded={open} aria-controls={panelId} onClick={show}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
          strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
          <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
          <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
        </svg>
        {unreadCount > 0 && <span className="notification-bell-count" aria-hidden="true">{unreadCount > 99 ? '99+' : unreadCount}</span>}
      </button>

      <section id={panelId} className="notification-preview" hidden={!open} aria-label="Latest notifications">
        <header className="notification-preview-head">
          <h2>Notifications</h2>
          {unreadCount > 0 && <span className="notification-preview-unread">{unreadCount} unread</span>}
        </header>
        {marking.error && <p className="notification-preview-error" role="alert">{marking.error}</p>}
        {!preview.loaded ? <p className="notification-preview-state" role="status">Loading…</p>
          : preview.error ? <div className="notification-preview-state" role="alert">
            <p>{preview.error}</p>
            <button type="button" className="btn-ghost btn-sm" onClick={load}>Try again</button>
          </div>
            : !preview.notifications.length ? <p className="notification-preview-state">No notifications yet</p>
              : <ul className="notification-preview-list">
                {preview.notifications.map((notification) => (
                  <li key={notification.id}>
                    <a href={`#notifications/${encodeURIComponent(notification.id)}`}
                      className={`notification-preview-item${notification.readAt ? '' : ' is-unread'}`}>
                      <span className="notification-preview-dot" aria-hidden="true" />
                      <span className="notification-preview-text">
                        <strong>{notification.title}</strong>
                        <span className="notification-preview-message">{notification.message}</span>
                        <time dateTime={notification.createdAt}>
                          {timeAgo(notification.createdAt)}{notification.readAt ? '' : ' · Unread'}
                        </time>
                      </span>
                    </a>
                  </li>
                ))}
              </ul>}
        <footer className="notification-preview-footer">
          <button type="button" className="btn-ghost btn-sm" disabled={marking.busy || !(unreadCount > 0)} onClick={markAll}>
            {marking.busy ? 'Marking…' : 'Mark all as read'}
          </button>
          <a href="#notifications" className="btn-primary btn-sm notification-preview-more">View all</a>
        </footer>
      </section>
    </div>
  );
}
