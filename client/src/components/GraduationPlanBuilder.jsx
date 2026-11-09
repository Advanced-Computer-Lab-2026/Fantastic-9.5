import { GraduationPlanCourseTable } from './GraduationPlanCourseTable.jsx';
import { GraduationPlanSummary } from './GraduationPlanSummary.jsx';

// The content of one builder tab while creating (#103), editing (#104) or saving an unfinished
// plan (#106): the per-term summary, the remaining-course table or the electives table.
export function GraduationPlanBuilder({
  tab, options, assignments, onAssign, onClear, onStart, totals, unassignedCount, electivesPlanned, saving, editing,
}) {
  const hasAssignments = Object.keys(assignments).length > 0;
  if (tab === 'remaining') {
    return <section className="card plan-section" aria-labelledby="required-heading">
      <div className="plan-section-heading"><h2 id="required-heading">Remaining courses</h2>
        <span>{options.requiredCourses.length} courses</span></div>
      <p className="plan-muted">Prerequisites must be passed, in progress, or planned in an earlier term. A failed
        course with an approved exit exam may be left out.</p>
      <GraduationPlanCourseTable label="Remaining courses" courses={options.requiredCourses} terms={options.terms}
        assignments={assignments} onAssign={onAssign} emptyLabel="Not assigned" disabled={saving}
        emptyMessage="Every course in this major is passed or in progress." />
    </section>;
  }

  if (tab === 'electives') {
    return <section className="card plan-section" aria-labelledby="electives-heading">
      <div className="plan-section-heading"><h2 id="electives-heading">Electives</h2>
        <span>Choose {options.electivesNeeded}</span></div>
      <GraduationPlanCourseTable label="Electives" courses={options.electiveOptions} terms={options.terms}
        assignments={assignments} onAssign={onAssign} emptyLabel="Not taking" disabled={saving}
        emptyMessage="No electives remain in this major's catalogue." />
    </section>;
  }

  return <>
    {editing && <p className="plan-notice plan-alert" role="status">
      Editing your draft. Changes are saved only when you choose Save changes.</p>}
    <GraduationPlanSummary totals={totals} unassignedCount={unassignedCount}
      electivesPlanned={electivesPlanned} electivesNeeded={options.electivesNeeded} />
    <p className="plan-muted plan-privacy">You can save an unfinished plan and finish it later. Drafts are private: the
      Coordinator, the student and other Advisors cannot see them until the plan is submitted.</p>
    <div className="plan-actions">
      {hasAssignments
        ? <button type="button" className="btn-ghost" disabled={saving} onClick={onClear}>Clear assignments</button>
        : <button type="button" className="btn-primary" onClick={onStart}>Start assigning courses</button>}
    </div>
  </>;
}
