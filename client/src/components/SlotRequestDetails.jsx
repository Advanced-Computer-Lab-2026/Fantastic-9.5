import { LoadingState } from './LoadingState.jsx';
import { Comparison } from './SlotRequestReview.jsx';
import { getSlotChangeRequestApi } from '../api/slotChangeRequestsApi.js';
import { useRequestDetails } from '../hooks/useRequestDetails.js';
import { capitalize } from '../utils/scheduleFormat.js';
import { componentLabel, formatDateTime, sessionsText, SLOT_REQUEST_STATUS_BADGES, SLOT_REQUEST_STATUS_LABELS } from '../utils/slotRequestFormat.js';

function Field({ label, children }) {
  return <div className="slot-request-field"><span className="form-label">{label}</span><p>{children}</p></div>;
}

// #46: everything about the selected request. A pending request also shows the comparison with
// alternatives (#47) and the approve / reject actions (#48).
export function SlotRequestDetails({ requestId, onResolved }) {
  const { data, error, loading, reload } = useRequestDetails(requestId, getSlotChangeRequestApi);
  if (loading) return <LoadingState label="Loading request…" />;
  if (error) return <div className="card"><p className="alert-error" role="alert">{error}</p>
    <button type="button" className="btn-ghost" onClick={reload}>Try again</button></div>;
  return <article className="card slot-request-details" aria-label="Slot-change request details">
    <div className="slot-request-details-head">
      <div>
        <span className="record-eyebrow">Slot-change request</span>
        <h2 className="record-title">{data.course.code} · {componentLabel(data)}</h2>
      </div>
      <span className={`badge ${SLOT_REQUEST_STATUS_BADGES[data.status]}`}>{SLOT_REQUEST_STATUS_LABELS[data.status]}</span>
    </div>
    <div className="slot-request-field-grid">
      <Field label="Student">{data.student.fullName} · {data.student.studentId}<br /><span className="text-muted">{data.student.email}</span></Field>
      <Field label="Advisor">{data.advisor ? <>{data.advisor.fullName}<br /><span className="text-muted">{data.advisor.email}</span></> : 'No advisor was assigned'}</Field>
      <Field label="Course">{data.course.code} · {data.course.name}</Field>
      <Field label="Component">{capitalize(data.slotType)}</Field>
      <Field label="Current group">{data.currentGroup ? `Group ${data.currentGroup.groupNumber} · ${sessionsText(data.currentGroup.sessions)}` : 'This group no longer exists'}</Field>
      <Field label="Submitted">{formatDateTime(data.submittedAt)}</Field>
      <Field label="Student's preference">{data.preferenceNote || 'None given'}</Field>
    </div>
    {!data.canReview && <section className="slot-request-outcome" aria-label="Decision">
      <h3>{data.status === 'withdrawn' ? 'Withdrawn by the student' : 'Decision'}</h3>
      {data.status !== 'withdrawn' && <div className="slot-request-field-grid">
        {data.replacementGroup && <Field label="Replacement group">Group {data.replacementGroup.groupNumber} · {sessionsText(data.replacementGroup.sessions)}</Field>}
        <Field label="Decided by">{data.respondedBy ? `${data.respondedBy.fullName} (${capitalize(data.respondedBy.role)})` : '—'}</Field>
        <Field label="Decided on">{data.respondedAt ? formatDateTime(data.respondedAt) : '—'}</Field>
        <Field label="Response note">{data.responseNote || 'No note'}</Field>
      </div>}
    </section>}
    {data.canReview && <section className="slot-request-review" aria-label="Review this request">
      <h3>Review this request</h3>
      <Comparison id={data.id} resolved={onResolved} />
    </section>}
  </article>;
}
