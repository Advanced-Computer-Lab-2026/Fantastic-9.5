import { useState } from 'react';
import { Select } from './Select.jsx';
import { Icon } from './Icon.jsx';
import { EmptyState } from './EmptyState.jsx';
import { capitalize } from '../utils/scheduleFormat.js';
import { groupLabel, meetingLine, meetings, ordinal, seatCount } from '../utils/waitlistFormat.js';

const GROUP_TYPES = ['lecture', 'tutorial', 'lab'];
const hasSeat = (group) => !group.full && group.remainingCapacity > 0;
const clashes = (group) => group.clashes ?? [];

// The availability badge: what decides whether this group can be taken right now.
function Availability({ group }) {
  if (clashes(group).length) return <span className="badge badge-coral">Clash</span>;
  if (!hasSeat(group)) return <span className="badge badge-butter">Full</span>;
  return <span className="badge badge-mint">{seatCount(group.remainingCapacity)}</span>;
}

// The secondary cell: the student's own relation to the group first, then queue or seat facts.
function Extra({ group, suggested }) {
  if (group.current) return <span className="badge badge-cloud">Your group</span>;
  if (group.waitlist) return <span className="badge badge-waiting">On waitlist · {group.waitlist.position ? ordinal(group.waitlist.position) : '—'}</span>;
  if (suggested) return <span className="badge group-option-suggested">Suggested</span>;
  if (clashes(group).length) return <span>{hasSeat(group) ? seatCount(group.remainingCapacity) : 'Full'}</span>;
  if (!hasSeat(group)) return <span>{group.waiting} waiting</span>;
  return null;
}

function GroupOption({ group, checked, suggested, disabled, onSelect }) {
  const list = meetings(group);
  const classes = ['group-option', suggested && 'is-suggested', clashes(group).length > 0 && 'is-clash'].filter(Boolean).join(' ');
  return <label className={classes}>
    <input type="radio" name="request-group" value={group.slotId} checked={checked} disabled={disabled} onChange={() => onSelect(group.slotId)} />
    <span className="group-option-name">{groupLabel(group.type, group.groupNumber)}</span>
    <span className="group-option-time">
      {list.length ? list.map((item) => <span key={item.key}><Icon name="clock" size={16} />{item.time}</span>) : <span className="text-muted">No sessions</span>}
    </span>
    <span className="group-option-room">{list.map((item) => <span key={item.key}>{item.room}</span>)}</span>
    <span className="group-option-status"><Availability group={group} /></span>
    <span className="group-option-extra"><Extra group={group} suggested={suggested} /></span>
  </label>;
}

// The final action follows the selected group. A course not yet in the schedule is requested from the
// Advisor (approval enrolls the student, or puts them on the waitlist when the group is full). For a
// scheduled course, a full group offers its waitlist and a group with seats a slot change on My schedule.
function RequestAction({ course, group, open, pending, onJoin, onRequest, onWithdraw, onShowWaitlists }) {
  const [note, setNote] = useState('');
  if (!group) return <button type="button" className="btn-primary" disabled>Choose a group</button>;
  const name = groupLabel(group.type, group.groupNumber);
  if (group.waitlist) {
    return <div className="group-request-action">
      <button type="button" className="btn-ghost" onClick={onShowWaitlists}>View my waitlists</button>
      <span className="form-hint">You are {group.waitlist.position ? ordinal(group.waitlist.position) : 'waiting'} in line for {name}.</span>
    </div>;
  }
  if (!course.scheduled) {
    if (course.request) {
      const requested = course.groups.find((item) => item.slotId === course.request.slotId);
      const requestedName = requested ? groupLabel(requested.type, requested.groupNumber) : 'a group';
      return <div className="group-request-action">
        <button type="button" className="btn-ghost" disabled={Boolean(pending)} onClick={() => onWithdraw(course)}>
          {pending === course.request.id ? 'Withdrawing…' : 'Withdraw request'}</button>
        <span className="form-hint">{course.request.slotId === group.slotId
          ? 'Waiting for your Advisor’s decision.'
          : `You already requested ${requestedName} of ${course.code}. Withdraw it to ask for another group.`}</span>
      </div>;
    }
    return <div className="group-request-action">
      <input className="form-input" value={note} maxLength={500} placeholder="Note to your Advisor (optional)"
        aria-label="Note to your Advisor" disabled={!open} onChange={(event) => setNote(event.target.value)} />
      <button type="button" className="btn-primary" disabled={!open || Boolean(pending)} onClick={() => onRequest(course, group, note.trim())}>
        {pending === group.slotId ? 'Sending…' : 'Request from Advisor'}</button>
      <span className="form-hint">{!open ? 'Requests are closed for this term'
        : hasSeat(group) ? `If approved, ${name} is added to your schedule.` : `${name} is full: if approved, you join its waitlist.`}</span>
    </div>;
  }
  if (!hasSeat(group)) {
    return <div className="group-request-action">
      <button type="button" className="btn-primary" disabled={!open || Boolean(pending)} onClick={() => onJoin(course, group)}>
        {pending === group.slotId ? 'Joining…' : `Join ${name} waitlist`}</button>
      <span className="form-hint">{open ? 'Position shown after joining' : 'Waitlists are closed for this term'}</span>
    </div>;
  }
  return <div className="group-request-action">
    <a className="btn-primary" href="#schedule">Request slot change</a>
    <span className="form-hint">Opens My schedule</span>
  </div>;
}

