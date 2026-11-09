import { GraduationPlanCourseTable } from './GraduationPlanCourseTable.jsx';
import { GraduationPlanSummary } from './GraduationPlanSummary.jsx';
import { termTotals } from '../utils/graduationPlanFormat.js';

// The course-to-term form used to create a plan (#103), edit a draft (#104) and save it unfinished (#106).
export function GraduationPlanBuilder({
  options, assignments, onAssign, onClear, onSubmit, onCancel, onReload, saving, saveError, editing,
}) {
  const allCourses = [...options.requiredCourses, ...options.electiveOptions];
  const unassignedCount = options.requiredCourses.filter((course) => !assignments[course.id] && !course.approvedExitExam).length;
  const electivesPlanned = options.electiveOptions.filter((course) => assignments[course.id]).length;
  const hasAssignments = Object.keys(assignments).length > 0;

  return <form onSubmit={onSubmit} noValidate>
    {editing && <p className="plan-notice plan-alert" role="status">
      Editing your draft. Changes are saved only when you choose Save changes.</p>}

    <section className="card plan-section" aria-labelledby="required-heading">
      <div className="plan-section-heading"><h2 id="required-heading">Remaining courses</h2>
        <span>{options.requiredCourses.length} courses</span></div>
      <p className="plan-muted">Prerequisites must be passed, in progress, or planned in an earlier term. A failed
        course with an approved exit exam may be left out.</p>
      <GraduationPlanCourseTable label="Remaining courses" courses={options.requiredCourses} terms={options.terms}
        assignments={assignments} onAssign={onAssign} emptyLabel="Not assigned" disabled={saving}
        emptyMessage="Every course in this major is passed or in progress." />
    </section>

    <section className="card plan-section" aria-labelledby="electives-heading">
      <div className="plan-section-heading"><h2 id="electives-heading">Electives</h2>
        <span>Choose {options.electivesNeeded}</span></div>
      <GraduationPlanCourseTable label="Electives" courses={options.electiveOptions} terms={options.terms}
        assignments={assignments} onAssign={onAssign} emptyLabel="Not taking" disabled={saving}
        emptyMessage="No electives remain in this major's catalogue." />
    </section>

    <GraduationPlanSummary totals={termTotals(assignments, options.terms, allCourses)}
      unassignedCount={unassignedCount} electivesPlanned={electivesPlanned} electivesNeeded={options.electivesNeeded} />

    <p className="plan-muted plan-privacy">You can save an unfinished plan and finish it later. Drafts are private: the
      Coordinator, the student and other Advisors cannot see them until the plan is submitted.</p>
    {saveError && <div className="alert-error plan-alert" role="alert">
      <p>{saveError.message}</p>
      {saveError.details.length > 1 && <ul>{saveError.details.map((detail) => <li key={detail}>{detail}</li>)}</ul>}
      {saveError.status === 409 && <button type="button" className="btn-ghost plan-alert-action" onClick={onReload}>
        Reload saved plan</button>}
    </div>}
    <div className="plan-actions">
      <button type="submit" className="btn-primary" disabled={saving || !hasAssignments}>
        {saving ? 'Saving…' : editing ? 'Save changes' : 'Save draft'}</button>
      <button type="button" className="btn-ghost" disabled={saving || !hasAssignments} onClick={onClear}>
        Clear assignments</button>
      {editing && <button type="button" className="btn-ghost" disabled={saving} onClick={onCancel}>Cancel editing</button>}
    </div>
  </form>;
}
