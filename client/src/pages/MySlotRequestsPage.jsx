import { useState } from 'react';
import { Navbar } from '../components/Navbar.jsx';
import { BackLink } from '../components/BackLink.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { LoadingState } from '../components/LoadingState.jsx';
import { useOwnSlotRequests } from '../hooks/useOwnSlotRequests.js';
import { formatDateTime, sessionsText, SLOT_REQUEST_STATUS_BADGES, SLOT_REQUEST_STATUS_LABELS } from '../utils/slotRequestFormat.js';
import '../components/SlotRequests.css';

function Group({ group, fallback }) {
  return <>{group ? 'Group ' + group.groupNumber + ' · ' + sessionsText(group.sessions) : fallback}</>;
}
export function MySlotRequestsPage() {
  const { data, error, loading, pending, notice, actionError, reload, setPage, withdraw } = useOwnSlotRequests();
  const [confirm, setConfirm] = useState('');
  return <div className="page"><Navbar /><main className="page-main">
    <BackLink href="#home" label="dashboard" />
    <PageHeader title="My slot-change requests" subtitle="Track your requests and staff responses. Withdrawing a pending request leaves your schedule unchanged." />
    <div className="student-detail-actions"><a className="btn-ghost" href="#schedule">My schedule</a>
      <button className="btn-ghost" disabled={loading || Boolean(pending)} onClick={reload}>Refresh</button></div>
    {notice && <p className="alert-success" role="status">{notice}</p>}
    {actionError && <p className="alert-error" role="alert">{actionError}</p>}
    {loading && <LoadingState label="Loading your requests…" />}
    {error && <div className="card"><p role="alert">{error}</p><button className="btn-ghost" onClick={reload}>Try again</button></div>}
    {data?.items.length === 0 && <section className="card"><h2>No slot-change requests yet</h2><p>Open My schedule to request a change while it is ready for review.</p></section>}
    <div className="own-slot-request-list">
    {data?.items.map(r => <article key={r.id} className="card slot-request-details">
      <div className="slot-request-details-head"><h2>{r.course.code} · {r.slotType}</h2>
        <span className={'badge ' + SLOT_REQUEST_STATUS_BADGES[r.status]}>{SLOT_REQUEST_STATUS_LABELS[r.status]}</span></div>
      <p>{r.course.name} · {r.term ? r.term.season + ' ' + r.term.academicYear : 'Term unavailable'}</p>
      <p>Submitted: {formatDateTime(r.submittedAt)}</p>
      <p>Originally assigned: <Group group={r.currentGroup} fallback="This group no longer exists" /></p>
      <p>Your preference: {r.preferenceNote || 'None given'}</p>
      {['approved','rejected'].includes(r.status) && <section aria-label="Staff response">
        {r.status === 'approved' && <p>Approved replacement: <Group group={r.replacementGroup} fallback={'Group no longer available' + (r.replacementSlotId ? ' (slot ' + r.replacementSlotId + ')' : '')} /></p>}
        <p>{r.respondedBy ? r.respondedBy.fullName + ' (' + r.respondedBy.role + ')' : 'Staff member unavailable'} · {r.respondedAt ? formatDateTime(r.respondedAt) : 'Date unavailable'}</p>
        <p>Response: {r.responseNote || 'No response note provided'}</p></section>}
      {r.status === 'withdrawn' && <p>You withdrew this request.</p>}
      {r.status === 'pending' && (confirm === r.id ? <div className="slot-request-review">
        <p>Withdraw this request? Your current slot will stay assigned.</p>
        <button className="btn-primary" disabled={Boolean(pending)} onClick={async () => { await withdraw(r.id); setConfirm(''); }}>{pending === r.id ? 'Withdrawing…' : 'Confirm withdrawal'}</button>
        <button className="btn-ghost" disabled={Boolean(pending)} onClick={() => setConfirm('')}>Cancel</button>
      </div> : <button className="btn-ghost" disabled={Boolean(pending)} aria-label={'Withdraw ' + r.course.code + ' ' + r.slotType + ' request'} onClick={() => setConfirm(r.id)}>Withdraw request</button>)}
    </article>)}
    </div>
    {data && data.pages > 1 && <nav className="slot-request-pager" aria-label="My request pages">
      <button className="btn-ghost" disabled={data.page === 1 || Boolean(pending)} onClick={() => setPage(data.page - 1)}>Previous</button>
      <span>Page {data.page} of {data.pages}</span>
      <button className="btn-ghost" disabled={data.page === data.pages || Boolean(pending)} onClick={() => setPage(data.page + 1)}>Next</button>
    </nav>}
  </main></div>;
}
