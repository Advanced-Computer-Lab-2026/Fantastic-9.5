import { Fragment, useState } from 'react';
import { EmptyState } from './EmptyState.jsx';
import { SectionTabs } from './SectionTabs.jsx';
import { Select } from './Select.jsx';
import { Icon } from './Icon.jsx';
import { matchesSearch } from '../utils/search.js';
import { groupLabel, shortDateTime } from '../utils/waitlistFormat.js';

// The graduation-priority flag as text, never colour alone; the reasons sit under it.
export function PriorityFlag({ priority }) {
  if (!priority?.flagged) return <span className="text-muted" aria-label="No graduation priority">—</span>;
  return <><span className="badge badge-butter badge-with-icon"><Icon name="graduation" size={14} />Graduation priority</span>
    <small className="seat-reasons">{priority.reasons.join('; ')}</small></>;
}

const person = (row) => <><strong>{row.fullName}</strong><small className="seat-reasons">{row.studentId ?? 'No ID'} · semester {row.semester ?? '—'}</small></>;

function seatOptionLabel(student) {
  if (student.option.kind === 'move') return `Can move to ${student.option.targets.map((item) => groupLabel(item.type, item.groupNumber)).join(', ')}`;
  if (student.option.kind === 'remove') return <span className="seat-danger">Removal only</span>;
  return <span className="text-muted">{student.option.reason}</span>;
}

// Whether a waiting student can take the next seat, from what the server worked out for this group.
function Eligibility({ entry, roster }) {
  if (roster.beneficiary?.entryId === entry.entryId) {
    return <span className="badge badge-mint badge-with-icon"><Icon name="check" size={14} />Next seat</span>;
  }
  const blocked = roster.skippedPriority.find((item) => item.entryId === entry.entryId);
  if (blocked) return <><span className="badge badge-coral">Can't take seat</span><small className="seat-reasons">{blocked.message}</small></>;
  if (entry.lastSkip) {
    return <><span className="badge badge-coral">Skipped {shortDateTime(entry.lastSkip.at)}</span><small className="seat-reasons">{entry.lastSkip.message}</small></>;
  }
  return <span className="text-muted">—</span>;
}

function StudentsTable({ rows, roster, canMove, onMove }) {
  return <div className="data-table-wrap"><table className="data-table">
    <thead><tr><th>Student</th><th>Type</th><th>Priority</th><th>If seat is needed</th><th>Schedule</th>
      {canMove && <th className="row-actions"><span className="visually-hidden">Actions</span></th>}</tr></thead>
    <tbody>{rows.map((student) => <tr key={student.userId}>
      <td>{person(student)}</td>
      <td data-label="Type">{student.studentType === 'advising' ? 'Advising' : 'Normal'}</td>
      <td data-label="Priority"><PriorityFlag priority={student.priority} /></td>
      <td data-label="If seat is needed">{seatOptionLabel(student)}</td>
      <td data-label="Schedule">{student.scheduleStatus}</td>
      {canMove && <td className="row-actions">{student.option.kind !== 'none'
        && <button type="button" className="btn-ghost btn-sm" onClick={() => onMove(student.userId)}
          aria-label={`Reassign ${student.fullName}'s seat in ${groupLabel(roster.group.type, roster.group.groupNumber)}`}>Reassign</button>}</td>}
    </tr>)}</tbody>
  </table></div>;
}

function WaitlistTable({ rows, roster }) {
  return <div className="data-table-wrap"><table className="data-table">
    <thead><tr><th className="cell-num">Position</th><th>Student</th><th>Priority</th><th>Eligibility</th><th>Joined</th></tr></thead>
    <tbody>{rows.map((entry) => <tr key={entry.entryId}>
      <td className="cell-num seat-position" data-label="Position"><strong>{entry.position}</strong></td>
      <td data-label="Student">{person(entry)}</td>
      <td data-label="Priority"><PriorityFlag priority={entry.priority} /></td>
      <td data-label="Eligibility"><Eligibility entry={entry} roster={roster} /></td>
      <td data-label="Joined" className="cell-nowrap">{shortDateTime(entry.joinedAt)}</td>
    </tr>)}</tbody>
  </table></div>;
}

