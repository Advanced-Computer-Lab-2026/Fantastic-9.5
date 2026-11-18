import { useId, useState } from 'react';
import { AdvisingValidationPanel } from './AdvisingValidationPanel.jsx';

export function AdvisingScheduleWorkflow({ schedule, status, validation, saving, confirm, onReady, onProcess, onReopen, onReload }) {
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
    if (await confirm({ title: 'Share this schedule for review?', confirmLabel: 'Mark ready for review', cancelLabel: 'Cancel',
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

  return <section className="advising-workflow" aria-label="Schedule review and processing" aria-busy={saving}>
    <header className="advising-workflow-heading">
      <h4>Review and processing</h4>
      <span className={`badge ${processed ? 'badge-mint' : ready || status === 'Reopened' ? 'badge-butter' : 'badge-cloud'}`}>{status}</span>
    </header>
    <p className="student-muted">{processed
      ? 'Final schedule. The student can view and download it. Reopen it to make further changes.'
      : ready ? 'The student can view this schedule as read-only. Resolve outstanding requests and decisions before processing.'
        : 'Private draft. Complete the courses and groups, then share the schedule for student review.'}</p>

    {!processed && <>
      <div className="advising-workflow-actions">
        {!ready && <button type="button" className="btn-primary" disabled={saving || !valid} onClick={markReady}>
          {saving ? 'Saving…' : 'Mark Ready for Student Review'}
        </button>}
        <button type="button" className={ready ? 'btn-primary' : 'btn-ghost'} disabled={saving || !valid || blockers.length > 0} onClick={process}>
          {saving ? 'Saving…' : 'Process schedule'}
        </button>
      </div>
      <AdvisingValidationPanel validation={validation} />
      {stale && <div className="alert-error" role="alert">
        <p>This schedule changed in another session. Reload it to review the latest version.</p>
        <button type="button" className="btn-ghost btn-sm" disabled={saving} onClick={onReload}>Reload schedule</button>
      </div>}
      {blockers.length > 0 && <div className="advising-processing-blockers" role="status">
        <h4>Before processing</h4>
        <ul>{blockers.map((issue, index) => <li key={`${issue.type}-${index}`}>{issue.message}</li>)}</ul>
        {!ready && <p className="student-muted">These decisions do not prevent sharing a valid schedule for review.</p>}
      </div>}
      {!valid && !validation.loading && !stale && <p className="student-muted">Resolve the validation issues and check again to enable these actions.</p>}
    </>}

    {processed && !reopening && <button type="button" className="btn-ghost" disabled={saving} onClick={() => setReopening(true)}>
      Reopen schedule
    </button>}
    {processed && reopening && <form className="advising-reopen-form" onSubmit={reopen}>
      <label className="form-label" htmlFor={reasonId}>Reason for reopening <span>(required)</span></label>
      <textarea id={reasonId} className="form-input" value={reason} onChange={(event) => setReason(event.target.value)}
        required maxLength={500} rows={3} autoFocus disabled={saving} aria-describedby={`${reasonId}-hint`}
        placeholder="Explain what needs to change in this schedule." />
      <p className="student-muted" id={`${reasonId}-hint`}>Reopening returns the schedule to Draft and immediately hides it from the student. Your reason is kept in the activity history.</p>
      <div className="advising-workflow-actions">
        <button type="submit" className="btn-primary" disabled={saving || !reason.trim()}>{saving ? 'Reopening…' : 'Reopen as Draft'}</button>
        <button type="button" className="btn-ghost" disabled={saving} onClick={() => { setReopening(false); setReason(''); }}>Cancel</button>
      </div>
    </form>}
  </section>;
}
