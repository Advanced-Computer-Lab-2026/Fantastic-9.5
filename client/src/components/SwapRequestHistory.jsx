import { EmptyState } from './EmptyState.jsx';
import { IconButton } from './IconButton.jsx';
import { LoadingState } from './LoadingState.jsx';
import { useSwapRequestHistory } from '../hooks/useSwapRequestHistory.js';
import { capitalize } from '../utils/scheduleFormat.js';

// Open and Completed are active states, Withdrawn and Expired are closed ones.
// Only the token classes defined in index.css are used.
const STATUS_BADGE = {
  open: 'badge-butter',
  completed: 'badge-mint',
  withdrawn: 'badge-cloud',
  expired: 'badge-cloud',
};

function termLabel(term) {
  if (!term) return 'No term recorded';
  return `${capitalize(term.season)} ${term.academicYear}`;
}

function dateLabel(value) {
  return value ? new Date(value).toLocaleString() : null;
}

// #38: every whole-schedule swap request the student submitted, with the groups
// they chose and the status of the request. The partner stays anonymous.
export function SwapRequestHistory({ onSubmitRequest }) {
  const { requests, message, loading, error, refresh } = useSwapRequestHistory();

  if (loading) return <LoadingState label="Loading your swap request history…" rows={3} />;
  if (error) return <section className="card"><p className="alert-error" role="alert">{error}</p>
    <button type="button" className="btn-ghost" onClick={() => refresh()}>Try again</button></section>;

  return <section className="card template-details" aria-label="My swap request history">
    <div className="template-section-heading">
      <h2>My swap requests</h2>
      <IconButton icon="refresh" label="Reload swap history" onClick={() => refresh()} />
    </div>
    <p className="template-muted">Every whole-schedule swap request you submitted, with the group you were in
      when you asked for it, the groups you wanted and the status of the request.</p>

    {!requests.length ? <EmptyState title="No swap requests yet"
      action={onSubmitRequest ? <button type="button" className="btn-primary" onClick={onSubmitRequest}>
        Request a whole-schedule swap</button> : null}>
      {message || 'You have not submitted any whole-schedule swap requests yet. Submit one from the "Your swap request" tab and it will appear here with its status.'}
    </EmptyState> : <ul className="selectable-list" aria-label="My swap requests">
      {requests.map((request) => <li key={request.id}>
        <div className="swap-history">
          <div className="swap-history-head">
            <span className={`badge ${STATUS_BADGE[request.status] ?? 'badge-cloud'}`}>{request.statusLabel}</span>
            <strong>{termLabel(request.term)}</strong>
            {dateLabel(request.submittedAt) && <span className="swap-list-summary">
              Submitted {dateLabel(request.submittedAt)}</span>}
          </div>
          <dl className="swap-history-facts">
            <div><dt className="data-label">Your group at submission</dt>
              <dd>{request.currentGroupNumber ? `Group ${request.currentGroupNumber}` : 'Not assigned'}</dd></div>
            <div><dt className="data-label">Desired groups</dt>
              <dd className="swap-history-groups">{request.desiredGroupNumbers.length
                ? request.desiredGroupNumbers.map((number) => <span className="badge badge-cloud" key={number}>
                  Group {number}</span>)
                : 'None recorded'}</dd></div>
            {request.status === 'completed' && <div><dt className="data-label">Group after the swap</dt>
              <dd>{request.newGroupNumber ? `Group ${request.newGroupNumber}` : 'Not recorded'}</dd></div>}
            {dateLabel(request.statusChangedAt) && <div><dt className="data-label">Status changed</dt>
              <dd>{dateLabel(request.statusChangedAt)}</dd></div>}
          </dl>
        </div>
      </li>)}
    </ul>}
  </section>;
}
