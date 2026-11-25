import { workflowStatusBadges } from '../utils/scheduleFormat.js';
import { LoadingState } from '../components/LoadingState.jsx';
import { BackLink } from '../components/BackLink.jsx';
import { ADVISING_REASON_LABELS } from '../utils/advisingReasons.js';

function capitalize(str) {
  if (!str) return '';
  return str.charAt(0).toUpperCase() + str.slice(1);
}

function formatDate(value) {
  if (!value) return 'Not recorded';
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? 'Not recorded' : date.toLocaleString();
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
      <p>{children || 'Not recorded'}</p>
    </div>
  );
}

export function AdvisingStudentDetailsPanel({
  student,
  preferences,
  mandatoryCourses,
  loading,
  error,
  onBack,
}) {
  if (loading) {
    return (
      <section className="card student-detail-state" aria-live="polite">
        <p style={{ margin: '0 0 4px' }}>Loading advising student details...</p>
        <LoadingState label="Loading advising student details…" rows={3} />
      </section>
    );
  }

  if (error) {
    return (
      <section className="card student-detail-state">
        <BackLink label="advising students" onClick={onBack} />
        <p className="alert-error" role="alert" style={{ marginTop: '16px' }}>
          {error}
        </p>
      </section>
    );
  }

  if (!student) return null;

  const scheduleEntries = student.scheduleDetails?.entries ?? [];
  const preferenceItems = preferences?.preference?.items ?? [];
  const preferenceNote = preferences?.preference?.note;
  const mandatoryList = mandatoryCourses ?? [];

  return (
    <section className="student-detail-view">
      <BackLink label="advising students" onClick={onBack} />

      <header className="student-detail-heading">
        <div>
          <span className="badge badge-mint">Advising student</span>
          <h2>{student.fullName}</h2>
          <p>{student.email}</p>
        </div>
        <span
          className={`badge ${student.isActive ? 'badge-mint' : 'badge-cloud'}`}
        >
          {student.isActive ? 'Active account' : 'Inactive account'}
        </span>
      </header>

      <div className="student-detail-grid">
        {/* Academic Profile */}
        <section className="card student-detail-section">
          <h3>Academic profile</h3>
          <div className="student-detail-items">
            <DetailItem label="Student ID">{student.studentId}</DetailItem>
            <DetailItem label="Student type">
              {student.studentType === 'advising' ? 'Advising Student' : student.studentType}
            </DetailItem>
            <DetailItem label="Faculty and major">
              {[student.faculty, student.major].filter(Boolean).join(' · ')}
            </DetailItem>
            <DetailItem label="Current semester">
              Semester {student.currentSemester}
            </DetailItem>
            <DetailItem label="Academic standing">
              <span className={`badge ${student.academicStanding === 'good' ? 'badge-mint' : 'badge-butter'}`}>
                {student.academicStanding.toUpperCase()}
              </span>
            </DetailItem>
            <DetailItem label="GPA">{student.gpa ?? 'Not recorded'}</DetailItem>
            <DetailItem label="Enrollment status">
              {student.enrollmentStatus}
            </DetailItem>
            <DetailItem label="Advising reason">
              <span className="badge badge-butter">
                {ADVISING_REASON_LABELS[student.advisingReason] || student.advisingReason}
              </span>
            </DetailItem>
            <DetailItem label="Assigned advisor">
              {student.assignedAdvisor?.fullName ?? 'Unassigned'}
            </DetailItem>
            <DetailItem label="Advisor email">
              {student.assignedAdvisor?.email ?? '—'}
            </DetailItem>
            <DetailItem label="Profile created">
              {formatDate(student.profileCreatedAt)}
            </DetailItem>
            <DetailItem label="Last profile update">
              {formatDate(student.lastUpdatedAt)}
            </DetailItem>
          </div>
        </section>

        {/* Scheduling Workflow */}
        <section className="card student-detail-section">
          <h3>Scheduling workflow</h3>
          <div className="student-detail-items">
            <DetailItem label="Current term">
              {student.currentTerm
                ? `${student.currentTerm.season} ${student.currentTerm.academicYear}`
                : 'No academic term configured'}
            </DetailItem>
            <DetailItem label="Workflow status">
              <span className={`badge ${workflowStatusBadges[student.workflowStatus] ?? 'badge-cloud'}`}>{student.workflowStatus}</span>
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
          </div>

          {scheduleEntries.length > 0 && (
            <div className="student-detail-list">
              <h4>Scheduled courses ({scheduleEntries.length})</h4>
              {scheduleEntries.map((entry) => (
                <div className="student-history-row student-history-course" key={entry.offering?._id ?? entry.offering}>
                  <strong>{entry.offering?.course?.code ?? 'Course'}</strong>
                  <span>
                    {entry.offering?.course?.name ?? 'Course details unavailable'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Scheduling Preferences (#58) */}
        <section className="card student-detail-section" style={{ gridColumn: 'span 2' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
            <h3>Latest scheduling preferences (#58)</h3>
            {preferences?.preference?.updatedAt && (
              <span className="student-muted">
                Last updated: {formatDate(preferences.preference.updatedAt)}
              </span>
            )}
          </div>

          {preferenceItems.length > 0 ? (
            <div>
              <p className="student-muted" style={{ marginBottom: '14px' }}>
                Preferences are displayed in student-ranked priority order (Item 1 is highest priority):
              </p>
              <ol style={{ paddingLeft: '20px', margin: 0 }}>
                {preferenceItems.map((item, index) => (
                  <li key={index} style={{ marginBottom: '8px', color: 'var(--ink)', fontSize: '14px' }}>
                    <strong>Priority {index + 1}:</strong> {formatPreferenceItem(item)}
                  </li>
                ))}
              </ol>
              {preferenceNote && (
                <div style={{ marginTop: '16px', padding: '12px', background: 'var(--blush)', borderRadius: 'var(--radius-input)', border: '1px solid var(--line)' }}>
                  <span className="form-label">Student note:</span>
                  <p style={{ margin: '4px 0 0', color: 'var(--ink)', fontSize: '14px' }}>{preferenceNote}</p>
                </div>
              )}
            </div>
          ) : (
            <p className="student-muted">This student has not submitted any scheduling preferences for this term.</p>
          )}
        </section>

        {/* Mandatory Courses (#61) */}
        <section className="card student-detail-section" style={{ gridColumn: 'span 2' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
            <h3>Mandatory-course candidates (#61)</h3>
            <span className="badge badge-butter">{mandatoryList.length} candidate{mandatoryList.length === 1 ? '' : 's'}</span>
          </div>

          {mandatoryList.length > 0 ? (
            <div>
              <p className="student-muted" style={{ marginBottom: '14px' }}>
                Courses with failed or unattended attempts and no subsequent passing grade:
              </p>
              <div className="data-table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Course Code</th>
                      <th>Course Name</th>
                      <th className="cell-num">Credit Hours</th>
                      <th>Attempt History</th>
                    </tr>
                  </thead>
                  <tbody>
                    {mandatoryList.map((course) => (
                      <tr key={course.courseId}>
                        <td><strong>{course.code}</strong></td>
                        <td data-label="Course name">{course.name}</td>
                        <td data-label="Credit hours" className="cell-num">{course.creditHours} hrs</td>
                        <td data-label="Attempt history">
                          {course.records.map((r, i) => (
                            <span key={i} className="badge badge-cloud attempt-badge">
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

        {/* Academic History */}
        <section className="card student-detail-section">
          <h3>Full academic history</h3>
          {student.courseRecords?.length ? (
            student.courseRecords.map((record) => (
              <div className="student-history-row student-history-course" key={record._id}>
                <strong>{record.course?.code ?? 'Course'}</strong>
                <span>
                  {record.course?.name ?? 'Course details unavailable'} · {record.academicYear} · {record.sitting}
                </span>
                <span className={`badge ${record.status === 'passed' ? 'badge-mint' : record.status === 'failed' ? 'badge-butter' : 'badge-cloud'}`}>
                  {record.status}
                  {record.grade ? ` · ${record.grade}` : ''}
                </span>
              </div>
            ))
          ) : (
            <p className="student-muted">No academic records are available.</p>
          )}
        </section>

        {/* Advisor History */}
        <section className="card student-detail-section">
          <h3>Advisor history</h3>
          {student.advisorHistory?.length ? (
            student.advisorHistory.map((assignment) => (
              <div className="student-history-row" key={assignment._id}>
                <strong>
                  {assignment.advisor?.fullName ?? 'Advisor unavailable'}
                </strong>
                <span>{assignment.advisor?.email ?? ''}</span>
                <span>
                  {formatDate(assignment.assignedAt)}
                  {assignment.endedAt
                    ? ` – ${formatDate(assignment.endedAt)}`
                    : ' – Current'}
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
    </section>
  );
}
