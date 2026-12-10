import './AdvisingWork.css';
import { useState } from 'react';
import { useAdvisingWork } from '../hooks/useAdvisingWork.js';
import { useConfirm } from '../hooks/useConfirm.js';
import { ConfirmDialog } from './ConfirmDialog.jsx';
import { IconButton } from './IconButton.jsx';
import { LoadingState } from './LoadingState.jsx';
import { capitalize, sessionsLabel } from '../utils/scheduleFormat.js';

// One pending request: what approving does right now (enroll, or waitlist when the group is full).
function CourseRequestItem({ request, busy, onDecide }) {
  const [responseNote, setNote] = useState('');
  const { course, group } = request;
  const name = group ? `${capitalize(request.slotType)} ${String(group.groupNumber).padStart(2, '0')}` : capitalize(request.slotType);
  const blocked = !group || group.clashes.length > 0;
  return <div className="course-request">
    <h3>{course ? `${course.code} · ${course.name}` : 'Removed course'} — {name}</h3>
    {group && <p>{sessionsLabel(group.sessions)} · {group.remaining > 0 ? `${group.remaining} of ${group.capacity} seats left` : 'Full'}
      {course && ` · ${course.creditHours} credit hours`}</p>}
    {group?.clashes.length > 0 && <p className="alert-error">Clashes with {group.clashes.join(', ')}. It cannot be approved.</p>}
    {!group && <p className="alert-error">This group no longer exists. Reject the request so the student can ask for another.</p>}
    <p>Student note: {request.note || 'None'}</p>
    {!blocked && <p className="form-hint">{request.onApprove === 'enrolled'
      ? 'Approving adds this group to the student’s schedule now.'
      : 'This group is full. Approving puts the student on its waitlist; they get a seat when one opens or through Coordinator seating.'}</p>}
    <label className="form-group"><span className="form-label">Response (optional)</span>
      <input className="form-input" value={responseNote} maxLength={500} disabled={busy} onChange={(event) => setNote(event.target.value)} /></label>
    <div className="form-actions">
      <button className="btn-danger" type="button" disabled={busy} onClick={() => onDecide(request, 'rejected', responseNote)}>Reject</button>
      <button className="btn-primary" type="button" disabled={busy || blocked} onClick={() => onDecide(request, 'approved', responseNote)}>
        {request.onApprove === 'waitlisted' ? 'Approve and add to waitlist' : 'Approve and enroll'}</button>
    </div>
  </div>;
}

// Advisor (or Coordinator) review of a student's requests for groups of courses not yet scheduled.
export function CourseRequestReview({ student, onDecided }) {
  const { data, error, notice, busy, act, refresh } = useAdvisingWork(student + '/course-requests');
  const { confirm, dialogProps } = useConfirm();
  async function decide(request, status, responseNote) {
    if (busy) return;
    if (status === 'rejected' && !(await confirm({
      title: `Reject the ${request.course?.code ?? 'course'} request?`,
      message: 'The student is told and sees your response. This cannot be undone.',
      confirmLabel: 'Reject request', cancelLabel: 'Keep reviewing', destructive: true,
    }))) return;
    const message = status === 'rejected' ? 'Request rejected.'
      : request.onApprove === 'waitlisted' ? 'Request approved. The student is on the group’s waitlist.' : 'Request approved. The group was added to the schedule.';
    if (await act('course-requests/' + request.id + '/decision', 'PATCH', { status, responseNote }, message)) onDecided?.();
  }
  return <section className="card advising-work"><h2>Course requests</h2>
    {error && <div className="alert-error" role="alert">{error} <IconButton icon="refresh" label="Retry course requests" size="sm" onClick={refresh} /></div>}
    {notice && <p className="alert-success" role="status">{notice}</p>}
    {!data && !error && <LoadingState label="Loading course requests…" />}
    {data?.length === 0 && <p>No pending course requests.</p>}
    {data?.map((request) => <CourseRequestItem key={request.id} request={request} busy={busy} onDecide={decide} />)}
    <ConfirmDialog {...dialogProps} />
  </section>;
}
