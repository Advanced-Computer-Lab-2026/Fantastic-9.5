import { useState } from 'react';
import { Navbar } from '../components/Navbar.jsx';
import { BackLink } from '../components/BackLink.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { EmptyState } from '../components/EmptyState.jsx';
import { LoadingState } from '../components/LoadingState.jsx';
import { IconButton } from '../components/IconButton.jsx';
import { AdvisorList } from '../components/AdvisorList.jsx';
import { SlotGrid } from '../components/SlotGrid.jsx';
import { BookingDone, BookingForm } from '../components/BookingForm.jsx';
import { SectionTabs } from '../components/SectionTabs.jsx';
import { MyBookings } from '../components/MyBookings.jsx';
import { useOfficeHoursData } from '../hooks/useOfficeHoursData.js';
import { bookSlotApi, listOfficeHourAdvisorsApi, listSlotsApi } from '../api/officeHoursApi.js';
import { listMyBookings } from '../api/officeHoursBookingsApi.js';
import { formatBookingWhen, formatCampusDay, formatSlotRange, OFFICE_HOURS_LIMITS, slotState } from '../utils/officeHoursFormat.js';
import './OfficeHoursPage.css';

const SHORT_DAY = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
const isLink = (location) => /^https?:\/\//i.test(location);

// Student office hours (#98), one page with two tabs: Book a slot (advisor, day, grid, booking form) and
// My bookings (upcoming and past, cancel, .ics). `initialTab` is 'book' or 'mine'.
export function BookOfficeHoursPage({ initialTab = 'book' }) {
  const [tab, setTab] = useState(initialTab);
  const [bookingsVersion, setBookingsVersion] = useState(0);
  const advisors = useOfficeHoursData(listOfficeHourAdvisorsApi);
  const [pickedId, setPickedId] = useState('');
  // Until the student picks one, show the advisor with the soonest free slot (the list is sorted that way).
  const advisorId = pickedId || advisors.data?.[0]?.userId || '';
  // The card as it was when chosen: keeps the grid and the confirmation on screen after the student books the
  // advisor's last free slot and the advisor drops out of the list.
  const [chosenCard, setChosenCard] = useState(null);
  const [chosenDay, setChosenDay] = useState('');
  const advisor = advisors.data?.find((item) => item.userId === advisorId) ?? (chosenCard?.userId === advisorId ? chosenCard : null);
  const day = advisor?.days.includes(chosenDay) ? chosenDay : advisor?.days[0] ?? '';
  const slots = useOfficeHoursData(advisorId && day ? (signal) => listSlotsApi(advisorId, day, signal) : null, `${advisorId}:${day}`);
  // The student's own bookings, for the booking limits below.
  const mine = useOfficeHoursData(listMyBookings, `mine:${bookingsVersion}`);

  const [selected, setSelected] = useState(null); // { slot, block }
  const [busy, setBusy] = useState(false);
  const [bookError, setBookError] = useState('');
  const [notice, setNotice] = useState('');
  const [booked, setBooked] = useState(null);

  function reset() { setSelected(null); setBookError(''); setNotice(''); }
  function chooseAdvisor(id) {
    setPickedId(id); setChosenCard(advisors.data?.find((item) => item.userId === id) ?? null);
    setChosenDay(''); reset(); setBooked(null);
  }
  function chooseDay(item) { setChosenDay(item); reset(); setBooked(null); }
  function chooseSlot(slot, block) { setSelected({ slot, block }); setBookError(''); setNotice(''); setBooked(null); }

  async function book(slot, topic) {
    setBusy(true);
    setBookError('');
    try {
      setBooked(await bookSlotApi(slot.id, topic));
      setBookingsVersion((n) => n + 1);
      setSelected(null);
      slots.reload();
      advisors.reload();
    } catch (error) {
      if (error.status === 409) {
        // The slot was taken or closed meanwhile, or clashes with the student's own booking: refresh and say why.
        setSelected(null);
        setNotice(`${formatSlotRange(slot.startsAt, slot.endsAt)}: ${error.message}`);
        slots.reload();
        mine.reload();
      } else {
        setBookError(error.message);
      }
    } finally {
      setBusy(false);
    }
  }

  // The student's bookings that have not ended, for the limits: no two at once, OFFICE_HOURS_LIMITS.perAdvisor with
  // one advisor and OFFICE_HOURS_LIMITS.upcoming in all. The server enforces them; the page explains them up front.
  const held = mine.data ? [...mine.data.upcoming, ...mine.data.past].filter((item) => Date.parse(item.endsAt) > mine.loadedAt) : [];
  const withAdvisor = held.filter((item) => item.advisorId === advisorId);
  const limit = withAdvisor.length >= OFFICE_HOURS_LIMITS.perAdvisor
    ? (OFFICE_HOURS_LIMITS.perAdvisor === 1
      ? `You have a booking with ${advisor?.fullName ?? 'this advisor'} on ${formatBookingWhen(withAdvisor[0])}. Cancel it in My bookings to choose another time.`
      : `You have ${withAdvisor.length} upcoming bookings with ${advisor?.fullName ?? 'this advisor'}, the most you can hold. Cancel one in My bookings to book another.`)
    : held.length >= OFFICE_HOURS_LIMITS.upcoming
      ? `You have ${held.length} upcoming bookings, the most you can hold. Cancel one in My bookings to book another.`
      : '';
  const clashes = (slot) => held.some((item) => Date.parse(item.startsAt) < Date.parse(slot.endsAt) && Date.parse(item.endsAt) > Date.parse(slot.startsAt));

  const blocks = slots.data?.blocks ?? [];
  return <div className="page"><Navbar /><main className="page-main office-hours-page">
    <BackLink />
    <PageHeader title="Office hours" subtitle="Book a meeting with an advisor and manage your bookings. Times are Cairo time."
      actions={<IconButton icon="refresh" label="Refresh office hours" busy={advisors.loading || slots.loading}
        onClick={() => { advisors.reload(); slots.reload(); }} />} />

    <SectionTabs label="Office hours" active={tab} onChange={(next) => {
      setTab(next);
      // Back to booking after a cancel: show the freed slot.
      if (next === 'book') { advisors.reload(); slots.reload(); mine.reload(); }
    }} tabs={[{ id: 'book', label: 'Book a slot' }, { id: 'mine', label: 'My bookings' }]} />

    {tab === 'mine' && <MyBookings role="student" version={bookingsVersion} />}
    {tab === 'book' && <>
      {advisors.loading && !advisors.data && <LoadingState label="Loading advisors…" />}
      {advisors.error && <div className="card"><p className="alert-error" role="alert">{advisors.error}</p>
        <button type="button" className="btn-ghost" onClick={advisors.reload}>Try again</button></div>}
      {advisors.data?.length === 0 && !advisor && <EmptyState title="No office hours are open">No advisor has free slots right now. Check again later.</EmptyState>}

      {(advisors.data?.length > 0 || advisor) && <div className="card office-hours-book">
        <AdvisorList advisors={advisors.data ?? []} value={advisorId} onSelect={chooseAdvisor} />

        <div className="office-hours-book-main">
          {booked && <BookingDone booked={booked} onDismiss={() => setBooked(null)} onShowBookings={() => setTab('mine')} />}
          {notice && <p className="alert-error" role="alert">{notice}</p>}
          {limit && !booked && <div className="office-hours-limit" role="status"><p>{limit}</p>
            <button type="button" className="btn-ghost btn-sm" onClick={() => setTab('mine')}>My bookings</button></div>}
          {advisor && <div className="office-hours-days" role="group" aria-label={`${advisor.fullName}'s days`}>
            {advisor.days.map((item) => <button key={item} type="button" aria-pressed={item === day}
              className={`office-hours-day${item === day ? ' is-active' : ''}`} onClick={() => chooseDay(item)}>
              {SHORT_DAY.format(new Date(`${item}T12:00:00Z`))}</button>)}
          </div>}
          {advisor && slots.loading && !slots.data && <LoadingState label="Loading slots…" />}
          {slots.error && <div><p className="alert-error" role="alert">{slots.error}</p>
            <button type="button" className="btn-ghost" onClick={slots.reload}>Try again</button></div>}
          {slots.data && blocks.length === 0 && <EmptyState title="No office hours this day">Choose another day.</EmptyState>}
          {slots.data && blocks.map((block) => {
            const stops = block.slots.map((slot) => {
              const base = slotState(slot, slots.loadedAt);
              const state = base === 'free' && clashes(slot) ? 'clash' : base;
              // A clash is a free slot at the time of one of the student's own bookings with another advisor.
              return { ...slot, state, clickable: state === 'free' && !limit };
            });
            const free = stops.filter((stop) => stop.state === 'free').length;
            const chosen = selected?.block.id === block.id ? selected.slot : null;
            return <section key={block.id} className="office-hours-day-block" aria-label={`${block.startTime} to ${block.endTime}`}>
              <div className="office-hours-day-head">
                <h2>{formatCampusDay(slots.data.date)} · {block.startTime}–{block.endTime}</h2>
                <p className="office-hours-meta">
                  {isLink(block.location) ? <a href={block.location} target="_blank" rel="noreferrer">Meeting link</a> : block.location}
                  {' · '}{free} of {stops.length} free</p>
              </div>
              <SlotGrid stops={stops} selected={chosen ? [chosen.id] : []}
                label={`${slots.data.advisor.fullName}'s office hours, ${block.startTime} to ${block.endTime}`}
                onStopClick={(slot) => chooseSlot(slot, block)} />
              {chosen && <BookingForm key={chosen.id} slot={chosen} advisorName={slots.data.advisor.fullName}
                date={slots.data.date} location={block.location} busy={busy} error={bookError}
                onBook={book} onCancel={() => setSelected(null)} />}
              {!chosen && free > 0 && !limit && <p className="form-hint office-hours-tip">Choose a free time to book it.</p>}
            </section>;
          })}
        </div>
      </div>}
    </>}
  </main></div>;
}
