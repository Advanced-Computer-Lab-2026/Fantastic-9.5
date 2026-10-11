import { SelectableList } from './SelectableList.jsx';

// #32: registered courses with credit hours and the total. Selecting one opens #33's details.
export function RegisteredCoursesList({ courses, totalCreditHours, selectedId, onSelect }) {
  const items = courses.map((course) => ({ ...course, _id: course.offering }));
  return <section className="card template-details" aria-label="Registered courses">
    <div className="template-section-heading">
      <h2>Registered courses</h2>
      <span className="badge badge-butter schedule-total">{totalCreditHours} credit hours</span>
    </div>
    <p className="template-muted">{courses.length} {courses.length === 1 ? 'course' : 'courses'}. Select a course to see its lecture, tutorial and lab groups.</p>
    <SelectableList items={items} emptyMessage="No courses are registered in this schedule yet." onSelect={onSelect}
      renderItem={(course) => <>
        <div className="template-list-summary"><strong>{course.code}</strong><span>{course.name}</span></div>
        <span className="schedule-credits">{course.creditHours} CH</span>
        <span className={`badge ${selectedId === course._id ? 'badge-mint' : 'badge-cloud'}`}>
          {selectedId === course._id ? 'Selected' : 'Details'}</span>
      </>} />
  </section>;
}