function HistoryRow({ move }) {
  const [open, setOpen] = useState(false);
  const removed = move.action === 'removed';
  const id = `seat-move-${move.id}`;
  return <Fragment>
    <tr>
      <td><strong>{move.student}</strong><small className="seat-reasons">Seat went to {move.beneficiary}</small></td>
      <td data-label="Action"><span className={`badge ${removed ? 'badge-coral' : 'badge-cloud'}`}>{removed ? 'Removed' : 'Moved'}</span></td>
      <td data-label="From → to" className="cell-nowrap">{groupLabel(move.slotType, move.fromGroupNumber)} → {removed ? 'Left course' : groupLabel(move.slotType, move.toGroupNumber)}</td>
      <td data-label="Coordinator">{move.performedBy}</td>
      <td data-label="When" className="cell-nowrap">{shortDateTime(move.at)}</td>
      <td className="row-actions"><button type="button" className="link-button" aria-expanded={open} aria-controls={id}
        onClick={() => setOpen((value) => !value)}>{open ? 'Hide reason' : 'Reason'}</button></td>
    </tr>
    {open && <tr id={id} className="seat-history-reason"><td colSpan={6}><span className="form-label">Reason</span> {move.reason}</td></tr>}
  </Fragment>;
}

function HistoryTable({ rows }) {
  return <div className="data-table-wrap"><table className="data-table">
    <thead><tr><th>Student</th><th>Action</th><th>From → to</th><th>Coordinator</th><th>When</th>
      <th className="row-actions"><span className="visually-hidden">Reason</span></th></tr></thead>
    <tbody>{rows.map((move) => <HistoryRow key={move.id} move={move} />)}</tbody>
  </table></div>;
}

const PRIORITY_FILTERS = [{ value: '', label: 'All students' }, { value: 'priority', label: 'Graduation priority' }];
const HISTORY_FILTERS = [{ value: '', label: 'All actions' }, { value: 'moved', label: 'Moved' }, { value: 'removed', label: 'Removed' }];

const studentMatches = (query, filter) => (row) => matchesSearch(query, row.fullName, row.studentId, row.email)
  && (filter !== 'priority' || row.priority?.flagged);
const moveMatches = (query, filter) => (move) => matchesSearch(query, move.student, move.beneficiary, move.performedBy)
  && (!filter || move.action === filter);

const EMPTY = {
  students: { title: 'No students in this group yet' },
  waitlist: { title: 'Nobody is waiting for this group' },
  history: { title: 'No seats were reassigned in this course yet' },
};

// Enrolled students, the waitlist in its automatic order, and this course's move history, each searchable.
export function SeatGroupTables({ roster, canMove, onMove }) {
  const [tab, setTab] = useState(roster.waitlist.length ? 'waitlist' : 'students');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('');
  const count = (label, n) => <>{label} <span className="tab-count">{n}</span></>;
  const tabs = [
    { id: 'students', label: count('Enrolled', roster.students.length) },
    { id: 'waitlist', label: count('Waitlist', roster.waitlist.length) },
    { id: 'history', label: count('History', roster.moves.length) },
  ];
  const source = { students: roster.students, waitlist: roster.waitlist, history: roster.moves }[tab];
  const rows = source.filter(tab === 'history' ? moveMatches(query, filter) : studentMatches(query, filter));
  const filtering = query.trim() !== '' || filter !== '';

  function changeTab(next) { setTab(next); setFilter(''); }

  return <section className="card seat-tables" aria-label="Group students">
    <SectionTabs tabs={tabs} active={tab} onChange={changeTab} label="Group students" />
    {source.length > 0 && <div className="seat-toolbar">
      <label className="seat-search">
        <span className="visually-hidden">{tab === 'history' ? 'Search history' : 'Search students'}</span>
        <Icon name="search" size={18} />
        <input className="form-input" type="search" value={query} placeholder={tab === 'history' ? 'Search history…' : 'Search students…'}
          autoComplete="off" spellCheck="false" onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => { if (event.key === 'Escape' && query) setQuery(''); }} />
      </label>
      <Select value={filter} onChange={setFilter} aria-label="Filter" options={tab === 'history' ? HISTORY_FILTERS : PRIORITY_FILTERS} />
      {filtering && <span className="form-hint" role="status">{rows.length} of {source.length}</span>}
    </div>}
    {source.length === 0 && <EmptyState title={EMPTY[tab].title} />}
    {source.length > 0 && rows.length === 0 && <EmptyState title="No match"
      action={<button type="button" className="btn-ghost btn-sm" onClick={() => { setQuery(''); setFilter(''); }}>Clear search</button>} />}
    {rows.length > 0 && tab === 'students' && <StudentsTable rows={rows} roster={roster} canMove={canMove} onMove={onMove} />}
    {rows.length > 0 && tab === 'waitlist' && <WaitlistTable rows={rows} roster={roster} />}
    {rows.length > 0 && tab === 'history' && <HistoryTable rows={rows} />}
  </section>;
}
