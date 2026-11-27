import { CourseTypeBadge } from './CourseTypeBadge.jsx';
import { IconButton } from './IconButton.jsx';
import { capitalize } from '../utils/scheduleFormat.js';

function DetailItem({ label, children }) {
  return (
    <div className="course-detail-item">
      <span className="data-label">{label}</span>
      <p>{children || 'Not recorded'}</p>
    </div>
  );
}

function formatDate(value) {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.valueOf()) ? date.toLocaleString() : 'Not recorded';
}

// Full catalogue record of one course, opened from the catalogue results table.
export function CatalogueCourseDetails({ course, onEdit, onDelete }) {
  const hours = [
    ['Lecture hours', course.lectureHours],
    ['Tutorial hours', course.tutorialHours],
    ['Lab hours', course.labHours],
  ];
  const hasBreakdown = hours.some(([, value]) => value > 0);

  return (
    <section className="course-detail-view">
      <header className="course-detail-heading">
        <div>
          <span className="record-eyebrow">Course</span>
          <h2 className="record-title">{course.code}</h2>
          <p>{course.name}</p>
        </div>
        <div className="course-detail-actions">
          <IconButton icon="edit" label={`Edit ${course.code}`} onClick={() => onEdit(course)} />
          <button type="button" className="btn-danger" onClick={() => onDelete(course)}>Delete course</button>
        </div>
      </header>

      <div className="course-detail-grid">
        <section className="card course-detail-section">
          <h3>Course information</h3>
          <div className="course-detail-items">
            <DetailItem label="Code">{course.code}</DetailItem>
            <DetailItem label="Type"><CourseTypeBadge type={course.type} /></DetailItem>
            <DetailItem label="Credit hours">{course.creditHours}</DetailItem>
            <DetailItem label="Offering seasons">
              {course.offeringSeasons?.map(capitalize).join(', ')}
            </DetailItem>
            {hasBreakdown && hours.map(([label, value]) => (
              <DetailItem key={label} label={label}>{String(value)}</DetailItem>
            ))}
            <DetailItem label="Last updated">{formatDate(course.updatedAt)}</DetailItem>
          </div>
        </section>

        <section className="card course-detail-section">
          <h3>Curriculum placement</h3>
          {course.curriculum?.length ? (
            <ul className="course-detail-list">
              {course.curriculum.map((item) => (
                <li key={item.major}><strong>{item.major}</strong><span>Semester {item.semester}</span></li>
              ))}
            </ul>
          ) : <p className="text-muted">This course is not placed in any major yet.</p>}

          <h3 className="course-detail-subheading">Prerequisites</h3>
          {course.prerequisites?.length ? (
            <ul className="course-detail-list">
              {course.prerequisites.map((item) => (
                <li key={item.code}><strong>{item.code}</strong><span>{item.name}</span></li>
              ))}
            </ul>
          ) : <p className="text-muted">No prerequisites.</p>}
        </section>
      </div>
    </section>
  );
}
