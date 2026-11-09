import { termLabel } from '../utils/graduationPlanFormat.js';

// Read-only view of the Advisor's saved plan. A draft can be opened for editing (#104);
// a submitted plan cannot.
export function SavedGraduationPlan({ plan, courses, onEdit }) {
  const byId = new Map(courses.map((course) => [course.id, course]));
  const examCourse = courses.find((course) => course.approvedExitExam?.id === plan.exitExamRequest);
  return <section className="card plan-section" aria-labelledby="saved-plan-heading">
    <div className="plan-section-heading">
      <h2 id="saved-plan-heading">Saved graduation plan</h2>
      <span className="badge badge-cloud">Private draft</span>
    </div>
    <p className="plan-muted">Only you can see this draft. Saved {new Date(plan.updatedAt).toLocaleString()}.</p>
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
    {plan.submittedAt
      ? <p className="plan-muted">This plan was submitted, so it can no longer be updated.</p>
      : <div className="plan-actions plan-saved-actions">
        <button type="button" className="btn-primary" onClick={onEdit}>Edit plan</button>
      </div>}
  </section>;
}
