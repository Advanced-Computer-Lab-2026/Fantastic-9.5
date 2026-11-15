import { AdvisingInformation } from '../components/AdvisingInformation.jsx';
import { SlotRequestReview } from '../components/SlotRequestReview.jsx';
import { useState } from 'react';
import { LoadingState } from '../components/LoadingState.jsx';
import { BackLink } from '../components/BackLink.jsx';
import { ScheduleActivityTable } from '../components/ScheduleActivityTable.jsx';
import { SectionTabs } from '../components/SectionTabs.jsx';
import { AdvisorAssignmentForm } from '../components/AdvisorAssignmentForm.jsx';
import { MandatoryCoursesSection } from '../components/MandatoryCoursesSection.jsx';
import { MandatoryCourseRemovalSection } from '../components/MandatoryCourseRemovalSection.jsx';
import { AdvisingScheduleBuilder } from '../components/AdvisingScheduleBuilder.jsx';
import { useAuth } from '../hooks/useAuth.js';

function formatDate(value) {
  if (!value) return "Not recorded";
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? "Not recorded" : date.toLocaleString();
}

const DETAIL_TABS = [
  { id: 'profile', label: 'Profile' },
  { id: 'schedule', label: 'Schedule' },
  { id: 'builder', label: 'Build schedule' },
  { id: 'history', label: 'Academic history' },
  { id: 'advisors', label: 'Advisors' },
  { id: 'activity', label: 'Schedule activity' },
];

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
  onScheduleChanged,
}) {
  const { user } = useAuth();
  // In-page section; resets to Profile when a different student is opened (the panel remounts).
  const [tab, setTab] = useState('profile');
  const [removalRevision, setRemovalRevision] = useState(0);
  if (loading) {
    return (
      <section className="card student-detail-state" aria-live="polite">
        <BackLink label={backLabel} onClick={onBack} />
        <p style={{ margin: '20px 0 4px' }}>Loading student details...</p>
        <LoadingState label="Loading student details…" rows={3} />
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
  // Advisors and coordinators open advising students' history and transcript on its own page.
  const canOpenAcademicHistory = ['advisor', 'coordinator'].includes(user?.role) && student.studentType === 'advising';

  // Preferences and mandatory courses are scheduling inputs only staff see, for advising students.
  // Schedule activity (#123) is for coordinators and administrators, on advising students.
  const canViewActivity = ['coordinator', 'admin'].includes(user?.role) && student.studentType === 'advising';
  const canManage = canOpenAcademicHistory && (user.role === 'coordinator' || student.assignedAdvisor?.id === user.id);
  // Mandatory courses, removal requests, slot requests and the graduation plan live with the schedule builder.
  const inBuilder = tab === 'builder' && !isAdmin;
  const visibleTabs = DETAIL_TABS.filter((item) => (item.id !== 'activity' || canViewActivity)
    && (item.id !== 'builder' || (canOpenAcademicHistory && !isAdmin)));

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

      <SectionTabs label="Student detail sections" tabs={visibleTabs} active={tab} onChange={setTab} />

      {tab === 'advisors' && user?.role === 'coordinator' && student.studentType === 'advising' && <AdvisorAssignmentForm
        key={`advisor-assignment-${student.userId}`} student={student} onAssigned={onAdvisorAssigned} onRefreshStudent={onRefresh} />}

      <div className="student-detail-grid student-detail-grid-single">
        {tab === 'profile' && <section className="card student-detail-section">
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
        </section>}

        {tab === 'schedule' && <section className="card student-detail-section">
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
            {student.studentType !== 'advising' && <>
            <DetailItem label="Workflow status">
              {student.workflowStatus}
            </DetailItem>
            <DetailItem label="Blocking step">
              {student.blockingStep}
            </DetailItem>
            </>}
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
                <div className="student-history-row student-history-course" key={entry.offering?._id ?? entry.offering}>
                  <strong>{entry.offering?.course?.code ?? "Course"}</strong>
                  <span>
                    {entry.offering?.course?.name ??
                      "Course details unavailable"}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>}

        {tab === 'activity' && canViewActivity && <section className="card student-detail-section">
          <h3>Schedule processing and reopening history</h3>
          <ScheduleActivityTable key={`activity-${student.userId}`} studentId={student.userId} />
        </section>}
      {tab === 'builder' && canOpenAcademicHistory && !isAdmin && <AdvisingScheduleBuilder key={`builder-${student.userId}`} studentId={student.userId} onChanged={onScheduleChanged} />}
        {inBuilder && canOpenAcademicHistory && <MandatoryCoursesSection key={`mandatory-${removalRevision}`} studentId={student.userId} />}
        {inBuilder && canOpenAcademicHistory && <MandatoryCourseRemovalSection key={`mandatory-removal-${student.userId}`} studentId={student.userId}
          onChanged={() => { setRemovalRevision((value) => value + 1); onScheduleChanged?.(); }} />}
        {inBuilder && user?.role === 'advisor' && student.studentType === 'advising' && <section className="card student-detail-section">
          <h3>Graduation plan</h3>
          <p className="student-muted">Assign every remaining course to the upcoming Winter, Spring or Summer terms.</p>
          <div className="student-detail-footer">
            <a className="btn-primary directory-page-link" href={`#graduationPlan/${student.userId}`}>Open graduation plan</a>
          </div>
        </section>}

        {tab === 'history' && <section className="card student-detail-section">
          <h3>Academic history</h3>
          {student.courseRecords.length ? (
            <div className="student-history-scroll" tabIndex={0} role="region" aria-label="Academic history records">
            {student.courseRecords.map((record) => (
              <div className="student-history-row student-history-course" key={record._id}>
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
          {canOpenAcademicHistory && (
            <div className="student-detail-footer">
              <a className="btn-primary directory-page-link" href={`#academicHistory/${student.userId}`}>
                Academic history & transcript
              </a>
            </div>
          )}
        </section>}

        {tab === 'advisors' && <section className="card student-detail-section">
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
        </section>}
      </div>

      {['profile', 'schedule'].includes(tab) && student.studentType === 'advising' && <AdvisingInformation key={`advising-info-${student.userId}`} student={student.userId} canEdit={canManage && tab === 'profile'} />}
      {inBuilder && canManage && <SlotRequestReview key={`slot-requests-${student.userId}`} student={student.userId} />}
      {tab === 'profile' && isAdmin && (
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
            className={student.isActive ? "btn-danger" : "btn-primary"}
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
