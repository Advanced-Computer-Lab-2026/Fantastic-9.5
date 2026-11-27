import { useEffect, useId, useRef, useState } from 'react';
import { Icon } from './Icon.jsx';
import { IconButton } from './IconButton.jsx';
import { AdvisingValidationPanel } from './AdvisingValidationPanel.jsx';
import './ConfirmDialog.css';

const dateTime = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const formatDate = (value) => (value ? dateTime.format(new Date(value)) : '');
const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;

// Where a schedule stands in #80–#82 and what the checks allow. Rules (unchanged):
// - Share (#80): only an unprocessed, not yet shared schedule with no blocking validation issue.
// - Process (#81): a valid unprocessed schedule (shared or not) with no pending slot change, approval or payment choice.
// - Reopen (#82): a processed schedule, with a required reason.
function workflowState(schedule, validation) {
  const processed = Boolean(schedule.processedAt);
  const ready = Boolean(schedule.readyForReviewAt) && !processed;
  const checked = !validation.loading && !validation.error && validation.data?.scheduleVersion === schedule.version;
  const blocking = checked ? validation.data.blockingCount : 0;
  const blockers = validation.data?.processingBlockers ?? [];
  const stale = Boolean(validation.data) && validation.data.scheduleVersion !== schedule.version;
  return { processed, ready, checked, blocking, blockers, stale,
    valid: checked && blocking === 0, canProcess: checked && blocking === 0 && blockers.length === 0 };
}

