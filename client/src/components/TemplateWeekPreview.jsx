import { WeekCalendar } from './WeekCalendar.jsx';

export function TemplateWeekPreview({ offerings, entries, weekDays, description = 'Review the selected groups before saving your template.' }) {
  const meetings = entries.flatMap((entry) => {
    const offering = offerings.find((item) => item._id === entry.offering);
    if (!offering) return [];
    return offering.requiredSlotTypes.flatMap((type) => {
      const slot = offering.slots.find((item) => item._id === entry[`${type}Slot`]);
      return (slot?.sessions ?? []).map((session, index) => ({
        ...session, code: offering.course.code, name: offering.course.name, type,
        groupNumber: slot.groupNumber, key: `${offering._id}-${slot._id}-${index}`,
      }));
    });
  });
  const clashes = meetings.some((meeting, i) => meetings.slice(i + 1).some((other) =>
    meeting.day === other.day && meeting.startMinute < other.endMinute && other.startMinute < meeting.endMinute));

  return <section className="card template-preview" aria-label="Weekly template preview">
    <h2>Week at a glance</h2>
    <p className="template-muted">{description}</p>
    {clashes && <p className="alert-error" role="alert">Selected groups overlap. Choose different groups before saving.</p>}
    {meetings.length === 0 ? <p className="template-empty">Choose course groups to preview their weekly meetings.</p>
      : <WeekCalendar meetings={meetings} weekDays={weekDays} />}
  </section>;
}
