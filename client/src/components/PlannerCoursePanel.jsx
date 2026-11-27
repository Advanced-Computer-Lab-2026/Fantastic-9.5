import { useId, useState } from 'react';
import { Icon } from './Icon.jsx';
import { seasonsLabel } from '../utils/graduationPlanFormat.js';
import { COURSE_GROUPS } from '../utils/planRules.js';

const matches = (course, text) => !text || `${course.code} ${course.name}`.toLowerCase().includes(text);

// Remaining (unplaced) courses, grouped by requirement and collapsed with a count, never one flat list.
// Selecting a course lights the stops that accept it. Electives also fill through the seats on the line.
export function PlannerCoursePanel({ index, plan, selectedId, electivesFull, onSelect, onOpenPicker }) {
  const [open, setOpen] = useState({});
  const [search, setSearch] = useState('');
  const searchId = useId();
  const text = search.trim().toLowerCase();

  const groups = COURSE_GROUPS.map((group) => {
    const unplaced = index.courses.filter((course) => group.types.includes(course.type) && !plan.assignments[course.id]);
    return { ...group, unplaced, shown: unplaced.filter((course) => matches(course, text)) };
  });

  return (
    <aside className="planner-panel" aria-label="Remaining courses">
      <h3>Remaining courses</h3>
      <label className="visually-hidden" htmlFor={searchId}>Search remaining courses</label>
      <input id={searchId} type="search" className="form-input planner-panel-search" placeholder="Search code or name"
        value={search} onChange={(event) => setSearch(event.target.value)} />

      {groups.map((group) => {
        const expanded = Boolean(text) || Boolean(open[group.id]);
        const listId = `${searchId}-${group.id}`;
        const isElective = group.id === 'elective';
        return (
          <section key={group.id} className="planner-group">
            <button type="button" className="planner-group-toggle" aria-expanded={expanded} aria-controls={listId}
              onClick={() => setOpen((current) => ({ ...current, [group.id]: !current[group.id] }))}>
              <span>{group.label}</span>
              <span className={`badge ${group.unplaced.length ? 'badge-butter' : 'badge-mint'}`}>
                {isElective && electivesFull ? 'Seats full' : `${group.unplaced.length} left`}
              </span>
            </button>
            {expanded && (
              <div id={listId}>
                {isElective && (
                  <p className="planner-muted">
                    {electivesFull ? 'Every elective seat is filled. Remove one from the line to choose another.'
                      : <>Fill the dotted seats on the line, or <button type="button" className="link-button" onClick={onOpenPicker}>open the elective picker</button>.</>}
                  </p>
                )}
                {group.shown.length === 0
                  ? <p className="planner-muted">{group.unplaced.length ? 'No match for this search.' : 'All placed.'}</p>
                  : (
                    <ul className="planner-course-list">
                      {group.shown.map((course) => {
                        const disabled = isElective && electivesFull;
                        return (
                          <li key={course.id}>
                            <button type="button" className="planner-course" aria-pressed={selectedId === course.id}
                              disabled={disabled} onClick={() => onSelect(course.id)}>
                              <span className="planner-course-code">{course.code}
                                {course.failed && <span className="badge badge-coral">Failed</span>}
                                {course.approvedExitExam && <span className="badge badge-mint badge-with-icon" title="Exit exam approved">
                                  <Icon name="check" size={14} />Exit exam</span>}
                              </span>
                              <span>{course.name}</span>
                              <span className="planner-muted">{course.creditHours} cr · {seasonsLabel(course.offeringSeasons)}</span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
              </div>
            )}
          </section>
        );
      })}
    </aside>
  );
}
