import { Icon } from './Icon.jsx';
import { IconButton } from './IconButton.jsx';
import { LoadingState } from './LoadingState.jsx';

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

// The builder step where each kind of issue is fixed.
const FIX_STEP = {
  emptyDraft: ['courses', 'Courses'], missingMandatory: ['courses', 'Courses'], prerequisite: ['courses', 'Courses'],
  unpublishedOffering: ['courses', 'Courses'], creditHours: ['courses', 'Courses'],
  missingSlot: ['groups', 'Groups'], clash: ['groups', 'Groups'], capacity: ['groups', 'Groups'],
};

function IssueList({ issues, severity, onFix }) {
  return <ul className="advising-validation-list">
    {issues.map((issue, index) => {
      const fix = FIX_STEP[issue.type];
      return <li key={`${issue.type}-${index}`} className={`is-${severity}`}>
        <span className="advising-issue-icon" aria-hidden="true"><Icon name={severity === 'blocking' ? 'close' : 'alert'} size={14} /></span>
        <div className="advising-issue-text">
          <strong>{issueLabels[issue.type] ?? 'Issue'}<span className="visually-hidden"> ({severity === 'blocking' ? 'blocking' : 'warning'})</span></strong>
          <span>{issue.message}</span>
        </div>
        {onFix && fix && <button type="button" className="link-button advising-issue-fix" onClick={() => onFix(fix[0])}>
          Fix in {fix[1]} <Icon name="chevronRight" size={14} /></button>}
      </li>;
    })}
  </ul>;
}

// #79 Every validation issue in the draft, re-checked after each saved edit: blocking issues first,
// then warnings. `onFix(step)` adds a link to the builder step where each issue is fixed.
export function AdvisingValidationPanel({ validation, onFix }) {
  const data = validation.data;
  const blocking = data?.issues.filter((issue) => issue.severity === 'blocking') ?? [];
  const warnings = data?.issues.filter((issue) => issue.severity !== 'blocking') ?? [];
  return <section className="builder-subsection advising-validation" aria-live="polite">
    <div className="builder-subsection-head">
      <p className="advising-validation-summary" role="status">
        {validation.loading || !data ? 'Checking the schedule…'
          : !data.issues.length ? 'All required courses and groups are assigned. No validation issues found.'
            : `${data.blockingCount ? `${data.blockingCount} blocking issue${data.blockingCount === 1 ? '' : 's'} must be fixed before review or processing.` : 'No blocking issues.'}`
              + `${data.warningCount ? ` ${data.warningCount} warning${data.warningCount === 1 ? '' : 's'} to review.` : ''}`}
      </p>
      <IconButton icon="refresh" label="Run checks again" size="sm" busy={validation.loading} onClick={validation.refresh} />
    </div>
    {validation.loading || !data && !validation.error ? <LoadingState label="Checking the schedule…" />
      : validation.error ? <p className="alert-error" role="alert">{validation.error}</p>
        : !data.issues.length ? <ul className="advising-validation-list">
          <li className="is-ok"><span className="advising-issue-icon" aria-hidden="true"><Icon name="check" size={14} /></span>
            <div className="advising-issue-text"><strong>Complete and valid</strong>
              <span>Every required course and lecture, tutorial and lab group is assigned.</span></div></li>
        </ul> : <>
          {blocking.length > 0 && <IssueList issues={blocking} severity="blocking" onFix={onFix} />}
          {warnings.length > 0 && <IssueList issues={warnings} severity="warning" />}
        </>}
  </section>;
}
