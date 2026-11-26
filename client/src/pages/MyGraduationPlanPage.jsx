import { BackLink } from '../components/BackLink.jsx';
import { EmptyState } from '../components/EmptyState.jsx';
import { ExitExamRequestCard } from '../components/ExitExamRequestCard.jsx';
import { LoadingState } from '../components/LoadingState.jsx';
import { Navbar } from '../components/Navbar.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { PlanLineView } from '../components/PlanLineView.jsx';
import { useExitExamsForMe } from '../hooks/useExitExamsForMe.js';
import { useMyGraduationPlan } from '../hooks/useMyGraduationPlan.js';
import './MyGraduationPlanPage.css';

const formatDate = (value) => (value ? new Date(value).toLocaleDateString() : '');

function ErrorCard({ message, onRetry }) {
  return (
    <section className="card">
      <p className="alert-error" role="alert">{message}</p>
      <button type="button" className="btn-primary" onClick={onRetry}>Try again</button>
    </section>
  );
}

// #114: the advising student's own graduation plan. It appears only after the Coordinator accepted it;
// until then the page says so without revealing drafts or plans still under review.
function AcceptedPlan() {
  const { plan, loading, error, reload } = useMyGraduationPlan();
  return (
    <>
      {loading && <LoadingState label="Loading your graduation plan…" />}
      {error && <ErrorCard message={error} onRetry={reload} />}
      {!loading && !error && !plan && (
        <EmptyState title="No accepted graduation plan yet">
          Your Advisor prepares your plan and the Coordinator has to accept it. It appears here once that happens.
        </EmptyState>
      )}
      {plan && (
        <>
          <p className="my-plan-summary">
            Accepted {formatDate(plan.acceptedAt)}
            {plan.advisor ? ` · Prepared by ${plan.advisor.fullName}` : ''}
          </p>
          <section className="card my-plan-line" aria-label="Accepted graduation plan">
            <PlanLineView terms={plan.terms} exitExamCourse={plan.exitExamCourse} label="My accepted graduation plan" />
          </section>
        </>
      )}
    </>
  );
}

// #115: the exit-exam requests an Advisor submitted for this student, with their status and, once the Coordinator
// has decided, the response.
function ExitExamRequests() {
  const { requests, loading, error, reload } = useExitExamsForMe();
  return (
    <>
      {loading && <LoadingState label="Loading your exit-exam requests…" />}
      {error && <ErrorCard message={error} onRetry={reload} />}
      {!loading && !error && requests.length === 0 && (
        <EmptyState title="No exit-exam requests">
          Your Advisor can request an exit exam when exactly one failed course cannot be repeated before graduation. Requests appear here.
        </EmptyState>
      )}
      {requests.map((request) => <ExitExamRequestCard key={request.id} request={request} className="card" />)}
    </>
  );
}

// #114 and #115 on one screen: the accepted plan as a read-only metro line, then the exit-exam requests.
export function MyGraduationPlanPage() {
  return (
    <div className="page">
      <Navbar />
      <main className="page-main">
        <BackLink />
        <PageHeader title={<>My graduation <span className="coral-text">plan</span></>} />
        <AcceptedPlan />
        <h2 className="my-plan-section-title">Exit-exam requests</h2>
        <ExitExamRequests />
      </main>
    </div>
  );
}
