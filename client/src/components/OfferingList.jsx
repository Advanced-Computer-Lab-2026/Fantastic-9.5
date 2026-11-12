// Offering rows for the selected term; selecting one opens its details and slots.
export function OfferingList({ offerings, loading, selectedId, onSelect, title, eyebrow }) {
  return (
    <section className="list-panel" aria-labelledby="offering-list-title">
      <div className="panel-heading">
        <div>{eyebrow && <p className="eyebrow">{eyebrow}</p>}<h2 id="offering-list-title">{title}</h2></div>
        <span className="count-pill">{offerings.length}</span>
      </div>
      {loading ? <p className="state-message">Loading offerings...</p>
        : offerings.length === 0 ? <p className="state-message">No offerings match these filters. Create one from the “Create offering” tab.</p>
          : (
            <div className="offering-list">
              {offerings.map((offering) => (
                <button type="button" key={offering._id} onClick={() => onSelect(offering._id)}
                  className={`offering-row ${selectedId === offering._id ? 'selected' : ''}`}>
                  <span>
                    <strong>{offering.course.code}</strong>
                    <small>{offering.course.name} · {offering.term.academicYear} {offering.term.season}</small>
                  </span>
                  <span className={`publication ${offering.isPublished ? 'published' : 'unpublished'}`}>
                    {offering.isPublished ? 'published' : 'unpublished'}
                  </span>
                </button>
              ))}
            </div>
          )}
    </section>
  );
}
