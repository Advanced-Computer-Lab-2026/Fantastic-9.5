import { useState } from 'react';
import { IconButton } from './IconButton.jsx';
import { termLabel } from '../utils/graduationPlanFormat.js';

const CONFIRMATIONS = {
  submit: {
    question: 'Submit this plan?',
    detail: 'It becomes read-only and goes to the Coordinator for a decision. You cannot edit or delete it afterwards.',
    action: 'Submit plan', busy: 'Submitting…', cancel: 'Not yet', danger: false,
  },
  delete: {
    question: 'Delete this draft?',
    detail: 'The plan is removed permanently and cannot be restored. You can create a new plan afterwards.',
    action: 'Delete draft', busy: 'Deleting…', cancel: 'Keep draft', danger: true,
  },
};

// The Advisor's saved plan. A draft lists what it still lacks (#106) and can be edited (#104),
// deleted (#105) or, once complete, submitted (#107) after an in-page confirmation. A submitted
// plan is read-only while it awaits the Coordinator's decision, and after it is accepted. A plan the
// Coordinator rejected comes back as a draft with the Coordinator's note (#113).
export function SavedGraduationPlan({ plan, courses, onEdit, onDelete, onSubmit, onReload, busy, error }) {
  const [confirming, setConfirming] = useState('');
  const byId = new Map(courses.map((course) => [course.id, course]));
  const examCourse = courses.find((course) => course.approvedExitExam?.id === plan.exitExamRequest);
  const complete = !plan.issues.length;
  const accepted = plan.decision === 'accepted';
  const returned = plan.decision === 'rejected' && !plan.submittedAt;
  const decisionNote = accepted || returned ? plan.decisionNote : null;
  const confirmation = CONFIRMATIONS[confirming];

  async function confirm() {
    const done = await (confirming === 'submit' ? onSubmit() : onDelete());
    if (!done) setConfirming('');
  }

  return <section className="card plan-section" aria-labelledby="saved-plan-heading">
    <div className="plan-section-heading">
      <h2 id="saved-plan-heading">{plan.submittedAt ? 'Submitted graduation plan' : 'Saved graduation plan'}</h2>
      <span className={`badge ${accepted ? 'badge-mint' : plan.submittedAt ? 'badge-butter' : 'badge-cloud'}`}>
        {accepted ? 'Accepted' : plan.submittedAt ? 'Awaiting Coordinator decision' : 'Private draft'}</span>
    </div>
    {accepted
      ? <p className="plan-muted">Accepted {new Date(plan.decidedAt).toLocaleString()}. The plan is read-only.</p>
      : plan.submittedAt
        ? <p className="plan-muted">Submitted {new Date(plan.submittedAt).toLocaleString()}. The plan is read-only while it awaits
          the Coordinator’s decision.</p>
        : <p className="plan-muted">Only you can see this draft. Saved {new Date(plan.updatedAt).toLocaleString()}.</p>}
    {decisionNote && <p className={returned ? 'plan-notice plan-alert' : 'plan-muted'} role="status">
      <strong>{returned ? 'Returned by the Coordinator: ' : 'Coordinator’s note: '}</strong>{decisionNote}</p>}
    {!plan.submittedAt && (complete
      ? <p className="plan-complete" role="status">Every remaining course is planned. This draft is ready to submit.</p>
      : <div className="plan-todo" role="status" id="plan-todo">
        <strong>Unfinished draft: still to do before it can be submitted</strong>
        <ul>{plan.issues.map((issue) => <li key={issue}>{issue}</li>)}</ul>
      </div>)}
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
      {error.details.length > 1 && <ul>{error.details.map((detail) => <li key={detail}>{detail}</li>)}</ul>}
      {error.status === 409 && <button type="button" className="btn-ghost plan-alert-action" onClick={onReload}>
        Reload saved plan</button>}
    </div>}

    {plan.submittedAt ? null : confirmation
      ? <div className={`plan-confirm ${confirmation.danger ? '' : 'plan-confirm-neutral'}`} role="alertdialog"
        aria-labelledby="plan-confirm-question">
        <p id="plan-confirm-question"><strong>{confirmation.question}</strong> {confirmation.detail}</p>
        <div className="plan-actions">
          <button type="button" className={`btn-primary ${confirmation.danger ? 'plan-danger' : ''}`} disabled={busy}
            onClick={confirm}>{busy ? confirmation.busy : confirmation.action}</button>
          <button type="button" className="btn-ghost" disabled={busy} onClick={() => setConfirming('')}>{confirmation.cancel}</button>
        </div>
      </div>
      : <div className="plan-actions plan-saved-actions">
        <button type="button" className="btn-primary" disabled={busy || !complete} onClick={() => setConfirming('submit')}
          aria-describedby={complete ? undefined : 'plan-todo'}>Submit plan</button>
        <IconButton icon="edit" label="Edit plan" disabled={busy} onClick={onEdit} />
        <button type="button" className="btn-ghost" disabled={busy} onClick={() => setConfirming('delete')}>Delete draft</button>
      </div>}
  </section>;
}
