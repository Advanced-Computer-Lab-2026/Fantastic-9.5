import { EmptyState } from './EmptyState.jsx';
import { LoadingState } from './LoadingState.jsx';

// Offering rows for the selected term; selecting one opens its details and slots.
export function OfferingList({ offerings, loading, selectedId, onSelect, onCreate, title, eyebrow }) {
  return (
    <section className="offering-list" aria-labelledby="offering-list-title">
      <div className="offering-list-heading">
        <div>{eyebrow && <span className="form-label">{eyebrow}</span>}<h2 id="offering-list-title">{title}</h2></div>
        <span className="badge badge-butter">{offerings.length}</span>
      </div>
      {loading ? <LoadingState label="Loading offerings…" rows={4} />
        : offerings.length === 0 ? (
          <EmptyState title="No offerings match"
            action={<button type="button" className="btn-primary" onClick={onCreate}>Create offering</button>}>
            Nothing matches these filters. Widen them, or create the offering you are looking for.
          </EmptyState>
        ) : (
          <div className="offering-rows">
            {offerings.map((offering) => (
              <button type="button" key={offering._id} onClick={() => onSelect(offering._id)}
                className="pick-row" aria-pressed={selectedId === offering._id}>
                <span>
                  <strong>{offering.course.code}</strong>
                  <small>{offering.course.name} · {offering.term.academicYear} {offering.term.season}</small>
                </span>
                <span className={`badge ${offering.isPublished ? 'badge-mint' : 'badge-butter'}`}>
                  {offering.isPublished ? 'published' : 'unpublished'}
                </span>
              </button>
            ))}
          </div>
        )}
    </section>
  );
}
