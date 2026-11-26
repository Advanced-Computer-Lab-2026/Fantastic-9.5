import { useId, useState } from 'react';
import { EXIT_EXAM_REASONS, seasonsLabel } from '../utils/graduationPlanFormat.js';

const MIN_REASON_LENGTH = 15;

// #108 request form for the student's single remaining failed course. Used in the Exit exam section and in the
// planner's dialog, which pre-fills the reason from the stops that refused the course. `onSubmit` returns true
// when the request was sent.
export function ExitExamRequestForm({ course, sending, sendError, onSubmit, initialReasonType = 'notOffered', initialReason = '', onCancel }) {
  const [reasonType, setReasonType] = useState(initialReasonType);
  const [reason, setReason] = useState(initialReason);
  const reasonId = useId();
  const typeId = useId();
  const tooShort = reason.trim().length < MIN_REASON_LENGTH;

  async function submit(event) {
    event.preventDefault();
    if (await onSubmit({ course: course.id, reasonType, reason })) setReason('');
  }

  return (
    <form className="exit-exam-form" onSubmit={submit} noValidate>
      <p className="exit-exam-course"><strong>{course.code} · {course.name}</strong>
        <span>{course.creditHours} credit hours · offered in {seasonsLabel(course.offeringSeasons)}</span></p>
      <div className="form-group">
        <label className="form-label" htmlFor={typeId}>Why it cannot be placed</label>
        <select id={typeId} className="form-input" value={reasonType} disabled={sending}
          onChange={(event) => setReasonType(event.target.value)}>
          {Object.entries(EXIT_EXAM_REASONS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </div>
      <div className="form-group">
        <label className="form-label" htmlFor={reasonId}>Explanation</label>
        <textarea id={reasonId} className="form-input exit-exam-reason" rows={4} maxLength={1000} value={reason}
          disabled={sending} onChange={(event) => setReason(event.target.value)}
          placeholder="For example: offered only in Winter, and the remaining Winter terms are needed for its prerequisites." />
        <span className="plan-muted">{tooShort ? `At least ${MIN_REASON_LENGTH} characters.` : `${reason.trim().length} / 1000`}</span>
      </div>
      {sendError && <p className="alert-error plan-alert" role="alert">{sendError}</p>}
      <div className="plan-actions">
        <button type="submit" className="btn-primary" disabled={sending || tooShort}>
          {sending ? 'Sending…' : 'Request exit exam'}</button>
        {onCancel && <button type="button" className="btn-ghost" disabled={sending} onClick={onCancel}>Cancel</button>}
      </div>
    </form>
  );
}
