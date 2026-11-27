import { useMandatoryCourses } from '../hooks/useMandatoryCourses.js';
import './MandatoryCoursesSection.css';
import { LoadingState } from './LoadingState.jsx';

// #61: failed and unattended courses are mandatory candidates until an approved removal applies.
export function MandatoryCoursesSection({ studentId }) {
  const { courses, error, loading, refresh } = useMandatoryCourses(studentId);

  return (
    <section className="card student-detail-section" aria-labelledby="mandatory-courses-title">
      <div className="mandatory-header">
        <h3 id="mandatory-courses-title">Mandatory-course candidates</h3>
        {courses.length > 0 && <span className="badge badge-butter">{courses.length} candidate{courses.length === 1 ? '' : 's'}</span>}
      </div>
      {loading && <LoadingState label="Loading failed and unattended courses…" />}
      {error && (
        <>
          <p className="alert-error" role="alert">{error}</p>
          <button type="button" className="btn-ghost" onClick={refresh}>Try again</button>
        </>
      )}
      {!loading && !error && !courses.length && (
        <p className="student-muted">No failed or unattended courses are waiting to be retaken.</p>
      )}
      {courses.length > 0 && (
        <>
          <p className="mandatory-notice">
            Failed and unattended courses are mandatory unless an approved removal applies.
          </p>
          <ul className="mandatory-list">
            {courses.map((course) => (
              <li className="mandatory-card" key={course.courseId}>
                <div className="mandatory-card-top">
                  <span className="mandatory-code">{course.code}</span>
                  <span className="mandatory-hours">{course.creditHours} credit hrs</span>
                </div>
                <p className="mandatory-name">{course.name}</p>
                <ul className="mandatory-attempts" aria-label={`Attempts for ${course.code}`}>
                  {course.records.map((record, index) => (
                    <li key={index}
                      className={`mandatory-attempt mandatory-attempt-${record.status}`}>
                      {record.status} · {record.academicYear} {record.sitting}{record.grade ? ` · ${record.grade}` : ''}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
