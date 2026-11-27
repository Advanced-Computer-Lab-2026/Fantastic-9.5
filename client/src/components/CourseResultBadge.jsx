import { resultLabels } from '../utils/academicLabels.js';
import './CourseResultBadge.css';

// Status tones from the shared badge system: passed is done, in progress is info, failed is danger,
// unattended (no result recorded) stays neutral.
const TONES = { passed: 'badge-mint', current: 'badge-butter', failed: 'badge-coral', unattended: 'badge-cloud' };

// Line clock in the site's icon style (24px viewBox, currentColor stroke, round caps).
const inProgressIcon = <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
  strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
  <circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" />
</svg>;

// A course attempt's result as a labelled chip. In progress is an icon-plus-text chip, never a spinner
// (UI rule 21); the text label carries the meaning, so it reads in grayscale and print.
export function CourseResultBadge({ status }) {
  return <span className={`badge course-result ${TONES[status] ?? 'badge-cloud'}`}>
    {status === 'current' && inProgressIcon}
    {resultLabels[status] ?? status}
  </span>;
}
