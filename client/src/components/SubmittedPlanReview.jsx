import { DecisionForm } from './DecisionForm.jsx';
import { Icon } from './Icon.jsx';
import { PlanLineView } from './PlanLineView.jsx';
import { PLAN_STATUS, formatPlanDate } from '../utils/graduationPlanFormat.js';

// Details of one submitted plan (#110): who and when, the read-only metro line, and for a Coordinator on a plan
// awaiting a decision, Accept / Reject with the required note (#113). An Advisor gets a link back to the plan.
export function SubmittedPlanReview({ plan, isCoordinator, onDecide, onClose }) {
  const status = PLAN_STATUS[plan.status] ?? PLAN_STATUS.awaiting_decision;
  const deciding = isCoordinator && plan.status === 'awaiting_decision';
  return (
    <section className="card submitted-plan-review" aria-labelledby="plan-review-title">
      <div className="submitted-plan-review-heading">
        <div>
          <h2 id="plan-review-title">{plan.student?.fullName ?? 'Unknown student'}</h2>
          <p className="submitted-plans-meta">
            {plan.student?.studentId ?? 'No student ID'} · {plan.student?.email}
            {isCoordinator && ` · Advisor ${plan.advisor?.fullName ?? 'unknown'} (${plan.advisor?.email ?? 'no email'})`}
          </p>
          <p className="submitted-plans-meta">
            Submitted {plan.submittedAt ? formatPlanDate(plan.submittedAt) : 'before it was returned'}
            {plan.decidedAt && plan.status !== 'awaiting_decision' && ` · Decided ${formatPlanDate(plan.decidedAt)}`}
          </p>
        </div>
        <div className="submitted-plan-review-actions">
          <span className={`badge badge-with-icon ${status.badge}`}><Icon name={status.icon} size={14} />{status.label}</span>
          <button type="button" className="btn-ghost btn-sm btn-icon" aria-label="Back to list" title="Back to list" onClick={onClose}>
            <Icon name="back" /></button>
        </div>
      </div>
      {plan.decisionNote && plan.status !== 'awaiting_decision' && (
        <p className="planner-notice"><strong>Coordinator’s note:</strong> {plan.decisionNote}</p>
      )}
      <PlanLineView key={plan.id} terms={plan.termDetails} exitExamCourse={plan.exitExamCourse}
        label={`Graduation plan line for ${plan.student?.fullName ?? 'the student'}`} />
      {deciding && (
        <div className="submitted-plan-decision">
          <h3>Decision</h3>
          <p className="submitted-plans-meta">Accepting confirms the student can finish the remaining requirements within one year.
            Rejecting returns the plan to its Advisor as a private draft.</p>
          <DecisionForm options={[{ value: 'accepted', label: 'Accept plan', primary: true },
            { value: 'rejected', label: 'Reject and return to Advisor' }]} onDecide={onDecide} />
        </div>
      )}
      {!isCoordinator && plan.student && (
        <a className={`${plan.status === 'rejected' ? 'btn-primary' : 'btn-ghost'} btn-sm`} href={`#graduationPlan/${plan.student.id}`}>
          {plan.status === 'rejected' ? 'Revise plan' : 'Open plan'}</a>
      )}
    </section>
  );
}
