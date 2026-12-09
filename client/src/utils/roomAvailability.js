// Return the earliest full-length opening at or after the requested start.
export function nextOpening(openings, start, duration) {
  for (const window of openings) {
    const from = Math.max(window.startMinute, start);
    if (from + duration <= window.endMinute) return { from, until: window.endMinute };
  }
  return null;
}

export function cairoDateTime(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(now);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return { date: [values.year, values.month, values.day].join('-'), time: [values.hour, values.minute].join(':') };
}
