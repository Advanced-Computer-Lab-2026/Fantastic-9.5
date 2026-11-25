import { Icon } from './Icon.jsx';
import { termLabel } from '../utils/graduationPlanFormat.js';
import { electivesPlaced } from '../utils/planRules.js';

// One dotted seat per elective the student still needs, under the line. An empty seat opens the picker; a filled
// one shows its course and term and can be moved or removed. The meter counts chosen against needed electives
// (the requirement counts courses) and shows their credits.
export function ElectiveSeats({ index, plan, selectedId, editable, onOpenSeat, onSelect, onRemove }) {
  const needed = index.electivesNeeded;
  if (!needed) return <p className="planner-muted elective-seats">This student needs no more electives.</p>;
  const placed = electivesPlaced(index, plan);
  const credits = placed.reduce((sum, course) => sum + course.creditHours, 0);
  const empty = Math.max(needed - placed.length, 0);

  return (
    <section className="elective-seats" aria-label="Elective seats">
      <div className="elective-meter">
        <span id="elective-meter-label">Electives chosen</span>
        <meter min={0} max={needed} value={placed.length} aria-labelledby="elective-meter-label" />
        <strong>{placed.length} / {needed}</strong>
        <span className="planner-muted">{credits} cr{placed.length >= needed ? ' · requirement met, no more electives accepted' : ''}</span>
      </div>
      <ul className="elective-seat-list">
        {placed.map((course) => {
          const stop = index.stopByKey.get(plan.assignments[course.id]);
          const locked = plan.locks.has(stop.key);
          return (
            <li key={course.id} className="elective-seat elective-seat-filled">
              <button type="button" className="elective-seat-main" aria-pressed={selectedId === course.id}
                disabled={!editable || locked} onClick={() => onSelect(course.id)}
                aria-label={`${course.code} in ${termLabel(stop)}${editable && !locked ? ', select to move' : ''}`}>
                <strong>{course.code}</strong><span>{termLabel(stop)}</span>
              </button>
              {editable && !locked && (
                <button type="button" className="elective-seat-remove" aria-label={`Remove ${course.code}`}
                  title="Remove elective" onClick={() => onRemove(course.id)}><Icon name="close" size={16} /></button>
              )}
            </li>
          );
        })}
        {Array.from({ length: empty }, (_, seat) => (
          <li key={`empty-${seat}`} className="elective-seat">
            <button type="button" className="elective-seat-main elective-seat-empty" disabled={!editable} onClick={onOpenSeat}
              aria-label={editable ? 'Empty elective seat: choose a course' : 'Empty elective seat'} title={editable ? 'Choose an elective' : undefined}>
              {editable && <Icon name="plus" size={22} />}<span>Elective</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