// #82: reopening asks for the reason in a short dialog that says what will happen.
function ReopenDialog({ open, saving, onCancel, onReopen }) {
  const ref = useRef(null);
  const reasonId = useId();
  const [reason, setReason] = useState('');
  useEffect(() => {
    const dialog = ref.current;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);
  function cancel() { setReason(''); onCancel(); }
  return <dialog ref={ref} className="confirm-dialog reopen-dialog" aria-labelledby={`${reasonId}-title`}
    onCancel={(event) => { event.preventDefault(); if (!saving) cancel(); }}
    onClick={(event) => { if (event.target === ref.current && !saving) cancel(); }}>
    {open && <form onSubmit={async (event) => {
      event.preventDefault();
      if (await onReopen(reason.trim())) setReason('');
    }}>
      <h3 id={`${reasonId}-title`}>Reopen this schedule?</h3>
      <p>It goes back to Draft and is hidden from the student until it is completed, validated and shared again.
        Courses and reserved seats are kept.</p>
      <label className="form-label" htmlFor={reasonId}>Reason for reopening (required)</label>
      <textarea id={reasonId} className="form-input" value={reason} onChange={(event) => setReason(event.target.value)}
        required maxLength={500} rows={3} autoFocus disabled={saving} placeholder="What needs to change in this schedule?" />
      <p className="reopen-dialog-hint">{reason.length}/500 · The reason is saved in the schedule history.</p>
      <div className="confirm-actions">
        <button type="button" className="btn-ghost" disabled={saving} onClick={cancel}>Keep it processed</button>
        <button type="submit" className="btn-primary" disabled={saving || !reason.trim()}>{saving ? 'Reopening…' : 'Reopen schedule'}</button>
      </div>
    </form>}
  </dialog>;
}

// The builder's status bar (#80–#82), shown on every step: where the schedule stands, what the student
// can see, and the one next action for that state.
export function ScheduleStatusBar({ schedule, workflowStatus, validation, saving, confirm, onReady, onProcess, onReopen, onReload, onStep }) {
  const state = workflowState(schedule, validation);
  const [reopening, setReopening] = useState(false);

  async function markReady() {
    if (await confirm({ title: 'Share this schedule with the student?', confirmLabel: 'Share with student', cancelLabel: 'Cancel',
      message: 'The student will see the completed schedule as read-only and become eligible to request slot changes before the advising deadline. Draft editing will close.' })) await onReady();
  }
  async function process() {
    if (await confirm({ title: 'Process this schedule?', confirmLabel: 'Process schedule', cancelLabel: 'Keep reviewing',
      message: 'This finalizes the schedule and enables the student’s download. New pre-processing slot-change requests will close. Further edits will require reopening with a reason.' })) await onProcess();
  }
  async function reopen(reason) {
    const done = await onReopen(reason);
    if (done) setReopening(false);
    return done;
  }

  const tone = state.processed ? 'is-processed' : state.ready ? 'is-ready' : 'is-draft';
  const summary = state.processed
    ? `Final${schedule.processedAt ? ` since ${formatDate(schedule.processedAt)}` : ''}. The student can view and download it; slot-change requests are closed.`
    : state.ready
      ? `Shared${schedule.readyForReviewAt ? ` on ${formatDate(schedule.readyForReviewAt)}` : ''}. The student sees it read-only and can request slot changes until it is processed.`
      : 'Only staff can see this draft. Share it once every course and group is assigned and no blocking issue remains.';
  const pendingChecks = !state.checked && !validation.error && !state.stale;
  const hint = state.processed ? null
    : pendingChecks ? 'Checking the schedule…'
      : state.blocking ? `${plural(state.blocking, 'blocking issue')} to fix`
        : state.ready && state.blockers.length ? `${plural(state.blockers.length, 'item')} to resolve before processing`
          : null;

  return <section className={`schedule-status-bar ${tone}`} aria-label="Schedule status">
    <div className="schedule-status-main">
      <span className="schedule-status-chip"><span className="schedule-status-dot" aria-hidden="true" />{workflowStatus}</span>
      <p className="schedule-status-summary">{summary}</p>
    </div>
    <div className="schedule-status-actions">
      {state.stale && <span className="schedule-status-hint is-alert">Changed elsewhere
        <IconButton icon="refresh" label="Reload schedule" size="sm" disabled={saving} onClick={onReload} /></span>}
      {hint && <button type="button" className="link-button schedule-status-hint" onClick={() => onStep('process')}>
        {hint} <Icon name="chevronRight" size={16} /></button>}
      {state.processed && <button type="button" className="btn-ghost" disabled={saving} onClick={() => setReopening(true)}>
        <Icon name="undo" size={16} />Reopen schedule</button>}
      {!state.processed && !state.ready && <>
        <button type="button" className="btn-ghost" disabled={saving || !state.canProcess} onClick={process}
          title={state.canProcess ? 'Finalize without sharing for review first' : undefined}>Process now</button>
        <button type="button" className="btn-primary" disabled={saving || !state.valid} onClick={markReady}>
          <Icon name="send" size={16} />{saving ? 'Saving…' : 'Share with student'}</button>
      </>}
      {state.ready && <button type="button" className="btn-primary" disabled={saving || !state.canProcess} onClick={process}>
        <Icon name="check" size={16} />{saving ? 'Saving…' : 'Process schedule'}</button>}
    </div>
    <ReopenDialog open={reopening} saving={saving} onCancel={() => setReopening(false)} onReopen={reopen} />
  </section>;
}

function Gate({ ok, title, children }) {
  return <li className={`schedule-gate ${ok ? 'is-ok' : 'is-blocked'}`}>
    <span className="schedule-gate-icon" aria-hidden="true"><Icon name={ok ? 'check' : 'close'} size={14} /></span>
    <div><strong>{title}</strong>{children}</div>
  </li>;
}

// The builder's "Process" step: the two checkpoints before a schedule can be shared (#80, using the #79
// checks) and processed (#81), each item with the place to fix it. The actions live in the status bar.
export function ScheduleChecks({ schedule, validation, onStep }) {
  const state = workflowState(schedule, validation);
  if (state.processed) {
    return <div className="schedule-checks">
      <ul className="schedule-gates">
        <Gate ok title="Processed">
          <p>Finalized on {formatDate(schedule.processedAt) || 'an unknown date'}. The student can view and download this schedule.</p>
        </Gate>
      </ul>
      <p className="student-muted">To change it, reopen it from the status bar above. Reopening needs a reason and hides the schedule from the student until it is shared again.</p>
    </div>;
  }
  return <div className="schedule-checks">
    <section aria-labelledby="checks-share">
      <h5 id="checks-share" className="schedule-checks-title">
        {state.ready ? <><Icon name="check" size={16} />Shared with the student</> : 'Before sharing with the student'}
      </h5>
      <AdvisingValidationPanel validation={validation} onFix={onStep} />
    </section>
    <section aria-labelledby="checks-process">
      <h5 id="checks-process" className="schedule-checks-title">Before processing</h5>
      {!state.checked ? <p className="student-muted">Waiting for the schedule checks.</p> : <ul className="schedule-gates">
        <Gate ok={state.blocking === 0} title={state.blocking ? 'Fix the blocking issues above' : 'Schedule checks pass'} />
        {state.blockers.length === 0
          ? <Gate ok title="No pending decisions">
            <p>No pending slot-change request, mandatory-course removal, extra-hours decision or payment choice.</p>
          </Gate>
          : state.blockers.map((issue, index) => <Gate key={`${issue.type}-${index}`} ok={false} title={issue.message}>
            {['paymentChoice', 'settlement'].includes(issue.type) || /extra-hours/i.test(issue.message)
              ? <button type="button" className="link-button schedule-gate-link" onClick={() => onStep('extraHours')}>Open Extra hours</button>
              : <p>{issue.type === 'slotChange' ? 'Decide it in Pending slot-change requests, further down this page.'
                : 'A Coordinator decides it in Course removals.'}</p>}
          </Gate>)}
      </ul>}
    </section>
  </div>;
}
