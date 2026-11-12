import { useId, useState } from 'react';
import { seasonsLabel } from '../utils/graduationPlanFormat.js';

const REASONS = {
  notOffered: 'Not offered in an upcoming Winter, Spring or Summer term',
  noValidPlacement: 'No valid placement remains before graduation',
  other: 'Other reason',
};
const STATUS_BADGES = { pending: 'badge-butter', approved: 'badge-mint', rejected: 'badge-cloud' };
const MIN_REASON_LENGTH = 15;

// #108: request an exit exam for the student's single remaining failed course, and list
// earlier requests with their derived status. `exitExam` is the useExitExamRequests result, owned
// by the page so its tab label can show the request status.
export function ExitExamRequestSection({ exitExam }) {
  const { data, loading, error, refresh, requestExitExam, sending, sendError, sent } = exitExam;
  const [reasonType, setReasonType] = useState('notOffered');
  const [reason, setReason] = useState('');
  const reasonId = useId();
  const typeId = useId();
  const tooShort = reason.trim().length < MIN_REASON_LENGTH;

  async function submit(event) {
    event.preventDefault();
    if (await requestExitExam({ course: data.course.id, reasonType, reason })) setReason('');
  }

  return <section className="card plan-section" aria-labelledby="exit-exam-heading">
    <div className="plan-section-heading"><h2 id="exit-exam-heading">Exit exam</h2>
      {data?.requests.length ? <span>{data.requests.length} {data.requests.length === 1 ? 'request' : 'requests'}</span> : null}</div>
    <p className="plan-muted">When exactly one remaining failed course cannot be repeated before graduation, ask the
      Coordinator to replace it with an exit exam. An approved exam lets the plan leave that course unassigned.</p>

    {loading && <p className="plan-muted" role="status">Checking failed courses…</p>}
    {error && <div className="plan-alert"><p className="alert-error" role="alert">{error}</p>
      <button type="button" className="btn-ghost plan-alert-action" onClick={refresh}>Try again</button></div>}
    {sent && <p className="alert-success plan-alert" role="status">Exit-exam request sent. It is pending the Coordinator’s decision.</p>}

    {data && (data.eligible ? <form className="exit-exam-form" onSubmit={submit} noValidate>
      <p className="exit-exam-course"><strong>{data.course.code} · {data.course.name}</strong>
        <span>{data.course.creditHours} credit hours · offered in {seasonsLabel(data.course.offeringSeasons)}</span></p>
      <div className="form-group">
        <label className="form-label" htmlFor={typeId}>Why it cannot be placed</label>
        <select id={typeId} className="form-input" value={reasonType} disabled={sending}
          onChange={(event) => setReasonType(event.target.value)}>
          {Object.entries(REASONS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </div>
      <div className="form-group">
        <label className="form-label" htmlFor={reasonId}>Explanation</label>
        <textarea id={reasonId} className="form-input exit-exam-reason" rows={3} maxLength={1000} value={reason}
          disabled={sending} onChange={(event) => setReason(event.target.value)}
          placeholder="For example: offered only in Winter, and the remaining Winter terms are needed for its prerequisites." />
        <span className="plan-muted">{tooShort ? `At least ${MIN_REASON_LENGTH} characters.` : `${reason.trim().length} / 1000`}</span>
      </div>
      {sendError && <p className="alert-error plan-alert" role="alert">{sendError}</p>}
      <div className="plan-actions">
        <button type="submit" className="btn-primary" disabled={sending || tooShort}>
          {sending ? 'Sending…' : 'Request exit exam'}</button>
      </div>
    </form> : <p className="plan-notice plan-alert" role="status">{data.message}</p>)}

    {data?.requests.length > 0 && <ul className="exit-exam-list">{data.requests.map((request) => <li key={request.id}>
      <div><strong>{request.course.code}</strong> · {REASONS[request.reasonType]}
        <span className={`badge ${STATUS_BADGES[request.status]}`}>{request.status}</span></div>
      <p>{request.reason}</p>
      {request.responseNote && <p className="plan-muted"><strong>Coordinator’s note:</strong> {request.responseNote}</p>}
      <span className="plan-muted">Requested {request.requestedBy ? `by ${request.requestedBy.fullName} ` : ''}
        on {new Date(request.createdAt).toLocaleString()}</span>
    </li>)}</ul>}
  </section>;
}
