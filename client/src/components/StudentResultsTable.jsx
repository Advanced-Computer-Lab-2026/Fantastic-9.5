function formatDate(value) {
  if (!value) return "Not recorded";
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? "Not recorded" : date.toLocaleString();
}

// Results table for the student directory; selecting a name opens that student's details.
export function StudentResultsTable({ students, loading, onOpenStudent }) {
  return (
    <section
      className="card directory-results"
      aria-label="Student search results"
    >
      <div className="directory-results-heading">
        <h2>Students</h2>
        {loading && (
          <span className="student-muted" aria-live="polite">
            Updating results...
          </span>
        )}
      </div>
      {students.length === 0 && !loading ? (
        <div className="directory-empty">
          No students match these search and filter criteria.
        </div>
      ) : (
        <div className="directory-table-scroll">
          <table className="directory-table">
            <thead>
              <tr>
                <th>Student</th>
                <th>Student ID</th>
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
                <tr key={student.userId}>
                  <td>
                    <button
                      type="button"
                      className="directory-student-link"
                      onClick={() => onOpenStudent(student.userId)}
                    >
                      {student.fullName}
                    </button>
                    <span className="directory-email">
                      {student.email}
                    </span>
                  </td>
                  <td>{student.studentId}</td>
                  <td>
                    {student.studentType === "normal"
                      ? "Normal"
                      : "Advising"}
                  </td>
                  <td>
                    {student.major} · Sem {student.currentSemester}
                  </td>
                  <td>{student.assignedAdvisor?.fullName ?? "—"}</td>
                  <td>
                    <span className="badge badge-cloud">
                      {student.workflowStatus}
                    </span>
                  </td>
                  <td>{student.blockingStep}</td>
                  <td>{formatDate(student.lastUpdatedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
