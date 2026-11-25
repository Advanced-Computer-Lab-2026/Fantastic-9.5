import { useState } from 'react';
import { Icon } from './Icon.jsx';
import { termLabel } from '../utils/graduationPlanFormat.js';

const TYPE_LABELS = { core: 'Core', huma: 'GenEd', elective: 'Elective' };

function CourseLine({ course, children }) {
  return (
    <li className="stop-course">
      <div>
        <strong>{course.code}</strong> {course.name}
        <span className="stop-course-meta">
          {course.creditHours} cr{course.type ? ` · ${TYPE_LABELS[course.type] ?? course.type}` : ''}
          {course.failed ? ' · Failed earlier' : ''}
        </span>
      </div>
      {children && <div className="stop-course-actions">{children}</div>}
    </li>
  );
}

// The courses at the active stop of the line. Editable on the Advisor's planner (move, remove, and
// "What fits here?" listing only courses offered that term with prerequisites met and room in the cap);
// read-only for submitted and accepted plans. `fits` is the whatFits list, computed by the caller.
export function StopDetails({ stop, courses, hours, cap, locked, editable, selectedId, fits, onSelect, onRemove, onAdd, onToggleLock }) {
  const [showFits, setShowFits] = useState(false);
  if (!stop) return null;
  const title = termLabel(stop);
  return (
    <section className="stop-details" aria-labelledby="stop-details-title">
      <div className="stop-details-heading">
        <h3 id="stop-details-title">{title}</h3>
        <span className="stop-details-hours">{cap == null ? `${hours} cr` : `${hours} / ${cap} cr`}
          {locked && <span className="stop-locked" title="Locked"><Icon name="lock" size={16} /><span className="visually-hidden">Locked</span></span>}</span>
      </div>

      {courses.length === 0
        ? <p className="planner-muted">{editable ? 'No courses here yet. Select a course and click this stop, or use “What fits here?”.' : 'No courses in this term.'}</p>
        : (
          <ul className="stop-course-list">
            {courses.map((course) => (
              <CourseLine key={course.id} course={course}>
                {editable && !locked && (
                  <>
                    <button type="button" className="btn-ghost btn-sm btn-icon" aria-pressed={selectedId === course.id}
                      aria-label={selectedId === course.id ? `Cancel moving ${course.code}` : `Move ${course.code}`}
                      title={selectedId === course.id ? 'Cancel move' : 'Move to another term'}
                      onClick={() => onSelect(course.id)}><Icon name={selectedId === course.id ? 'close' : 'move'} /></button>
                    <button type="button" className="btn-ghost btn-sm btn-icon" aria-label={`Remove ${course.code} from ${title}`}
                      title="Remove from this term" onClick={() => onRemove(course.id)}><Icon name="trash" /></button>
                  </>
                )}
              </CourseLine>
            ))}
          </ul>
        )}

      {editable && locked && (
        <p className="planner-muted">This stop is locked: its courses stay put, and Suggest plan leaves it alone.{' '}
          <button type="button" className="link-button" onClick={onToggleLock}>Unlock it</button> to change it.</p>
      )}

      {editable && !locked && (
        <div className="stop-fits">
          <button type="button" className="btn-ghost btn-sm" aria-expanded={showFits} onClick={() => setShowFits((open) => !open)}>
            {showFits ? 'Hide what fits' : 'What fits here?'}
          </button>
          {showFits && (fits.length === 0
            ? <p className="planner-muted">Nothing else fits {title}: every unplaced course is either not offered then, waits on a prerequisite, or would pass the {cap}-credit cap.</p>
            : (
              <ul className="stop-course-list stop-fits-list" aria-label={`Courses that fit ${title}`}>
                {fits.map((course) => (
                  <CourseLine key={course.id} course={course}>
                    <button type="button" className="btn-primary btn-sm btn-icon" aria-label={`Add ${course.code} to ${title}`}
                      title="Add to this term" onClick={() => onAdd(course.id)}><Icon name="plus" /></button>
                  </CourseLine>
                ))}
              </ul>
            ))}
        </div>
      )}
    </section>
  );
}
