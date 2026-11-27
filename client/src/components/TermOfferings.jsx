import { useEffect, useState } from 'react';
import { listOfferingsApi } from '../api/courseOfferingsApi.js';
import { EmptyState } from './EmptyState.jsx';
import { LoadingState } from './LoadingState.jsx';

const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;

// Read-only list of the course offerings in one term, with a jump to manage them on the Course offerings page.
export function TermOfferings({ term, onManage }) {
  const [state, setState] = useState({ termId: '', offerings: [], error: '' });
  const loading = state.termId !== term._id;

  useEffect(() => {
    let current = true;
    listOfferingsApi({ termId: term._id })
      .then((offerings) => current && setState({ termId: term._id, offerings, error: '' }))
      .catch((error) => current && setState({ termId: term._id, offerings: [], error: error.message }));
    return () => { current = false; };
  }, [term._id]);

  const { offerings, error } = state;
  const published = offerings.filter((offering) => offering.isPublished).length;
  const sorted = [...offerings].sort((a, b) => a.course.code.localeCompare(b.course.code));

  return (
    <section className="card admin-table-card term-offerings" aria-labelledby="term-offerings-title">
      <div className="admin-section-heading">
        <div>
          <h2 id="term-offerings-title">Course offerings</h2>
          {!loading && !error && offerings.length > 0 && (
            <span className="text-muted">{plural(offerings.length, 'offering')} · {published} published, {offerings.length - published} unpublished</span>
          )}
        </div>
        <button type="button" className="btn-ghost" onClick={() => onManage(term._id)}>Manage in Course offerings</button>
      </div>
      {loading ? <div className="admin-state"><LoadingState label="Loading offerings…" rows={3} /></div>
        : error ? <div className="admin-state"><p className="alert-error" role="alert">{error}</p></div>
          : offerings.length === 0 ? (
            <div className="admin-state">
              <EmptyState title="No offerings in this term yet">
                Create offerings or duplicate them from a previous term on the Course offerings page.
              </EmptyState>
            </div>
          ) : (
            <div className="data-table-wrap">
              <table className="data-table">
                <thead><tr><th>Course</th><th>Groups</th><th>Instructors</th><th>Status</th></tr></thead>
                <tbody>
                  {sorted.map((offering) => (
                    <tr key={offering._id}>
                      <td><strong>{offering.course.code}</strong><br /><small>{offering.course.name}</small></td>
                      <td data-label="Groups">{plural(offering.slots?.length ?? 0, 'group')}</td>
                      <td data-label="Instructors">{offering.instructors?.length ? offering.instructors.join(', ') : <span className="text-muted">None yet</span>}</td>
                      <td data-label="Status">
                        <span className={`badge ${offering.isPublished ? 'badge-mint' : 'badge-butter'}`}>
                          {offering.isPublished ? 'published' : 'unpublished'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
    </section>
  );
}
