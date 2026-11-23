import { useState } from 'react';
import { BackLink } from '../components/BackLink.jsx';
import { Navbar } from '../components/Navbar.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { SectionTabs } from '../components/SectionTabs.jsx';
import { ExitExamRequestSection } from '../components/ExitExamRequestSection.jsx';
import { GraduationPlanBuilder } from '../components/GraduationPlanBuilder.jsx';
import { GraduationPlanStatusBar } from '../components/GraduationPlanStatusBar.jsx';
import { SavedGraduationPlan } from '../components/SavedGraduationPlan.jsx';
import { useExitExamRequests } from '../hooks/useExitExamRequests.js';
import { useGraduationPlan } from '../hooks/useGraduationPlan.js';
import { assignmentsFromPlan, termLabel, termTotals, toPlanTerms } from '../utils/graduationPlanFormat.js';
import './GraduationPlanPage.css';

const STANDING_LABELS = { good: 'Good standing', probation: 'Probation' };
const SAVED_MESSAGES = {
  created: 'Saved as your private draft. Only you can see it until it is submitted.',
  updated: 'Your draft graduation plan was updated.',
  deleted: 'Your draft graduation plan was deleted. You can create a new plan.',
  submitted: 'Graduation plan submitted. It is now read-only while it awaits the Coordinator’s decision.',
};
const STATUS_LABELS = { pending: 'Pending', approved: 'Approved', rejected: 'Rejected' };

// #103–#107 graduation plan and #108 exit exam for one advising student, split into tabs: Plan
// (summary or saved plan), Remaining courses and Electives while building, and Exit exam.
export function GraduationPlanPage({ studentId, initialTab = '', onBack }) {
  const { data, loading, error, refresh, savePlan, deletePlan, submitPlan, saving, saveError, saved, clearFeedback } = useGraduationPlan(studentId);
  const exitExam = useExitExamRequests(studentId);
  const [assignments, setAssignments] = useState({});
  const [editing, setEditing] = useState(false);
  const [tab, setTab] = useState(initialTab);

  const allCourses = data ? [...data.requiredCourses, ...data.electiveOptions] : [];
  const building = Boolean(data && (!data.plan || editing));
  const totals = data ? termTotals(assignments, data.terms, allCourses) : [];
  const unassignedCount = data
    ? data.requiredCourses.filter((course) => !assignments[course.id] && !course.approvedExitExam).length : 0;
  const electivesPlanned = data ? data.electiveOptions.filter((course) => assignments[course.id]).length : 0;

  // The page always opens on Plan; course tabs exist only while building or editing.
  const tabIds = building ? ['plan', 'remaining', 'electives', 'exitExam'] : ['plan', 'exitExam'];
  const activeTab = tabIds.includes(tab) ? tab : 'plan';

  function assign(courseId, key) {
    setAssignments((current) => {
      const next = { ...current };
      if (key) next[courseId] = key; else delete next[courseId];
      return next;
    });
  }

  function startEditing() {
    clearFeedback();
    setAssignments(assignmentsFromPlan(data.plan, allCourses));
    setEditing(true);
    setTab('remaining');
  }

  function stopEditing() {
    clearFeedback();
    setAssignments({});
    setEditing(false);
    setTab('plan');
  }

  function reload() {
    stopEditing();
    refresh();
  }

  async function save(event) {
    event.preventDefault();
    if (await savePlan(toPlanTerms(assignments, data.terms))) {
      setAssignments({});
      setEditing(false);
      setTab('plan');
    }
  }

  async function remove() {
    const done = await deletePlan();
    if (done) setTab('');
    return done;
  }

  function planLabel() {
    if (!data.plan) return 'Plan · Not saved';
    if (data.plan.submittedAt) return 'Plan · Submitted';
    return editing ? 'Plan · Editing' : 'Plan · Draft';
  }

  function exitExamLabel() {
    const latest = exitExam.data?.requests[0];
    if (latest) return `Exit exam · ${STATUS_LABELS[latest.status]}`;
    return exitExam.data?.eligible ? 'Exit exam · Available' : 'Exit exam';
  }

  const tabLabels = data ? {
    plan: planLabel(),
    remaining: `Remaining courses (${unassignedCount ? `${unassignedCount} unassigned` : 'all assigned'})`,
    electives: `Electives (${electivesPlanned}/${data.electivesNeeded})`,
    exitExam: exitExamLabel(),
  } : {};

  return <div className="plan-page"><Navbar /><main className="page-main plan-main">
    <BackLink onClick={onBack} />
    <PageHeader title={<>Graduation <span className="coral-text">plan</span></>} />

    {loading && <p className="plan-muted" role="status">Loading remaining courses…</p>}
    {error && <section className="card plan-section"><p className="alert-error" role="alert">{error}</p>
      <button type="button" className="btn-ghost" onClick={refresh}>Try again</button></section>}

    {data && <>
      <section className="card plan-section" aria-label="Student">
        <span className="record-eyebrow">Student</span>
        <h2 className="record-title">{data.student.fullName}</h2>
        <p className="plan-muted">{data.student.studentId} · {data.student.email}</p>
        <dl className="plan-profile">
          <div><dt>Major</dt><dd>{data.student.major}</dd></div>
          <div><dt>Current semester</dt><dd>Semester {data.student.currentSemester}</dd></div>
          <div><dt>Standing</dt><dd>{STANDING_LABELS[data.student.academicStanding] ?? data.student.academicStanding}</dd></div>
          <div><dt>Plan starts after</dt><dd>{termLabel(data.referenceTerm)}</dd></div>
        </dl>
      </section>

      {saved && !editing && <p className="alert-success plan-alert" role="status">{SAVED_MESSAGES[saved]}</p>}
      {building && saveError && <div className="alert-error plan-alert" role="alert">
        <p>{saveError.message}</p>
        {saveError.details.length > 1 && <ul>{saveError.details.map((detail) => <li key={detail}>{detail}</li>)}</ul>}
        {saveError.status === 409 && <button type="button" className="btn-ghost plan-alert-action" onClick={reload}>
          Reload saved plan</button>}
      </div>}

      <SectionTabs label="Graduation plan sections" active={activeTab} onChange={setTab}
        tabs={tabIds.map((id) => ({ id, label: tabLabels[id] }))} />

      {activeTab === 'exitExam'
        ? <ExitExamRequestSection exitExam={exitExam} />
        : building
          ? <form onSubmit={save} noValidate>
            <GraduationPlanStatusBar unassignedCount={unassignedCount} electivesPlanned={electivesPlanned}
              electivesNeeded={data.electivesNeeded} overLimitTerms={totals.filter((term) => term.hours > term.creditLimit)}
              editing={editing} saving={saving} hasAssignments={Object.keys(assignments).length > 0} onCancel={stopEditing} />
            <GraduationPlanBuilder tab={activeTab} options={data} assignments={assignments} onAssign={assign}
              onClear={() => setAssignments({})} totals={totals} unassignedCount={unassignedCount}
              electivesPlanned={electivesPlanned} saving={saving} editing={editing} onStart={() => setTab('remaining')} />
          </form>
          : <SavedGraduationPlan key={data.plan.id} plan={data.plan} courses={allCourses} onEdit={startEditing}
            onDelete={remove} onSubmit={submitPlan} onReload={reload} busy={saving} error={saveError} />}
    </>}
  </main></div>;
}
