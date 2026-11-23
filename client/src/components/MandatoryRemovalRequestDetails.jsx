import { getRemovalRequestApi } from '../api/mandatoryRemovalsApi.js';
import { useRequestDetails } from '../hooks/useRequestDetails.js';
import { REMOVAL_STATUS_BADGES, REMOVAL_STATUS_LABELS, formatRemovalTimestamp, removalBasis } from '../utils/removalRequestFormat.js';
import { capitalize } from '../utils/scheduleFormat.js';
import { EmptyState } from './EmptyState.jsx';
import { LoadingState } from './LoadingState.jsx';
import './MandatoryCourseRemovalSection.css';

function Field({ label, children }) {
  return <div className="removal-field"><dt className="form-label">{label}</dt><dd>{children}</dd></div>;
}

export function MandatoryRemovalRequestDetails({ requestId }) {
  const { data, error, loading, reload } = useRequestDetails(requestId, getRemovalRequestApi);
  if (loading) return <LoadingState label="Loading removal request…" />;
  if (error) return <EmptyState title="Couldn't open the removal request"
    action={<button type="button" className="btn-primary" onClick={reload}>Try again</button>}>
    {error}
  </EmptyState>;

  return <article className="card removal-section" aria-label="Mandatory-course removal request details">
    <header className="removal-heading">
      <div>
        <span className="record-eyebrow">Course removal request</span>
        <h2 className="record-title">{data.course.code}{data.course.name && ` · ${data.course.name}`}</h2>
      </div>
      <span className={`badge ${REMOVAL_STATUS_BADGES[data.status]}`}>{REMOVAL_STATUS_LABELS[data.status]}</span>
    </header>
    <dl className="removal-fields">
      <Field label="Student">{data.student.fullName}{data.student.studentId && ` · ${data.student.studentId}`}</Field>
      <Field label="Requesting Advisor">{data.advisor ? data.advisor.fullName : 'Unknown advisor'}</Field>
      <Field label="Term">{data.term ? `${capitalize(data.term.season)} ${data.term.academicYear}` : 'Unavailable'}</Field>
      <Field label="Submitted (Cairo)">{formatRemovalTimestamp(data.submittedAt)}</Field>
      <Field label="Removal basis">{removalBasis(data)}</Field>
      {data.conflictingCourse && <Field label="Other course in the restricted pair">
        {data.conflictingCourse.code} · {data.conflictingCourse.name}
      </Field>}
    </dl>
    <section className="removal-request">
      <h3>Advisor&apos;s reason</h3>
      <p className="removal-reason">{data.reason}</p>
    </section>
    {data.status !== 'pending' && <section className="removal-request">
      <h3>Decision</h3>
      <dl className="removal-fields">
        <Field label="Decided by">{data.decidedBy ?? 'Unknown Coordinator'}</Field>
        <Field label="Decided (Cairo)">{formatRemovalTimestamp(data.decidedAt)}</Field>
      </dl>
      <p className="removal-reason">{data.decisionNote || 'No response note recorded.'}</p>
    </section>}
  </article>;
}
