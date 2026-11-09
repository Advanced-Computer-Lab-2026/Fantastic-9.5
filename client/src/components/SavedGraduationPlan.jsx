import { useState } from 'react';
import { termLabel } from '../utils/graduationPlanFormat.js';

// Read-only view of the Advisor's saved plan, with what an unfinished draft still lacks (#106).
// A draft can be edited (#104) or deleted (#105) after an in-page confirmation; a submitted plan can be neither.
export function SavedGraduationPlan({ plan, courses, onEdit, onDelete, onReload, busy, error }) {
  const [confirming, setConfirming] = useState(false);
  const byId = new Map(courses.map((course) => [course.id, course]));
  const examCourse = courses.find((course) => course.approvedExitExam?.id === plan.exitExamRequest);

  async function confirmDelete() {
    if (!await onDelete()) setConfirming(false);
  }

  return <section className="card plan-section" aria-labelledby="saved-plan-heading">
    <div className="plan-section-heading">
      <h2 id="saved-plan-heading">Saved graduation plan</h2>
      <span className="badge badge-cloud">{plan.submittedAt ? 'Submitted' : 'Private draft'}</span>
    </div>
    <p className="plan-muted">Only you can see this draft. Saved {new Date(plan.updatedAt).toLocaleString()}.</p>
    {!plan.submittedAt && (plan.issues.length
      ? <div className="plan-todo" role="status">
        <strong>Unfinished draft: still to do before it can be submitted</strong>
        <ul>{plan.issues.map((issue) => <li key={issue}>{issue}</li>)}</ul>
      </div>
      : <p className="plan-complete" role="status">Every remaining course is planned. This draft is complete.</p>)}
    {examCourse && <p className="plan-muted">{examCourse.code} is replaced by its approved exit exam.</p>}
    <div className="plan-terms">{plan.terms.map((term) => {
      const termCourses = term.courses.map((id) => byId.get(id)).filter(Boolean);
      const hours = termCourses.reduce((sum, course) => sum + course.creditHours, 0);
      return <div key={`${term.academicYear}:${term.season}`} className="plan-term">
        <strong>{termLabel(term)}</strong>
        <span className="plan-number">{hours} credit hours</span>
        <ul>{term.courses.map((id) => {
          const course = byId.get(id);
          return <li key={id}>{course ? `${course.code} · ${course.name}` : 'Course no longer remaining'}</li>;
        })}</ul>
      </div>;
    })}</div>

    {error && <div className="alert-error plan-alert plan-saved-alert" role="alert">
      <p>{error.message}</p>
      {error.status === 409 && <button type="button" className="btn-ghost plan-alert-action" onClick={onReload}>
        Reload saved plan</button>}
    </div>}

    {plan.submittedAt
      ? <p className="plan-muted">This plan was submitted, so it can no longer be updated or deleted.</p>
      : confirming
        ? <div className="plan-confirm" role="alertdialog" aria-labelledby="delete-plan-question">
          <p id="delete-plan-question"><strong>Delete this draft?</strong> The plan is removed permanently and cannot be
            restored. You can create a new plan afterwards.</p>
          <div className="plan-actions">
            <button type="button" className="btn-primary plan-danger" disabled={busy} onClick={confirmDelete}>
              {busy ? 'Deleting…' : 'Delete draft'}</button>
            <button type="button" className="btn-ghost" disabled={busy} onClick={() => setConfirming(false)}>Keep draft</button>
          </div>
        </div>
        : <div className="plan-actions plan-saved-actions">
          <button type="button" className="btn-primary" disabled={busy} onClick={onEdit}>Edit plan</button>
          <button type="button" className="btn-ghost" disabled={busy} onClick={() => setConfirming(true)}>Delete draft</button>
        </div>}
  </section>;
}
