export function cairoDateTime(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(now);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return { date: [values.year, values.month, values.day].join('-'), time: [values.hour, values.minute].join(':') };
}

export function freeInPeriods(room, day, first, last) {
  return !(room.busy[day] ?? []).some(period => period >= first && period <= last);
}

export function buildingOf(name) {
  return /^[A-Z]/.exec(name)?.[0] ?? 'Other';
}
