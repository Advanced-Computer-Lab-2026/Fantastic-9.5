import { useState } from 'react';
import { Navbar } from '../components/Navbar.jsx';
import { BackLink } from '../components/BackLink.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { LoadingState } from '../components/LoadingState.jsx';
import { IconButton } from '../components/IconButton.jsx';
import { SectionTabs } from '../components/SectionTabs.jsx';
import { ConfirmDialog } from '../components/ConfirmDialog.jsx';
import { GroupRequestForm } from '../components/GroupRequestForm.jsx';
import { PastTable, WaitingTable } from '../components/MyWaitlists.jsx';
import { useConfirm } from '../hooks/useConfirm.js';
import { useWaitlists } from '../hooks/useWaitlists.js';
import { entryTitle, formatDateTime, groupLabel, meetingLine, termLabel } from '../utils/waitlistFormat.js';
import './WaitlistsPage.css';

const count = (label, n) => <>{label} <span className="tab-count">{n}</span></>;

export function WaitlistsPage() {
  const { options, mine, error, loading, pending, notice, actionError, reload, join, leave, requestCourse, withdrawRequest } = useWaitlists();
  const { confirm, dialogProps } = useConfirm();
  const [chosenTab, setTab] = useState(null);
  const waiting = mine?.items.filter((entry) => entry.status === 'waiting') ?? [];
  const past = mine?.items.filter((entry) => entry.status !== 'waiting') ?? [];
  // Open on the student's places when they have some (notifications link here), otherwise on the request form.
  const tab = chosenTab ?? (waiting.length ? 'mine' : 'request');

  async function confirmJoin(course, group) {
    const name = groupLabel(group.type, group.groupNumber);
    if (await confirm({ title: `Join ${name} waitlist?`,
      message: `${course.code} · ${meetingLine(group)}. ${group.waiting} waiting. You are enrolled automatically when a seat opens and fits your timetable`
        + `${course.scheduled ? `; it replaces your current ${group.type}` : ''}.`,
      confirmLabel: 'Join waitlist', cancelLabel: 'Cancel' })) await join(course, group);
  }
  async function confirmWithdraw(course) {
    if (await confirm({ title: `Withdraw your ${course.code} request?`,
      message: 'Your Advisor will no longer see it. You can request a group of this course again later.',
      confirmLabel: 'Withdraw request', cancelLabel: 'Keep request', destructive: true })) await withdrawRequest(course);
  }
  async function confirmLeave(entry) {
    if (await confirm({ title: `Leave ${entryTitle(entry)} waitlist?`,
      message: 'You lose your place. Joining again puts you behind everyone waiting then.',
      confirmLabel: 'Leave waitlist', cancelLabel: 'Stay', destructive: true })) await leave(entry);
  }

  const subtitle = options ? `${termLabel(options.term)} · ${options.term.open ? `open until ${formatDateTime(options.term.advisingDeadline)}` : 'closed'}` : undefined;
  const tabs = [
    { id: 'request', label: 'Request a group' },
    { id: 'mine', label: count('My waitlists', waiting.length) },
    { id: 'past', label: count('Past', past.length) },
  ];
  return <div className="page"><Navbar /><main className="page-main">
    <BackLink />
    <PageHeader title="Group waitlists" subtitle={subtitle}
      actions={<IconButton icon="refresh" label="Refresh waitlists" busy={loading} disabled={Boolean(pending)} onClick={reload} />} />
    {notice && <p className="alert-success" role="status">{notice}</p>}
    {actionError && <p className="alert-error" role="alert">{actionError}</p>}
    {loading && !options && <LoadingState label="Loading waitlists…" />}
    {error && <div className="card"><p className="alert-error" role="alert">{error}</p><button type="button" className="btn-ghost" onClick={reload}>Try again</button></div>}
    {options && mine && <>
      <SectionTabs tabs={tabs} active={tab} onChange={setTab} label="Waitlists" />
      {/* The form stays mounted so the chosen course and group survive a reload after joining. */}
      <div hidden={tab !== 'request'}>
        <GroupRequestForm options={options} pending={pending} onJoin={confirmJoin} onRequest={requestCourse} onWithdraw={confirmWithdraw}
          onShowWaitlists={() => setTab('mine')} />
      </div>
      {tab === 'mine' && <WaitingTable items={waiting} pending={pending} onLeave={confirmLeave} onRequest={() => setTab('request')} />}
      {tab === 'past' && <PastTable items={past} />}
    </>}
    <ConfirmDialog {...dialogProps} />
  </main></div>;
}
