import { AdvisingInformation } from '../components/AdvisingInformation.jsx';
import { SlotRequestReview } from '../components/SlotRequestReview.jsx';
import { useState } from 'react';
import { LoadingState } from '../components/LoadingState.jsx';
import { ScheduleActivityTable } from '../components/ScheduleActivityTable.jsx';
import { SectionTabs } from '../components/SectionTabs.jsx';
import { AdvisorAssignmentForm } from '../components/AdvisorAssignmentForm.jsx';
import { MandatoryCoursesSection } from '../components/MandatoryCoursesSection.jsx';
import { MandatoryCourseRemovalSection } from '../components/MandatoryCourseRemovalSection.jsx';
import { AdvisingScheduleBuilder } from '../components/AdvisingScheduleBuilder.jsx';
import { CourseResultBadge } from '../components/CourseResultBadge.jsx';
import { useAuth } from '../hooks/useAuth.js';
import { capitalize } from '../utils/scheduleFormat.js';
import { sittingLabels } from '../utils/academicLabels.js';

function formatDate(value) {
  if (!value) return "Not recorded";
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? "Not recorded" : date.toLocaleString();
}

// Advisor tabs and fields only apply to advising students (#14, #15); normal students never get them.
const DETAIL_TABS = [
  { id: 'profile', label: 'Profile' },
  { id: 'schedule', label: 'Schedule' },
  { id: 'builder', label: 'Build schedule' },
  { id: 'history', label: 'Academic history' },
  { id: 'advisors', label: 'Advisors' },
  { id: 'activity', label: 'Schedule activity' },
];

const isBlank = (value) => value === null || value === undefined || value === '';

// One label/value pair inside a <dl className="student-detail-items">.
function DetailItem({ label, children }) {
  return (
    <div className="student-detail-item">
      <dt>{label}</dt>
      <dd>{isBlank(children) ? "Not recorded" : children}</dd>
    </div>
  );
}

export function StudentDetailsPanel({
  student,
  loading,
  error,
  isAdmin,
  updating,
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
        <p style={{ margin: '20px 0 4px' }}>Loading student details...</p>
        <LoadingState label="Loading student details…" rows={3} />
      </section>
    );
  }
  if (error) {
    return (
      <section className="card student-detail-state">
        <p className="alert-error" role="alert">
          {error}
        </p>
        <button type="button" className="btn-primary" onClick={onRefresh}>Try again</button>
      </section>
    );
  }
  if (!student) return null;

  const scheduleEntries = student.scheduleDetails?.entries ?? [];
  const isAdvising = student.studentType === 'advising';
  // Advisors and coordinators open advising students' history and transcript on its own page.
  const canOpenAcademicHistory = ['advisor', 'coordinator'].includes(user?.role) && isAdvising;

  // Preferences and mandatory courses are scheduling inputs only staff see, for advising students.
  // Schedule activity (#123) is for coordinators and administrators, on advising students.
  const canViewActivity = ['coordinator', 'admin'].includes(user?.role) && student.studentType === 'advising';
  const canManage = canOpenAcademicHistory && (user.role === 'coordinator' || student.assignedAdvisor?.id === user.id);
  // Mandatory courses, removal requests, slot requests and the graduation plan live with the schedule builder.
  const inBuilder = tab === 'builder' && !isAdmin;
  const visibleTabs = DETAIL_TABS.filter((item) => (item.id !== 'activity' || canViewActivity)
    && (item.id !== 'builder' || (canOpenAcademicHistory && !isAdmin))
    && (item.id !== 'advisors' || isAdvising));

  return (
    <section className="student-detail-view">

      {/* Identity, email and account status in one compact header; the status sits beside the name. */}
      <header className="student-detail-heading">
        <span className="record-eyebrow">{isAdvising ? "Advising student" : "Normal student"}</span>
        <div className="student-detail-title">
          <h2 className="record-title">{student.fullName}</h2>
          <span className={`badge ${student.isActive ? "badge-mint" : "badge-cloud"}`}>
            {student.isActive ? "Active account" : "Inactive account"}
          </span>
        </div>
        <p className="student-detail-meta">
          <span>{student.studentId}</span>
          <span aria-hidden="true"> · </span>
          <span>{student.email}</span>
        </p>
      </header>

      <SectionTabs label="Student detail sections" tabs={visibleTabs} active={tab} onChange={setTab} />

      {tab === 'advisors' && user?.role === 'coordinator' && isAdvising && <AdvisorAssignmentForm
        key={`advisor-assignment-${student.userId}`} student={student} onAssigned={onAdvisorAssigned} onRefreshStudent={onRefresh} />}

      <div className="student-detail-grid student-detail-grid-single">
        {tab === 'profile' && <section className="card student-detail-section" aria-labelledby="student-academic-heading">
          <h3 id="student-academic-heading">Academic information</h3>
          <dl className="student-detail-items">
            <DetailItem label="Faculty and major">
              {[student.faculty, student.major].filter(Boolean).join(" · ")}
            </DetailItem>
            <DetailItem label="Current semester">
              {isBlank(student.currentSemester) ? null : `Semester ${student.currentSemester}`}
            </DetailItem>
            <DetailItem label="Academic standing">{capitalize(student.academicStanding)}</DetailItem>
            <DetailItem label="GPA">{student.gpa}</DetailItem>
            <DetailItem label="Enrollment status">{capitalize(student.enrollmentStatus)}</DetailItem>
            {!isAdvising && <DetailItem label="Study group">{student.studyGroup ?? "Not assigned"}</DetailItem>}
          </dl>
          <p className="student-detail-record">Profile created {formatDate(student.profileCreatedAt)}</p>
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
          <dl className="student-detail-items">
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
          </dl>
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
            <ul className="student-record-list">
            {student.courseRecords.map((record) => (
              <li className="student-record" key={record._id}>
                <div className="student-record-line">
                  <strong>{record.course?.code ?? "Course"}</strong>
                  <CourseResultBadge status={record.status} />
                  {record.grade && <span className="student-record-grade">Grade <b>{record.grade}</b></span>}
                </div>
                <span className="student-record-meta">
                  {record.course?.name ?? "Course details unavailable"} · {record.academicYear} · {sittingLabels[record.sitting] ?? record.sitting}
                </span>
              </li>
            ))}
            </ul>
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
            <ul className="student-record-list">
            {student.advisorHistory.map((assignment) => (
              <li className="student-record" key={assignment._id}>
                <div className="student-record-line">
                  <strong>{assignment.advisor?.fullName ?? "Advisor unavailable"}</strong>
                  {!assignment.endedAt && <span className="badge badge-mint">Current</span>}
                </div>
                <span className="student-record-meta">
                  {assignment.advisor?.email ?? ""}{assignment.advisor?.email ? " · " : ""}
                  {formatDate(assignment.assignedAt)} – {assignment.endedAt ? formatDate(assignment.endedAt) : "now"}
                </span>
              </li>
            ))}
            </ul>
          ) : (
            <p className="student-muted">
              No advisor assignments are recorded.
            </p>
          )}
        </section>}
      </div>

      {tab === 'profile' && isAdvising && <AdvisingInformation key={`advising-info-${student.userId}`} student={student.userId}
        advisor={student.assignedAdvisor} canEdit={canManage} />}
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
