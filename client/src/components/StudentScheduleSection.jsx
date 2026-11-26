import { useStudentSchedule } from '../hooks/useStudentSchedule.js';
import { capitalize, dayList, timeLabel, workflowStatusBadges } from '../utils/scheduleFormat.js';
import { EmptyState } from './EmptyState.jsx';
import { IconButton } from './IconButton.jsx';
import { LoadingState } from './LoadingState.jsx';
import { WeekCalendar } from './WeekCalendar.jsx';

const TYPE_SHORT = { lecture: 'Lecture', tutorial: 'Tutorial', lab: 'Lab' };

function groupsLabel(course) {
  return ['lecture', 'tutorial', 'lab'].map((type) => course.groups.find((group) => group.type === type))
    .filter(Boolean).map((group) => `${TYPE_SHORT[group.type]} ${group.groupNumber}`).join(' · ') || '—';
}

function sessionsLabel(course) {
  return course.groups.flatMap((group) => group.sessions.map((session) =>
    `${capitalize(session.day).slice(0, 3)} ${timeLabel(session.startMinute)}`)).join(', ');
}

// #31/#32 for staff, inside the student's page: the week and the registered courses together, so the
// schedule is read where the student is, not behind another page. `actions` sit beside the summary.
export function StudentScheduleSection({ studentId, actions }) {
  const { data, meetings, loading, error, refresh } = useStudentSchedule(studentId);
  if (loading && !data) return <LoadingState label="Loading schedule…" rows={4} />;
  if (error) return <EmptyState title="Couldn't load the schedule"
    action={<button type="button" className="btn-primary" onClick={refresh}>Try again</button>}>{error}</EmptyState>;

  const schedule = data.schedule;
  return <div className="student-schedule">
    <div className="student-schedule-bar">
      <dl className="student-schedule-facts">
        <div><dt>Term</dt><dd>{data.term ? `${capitalize(data.term.season)} ${data.term.academicYear}` : 'No term configured'}</dd></div>
        <div><dt>Status</dt><dd><span className={`badge ${workflowStatusBadges[data.workflowStatus] ?? 'badge-cloud'}`}>{data.workflowStatus}</span></dd></div>
        {schedule && <div><dt>Credit hours</dt><dd>{schedule.totalCreditHours}</dd></div>}
        {schedule && <div><dt>Days off</dt><dd>{dayList(schedule.daysOff)}</dd></div>}
      </dl>
      <div className="student-schedule-actions">
        {actions}
        <IconButton icon="refresh" label="Refresh schedule" busy={loading} onClick={refresh} />
      </div>
    </div>

    {!data.available ? <EmptyState title="No schedule yet">{data.message}</EmptyState> : <>
      {!schedule.processedAt && !schedule.readyForReviewAt && <p className="schedule-note" role="status">
        Draft: the student cannot see this schedule until it is marked ready for review.</p>}
      {!schedule.complete && <p className="alert-error" role="alert">
        This schedule is incomplete: a course offering is missing or a required lecture, tutorial or lab group is not assigned.</p>}
      <section className="card student-schedule-week" aria-label="Weekly schedule">
        {meetings.length === 0 ? <p className="student-muted">This schedule has no class sessions yet.</p>
          : <WeekCalendar meetings={meetings} weekDays={data.weekDays} emptyDayLabel="No classes" markDaysOff />}
      </section>
      <section className="card" aria-labelledby="student-courses-title">
        <div className="student-card-head">
          <h3 id="student-courses-title">Registered courses</h3>
          <span className="student-muted">{schedule.courses.length} courses · {schedule.totalCreditHours} credit hours</span>
        </div>
        <div className="data-table-wrap">
          <table className="data-table">
            <thead><tr><th>Course</th><th>Groups</th><th>Meets</th><th className="cell-num">Credit hours</th></tr></thead>
            <tbody>{schedule.courses.map((course) => <tr key={course.offering}>
              <td data-label="Course"><strong>{course.code}</strong> <span className="student-muted">{course.name}</span></td>
              <td data-label="Groups">{groupsLabel(course)}</td>
              <td data-label="Meets">{sessionsLabel(course) || '—'}</td>
              <td data-label="Credit hours" className="cell-num">{course.creditHours}</td>
            </tr>)}</tbody>
          </table>
        </div>
      </section>
    </>}
  </div>;
}
