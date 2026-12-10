import { AdvisingInformation } from '../components/AdvisingInformation.jsx';
import { SlotRequestReview } from '../components/SlotRequestReview.jsx';
import { CourseRequestReview } from '../components/CourseRequestReview.jsx';
import { useState } from 'react';
import { LoadingState } from '../components/LoadingState.jsx';
import { EmptyState } from '../components/EmptyState.jsx';
import { Icon } from '../components/Icon.jsx';
import { ScheduleActivityTable } from '../components/ScheduleActivityTable.jsx';
import { SectionTabs } from '../components/SectionTabs.jsx';
import { AdvisorAssignmentForm } from '../components/AdvisorAssignmentForm.jsx';
import { MandatoryCoursesSection } from '../components/MandatoryCoursesSection.jsx';
import { MandatoryCourseRemovalSection } from '../components/MandatoryCourseRemovalSection.jsx';
import { AdvisingScheduleBuilder } from '../components/AdvisingScheduleBuilder.jsx';
import { GraduationPlanWorkspace } from '../components/GraduationPlanWorkspace.jsx';
import { CourseResultBadge } from '../components/CourseResultBadge.jsx';
import { StudentScheduleSection } from '../components/StudentScheduleSection.jsx';
import { useAuth } from '../hooks/useAuth.js';
import { capitalize, workflowBadge } from '../utils/scheduleFormat.js';
import { sittingLabels } from '../utils/academicLabels.js';

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
function formatDate(value) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? null : dateFormat.format(date);
}

// Advisor tabs and fields only apply to advising students (#14, #15); normal students never get them.
const DETAIL_TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'schedule', label: 'Schedule' },
  { id: 'builder', label: 'Build schedule' },
  { id: 'graduation', label: 'Graduation plan' },
  { id: 'history', label: 'Academic history' },
  { id: 'advisors', label: 'Advisors' },
  { id: 'activity', label: 'Processing history' },
];

const isBlank = (value) => value === null || value === undefined || value === '';
const initials = (name) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0].toUpperCase()).join('');

// One label/value pair inside a <dl className="student-facts">. Empty values read "Not recorded".
function DetailItem({ label, children }) {
  return (
    <div className="student-fact">
      <dt>{label}</dt>
      <dd>{isBlank(children) ? <span className="student-not-recorded">Not recorded</span> : children}</dd>
    </div>
  );
}

