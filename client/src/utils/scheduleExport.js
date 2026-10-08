import { capitalize, timeLabel } from './scheduleFormat.js';

function csvCell(value) {
  const text = String(value ?? '');
  return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

// #49: one row per session so the file sorts and filters cleanly in Excel or Sheets.
export function scheduleCsv(student, term, schedule) {
  const rows = [['Course code', 'Course name', 'Credit hours', 'Type', 'Group', 'Day', 'Start', 'End', 'Room']];
  for (const course of schedule.courses) for (const group of course.groups) for (const session of group.sessions) {
    rows.push([course.code, course.name, course.creditHours, capitalize(group.type), group.groupNumber,
      capitalize(session.day), timeLabel(session.startMinute), timeLabel(session.endMinute), session.room]);
  }
  const heading = [[`${student.fullName} (${student.studentId})`], [term ? `${capitalize(term.season)} ${term.academicYear}` : ''],
    [`Total credit hours: ${schedule.totalCreditHours}`], []];
  return [...heading, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n');
}

export function scheduleFileName(student, term) {
  const termPart = term ? `-${term.season}-${term.academicYear.replace('/', '-')}` : '';
  return `schedule-${student.studentId}${termPart}.csv`;
}

// Saves text as a file without a library; the BOM keeps Excel's UTF-8 handling correct.
export function downloadText(fileName, text, type = 'text/csv;charset=utf-8') {
  const url = URL.createObjectURL(new Blob(['﻿', text], { type }));
  const link = Object.assign(document.createElement('a'), { href: url, download: fileName });
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
