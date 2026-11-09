import { EmptyState } from './EmptyState.jsx';
import { LoadingState } from './LoadingState.jsx';

// Catalogue results table with paging; used by both the search results and the "All courses" tab.
// Edit and Delete are always visible; `emptyAction` is the next step when nothing matches.
export function CourseTable({ title, result, loading, page, onPage, onOpen, onEdit, onDelete, emptyAction, failed, onRetry }) {
  return (
    <section className="card admin-table-card">
      <div className="admin-section-heading">
        <h2>{title}</h2>
        <span className="text-muted">{result.total} {result.total === 1 ? 'course' : 'courses'}</span>
      </div>
      {loading ? <div className="admin-state"><LoadingState label="Loading catalogue…" rows={5} /></div>
        : failed ? (
          <div className="admin-state">
            <EmptyState title="Couldn't load the catalogue"
              action={<button type="button" className="btn-primary" onClick={onRetry}>Try again</button>}>
              The server did not answer, so the list may be out of date. Check your connection and try again.
            </EmptyState>
          </div>
        ) : result.items.length === 0 ? (
          <div className="admin-state">
            <EmptyState title="No courses match" action={emptyAction}>
              Nothing in the catalogue fits the current search and filters. Change them, or add the course you need.
            </EmptyState>
          </div>
        ) : (
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr><th>Code</th><th>Name</th><th>Type</th><th>Major / semester</th><th>Seasons</th><th><span className="visually-hidden">Actions</span></th></tr>
              </thead>
              <tbody>
                {result.items.map((course) => (
                  <tr key={course._id}>
                    <td>
                      <button type="button" className="link-button" onClick={() => onOpen(course)}>{course.code}</button>
                    </td>
                    <td data-label="Name">{course.name}<br /><small>{course.creditHours} credit hours</small></td>
                    <td data-label="Type"><span className="badge badge-cloud">{course.type}</span></td>
                    <td data-label="Major / semester">{course.curriculum?.map((item) => `${item.major} · ${item.semester}`).join(', ')}</td>
                    <td data-label="Seasons">{course.offeringSeasons?.join(', ')}</td>
                    <td className="row-actions">
                      <button type="button" className="btn-ghost btn-sm" onClick={() => onEdit(course)}
                        aria-label={`Edit ${course.code}`}>Edit</button>
                      <button type="button" className="btn-danger btn-sm" onClick={() => onDelete(course)}
                        aria-label={`Delete ${course.code}`}>Delete</button>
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
