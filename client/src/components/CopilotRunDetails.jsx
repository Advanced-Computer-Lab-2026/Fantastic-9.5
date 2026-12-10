import { BackLink } from './BackLink.jsx';
import { LoadingState } from './LoadingState.jsx';
import { CopilotConstraintList } from './CopilotConstraintList.jsx';
import { CopilotOptionCard } from './CopilotOptionCard.jsx';
import { useCopilotActivityRun } from '../hooks/useCopilotActivity.js';
import { OUTCOME_CHIPS, OUTCOME_LABELS } from '../utils/copilotFormat.js';

const ROLE_LABELS = { advisor: 'Advisor', coordinator: 'Coordinator' };
const dateTime = (value) => new Date(value).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

function SinceApplying({ change }) {
  if (change.status === 'draftGone') return <p>The student’s schedule for this term no longer exists.</p>;
  if (change.status === 'keptAsApplied') return <p>The schedule still matches the applied option: no courses or groups changed.</p>;
  const rows = [
    ['Courses added', change.addedCourses],
    ['Courses removed', change.removedCourses],
    ['Groups changed', change.changedGroups],
  ].filter(([, items]) => items.length);
  return <dl className="copilot-changes">
    {rows.map(([label, items]) => <div key={label}><dt>{label}</dt><dd>{items.join(', ')}</dd></div>)}
  </dl>;
}

// Read-only record of one Copilot run for Coordinators.
export function CopilotRunDetails({ runId, onBack }) {
  const { data: run, error, loading, reload } = useCopilotActivityRun(runId);
  return <>
    <BackLink onClick={onBack} label="Back to Copilot activity" />
    {loading && <LoadingState label="Loading the Copilot run…" />}
    {error && <section className="card">
      <p className="alert-error" role="alert">{error}</p>
      <button type="button" className="btn-ghost" onClick={reload}>Try again</button>
    </section>}
    {run && <div className="copilot-run-details">
      <section className="card copilot-run-head">
        <div>
          <h2>{run.student.fullName}</h2>
          <p className="text-muted">{run.student.studentId ?? 'No student ID'} · run {dateTime(run.createdAt)} by {run.createdBy.fullName ?? 'a removed user'} ({ROLE_LABELS[run.createdBy.role] ?? run.createdBy.role})</p>
        </div>
        <span className={`journey-chip ${OUTCOME_CHIPS[run.outcome]}`}>
          {run.outcome === 'applied' ? `Option ${run.appliedOptionId} applied` : OUTCOME_LABELS[run.outcome]}
        </span>
      </section>

      {run.sinceApplying && <section className="card">
        <h3>Since applying</h3>
        <p className="text-muted">Applied {dateTime(run.appliedAt)}. Compared with the student’s schedule now.</p>
        <SinceApplying change={run.sinceApplying} />
      </section>}

      <section className="card">
        <h3>Constraints</h3>
        <p className="text-muted">{run.settings.keepExistingCourses ? 'Courses already in the draft were kept.' : 'Courses already in the draft could be replaced.'}</p>
        <CopilotConstraintList constraints={run.constraints} readOnly />
      </section>

      {run.options.length === 0 ? <section className="card copilot-no-options">
        <h3>No valid schedule found</h3>
        <ul>{run.noOptionReasons.map((reason) => <li key={reason}>{reason}</li>)}</ul>
      </section> : <section className="card">
        <h3>Options</h3>
        {run.explanation.source === 'ai'
          ? <div className="copilot-ai copilot-overview">
            <span className="copilot-ai-label">AI summary · {run.explanation.provider} {run.explanation.model}</span>
            <p>{run.explanation.overview}</p>
          </div>
          : <p className="text-muted">No AI summary was available for this run.</p>}
        <div className="copilot-options copilot-options-static">
          {run.options.map((option) => <CopilotOptionCard key={option.optionId} option={option} constraints={run.constraints}
            explanation={run.explanation} applied={run.appliedOptionId === option.optionId} selected={run.appliedOptionId === option.optionId} />)}
        </div>
      </section>}
      {run.warnings.length > 0 && <section className="card"><h3>Warnings</h3>
        <ul className="copilot-warnings">{run.warnings.map((item) => <li key={item}>{item}</li>)}</ul></section>}
      <p className="text-muted copilot-run-meta">Checked {run.search.courseSetsTried} course combinations in {run.search.durationMs} ms{run.search.truncated ? ' (search limit reached)' : ''}.</p>
    </div>}
  </>;
}
