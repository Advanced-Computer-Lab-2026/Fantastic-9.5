import { ExitExamRequestForm } from './ExitExamRequestForm.jsx';
import { ExitExamRequestCard } from './ExitExamRequestCard.jsx';

// #108: request an exit exam for the student's single remaining failed course, and list
// earlier requests with their derived status. `exitExam` is the useExitExamRequests result, owned
// by the workspace so its tab label and the planner's exit-exam branch can show the request status.
export function ExitExamRequestSection({ exitExam }) {
  const { data, loading, error, refresh, requestExitExam, sending, sendError, sent } = exitExam;

  return <section className="card plan-section" aria-labelledby="exit-exam-heading">
    <div className="plan-section-heading"><h2 id="exit-exam-heading">Exit exam</h2>
      {data?.requests.length ? <span>{data.requests.length} {data.requests.length === 1 ? 'request' : 'requests'}</span> : null}</div>
    <p className="plan-muted">When exactly one remaining failed course cannot be repeated before graduation, ask the
      Coordinator to replace it with an exit exam. An approved exam lets the plan leave that course unassigned.
      The request also shows on the plan line as the Exit exam branch.</p>

    {loading && <p className="plan-muted" role="status">Checking failed courses…</p>}
    {error && <div className="plan-alert"><p className="alert-error" role="alert">{error}</p>
      <button type="button" className="btn-ghost plan-alert-action" onClick={refresh}>Try again</button></div>}
    {sent && <p className="alert-success plan-alert" role="status">Exit-exam request sent. It is pending the Coordinator’s decision.</p>}

    {data && (data.eligible
      ? <ExitExamRequestForm course={data.course} sending={sending} sendError={sendError} onSubmit={requestExitExam} />
      : <p className="plan-notice plan-alert" role="status">{data.message}</p>)}

    {data?.requests.length > 0 && <div className="exit-exam-list">
      {data.requests.map((request) => <ExitExamRequestCard key={request.id} request={request} />)}
    </div>}
  </section>;
}
