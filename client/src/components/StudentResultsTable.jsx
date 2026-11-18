import { workflowStatusBadges } from '../utils/scheduleFormat.js';
import { EmptyState } from "./EmptyState.jsx";
import { LoadingState } from "./LoadingState.jsx";

function formatDate(value) {
  if (!value) return "Not recorded";
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? "Not recorded" : date.toLocaleString();
}

function formatDay(value) {
  if (!value) return "Not recorded";
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? "Not recorded" : date.toLocaleDateString();
}

// Results table for the student directory. Every row has a visible "Open" action (the name opens
// the same details); on phones each row becomes a labelled stack. `onClear` is the empty-state
// next step when a search or filter is hiding everyone.
export function StudentResultsTable({ students, loading, onOpenStudent, onRefresh, onClear, filtered, failed }) {
  return (
    <section aria-label="Student search results" aria-busy={loading}>
      <div className="directory-results-heading">
        <h2>Students</h2>
        {onRefresh && <button type="button" className="btn-ghost btn-sm" onClick={onRefresh} disabled={loading}>
          {loading ? "Updating…" : "Refresh"}
        </button>}
      </div>
      {loading && students.length === 0 ? (
        <LoadingState label="Loading students…" rows={5} />
      ) : failed && students.length === 0 ? (
        <EmptyState title="Couldn't load students"
          action={onRefresh ? <button type="button" className="btn-primary" onClick={onRefresh}>Try again</button> : null}>
          The server did not answer, so no students could be listed. Check your connection and try again.
        </EmptyState>
      ) : students.length === 0 ? (
        <EmptyState title="No students match"
          action={filtered && onClear ? <button type="button" className="btn-primary" onClick={onClear}>Clear search and filters</button> : null}>
          {filtered
            ? "No student fits the current search and filters. Clear them to see everyone you can access."
            : "There are no student records you can access yet."}
        </EmptyState>
      ) : (
        <div className="data-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Student</th>
                <th>Type</th>
                <th>Major / semester</th>
                <th>Advisor</th>
                <th>Workflow</th>
                <th>Blocking step</th>
                <th>Last update</th>
                <th><span className="visually-hidden">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {students.map((student) => (
                <tr key={student.userId}>
                  <td>
                    <button type="button" className="link-button" onClick={() => onOpenStudent(student.userId)}>
                      {student.fullName}
                    </button>
                    <small className="directory-email">{student.studentId} · {student.email}</small>
                  </td>
                  <td data-label="Type">{student.studentType === "normal" ? "Normal" : "Advising"}</td>
                  <td data-label="Major / semester">{student.major} · Sem {student.currentSemester}</td>
                  <td data-label="Advisor">{student.assignedAdvisor?.fullName ?? "—"}</td>
                  <td data-label="Workflow"><span className={`badge ${workflowStatusBadges[student.workflowStatus] ?? 'badge-cloud'}`}>{student.workflowStatus}</span></td>
                  <td data-label="Blocking step">{student.blockingStep}</td>
                  <td data-label="Last update" title={formatDate(student.lastUpdatedAt)}>{formatDay(student.lastUpdatedAt)}</td>
                  <td className="row-actions">
                    <button type="button" className="btn-ghost btn-sm" onClick={() => onOpenStudent(student.userId)}
                      aria-label={`Open ${student.fullName}`}>Open</button>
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
