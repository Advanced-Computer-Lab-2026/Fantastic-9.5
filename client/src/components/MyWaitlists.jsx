import { EmptyState } from './EmptyState.jsx';
import { WAITLIST_STATUS_BADGES, entryGroupName as groupName, entryTitle, meetingLine, shortDateTime, termLabel } from '../utils/waitlistFormat.js';

function Course({ entry }) {
  return <><strong>{entry.course?.code ?? 'Course unavailable'}</strong>
    {entry.course?.name && <small className="waitlist-sub">{entry.course.name}</small>}</>;
}

// Compact status for a waiting place: priority, next in line, and the last blocked seat (kept short; the reason is on the line below).
function WaitingStatus({ entry }) {
  return <span className="waitlist-badges">
    {entry.position === 1 && <span className="badge badge-mint">Next in line</span>}
    {entry.priority?.flagged && <span className="badge badge-butter">Graduation priority</span>}
    {entry.lastSkip && <span className="badge badge-coral" title={entry.lastSkip.message}>Seat skipped</span>}
    {entry.position !== 1 && !entry.priority?.flagged && !entry.lastSkip && <span className="badge badge-waiting">Waiting</span>}
    {entry.lastSkip && <small className="waitlist-sub">{shortDateTime(entry.lastSkip.at)}: {entry.lastSkip.message}</small>}
  </span>;
}

export function WaitingTable({ items, pending, onLeave, onRequest }) {
  if (!items.length) {
    return <EmptyState title="You are not on any waitlist"
      action={<button type="button" className="btn-ghost" onClick={onRequest}>Request a group</button>} />;
  }
  return <div className="data-table-wrap"><table className="data-table waitlist-table">
    <thead><tr><th className="cell-num">Position</th><th>Course</th><th>Group</th><th>Meets</th><th>Status</th>
      <th className="row-actions"><span className="visually-hidden">Actions</span></th></tr></thead>
    <tbody>{items.map((entry) => <tr key={entry.id}>
      <td className="cell-num waitlist-position" data-label="Position"><strong>{entry.position ?? '—'}</strong></td>
      <td data-label="Course"><Course entry={entry} /></td>
      <td data-label="Group">{groupName(entry)}</td>
      <td data-label="Meets">{meetingLine(entry.group)}</td>
      <td data-label="Status"><WaitingStatus entry={entry} /></td>
      <td className="row-actions">
        <button type="button" className="btn-danger btn-sm" disabled={Boolean(pending)} onClick={() => onLeave(entry)}
          aria-label={`Leave the waitlist for ${entryTitle(entry)}`}>{pending === entry.id ? 'Leaving…' : 'Leave waitlist'}</button>
      </td>
    </tr>)}</tbody>
  </table></div>;
}

function outcomeNote(entry) {
  if (entry.status === 'enrolled') return entry.priorityMove ? 'Seat freed by a Coordinator' : 'Enrolled automatically';
  return entry.closedNote ?? '';
}

export function PastTable({ items }) {
  if (!items.length) return <EmptyState title="No past waitlists" />;
  return <div className="data-table-wrap"><table className="data-table">
    <thead><tr><th>Course</th><th>Group</th><th>Term</th><th>Outcome</th><th>When</th></tr></thead>
    <tbody>{items.map((entry) => <tr key={entry.id}>
      <td><Course entry={entry} /></td>
      <td data-label="Group">{groupName(entry)}</td>
      <td data-label="Term">{termLabel(entry.term)}</td>
      <td data-label="Outcome"><span className={`badge ${WAITLIST_STATUS_BADGES[entry.status] ?? 'badge-cloud'}`}>{entry.statusLabel}</span>
        {outcomeNote(entry) && <small className="waitlist-sub">{outcomeNote(entry)}</small>}</td>
      <td data-label="When" className="cell-nowrap">{shortDateTime(entry.statusChangedAt ?? entry.joinedAt)}</td>
    </tr>)}</tbody>
  </table></div>;
}
