import { useState } from 'react';
import { BackLink } from '../components/BackLink.jsx';
import { DecisionForm } from '../components/DecisionForm.jsx';
import { ExitExamRequestCard } from '../components/ExitExamRequestCard.jsx';
import { EmptyState } from '../components/EmptyState.jsx';
import { LoadingState } from '../components/LoadingState.jsx';
import { Navbar } from '../components/Navbar.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { SectionTabs } from '../components/SectionTabs.jsx';
import { useAuth } from '../hooks/useAuth.js';
import { useDetailRoute } from '../hooks/useDetailRoute.js';
import { useMyExitExams } from '../hooks/useMyExitExams.js';
import { usePendingExitExams } from '../hooks/usePendingExitExams.js';
import { EMPTY_PLAN_FILTERS, useSubmittedPlans } from '../hooks/useSubmittedPlans.js';
import { SubmittedPlanFilters } from '../components/SubmittedPlanFilters.jsx';
import { SubmittedPlanReview } from '../components/SubmittedPlanReview.jsx';
import { Icon } from '../components/Icon.jsx';
import { PLAN_STATUS, formatPlanDate, termLabel } from '../utils/graduationPlanFormat.js';
import './SubmittedPlansPage.css';


function ErrorCard({ message, onRetry }) {
  return (
    <div className="card student-detail-state">
      <p className="alert-error" role="alert">{message}</p>
      <button type="button" className="btn-primary" onClick={onRetry}>Try again</button>
    </div>
  );
}

// #110: submitted plans with their status, then one plan selected for its read-only line and, for a Coordinator,
// the Accept / Reject decision (#113). Only the Coordinator searches (#112) and filters (#111) the list; an
// Advisor just sees their own plans. Private drafts are never listed.
function PlansSection({ isCoordinator }) {
  const [filters, setFilters] = useState(EMPTY_PLAN_FILTERS);
  const { plans, advisors, loading, error, reload, decide } = useSubmittedPlans(filters, isCoordinator);
  // The opened plan has its own address (#submittedPlans/<id>), so Back and refresh keep it (rule 12).
  const detail = useDetailRoute('submittedPlans');
  const open = plans.find((plan) => plan.id === detail.id);
  const filtered = Object.values(filters).some(Boolean);
  const summary = loading ? 'Loading…' : `${plans.length} plan${plans.length === 1 ? '' : 's'}`;

  if (open) {
    return <SubmittedPlanReview plan={open} isCoordinator={isCoordinator}
      onDecide={async (decision, note) => { await decide(open, decision, note); detail.close(); }} />;
  }
  if (detail.id && loading) return <LoadingState label="Loading the graduation plan…" />;
  if (detail.id && !error) {
    return <EmptyState title="This plan is not in your list"
      action={<button type="button" className="btn-primary" onClick={detail.close}>Back to graduation plans</button>}>
      It may have been decided or returned to its Advisor.</EmptyState>;
  }
  return (
    <>
      {isCoordinator && <SubmittedPlanFilters filters={filters} onChange={setFilters} advisors={advisors} summary={summary} />}
      {loading && <LoadingState label="Loading graduation plans…" />}
      {error && <ErrorCard message={error} onRetry={reload} />}
      {!loading && !error && plans.length === 0 && (
        filtered
          ? <EmptyState title="No plans match" action={<button type="button" className="btn-ghost"
            onClick={() => setFilters(EMPTY_PLAN_FILTERS)}>Clear search and filters</button>}>
            Try another student ID, Advisor or date range.</EmptyState>
          : <EmptyState title="No submitted plans yet">
            {isCoordinator ? 'Plans appear here once an Advisor submits them.'
              : 'Submit a finished graduation plan from the Graduation plan tab of a student in the student directory, and it will be listed here.'}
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
              </tr>
            </thead>
            <tbody>
              {plans.map((plan) => {
                const status = PLAN_STATUS[plan.status] ?? PLAN_STATUS.awaiting_decision;
                const last = plan.termDetails.at(-1);
                const reviewing = isCoordinator && plan.status === 'awaiting_decision';
                // The whole row opens the plan; the name is the real button for keyboard and screen-reader use.
                return (
                  <tr key={plan.id} className="clickable-row" onClick={() => detail.open(plan.id)}>
                    <td data-label="Student"><button type="button" className="link-button submitted-plans-open"
                      aria-label={`${reviewing ? 'Review' : 'View'} plan for ${plan.student?.fullName ?? 'student'}`}
                      onClick={(event) => { event.stopPropagation(); detail.open(plan.id); }}>
                      {plan.student?.fullName ?? 'Unknown student'}</button>
                      <span>{plan.student?.studentId ?? 'No student ID'} · {plan.student?.email}</span></td>
                    {isCoordinator && <td data-label="Advisor"><strong>{plan.advisor?.fullName ?? 'Unknown Advisor'}</strong>
                      <span>{plan.advisor?.email}</span></td>}
                    <td data-label="Submitted">{plan.submittedAt ? formatPlanDate(plan.submittedAt) : 'Not resubmitted'}</td>
                    <td data-label="Status"><span className={`badge badge-with-icon ${status.badge}`}><Icon name={status.icon} size={14} />{status.label}</span></td>
                    <td data-label="Terms">{plan.termDetails.length} term{plan.termDetails.length === 1 ? '' : 's'}
                      {last && <span>Graduates after {termLabel(last)}</span>}</td>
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
        <ExitExamRequestCard key={request.id} request={request} showStudent className="card">
          <DecisionForm options={[{ value: 'approved', label: 'Approve', primary: true }, { value: 'rejected', label: 'Reject' }]}
            onDecide={(decision, note) => decide(request, decision, note)} />
        </ExitExamRequestCard>
      ))}
    </>
  );
}

// The Advisor's own exit-exam requests. A rejected one links to the plan, where the course must now be placed (#109).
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
      {requests.map((request) => (
        <ExitExamRequestCard key={request.id} request={request} showStudent className="card"
          action={request.student && (request.status === 'rejected'
            // #109: a rejected exam means the course has to be placed in a valid term.
            ? <a className="btn-primary btn-sm" href={`#graduationPlan/${request.student.id}`}>Place it in the plan</a>
            : <a className="btn-ghost btn-sm" href={`#graduationPlan/${request.student.id}?tab=exitExam`}>Open exit exam</a>)} />
      ))}
    </>
  );
}

export function SubmittedPlansPage({ onBack }) {
  const { user } = useAuth();
  const isCoordinator = user.role === 'coordinator';
  const [tab, setTab] = useState('plans');
  // With a plan open, the page's back button returns to the plans list.
  const detail = useDetailRoute('submittedPlans');
  return (
    <div className="page">
      <Navbar />
      <main className="page-main">
        {detail.id && tab === 'plans' ? <BackLink label="graduation plans" onClick={detail.close} /> : <BackLink onClick={onBack} />}
        <PageHeader title={<>Graduation <span className="coral-text">plans</span></>} />
        <SectionTabs label="Graduation plan sections" active={tab} onChange={setTab}
          tabs={[{ id: 'plans', label: 'Plans' }, { id: 'exams', label: 'Exit exams' }]} />
        {tab === 'exams' ? (isCoordinator ? <ExitExamRequests /> : <MyExitExams />) : <PlansSection isCoordinator={isCoordinator} />}
      </main>
    </div>
  );
}
