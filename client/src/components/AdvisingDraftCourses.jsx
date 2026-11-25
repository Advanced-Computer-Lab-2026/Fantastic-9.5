import { capitalize, sessionsLabel } from '../utils/scheduleFormat.js';

const isComplete = (course) => course.requiredSlotTypes.length > 0 && course.requiredSlotTypes.every((type) => course.slots[type]);

// Courses in an advising draft with their assigned lecture, tutorial and lab groups.
// #76/#77 open the group picker (rendered inside the course's card via `renderPicker`), #78 remove a group.
export function AdvisingDraftCourses({ entries, activeCourseId, saving, readOnly = false, onChooseGroups, onRemoveSlot, renderPicker }) {
  if (!entries.length) return <p className="student-muted">No courses in this schedule.</p>;
  return <div className="advising-draft-courses">
    {entries.map((course) => {
      const complete = isComplete(course);
      const anyAssigned = course.requiredSlotTypes.some((type) => course.slots[type]);
      const active = activeCourseId === course.courseId;
      return <article className={`advising-draft-course${active ? ' is-active' : ''}`} key={course.courseId}>
        <header className="advising-draft-course-head">
          <div className="advising-course-title">
            <strong>{course.code}</strong>
            <span>{course.name}</span>
            <span className={`badge ${complete ? 'badge-mint' : 'badge-butter'}`}>{complete ? 'Groups assigned' : 'Needs groups'}</span>
          </div>
          {!readOnly && !active && <button type="button" className={complete ? 'btn-ghost btn-sm' : 'btn-primary btn-sm'}
            disabled={saving || !course.requiredSlotTypes.length} onClick={() => onChooseGroups(course)}>
            {anyAssigned ? 'Change groups' : 'Choose groups'}
          </button>}
        </header>
        {!active && <ul className="advising-draft-slots">
          {course.requiredSlotTypes.length ? course.requiredSlotTypes.map((type) => {
            const slot = course.slots[type];
            return <li key={type}>
              <span className="advising-slot-type">{capitalize(type)}</span>
              {slot ? <>
                <span>Group {slot.groupNumber} · {sessionsLabel(slot.sessions)}</span>
                {!readOnly && <button type="button" className="link-button advising-slot-remove" disabled={saving} onClick={() => onRemoveSlot(course, type)}
                  aria-label={`Remove ${course.code} ${type} group ${slot.groupNumber}`}>Remove</button>}
              </> : <span className="student-muted">Not assigned</span>}
            </li>;
          }) : <li className="student-muted">No groups exist for this offering yet.</li>}
        </ul>}
        {active && renderPicker?.(course)}
      </article>;
    })}
  </div>;
}
