import { useState } from 'react';
import { BackLink } from '../components/BackLink.jsx';
import { DecisionForm } from '../components/DecisionForm.jsx';
import { EmptyState } from '../components/EmptyState.jsx';
import { LoadingState } from '../components/LoadingState.jsx';
import { Navbar } from '../components/Navbar.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { SectionTabs } from '../components/SectionTabs.jsx';
import { AdvisorCombobox } from '../components/AdvisorCombobox.jsx';
import { useAuth } from '../hooks/useAuth.js';
import { useMyExitExams } from '../hooks/useMyExitExams.js';
import { usePendingExitExams } from '../hooks/usePendingExitExams.js';
import { useSubmittedPlans } from '../hooks/useSubmittedPlans.js';
import { termLabel } from '../utils/graduationPlanFormat.js';
import { isTextSelected } from '../utils/textSelection.js';
import './SubmittedPlansPage.css';

const STATUS = {
  awaiting_decision: { label: 'Awaiting decision', className: 'journey-chip journey-chip-pending' },
  accepted: { label: 'Accepted', className: 'badge badge-mint' },
  rejected: { label: 'Rejected', className: 'badge badge-cloud' },
};
const formatDate = (value) => (value ? new Date(value).toLocaleDateString() : 'Not recorded');
const EMPTY_FILTERS = { search: '', status: '', advisor: '', fromDate: '', toDate: '' };

function initialFilters(userId) {
  const saved = window.history.state?.submittedPlansFilters;
  return saved?.userId === userId && saved.filters
    ? { ...EMPTY_FILTERS, ...saved.filters }
    : { ...EMPTY_FILTERS };
}

function ErrorCard({ message, onRetry }) {
  return (
    <div className="card student-detail-state">
      <p className="alert-error" role="alert">{message}</p>
      <button type="button" className="btn-primary" onClick={onRetry}>Try again</button>
    </div>
  );
}

