import { WeekCalendar } from './WeekCalendar.jsx';
import { WEEK_DAYS, sessionsLabel } from '../utils/scheduleFormat.js';

const overlaps = (left, right) => left.day === right.day
  && left.startMinute < right.endMinute && right.startMinute < left.endMinute;

export function SlotChangePreview({ comparison, proposed }) {
  const { current, unchanged, course } = comparison;
  const currentLabel = 'Current – removed if approved';
  const proposedLabel = 'Proposed – added if approved';
  const coincident = proposed?.sessions.some(session => current.sessions.some(old => overlaps(session, old)));
  const slotMeetings = (slot, change) => slot.sessions.map((session, index) => ({
    ...session, ...course, key: `${change}-${slot.id}-${index}`, groupNumber: slot.group, change,
    conflict: change === 'proposed' && unchanged.some(other => overlaps(session, other)),
  }));
  const meetings = [...unchanged, ...slotMeetings(current, 'current'), ...(proposed ? slotMeetings(proposed, 'proposed') : [])];

  return <section className="slot-change-preview" aria-label="Weekly slot comparison">
    <h3>Weekly slot preview</h3>
    <p className="form-hint">Unchanged sessions stay visible. The assigned schedule changes only after approval.</p>
    <dl className="slot-preview-legend">
      <div className="slot-current"><dt>{currentLabel}</dt>
        <dd>Group {current.group} · {sessionsLabel(current.sessions)}</dd></div>
      <div className="slot-proposed"><dt>{proposedLabel}</dt>
        <dd>{proposed ? `Group ${proposed.group} · ${sessionsLabel(proposed.sessions)}`
          : comparison.alternatives?.length ? 'Select an alternative to preview its sessions.'
            : 'No other group to preview. Staff choose a replacement if they approve.'}</dd></div>
    </dl>
    <div role="status">
      {proposed?.clashes.length > 0 && <p className="alert-error">Clashes with {proposed.clashes.join(', ')}.</p>}
      {coincident && <p className="form-hint">Current and proposed times overlap. They appear side by side because one would replace the other.</p>}
    </div>
    <WeekCalendar meetings={meetings} weekDays={WEEK_DAYS} scrollLabel="Weekly comparison calendar, scroll to see all days" />
  </section>;
}
