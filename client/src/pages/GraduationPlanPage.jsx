import { useState } from 'react';
import { BackLink } from '../components/BackLink.jsx';
import { Navbar } from '../components/Navbar.jsx';
import { SectionTabs } from '../components/SectionTabs.jsx';
import { ExitExamRequestSection } from '../components/ExitExamRequestSection.jsx';
import { GraduationPlanner } from '../components/GraduationPlanner.jsx';
import { Icon } from '../components/Icon.jsx';
import { PlanLineView } from '../components/PlanLineView.jsx';
import { useExitExamRequests } from '../hooks/useExitExamRequests.js';
import { useGraduationPlan } from '../hooks/useGraduationPlan.js';
import { termLabel } from '../utils/graduationPlanFormat.js';
import './GraduationPlanPage.css';

const STANDING_LABELS = { good: 'Good standing', probation: 'Probation' };
const SAVED_MESSAGES = {
  created: 'Saved as your private draft. Only you can see it until it is submitted.',
  updated: 'Your draft graduation plan was saved.',
  deleted: 'Your draft graduation plan was deleted. You can start a new plan.',
  submitted: 'Graduation plan submitted. It is now read-only while it awaits the Coordinator’s decision.',
};
const EXAM_LABELS = { pending: 'Pending', approved: 'Approved', rejected: 'Rejected' };

// A submitted plan as a read-only line: its term course IDs resolved against the planning options.
function submittedTerms(data) {
  const courses = new Map([...data.requiredCourses, ...data.electiveOptions].map((course) => [course.id, course]));
  return data.plan.terms.map((term) => ({
    ...term,
    courses: term.courses.map((id) => courses.get(id) ?? { id, code: 'Unavailable', name: 'No longer open for planning', creditHours: 0 }),
  }));
}

// #103–#107 graduation plan and #108 exit exam for one advising student. A draft (or no plan yet) opens the
// metro-line planner; a submitted plan is shown read-only on the same line.
export function GraduationPlanPage({ studentId, initialTab = '', onBack }) {
  const { data, loading, error, refresh, savePlan, deletePlan, submitPlan, saving, saveError, saved } = useGraduationPlan(studentId);
  const exitExam = useExitExamRequests(studentId);
  const [tab, setTab] = useState(initialTab === 'exitExam' ? 'exitExam' : 'plan');

  const plan = data?.plan;
  const submitted = Boolean(plan?.submittedAt);
  const examCourse = plan?.exitExamRequest && data
    ? data.requiredCourses.find((course) => course.approvedExitExam?.id === plan.exitExamRequest) : null;

  function planLabel() {
    if (!plan) return 'Plan · Not saved';
    if (plan.decision === 'accepted') return 'Plan · Accepted';
    if (submitted) return 'Plan · Submitted';
    return plan.decision === 'rejected' ? 'Plan · Returned' : 'Plan · Draft';
  }
  function exitExamLabel() {
    const latest = exitExam.data?.requests[0];
    if (latest) return `Exit exam · ${EXAM_LABELS[latest.status]}`;
    return exitExam.data?.eligible ? 'Exit exam · Available' : 'Exit exam';
  }

  return <div className="plan-page"><Navbar /><main className="plan-main">
    <BackLink label="student directory" onClick={onBack} />
    <header className="plan-heading"><h1>Graduation <span className="coral-text">plan</span></h1>
      <p>Place every remaining course on the line, one stop per upcoming Winter, Spring or Summer term.</p></header>

    {loading && <p className="plan-muted" role="status">Loading remaining courses…</p>}
    {error && <section className="card plan-section"><p className="alert-error" role="alert">{error}</p>
      <button type="button" className="btn-ghost" onClick={refresh}>Try again</button></section>}

    {data && <>
      <section className="card plan-section" aria-label="Student">
        <h2>{data.student.fullName}</h2>
        <p className="plan-muted">{data.student.studentId} · {data.student.email}</p>
        <dl className="plan-profile">
          <div><dt>Major</dt><dd>{data.student.major}</dd></div>
          <div><dt>Current semester</dt><dd>Semester {data.student.currentSemester}</dd></div>
          <div><dt>Standing</dt><dd>{STANDING_LABELS[data.student.academicStanding] ?? data.student.academicStanding}</dd></div>
          <div><dt>Plan starts after</dt><dd>{termLabel(data.referenceTerm)}</dd></div>
        </dl>
      </section>

      {saved && <p className="alert-success plan-alert" role="status">{SAVED_MESSAGES[saved]}</p>}
      {saveError && <div className="alert-error plan-alert" role="alert">
        <p>{saveError.message}</p>
        {saveError.details.length > 1 && <ul>{saveError.details.map((detail) => <li key={detail}>{detail}</li>)}</ul>}
        {saveError.status === 409 && <button type="button" className="btn-ghost plan-alert-action" onClick={refresh}>
          Reload saved plan</button>}
      </div>}

      <SectionTabs label="Graduation plan sections" active={tab} onChange={setTab}
        tabs={[{ id: 'plan', label: planLabel() }, { id: 'exitExam', label: exitExamLabel() }]} />

      {tab === 'exitExam' && <ExitExamRequestSection exitExam={exitExam} />}
      {tab === 'plan' && submitted && (
        <section className="card plan-section" aria-label="Submitted plan">
          <div className="plan-section-heading">
            <h2>{plan.decision === 'accepted' ? 'Accepted plan' : 'Submitted plan'}</h2>
            <span className={`badge badge-with-icon ${plan.decision === 'accepted' ? 'badge-mint' : 'badge-butter'}`}>
              <Icon name={plan.decision === 'accepted' ? 'check' : 'clock'} size={14} />
              {plan.decision === 'accepted' ? 'Accepted' : 'Awaiting decision'}</span>
          </div>
          <p className="plan-muted">Submitted {new Date(plan.submittedAt).toLocaleDateString()}. The whole plan is read-only
            {plan.decision === 'accepted' ? '.' : ' until the Coordinator decides.'}</p>
          {plan.decision === 'accepted' && plan.decisionNote && <p><strong>Coordinator’s note:</strong> {plan.decisionNote}</p>}
          <PlanLineView terms={submittedTerms(data)} exitExamCourse={examCourse} label="Submitted plan line" />
        </section>
      )}
      {tab === 'plan' && !submitted && <>
        {plan?.decision === 'rejected' && (
          <div className="plan-notice plan-alert" role="status">
            <strong>The Coordinator returned this plan.</strong> {plan.decisionNote} Correct it and submit again.
          </div>
        )}
        {plan?.issues?.length > 0 && !saved && (
          <p className="plan-muted plan-alert">Your saved draft still has {plan.issues.length} open item{plan.issues.length === 1 ? '' : 's'}; the checklist below shows what is left.</p>
        )}
        <GraduationPlanner key={plan ? `${plan.id}:${plan.version}` : 'new'} studentId={studentId} options={data} saving={saving}
          onSave={savePlan} onSubmit={submitPlan} onDelete={deletePlan} />
      </>}
    </>}
  </main></div>;
}
