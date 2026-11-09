import { useState } from 'react';
import { BackLink } from '../components/BackLink.jsx';
import { Navbar } from '../components/Navbar.jsx';
import { GraduationPlanCourseTable } from '../components/GraduationPlanCourseTable.jsx';
import { GraduationPlanSummary } from '../components/GraduationPlanSummary.jsx';
import { SavedGraduationPlan } from '../components/SavedGraduationPlan.jsx';
import { useGraduationPlan } from '../hooks/useGraduationPlan.js';
import { termLabel, termTotals, toPlanTerms } from '../utils/graduationPlanFormat.js';
import './GraduationPlanPage.css';

const STANDING_LABELS = { good: 'Good standing', probation: 'Probation' };

// #103: an Advisor assigns every remaining course of an advising student to upcoming terms.
export function GraduationPlanPage({ studentId, onBack }) {
  const { data, loading, error, refresh, createPlan, saving, saveError, saved } = useGraduationPlan(studentId);
  const [assignments, setAssignments] = useState({});

  function assign(courseId, key) {
    setAssignments((current) => {
      const next = { ...current };
      if (key) next[courseId] = key; else delete next[courseId];
      return next;
    });
  }

  async function save(event) {
    event.preventDefault();
    if (await createPlan(toPlanTerms(assignments, data.terms))) setAssignments({});
  }

  const allCourses = data ? [...data.requiredCourses, ...data.electiveOptions] : [];
  const unassignedCount = data
    ? data.requiredCourses.filter((course) => !assignments[course.id] && !course.approvedExitExam).length : 0;
  const electivesPlanned = data ? data.electiveOptions.filter((course) => assignments[course.id]).length : 0;
  const hasAssignments = Object.keys(assignments).length > 0;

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

      {saved && <p className="alert-success plan-alert" role="status">Graduation plan saved as your private draft.</p>}

      {data.plan ? <SavedGraduationPlan plan={data.plan} courses={allCourses} /> : <form onSubmit={save} noValidate>
        <section className="card plan-section" aria-labelledby="required-heading">
          <div className="plan-section-heading"><h2 id="required-heading">Remaining courses</h2>
            <span>{data.requiredCourses.length} courses</span></div>
          <p className="plan-muted">Prerequisites must be passed, in progress, or planned in an earlier term. A failed
            course with an approved exit exam may be left out.</p>
          <GraduationPlanCourseTable label="Remaining courses" courses={data.requiredCourses} terms={data.terms}
            assignments={assignments} onAssign={assign} emptyLabel="Not assigned" disabled={saving}
            emptyMessage="Every course in this major is passed or in progress." />
        </section>

        <section className="card plan-section" aria-labelledby="electives-heading">
          <div className="plan-section-heading"><h2 id="electives-heading">Electives</h2>
            <span>Choose {data.electivesNeeded}</span></div>
          <GraduationPlanCourseTable label="Electives" courses={data.electiveOptions} terms={data.terms}
            assignments={assignments} onAssign={assign} emptyLabel="Not taking" disabled={saving}
            emptyMessage="No electives remain in this major's catalogue." />
        </section>

        <GraduationPlanSummary totals={termTotals(assignments, data.terms, allCourses)}
          unassignedCount={unassignedCount} electivesPlanned={electivesPlanned} electivesNeeded={data.electivesNeeded} />

        {saveError && <div className="alert-error plan-alert" role="alert">
          <p>{saveError.message}</p>
          {saveError.details.length > 1 && <ul>{saveError.details.map((detail) => <li key={detail}>{detail}</li>)}</ul>}
        </div>}
        <div className="plan-actions">
          <button type="submit" className="btn-primary" disabled={saving || !hasAssignments}>
            {saving ? 'Saving…' : 'Save graduation plan'}</button>
          <button type="button" className="btn-ghost" disabled={saving || !hasAssignments}
            onClick={() => setAssignments({})}>Clear assignments</button>
        </div>
      </form>}
    </>}
  </main></div>;
}
