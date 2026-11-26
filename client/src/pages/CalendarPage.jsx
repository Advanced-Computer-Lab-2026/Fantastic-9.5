import { useEffect } from 'react';
import { GOOGLE_CALENDAR_CONNECT_URL } from '../api/calendarApi.js';
import { BackLink } from '../components/BackLink.jsx';
import { LoadingState } from '../components/LoadingState.jsx';
import { Navbar } from '../components/Navbar.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { ConfirmDialog } from '../components/ConfirmDialog.jsx';
import { useConfirm } from '../hooks/useConfirm.js';
import { useCalendar } from '../hooks/useCalendar.js';
import { replaceUrl } from '../utils/navigation.js';
import './CalendarPage.css';

// #116: connect Google Calendar and push the processed schedule as weekly events.
export function CalendarPage({ onBack }) {
  const { status, loading, error, syncing, message, sync, disconnect, reload } = useCalendar();
  const { confirm, dialogProps } = useConfirm();
  async function disconnectCalendar() {
    if (await confirm({ title: 'Disconnect Google Calendar?',
      message: 'The class events this app added will be removed from your calendar, and the app loses access. You can connect again at any time.',
      confirmLabel: 'Disconnect', cancelLabel: 'Stay connected' })) await disconnect();
  }
  const returned = window.location.hash.includes('status=failed') ? 'The connection did not complete. Please try again.'
    : window.location.hash.includes('status=connected') ? 'Google Calendar is connected.' : '';
  useEffect(() => { if (returned) replaceUrl('#calendar'); }, [returned]);

  return (
    <div className="page">
      <Navbar />
      <main className="page-main">
        <BackLink onClick={onBack} />
        <PageHeader
          title={<>My <span className="coral-text">calendar</span></>} />
        {returned && <p role="status" className="card">{returned}</p>}
        {loading && <LoadingState label="Loading calendar status…" />}
        {error && (
          <div className="card student-detail-state">
            <p className="alert-error" role="alert">{error}</p>
            <button type="button" className="btn-primary" onClick={reload}>Try again</button>
          </div>
        )}
        {status && (
          <section className="card calendar-card" aria-label="Google Calendar">
            <div className="calendar-card-head">
              <span className="calendar-card-icon" aria-hidden="true">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
                  strokeLinecap="round" strokeLinejoin="round" focusable="false">
                  <rect x="3" y="5" width="18" height="16" rx="2" />
                  <path d="M16 3v4M8 3v4M3 10h18" />
                </svg>
              </span>
              <h2>Google Calendar</h2>
              {(status.available || status.connected) && <span className={`badge calendar-card-status ${status.connected ? 'badge-mint' : 'badge-cloud'}`}>
                {status.connected ? 'Connected' : 'Not connected'}</span>}
            </div>
            {!status.available && <p className="calendar-card-lead" role="status">
              {status.connected
                ? 'New Google Calendar connections are not configured on this server. Your existing connection is saved here.'
                : 'Google Calendar connections are not configured on this server.'}
            </p>}
            {status.available && !status.connected && (
              <>
                <p className="calendar-card-lead">Keep your classes in the calendar you already use. Your processed schedule is added as weekly events.</p>
                <ol className="calendar-steps">
                  <li>Connect your Google account.</li>
                  <li>Allow access to add events.</li>
                  <li>Sync your schedule.</li>
                </ol>
                {status.lastSyncError && <p className="alert-error" role="alert">{status.lastSyncError}</p>}
                <div className="calendar-card-actions">
                  <a className="btn-primary" href={GOOGLE_CALENDAR_CONNECT_URL}>
                    {status.status ? 'Reconnect Google Calendar' : 'Connect Google Calendar'}
                  </a>
                </div>
              </>
            )}
            {status.connected && (
              <>
                <p className="calendar-card-lead">{status.lastSyncedAt
                  ? `Last synced ${new Date(status.lastSyncedAt).toLocaleString()} (${status.syncedEvents} events).` : 'Not synced yet.'}</p>
                {status.lastSyncError && <p className="alert-error" role="alert">{status.lastSyncError}</p>}
                <div className="calendar-card-actions">
                  <button type="button" className="btn-primary" disabled={syncing} onClick={sync}>
                    {syncing ? 'Working…' : 'Sync schedule'}
                  </button>
                  <a className="btn-ghost" href="https://calendar.google.com/calendar/u/0/r/week" target="_blank" rel="noopener noreferrer">Open Google Calendar ↗</a>
                  <button type="button" className="btn-ghost" disabled={syncing} onClick={disconnectCalendar}>Disconnect</button>
                </div>
                <p className="calendar-card-note">Syncing again replaces the events added earlier.</p>
              </>
            )}
            {message && <p role="status">{message}</p>}
          </section>
        )}
        {status?.connected && (
          <section className="card calendar-view" aria-label="Calendar view">
            <h2>Calendar view</h2>
            {status.accountEmail ? (
              <>
                <iframe title="Google Calendar week view" className="calendar-embed"
                  src={`https://calendar.google.com/calendar/embed?src=${encodeURIComponent(status.accountEmail)}&ctz=Africa%2FCairo&mode=WEEK&showTitle=0&showPrint=0`} />
                <p className="calendar-card-note">Showing {status.accountEmail}. Sign in to that Google account in this browser if the calendar is blank.</p>
              </>
            ) : (
              <p className="calendar-card-note">Disconnect and connect again to show your calendar here.</p>
            )}
          </section>
        )}
      </main>
      <ConfirmDialog {...dialogProps} />
    </div>
  );
}