// #110: submitted plans with their status. A Coordinator sees every one and decides on those awaiting a
// decision (#113); an Advisor sees the ones they submitted. Private drafts are never listed.
function PlansTable({ isCoordinator, userId }) {
  const [filters, setFilterState] = useState(() => initialFilters(userId));
  const setFilters = (update) => {
    const next = typeof update === 'function' ? update(filters) : update;
    window.history.replaceState({
      ...(window.history.state ?? {}),
      submittedPlansFilters: { userId, filters: next },
    }, '');
    setFilterState(next);
  };
  const { plans, loading, error, reload, decide } = useSubmittedPlans(filters);
  const advisorData = useSubmittedPlans({}, isCoordinator);
  const [openId, setOpenId] = useState('');
  const columns = isCoordinator ? 6 : 5;
  const advisorOptions = isCoordinator
    ? [...new Map(advisorData.plans.map((plan) => {
      const advisor = plan.advisor;
      return [advisor?.id, advisor && { userId: advisor.id, fullName: advisor.fullName, email: advisor.email }];
    }).filter(([id]) => id)).values()]
    : [];
  const clearFilters = () => setFilters({ ...EMPTY_FILTERS });
  const hasFilters = Object.values(filters).some(Boolean);
  return (
    <>
      <div className="card submitted-plans-filters" aria-label="Graduation plan filters">
        <div className="submitted-plans-filter-grid">
          <div className="form-group">
            <label className="form-label" htmlFor="submitted-plan-search">Search</label>
            <input id="submitted-plan-search" className="form-input" type="search"
              placeholder={isCoordinator ? 'Student ID, student or advisor name/email' : 'Student ID, name or email'}
              value={filters.search} onChange={(event) => setFilters((current) => ({ ...current, search: event.target.value }))} />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="submitted-plan-status">Status</label>
            <select id="submitted-plan-status" className="form-input" value={filters.status}
              onChange={(event) => setFilters((current) => ({ ...current, status: event.target.value }))}>
              <option value="">All statuses</option>
              <option value="awaiting_decision">Awaiting decision</option>
              <option value="accepted">Accepted</option>
              {!isCoordinator && <option value="rejected">Rejected</option>}
            </select>
          </div>
          {isCoordinator && (
            <div className="form-group">
              <label className="form-label" htmlFor="submitted-plan-advisor">Advisor</label>
              <AdvisorCombobox id="submitted-plan-advisor" advisors={advisorOptions} value={filters.advisor}
                onSelect={(advisor) => setFilters((current) => ({ ...current, advisor }))}
                disabled={advisorData.loading || Boolean(advisorData.error)}
                emptyOptionLabel={advisorData.loading ? 'Loading advisors…' : 'All advisors'} />
            </div>
          )}
          <div className="form-group">
            <label className="form-label" htmlFor="submitted-plan-from">Submitted from</label>
            <input id="submitted-plan-from" className="form-input" type="date" max={filters.toDate || undefined} value={filters.fromDate}
              onChange={(event) => setFilters((current) => ({ ...current, fromDate: event.target.value }))} />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="submitted-plan-to">Submitted to</label>
            <input id="submitted-plan-to" className="form-input" type="date" min={filters.fromDate || undefined} value={filters.toDate}
              onChange={(event) => setFilters((current) => ({ ...current, toDate: event.target.value }))} />
          </div>
          {advisorData.error && <p className="alert-error submitted-plans-advisor-error" role="alert">
            Could not load advisor choices. {advisorData.error}{' '}
            <button type="button" className="link-button" onClick={advisorData.reload}>Retry</button>
          </p>}
        </div>
        {hasFilters && <button type="button" className="btn-ghost submitted-plans-clear" onClick={clearFilters}>Clear filters</button>}
      </div>
      {loading && <LoadingState label="Loading graduation plans…" />}
      {error && <ErrorCard message={error} onRetry={reload} />}
      {!loading && !error && plans.length === 0 && (
        <EmptyState
          title={hasFilters ? 'No plans match these filters' : 'No submitted plans yet'}
          action={hasFilters && <button type="button" className="btn-ghost" onClick={clearFilters}>Clear filters</button>}>
          {hasFilters ? 'Try changing or clearing the filters to see other submitted plans.'
            : isCoordinator ? 'Plans appear here once an Advisor submits them.'
              : 'Submit a finished graduation plan from a student’s Build schedule tab and it will be listed here.'}
        </EmptyState>
      )}
      {plans.length > 0 && (
        <div className="data-table-wrap submitted-plans-scroll" role="region" aria-label="Submitted graduation plans" tabIndex={0}>
          <table className="data-table submitted-plans-table">
            <thead>
              <tr>
                <th scope="col">Student</th>
                {isCoordinator && <th scope="col">Advisor</th>}
                <th scope="col">Submitted</th>
                <th scope="col">Status</th>
                <th scope="col">Planned terms</th>
                <th scope="col"><span className="visually-hidden">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {plans.map((plan) => {
                const status = STATUS[plan.status] ?? STATUS.awaiting_decision;
                const reviewing = isCoordinator && plan.status === 'awaiting_decision';
                // An Advisor's row opens the student's plan.
                const opensPlan = !isCoordinator && Boolean(plan.student);
                const planHref = opensPlan ? `#graduationPlan/${plan.student.id}` : '';
                return [
                  <tr key={plan.id} className={opensPlan ? 'clickable-row' : undefined}
                    onClick={opensPlan ? () => { if (!isTextSelected()) window.location.hash = planHref; } : undefined}>
                    <td>{opensPlan
                      ? <a className="link-button" href={planHref} onClick={(event) => {
                        event.stopPropagation();
                        if (isTextSelected()) event.preventDefault();
                      }}>{plan.student.fullName}</a>
                      : <strong>{plan.student?.fullName ?? 'Unknown student'}</strong>}
                      <small>{plan.student?.email}</small></td>
                    {isCoordinator && <td data-label="Advisor">{plan.advisor?.fullName ?? 'Unknown Advisor'}</td>}
                    <td data-label="Submitted">{plan.submittedAt ? formatDate(plan.submittedAt) : 'Not resubmitted'}</td>
                    <td data-label="Status"><div className="submitted-plans-status">
                      <span className={status.className}>{status.label}</span>
                      {plan.status !== 'awaiting_decision' && <span>{plan.status === 'rejected' ? 'Returned' : 'Decided'} {formatDate(plan.decidedAt)}</span>}
                      {plan.decisionNote && plan.status !== 'awaiting_decision' && <span className="submitted-plans-note">{plan.decisionNote}</span>}
                    </div></td>
                    <td data-label="Planned terms">
                      <ul className="submitted-plans-terms">
                        {plan.termDetails.map((term) => (
                          <li key={`${term.academicYear}:${term.season}`}>
                            <strong>{termLabel(term)}</strong> {term.courses.map((course) => course.code).join(', ')}
                          </li>
                        ))}
                      </ul>
                    </td>
                    <td className="row-actions" data-label={reviewing || (opensPlan && plan.status === 'rejected') ? 'Actions' : undefined}>
                      {reviewing && <button type="button" className="btn-primary btn-sm" aria-expanded={openId === plan.id}
                        onClick={() => setOpenId(openId === plan.id ? '' : plan.id)}>{openId === plan.id ? 'Close' : 'Review'}</button>}
                      {opensPlan && plan.status === 'rejected' && <a className="btn-primary btn-sm" href={planHref}
                        onClick={(event) => event.stopPropagation()}>Revise plan</a>}
                    </td>
                  </tr>,
                  reviewing && openId === plan.id && (
                    <tr key={`${plan.id}:decision`} className="submitted-plans-decision">
                      <td colSpan={columns}>
                        <DecisionForm options={[{ value: 'accepted', label: 'Accept plan', primary: true },
                          { value: 'rejected', label: 'Reject and return to Advisor' }]}
                        onDecide={async (decision, note) => { await decide(plan, decision, note); setOpenId(''); }} />
                      </td>
                    </tr>
                  ),
                ];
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
  pending: { label: 'Awaiting decision', className: 'journey-chip journey-chip-pending' },
  approved: { label: 'Approved', className: 'badge badge-mint' },
  rejected: { label: 'Rejected', className: 'badge badge-cloud' },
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
              <span className={status.className}>{status.label}</span></h3>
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
        <BackLink onClick={onBack} />
        <PageHeader title={<>Graduation <span className="coral-text">plans</span></>} />
        <SectionTabs label="Graduation plan sections" active={tab} onChange={setTab}
          tabs={[{ id: 'plans', label: 'Plans' }, { id: 'exams', label: 'Exit exams' }]} />
        {tab === 'exams' ? (isCoordinator ? <ExitExamRequests /> : <MyExitExams />) : <PlansTable isCoordinator={isCoordinator} userId={user.id} />}
      </main>
    </div>
  );
}
