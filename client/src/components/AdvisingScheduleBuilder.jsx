import { useRef, useState } from 'react';
import { IconButton } from './IconButton.jsx';
import { LoadingState } from './LoadingState.jsx';
import { InstantSearch } from './InstantSearch.jsx';
import { ConfirmDialog } from './ConfirmDialog.jsx';
import { WeekCalendar } from './WeekCalendar.jsx';
import { AdvisingDraftCourses } from './AdvisingDraftCourses.jsx';
import { AdvisingSlotPicker } from './AdvisingSlotPicker.jsx';
import { ExtraHoursRequestModal } from './ExtraHoursRequestModal.jsx';
import { ExtraHoursDecisionModal } from './ExtraHoursDecisionModal.jsx';
import { ExtraHoursHistoryCard } from './ExtraHoursHistoryCard.jsx';
import { ScheduleChecks, ScheduleStatusBar } from './AdvisingScheduleWorkflow.jsx';
import { StudentPreferencesSection } from './StudentPreferencesSection.jsx';
import { CopilotPanel } from './CopilotPanel.jsx';
import { useAdvisingScheduleDraft } from '../hooks/useAdvisingScheduleDraft.js';
import { useDraftValidation } from '../hooks/useDraftValidation.js';
import { useInstantSearch } from '../hooks/useInstantSearch.js';
import { useConfirm } from '../hooks/useConfirm.js';
import { useExtraHours } from '../hooks/useExtraHours.js';
import { useAuth } from '../hooks/useAuth.js';
import { WEEK_DAYS, toMeetings } from '../utils/scheduleFormat.js';
import './AdvisingScheduleBuilder.css';

const courseSearchFields = (course) => [course.code, course.name];

// Assigned groups of the draft as calendar meetings.
function draftMeetings(entries) {
  return toMeetings(entries.map((course) => ({ offering: course.offeringId, code: course.code, name: course.name,
    groups: course.requiredSlotTypes.filter((type) => course.slots[type]).map((type) => ({ type, ...course.slots[type] })) })));
}

const STEPS = [
  { id: 'courses', label: 'Courses' },
  { id: 'groups', label: 'Groups' },
  { id: 'timetable', label: 'Timetable' },
  { id: 'process', label: 'Process' },
];

// Numbered steps in build order (a tick once done), with the side panels on the right.
function BuilderNav({ step, done, panels, onStep }) {
  return <nav className="builder-nav no-print" aria-label="Schedule builder">
    <ol className="builder-steps">
      {STEPS.map(({ id, label }, index) => <li key={id}>
        <button type="button" className="builder-step-button" aria-current={step === id ? 'step' : undefined} onClick={() => onStep(id)}>
          <span className={`builder-step-marker${done[id] ? ' is-done' : ''}`} aria-hidden="true">{done[id] ? '✓' : index + 1}</span>
          <span>{label}</span>
          {done[id] && <span className="visually-hidden"> (done)</span>}
        </button>
      </li>)}
    </ol>
    <div className="builder-panels">
      {panels.map(({ id, label }) => <button key={id} type="button" className="builder-panel-button"
        aria-pressed={step === id} onClick={() => onStep(id)}>{label}</button>)}
    </div>
  </nav>;
}

// Back / Next at the foot of a step. `nextPrimary` when the step is finished, so Next is the obvious move.
function StepFooter({ step, onStep, nextPrimary }) {
  const index = STEPS.findIndex(({ id }) => id === step);
  const prev = STEPS[index - 1];
  const next = STEPS[index + 1];
  return <div className="builder-step-footer">
    {prev ? <button type="button" className="btn-ghost" onClick={() => onStep(prev.id)}>← {prev.label}</button> : <span />}
    {next && <button type="button" className={nextPrimary ? 'btn-primary' : 'btn-ghost'} onClick={() => onStep(next.id)}>Next: {next.label} →</button>}
  </div>;
}

