import { Icon } from './Icon.jsx';
import { WeekCalendar } from './WeekCalendar.jsx';
import { meetingsClash, templateMeetings } from '../utils/templateSchedule.js';

// "Week at a glance" for a template or a study group. Pass `meetings` (and `clashes`) directly, or
// `offerings` + `entries` to have them worked out here.
export function TemplateWeekPreview({ meetings: given, clashes: givenClashes, offerings, entries, weekDays, step,
  title = 'Week at a glance', description = 'Every chosen group, placed on the week. Overlaps show side by side.' }) {
  const meetings = given ?? templateMeetings(offerings, entries);
  const clashes = givenClashes ?? meetingsClash(meetings);

  return <section className="card template-section template-preview" aria-label="Weekly template preview">
    <div className="template-section-head">
      {step && <span className="template-step" aria-hidden="true">{step}</span>}
      <div>
        <h2>{title}</h2>
        <p className="template-muted">{description}</p>
      </div>
    </div>
    {clashes && <p className="alert-error" role="alert">Some chosen groups meet at the same time. Choose different groups before saving.</p>}
    {meetings.length === 0 ? <p className="template-placeholder"><Icon name="calendar" size={20} />Chosen groups appear here on the week.</p>
      : <WeekCalendar meetings={meetings} weekDays={weekDays} />}
  </section>;
}
