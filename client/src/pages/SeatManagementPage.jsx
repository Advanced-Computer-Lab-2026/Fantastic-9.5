import { useEffect, useRef, useState } from 'react';
import { Navbar } from '../components/Navbar.jsx';
import { BackLink } from '../components/BackLink.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { LoadingState } from '../components/LoadingState.jsx';
import { IconButton } from '../components/IconButton.jsx';
import { Icon } from '../components/Icon.jsx';
import { SeatGroupTables } from '../components/SeatGroupTables.jsx';
import { SeatReassignDialog } from '../components/SeatReassignDialog.jsx';
import { SeatOverview } from '../components/SeatOverview.jsx';
import { useDetailRoute } from '../hooks/useDetailRoute.js';
import { rememberScroll, takeScroll, useSeatOverviewState } from '../hooks/useSeatOverviewState.js';
import { useSeatManagement } from '../hooks/useSeatManagement.js';
import { groupLabel, meetingLine, movableStudents, seatCount, termLabel } from '../utils/waitlistFormat.js';
import './SeatManagementPage.css';

const BASE = 'seatManagement';

function ErrorCard({ message, onRetry }) {
  return <div className="card"><p className="alert-error" role="alert">{message}</p><button type="button" className="btn-ghost" onClick={onRetry}>Try again</button></div>;
}

// One line on what this group needs, decided by the server's status; a ready group offers the reassignment.
function GroupTask({ roster, onReassign }) {
  const { group, beneficiary, skippedPriority } = roster;
  if (roster.status === 'ready') {
    return <div className="seat-task is-ready">
      <span><Icon name="graduation" size={18} /><strong>{beneficiary.fullName}</strong> is next for a seat</span>
      <button type="button" className="btn-primary btn-sm" disabled={!movableStudents(roster).length} onClick={() => onReassign('')}>Reassign a seat</button>
    </div>;
  }
  if (roster.status === 'blocked') {
    return <details className="seat-task is-blocked">
      <summary><Icon name="alert" size={18} />Priority students are waiting but can't take a seat here</summary>
      <ul>{skippedPriority.map((item) => <li key={item.entryId}><strong>{item.fullName}</strong>: {item.message}</li>)}</ul>
    </details>;
  }
  return <p className="seat-task">{roster.status === 'free'
    ? `${seatCount(group.remainingCapacity)} free · filled from the waitlist automatically`
    : 'No graduation-priority student is waiting'}</p>;
}

function GroupDetails({ group, onChanged }) {
  const [notice, setNotice] = useState('');
  const [dialog, setDialog] = useState(null);
  if (group.loading && !group.data) return <LoadingState label="Loading the group…" />;
  if (group.error) return <ErrorCard message={group.error} onRetry={group.reload} />;
  const roster = group.data;
  const { course, group: slot } = roster;
  const ready = roster.status === 'ready';
  return <div className="seat-detail">
    <header className="card seat-detail-head">
      <p className="record-eyebrow">{course.code}</p>
      <h2 className="record-title">{course.name}</h2>
      <p className="seat-detail-meta">{groupLabel(slot.type, slot.groupNumber)} · {meetingLine(slot)}</p>
      <ul className="seat-stats" aria-label="Group summary">
        <li className={slot.remainingCapacity === 0 ? 'is-full' : 'is-free'}><Icon name="users" size={18} />
          <strong>{slot.assigned} / {slot.capacity}</strong> seats filled</li>
        <li className="is-waiting"><Icon name="clock" size={18} /><strong>{slot.waiting}</strong> waiting</li>
        <li className="is-priority"><Icon name="graduation" size={18} /><strong>{slot.priorityWaiting}</strong> graduation priority</li>
      </ul>
    </header>
    {notice && <p className="alert-success" role="status">{notice}</p>}
    <GroupTask roster={roster} onReassign={(studentId) => setDialog({ studentId })} />
    <SeatGroupTables roster={roster} canMove={ready} onMove={(studentId) => setDialog({ studentId })} />
    {ready && <SeatReassignDialog open={Boolean(dialog)} roster={roster} initialStudent={dialog?.studentId ?? ''}
      onClose={() => setDialog(null)} onDone={(message) => { setDialog(null); setNotice(message); onChanged(); }} />}
  </div>;
}

export function SeatManagementPage() {
  const detail = useDetailRoute(BASE);
  const [offeringId, slotId] = detail.id.split('/');
  const selected = offeringId && slotId ? { offeringId, slotId } : null;
  const { offerings, group } = useSeatManagement(selected);
  const [view, update] = useSeatOverviewState();
  const navRef = useRef(null);
  const reloadAll = () => { offerings.reload(); if (selected) group.reload(); };
  const ready = Boolean(offerings.data);

  // A group page starts at the top; coming back to the overview restores where it was scrolled and
  // puts focus back on the group that was opened.
  useEffect(() => {
    if (selected) { window.scrollTo(0, 0); return undefined; }
    if (!ready) return undefined;
    const position = takeScroll();
    if (!position) return undefined;
    const frame = requestAnimationFrame(() => {
      window.scrollTo(0, position.top);
      if (navRef.current) navRef.current.scrollTop = position.nav;
      document.querySelector(`.seat-overview [data-slot="${CSS.escape(position.slotId)}"]`)?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [Boolean(selected), ready]); // eslint-disable-line react-hooks/exhaustive-deps

  function openGroup(row, event) {
    rememberScroll({ top: window.scrollY, nav: navRef.current?.scrollTop ?? 0, slotId: row.slotId });
    // The link navigates by itself (and still opens in a new tab with a modifier key); a row click opens here.
    if (!event) detail.open(row.offeringId, row.slotId);
  }

  const refresh = <IconButton icon="refresh" label="Refresh seats" busy={offerings.loading || group.loading} onClick={reloadAll} />;
  return <div className="page"><Navbar /><main className="page-main seat-page">
    {selected ? <BackLink label="groups" onClick={detail.close} /> : <BackLink />}
    {/* On the overview, Refresh sits at the end of the tab row so it lines up with the content's right edge. */}
    <PageHeader title="Seat management" subtitle={offerings.data ? termLabel(offerings.data.term) : undefined}
      actions={selected || !offerings.data ? refresh : undefined} />
    {selected && <GroupDetails key={detail.id} group={group} onChanged={reloadAll} />}
    {/* The overview stays mounted while a group is open, so its tab, filters and subject survive Back. */}
    <div hidden={Boolean(selected)}>
      {offerings.loading && !offerings.data && <LoadingState label="Loading groups…" />}
      {offerings.error && <ErrorCard message={offerings.error} onRetry={offerings.reload} />}
      {offerings.data && <SeatOverview data={offerings.data} view={view} update={update} onOpen={openGroup} navRef={navRef}
        actions={selected ? null : refresh} />}
    </div>
  </main></div>;
}
