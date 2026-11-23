import { workflowStatusBadges } from '../utils/scheduleFormat.js';
import { IconButton } from './IconButton.jsx';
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

// A click that ends a text selection (dragging across a name or email to copy it) must not open the record.
const selectingText = () => Boolean(window.getSelection?.()?.toString());

// Results table for the student directory. Clicking anywhere on a row opens that student's details;
// the name is a real link to the student's own address (#students/<userId>) for keyboard users, new
// tabs and screen readers. On phones each row becomes a labelled stack. `onClear` is the empty-state
// next step when a search or filter is hiding everyone.
export function StudentResultsTable({ students, loading, onOpenStudent, onRefresh, onClear, filtered, failed }) {
  return (
    <section aria-label="Student search results" aria-busy={loading}>
      <div className="directory-results-heading">
        <h2>Students</h2>
        {onRefresh && <IconButton icon="refresh" label="Refresh students" size="sm" onClick={onRefresh} busy={loading} />}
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
              </tr>
            </thead>
            <tbody>
              {students.map((student) => (
                <tr key={student.userId} className="clickable-row"
                  onClick={() => { if (!selectingText()) onOpenStudent(student.userId); }}>
                  <td>
                    <a className="link-button directory-student-link" href={`#students/${encodeURIComponent(student.userId)}`}
                      onClick={(event) => event.stopPropagation()}>
                      {student.fullName}
                    </a>
                    <small className="directory-email">{student.studentId} · {student.email}</small>
                  </td>
                  <td data-label="Type">{student.studentType === "normal" ? "Normal" : "Advising"}</td>
                  <td data-label="Major / semester">{student.major} · Sem {student.currentSemester}</td>
                  <td data-label="Advisor">{student.assignedAdvisor?.fullName ?? "—"}</td>
                  <td data-label="Workflow"><span className={`badge ${workflowStatusBadges[student.workflowStatus] ?? 'badge-cloud'}`}>{student.workflowStatus}</span></td>
                  <td data-label="Blocking step">{student.blockingStep}</td>
                  <td data-label="Last update" title={formatDate(student.lastUpdatedAt)}>{formatDay(student.lastUpdatedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
