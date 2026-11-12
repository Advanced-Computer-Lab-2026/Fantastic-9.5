import { seasonsLabel, termKey, termLabel } from '../utils/graduationPlanFormat.js';

// One row per course with a term picker. Only terms whose season offers the course are listed.
export function GraduationPlanCourseTable({ courses, terms, assignments, onAssign, emptyLabel, emptyMessage, label, disabled }) {
  if (!courses.length) return <p className="plan-muted">{emptyMessage}</p>;
  return <div className="plan-table-scroll" tabIndex={0} role="region" aria-label={`${label} table`}>
    <table className="plan-table">
      <thead><tr><th scope="col">Course</th><th scope="col">Credit hours</th><th scope="col">Prerequisites</th>
        <th scope="col">Offered</th><th scope="col">Planned term</th></tr></thead>
      <tbody>{courses.map((course) => {
        const options = terms.filter((term) => course.offeringSeasons.includes(term.season));
        const selectId = `plan-term-${course.id}`;
        return <tr key={course.id}>
          <td><strong>{course.code}</strong><span>{course.name}</span>
            {course.failed && <span className="badge badge-butter plan-badge">Failed</span>}
            {course.approvedExitExam && <span className="badge badge-mint plan-badge">Exit exam approved</span>}
          </td>
          <td className="plan-number" data-label="Credit hours">{course.creditHours}</td>
          <td data-label="Prerequisites">{course.prerequisites.length
            ? course.prerequisites.map((item) => <span key={item.id} className={item.completed ? 'plan-done' : ''}>
              {item.code}{item.completed ? ' · done' : ''}</span>)
            : 'None'}</td>
          <td data-label="Offered">{seasonsLabel(course.offeringSeasons)}</td>
          <td data-label="Planned term">
            <label className="plan-sr-only" htmlFor={selectId}>Planned term for {course.code}</label>
            <select id={selectId} className="form-input plan-select" value={assignments[course.id] ?? ''} disabled={disabled}
              onChange={(event) => onAssign(course.id, event.target.value)}>
              <option value="">{course.approvedExitExam ? 'Replace with exit exam' : emptyLabel}</option>
              {options.map((term) => <option key={termKey(term)} value={termKey(term)}>{termLabel(term)}</option>)}
            </select>
          </td>
        </tr>;
      })}</tbody>
    </table>
  </div>;
}
