import { useEffect, useState } from 'react';
import { getNotificationApi, markNotificationReadApi, markNotificationUnreadApi } from '../api/notificationsApi.js';
import { BackLink } from '../components/BackLink.jsx';
import { EmptyState } from '../components/EmptyState.jsx';
import { LoadingState } from '../components/LoadingState.jsx';
import { Navbar } from '../components/Navbar.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { useAuth } from '../hooks/useAuth.js';
import { notificationLink } from '../utils/notificationLinks.js';
import './NotificationsPage.css';

function formatDate(value) {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.valueOf()) ? date.toLocaleString() : 'Date unavailable';
}

export function NotificationDetailPage({ notificationId }) {
  const { user } = useAuth();
  const [notification, setNotification] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [pending, setPending] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    getNotificationApi(notificationId, controller.signal)
      .then(async ({ notification: result }) => {
        if (controller.signal.aborted) return;
        setNotification(result);
        if (!result.readAt) {
          setPending(true);
          try {
            const { notification: updated } = await markNotificationReadApi(notificationId, controller.signal);
            if (!controller.signal.aborted) setNotification(updated);
          } catch (failure) {
            if (!controller.signal.aborted) setActionError(failure.message);
          } finally {
            if (!controller.signal.aborted) setPending(false);
          }
        }
      })
      .catch((failure) => {
        if (!controller.signal.aborted) setError(failure.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [notificationId, reloadKey]);

  async function markAsUnread() {
    setPending(true);
    setActionError('');
    try {
      const { notification: updated } = await markNotificationUnreadApi(notificationId);
      setNotification(updated);
    } catch (failure) {
      setActionError(failure.message);
    } finally {
      setPending(false);
    }
  }

  async function markAsRead() {
    setPending(true);
    setActionError('');
    try {
      const { notification: updated } = await markNotificationReadApi(notificationId);
      setNotification(updated);
    } catch (failure) {
      setActionError(failure.message);
    } finally {
      setPending(false);
    }
  }

  function retry() {
    setNotification(null);
    setLoading(true);
    setError('');
    setActionError('');
    setReloadKey((key) => key + 1);
  }

  const related = notification && notificationLink(notification.related, user);

  return (
    <div className="page notifications-page">
      <Navbar />
      <main className="page-main notifications-main">
        <BackLink />
        <PageHeader title={notification ? <>
          <span className="record-eyebrow">Notification</span>
          <span className="record-title">{notification.title}</span>
        </> : 'Notification details'} />
        {loading && <LoadingState label="Loading notification…" />}
        {error && (
          <section className="card">
            <p className="notifications-error" role="alert">{error}</p>
            <button type="button" className="btn-primary" onClick={retry}>Try again</button>
          </section>
        )}
        {!loading && !error && !notification && <EmptyState title="Notification unavailable">This notification is not available in your inbox.</EmptyState>}
        {!loading && !error && notification && (
          <section className="card notification-detail" aria-label="Notification details">
            <div className="notification-meta">
              <span className={`badge ${notification.readAt ? 'badge-mint' : 'badge-butter'}`}>
                {notification.readAt ? 'Read' : 'Unread'}
              </span>
              <time dateTime={notification.createdAt}>{formatDate(notification.createdAt)}</time>
            </div>
            <p className="notification-detail-message">{notification.message}</p>
            {actionError && <p className="notifications-error" role="alert">{actionError}</p>}
            <div className="notification-actions">
              {related && <a className="btn-primary btn-sm notification-open" href={related.href}>{related.label}</a>}
              {notification.readAt
                ? <button type="button" className="btn-ghost btn-sm" disabled={pending} onClick={markAsUnread}>Mark as unread</button>
                : <button type="button" className="btn-ghost btn-sm" disabled={pending} onClick={markAsRead}>Mark as read</button>}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
