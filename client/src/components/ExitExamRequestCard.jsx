import { useState } from 'react';
import { Icon } from './Icon.jsx';
import { EXIT_EXAM_REASONS, EXIT_EXAM_STATUS } from '../utils/graduationPlanFormat.js';
import './ExitExamRequestCard.css';

const formatDate = (value) => (value ? new Date(value).toLocaleDateString() : '');
const LONG_REASON = 220;

// One exit-exam request (#108) with its status and, once decided, the Coordinator's response (#109, #115), laid
// out the same everywhere: course and status, who asked and when, the reason (clamped when long), then the
// response in its own coloured box. `showStudent` names the student (staff lists); `action` is a link or button
// for the footer; `children` is the Coordinator's decision form while the request awaits a decision.
export function ExitExamRequestCard({ request, showStudent = false, action, children, className = '' }) {
  const [expanded, setExpanded] = useState(false);
  const info = EXIT_EXAM_STATUS[request.status] ?? EXIT_EXAM_STATUS.pending;
  const label = request.status === 'pending' ? 'Awaiting decision' : info.label;
  const long = (request.reason ?? '').length > LONG_REASON;
  const decided = request.status === 'approved' || request.status === 'rejected';

  return (
    <article className={`exam-card ${className}`.trim()} aria-label={`Exit exam ${request.course.code}, ${label}`}>
      <header className="exam-card-head">
        <div className="exam-card-title">
          {showStudent && <span className="exam-card-student">{request.student?.fullName ?? 'Unknown student'}</span>}
          <h3><span className="exam-card-code">{request.course.code}</span> {request.course.name}</h3>
        </div>
        <span className={`badge badge-with-icon ${info.badge}`}><Icon name={info.icon} size={14} />{label}</span>
      </header>

      <p className="exam-card-meta">
        {EXIT_EXAM_REASONS[request.reasonType] ?? EXIT_EXAM_REASONS.other}
        <span aria-hidden="true"> · </span>Requested {formatDate(request.createdAt)}
        {request.requestedBy ? ` by ${request.requestedBy.fullName}` : ''}
      </p>

      <div className="exam-card-reason">
        <span className="exam-card-label">Reason</span>
        <p className={long && !expanded ? 'exam-card-clamped' : undefined}>{request.reason}</p>
        {long && (
          <button type="button" className="link-button exam-card-more" aria-expanded={expanded}
            onClick={() => setExpanded((open) => !open)}>{expanded ? 'Show less' : 'Show full reason'}</button>
        )}
      </div>

      {decided && (
        <div className={`exam-card-response exam-card-response-${request.status}`}>
          <span className="exam-card-label">
            <Icon name={info.icon} size={14} />Coordinator’s response{request.decidedAt ? ` · ${formatDate(request.decidedAt)}` : ''}
          </span>
          <p>{request.responseNote || 'No note was given.'}</p>
        </div>
      )}
      {request.status === 'pending' && !children && (
        <p className="exam-card-response exam-card-response-pending">
          <Icon name="clock" size={14} />Waiting for the Coordinator’s decision.</p>
      )}

      {children && <div className="exam-card-decide">{children}</div>}
      {action && <footer className="exam-card-actions">{action}</footer>}
    </article>
  );
}
