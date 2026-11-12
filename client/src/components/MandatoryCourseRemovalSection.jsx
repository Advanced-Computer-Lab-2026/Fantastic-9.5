import { useId, useState } from 'react';
import { useAuth } from '../hooks/useAuth.js';
import { useMandatoryRemovals } from '../hooks/useMandatoryRemovals.js';
import { useConfirm } from '../hooks/useConfirm.js';
import { ConfirmDialog } from './ConfirmDialog.jsx';
import { LoadingState } from './LoadingState.jsx';
import { MandatoryRemovalDecision } from './MandatoryRemovalDecision.jsx';
import './MandatoryCourseRemovalSection.css';

const basisLabels = { makeup1: 'First makeup', makeup2: 'Second makeup', completedHours: 'Completed-hours deferral', restrictedPair: 'Restricted-pair deferral' };

export function MandatoryCourseRemovalSection({ studentId, onChanged }) {
  const { user } = useAuth();
  const removals = useMandatoryRemovals(studentId, onChanged);
  const { confirm, dialogProps } = useConfirm();
  const prefix = useId();
  const [courseId, setCourseId] = useState('');
  const [reasonType, setReasonType] = useState('');
  const [conflictingCourse, setConflictingCourse] = useState('');
  const [reason, setReason] = useState('');
  const data = removals.data;
  const course = data?.courses.find((item) => item.courseId === courseId);
  const basis = course?.reasons.find((item) => item.value === reasonType);
  const pending = data?.requests.some((request) => request.courseId === courseId && !request.decision);
  async function submit(event) {
    event.preventDefault();
    if (await removals.submit({ courseId, reasonType, reason: reason.trim(),
      ...(reasonType === 'restrictedPair' && { conflictingCourse }) })) {
      setReason(''); setReasonType(''); setCourseId(''); setConflictingCourse('');
    }
  }
  return <section className="card student-detail-section removal-section" aria-labelledby={`${prefix}-title`} aria-busy={removals.saving}>
    <header className="removal-heading">
      <h3 id={`${prefix}-title`}>Mandatory-course removals</h3>
      <button type="button" className="btn-ghost btn-sm" onClick={removals.reload} disabled={removals.loading || removals.saving}>Refresh</button>
    </header>
    <p className="student-muted">Request an exception for a mandatory course. The course stays required until a Coordinator approves its removal.</p>
    {removals.notice && <p className="alert-success" role="status">{removals.notice}</p>}
    {removals.error && <p className="alert-error" role="alert">{removals.error} Use Refresh to load the latest records.</p>}
    {removals.loading ? <LoadingState label="Loading removal requests…" /> : data && <>
      <p className="student-muted">{data.term.season} {data.term.academicYear} · {data.completedHours} completed hours · {data.failedCourses} outstanding failed course{data.failedCourses === 1 ? '' : 's'}</p>
      {data.processed && <p className="removal-guidance">The schedule is processed. Reopen it in Build schedule before requesting or approving a removal. Pending requests can still be rejected.</p>}
      {user.role === 'advisor' && !data.processed && (data.courses.length ? <form onSubmit={submit} className="removal-form">
        <div className="removal-fields">
          <label className="removal-field"><span className="form-label">Mandatory course</span>
            <select className="form-input" required value={courseId} disabled={removals.saving} onChange={(event) => {
              setCourseId(event.target.value); setReasonType(''); setConflictingCourse('');
            }}><option value="">Choose a course</option>{data.courses.map((item) => <option value={item.courseId} key={item.courseId}>{item.code} · {item.name}</option>)}</select>
          </label>
          <label className="removal-field"><span className="form-label">Removal basis</span>
            <select className="form-input" required disabled={!course || removals.saving || pending} value={reasonType} onChange={(event) => { setReasonType(event.target.value); setConflictingCourse(''); }}>
              <option value="">Choose a basis</option>{course?.reasons.map((item) => <option value={item.value} key={item.value} disabled={!item.allowed}>{item.label}{item.allowed ? '' : ' · Not eligible'}</option>)}
            </select>
          </label>
        </div>
        {pending && <p className="removal-guidance" role="status">This course already has a Pending request. Its details are below.</p>}
        {basis && <p className="student-muted">{basis.explanation}</p>}
        {reasonType === 'restrictedPair' && <label className="removal-field"><span className="form-label">Other course in the restricted pair</span>
          <select className="form-input" required disabled={removals.saving} value={conflictingCourse} onChange={(event) => setConflictingCourse(event.target.value)}>
            <option value="">Choose the other course</option>{course.pairs.map((item) => <option key={item.courseId} value={item.courseId}>{item.code} · {item.name}</option>)}
          </select>
        </label>}
        <label className="removal-field"><span className="form-label">Reason for removal (required)</span>
          <textarea className="form-input" required rows={3} maxLength={1000} disabled={removals.saving} value={reason}
            onChange={(event) => setReason(event.target.value)} placeholder="Explain why this course should be removed and include the supporting circumstances." />
        </label>
        <button className="btn-primary" type="submit" disabled={removals.saving || !basis?.allowed || !reason.trim() || pending || reasonType === 'restrictedPair' && !conflictingCourse}>
          {removals.saving ? 'Submitting…' : 'Request removal'}
        </button>
      </form> : <p className="student-muted">No mandatory courses remain for a new removal request.</p>)}
      <div className="removal-requests">
        <h4>Requests for this student</h4>
        {!data.requests.length && <p className="student-muted">No removal requests have been submitted for this term.</p>}
        {data.requests.map((request) => <article key={request.id} className="removal-request">
          <header className="removal-heading"><strong>{request.code} · {request.name}</strong>
            <span className={`badge ${request.decision === 'approved' ? 'badge-mint' : request.decision === 'rejected' ? 'badge-cloud' : 'badge-butter'}`}>{request.decision ?? 'Pending'}</span>
          </header>
          <p className="student-muted">{basisLabels[request.reasonType] ?? 'Legacy removal reason'} · {request.requestedBy} · {new Date(request.createdAt).toLocaleDateString()}</p>
          {request.conflictingCourse && <p>Other course: {request.conflictingCourse.code} · {request.conflictingCourse.name}</p>}
          <p className="removal-reason">{request.reason}</p>
          {request.decision && <p className="removal-reason"><strong>{request.decidedBy ?? 'Coordinator'}’s response:</strong> {request.decisionNote || 'No response note recorded.'}</p>}
          {!request.decision && user.role === 'coordinator' && <MandatoryRemovalDecision request={request} processed={data.processed}
            saving={removals.saving} onDecide={removals.decide} confirm={confirm} />}
        </article>)}
      </div>
    </>}
    <ConfirmDialog {...dialogProps} />
  </section>;
}
