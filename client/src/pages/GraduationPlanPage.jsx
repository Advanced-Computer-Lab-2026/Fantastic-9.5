import { useState } from 'react';
import { BackLink } from '../components/BackLink.jsx';
import { Navbar } from '../components/Navbar.jsx';
import { ExitExamRequestSection } from '../components/ExitExamRequestSection.jsx';
import { GraduationPlanBuilder } from '../components/GraduationPlanBuilder.jsx';
import { SavedGraduationPlan } from '../components/SavedGraduationPlan.jsx';
import { useGraduationPlan } from '../hooks/useGraduationPlan.js';
import { assignmentsFromPlan, termLabel, toPlanTerms } from '../utils/graduationPlanFormat.js';
import './GraduationPlanPage.css';

const STANDING_LABELS = { good: 'Good standing', probation: 'Probation' };
const SAVED_MESSAGES = {
  created: 'Saved as your private draft. Only you can see it until it is submitted.',
  updated: 'Your draft graduation plan was updated.',
  deleted: 'Your draft graduation plan was deleted. You can create a new plan below.',
  submitted: 'Graduation plan submitted. It is now read-only while it awaits the Coordinator’s decision.',
};

// #103 create, #104 update, #105 delete, #106 draft and #107 submit: an Advisor assigns every remaining course of an advising student
// to upcoming terms. A saved draft is shown read-only with Edit plan and Delete draft.
export function GraduationPlanPage({ studentId, onBack }) {
  const { data, loading, error, refresh, savePlan, deletePlan, submitPlan, saving, saveError, saved, clearFeedback } = useGraduationPlan(studentId);
  const [assignments, setAssignments] = useState({});
  const [editing, setEditing] = useState(false);
  const allCourses = data ? [...data.requiredCourses, ...data.electiveOptions] : [];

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
  }

  function stopEditing() {
    clearFeedback();
    setAssignments({});
    setEditing(false);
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
    }
  }

  const showBuilder = data && (!data.plan || editing);

  return <div className="plan-page"><Navbar /><main className="plan-main">
    <BackLink label="student directory" onClick={onBack} />
    <header className="plan-heading"><h1>Graduation <span className="coral-text">plan</span></h1>
      <p>Assign every remaining course to an upcoming Winter, Spring or Summer term.</p></header>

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

      <ExitExamRequestSection studentId={studentId} />

      {saved && !editing && <p className="alert-success plan-alert" role="status">{SAVED_MESSAGES[saved]}</p>}

      {showBuilder
        ? <GraduationPlanBuilder options={data} assignments={assignments} onAssign={assign}
          onClear={() => setAssignments({})} onSubmit={save} onCancel={stopEditing} onReload={reload}
          saving={saving} saveError={saveError} editing={editing} />
        : <SavedGraduationPlan key={data.plan.id} plan={data.plan} courses={allCourses} onEdit={startEditing}
          onDelete={deletePlan} onSubmit={submitPlan} onReload={reload} busy={saving} error={saveError} />}
    </>}
  </main></div>;
}