export function GroupRequestForm({ options, pending, onJoin, onRequest, onWithdraw, onShowWaitlists }) {
  const [offeringId, setOfferingId] = useState('');
  const [type, setType] = useState('');
  const [slotId, setSlotId] = useState('');
  const { courses, credits, term } = options;
  const course = courses.find((item) => item.offeringId === offeringId) ?? null;
  const types = GROUP_TYPES.filter((item) => course?.groups.some((group) => group.type === item));
  const activeType = types.includes(type) ? type : types[0] ?? '';
  const groups = course?.groups.filter((group) => group.type === activeType) ?? [];
  const selected = groups.find((group) => group.slotId === slotId) ?? null;
  // A full selection gets one alternative: a group of the same course and type with a seat, no clash, not already theirs.
  const suggestion = selected && !hasSeat(selected)
    ? groups.find((group) => group !== selected && hasSeat(group) && !clashes(group).length && !group.current) ?? null : null;

  if (!courses.length) {
    return <EmptyState title="No courses are offered to you this term">Courses appear here once they are published for your major and semester.</EmptyState>;
  }

  function chooseCourse(value) { setOfferingId(value); setType(''); setSlotId(''); }
  function chooseType(value) { setType(value); setSlotId(''); }
  // The suggestion button disappears once chosen, so focus moves to the newly selected row.
  function selectSuggestion(id) {
    setSlotId(id);
    requestAnimationFrame(() => document.querySelector(`input[name="request-group"][value="${id}"]`)?.focus());
  }

  return <>
  {credits && <div className="group-request-credits">
    <span className={`badge badge-with-icon ${credits.scheduled <= credits.limit ? 'badge-mint' : 'badge-coral'}`}>
      <Icon name="check" size={14} />{credits.scheduled} / {credits.limit} credit hours</span>
  </div>}
  <section className="card group-request" aria-label="Request a group">
    <div className="form-group">
      <Select value={offeringId} onChange={chooseCourse} placeholder="Choose a course" aria-label="Course"
        options={courses.map((item) => ({ value: item.offeringId, label: `${item.code} · ${item.name}`,
          description: `${item.creditHours} credit hours${item.scheduled ? ' · in your schedule' : item.request ? ' · requested' : ''}` }))} />
    </div>

    {course && <>
      <div className="segmented" role="radiogroup" aria-label="Group type">
        {GROUP_TYPES.map((item) => {
          const available = types.includes(item);
          return <label key={item} className={`segment${available ? '' : ' is-disabled'}`}>
            <input type="radio" className="visually-hidden" name="request-type" value={item} disabled={!available}
              checked={activeType === item} onChange={() => chooseType(item)} />
            {capitalize(item)}
          </label>;
        })}
      </div>

      <fieldset className="group-request-groups">
        <legend><h2>Choose a {activeType}</h2></legend>
        <div className="group-options">
          {groups.map((group) => <GroupOption key={group.slotId} group={group} checked={selected?.slotId === group.slotId}
            suggested={suggestion?.slotId === group.slotId} disabled={group.current} onSelect={setSlotId} />)}
        </div>
      </fieldset>

      {selected && clashes(selected).length > 0 && <p className="group-request-note is-clash" role="status">
        <Icon name="alert" size={18} />Clashes with {clashes(selected).join(', ')}</p>}
      {suggestion && <div className="group-request-note is-suggestion" role="status">
        <span><strong>{groupLabel(suggestion.type, suggestion.groupNumber)} has {seatCount(suggestion.remainingCapacity)}</strong>
          <span className="text-muted"> · {meetingLine(suggestion)}</span></span>
        <button type="button" className="btn-ghost btn-sm" onClick={() => selectSuggestion(suggestion.slotId)}>
          Select {groupLabel(suggestion.type, suggestion.groupNumber)}</button>
      </div>}
    </>}

    {!term.open && <p className="alert-error" role="alert">The advising deadline has passed, so waitlists are closed.</p>}
    {course && <div className="group-request-footer">
      <button type="button" className="link-button" disabled={!slotId} onClick={() => setSlotId('')}>Cancel</button>
      <RequestAction key={`${course.offeringId}:${selected?.slotId ?? ''}`} course={course} group={selected} open={term.open} pending={pending}
        onJoin={onJoin} onRequest={onRequest} onWithdraw={onWithdraw} onShowWaitlists={onShowWaitlists} />
    </div>}
  </section>
  </>;
}
