import { describeConstraint, COURSE_ROLE_LABELS, OPTION_TAG_LABELS, dayRangeLabel, daysLabel, durationLabel, groupsLabel } from '../utils/copilotFormat.js';

const STATUS = {
  met: { label: 'Met', chip: 'journey-chip-done' },
  missed: { label: 'Missed', chip: 'journey-chip-pending' },
  notApplicable: { label: 'Not applicable', chip: 'journey-chip-neutral' },
};

// One generated schedule option: key facts, how each constraint fares, courses and groups, and the AI summary.
// `actions` is rendered at the foot (omitted in read-only views such as Copilot activity). `compact` leaves out
// the course list, for comparing options side by side.
export function CopilotOptionCard({ option, constraints, explanation, selected = false, applied = false, compact = false, actions = null }) {
  const byKey = new Map(constraints.map((constraint) => [constraint.key, constraint]));
  const lines = ['met', 'missed', 'notApplicable'].flatMap((status) => option.summary[status]
    .filter((key) => byKey.has(key)).map((key) => ({ key, status, text: describeConstraint(byKey.get(key)) })));
  const ai = explanation?.source === 'ai' ? explanation.perOption.find((item) => item.optionId === option.optionId) : null;
  const titleId = `copilot-option-${option.optionId}`;
  return <article className={`copilot-option${selected ? ' is-selected' : ''}`} aria-labelledby={titleId}>
    <header className="copilot-option-head">
      <h5 id={titleId}>Option {option.optionId}</h5>
      <div className="copilot-option-tags">
        {applied && <span className="journey-chip journey-chip-done">Applied</span>}
        {option.tags.map((tag) => <span key={tag} className="journey-chip journey-chip-accent">{OPTION_TAG_LABELS[tag]}</span>)}
      </div>
    </header>
    <dl className="copilot-facts">
      <div><dt>Credit hours</dt><dd>{option.summary.creditHours} h</dd></div>
      <div><dt>Days on campus</dt><dd>{daysLabel(option.summary)}</dd></div>
      <div><dt>Day span</dt><dd>{dayRangeLabel(option.summary)}</dd></div>
      <div><dt>Gaps per week</dt><dd>{durationLabel(option.summary.gapMinutes)}</dd></div>
    </dl>
    {ai && <section className="copilot-ai" aria-label={`AI summary of option ${option.optionId}`}>
      <span className="copilot-ai-label">AI summary</span>
      <p>{ai.summary}</p>
      {ai.tradeOffs.length > 0 && <ul>{ai.tradeOffs.map((point) => <li key={point}>{point}</li>)}</ul>}
    </section>}
    {lines.length > 0 && <section>
      <h6 className="copilot-subtitle">Preferences</h6>
      <ul className="copilot-checks">
        {lines.map((line) => <li key={line.key}>
          <span className={`journey-chip ${STATUS[line.status].chip}`}>{STATUS[line.status].label}</span>
          <span>{line.text}</span>
        </li>)}
      </ul>
    </section>}
    {compact ? <p className="copilot-course-count">{option.courses.length} course{option.courses.length === 1 ? '' : 's'}: {option.courses.map((course) => course.code).join(', ')}</p> : <section>
      <h6 className="copilot-subtitle">Courses</h6>
      <ul className="copilot-courses">
        {option.courses.map((course) => <li key={course.courseId}>
          <strong>{course.code}</strong>
          <span className="copilot-course-groups">{groupsLabel(course.groups)}</span>
          <span className="copilot-course-hours">{course.creditHours} h</span>
          {course.role !== 'optional' && <span className="copilot-course-role">{COURSE_ROLE_LABELS[course.role]}</span>}
        </li>)}
      </ul>
    </section>}
    {option.warnings.length > 0 && <ul className="copilot-warnings">
      {option.warnings.map((warning) => <li key={warning}>{warning}</li>)}
    </ul>}
    {actions && <footer className="copilot-option-actions">{actions}</footer>}
  </article>;
}
