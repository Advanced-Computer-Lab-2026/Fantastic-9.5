import { useEffect, useState } from 'react';
import { listMyBookings } from '../api/officeHoursBookingsApi.js';
import { useOfficeHoursData } from '../hooks/useOfficeHoursData.js';
import { formatBookingWhen } from '../utils/officeHoursFormat.js';
import { GOOGLE_CALENDAR_CONNECT_URL } from '../api/calendarApi.js';
import { BackLink } from '../components/BackLink.jsx';
import { LoadingState } from '../components/LoadingState.jsx';
import { Navbar } from '../components/Navbar.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { ConfirmDialog } from '../components/ConfirmDialog.jsx';
import { IconButton } from '../components/IconButton.jsx';
import { useConfirm } from '../hooks/useConfirm.js';
import { useCalendar } from '../hooks/useCalendar.js';
import { capitalize } from '../utils/scheduleFormat.js';
import { replaceUrl } from '../utils/navigation.js';
import './CalendarPage.css';

// #116: connect Google Calendar and push the processed schedule as weekly events.
export function CalendarPage({ role, onBack }) {
  const student = role === 'student';
  const bookings = useOfficeHoursData(listMyBookings);
  const { status, loading, error, syncing, message, sync, unsync, disconnect, reload } = useCalendar();
  const { confirm, dialogProps } = useConfirm();
  // Bumping this remounts the embedded calendar so it fetches the latest events.
  const [viewKey, setViewKey] = useState(0);
  async function removeEvents() {
    if (await confirm({ title: 'Remove class events?',
      message: 'Every class event this app added will be deleted from your Google Calendar. Your calendar stays connected, so you can sync again at any time.',
      confirmLabel: 'Remove events', cancelLabel: 'Keep events' })) await unsync();
  }
  async function disconnectCalendar() {
    if (await confirm({ title: 'Disconnect Google Calendar?',
      message: student ? 'The class events this app added will be removed from your calendar, and the app loses access. You can connect again at any time.' : 'New office hours will no longer be added to your Google Calendar.',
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
              <span className="calendar-card-icon" aria-hidden="true">📅</span>
              <h2>Google Calendar</h2>
              {status.available && <span className={`badge calendar-card-status ${status.connected ? 'badge-mint' : 'badge-cloud'}`}>
                {status.connected ? 'Connected' : 'Not connected'}</span>}
            </div>
            {!status.available && <p className="calendar-card-lead">Calendar connection is not configured on this server.</p>}
            {status.available && !status.connected && (
              <>
                <p className="calendar-card-lead">Connect Google Calendar to add new office-hours bookings automatically.{student && ' You can also sync your processed class schedule.'}</p>
                {status.lastSyncError && <p className="alert-error" role="alert">{status.lastSyncError}</p>}
                <div className="calendar-card-actions">
                  <a className="btn-primary" href={GOOGLE_CALENDAR_CONNECT_URL}>
                    {status.status ? 'Reconnect Google Calendar' : 'Connect Google Calendar'}
                  </a>
                </div>
              </>
            )}
            {status.term && <dl className="calendar-term">
              <div><dt>Academic term</dt><dd>{capitalize(status.term.season)} {status.term.academicYear}</dd></div>
              <div><dt>Weekly event dates</dt><dd>
                <time dateTime={status.term.startDate}>{status.term.startDate}</time>
                {' to '}<time dateTime={status.term.endDate}>{status.term.endDate}</time> (inclusive)
              </dd></div>
              <div><dt>Time zone</dt><dd>{status.term.timeZone}</dd></div>
            </dl>}
            {student && status.available && !status.canSync && <p className="calendar-card-note">
              {status.term ? 'Sync is available once your schedule for this term is processed.' : 'Sync is unavailable until an academic term is configured.'}
            </p>}
            {status.connected && (
              <>
                {student && <p className="calendar-card-lead">{status.lastSyncedAt
                  ? `Last synced ${new Date(status.lastSyncedAt).toLocaleString()} (${status.syncedEvents} events).` : 'Not synced yet.'}</p>}
                {status.lastSyncError && <p className="alert-error" role="alert">{status.lastSyncError}</p>}
                <div className="calendar-card-actions">
                  {student && <button type="button" className="btn-primary" disabled={syncing || !status.available || !status.canSync} onClick={sync}>
                    {syncing ? 'Working…' : 'Sync schedule'}
                  </button>}
                  {status.syncedEvents > 0 && <button type="button" className="btn-ghost" disabled={syncing} onClick={removeEvents}>Remove events</button>}
                  <a className="btn-ghost" href="https://calendar.google.com/calendar/u/0/r/week" target="_blank" rel="noopener noreferrer">Open Google Calendar ↗</a>
                  <button type="button" className="btn-ghost" disabled={syncing} onClick={disconnectCalendar}>Disconnect</button>
                </div>
                {student && <p className="calendar-card-note">Syncing again updates the class events added by GUC Schedule; Remove events or Disconnect deletes them.</p>}
              </>
            )}
            {message && message !== status.lastSyncError && <p role="status">{message}</p>}
          </section>
        )}
        <section className="card" aria-label="Upcoming office hours">
          <h2>Upcoming office hours</h2>
          {bookings.loading && <LoadingState label="Loading bookings…" />}
          {bookings.error && <p role="alert">{bookings.error} <button onClick={bookings.reload}>Retry</button></p>}
          {bookings.data?.upcoming.length === 0 && <p>No upcoming bookings.</p>}
          {bookings.data?.upcoming.map((row) => <p key={row.id}>{formatBookingWhen(row)} (Cairo) · {row.otherParty} · {row.location}</p>)}
          <a href="#myOfficeHours">My office hours</a>
        </section>
        {status?.connected && (
          <section className="card calendar-view" aria-label="Calendar view">
            <div className="calendar-view-heading">
              <h2>Calendar view</h2>
              <IconButton icon="refresh" label="Refresh calendar" onClick={() => setViewKey((value) => value + 1)} />
            </div>
            {status.accountEmail ? (
              <>
                {/* Also reloads after a sync or removal, so new events show without a manual refresh. */}
                <iframe key={`${viewKey}:${status.lastSyncedAt}:${status.syncedEvents}`} title="Google Calendar week view" className="calendar-embed"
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
