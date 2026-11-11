import { capitalize, sessionsLabel } from '../utils/scheduleFormat.js';

// Courses in an advising draft with their assigned lecture, tutorial and lab groups.
// #72 remove a non-mandatory course, #76/#77 open the group picker, #78 remove a group.
export function AdvisingDraftCourses({ entries, activeCourseId, saving, readOnly = false, onChooseGroups, onRemoveCourse, onRemoveSlot }) {
  if (!entries.length) {
    return <p className="student-muted">No courses are in the draft yet. Select the mandatory courses, then add eligible courses.</p>;
  }
  return <div className="advising-draft-courses">
    {entries.map((course) => {
      const anyAssigned = course.requiredSlotTypes.some((type) => course.slots[type]);
      return <article className={`advising-draft-course${activeCourseId === course.courseId ? ' is-active' : ''}`} key={course.courseId}>
        <header className="advising-draft-course-head">
          <div>
            <strong>{course.code}</strong> <span>{course.name} · {course.creditHours} hours</span>
            {course.mandatory && <span className="badge badge-butter">Mandatory</span>}
          </div>
          {!readOnly && <div className="advising-draft-course-actions">
            <button type="button" className="btn-ghost btn-sm" disabled={saving} onClick={() => onChooseGroups(course)}
              aria-pressed={activeCourseId === course.courseId}>
              {anyAssigned ? 'Change groups' : 'Choose groups'}
            </button>
            {course.removable && <button type="button" className="btn-danger btn-sm" disabled={saving} onClick={() => onRemoveCourse(course)}>
              Remove course
            </button>}
          </div>}
        </header>
        <ul className="advising-draft-slots">
          {course.requiredSlotTypes.length ? course.requiredSlotTypes.map((type) => {
            const slot = course.slots[type];
            return <li key={type}>
              <span className="advising-slot-type">{capitalize(type)}</span>
              {slot ? <>
                <span>Group {slot.groupNumber} · {sessionsLabel(slot.sessions)}</span>
                {!readOnly && <button type="button" className="btn-ghost btn-sm" disabled={saving} onClick={() => onRemoveSlot(course, type)}
                  aria-label={`Remove ${course.code} ${type} group ${slot.groupNumber}`}>Remove group</button>}
              </> : <span className="badge badge-cloud">Not assigned</span>}
            </li>;
          }) : <li className="student-muted">This offering has no groups yet. Ask an Administrator to add them.</li>}
        </ul>
      </article>;
    })}
  </div>;
}
