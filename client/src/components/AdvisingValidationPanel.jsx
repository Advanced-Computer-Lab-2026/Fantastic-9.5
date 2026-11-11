import { LoadingState } from './LoadingState.jsx';
import { useDraftValidation } from '../hooks/useDraftValidation.js';

const issueLabels = {
  emptyDraft: 'Empty draft',
  missingMandatory: 'Missing mandatory course',
  missingSlot: 'Missing group',
  prerequisite: 'Prerequisite',
  unpublishedOffering: 'Unpublished offering',
  clash: 'Timetable clash',
  capacity: 'Capacity',
  creditHours: 'Credit hours',
};

// #79 Every validation issue in the draft, re-checked after each saved edit.
export function AdvisingValidationPanel({ studentId, version }) {
  const validation = useDraftValidation(studentId, version);
  const data = validation.data;
  return <section className="student-detail-list advising-validation" aria-live="polite">
    <div className="advising-draft-course-head">
      <h4>Validation issues</h4>
      <button type="button" className="btn-ghost btn-sm" disabled={validation.loading} onClick={validation.refresh}>
        {validation.loading ? 'Checking…' : 'Check again'}
      </button>
    </div>
    {validation.loading && !data ? <LoadingState label="Checking the draft…" />
      : validation.error ? <p className="alert-error" role="alert">{validation.error}</p>
        : !data.issues.length ? <p className="alert-success" role="status">No issues found. The draft is valid.</p>
          : <>
            <p className={data.blockingCount ? 'alert-error' : 'alert-success'} role="status">
              {data.blockingCount
                ? `${data.blockingCount} blocking issue${data.blockingCount === 1 ? '' : 's'} must be fixed before processing.`
                : 'No blocking issues.'}
              {data.warningCount ? ` ${data.warningCount} warning${data.warningCount === 1 ? '' : 's'} to review.` : ''}
            </p>
            <ul className="advising-validation-list">
              {data.issues.map((issue, index) => <li key={`${issue.type}-${index}`} className={`is-${issue.severity}`}>
                <span className={`badge ${issue.severity === 'blocking' ? 'advising-badge-blocking' : 'badge-butter'}`}>
                  {issue.severity === 'blocking' ? 'Blocking' : 'Warning'}
                </span>
                <strong>{issueLabels[issue.type] ?? 'Issue'}</strong>
                <span>{issue.message}</span>
              </li>)}
            </ul>
          </>}
  </section>;
}
