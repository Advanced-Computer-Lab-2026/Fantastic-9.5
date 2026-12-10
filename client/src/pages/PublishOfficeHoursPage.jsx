import { useState } from 'react';
import { Navbar } from '../components/Navbar.jsx';
import { BackLink } from '../components/BackLink.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { EmptyState } from '../components/EmptyState.jsx';
import { LoadingState } from '../components/LoadingState.jsx';
import { IconButton } from '../components/IconButton.jsx';
import { ConfirmDialog } from '../components/ConfirmDialog.jsx';
import { SectionTabs } from '../components/SectionTabs.jsx';
import { MyBookings } from '../components/MyBookings.jsx';
import { PublishOfficeHoursForm } from '../components/PublishOfficeHoursForm.jsx';
import { OfficeHourBlockCard } from '../components/OfficeHourBlockCard.jsx';
import { useConfirm } from '../hooks/useConfirm.js';
import { useOfficeHoursData } from '../hooks/useOfficeHoursData.js';
import { deleteBlockApi, listMyBlocksApi, publishBlockApi, setSlotBlockApi } from '../api/officeHoursApi.js';
import { formatCampusDay } from '../utils/officeHoursFormat.js';
import './OfficeHoursPage.css';

// Advisor office hours (#98), one page with two tabs: My schedule (publish days, block slots, delete) and
// Bookings (students who booked, cancel, .ics). `initialTab` is 'schedule' or 'bookings'.
export function PublishOfficeHoursPage({ initialTab = 'schedule' }) {
  const [tab, setTab] = useState(initialTab);
  const { data: blocks, loadedAt, error, loading, reload } = useOfficeHoursData(listMyBlocksApi);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [actionError, setActionError] = useState('');
  const { confirm, dialogProps } = useConfirm();

  // Runs one change, shows its outcome, reloads the list and resolves to whether it worked.
  async function act(work, success) {
    setBusy(true);
    setNotice('');
    setActionError('');
    try {
      await work();
      setNotice(success);
      return true;
    } catch (e) {
      setActionError(e.message);
      return false;
    } finally {
      setBusy(false);
      reload();
    }
  }

  const publish = (body) => act(() => publishBlockApi(body), `Published office hours on ${formatCampusDay(body.date)}.`);
  const setStatus = (slotId, change) => act(() => setSlotBlockApi(slotId, change),
    change.status === 'free' ? 'Slots are free to book.' : 'Slots are blocked.');
  async function remove(block) {
    if (!(await confirm({ title: 'Delete these office hours?', message: `${formatCampusDay(block.date)}, ${block.startTime}–${block.endTime}. Students can no longer book them.`,
      confirmLabel: 'Delete', cancelLabel: 'Keep', destructive: true }))) return;
    await act(() => deleteBlockApi(block.id), 'Office hours deleted.');
  }

  return <div className="page"><Navbar /><main className="page-main office-hours-page">
    <BackLink />
    <PageHeader title="Office hours" subtitle="Publish time slots students can book and see who booked them. Times are Cairo time."
      actions={tab === 'schedule' && <IconButton icon="refresh" label="Refresh office hours" busy={loading} disabled={busy} onClick={reload} />} />
    <SectionTabs label="Office hours" active={tab} onChange={(next) => {
      setTab(next);
      // Back to the schedule after a cancel: show the freed slot.
      if (next === 'schedule') reload();
    }} tabs={[{ id: 'schedule', label: 'My schedule' }, { id: 'bookings', label: 'Bookings' }]} />

    {tab === 'bookings' && <MyBookings role="advisor" />}
    {tab === 'schedule' && <>
      {notice && <p className="alert-success" role="status">{notice}</p>}
      {actionError && <p className="alert-error" role="alert">{actionError}</p>}
      <PublishOfficeHoursForm busy={busy} onPublish={publish} />
      {loading && !blocks && <LoadingState label="Loading your office hours…" />}
      {error && <div className="card"><p className="alert-error" role="alert">{error}</p>
        <button type="button" className="btn-ghost" onClick={reload}>Try again</button></div>}
      {blocks?.length === 0 && <EmptyState title="No upcoming office hours">Publish a day above and students can start booking.</EmptyState>}
      {blocks?.map((block) => <OfficeHourBlockCard key={block.id} block={block} now={loadedAt} busy={busy} onSetStatus={setStatus} onDelete={remove} />)}
    </>}
    <ConfirmDialog {...dialogProps} />
  </main></div>;
}
