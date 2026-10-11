const DAY_LABELS = {
  saturday: 'Saturday', sunday: 'Sunday', monday: 'Monday', tuesday: 'Tuesday', wednesday: 'Wednesday', thursday: 'Thursday',
};

export function formatMinute(minutes) {
  if (!Number.isFinite(minutes)) return '';
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

// Turns one stored preference item into a sentence for advisors and coordinators.
export function describePreference(item) {
  const day = DAY_LABELS[item.day] ?? '';
  const range = `${formatMinute(item.startMinute)} – ${formatMinute(item.endMinute)}`;
  switch (item.kind) {
    case 'preferredDay': return `Preferred day: ${day}`;
    case 'avoidedDay': return `Avoided day: ${day}`;
    case 'dayOff': return `Desired day off: ${day}`;
    case 'preferredTimeRange': return `Preferred time: ${day ? `${day} ` : ''}${range}`;
    case 'avoidedTimeRange': return `Avoided time: ${day ? `${day} ` : ''}${range}`;
    case 'preferredGroup': {
      const course = item.course?.code ? `${item.course.code} — ${item.course.name}` : 'Course';
      return `Preferred group: ${course}, group ${item.groupNumber}`;
    }
    default: return item.kind;
  }
}
