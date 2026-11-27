import { useStudentPreferences } from '../hooks/useStudentPreferences.js';
import { describePreference } from '../utils/preferenceFormat.js';
import { LoadingState } from './LoadingState.jsx';

function formatDate(value) {
  const date = new Date(value);
  return value && !Number.isNaN(date.valueOf()) ? date.toLocaleString() : 'Not recorded';
}

// #58: an advising student's latest submitted preferences, shown while building their schedule.
// `embedded` renders it as a section of the schedule builder instead of its own card.
export function StudentPreferencesSection({ studentId, embedded = false }) {
  const { data, error, loading, refresh } = useStudentPreferences(studentId);
  const preference = data?.preference;
  const term = data?.term;

  return (
    <section className={embedded ? 'builder-step' : 'card student-detail-section'} aria-labelledby="student-preferences-title">
      {embedded ? <h4 id="student-preferences-title" className="builder-step-title">Student preferences</h4>
        : <h3 id="student-preferences-title">Scheduling preferences</h3>}
      {loading && <LoadingState label="Loading scheduling preferences…" />}
      {error && (
        <>
          <p className="alert-error" role="alert">{error}</p>
          <button type="button" className="btn-ghost" onClick={refresh}>Try again</button>
        </>
      )}
      {!loading && !error && !preference && (
        <p className="student-muted">
          This student has not submitted scheduling preferences{term ? ` for ${term.season} ${term.academicYear}` : ''}.
          You can still build their schedule.
        </p>
      )}
      {preference && (
        <>
          <p className="student-muted">
            {term ? `${term.season} ${term.academicYear} · ` : ''}Last updated {formatDate(preference.updatedAt)}.
            Listed highest priority first. Satisfy them only where academic and scheduling rules allow.
          </p>
          {preference.items.length ? (
            <ol className="student-preference-list">
              {preference.items.map((item, index) => (
                <li key={index}>{describePreference(item)}</li>
              ))}
            </ol>
          ) : <p className="student-muted">The student submitted a note but no ranked preferences.</p>}
          {preference.note && (
            <div className="student-detail-item">
              <span className="data-label">Student note</span>
              <p>{preference.note}</p>
            </div>
          )}
        </>
      )}
    </section>
  );
}
