import { useState } from 'react';
import { BackLink } from '../components/BackLink.jsx';
import { DecisionForm } from '../components/DecisionForm.jsx';
import { EmptyState } from '../components/EmptyState.jsx';
import { LoadingState } from '../components/LoadingState.jsx';
import { Navbar } from '../components/Navbar.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { SectionTabs } from '../components/SectionTabs.jsx';
import { useAuth } from '../hooks/useAuth.js';
import { useMyExitExams } from '../hooks/useMyExitExams.js';
import { usePendingExitExams } from '../hooks/usePendingExitExams.js';
import { EMPTY_PLAN_FILTERS, useSubmittedPlans } from '../hooks/useSubmittedPlans.js';
import { SubmittedPlanFilters } from '../components/SubmittedPlanFilters.jsx';
import { SubmittedPlanReview } from '../components/SubmittedPlanReview.jsx';
import { Icon } from '../components/Icon.jsx';
import { PLAN_STATUS, formatPlanDate, termLabel } from '../utils/graduationPlanFormat.js';
import './SubmittedPlansPage.css';

const formatDate = formatPlanDate;

function ErrorCard({ message, onRetry }) {
  return (
    <div className="card student-detail-state">
      <p className="alert-error" role="alert">{message}</p>
      <button type="button" className="btn-primary" onClick={onRetry}>Try again</button>
    </div>
  );
}

