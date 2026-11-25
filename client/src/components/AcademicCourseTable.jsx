import { useId, useState } from 'react';
import { sittingLabels } from '../utils/academicLabels.js';
import { CourseResultBadge } from './CourseResultBadge.jsx';

const previewCount = 5;

// A course's identity with its result right beside it (code, status chip, grade), the name underneath,
// so a record's result never drifts to the far edge of a wide row. Shared with the transcript.
// `gradeExpected` says a result should have a grade, so a missing one is reported instead of left blank.
export function AcademicCourseCell({ course, status, grade, showStatus = false, gradeExpected = false }) {
  return <td className="academic-course-cell">
    <div className="academic-course-line">
      <strong>{course.code}</strong>
      {showStatus && <CourseResultBadge status={status} />}
      {grade ? <span className="academic-grade">Grade <b>{grade}</b></span>
        : gradeExpected && <span className="academic-grade">No grade recorded</span>}
    </div>
    <span className="academic-course-name">{course.name}</span>
  </td>;
}

// Completed records show their grade, current ones an In progress chip and remaining courses their
// prerequisites and offering seasons. Order is as the server sends it.
export function AcademicCourseTable({ courses, remaining = false, emptyMessage, label = 'Course records' }) {
  const tableId = useId();
  const [expanded, setExpanded] = useState(false);
  const visibleCourses = expanded ? courses : courses.slice(0, previewCount);
  if (!courses.length) return <p className="academic-empty">{emptyMessage}</p>;
  return <>
    <div id={tableId} className="academic-table-scroll" tabIndex={0} role="region" aria-label={`${label} table`}>
    <table className="academic-table">
      <thead><tr><th scope="col">{remaining ? 'Course' : 'Course and result'}</th><th scope="col" className="cell-num">Credit hours</th>
        {remaining ? <><th scope="col">Prerequisites</th><th scope="col">Offering season</th></>
          : <th scope="col">Academic year / sitting</th>}
      </tr></thead>
      <tbody>{visibleCourses.map((item) => {
        const course = remaining ? item : item.course;
        return <tr key={item.id}>
          {remaining ? <AcademicCourseCell course={course} />
            : <AcademicCourseCell course={course} status={item.status} grade={item.grade} showStatus={item.status !== 'passed'}
              gradeExpected={item.status === 'passed'} />}
          <td className="academic-number cell-num" data-label="Credit hours">{course.creditHours ?? 'Unavailable'}</td>
          {remaining ? <><td data-label="Prerequisites"><div>{course.prerequisites.length ? course.prerequisites.map((prerequisite, index) =>
            <span key={prerequisite.id ?? index}>{prerequisite.code} · {prerequisite.name}</span>) : 'None'}</div></td>
            <td data-label="Offering season">{course.offeringSeasons.map((season) => sittingLabels[season]).join(', ')}</td></>
            : <td data-label="Year / sitting">{item.academicYear} · {sittingLabels[item.sitting]}</td>}
        </tr>;
      })}</tbody>
    </table>
    </div>
    {courses.length > previewCount && <div className="academic-course-actions">
      <p className="academic-muted" role="status">Showing {visibleCourses.length} of {courses.length} courses</p>
      <button type="button" className="btn-ghost" aria-controls={tableId} aria-expanded={expanded}
        aria-label={expanded ? `Show fewer ${label.toLowerCase()}` : `Show all ${courses.length} ${label.toLowerCase()}`}
        onClick={() => setExpanded((value) => !value)}>
        {expanded ? 'Show fewer' : `Show all ${courses.length} courses`}
      </button>
    </div>}
  </>;
}
