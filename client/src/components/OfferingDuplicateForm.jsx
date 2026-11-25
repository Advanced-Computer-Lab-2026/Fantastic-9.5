import { useState } from 'react';
import { useDuplicateOfferings } from '../hooks/useDuplicateOfferings.js';
import { capitalize } from '../utils/scheduleFormat.js';

const termName = (term) => `${term.academicYear} · ${capitalize(term.season)}`;

// Year first, then season. The term chosen on the other side is disabled so a term can't be picked twice.
function TermPicker({ label, terms, year, termId, blockedId, season, onYear, onTerm }) {
  // Once the other side is chosen, only terms of the same season are offered.
  const options = season ? terms.filter((term) => term.season === season) : terms;
  const years = [...new Set(options.map((term) => term.academicYear))].sort();
  const inYear = options.filter((term) => term.academicYear === year);
  return (
    <fieldset className="duplicate-picker">
      <legend className="form-label">{label}</legend>
      <label className="form-group"><span className="form-label">Academic year</span>
        <select className="form-input" value={year} onChange={(event) => onYear(event.target.value)}>
          <option value="">Choose a year</option>
          {years.map((item) => <option key={item} value={item}>{item}</option>)}
        </select>
      </label>
      <label className="form-group"><span className="form-label">Semester</span>
        <select className="form-input" value={termId} disabled={!year} onChange={(event) => onTerm(event.target.value)}>
          <option value="">{year ? 'Choose a semester' : 'Choose a year first'}</option>
          {inYear.map((term) => (
            <option key={term._id} value={term._id} disabled={term._id === blockedId}>
              {capitalize(term.season)}{term._id === blockedId ? ' (already chosen)' : ''}
            </option>
          ))}
        </select>
      </label>
    </fieldset>
  );
}

// #24: copy a previous term's offerings into an existing term as unpublished drafts.
export function OfferingDuplicateForm({ terms, onCopied, onViewTarget }) {
  const [sourceYear, setSourceYear] = useState('');
  const [sourceId, setSourceId] = useState('');
  const [targetYear, setTargetYear] = useState('');
  const [targetId, setTargetId] = useState('');
  const { running, report, error, duplicate, reset } = useDuplicateOfferings();

  const source = terms.find((term) => term._id === sourceId);
  const target = terms.find((term) => term._id === targetId);
  const wrongOrder = source && target && new Date(source.termStartDate) >= new Date(target.termStartDate);
  const problem = wrongOrder ? 'The source term must come before the target term.' : '';

  const pick = (setYear, setId, other) => ({
    onYear: (value) => { setYear(value); setId(''); reset(); },
    onTerm: (value) => {
      setId(value); reset();
      // Source and target must share a season: drop the other side if it no longer matches.
      const chosen = terms.find((term) => term._id === value);
      if (chosen && other.term && other.term.season !== chosen.season) { other.setId(''); other.setYear(''); }
    },
  });

  async function submit(event) {
    event.preventDefault();
    const result = await duplicate(sourceId, targetId);
    if (result) onCopied?.(result);
  }

  return (
    <section className="card" aria-label="Duplicate course offerings">
      <form onSubmit={submit} noValidate>
        <h2>Duplicate offerings from a previous term</h2>
        <p className="text-muted">
          Copies courses, instructors, eligible groups and every lecture, tutorial and lab group (days, times, rooms, capacity)
          as <strong>unpublished drafts</strong>. Students, seat counts and schedules are not copied, and courses the target
          term already offers are skipped, never overwritten. Review and publish the copies before scheduling uses them.
        </p>
        <div className="duplicate-terms">
          <TermPicker label="Copy from (source)" terms={terms} year={sourceYear} termId={sourceId} blockedId={targetId} season={target?.season} {...pick(setSourceYear, setSourceId, { term: target, setId: setTargetId, setYear: setTargetYear })} />
          <TermPicker label="Copy into (target)" terms={terms} year={targetYear} termId={targetId} blockedId={sourceId} season={source?.season} {...pick(setTargetYear, setTargetId, { term: source, setId: setSourceId, setYear: setSourceYear })} />
        </div>
        {problem && <div className="alert-error" role="alert">{problem}</div>}
        {error && <div className="alert-error" role="alert">{error}</div>}
        <button type="submit" className="btn btn-primary" disabled={running || !sourceId || !targetId || Boolean(problem)}>
          {running ? 'Copying offerings…' : 'Copy offerings as drafts'}
        </button>
      </form>

      {report && (
        <div className="duplicate-report" role="status">
          <div className="alert-success">
            {report.copiedCount === 0
              ? 'No offerings were copied.'
              : `${report.copiedCount} offering${report.copiedCount === 1 ? '' : 's'} copied into ${termName(report.target)} as unpublished drafts.`}
          </div>
          {report.copied.length > 0 && <p><strong>Copied:</strong> {report.copied.join(', ')}</p>}
          {report.skipped.length > 0 && (
            <>
              <h3>Skipped ({report.skipped.length})</h3>
              <ul>{report.skipped.map((item) => <li key={item.courseCode}><strong>{item.courseCode}</strong>: {item.reason}</li>)}</ul>
            </>
          )}
          {report.conflicts.length > 0 && (
            <>
              <h3>Conflicts to review ({report.conflicts.length})</h3>
              <ul>{report.conflicts.map((item) => <li key={item.message}>{item.message}</li>)}</ul>
              <p className="text-muted">The copies are still saved as drafts. Edit the affected groups before publishing.</p>
            </>
          )}
          {report.copiedCount > 0 && (
            <button type="button" className="btn btn-ghost" onClick={() => onViewTarget(report.target._id)}>
              Review copied offerings
            </button>
          )}
        </div>
      )}
    </section>
  );
}
