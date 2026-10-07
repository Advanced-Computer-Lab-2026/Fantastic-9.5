import { Navbar } from '../components/Navbar.jsx';
import { NotificationList } from '../components/NotificationList.jsx';
import { useNotifications } from '../hooks/useNotifications.js';
import './NotificationsPage.css';

export function NotificationsPage() {
  const { notifications, pagination, page, loading, error, pendingId, actionError, notice,
    loadPage, markAsRead } = useNotifications();

  return (
    <div className="notifications-page">
      <Navbar />
      <main className="notifications-main">
        <a href="#home" className="btn-ghost notifications-back">← Back to dashboard</a>
        <header className="notifications-header">
          <div>
            <h1>My <span className="coral-text">notifications</span></h1>
            <p>Updates for you, with the latest first.</p>
          </div>
          <button type="button" className="btn-ghost" disabled={loading || Boolean(pendingId)}
            onClick={() => loadPage(1)}>Refresh</button>
        </header>
        {notice && <p className="card notifications-notice" role="status">{notice}</p>}
        {actionError && <p className="card notifications-error" role="alert">{actionError} You can try marking it again.</p>}
        {loading && <section className="card" role="status">Loading your notifications…</section>}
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
                <h2>{page === 1 ? 'No notifications yet' : 'No notifications on this page'}</h2>
                <p>{page === 1 ? 'New updates will appear here when they arrive.' : 'Go back to the previous page or refresh your inbox.'}</p>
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
