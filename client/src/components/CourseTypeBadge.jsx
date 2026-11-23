import './CourseTypeBadge.css';

const LABELS = { core: 'Core', elective: 'Elective', huma: 'HUMA' };

// Labelled course-type chip (category, not status), identical wherever a course's type is shown.
export function CourseTypeBadge({ type, className = '' }) {
  if (!type) return null;
  const known = Object.hasOwn(LABELS, type);
  return <span className={`course-type-badge${known ? ` course-type-${type}` : ''} ${className}`.trim()}>{LABELS[type] ?? type}</span>;
}
