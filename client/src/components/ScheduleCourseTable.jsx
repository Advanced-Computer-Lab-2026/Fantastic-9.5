import { capitalize, timeLabel } from '../utils/scheduleFormat.js';

function groupCell(course, type) {
  const group = course.groups.find((item) => item.type === type);
  if (!group) return '—';
  return <>Group {group.groupNumber}{group.sessions.map((session, index) => <span key={index}>
    {capitalize(session.day)} {timeLabel(session.startMinute)}–{timeLabel(session.endMinute)} · {session.room}</span>)}</>;
}

// #49 printed copy: every registered course with its lecture, tutorial and lab groups.
export function ScheduleCourseTable({ courses, totalCreditHours }) {
  return <table className="schedule-print-table">
    <thead><tr><th>Code</th><th>Course</th><th className="cell-num">CH</th><th>Lecture</th><th>Tutorial</th><th>Lab</th></tr></thead>
    <tbody>{courses.map((course) => <tr key={course.offering}>
      <td>{course.code}</td><td>{course.name}</td><td className="cell-num">{course.creditHours}</td>
      <td>{groupCell(course, 'lecture')}</td><td>{groupCell(course, 'tutorial')}</td><td>{groupCell(course, 'lab')}</td>
    </tr>)}</tbody>
    <tfoot><tr><td colSpan="2">Total credit hours</td><td className="cell-num">{totalCreditHours}</td><td colSpan="3" /></tr></tfoot>
  </table>;
}