// #9/#53: one student's page. A compact identity header (name, status, ID, email and the page's actions),
// then tabs: an overview of the academic and scheduling facts, the schedule itself, and the staff tools
// each role is allowed (#14, #54, #59, #62–#82, #123).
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
  // In-page section; resets to Overview when a different student is opened (the panel remounts).
  const [tab, setTab] = useState('overview');
  const [removalRevision, setRemovalRevision] = useState(0);
  const [builderRevision, setBuilderRevision] = useState(0);
  if (loading) return <LoadingState label="Loading student details…" rows={4} />;
  if (error) {
    return <EmptyState title="Couldn't load this student"
      action={<button type="button" className="btn-primary" onClick={onRefresh}>Try again</button>}>{error}</EmptyState>;
  }
  if (!student) return null;

  const isAdvising = student.studentType === 'advising';
  // Advisors and coordinators open advising students' history and transcript on its own page.
  const canOpenAcademicHistory = ['advisor', 'coordinator'].includes(user?.role) && isAdvising;
  // Schedule activity (#123) is for coordinators and administrators, on advising students.
  const canViewActivity = ['coordinator', 'admin'].includes(user?.role) && isAdvising;
  const canManage = canOpenAcademicHistory && (user.role === 'coordinator' || student.assignedAdvisor?.id === user.id);
  const canAssignGroup = user?.role === 'coordinator' && !isAdvising;
  const assignBlocked = !student.isActive || student.enrollmentStatus !== 'active';
  // Mandatory courses, removal requests and slot requests live with the schedule builder.
  const inBuilder = tab === 'builder' && !isAdmin;
  // The graduation plan (#103–#108) is the Advisor's own work, so only Advisors get its tab, on advising students.
  const canPlanGraduation = user?.role === 'advisor' && isAdvising;
  const visibleTabs = DETAIL_TABS.filter((item) => (item.id !== 'activity' || canViewActivity)
    && (item.id !== 'builder' || (canOpenAcademicHistory && !isAdmin))
    && (item.id !== 'graduation' || canPlanGraduation)
    && (item.id !== 'advisors' || isAdvising));
  const template = student.scheduleDetails?.template;

  const assignButton = canAssignGroup && <button type="button" className="btn-primary" disabled={assignBlocked} onClick={onAssignGroup}
    title={assignBlocked ? 'Only active, enrolled students can be assigned a group' : undefined}>
    <Icon name="users" size={18} />{student.studyGroup ? 'Change study group' : 'Assign study group'}
  </button>;

  return (
    <section className="student-profile">
      <header className="student-hero">
        <span className="student-avatar" aria-hidden="true">{initials(student.fullName)}</span>
        <div className="student-hero-main">
          <div className="student-hero-title">
            <h1>{student.fullName}</h1>
            <span className={`badge ${student.isActive ? 'badge-mint' : 'badge-coral'}`}>{student.isActive ? 'Active' : 'Inactive account'}</span>
          </div>
          <p className="student-hero-meta">
            <span>{isAdvising ? 'Advising student' : 'Normal student'}</span>
            <span><Icon name="user" size={15} />{student.studentId}</span>
            <a href={`mailto:${student.email}`}><Icon name="mail" size={15} />{student.email}</a>
          </p>
        </div>
        <div className="student-hero-actions">
          {assignButton}
          {isAdmin && <button type="button" className={student.isActive ? 'btn-danger' : 'btn-primary'} onClick={onToggleAccount} disabled={updating}>
            {updating ? 'Updating…' : student.isActive ? 'Deactivate account' : 'Activate account'}
          </button>}
        </div>
      </header>
      {isAdmin && !student.isActive && <p className="student-hero-note"><Icon name="lock" size={16} />This account cannot sign in. Academic records are retained.</p>}

      <dl className="student-stats">
        <div className="student-stat"><dt>Faculty · major</dt><dd>{[student.faculty, student.major].filter(Boolean).join(' · ') || '—'}</dd></div>
        <div className="student-stat"><dt>Semester</dt><dd>{isBlank(student.currentSemester) ? '—' : student.currentSemester}</dd></div>
        <div className="student-stat"><dt>Standing</dt><dd>{student.academicStanding ? capitalize(student.academicStanding) : '—'}</dd></div>
        <div className="student-stat"><dt>GPA</dt><dd>{isBlank(student.gpa) ? '—' : student.gpa}</dd></div>
        {isAdvising
          ? <div className="student-stat"><dt>Advisor</dt><dd>{student.assignedAdvisor?.fullName ?? 'Not assigned'}</dd></div>
          : <div className="student-stat"><dt>Study group</dt><dd>{student.studyGroup ?? 'Not assigned'}</dd></div>}
      </dl>

      <SectionTabs label="Student detail sections" tabs={visibleTabs} active={tab} onChange={setTab} />

      {tab === 'overview' && <div className="student-overview">
        <section className="card" aria-labelledby="student-enrollment-heading">
          <h3 id="student-enrollment-heading" className="student-card-title">Enrollment</h3>
          <dl className="student-facts">
            <DetailItem label="Enrollment status">{student.enrollmentStatus && capitalize(student.enrollmentStatus)}</DetailItem>
            <DetailItem label="Current term">{student.currentTerm ? `${capitalize(student.currentTerm.season)} ${student.currentTerm.academicYear}` : 'No term configured'}</DetailItem>
            <DetailItem label="Account">{student.isActive ? 'Can sign in' : 'Cannot sign in'}</DetailItem>
            <DetailItem label="Profile created">{formatDate(student.profileCreatedAt)}</DetailItem>
          </dl>
        </section>

        <section className="card" aria-labelledby="student-scheduling-heading">
          <div className="student-card-head">
            <h3 id="student-scheduling-heading" className="student-card-title">Scheduling</h3>
            <button type="button" className="link-button" onClick={() => setTab('schedule')}>View schedule <Icon name="chevronRight" size={16} /></button>
          </div>
          <dl className="student-facts">
            {!isAdvising && <>
              <DetailItem label="Workflow status">{student.workflowStatus
                && <span className={`badge ${workflowBadge(student.workflowStatus)}`}>{student.workflowStatus}</span>}</DetailItem>
              <DetailItem label="Blocking step">{student.blockingStep}</DetailItem>
              <DetailItem label="Study group">{template ? `Group ${template.groupNumber}` : student.studyGroup ? `Group ${student.studyGroup}` : 'Not assigned'}</DetailItem>
            </>}
            {formatDate(student.scheduleDetails?.readyForReviewAt) && <DetailItem label="Ready for review">{formatDate(student.scheduleDetails.readyForReviewAt)}</DetailItem>}
            {formatDate(student.scheduleDetails?.processedAt) && <DetailItem label="Processed">{formatDate(student.scheduleDetails.processedAt)}</DetailItem>}
            <DetailItem label="Last update">{formatDate(student.lastUpdatedAt)}</DetailItem>
          </dl>
        </section>
      </div>}

      {tab === 'overview' && isAdvising && <AdvisingInformation key={`advising-info-${student.userId}`} student={student.userId}
        advisor={student.assignedAdvisor} canEdit={canManage} />}

      {tab === 'schedule' && <StudentScheduleSection studentId={student.userId}
        actions={<button type="button" className="btn-ghost" onClick={onViewSchedule}><Icon name="download" size={16} />Print or download</button>} />}

      {tab === 'advisors' && user?.role === 'coordinator' && isAdvising && <AdvisorAssignmentForm
        key={`advisor-assignment-${student.userId}`} student={student} onAssigned={onAdvisorAssigned} onRefreshStudent={onRefresh} />}

      <div className="student-detail-grid student-detail-grid-single">
        {tab === 'activity' && canViewActivity && <section className="card student-detail-section">
          <h3>Schedule processing history</h3>
          <ScheduleActivityTable key={`activity-${student.userId}`} studentId={student.userId} />
        </section>}
        {tab === 'graduation' && canPlanGraduation && <GraduationPlanWorkspace key={`graduation-${student.userId}`} studentId={student.userId} />}
        {tab === 'builder' && canOpenAcademicHistory && !isAdmin && <AdvisingScheduleBuilder key={`builder-${student.userId}-${builderRevision}`} studentId={student.userId} onChanged={onScheduleChanged} />}
        {inBuilder && canOpenAcademicHistory && <MandatoryCoursesSection key={`mandatory-${removalRevision}`} studentId={student.userId} />}
        {inBuilder && canOpenAcademicHistory && <MandatoryCourseRemovalSection key={`mandatory-removal-${student.userId}`} studentId={student.userId}
          onChanged={() => { setRemovalRevision((value) => value + 1); onScheduleChanged?.(); }} />}

        {tab === 'history' && <section className="card student-detail-section">
          <div className="student-card-head">
            <h3 className="student-card-title">Academic history</h3>
            {canOpenAcademicHistory && <a className="link-button directory-page-link" href={`#academicHistory/${student.userId}`}>
              Full history and transcript <Icon name="chevronRight" size={16} /></a>}
          </div>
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
                  {formatDate(assignment.assignedAt) ?? 'Unknown date'} – {assignment.endedAt ? formatDate(assignment.endedAt) : "now"}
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

      {inBuilder && canManage && <CourseRequestReview key={`course-requests-${student.userId}`} student={student.userId}
        onDecided={() => { setBuilderRevision((value) => value + 1); onScheduleChanged?.(); }} />}
      {inBuilder && canManage && <SlotRequestReview key={`slot-requests-${student.userId}`} student={student.userId} />}
    </section>
  );
}
