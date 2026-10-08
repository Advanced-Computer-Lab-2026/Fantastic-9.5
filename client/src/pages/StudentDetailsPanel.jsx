import { AdvisorAssignmentForm } from '../components/AdvisorAssignmentForm.jsx';
import { useAuth } from '../hooks/useAuth.js';

function formatDate(value) {
  if (!value) return "Not recorded";
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? "Not recorded" : date.toLocaleString();
}

function DetailItem({ label, children }) {
  return (
    <div className="student-detail-item">
      <span className="form-label">{label}</span>
      <p>{children || "Not recorded"}</p>
    </div>
  );
}

export function StudentDetailsPanel({
  student,
  loading,
  error,
  isAdmin,
  updating,
  onBack,
  onToggleAccount,
  onAssignGroup,
  onViewSchedule,
  onAdvisorAssigned,
  onRefresh,
}) {
  const { user } = useAuth();
  if (loading) {
    return (
      <section className="card student-detail-state" aria-live="polite">
        <button type="button" className="btn-ghost student-back-button" onClick={onBack}>Back to students</button>
        Loading student details...
      </section>
    );
  }
  if (error) {
    return (
      <section className="card student-detail-state">
        <button type="button" className="btn-ghost" onClick={onBack}>
          Back to students
        </button>
        <p className="alert-error" role="alert">
          {error}
        </p>
        <button type="button" className="btn-primary" onClick={onRefresh}>Try again</button>
      </section>
    );
  }
  if (!student) return null;

  const scheduleEntries = student.scheduleDetails?.entries ?? [];

  return (
    <section className="student-detail-view">
      <button
        type="button"
        className="btn-ghost student-back-button"
        onClick={onBack}
      >
        <span aria-hidden="true">←</span> Back to students
      </button>

      <header className="student-detail-heading">
        <div>
          <span className="form-label">Student record</span>
          <h2>{student.fullName}</h2>
          <p>{student.email}</p>
        </div>
        <span
          className={`badge ${student.isActive ? "badge-mint" : "badge-cloud"}`}
        >
          {student.isActive ? "Active account" : "Inactive account"}
        </span>
      </header>

      {user?.role === 'coordinator' && student.studentType === 'advising' && <AdvisorAssignmentForm
        key={student.userId} student={student} onAssigned={onAdvisorAssigned} onRefreshStudent={onRefresh} />}

      <div className="student-detail-grid">
        <section className="card student-detail-section">
          <h3>Academic profile</h3>
          <div className="student-detail-items">
            <DetailItem label="Student ID">{student.studentId}</DetailItem>
            <DetailItem label="Student type">
              {student.studentType === "normal" ? "Normal" : "Advising"}
            </DetailItem>
            <DetailItem label="Faculty and major">
              {[student.faculty, student.major].filter(Boolean).join(" · ")}
            </DetailItem>
            <DetailItem label="Current semester">
              {student.currentSemester}
            </DetailItem>
            <DetailItem label="Academic standing">
              {student.academicStanding}
            </DetailItem>
            <DetailItem label="GPA">{student.gpa ?? "Not recorded"}</DetailItem>
            <DetailItem label="Enrollment status">
              {student.enrollmentStatus}
            </DetailItem>
            <DetailItem label="Study group">
              {student.studyGroup ?? "Not assigned"}
            </DetailItem>
            <DetailItem label="Advising reason">
              {student.advisingReason}
            </DetailItem>
            <DetailItem label="Assigned advisor">
              {student.assignedAdvisor?.fullName}
            </DetailItem>
            <DetailItem label="Advisor email">
              {student.assignedAdvisor?.email}
            </DetailItem>
            <DetailItem label="Profile created">
              {formatDate(student.profileCreatedAt)}
            </DetailItem>
          </div>
        </section>

        <section className="card student-detail-section">
          <h3>Scheduling workflow</h3>
          <div className="student-detail-actions">
            <button type="button" className="btn-ghost" onClick={onViewSchedule}>View weekly schedule</button>
            {!isAdmin && student.studentType === 'normal' && <button type="button" className="btn-primary"
              disabled={!student.isActive || student.enrollmentStatus !== 'active'} onClick={onAssignGroup}>
              Assign / reassign study group
            </button>}
          </div>
          <div className="student-detail-items">
            <DetailItem label="Current term">
              {student.currentTerm
                ? `${student.currentTerm.season} ${student.currentTerm.academicYear}`
                : "No academic term configured"}
            </DetailItem>
            <DetailItem label="Workflow status">
              {student.workflowStatus}
            </DetailItem>
            <DetailItem label="Blocking step">
              {student.blockingStep}
            </DetailItem>
            <DetailItem label="Last update">
              {formatDate(student.lastUpdatedAt)}
            </DetailItem>
            <DetailItem label="Ready for review">
              {formatDate(student.scheduleDetails?.readyForReviewAt)}
            </DetailItem>
            <DetailItem label="Processed">
              {formatDate(student.scheduleDetails?.processedAt)}
            </DetailItem>
            {student.scheduleDetails?.template && (
              <DetailItem label="Schedule template">
                {`${student.scheduleDetails.template.major}, semester ${student.scheduleDetails.template.semester}, group ${student.scheduleDetails.template.groupNumber}`}
              </DetailItem>
            )}
          </div>
          {scheduleEntries.length > 0 && (
            <div className="student-detail-list">
              <h4>Scheduled courses</h4>
              {scheduleEntries.map((entry) => (
                <div className="student-history-row" key={entry.offering?._id ?? entry.offering}>
                  <strong>{entry.offering?.course?.code ?? "Course"}</strong>
                  <span>
                    {entry.offering?.course?.name ??
                      "Course details unavailable"}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="card student-detail-section">
          <h3>Academic history</h3>
          {['advisor', 'coordinator'].includes(user?.role) && student.studentType === 'advising' &&
            <a className="btn-primary directory-page-link student-back-button" href={`#academicHistory/${student.userId}`}>
              Academic history & transcript
            </a>}
          {student.courseRecords.length ? (
            student.courseRecords.map((record) => (
              <div className="student-history-row" key={record._id}>
                <strong>{record.course?.code ?? "Course"}</strong>
                <span>
                  {record.course?.name ?? "Course details unavailable"} ·{" "}
                  {record.academicYear} · {record.sitting}
                </span>
                <span className="badge badge-cloud">
                  {record.status}
                  {record.grade ? ` · ${record.grade}` : ""}
                </span>
              </div>
            ))
          ) : (
            <p className="student-muted">No academic records are available.</p>
          )}
        </section>

        <section className="card student-detail-section">
          <h3>Advisor history</h3>
          {student.advisorHistory.length ? (
            student.advisorHistory.map((assignment) => (
              <div className="student-history-row" key={assignment._id}>
                <strong>
                  {assignment.advisor?.fullName ?? "Advisor unavailable"}
                </strong>
                <span>{assignment.advisor?.email ?? ""}</span>
                <span>
                  {formatDate(assignment.assignedAt)}
                  {assignment.endedAt
                    ? ` – ${formatDate(assignment.endedAt)}`
                    : " – Current"}
                </span>
              </div>
            ))
          ) : (
            <p className="student-muted">
              No advisor assignments are recorded.
            </p>
          )}
        </section>
      </div>

      {isAdmin && (
        <section className="card student-account-control">
          <div>
            <h3>Account access</h3>
            <p>
              {student.isActive
                ? "This account can sign in."
                : "This account cannot sign in. Academic records are retained."}
            </p>
          </div>
          <button
            type="button"
            className={student.isActive ? "btn-ghost" : "btn-primary"}
            onClick={onToggleAccount}
            disabled={updating}
          >
            {updating
              ? "Updating..."
              : student.isActive
                ? "Deactivate account"
                : "Activate account"}
          </button>
        </section>
      )}
    </section>
  );
}
