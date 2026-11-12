import { BackLink } from '../components/BackLink.jsx';
import { EmptyState } from '../components/EmptyState.jsx';
import { LoadingState } from '../components/LoadingState.jsx';
import { Navbar } from '../components/Navbar.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { useMyGraduationPlan } from '../hooks/useMyGraduationPlan.js';
import { termLabel } from '../utils/graduationPlanFormat.js';
import './MyGraduationPlanPage.css';

// #114: the advising student's own graduation plan. It appears only after the Coordinator accepted it;
// until then the page says so without revealing drafts or plans still under review.
export function MyGraduationPlanPage() {
  const { plan, loading, error, reload } = useMyGraduationPlan();
  return (
    <div className="page">
      <Navbar />
      <main className="page-main">
        <BackLink href="#home" />
        <PageHeader badge={<span className="badge badge-butter">Advising student</span>}
          title={<>My graduation <span className="coral-text">plan</span></>}
          subtitle="The terms in which you will take each remaining course, as accepted by the Coordinator." />
        {loading && <LoadingState label="Loading your graduation plan…" />}
        {error && (
          <section className="card">
            <p className="alert-error" role="alert">{error}</p>
            <button type="button" className="btn-primary" onClick={reload}>Try again</button>
          </section>
        )}
        {!loading && !error && !plan && (
          <EmptyState title="No accepted graduation plan yet">
            Your Advisor prepares your plan and the Coordinator has to accept it. It appears here once that happens.
          </EmptyState>
        )}
        {plan && (
          <>
            <p className="my-plan-summary">
              Accepted {new Date(plan.acceptedAt).toLocaleDateString()}
              {plan.advisor ? ` · Prepared by ${plan.advisor.fullName}` : ''}
            </p>
            {plan.exitExamCourse && (
              <p className="my-plan-exam" role="status">
                <strong>{plan.exitExamCourse.code} {plan.exitExamCourse.name}</strong> is covered by an approved exit exam, so it is not placed in a term.
              </p>
            )}
            <div className="my-plan-terms">
              {plan.terms.map((term) => (
                <section key={`${term.academicYear}:${term.season}`} className="card my-plan-term"
                  aria-label={termLabel(term)}>
                  <div className="my-plan-term-heading">
                    <h2>{termLabel(term)}</h2>
                    <span>{term.creditHours} credit hours</span>
                  </div>
                  <ul>
                    {term.courses.map((course) => (
                      <li key={course.id}><strong>{course.code}</strong> {course.name}
                        <span>{course.creditHours} credit hours</span></li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          </>
        )}
      </main>
    </div>
  );
}
