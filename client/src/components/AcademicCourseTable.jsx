import { sittingLabels } from '../utils/academicLabels.js';

export function AcademicCourseTable({ courses, remaining = false, emptyMessage }) {
  if (!courses.length) return <p className="academic-empty">{emptyMessage}</p>;
  return <div className="academic-table-scroll" tabIndex={0} role="region" aria-label={remaining ? 'Remaining courses' : 'Course records'}>
    <table className="academic-table">
      <thead><tr><th scope="col">Course</th><th scope="col">Credit hours</th>
        {remaining ? <><th scope="col">Prerequisites</th><th scope="col">Offering season</th></>
          : <><th scope="col">Academic year / sitting</th><th scope="col">Grade</th></>}
      </tr></thead>
      <tbody>{courses.map((item) => {
        const course = remaining ? item : item.course;
        return <tr key={item.id}><td><strong>{course.code}</strong><span>{course.name}</span></td>
          <td className="academic-number" data-label="Credit hours">{course.creditHours ?? 'Unavailable'}</td>
          {remaining ? <><td data-label="Prerequisites"><div>{course.prerequisites.length ? course.prerequisites.map((prerequisite, index) =>
            <span key={prerequisite.id ?? index}>{prerequisite.code} · {prerequisite.name}</span>) : 'None'}</div></td>
            <td data-label="Offering season">{course.offeringSeasons.map((season) => sittingLabels[season]).join(', ')}</td></>
            : <><td data-label="Year / sitting"><div>{item.academicYear}<span>{sittingLabels[item.sitting]}</span></div></td>
              <td data-label="Grade">{item.grade ?? 'Pending'}</td></>}
        </tr>;
      })}</tbody>
    </table>
  </div>;
}
