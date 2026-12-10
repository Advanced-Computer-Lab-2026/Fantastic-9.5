import { useEffect, useRef, useState } from 'react';
import { LoadingState } from './LoadingState.jsx';
import { WeekCalendar } from './WeekCalendar.jsx';
import { WizardProgress } from './Wizard.jsx';
import { CopilotConstraintList } from './CopilotConstraintList.jsx';
import { CopilotOptionCard } from './CopilotOptionCard.jsx';
import { CopilotNoOptions } from './CopilotNoOptions.jsx';
import { useCopilot } from '../hooks/useCopilot.js';
import { optionCourses } from '../utils/copilotFormat.js';
import { WEEK_DAYS, toMeetings } from '../utils/scheduleFormat.js';
import './Wizard.css';
import './CopilotPanel.css';

const STEPS = ['Preferences', 'Generate', 'Compare', 'Apply'];
const [PREFERENCES, GENERATE, COMPARE, APPLY] = STEPS.keys();

const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;

function noteResult({ added, alreadyRanked }) {
  const parts = [added ? `Added ${plural(added, 'constraint')} from this note.` : 'No new constraints in this note.'];
  if (alreadyRanked) parts.push(`${alreadyRanked} ${alreadyRanked === 1 ? 'was' : 'were'} already among the ranked preferences.`);
  return parts.join(' ');
}

function timeLabel(value) {
  return new Date(value).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
}

// Schedule Copilot inside the advising schedule builder, as a four-step wizard: review the constraints,
// generate up to three valid options, compare them, then check one option's timetable and apply it to the
// draft. `draftVersion` is the builder's current draft version.
export function CopilotPanel(props) {
  const copilot = useCopilot(props.studentId, { canEdit: props.editable });
  if (copilot.loading) return <section className="builder-step"><LoadingState label="Loading Copilot…" /></section>;
  if (copilot.error) {
    return <section className="builder-step">
      <div className="alert-error" role="alert"><p>{copilot.error}</p></div>
      <button type="button" className="btn-ghost" onClick={copilot.reload}>Try again</button>
    </section>;
  }
  return <CopilotWizard {...props} copilot={copilot} />;
}

// Mounted once the context has loaded, so the first step can depend on the last run: options that can still
// be applied open on Compare, anything else starts from the preferences.
function CopilotWizard({ copilot, draftVersion, editable, confirm, onApplied, onOpenExtraHours }) {
  const { run } = copilot;
  const stale = Boolean(run && run.outcome !== 'applied' && (run.draftVersion !== draftVersion || copilot.expired));
  const [step, setStep] = useState(() => (run?.outcome === 'notApplied' && !stale ? COMPARE : PREFERENCES));
  const title = useRef(null);
  const moved = useRef(false);
  const selected = run?.options.find((option) => option.optionId === copilot.selectedOptionId) ?? null;
  const canApply = editable && run?.outcome === 'notApplied' && !stale;

  // Each step's title takes focus when the step changes (not on first render), like the other wizards.
  useEffect(() => {
    if (moved.current) title.current?.focus();
    moved.current = true;
  }, [step]);

  async function generate() {
    const next = await copilot.generate(draftVersion);
    if (next) setStep(COMPARE);
  }

  function review(optionId) {
    copilot.selectOption(optionId);
    setStep(APPLY);
  }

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

  const stepProps = { copilot, title, editable, onStep: setStep };
  return <section className="builder-step copilot" aria-labelledby="builder-copilot">
    <div className="copilot-head">
      <h4 id="builder-copilot" className="builder-step-title">Copilot</h4>
      <p className="copilot-intro">Builds complete schedules from the student’s preferences. Every option passes the same checks as a hand-built draft.</p>
    </div>
    <WizardProgress steps={STEPS} step={step} label="Copilot steps" />

    {copilot.actionError.message && <div className="alert-error" role="alert">
      <p>{copilot.actionError.message}</p>
      {copilot.actionError.details.length > 0 && <ul>{copilot.actionError.details.map((item) => <li key={item}>{item}</li>)}</ul>}
    </div>}

    {step === PREFERENCES && <PreferencesStep {...stepProps} />}
    {step === GENERATE && <GenerateStep {...stepProps} stale={stale} onGenerate={generate} />}
    {step === COMPARE && <CompareStep {...stepProps} stale={stale} onReview={review} onOpenExtraHours={onOpenExtraHours} />}
    {step === APPLY && <ApplyStep {...stepProps} option={selected} stale={stale} canApply={canApply} onApply={apply} />}
  </section>;
}