// #110: submitted plans with their status, searched (#112) and filtered (#111) on the server, then one plan
// selected for its read-only line and, for a Coordinator, the Accept / Reject decision (#113).
// Private drafts are never listed.
function PlansSection({ isCoordinator }) {
  const [filters, setFilters] = useState(EMPTY_PLAN_FILTERS);
  const { plans, advisors, loading, error, reload, decide } = useSubmittedPlans(filters, isCoordinator);
  const [openId, setOpenId] = useState('');
  const open = plans.find((plan) => plan.id === openId);
  const filtered = Object.values(filters).some(Boolean);
  const summary = loading ? 'Loading…' : `${plans.length} plan${plans.length === 1 ? '' : 's'}`;

  if (open) {
    return <SubmittedPlanReview plan={open} isCoordinator={isCoordinator} onClose={() => setOpenId('')}
      onDecide={async (decision, note) => { await decide(open, decision, note); setOpenId(''); }} />;
  }
  return (
    <>
      <SubmittedPlanFilters filters={filters} onChange={setFilters} advisors={advisors} isCoordinator={isCoordinator} summary={summary} />
      {loading && <LoadingState label="Loading graduation plans…" />}
      {error && <ErrorCard message={error} onRetry={reload} />}
      {!loading && !error && plans.length === 0 && (
        filtered
          ? <EmptyState title="No plans match" action={<button type="button" className="btn-ghost"
            onClick={() => setFilters(EMPTY_PLAN_FILTERS)}>Clear search and filters</button>}>
            Try another student ID, Advisor or date range.</EmptyState>
          : <EmptyState title="No submitted plans yet">
            {isCoordinator ? 'Plans appear here once an Advisor submits them.'
              : 'Submit a finished graduation plan from a student’s planner and it will be listed here.'}
          </EmptyState>
      )}
      {!loading && plans.length > 0 && (
        <div className="card submitted-plans-scroll" role="region" aria-label="Submitted graduation plans" tabIndex={0}>
          <table className="submitted-plans-table">
            <thead>
              <tr>
                <th scope="col">Student</th>
                {isCoordinator && <th scope="col">Advisor</th>}
                <th scope="col">Submitted</th>
                <th scope="col">Status</th>
                <th scope="col">Terms</th>
                <th scope="col"><span className="visually-hidden">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {plans.map((plan) => {
                const status = PLAN_STATUS[plan.status] ?? PLAN_STATUS.awaiting_decision;
                const last = plan.termDetails.at(-1);
                const reviewing = isCoordinator && plan.status === 'awaiting_decision';
                return (
                  <tr key={plan.id}>
                    <td><strong>{plan.student?.fullName ?? 'Unknown student'}</strong>
                      <span>{plan.student?.studentId ?? 'No student ID'} · {plan.student?.email}</span></td>
                    {isCoordinator && <td><strong>{plan.advisor?.fullName ?? 'Unknown Advisor'}</strong>
                      <span>{plan.advisor?.email}</span></td>}
                    <td>{plan.submittedAt ? formatPlanDate(plan.submittedAt) : 'Not resubmitted'}</td>
                    <td><span className={`badge badge-with-icon ${status.badge}`}><Icon name={status.icon} size={14} />{status.label}</span></td>
                    <td>{plan.termDetails.length} term{plan.termDetails.length === 1 ? '' : 's'}
                      {last && <span>Graduates after {termLabel(last)}</span>}</td>
                    <td>
                      <button type="button" className={`${reviewing ? 'btn-primary' : 'btn-ghost'} btn-sm btn-icon`}
                        aria-label={`${reviewing ? 'Review' : 'View'} plan for ${plan.student?.fullName ?? 'student'}`}
                        title={reviewing ? 'Review' : 'View'} onClick={() => setOpenId(plan.id)}><Icon name="eye" /></button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

// #109: pending exit-exam requests, decided by the Coordinator with a response note.
function ExitExamRequests() {
  const { requests, loading, error, reload, decide } = usePendingExitExams();
  return (
    <>
      {loading && <LoadingState label="Loading exit-exam requests…" />}
      {error && <ErrorCard message={error} onRetry={reload} />}
      {!loading && !error && requests.length === 0 && (
        <EmptyState title="No pending exit-exam requests">Requests appear here when an Advisor asks for an exit exam.</EmptyState>
      )}
      {requests.map((request) => (
        <section key={request.id} className="card submitted-plans-exam" aria-label={`Exit exam ${request.course.code}`}>
          <h3>{request.student?.fullName ?? 'Unknown student'} · {request.course.code} {request.course.name}</h3>
          <p className="submitted-plans-meta">Requested by {request.requestedBy?.fullName ?? 'an Advisor'} on {formatDate(request.createdAt)}</p>
          <p>{request.reason}</p>
          <DecisionForm options={[{ value: 'approved', label: 'Approve', primary: true }, { value: 'rejected', label: 'Reject' }]}
            onDecide={(decision, note) => decide(request, decision, note)} />
        </section>
      ))}
    </>
  );
}

const EXAM_STATUS = {
  pending: { label: 'Awaiting decision', badge: 'badge-butter' },
  approved: { label: 'Approved', badge: 'badge-mint' },
  rejected: { label: 'Rejected', badge: 'badge-cloud' },
};

// The Advisor's own exit-exam requests. A rejected one links back to the exit-exam form to send a new request.
function MyExitExams() {
  const { requests, loading, error, reload } = useMyExitExams();
  return (
    <>
      {loading && <LoadingState label="Loading exit-exam requests…" />}
      {error && <ErrorCard message={error} onRetry={reload} />}
      {!loading && !error && requests.length === 0 && (
        <EmptyState title="No exit-exam requests yet">
          Request one from a student’s graduation plan when exactly one failed course cannot be placed in a term.
        </EmptyState>
      )}
      {requests.map((request) => {
        const status = EXAM_STATUS[request.status] ?? EXAM_STATUS.pending;
        const rejected = request.status === 'rejected';
        return (
          <section key={request.id} className="card submitted-plans-exam" aria-label={`Exit exam ${request.course.code}`}>
            <h3>{request.student?.fullName ?? 'Unknown student'} · {request.course.code} {request.course.name}{' '}
              <span className={`badge ${status.badge}`}>{status.label}</span></h3>
            <p className="submitted-plans-meta">Requested {formatDate(request.createdAt)}
              {request.decidedAt ? ` · Decided ${formatDate(request.decidedAt)}` : ''}</p>
            <p>{request.reason}</p>
            {request.responseNote && <p><strong>Coordinator’s note:</strong> {request.responseNote}</p>}
            {request.student && <a className={`${rejected ? 'btn-primary' : 'btn-ghost'} btn-sm`}
              href={`#graduationPlan/${request.student.id}?tab=exitExam`}>{rejected ? 'Revise request' : 'Open'}</a>}
          </section>
        );
      })}
    </>
  );
}

export function SubmittedPlansPage({ onBack }) {
  const { user } = useAuth();
  const isCoordinator = user.role === 'coordinator';
  const [tab, setTab] = useState('plans');
  return (
    <div className="page">
      <Navbar />
      <main className="page-main">
        <BackLink label="dashboard" onClick={onBack} />
        <PageHeader badge={<span className="badge badge-mint">{isCoordinator ? 'Coordinator' : 'Advisor'}</span>}
          title={<>Graduation <span className="coral-text">plans</span></>}
          subtitle={isCoordinator ? 'Submitted graduation plans and exit-exam requests from Advisors, and where each one stands.'
            : 'Your graduation plans and exit-exam requests, including any the Coordinator returned, and where each one stands.'} />
        <SectionTabs label="Graduation plan sections" active={tab} onChange={setTab}
          tabs={[{ id: 'plans', label: 'Plans' }, { id: 'exams', label: 'Exit exams' }]} />
        {tab === 'exams' ? (isCoordinator ? <ExitExamRequests /> : <MyExitExams />) : <PlansSection isCoordinator={isCoordinator} />}
      </main>
    </div>
  );
}
