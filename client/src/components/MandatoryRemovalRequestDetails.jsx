import { getRemovalRequestApi } from '../api/mandatoryRemovalsApi.js';
import { useConfirm } from '../hooks/useConfirm.js';
import { useMandatoryRemovals } from '../hooks/useMandatoryRemovals.js';
import { useRequestDetails } from '../hooks/useRequestDetails.js';
import { REMOVAL_STATUS_BADGES, REMOVAL_STATUS_LABELS, formatRemovalTimestamp, removalBasis } from '../utils/removalRequestFormat.js';
import { capitalize } from '../utils/scheduleFormat.js';
import { ConfirmDialog } from './ConfirmDialog.jsx';
import { EmptyState } from './EmptyState.jsx';
import { Icon } from './Icon.jsx';
import { LoadingState } from './LoadingState.jsx';
import { MandatoryRemovalDecision } from './MandatoryRemovalDecision.jsx';
import './MandatoryCourseRemovalSection.css';

function Fact({ icon, label, children }) {
  return <div className="request-fact">
    <Icon name={icon} size={18} />
    <div><dt>{label}</dt><dd>{children}</dd></div>
  </div>;
}

// The Coordinator's decision on a pending request (#69). Deciding needs the request's current version
// and whether the student's schedule is processed, which come from the student's removal records.
function DecisionStep({ data, onDecided }) {
  const removals = useMandatoryRemovals(data.student.userId, onDecided);
  const { confirm, dialogProps } = useConfirm();
  const request = removals.data?.requests.find((item) => item.id === data.id);

  return <li className="timeline-step is-current">
    <span className="timeline-marker"><Icon name="flag" size={16} /></span>
    <div className="timeline-body">
      <p className="timeline-title"><strong>Your decision</strong></p>
      {removals.error && <p className="alert-error" role="alert">{removals.error}</p>}
      {removals.loading ? <LoadingState label="Loading the decision form…" rows={2} />
        : !request ? <p className="student-muted">This request is no longer in the student&apos;s current term, so it can&apos;t be decided here.
          Open the student&apos;s Build schedule tab to review their removals.</p>
          : <>
            {removals.data.processed && <p className="removal-guidance">The student&apos;s schedule is processed. Reopen it in Build schedule before approving; you can still reject.</p>}
            <MandatoryRemovalDecision request={request} processed={removals.data.processed} saving={removals.saving}
              onDecide={removals.decide} confirm={confirm} />
          </>}
    </div>
    <ConfirmDialog {...dialogProps} />
  </li>;
}

// #68: one removal request on its own page: the facts at a glance, then what happened as a timeline
// (the advisor's request, then the decision, or the decision form while it is pending, #69).
export function MandatoryRemovalRequestDetails({ requestId }) {
  const { data, error, loading, reload } = useRequestDetails(requestId, getRemovalRequestApi);
  if (loading && !data) return <LoadingState label="Loading removal request…" />;
  if (error) return <EmptyState title="Couldn't open the removal request"
    action={<button type="button" className="btn-primary" onClick={reload}>Try again</button>}>
    {error}
  </EmptyState>;

  const decided = data.status !== 'pending';
  const approved = data.status === 'approved';

  return <article className="request-page" aria-label="Mandatory-course removal request details">
    <header className="request-header">
      <span className="record-eyebrow">Mandatory-course removal</span>
      <div className="request-title-row">
        <h2 className="record-title">{data.course.code}{data.course.name && <span className="request-title-name"> · {data.course.name}</span>}</h2>
        <span className={`badge ${REMOVAL_STATUS_BADGES[data.status]}`}>{REMOVAL_STATUS_LABELS[data.status]}</span>
      </div>
    </header>

    <div className="request-layout">
      <section className="card request-timeline-card" aria-labelledby="request-activity">
        <h3 id="request-activity">Activity</h3>
        <ol className="timeline">
          <li className="timeline-step">
            <span className="timeline-marker"><Icon name="send" size={16} /></span>
            <div className="timeline-body">
              <p className="timeline-title"><strong>{data.advisor?.fullName ?? 'An advisor'}</strong> requested the removal</p>
              <p className="timeline-time">{formatRemovalTimestamp(data.submittedAt)}</p>
              <p className="timeline-tags"><span className="badge badge-cloud">{removalBasis(data)}</span>
                {data.conflictingCourse && <span className="timeline-tag-note">Restricted pair with <strong>{data.conflictingCourse.code}</strong> · {data.conflictingCourse.name}</span>}
              </p>
              <blockquote className="timeline-quote">{data.reason}</blockquote>
            </div>
          </li>
          {decided ? <li className={`timeline-step ${approved ? 'is-approved' : 'is-rejected'}`}>
            <span className="timeline-marker"><Icon name={approved ? 'check' : 'close'} size={16} /></span>
            <div className="timeline-body">
              <p className="timeline-title"><strong>{data.decidedBy ?? 'The Coordinator'}</strong> {approved ? 'approved the removal' : 'rejected the request'}</p>
              <p className="timeline-time">{formatRemovalTimestamp(data.decidedAt)}</p>
              {data.decisionNote ? <blockquote className="timeline-quote">{data.decisionNote}</blockquote>
                : <p className="student-muted">No response note recorded.</p>}
              <p className="student-muted">{approved ? 'The course left the student’s mandatory list and unprocessed schedule.' : 'The course remains mandatory.'}</p>
            </div>
          </li> : <DecisionStep data={data} onDecided={reload} />}
        </ol>
      </section>

      <aside className="card request-facts-card" aria-label="Request summary">
        <dl className="request-facts">
          <Fact icon="user" label="Student">
            <a href={`#students/${data.student.userId}`} className="request-fact-link">{data.student.fullName}</a>
            <span className="request-fact-sub">{[data.student.studentId, data.student.email].filter(Boolean).join(' · ')}</span>
          </Fact>
          <Fact icon="users" label="Requesting advisor">
            {data.advisor ? data.advisor.fullName : 'Unknown advisor'}
            {data.advisor?.email && <span className="request-fact-sub">{data.advisor.email}</span>}
          </Fact>
          <Fact icon="calendar" label="Term">{data.term ? `${capitalize(data.term.season)} ${data.term.academicYear}` : 'Unavailable'}</Fact>
          <Fact icon="clock" label="Submitted (Cairo time)">{formatRemovalTimestamp(data.submittedAt)}</Fact>
        </dl>
      </aside>
    </div>
  </article>;
}