function StepTitle({ title, children, hint }) {
  return <div className="copilot-step-head">
    <h5 ref={title} tabIndex={-1}>{children}</h5>
    {hint && <p className="form-hint">{hint}</p>}
  </div>;
}

function StepFooter({ back, children }) {
  return <div className="copilot-step-footer">
    {back ?? <span />}
    {children && <div className="copilot-step-next">{children}</div>}
  </div>;
}

const backTo = (step, onStep, disabled = false) => <button type="button" className="btn-ghost" disabled={disabled}
  onClick={() => onStep(step)}>← {STEPS[step]}</button>;

// Step 1: the ranked preferences and anything read from the student's note, each of which can be switched off.
function PreferencesStep({ copilot, title, editable, onStep }) {
  const { context } = copilot;
  return <div className="copilot-step">
    <StepTitle title={title} hint="Options are ranked by these, top first. Untick anything that shouldn’t count for this run.">
      What Copilot will use
    </StepTitle>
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
    <StepFooter>
      <button type="button" className="btn-primary" onClick={() => onStep(GENERATE)}>Next: {STEPS[GENERATE]} →</button>
    </StepFooter>
  </div>;
}

// Step 2: what this run will use, the one setting, and the Generate button. Success moves on to Compare.
function GenerateStep({ copilot, title, editable, stale, onStep, onGenerate }) {
  const { constraints, run } = copilot;
  const on = constraints.filter((item) => item.enabled);
  const fromNote = on.filter((item) => item.source === 'note').length;
  const canReopen = run?.options.length > 0 && run.outcome === 'notApplied' && !stale;
  return <div className="copilot-step">
    <StepTitle title={title}>Generate options</StepTitle>
    <dl className="copilot-run-summary">
      <div><dt>Preferences used</dt><dd>{constraints.length ? `${on.length} of ${constraints.length}` : 'None'}</dd></div>
      <div><dt>From the note</dt><dd>{fromNote ? plural(fromNote, 'constraint') : 'None'}</dd></div>
      <div><dt>Draft courses</dt><dd>{copilot.keepExisting ? 'Kept' : 'May be replaced'}</dd></div>
    </dl>
    <div>
      <label className="copilot-keep">
        <input type="checkbox" checked={copilot.keepExisting} disabled={copilot.busy || !editable}
          onChange={(event) => copilot.setKeepExisting(event.target.checked)} />
        <span>Keep courses already in the draft</span>
      </label>
      <p className="form-hint">Mandatory and extra-hours courses are always kept.</p>
    </div>
    {!editable && <p className="builder-locked">Reopen the schedule to use Copilot.</p>}
    {copilot.generating && <LoadingState label="Checking every valid combination…" rows={3} />}
    <StepFooter back={backTo(PREFERENCES, onStep, copilot.busy)}>
      {canReopen && <button type="button" className="btn-ghost" disabled={copilot.busy} onClick={() => onStep(COMPARE)}>See current options</button>}
      <button type="button" className="btn-primary" disabled={copilot.busy || !editable} onClick={onGenerate}>
        {copilot.generating ? 'Building options…' : run ? 'Generate again' : 'Generate options'}
      </button>
    </StepFooter>
  </div>;
}

