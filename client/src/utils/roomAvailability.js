export function cairoDateTime(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(now);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return { date: [values.year, values.month, values.day].join('-'), time: [values.hour, values.minute].join(':') };
}

export function freeInPeriods(room, day, first, last) {
  return !(room.busy[day] ?? []).some((period) => period >= first && period <= last);
}

export function buildingOf(name) {
  return /^[A-Z]/.exec(name)?.[0] ?? 'Other';
}

export function buildingComparator(a, b) {
  if (a === b) return 0;
  if (a === 'Other') return 1;
  if (b === 'Other') return -1;
  return a.localeCompare(b, 'en', { numeric: true });
}

// Active or next upcoming period for `timeMinutes` (minutes from midnight).
// After the last period ends, wraps to period 1 and flags `dayEnded`.
export function currentPeriodFor(periods, timeMinutes, regularCount = periods.length) {
  if (!periods.length || timeMinutes == null) return { period: 1, isAfterHours: false, dayEnded: false };
  const index = periods.findIndex(([, end]) => timeMinutes < end);
  if (index === -1) return { period: 1, isAfterHours: false, dayEnded: true };
  const period = index + 1;
  return { period, isAfterHours: period > regularCount, dayEnded: false };
}

// Last contiguous free period starting at `fromPeriod`, or null if already busy at `fromPeriod`.
export function freeStreak(room, day, fromPeriod, totalPeriods) {
  if (!freeInPeriods(room, day, fromPeriod, fromPeriod)) return null;
  let until = fromPeriod;
  while (until < totalPeriods && freeInPeriods(room, day, until + 1, until + 1)) {
    until += 1;
  }
  return until;
}

// First period >= `fromPeriod` where the room is free for `span` consecutive periods, or null.
export function nextFreePeriod(room, day, fromPeriod, totalPeriods, span = 1) {
  for (let start = fromPeriod; start + span - 1 <= totalPeriods; start += 1) {
    if (freeInPeriods(room, day, start, start + span - 1)) return start;
  }
  return null;
}

// Weekly and optional per-day free period counts for a room's schedule summary.
export function roomScheduleStats(room, weekDays, totalPeriods, regularCount, selectedDay) {
  const totalRegular = weekDays.length * regularCount;
  let freeRegular = 0;
  let dayFreeRegular = 0;
  for (const day of weekDays) {
    for (let period = 1; period <= regularCount; period += 1) {
      if (freeInPeriods(room, day, period, period)) {
        freeRegular += 1;
        if (day === selectedDay) dayFreeRegular += 1;
      }
    }
  }
  return {
    freeRegular,
    totalRegular,
    totalPeriods,
    dayFreeRegular,
  };
}
