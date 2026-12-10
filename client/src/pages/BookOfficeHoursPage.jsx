import { useState } from 'react';
import { Navbar } from '../components/Navbar.jsx';
import { BackLink } from '../components/BackLink.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { EmptyState } from '../components/EmptyState.jsx';
import { LoadingState } from '../components/LoadingState.jsx';
import { IconButton } from '../components/IconButton.jsx';
import { AdvisorCombobox } from '../components/AdvisorCombobox.jsx';
import { SlotMetroLine } from '../components/SlotMetroLine.jsx';
import { BookSlotModal } from '../components/BookSlotModal.jsx';
import { useOfficeHoursData } from '../hooks/useOfficeHoursData.js';
import { bookSlotApi, bookingInviteUrl, listOfficeHourAdvisorsApi, listSlotsApi } from '../api/officeHoursApi.js';
import { formatCampusDay, formatSlotRange, SLOT_STATES, slotState } from '../utils/officeHoursFormat.js';
import './OfficeHoursPage.css';

const SHORT_DAY = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
const LEGEND = ['free', 'mine', 'booked', 'tutorial', 'locked'];
const isLink = (location) => /^https?:\/\//i.test(location);

// Student: pick an advisor and a day, then book a free stop on the office-hours line (#98).
export function BookOfficeHoursPage() {
  const advisors = useOfficeHoursData(listOfficeHourAdvisorsApi);
  const [advisorId, setAdvisorId] = useState('');
  const [chosenDay, setChosenDay] = useState('');
  const advisor = advisors.data?.find((item) => item.userId === advisorId) ?? null;
  const day = advisor?.days.includes(chosenDay) ? chosenDay : advisor?.days[0] ?? '';

  const slots = useOfficeHoursData(advisorId && day ? (signal) => listSlotsApi(advisorId, day, signal) : null, `${advisorId}:${day}`);

  const [open, setOpen] = useState(null); // { slot, block } being booked
  const [busy, setBusy] = useState(false);
  const [bookError, setBookError] = useState('');
  const [notice, setNotice] = useState('');
  const [booked, setBooked] = useState(null);

  function chooseAdvisor(id) { setAdvisorId(id); setChosenDay(''); setNotice(''); }

  async function book(slot, topic) {
    setBusy(true);
    setBookError('');
    try {
      const result = await bookSlotApi(slot.id, topic);
      setOpen(null);
      setBooked(result);
      setNotice('');
      slots.reload();
      advisors.reload();
    } catch (error) {
      if (error.status === 409) {
        // Someone else took it (or it closed) while the modal was open: refresh the line and say so.
        setOpen(null);
        setNotice(`${formatSlotRange(slot.startsAt, slot.endsAt)} was just booked by someone else. The line is updated: choose another free stop.`);
        slots.reload();
      } else {
        setBookError(error.message);
      }
    } finally {
      setBusy(false);
    }
  }

  return <div className="page"><Navbar /><main className="page-main office-hours-page">
    <BackLink />
    <PageHeader title="Book office hours" subtitle="Pick an advisor and a day, then a free stop on the line. Times are Cairo time."
      actions={<IconButton icon="refresh" label="Refresh office hours" busy={advisors.loading || slots.loading}
        onClick={() => { advisors.reload(); slots.reload(); }} />} />

    {booked && <div className="card card-sage" role="status">
      <h2>Booked</h2>
      <p><strong>{formatSlotRange(booked.startsAt, booked.endsAt)}</strong>, {formatCampusDay(booked.date)} with {booked.advisorName}<br />
        {isLink(booked.location) ? <a href={booked.location} target="_blank" rel="noreferrer">{booked.location}</a> : booked.location}
        {' · '}“{booked.topic}”</p>
      <div className="form-actions">
        <a className="btn-ghost btn-sm" href={bookingInviteUrl(booked.id)} download>Download .ics</a>
        <button type="button" className="link-button" onClick={() => setBooked(null)}>Dismiss</button>
      </div>
    </div>}
    {notice && <p className="alert-error" role="alert">{notice}</p>}

    {advisors.loading && !advisors.data && <LoadingState label="Loading advisors…" />}
    {advisors.error && <div className="card"><p className="alert-error" role="alert">{advisors.error}</p>
      <button type="button" className="btn-ghost" onClick={advisors.reload}>Try again</button></div>}
    {advisors.data?.length === 0 && <EmptyState title="No office hours are open">No advisor has free slots right now. Check again later.</EmptyState>}

    {advisors.data?.length > 0 && <div className="card">
      <div className="office-hours-picker">
        <div className="form-group">
          <label className="form-label" htmlFor="office-hours-advisor">Advisor</label>
          <AdvisorCombobox id="office-hours-advisor" advisors={advisors.data} value={advisorId} onSelect={chooseAdvisor} />
        </div>
        {advisor && <div className="form-group">
          <span className="form-label" id="office-hours-day">Day</span>
          <div className="office-hours-days" role="group" aria-labelledby="office-hours-day">
            {advisor.days.map((item) => <button key={item} type="button" aria-pressed={item === day}
              className={item === day ? 'btn-primary btn-sm' : 'btn-ghost btn-sm'} onClick={() => setChosenDay(item)}>
              {SHORT_DAY.format(new Date(`${item}T12:00:00Z`))}</button>)}
          </div>
        </div>}
      </div>
    </div>}

    {advisor && slots.loading && !slots.data && <LoadingState label="Loading slots…" />}
    {slots.error && <div className="card"><p className="alert-error" role="alert">{slots.error}</p>
      <button type="button" className="btn-ghost" onClick={slots.reload}>Try again</button></div>}
    {slots.data && <>
      <ul className="office-hours-legend" aria-label="Legend">
        {LEGEND.map((state) => <li key={state}>{SLOT_STATES[state].mark || '○'} {SLOT_STATES[state].label}</li>)}
      </ul>
      {slots.data.blocks.length === 0 && <EmptyState title="No office hours this day">Choose another day.</EmptyState>}
      {slots.data.blocks.map((block) => {
        const stops = block.slots.map((slot) => {
          const state = slotState(slot, slots.loadedAt);
          return { ...slot, state, clickable: state === 'free' };
        });
        return <section key={block.id} className="card" aria-label={`${block.startTime} to ${block.endTime}`}>
          <h2>{formatCampusDay(slots.data.date)} · {block.startTime}–{block.endTime}</h2>
          <p className="text-muted">{slots.data.advisor.fullName} · {isLink(block.location)
            ? <a href={block.location} target="_blank" rel="noreferrer">Meeting link</a> : block.location}</p>
          <SlotMetroLine stops={stops} selected={open?.block === block ? [open.slot.id] : []}
            label={`${slots.data.advisor.fullName}'s office hours, ${block.startTime} to ${block.endTime}`}
            onStopClick={(slot) => { setBookError(''); setOpen({ slot, block }); }} />
        </section>;
      })}
    </>}

    <BookSlotModal key={open?.slot.id ?? 'closed'} slot={open?.slot ?? null} block={open?.block} date={slots.data?.date}
      advisorName={slots.data?.advisor.fullName} location={open?.block.location} busy={busy} error={bookError}
      onBook={book} onClose={() => setOpen(null)} />
  </main></div>;
}
