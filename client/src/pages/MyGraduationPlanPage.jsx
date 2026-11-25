import { BackLink } from '../components/BackLink.jsx';
import { EmptyState } from '../components/EmptyState.jsx';
import { LoadingState } from '../components/LoadingState.jsx';
import { Navbar } from '../components/Navbar.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { PlanLineView } from '../components/PlanLineView.jsx';
import { useExitExamsForMe } from '../hooks/useExitExamsForMe.js';
import { useMyGraduationPlan } from '../hooks/useMyGraduationPlan.js';
import './MyGraduationPlanPage.css';

const EXAM_STATUS = {
  pending: { label: 'Awaiting decision', badge: 'badge-butter' },
  approved: { label: 'Approved', badge: 'badge-mint' },
  rejected: { label: 'Rejected', badge: 'badge-cloud' },
};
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
      {requests.map((request) => {
        const status = EXAM_STATUS[request.status] ?? EXAM_STATUS.pending;
        return (
          <section key={request.id} className="card my-plan-request" aria-label={`Exit exam ${request.course.code}`}>
            <div className="my-plan-term-heading">
              <h2>{request.course.code} {request.course.name}</h2>
              <span className={`badge ${status.badge}`}>{status.label}</span>
            </div>
            <p className="my-plan-meta">
              Requested {formatDate(request.createdAt)}{request.requestedBy ? ` by ${request.requestedBy.fullName}` : ''}
              {request.decidedAt ? ` · Decided ${formatDate(request.decidedAt)}` : ''}
            </p>
            <p>{request.reason}</p>
            {request.responseNote
              ? <p><strong>Coordinator’s response:</strong> {request.responseNote}</p>
              : <p className="my-plan-meta">The Coordinator has not responded yet.</p>}
          </section>
        );
      })}
    </>
  );
}

// #114 and #115 on one screen: the accepted plan as a read-only metro line, then the exit-exam requests.
export function MyGraduationPlanPage() {
  return (
    <div className="page">
      <Navbar />
      <main className="page-main">
        <BackLink href="#home" />
        <PageHeader badge={<span className="badge badge-butter">Advising student</span>}
          title={<>My graduation <span className="coral-text">plan</span></>}
          subtitle="Your accepted graduation plan, term by term, and the exit-exam requests made for you." />
        <AcceptedPlan />
        <h2 className="my-plan-section-title">Exit-exam requests</h2>
        <ExitExamRequests />
      </main>
    </div>
  );
}
