// Catalogue results table with paging; used by both the search results and the "All courses" tab.
export function CourseTable({ title, result, loading, page, onPage, onOpen, onEdit, onDelete }) {
  return (
    <section className="card admin-table-card">
      <div className="admin-section-heading">
        <h2>{title}</h2>
        <span className="directory-count">{result.total} {result.total === 1 ? 'course' : 'courses'}</span>
      </div>
      {loading ? <p className="admin-state">Loading catalogue...</p>
        : result.items.length === 0 ? <p className="admin-state">No courses match the current filters.</p>
          : (
            <div className="admin-table-scroll">
              <table className="admin-table">
                <thead>
                  <tr><th>Code</th><th>Name</th><th>Type</th><th>Major / semester</th><th>Seasons</th><th /></tr>
                </thead>
                <tbody>
                  {result.items.map((course) => (
                    <tr key={course._id}>
                      <td>
                        <button type="button" className="course-code-link" onClick={() => onOpen(course)}>{course.code}</button>
                      </td>
                      <td>{course.name}<br /><small>{course.creditHours} credit hours</small></td>
                      <td><span className="badge badge-cloud">{course.type}</span></td>
                      <td>{course.curriculum?.map((item) => `${item.major} · ${item.semester}`).join(', ')}</td>
                      <td>{course.offeringSeasons?.join(', ')}</td>
                      <td>
                        <button type="button" className="btn-ghost table-action" onClick={() => onEdit(course)}>Edit</button>
                        <button type="button" className="btn-danger" onClick={() => onDelete(course)}>Delete</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
      {result.pages > 1 && (
        <div className="pagination">
          <button type="button" className="btn-ghost" disabled={page <= 1} onClick={() => onPage(page - 1)}>Previous</button>
          <span>Page {page} of {result.pages}</span>
          <button type="button" className="btn-ghost" disabled={page >= result.pages} onClick={() => onPage(page + 1)}>Next</button>
        </div>
      )}
    </section>
  );
}
