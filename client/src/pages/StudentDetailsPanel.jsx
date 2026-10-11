import { useEffect, useState } from 'react';
import { BackLink } from '../components/BackLink.jsx';
import { AdvisorAssignmentForm } from '../components/AdvisorAssignmentForm.jsx';
import { useAuth } from '../hooks/useAuth.js';
import { getStudentPreferencesApi } from '../api/studentPreferencesApi.js';
import { getMandatoryCoursesApi } from '../api/advisingStudentsApi.js';

function formatDate(value) {
  if (!value) return "Not recorded";
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? "Not recorded" : date.toLocaleString();
}

function capitalize(str) {
  if (!str) return '';
  return str.charAt(0).toUpperCase() + str.slice(1);
}

function formatMinutes(minutes) {
  if (minutes === undefined || minutes === null) return '';
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
}

function formatPreferenceItem(item) {
  switch (item.kind) {
    case 'preferredDay':
      return `Preferred day: ${capitalize(item.day)}`;
    case 'avoidedDay':
      return `Avoided day: ${capitalize(item.day)}`;
    case 'dayOff':
      return `Requested day off: ${capitalize(item.day)}`;
    case 'preferredTimeRange':
      return `Preferred time: ${formatMinutes(item.startMinute)} – ${formatMinutes(item.endMinute)}`;
    case 'avoidedTimeRange':
      return `Avoided time: ${item.day ? `${capitalize(item.day)} ` : ''}${formatMinutes(item.startMinute)} – ${formatMinutes(item.endMinute)}`;
    case 'preferredGroup':
      return `Preferred group: ${item.course?.code ? `${item.course.code} — ${item.course.name}` : 'Course'} (Group ${item.groupNumber})`;
    default:
      return item.kind;
  }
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
  backLabel = "results",
  onToggleAccount,
  onAssignGroup,
  onViewSchedule,
  onAdvisorAssigned,
  onRefresh,
}) {
  const { user } = useAuth();
  const [preferences, setPreferences] = useState(null);
  const [mandatoryCourses, setMandatoryCourses] = useState([]);
  const [advisingLoading, setAdvisingLoading] = useState(false);

  const canViewAdvisingExtras = Boolean(
    student && student.studentType === 'advising' && ['advisor', 'coordinator'].includes(user?.role),
  );

  useEffect(() => {
    if (!canViewAdvisingExtras) return;
    const controller = new AbortController();
    Promise.resolve().then(() => {
      if (controller.signal.aborted) return;
      setAdvisingLoading(true);
      return Promise.all([
        getStudentPreferencesApi(student.userId, controller.signal).catch(() => null),
        getMandatoryCoursesApi(student.userId).catch(() => ({ mandatoryCourses: [] })),
      ]);
    })
      .then((results) => {
        if (!results || controller.signal.aborted) return;
        const [prefData, mandData] = results;
        setPreferences(prefData);
        setMandatoryCourses(mandData?.mandatoryCourses ?? []);
      })
      .finally(() => {
        if (!controller.signal.aborted) setAdvisingLoading(false);
      });
    return () => controller.abort();
  }, [student, canViewAdvisingExtras]);

  if (loading) {
    return (
      <section className="card student-detail-state" aria-live="polite">
        <BackLink label={backLabel} onClick={onBack} />
        Loading student details...
      </section>
    );
  }
  if (error) {
    return (
      <section className="card student-detail-state">
        <BackLink label={backLabel} onClick={onBack} />
        <p className="alert-error" role="alert">
          {error}
        </p>
        <button type="button" className="btn-primary" onClick={onRefresh}>Try again</button>
      </section>
    );
  }
  if (!student) return null;

  const scheduleEntries = student.scheduleDetails?.entries ?? [];
  const preferenceItems = preferences?.preference?.items ?? [];
  const preferenceNote = preferences?.preference?.note;

  return (
    <section className="student-detail-view">
      <BackLink label={backLabel} onClick={onBack} />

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
            <a className="btn-primary directory-page-link" href={`#academicHistory/${student.userId}`}>
              Academic history & transcript
            </a>}
          {student.courseRecords.length ? (
            <div className="student-history-scroll" tabIndex={0} role="region" aria-label="Academic history records">
            {student.courseRecords.map((record) => (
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
            ))}
            </div>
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

        {student.studentType === 'advising' && ['advisor', 'coordinator'].includes(user?.role) && (
          <>
            <section className="card student-detail-section student-detail-span-full">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                <h3>Scheduling preferences</h3>
                {preferences?.preference?.updatedAt && (
                  <span className="student-muted">
                    Last updated: {formatDate(preferences.preference.updatedAt)}
                  </span>
                )}
              </div>
              {advisingLoading ? (
                <p className="student-muted">Loading preferences...</p>
              ) : preferenceItems.length > 0 ? (
                <div>
                  <p className="student-muted" style={{ marginBottom: '14px' }}>
                    Submitted preferences in student priority order:
                  </p>
                  <ol style={{ paddingLeft: '20px', margin: 0 }}>
                    {preferenceItems.map((item, index) => (
                      <li key={index} style={{ marginBottom: '8px', color: 'var(--navy)', fontSize: '14px' }}>
                        <strong>Priority {index + 1}:</strong> {formatPreferenceItem(item)}
                      </li>
                    ))}
                  </ol>
                  {preferenceNote && (
                    <div style={{ marginTop: '16px', padding: '12px', background: 'var(--blush)', borderRadius: 'var(--radius-input)', border: '1px solid var(--cloud)' }}>
                      <span className="form-label">Student note:</span>
                      <p style={{ margin: '4px 0 0', color: 'var(--navy)', fontSize: '14px' }}>{preferenceNote}</p>
                    </div>
                  )}
                </div>
              ) : (
                <p className="student-muted">This student has not submitted any scheduling preferences for this term.</p>
              )}
            </section>

            <section className="card student-detail-section student-detail-span-full">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                <h3>Mandatory-course candidates</h3>
                <span className="badge badge-butter">{mandatoryCourses.length} candidate{mandatoryCourses.length === 1 ? '' : 's'}</span>
              </div>
              {advisingLoading ? (
                <p className="student-muted">Loading mandatory courses...</p>
              ) : mandatoryCourses.length > 0 ? (
                <div>
                  <p className="student-muted" style={{ marginBottom: '14px' }}>
                    Courses with failed or unattended attempts without a subsequent passing grade:
                  </p>
                  <div className="directory-table-scroll">
                    <table className="directory-table" style={{ minWidth: '600px' }}>
                      <thead>
                        <tr>
                          <th>Course Code</th>
                          <th>Course Name</th>
                          <th>Credit Hours</th>
                          <th>Attempt History</th>
                        </tr>
                      </thead>
                      <tbody>
                        {mandatoryCourses.map((course) => (
                          <tr key={course.courseId}>
                            <td><strong>{course.code}</strong></td>
                            <td>{course.name}</td>
                            <td>{course.creditHours} hrs</td>
                            <td>
                              {course.records.map((r, i) => (
                                <span key={i} className="badge badge-cloud" style={{ marginRight: '6px', marginBottom: '2px', display: 'inline-block' }}>
                                  {r.academicYear} ({r.sitting}) · {r.status} {r.grade ? `(${r.grade})` : ''}
                                </span>
                              ))}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : (
                <p className="student-muted">No failed or unattended courses. All attempted courses are passed or clear.</p>
              )}
            </section>
          </>
        )}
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
