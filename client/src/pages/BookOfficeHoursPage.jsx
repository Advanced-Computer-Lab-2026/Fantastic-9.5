import { useState } from 'react';
import { Navbar } from '../components/Navbar.jsx';
import { BackLink } from '../components/BackLink.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { EmptyState } from '../components/EmptyState.jsx';
import { LoadingState } from '../components/LoadingState.jsx';
import { IconButton } from '../components/IconButton.jsx';
import { AdvisorCombobox } from '../components/AdvisorCombobox.jsx';
import { SlotGrid } from '../components/SlotGrid.jsx';
import { BookingPanel } from '../components/BookingPanel.jsx';
import { useOfficeHoursData } from '../hooks/useOfficeHoursData.js';
import { bookSlotApi, listOfficeHourAdvisorsApi, listSlotsApi } from '../api/officeHoursApi.js';
import { formatCampusDay, formatSlotRange, slotState } from '../utils/officeHoursFormat.js';
import './OfficeHoursPage.css';

const SHORT_DAY = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
const isLink = (location) => /^https?:\/\//i.test(location);

// Student: pick an advisor and a day, then a free chip in the time grid, and book it in the side panel (#98).
export function BookOfficeHoursPage() {
  const advisors = useOfficeHoursData(listOfficeHourAdvisorsApi);
  const [advisorId, setAdvisorId] = useState('');
  const [chosenDay, setChosenDay] = useState('');
  const advisor = advisors.data?.find((item) => item.userId === advisorId) ?? null;
  const day = advisor?.days.includes(chosenDay) ? chosenDay : advisor?.days[0] ?? '';
  const slots = useOfficeHoursData(advisorId && day ? (signal) => listSlotsApi(advisorId, day, signal) : null, `${advisorId}:${day}`);

  const [selected, setSelected] = useState(null); // { slot, block }
  const [busy, setBusy] = useState(false);
  const [bookError, setBookError] = useState('');
  const [notice, setNotice] = useState('');
  const [booked, setBooked] = useState(null);

  function reset() { setSelected(null); setBookError(''); setNotice(''); }
  function chooseAdvisor(id) { setAdvisorId(id); setChosenDay(''); reset(); setBooked(null); }
  function chooseDay(item) { setChosenDay(item); reset(); setBooked(null); }
  function chooseSlot(slot, block) { setSelected({ slot, block }); setBookError(''); setNotice(''); setBooked(null); }

  async function book(slot, topic) {
    setBusy(true);
    setBookError('');
    try {
      setBooked(await bookSlotApi(slot.id, topic));
      setSelected(null);
      slots.reload();
      advisors.reload();
    } catch (error) {
      if (error.status === 409) {
        // Someone else took it (or it closed) while the student was typing: refresh the grid and say so.
        setSelected(null);
        setNotice(`${formatSlotRange(slot.startsAt, slot.endsAt)} was just booked by someone else. Choose another free slot.`);
        slots.reload();
      } else {
        setBookError(error.message);
      }
    } finally {
      setBusy(false);
    }
  }

  const blocks = slots.data?.blocks ?? [];
  return <div className="page"><Navbar /><main className="page-main office-hours-page">
    <BackLink />
    <PageHeader title="Book office hours" subtitle="Pick an advisor and a day, then a free slot. Times are Cairo time."
      actions={<IconButton icon="refresh" label="Refresh office hours" busy={advisors.loading || slots.loading}
        onClick={() => { advisors.reload(); slots.reload(); }} />} />

    {advisors.loading && !advisors.data && <LoadingState label="Loading advisors…" />}
    {advisors.error && <div className="card"><p className="alert-error" role="alert">{advisors.error}</p>
      <button type="button" className="btn-ghost" onClick={advisors.reload}>Try again</button></div>}
    {advisors.data?.length === 0 && <EmptyState title="No office hours are open">No advisor has free slots right now. Check again later.</EmptyState>}

    {advisors.data?.length > 0 && <div className="card office-hours-book">
      <div className="office-hours-picker">
        <div className="form-group office-hours-advisor">
          <label className="form-label" htmlFor="office-hours-advisor">Advisor</label>
          <AdvisorCombobox id="office-hours-advisor" advisors={advisors.data} value={advisorId} onSelect={chooseAdvisor} />
        </div>
        {advisor && <div className="office-hours-days" role="group" aria-label="Day">
          {advisor.days.map((item) => <button key={item} type="button" aria-pressed={item === day}
            className={`office-hours-day${item === day ? ' is-active' : ''}`} onClick={() => chooseDay(item)}>
            {SHORT_DAY.format(new Date(`${item}T12:00:00Z`))}</button>)}
        </div>}
      </div>

      {!advisor && <p className="text-muted office-hours-hint">Choose an advisor to see their office hours.</p>}
      {advisor && slots.loading && !slots.data && <LoadingState label="Loading slots…" />}
      {slots.error && <><p className="alert-error" role="alert">{slots.error}</p>
        <button type="button" className="btn-ghost" onClick={slots.reload}>Try again</button></>}
      {notice && <p className="alert-error" role="alert">{notice}</p>}

      {slots.data && <div className="office-hours-book-layout">
        <div className="office-hours-book-days">
          {blocks.length === 0 && <EmptyState title="No office hours this day">Choose another day.</EmptyState>}
          {blocks.map((block) => {
            const stops = block.slots.map((slot) => {
              const state = slotState(slot, slots.loadedAt);
              return { ...slot, state, clickable: state === 'free' };
            });
            const free = stops.filter((stop) => stop.state === 'free').length;
            return <section key={block.id} className="office-hours-day-block" aria-label={`${block.startTime} to ${block.endTime}`}>
              <h2>{formatCampusDay(slots.data.date)} · {block.startTime}–{block.endTime}</h2>
              <p className="office-hours-meta">
                {isLink(block.location) ? <a href={block.location} target="_blank" rel="noreferrer">Meeting link</a> : block.location}
                {' · '}{free} of {stops.length} free</p>
              <SlotGrid stops={stops} selected={selected?.block.id === block.id ? [selected.slot.id] : []}
                label={`${slots.data.advisor.fullName}'s office hours, ${block.startTime} to ${block.endTime}`}
                onStopClick={(slot) => chooseSlot(slot, block)} />
            </section>;
          })}
        </div>
        <BookingPanel key={selected?.slot.id ?? 'none'} slot={selected?.slot ?? null} advisorName={slots.data.advisor.fullName}
          date={slots.data.date} location={selected?.block.location} booked={booked} busy={busy} error={bookError}
          onBook={book} onDismiss={() => setBooked(null)} />
      </div>}
    </div>}
  </main></div>;
}