function LockedNote({ onProcess }) {
  return <p className="builder-locked">Reopen the schedule to change it. <button type="button" className="link-button" onClick={onProcess}>Go to Process</button></p>;
}

export function AdvisingScheduleBuilder({ studentId, onChanged }) {
  const { user } = useAuth();
  const draft = useAdvisingScheduleDraft(studentId, onChanged);
  const { confirm, dialogProps } = useConfirm();
  const [mandatoryOverride, setMandatoryOverride] = useState(null);
  const [pickerCourseId, setPickerCourseId] = useState(null);
  const [requestModalOpen, setRequestModalOpen] = useState(false);
  const [decisionModalRequest, setDecisionModalRequest] = useState(null);
  const [copilotNotice, setCopilotNotice] = useState('');
  const builderRef = useRef(null);
  const data = draft.data;
  const extraHours = useExtraHours(studentId, data?.term?.id ?? data?.term?._id);
  const validation = useDraftValidation(studentId, data?.schedule?.version);
  const editable = data?.schedule && !data.schedule.readyForReviewAt && !data.schedule.processedAt;
  const eligibleSearch = useInstantSearch(data?.eligibleCourses ?? [], courseSearchFields);
  const entries = data?.schedule?.entries ?? [];
  // Until the user changes the ticks, every selected and available mandatory course is ticked.
  const savedMandatoryIds = [...new Set([
    ...entries.filter((course) => course.mandatory).map((course) => course.courseId),
    ...(data?.mandatoryCourses ?? []).filter((course) => course.selected).map((course) => course.courseId),
  ])];
  const mandatoryIds = mandatoryOverride ?? [...new Set([
    ...savedMandatoryIds,
    ...(data?.mandatoryCourses ?? []).map((course) => course.courseId),
  ])];
  const pickerCourse = entries.find((course) => course.courseId === pickerCourseId);
  const hasMeetings = entries.some((course) => course.requiredSlotTypes.some((type) => course.slots[type]));
  const assigned = entries.filter((course) => course.requiredSlotTypes.every((type) => course.slots[type])).length;
  const allAssigned = entries.length > 0 && assigned === entries.length;
  // An editable draft opens on Courses; a shared or processed schedule opens on Process.
  const [chosenStep, setStep] = useState(null);
  const step = chosenStep ?? (editable ? 'courses' : 'process');
  const done = { courses: entries.length > 0, groups: allAssigned, timetable: allAssigned, process: Boolean(data?.schedule?.processedAt) };
  const panels = [
    { id: 'copilot', label: 'Copilot' },
    { id: 'extraHours', label: `Extra hours${extraHours.requests.length ? ` (${extraHours.requests.length})` : ''}` },
    { id: 'preferences', label: 'Preferences' },
  ];
  // Ticks that differ from the saved draft (including the pre-ticked, not yet added courses) can be saved.
  const mandatoryChanged = mandatoryIds.length !== savedMandatoryIds.length
    || mandatoryIds.some((id) => !savedMandatoryIds.includes(id));
  const courseRows = (removable) => (entries.length ? <ul className="builder-course-list">
    {entries.map((course) => <li key={course.courseId}>
      <strong>{course.code}</strong>
      <span>{course.name}</span>
      <span className="builder-course-hours">{course.creditHours} h</span>
      {course.mandatory && <span className="badge badge-butter">Mandatory</span>}
      {removable && course.removable && <button type="button" className="link-button builder-remove" disabled={draft.saving}
        onClick={() => removeCourse(course)} aria-label={`Remove ${course.code}`}>Remove</button>}
    </li>)}
  </ul> : <p className="student-muted">No courses in this schedule.</p>);

  async function removeCourse(course) {
    const ok = await confirm({ title: `Remove ${course.code}?`, destructive: true, confirmLabel: 'Remove course',
      message: `${course.code} and any of its assigned groups will be removed from the draft, and their seats released.` });
    if (ok && await draft.removeCourse(course) && pickerCourseId === course.courseId) setPickerCourseId(null);
  }
  async function removeSlot(course, type) {
    const ok = await confirm({ title: `Remove ${course.code} ${type} group?`, destructive: true, confirmLabel: 'Remove group',
      message: `The student will lose this seat and it becomes available to others. You can assign a group again later.` });
    if (ok) await draft.removeSlot(course, type);
  }
  async function withdrawExtraHours(request) {
    const ok = await confirm({
      title: 'Withdraw this extra-hours request?',
      message: 'The Coordinator will no longer be able to decide this request. It will stay in the student’s request history.',
      confirmLabel: 'Withdraw request',
      destructive: true,
    });
    if (ok && await extraHours.withdrawRequest(request.id)) {
      validation.refresh();
      onChanged?.();
    }
  }

  if (draft.loading) return <section className="card"><LoadingState label="Loading schedule draft…" /></section>;
  return <section ref={builderRef} className="card student-detail-section advising-schedule-builder">
    <header className="builder-header">
      <div>
        <h3>Schedule builder</h3>
        {data?.term && <span className="builder-term">{data.term.season} {data.term.academicYear}</span>}
      </div>
    </header>
    {draft.error && <div className="alert-error" role="alert">
      <p>{draft.error}</p>
      {draft.errorDetails?.length > 0 && <ul>{draft.errorDetails.map((message, index) => <li key={index}>{message}</li>)}</ul>}
      <IconButton icon="refresh" label="Reload draft" size="sm" onClick={draft.reload} />
    </div>}
    {(copilotNotice || draft.notice) && <p className="alert-success" role="status">{copilotNotice || draft.notice}</p>}
    {!data?.term ? <p className="student-muted">No academic term is configured. Ask an Administrator to set up a term.</p>
      : !data.schedule ? <>
        <div className="builder-start">
          <button className="btn-primary" type="button" disabled={draft.saving} onClick={draft.start}>
            {draft.saving ? 'Creating draft…' : 'Create draft schedule'}
          </button>
        </div>
        <StudentPreferencesSection studentId={studentId} embedded />
      </> : <>
        {/* #80–#82: status and the next action, visible on every step. */}
        <ScheduleStatusBar schedule={data.schedule} workflowStatus={data.workflowStatus} validation={validation} saving={draft.saving}
          confirm={confirm} onReady={draft.markReady} onProcess={draft.process} onReopen={draft.reopen} onReload={draft.reload} onStep={setStep} />
        <dl className="advising-credit-strip" aria-label="Credit hours">
          <div><dt>Selected</dt><dd>{data.creditHours.selected} h</dd></div>
          <div><dt>Allowed</dt><dd>{data.creditHours.allowed ?? '—'}{data.creditHours.allowed !== null ? ' h' : ''}{data.creditHours.standardAllowed !== null && data.creditHours.allowed !== data.creditHours.standardAllowed
            && <span className="student-muted"> (standard {data.creditHours.standardAllowed})</span>}</dd></div>
          <div><dt>Extra approved</dt><dd>{data.creditHours.extra} h</dd></div>
          <div><dt>Remaining</dt><dd>{data.creditHours.remaining ?? '—'}{data.creditHours.remaining !== null ? ' h' : ''}</dd></div>
        </dl>
        <BuilderNav step={step} done={done} panels={panels} onStep={(next) => { setCopilotNotice(''); setStep(next); }} />

        {step === 'courses' && <section className="builder-step" aria-labelledby="builder-courses">
          <h4 id="builder-courses" className="builder-step-title">Courses</h4>
          {editable && <div className="builder-copilot-callout">
            <p>Copilot can build complete, valid options from the student’s preferences.</p>
            <button type="button" className="btn-ghost btn-sm" onClick={() => setStep('copilot')}>Open Copilot</button>
          </div>}
          <section className="builder-subsection">
            <h5>In this schedule ({entries.length})</h5>
            {courseRows(editable)}
          </section>
          {editable ? <>
            <section className="builder-subsection">
              <h5>Mandatory courses</h5>
              {data.mandatoryCourses.length ? <>
                <div className="builder-check-list">
                  {data.mandatoryCourses.map((course) => <label className="builder-check-row" key={course.courseId}>
                    <input type="checkbox" disabled={draft.saving || course.extraHours} checked={course.extraHours || mandatoryIds.includes(course.courseId)} onChange={(event) => setMandatoryOverride(event.target.checked
                      ? [...mandatoryIds, course.courseId] : mandatoryIds.filter((id) => id !== course.courseId))} />
                    <strong>{course.code}</strong>
                    <span>{course.name}</span>
                    <span className="builder-course-hours">{course.creditHours} h</span>
                    {course.extraHours && <span className="badge badge-cloud">Extra hours</span>}
                  </label>)}
                </div>
                {mandatoryChanged && <p className="form-hint" role="status">Not saved yet. Save to update the schedule with these ticks.</p>}
                <div className="builder-actions">
                  <button type="button" className="btn-primary" disabled={draft.saving || !mandatoryChanged} onClick={async () => {
                    if (await draft.selectMandatory(mandatoryIds)) setMandatoryOverride(null);
                  }}>
                    {draft.saving && mandatoryChanged ? 'Saving…' : 'Save mandatory courses'}
                  </button>
                  {mandatoryChanged && <button type="button" className="btn-ghost" disabled={draft.saving} onClick={() => setMandatoryOverride(savedMandatoryIds)}>Discard changes</button>}
                </div>
              </> : <p className="student-muted">No mandatory courses left for this term.</p>}
            </section>
            <section className="builder-subsection">
              <h5>Add courses</h5>
              {data.eligibleCourses.length ? <>
                <InstantSearch value={eligibleSearch.query} onChange={eligibleSearch.setQuery} label="Search courses"
                  placeholder="Course code or name" summary={`${eligibleSearch.results.length} of ${data.eligibleCourses.length} courses`} />
                {eligibleSearch.results.length ? <ul className="builder-course-list">
                  {eligibleSearch.results.map((course) => <li key={course.courseId}>
                    <strong>{course.code}</strong>
                    <span>{course.name}</span>
                    <span className="builder-course-hours">{course.creditHours} h</span>
                    <button type="button" className="btn-ghost btn-sm" disabled={draft.saving} onClick={() => draft.addCourse(course.courseId)}
                      aria-label={`Add ${course.code}`}>Add</button>
                  </li>)}
                </ul> : <p className="student-muted">No courses match this search.</p>}
              </> : <p className="student-muted">No other courses available this term.</p>}
            </section>
          </> : <LockedNote onProcess={() => setStep('process')} />}
          <StepFooter step="courses" onStep={setStep} nextPrimary={entries.length > 0 && !mandatoryChanged} />
        </section>}

        {step === 'groups' && <section className="builder-step" aria-labelledby="builder-groups">
          <h4 id="builder-groups" className="builder-step-title">Groups{entries.length ? <span className="builder-step-count"> {assigned} of {entries.length} assigned</span> : null}</h4>
          {!editable && <LockedNote onProcess={() => setStep('process')} />}
          <AdvisingDraftCourses entries={entries} activeCourseId={editable ? pickerCourse?.courseId : null} saving={draft.saving} readOnly={!editable}
            onChooseGroups={(course) => setPickerCourseId(course.courseId)} onRemoveSlot={removeSlot}
            renderPicker={(course) => <AdvisingSlotPicker key={course.courseId} studentId={studentId} course={course}
              version={data.schedule.version} saving={draft.saving} onSave={draft.assignSlots} onClose={() => setPickerCourseId(null)} />} />
          <StepFooter step="groups" onStep={setStep} nextPrimary={allAssigned} />
        </section>}

        {step === 'timetable' && <section className="builder-step" aria-labelledby="builder-timetable">
          <h4 id="builder-timetable" className="builder-step-title">Timetable</h4>
          {hasMeetings ? <WeekCalendar meetings={draftMeetings(entries)} weekDays={WEEK_DAYS} />
            : <p className="student-muted">No groups assigned.</p>}
          <StepFooter step="timetable" onStep={setStep} nextPrimary={allAssigned} />
        </section>}

        {step === 'process' && <section className="builder-step" aria-labelledby="builder-process">
          <h4 id="builder-process" className="builder-step-title">Process</h4>
          <ScheduleChecks schedule={data.schedule} validation={validation} onStep={setStep} />
          <StepFooter step="process" onStep={setStep} />
        </section>}

        {step === 'extraHours' && <section className="builder-step" aria-labelledby="builder-extra-hours">
          <div className="builder-step-head">
            <h4 id="builder-extra-hours" className="builder-step-title">Extra hours</h4>
            {['advisor', 'coordinator', 'admin'].includes(user?.role) && (
              <button type="button" className="btn-primary" onClick={() => setRequestModalOpen(true)}>Request extra hours</button>
            )}
          </div>
          {extraHours.loading && !extraHours.requests.length && <LoadingState label="Loading extra-hours requests…" />}
          {extraHours.error && <div className="alert-error" role="alert">
            <p>{extraHours.error}</p>
            <IconButton icon="refresh" label="Reload extra hours requests" size="sm" onClick={extraHours.reload} />
          </div>}
          {extraHours.withdrawalError && <p className="alert-error" role="alert">{extraHours.withdrawalError}</p>}
          {!extraHours.loading && !extraHours.error && extraHours.requests.length === 0
            && <p className="student-muted">No extra-hours requests this term.</p>}
          {extraHours.requests.map((request) => <ExtraHoursHistoryCard key={request.id}
            request={request} userRole={user?.role} onOpenDecision={setDecisionModalRequest}
            onWithdraw={withdrawExtraHours} withdrawing={extraHours.withdrawing}
            onOpenCancel={async (item) => {
              const ok = await confirm({
                title: 'Cancel this extra-hours request?',
                message: 'The approved hours are removed. A paid amount can then be refunded, or a deferred charge cancelled, from Extra hours finance.',
                confirmLabel: 'Cancel request',
                cancelLabel: 'Keep request',
                destructive: true,
              });
              if (ok) await extraHours.cancelRequest(item.id, 'Cancelled by staff');
            }} />)}
        </section>}

        {step === 'preferences' && <StudentPreferencesSection studentId={studentId} embedded />}

        {step === 'copilot' && <CopilotPanel studentId={studentId} draftVersion={data.schedule.version} editable={Boolean(editable)}
          confirm={confirm} onOpenExtraHours={() => setStep('extraHours')}
          onApplied={(message) => {
            draft.reload(); validation.refresh(); setStep('timetable'); setCopilotNotice(message);
            builderRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' });
          }} />}
      </>}
    <ExtraHoursRequestModal
      isOpen={requestModalOpen}
      onClose={() => setRequestModalOpen(false)}
      studentId={studentId}
      availableCourses={data?.eligibleCourses ?? []}
      eligibility={extraHours.eligibility}
      onRequestSubmitted={() => {
        extraHours.reload();
        draft.reload();
      }}
    />
    <ExtraHoursDecisionModal
      key={decisionModalRequest?.id ?? 'closed'}
      isOpen={Boolean(decisionModalRequest)}
      onClose={() => setDecisionModalRequest(null)}
      request={decisionModalRequest}
      onDecisionSubmitted={async (id, decision, note) => {
        await extraHours.decideRequest(id, decision, note);
        extraHours.reload();
        draft.reload();
      }}
    />
    <ConfirmDialog {...dialogProps} />
  </section>;
}
