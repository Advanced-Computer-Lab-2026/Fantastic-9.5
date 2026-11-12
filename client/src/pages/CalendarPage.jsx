import { useEffect } from 'react';
import { GOOGLE_CALENDAR_CONNECT_URL } from '../api/calendarApi.js';
import { BackLink } from '../components/BackLink.jsx';
import { LoadingState } from '../components/LoadingState.jsx';
import { Navbar } from '../components/Navbar.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { useCalendar } from '../hooks/useCalendar.js';

// #116: connect Google Calendar and push the processed schedule as weekly events.
export function CalendarPage({ onBack }) {
  const { status, loading, error, syncing, message, sync, reload } = useCalendar();
  const returned = window.location.hash.includes('status=failed') ? 'The connection did not complete. Please try again.'
    : window.location.hash.includes('status=connected') ? 'Google Calendar is connected.' : '';
  useEffect(() => { if (returned) window.history.replaceState(null, '', '#calendar'); }, [returned]);

  return (
    <div className="page">
      <Navbar />
      <main className="page-main">
        <BackLink label="dashboard" onClick={onBack} />
        <PageHeader badge={<span className="badge badge-mint">Student</span>}
          title={<>My <span className="coral-text">calendar</span></>}
          subtitle="Add your processed schedule to Google Calendar. Syncing again replaces the earlier events." />
        {returned && <p role="status" className="card">{returned}</p>}
        {loading && <LoadingState label="Loading calendar status…" />}
        {error && (
          <div className="card student-detail-state">
            <p className="alert-error" role="alert">{error}</p>
            <button type="button" className="btn-primary" onClick={reload}>Try again</button>
          </div>
        )}
        {status && (
          <section className="card" aria-label="Google Calendar">
            <h2>Google Calendar</h2>
            {!status.available && <p className="text-muted">Calendar connection is not configured on this server.</p>}
            {status.available && !status.connected && (
              <>
                {status.lastSyncError && <p className="alert-error" role="alert">{status.lastSyncError}</p>}
                <a className="btn-primary" href={GOOGLE_CALENDAR_CONNECT_URL}>
                  {status.status ? 'Reconnect Google Calendar' : 'Connect Google Calendar'}
                </a>
              </>
            )}
            {status.connected && (
              <>
                <p>Connected. {status.lastSyncedAt
                  ? `Last synced ${new Date(status.lastSyncedAt).toLocaleString()} (${status.syncedEvents} events).` : 'Not synced yet.'}</p>
                {status.lastSyncError && <p className="alert-error" role="alert">{status.lastSyncError}</p>}
                <button type="button" className="btn-primary" disabled={syncing} onClick={sync}>
                  {syncing ? 'Syncing…' : 'Sync schedule'}
                </button>
              </>
            )}
            {message && <p role="status">{message}</p>}
          </section>
        )}
      </main>
    </div>
  );
}
