import { LoadingState } from './LoadingState.jsx';
import { WeekCalendar } from './WeekCalendar.jsx';
import { CopilotConstraintList } from './CopilotConstraintList.jsx';
import { CopilotOptionCard } from './CopilotOptionCard.jsx';
import { CopilotNoOptions } from './CopilotNoOptions.jsx';
import { useCopilot } from '../hooks/useCopilot.js';
import { optionCourses } from '../utils/copilotFormat.js';
import { WEEK_DAYS, toMeetings } from '../utils/scheduleFormat.js';
import './CopilotPanel.css';

function noteResult({ added, alreadyRanked }) {
  const parts = [added ? `Added ${added} constraint${added === 1 ? '' : 's'} from this note.` : 'No new constraints in this note.'];
  if (alreadyRanked) parts.push(`${alreadyRanked} ${alreadyRanked === 1 ? 'was' : 'were'} already among the ranked preferences.`);
  return parts.join(' ');
}

function timeLabel(value) {
  return new Date(value).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
}

// Schedule Copilot inside the advising schedule builder: review constraints, generate up to three valid
// options, compare them and apply one to the draft. `draftVersion` is the builder's current draft version.
export function CopilotPanel({ studentId, draftVersion, editable, confirm, onApplied, onOpenExtraHours }) {
  const copilot = useCopilot(studentId, { canEdit: editable });
  const { context, run } = copilot;
  const selected = run?.options.find((option) => option.optionId === copilot.selectedOptionId) ?? null;
  const { expired } = copilot;
  const stale = run && run.outcome !== 'applied' && (run.draftVersion !== draftVersion || expired);
  const canApply = editable && run && run.outcome === 'notApplied' && !stale;

  async function apply(option) {
    const ok = await confirm({
      title: `Apply option ${option.optionId} to the draft?`,
      message: 'The draft’s courses and groups are replaced by this option in one step: seats for groups no longer used are released and the new seats are claimed. Mandatory and extra-hours courses stay. You can keep editing afterwards.',
      confirmLabel: `Apply option ${option.optionId}`,
    });
    if (!ok) return;
    const message = await copilot.apply(option.optionId, draftVersion);
    if (message) onApplied(message);
  }

  if (copilot.loading) return <section className="builder-step"><LoadingState label="Loading Copilot…" /></section>;
  if (copilot.error) {
    return <section className="builder-step">
      <div className="alert-error" role="alert"><p>{copilot.error}</p></div>
      <button type="button" className="btn-ghost" onClick={copilot.reload}>Try again</button>
    </section>;
  }

  return <section className="builder-step copilot" aria-labelledby="builder-copilot">
    <div className="builder-step-head">
      <div>
        <h4 id="builder-copilot" className="builder-step-title">Copilot</h4>
        <p className="copilot-intro">Builds complete schedules from the student’s preferences. Every option passes the same checks as a hand-built draft.</p>
      </div>
    </div>

    <div className="copilot-setup">
      <section className="builder-subsection" aria-labelledby="copilot-constraints">
        <h5 id="copilot-constraints">What Copilot will use</h5>
        <CopilotConstraintList constraints={copilot.constraints} onToggle={copilot.toggleConstraint} disabled={copilot.busy || !editable} />
        {context.note && <div className="copilot-note">
          <p className="copilot-note-label">Student’s note</p>
          <blockquote>{context.note.text}</blockquote>
          {copilot.readingNote && <p className="copilot-note-status" role="status"><span className="copilot-spinner" aria-hidden="true" />Reading the note for extra constraints…</p>}
          {!copilot.readingNote && copilot.noteRead && <p className="copilot-note-result" role="status">{noteResult(copilot.noteRead)}</p>}
          {!copilot.readingNote && copilot.noteError && <div className="copilot-note-failed" role="alert">
            <p>The note couldn’t be read right now. You can still generate options; its wishes just won’t be used to rank them.</p>
            <button type="button" className="btn-ghost btn-sm" disabled={copilot.busy} onClick={copilot.readNote}>Try again</button>
          </div>}
          {!context.aiAvailable && <p className="form-hint">AI isn’t configured on this server, so the note isn’t turned into constraints. Keep it in mind when choosing an option.</p>}
          {copilot.noteUnmatched.length > 0 && <div className="copilot-unmatched">
            <p>Copilot could not turn these into constraints:</p>
            <ul>{copilot.noteUnmatched.map((item) => <li key={item}>{item}</li>)}</ul>
          </div>}
        </div>}
      </section>
      <section className="builder-subsection">
        <label className="copilot-keep">
          <input type="checkbox" checked={copilot.keepExisting} disabled={copilot.busy || !editable}
            onChange={(event) => copilot.setKeepExisting(event.target.checked)} />
          <span>Keep courses already in the draft</span>
        </label>
        <p className="form-hint">Mandatory and extra-hours courses are always kept.</p>
        {!editable && <p className="builder-locked">Reopen the schedule to use Copilot.</p>}
        <div className="builder-actions">
          <button type="button" className="btn-primary" disabled={copilot.busy || !editable} onClick={() => copilot.generate(draftVersion)}>
            {copilot.generating ? 'Building options…' : run ? 'Generate again' : 'Generate options'}
          </button>
        </div>
      </section>
    </div>

    {copilot.actionError.message && <div className="alert-error" role="alert">
      <p>{copilot.actionError.message}</p>
      {copilot.actionError.details.length > 0 && <ul>{copilot.actionError.details.map((item) => <li key={item}>{item}</li>)}</ul>}
    </div>}

    {copilot.generating && <LoadingState label="Checking every valid combination…" rows={4} />}

    {!copilot.generating && run && <section className="copilot-results" aria-labelledby="copilot-results-title" aria-live="polite">
      <div className="copilot-results-head">
        <h5 id="copilot-results-title">{run.options.length ? `${run.options.length} option${run.options.length === 1 ? '' : 's'}` : 'Results'}</h5>
        <p className="student-muted">
          Generated at {timeLabel(run.createdAt)} · {run.search.courseSetsTried} course combination{run.search.courseSetsTried === 1 ? '' : 's'} checked in {run.search.durationMs} ms
        </p>
      </div>
      {run.outcome === 'applied' && <p className="alert-success" role="status">Option {run.appliedOptionId} was applied at {timeLabel(run.appliedAt)}. Generate again to compare new options.</p>}
      {stale && <div className="alert-error" role="alert">
        <p>{expired ? 'These options are more than 30 minutes old.' : 'The draft changed since these options were generated.'} Generate again before applying.</p>
      </div>}
      {!stale && run.outcome !== 'applied' && copilot.preferencesChanged && <p className="copilot-changed" role="status">
        The student changed their preferences after these options were generated. Generate again to use the current ones.
      </p>}
      {run.warnings.length > 0 && <ul className="copilot-warnings">{run.warnings.map((item) => <li key={item}>{item}</li>)}</ul>}

      {run.options.length === 0 ? <CopilotNoOptions reasons={run.noOptionReasons} onOpenExtraHours={onOpenExtraHours} /> : <>
        {run.explanation.source === 'ai' && run.explanation.overview
          ? <div className="copilot-ai copilot-overview"><span className="copilot-ai-label">AI summary</span><p>{run.explanation.overview}</p></div>
          : <p className="copilot-ai-off">The AI summary is unavailable right now. The options and their checks are not affected.</p>}
        <div className="copilot-switcher" role="group" aria-label="Choose an option">
          {run.options.map((option) => <button key={option.optionId} type="button" className="journey-pill journey-pill-outline"
            aria-pressed={option.optionId === copilot.selectedOptionId} onClick={() => copilot.selectOption(option.optionId)}>
            Option {option.optionId}
          </button>)}
        </div>
        <div className="copilot-options">
          {run.options.map((option) => {
            const isSelected = option.optionId === copilot.selectedOptionId;
            return <CopilotOptionCard key={option.optionId} option={option} constraints={run.constraints} explanation={run.explanation}
              selected={isSelected} applied={run.appliedOptionId === option.optionId}
              actions={isSelected
                ? (canApply && <button type="button" className="btn-primary" disabled={copilot.busy} onClick={() => apply(option)}>
                  {copilot.applying ? 'Applying…' : `Apply option ${option.optionId}`}
                </button>)
                : <button type="button" className="btn-ghost" onClick={() => copilot.selectOption(option.optionId)}>
                  Show timetable
                </button>} />;
          })}
        </div>
        {selected && <section className="copilot-preview" aria-labelledby="copilot-preview-title">
          <h5 id="copilot-preview-title">Option {selected.optionId} timetable</h5>
          <WeekCalendar meetings={toMeetings(optionCourses(selected))} weekDays={WEEK_DAYS} markDaysOff
            scrollLabel={`Option ${selected.optionId} weekly timetable`} />
        </section>}
      </>}
    </section>}

    {!copilot.generating && !run && <p className="copilot-empty student-muted">No options yet. Review the constraints, then generate.</p>}
  </section>;
}
