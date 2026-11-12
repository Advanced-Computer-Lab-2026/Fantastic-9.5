import { useState } from 'react';
import { LoadingState } from './LoadingState.jsx';
import { InstantSearch } from './InstantSearch.jsx';
import { ConfirmDialog } from './ConfirmDialog.jsx';
import { WeekCalendar } from './WeekCalendar.jsx';
import { AdvisingDraftCourses } from './AdvisingDraftCourses.jsx';
import { AdvisingSlotPicker } from './AdvisingSlotPicker.jsx';
import { ExtraHoursRequestModal } from './ExtraHoursRequestModal.jsx';
import { ExtraHoursDecisionModal } from './ExtraHoursDecisionModal.jsx';
import { ExtraHoursHistoryCard } from './ExtraHoursHistoryCard.jsx';
import { AdvisingScheduleWorkflow } from './AdvisingScheduleWorkflow.jsx';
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

export function AdvisingScheduleBuilder({ studentId, onChanged }) {
  const { user } = useAuth();
  const draft = useAdvisingScheduleDraft(studentId, onChanged);
  const { confirm, dialogProps } = useConfirm();
  const [mandatoryOverride, setMandatoryOverride] = useState(null);
  const [pickerCourseId, setPickerCourseId] = useState(null);
  const [requestModalOpen, setRequestModalOpen] = useState(false);
  const [decisionModalRequest, setDecisionModalRequest] = useState(null);
  const data = draft.data;
  const extraHours = useExtraHours(studentId, data?.term?.id ?? data?.term?._id);
  const validation = useDraftValidation(studentId, data?.schedule?.version);
  const editable = data?.schedule && !data.schedule.readyForReviewAt && !data.schedule.processedAt;
  const eligibleSearch = useInstantSearch(data?.eligibleCourses ?? [], courseSearchFields);
  const entries = data?.schedule?.entries ?? [];
  // Until the user changes the ticks, every selected and available mandatory course is ticked.
  const mandatoryIds = mandatoryOverride ?? [...new Set([
    ...entries.filter((course) => course.mandatory).map((course) => course.courseId),
    ...(data?.mandatoryCourses ?? []).map((course) => course.courseId),
  ])];
  const pickerCourse = entries.find((course) => course.courseId === pickerCourseId);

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

  if (draft.loading) return <section className="card"><LoadingState label="Loading schedule draft…" /></section>;
  return <section className="card student-detail-section advising-schedule-builder">
    <h3>Advising schedule builder</h3>
    {draft.error && <div className="alert-error" role="alert">
      <p>{draft.error}</p>
      {draft.errorDetails?.length > 0 && <ul>{draft.errorDetails.map((message, index) => <li key={index}>{message}</li>)}</ul>}
      <button type="button" className="btn-ghost btn-sm" onClick={draft.reload}>Reload draft</button>
    </div>}
    {draft.notice && <p className="alert-success" role="status">{draft.notice}</p>}
    {!data?.term ? <p className="student-muted">No academic term is configured. Ask an Administrator to set up a term.</p> : <>
      <p className="student-muted">{data.term.season} {data.term.academicYear}{editable ? ' · selections save to this student’s draft.' : ''}</p>
      {data.preference ? <div className="student-detail-list"><h4>Student scheduling preferences</h4>
        {data.preference.items.length ? <ol>{data.preference.items.map((item, index) => <li key={`${item.kind}-${index}`}>
          {item.kind === 'preferredGroup' ? `Preferred ${item.course?.code ?? 'course'} group ${item.groupNumber}` :
            item.day ? `${item.kind.replace(/([A-Z])/g, ' $1')} · ${item.day}` : item.kind.replace(/([A-Z])/g, ' $1')}
        </li>)}</ol> : <p className="student-muted">No ranked preferences were submitted.</p>}
        {data.preference.note && <p>{data.preference.note}</p>}
      </div> : <p className="student-muted">{editable || !data.schedule
        ? 'No preferences were submitted; schedule creation can continue.' : 'No scheduling preferences were submitted.'}</p>}
      {!data.schedule ? <button className="btn-primary" type="button" disabled={draft.saving} onClick={draft.start}>
        {draft.saving ? 'Opening draft…' : 'Create draft schedule'}
      </button> : <>
        <AdvisingScheduleWorkflow key={data.schedule.id} schedule={data.schedule} status={data.workflowStatus}
          validation={validation} saving={draft.saving} confirm={confirm} onReady={draft.markReady}
          onProcess={draft.process} onReopen={draft.reopen} onReload={draft.reload} />
        <section className="student-detail-list">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
            <h4 style={{ margin: 0 }}>Credit-hour summary</h4>
            {['advisor', 'coordinator', 'admin'].includes(user?.role) && (
              <button
                type="button"
                className="btn-ghost btn-sm"
                onClick={() => setRequestModalOpen(true)}
              >
                + Request Extra Hours (#83)
              </button>
            )}
          </div>
          <p>Selected: <strong>{data.creditHours.selected}</strong> hours</p>
          <p>Allowed: <strong>{data.creditHours.allowed ?? 'Not defined for this semester'}</strong>{data.creditHours.standardAllowed !== null && data.creditHours.allowed !== data.creditHours.standardAllowed ? ` (standard ${data.creditHours.standardAllowed})` : ''}</p>
          <p>Approved extra: <strong>{data.creditHours.extra}</strong> hours</p>
          <p>Remaining: <strong>{data.creditHours.remaining ?? 'Not defined'}</strong> hours</p>

          {extraHours.requests.length > 0 && (
            <div style={{ marginTop: '16px' }}>
              <h5 style={{ fontSize: '13px', textTransform: 'uppercase', letterSpacing: '.04em', color: 'var(--muted)', marginBottom: '8px' }}>
                Extra Hours Requests & History (#95)
              </h5>
              {extraHours.requests.map((req) => (
                <ExtraHoursHistoryCard
                  key={req.id}
                  request={req}
                  userRole={user?.role}
                  onOpenDecision={(r) => setDecisionModalRequest(r)}
                  onOpenCancel={async (r) => {
                    const ok = await confirm({
                      title: 'Cancel Extra Hours Request?',
                      message: 'Are you sure you want to cancel this approved extra hours request?',
                      confirmLabel: 'Cancel Request',
                      destructive: true,
                    });
                    if (ok) await extraHours.cancelRequest(r.id, 'Cancelled by staff');
                  }}
                />
              ))}
            </div>
          )}
        </section>
        {editable && <><section className="student-detail-list"><h4>Mandatory courses</h4>
          {data.mandatoryCourses.length ? <>
            {data.mandatoryCourses.map((course) => <label className="student-history-row" key={course.courseId}>
              <input type="checkbox" disabled={draft.saving || course.extraHours} checked={course.extraHours || mandatoryIds.includes(course.courseId)} onChange={(event) => setMandatoryOverride(event.target.checked
                ? [...mandatoryIds, course.courseId] : mandatoryIds.filter((id) => id !== course.courseId))} />
              <strong>{course.code}</strong><span>{course.name} · {course.creditHours} hours{course.extraHours && ' · Extra hours'}</span>
            </label>)}
            <button type="button" className="btn-primary" disabled={draft.saving} onClick={async () => {
              if (await draft.selectMandatory(mandatoryIds)) setMandatoryOverride(null);
            }}>
              {draft.saving ? 'Saving…' : 'Save mandatory selection'}
            </button>
          </> : <p className="student-muted">No mandatory courses remain for this student in this term.</p>}
        </section>
        <section className="student-detail-list"><h4>Eligible other courses</h4>
          {data.eligibleCourses.length ? <>
            <InstantSearch value={eligibleSearch.query} onChange={eligibleSearch.setQuery} label="Search eligible courses"
              placeholder="Course code or name" summary={`${eligibleSearch.results.length} of ${data.eligibleCourses.length} courses`} />
            {eligibleSearch.results.length ? eligibleSearch.results.map((course) => <div className="student-history-row" key={course.courseId}>
              <strong>{course.code}</strong><span>{course.name} · {course.creditHours} hours</span>
              <button type="button" className="btn-ghost" disabled={draft.saving} onClick={() => draft.addCourse(course.courseId)}>Add course</button>
            </div>) : <p className="student-muted">No eligible courses match this search.</p>}
          </> : <p className="student-muted">There are no other eligible published courses for this term.</p>}
        </section></>}
        <section className="student-detail-list"><h4>{editable ? 'Draft courses and groups' : 'Schedule courses and groups'}</h4>
          <AdvisingDraftCourses entries={entries} activeCourseId={editable ? pickerCourse?.courseId : null} saving={draft.saving} readOnly={!editable}
            onChooseGroups={(course) => setPickerCourseId(course.courseId)} onRemoveCourse={removeCourse} onRemoveSlot={removeSlot} />
          {editable && pickerCourse && <AdvisingSlotPicker key={pickerCourse.courseId} studentId={studentId} course={pickerCourse}
            version={data.schedule.version} saving={draft.saving} onSave={draft.assignSlots} onClose={() => setPickerCourseId(null)} />}
        </section>
        {entries.some((course) => course.requiredSlotTypes.some((type) => course.slots[type])) && <section className="student-detail-list">
          <h4>Weekly timetable</h4>
          <WeekCalendar meetings={draftMeetings(entries)} weekDays={WEEK_DAYS} />
        </section>}
      </>}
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
