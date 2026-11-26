import { capitalize, timeLabel } from '../utils/scheduleFormat.js';
import { CourseTypeBadge } from './CourseTypeBadge.jsx';

// #33: one registered course with its assigned lecture, tutorial and lab groups.
export function CourseDetailsCard({ course, onClose }) {
  return <section className="card template-details course-details" aria-label={`${course.code} details`}>
    <div className="template-section-heading">
      <div>
        <span className="course-details-meta"><CourseTypeBadge type={course.type} /><span className="data-label">{course.creditHours} credit hours</span></span>
        <h2>{course.code}</h2>
        <p className="template-muted">{course.name}</p>
      </div>
      <button type="button" className="btn-ghost" onClick={onClose}>Close details</button>
    </div>
    <p className="template-muted">Instructors: {course.instructors.length ? course.instructors.join(', ') : 'Not announced yet'}</p>
    <div className="course-groups">
      {course.groups.length === 0 ? <p className="template-empty">No lecture, tutorial or lab group is assigned for this course yet.</p>
        : course.groups.map((group) => <div className="course-group" key={group.type}>
          <h3>{capitalize(group.type)} · Group {group.groupNumber}</h3>
          <ul>{group.sessions.map((session, index) => <li key={index}>
            <span>{capitalize(session.day)}</span>
            <span>{timeLabel(session.startMinute)}–{timeLabel(session.endMinute)}</span>
            <span>Room {session.room}</span>
          </li>)}</ul>
        </div>)}
    </div>
  </section>;
}