// Step 3: the options side by side (stacked on phones), without course lists, so they're easy to compare.
function CompareStep({ copilot, title, stale, onStep, onReview, onOpenExtraHours }) {
  const { run } = copilot;
  if (!run) {
    return <div className="copilot-step">
      <StepTitle title={title}>Compare options</StepTitle>
      <p className="student-muted">No options yet.</p>
      <StepFooter back={backTo(GENERATE, onStep)} />
    </div>;
  }
  const count = run.options.length;
  return <div className="copilot-step" aria-live="polite">
    <StepTitle title={title}
      hint={`Generated at ${timeLabel(run.createdAt)} · ${plural(run.search.courseSetsTried, 'course combination')} checked in ${run.search.durationMs} ms`}>
      {count ? `Compare ${plural(count, 'option')}` : 'Compare options'}
    </StepTitle>
    <RunAlerts copilot={copilot} stale={stale} />
    {run.warnings.length > 0 && <ul className="copilot-warnings">{run.warnings.map((item) => <li key={item}>{item}</li>)}</ul>}

    {count === 0 ? <CopilotNoOptions reasons={run.noOptionReasons} onOpenExtraHours={onOpenExtraHours} /> : <>
      {run.explanation.source === 'ai' && run.explanation.overview
        ? <div className="copilot-ai copilot-overview"><span className="copilot-ai-label">AI summary</span><p>{run.explanation.overview}</p></div>
        : <p className="copilot-ai-off">The AI summary is unavailable right now. The options and their checks are not affected.</p>}
      <div className="copilot-options">
        {run.options.map((option) => <CopilotOptionCard key={option.optionId} option={option} constraints={run.constraints}
          explanation={run.explanation} compact applied={run.appliedOptionId === option.optionId}
          actions={<button type="button" className="btn-primary" onClick={() => onReview(option.optionId)}>
            Review option {option.optionId} →
          </button>} />)}
      </div>
    </>}
    <StepFooter back={backTo(GENERATE, onStep)} />
  </div>;
}

// Step 4: the chosen option's timetable and full details, and the one button that changes the draft.
function ApplyStep({ copilot, title, option, stale, canApply, editable, onStep, onApply }) {
  const { run } = copilot;
  if (!option) {
    return <div className="copilot-step">
      <StepTitle title={title}>Review and apply</StepTitle>
      <p className="student-muted">Choose an option to review first.</p>
      <StepFooter back={backTo(COMPARE, onStep)} />
    </div>;
  }
  const others = run.options.filter((item) => item.optionId !== option.optionId);
  return <div className="copilot-step">
    <StepTitle title={title} hint="Check the week, then apply it to the draft. You can keep editing the draft afterwards.">
      Option {option.optionId} timetable
    </StepTitle>
    <RunAlerts copilot={copilot} stale={stale} />
    {others.length > 0 && <div className="copilot-switcher" role="group" aria-label="Switch option">
      {run.options.map((item) => <button key={item.optionId} type="button" className="journey-pill journey-pill-outline"
        aria-pressed={item.optionId === option.optionId} onClick={() => copilot.selectOption(item.optionId)}>
        Option {item.optionId}
      </button>)}
    </div>}
    <WeekCalendar meetings={toMeetings(optionCourses(option))} weekDays={WEEK_DAYS} markDaysOff
      scrollLabel={`Option ${option.optionId} weekly timetable`} />
    <CopilotOptionCard option={option} constraints={run.constraints} explanation={run.explanation}
      applied={run.appliedOptionId === option.optionId} />
    {!editable && <p className="builder-locked">Reopen the schedule to apply an option.</p>}
    <StepFooter back={backTo(COMPARE, onStep, copilot.busy)}>
      {stale && <button type="button" className="btn-ghost" onClick={() => onStep(GENERATE)}>Generate again</button>}
      {run.outcome !== 'applied' && <button type="button" className="btn-primary" disabled={!canApply || copilot.busy} onClick={() => onApply(option)}>
        {copilot.applying ? 'Applying…' : `Apply option ${option.optionId}`}
      </button>}
    </StepFooter>
  </div>;
}

// Why the options on screen can't (or shouldn't) be applied as they are.
function RunAlerts({ copilot, stale }) {
  const { run } = copilot;
  if (run.outcome === 'applied') {
    return <p className="alert-success" role="status">Option {run.appliedOptionId} was applied at {timeLabel(run.appliedAt)}. Generate again to compare new options.</p>;
  }
  if (stale) {
    return <div className="alert-error" role="alert">
      <p>{copilot.expired ? 'These options are more than 30 minutes old.' : 'The draft changed since these options were generated.'} Generate again before applying.</p>
    </div>;
  }
  if (copilot.preferencesChanged) {
    return <p className="copilot-changed" role="status">The student changed their preferences after these options were generated. Generate again to use the current ones.</p>;
  }
  return null;
}
