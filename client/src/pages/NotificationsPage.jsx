import { LoadingState } from '../components/LoadingState.jsx';
import { BackLink } from '../components/BackLink.jsx';
import { Navbar } from '../components/Navbar.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { NotificationList } from '../components/NotificationList.jsx';
import { useNotifications } from '../hooks/useNotifications.js';
import './NotificationsPage.css';

export function NotificationsPage() {
  const { notifications, pagination, page, status, loading, error, pendingId, actionError, notice,
    unreadCount, loadPage, markAsRead, markAllAsRead } = useNotifications();

  return (
    <div className="page notifications-page">
      <Navbar />
      <main className="page-main notifications-main">
        <BackLink href="#home" />
        <PageHeader title={<>My <span className="coral-text">notifications</span></>}
          subtitle="Updates for you, with the latest first."
          actions={<button type="button" className="btn-ghost" disabled={loading || Boolean(pendingId)}
            onClick={() => loadPage(1)}>Refresh</button>} />
        <div className="notifications-toolbar">
          <label className="notifications-filter">
            <span className="form-label">Read status</span>
            <select className="form-input" value={status} disabled={Boolean(pendingId)}
              onChange={(event) => loadPage(1, event.target.value)}>
              <option value="all">All notifications</option>
              <option value="unread">Unread</option>
              <option value="read">Read</option>
            </select>
          </label>
          <div className="notifications-bulk">
            <button type="button" className="btn-primary" onClick={markAllAsRead}
              disabled={loading || Boolean(pendingId) || !(unreadCount > 0)} aria-describedby="mark-all-scope">
              {pendingId === 'all' ? 'Marking all as read…' : 'Mark all as read'}
            </button>
            <p id="mark-all-scope">Applies to all unread notifications, across every page and filter.</p>
          </div>
        </div>
        {notice && <p className="card notifications-notice" role="status">{notice}</p>}
        {actionError && <p className="card notifications-error" role="alert">{actionError}</p>}
        {loading && <LoadingState label="Loading your notifications…" rows={4} />}
        {error && (
          <section className="card">
            <p className="notifications-error" role="alert">{error}</p>
            <button type="button" className="btn-primary" onClick={() => loadPage(page)}>Try again</button>
          </section>
        )}
        {!loading && !error && (
          <>
            {notifications.length ? (
              <NotificationList notifications={notifications} pendingId={pendingId} onMarkAsRead={markAsRead} />
            ) : (
              <section className="card notifications-empty">
                <h2>{status === 'all' ? 'No notifications yet' : `No ${status} notifications`}</h2>
                <p>{status === 'all' ? 'New updates will appear here when they arrive.' : 'Choose All notifications to see your full inbox.'}</p>
              </section>
            )}
            {(pagination?.totalPages > 1 || page > 1) && (
              <nav className="notifications-pagination" aria-label="Notification pages">
                <button type="button" className="btn-ghost" disabled={page <= 1 || Boolean(pendingId)}
                  onClick={() => loadPage(page - 1)}>Previous</button>
                <span>Page {page} · {pagination?.total ?? 0} notifications</span>
                <button type="button" className="btn-ghost" disabled={page >= (pagination?.totalPages ?? 1) || Boolean(pendingId)}
                  onClick={() => loadPage(page + 1)}>Next</button>
              </nav>
            )}
          </>
        )}
      </main>
    </div>
  );
}
