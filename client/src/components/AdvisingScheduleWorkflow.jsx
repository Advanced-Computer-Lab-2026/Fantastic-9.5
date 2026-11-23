import { useId, useState } from 'react';
import { IconButton } from './IconButton.jsx';
import { AdvisingValidationPanel } from './AdvisingValidationPanel.jsx';

// The schedule builder's "Process" step: checks, then the actions for the current state
// (share with the student, process, or reopen a processed schedule).
export function AdvisingScheduleWorkflow({ schedule, validation, saving, confirm, onReady, onProcess, onReopen, onReload }) {
  const [reopening, setReopening] = useState(false);
  const [reason, setReason] = useState('');
  const reasonId = useId();
  const processed = Boolean(schedule.processedAt);
  const ready = Boolean(schedule.readyForReviewAt) && !processed;
  const checked = !validation.loading && !validation.error && validation.data?.scheduleVersion === schedule.version;
  const valid = checked && validation.data.blockingCount === 0;
  const stale = validation.data && validation.data.scheduleVersion !== schedule.version;
  const blockers = validation.data?.processingBlockers ?? [];

  async function markReady() {
    if (await confirm({ title: 'Share this schedule with the student?', confirmLabel: 'Share with student', cancelLabel: 'Cancel',
      message: 'The student will see the completed schedule as read-only and become eligible to request slot changes before the advising deadline. Draft editing will close.' })) await onReady();
  }

  async function process() {
    if (await confirm({ title: 'Process this schedule?', confirmLabel: 'Process schedule', cancelLabel: 'Keep reviewing',
      message: 'This finalizes the schedule and enables the student’s download. New pre-processing slot-change requests will close. Further edits will require reopening with a reason.' })) await onProcess();
  }

  async function reopen(event) {
    event.preventDefault();
    if (await onReopen(reason.trim())) { setReopening(false); setReason(''); }
  }

  if (processed) {
    return <div className="advising-workflow" aria-busy={saving}>
      {!reopening ? <div className="advising-workflow-actions">
        <button type="button" className="btn-primary" disabled={saving} onClick={() => setReopening(true)}>Reopen schedule</button>
      </div> : <form className="advising-reopen-form" onSubmit={reopen}>
        <label className="form-label" htmlFor={reasonId}>Reason for reopening <span>(required)</span></label>
        <textarea id={reasonId} className="form-input" value={reason} onChange={(event) => setReason(event.target.value)}
          required maxLength={500} rows={3} autoFocus disabled={saving} aria-describedby={`${reasonId}-hint`}
          placeholder="What needs to change in this schedule?" />
        <p className="student-muted" id={`${reasonId}-hint`}>Reopening returns the schedule to Draft and immediately hides it from the student. Your reason is kept in the activity history.</p>
        <div className="advising-workflow-actions">
          <button type="submit" className="btn-primary" disabled={saving || !reason.trim()}>{saving ? 'Reopening…' : 'Reopen schedule'}</button>
          <button type="button" className="btn-ghost" disabled={saving} onClick={() => { setReopening(false); setReason(''); }}>Cancel</button>
        </div>
      </form>}
    </div>;
  }

  return <div className="advising-workflow" aria-busy={saving}>
    <AdvisingValidationPanel validation={validation} />
    {stale && <div className="alert-error" role="alert">
      <p>This schedule changed in another session. Reload it to review the latest version.</p>
      <IconButton icon="refresh" label="Reload schedule" size="sm" disabled={saving} onClick={onReload} />
    </div>}
    {blockers.length > 0 && <section className="builder-subsection advising-processing-blockers" role="status">
      <h5>Resolve before processing</h5>
      <ul>{blockers.map((issue, index) => <li key={`${issue.type}-${index}`}>{issue.message}</li>)}</ul>
    </section>}
    <div className="advising-workflow-actions">
      {!ready && <button type="button" className="btn-primary" disabled={saving || !valid} onClick={markReady}>
        {saving ? 'Saving…' : 'Share with student'}
      </button>}
      <button type="button" className={ready ? 'btn-primary' : 'btn-ghost'} disabled={saving || !valid || blockers.length > 0} onClick={process}>
        {saving && ready ? 'Saving…' : 'Process schedule'}
      </button>
    </div>
  </div>;
}
