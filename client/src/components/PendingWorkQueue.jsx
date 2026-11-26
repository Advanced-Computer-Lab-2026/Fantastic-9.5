import { pendingRequestsText, plural, statusTone } from '../utils/pendingWork.js';

// The grouped, read-only work queue (#122): one panel and table per group, each student once per group.
export function PendingWorkQueue({ groups }) {
  return groups.map((group) => (
    <section key={group.key} className="journey-panel" aria-labelledby={`pending-group-${group.key}`}>
      <div className="journey-panel-head">
        <h3 id={`pending-group-${group.key}`}>{group.label}</h3>
        <p className="text-muted">{plural(group.count, 'student')} · {group.needingAction} with pending requests</p>
      </div>
      <div className="data-table-wrap">
        <table className="data-table">
          <thead>
            <tr><th scope="col">Student</th><th scope="col">Advisor</th><th scope="col">Workflow status</th><th scope="col">Blocking step</th><th scope="col">Pending requests</th></tr>
          </thead>
          <tbody>
            {group.students.map((student) => (
              <tr key={student.userId}>
                <td><strong>{student.fullName}</strong><br /><span className="text-muted">{student.studentId}</span></td>
                <td data-label="Advisor">{student.advisor?.fullName ?? <span className="text-muted">No advisor assigned</span>}</td>
                <td data-label="Workflow status">
                  <span className="pending-row-status">
                    {student.pendingRequests.length > 0 && <span className="pending-request-marker" aria-hidden="true" />}
                    <span className={`journey-chip journey-chip-${statusTone(student.workflowStatus)}`}>{student.workflowStatus}</span>
                  </span>
                </td>
                <td data-label="Blocking step">{student.blockingStep}</td>
                <td data-label="Pending requests">
                  {student.pendingRequests.length ? pendingRequestsText(student.pendingRequests)
                    : <span className="text-muted">No pending requests</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  ));
}
