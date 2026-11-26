import { SlotChangeForm } from '../components/SlotChangeForm.jsx';
import { IconButton } from '../components/IconButton.jsx';
import { LoadingState } from '../components/LoadingState.jsx';
import { BackLink } from '../components/BackLink.jsx';
import { useState } from 'react';
import { Navbar } from '../components/Navbar.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { SectionTabs } from '../components/SectionTabs.jsx';
import { WeekCalendar } from '../components/WeekCalendar.jsx';
import { RegisteredCoursesList } from '../components/RegisteredCoursesList.jsx';
import { CourseDetailsCard } from '../components/CourseDetailsCard.jsx';
import { ScheduleCourseTable } from '../components/ScheduleCourseTable.jsx';
import { ScheduleExportActions } from '../components/ScheduleExportActions.jsx';
import { useStudentSchedule } from '../hooks/useStudentSchedule.js';
import { capitalize, dayList, workflowStatusBadges } from '../utils/scheduleFormat.js';
import './ScheduleTemplatePage.css';
import './StudentSchedulePage.css';

const TABS = [{ id: 'week', label: 'Weekly schedule' }, { id: 'courses', label: 'Registered courses' }];

function SummaryItem({ label, children }) {
  return <div className="schedule-summary-item"><span className="data-label">{label}</span><p>{children}</p></div>;
}

// #31 weekly calendar, #32 registered courses, #33 course details and #49 download/print
// for one student. Without studentId it shows the signed-in student's own schedule.
export function StudentSchedulePage({ studentId = '', backLabel, onBack }) {
  const { data, meetings, loading, error, refresh } = useStudentSchedule(studentId);
  const [selectedId, setSelectedId] = useState('');
  const [tab, setTab] = useState('week');
  const own = !studentId;
  const student = data?.student;
  const schedule = data?.schedule;
  const selectedCourse = schedule?.courses.find((course) => course.offering === selectedId);

  return <div className="page template-page schedule-page">
    <Navbar />
    <main className="page-main template-main">
      <BackLink label={backLabel} onClick={onBack} />
      <PageHeader className="no-print"
        title={own ? <>My weekly <span className="coral-text">schedule</span></>
          : <>{student ? `${student.fullName}’s` : 'Student’s'} weekly <span className="coral-text">schedule</span></>} />

      {loading && <LoadingState label="Loading schedule…" rows={4} />}
      {error && <section className="card"><p className="alert-error" role="alert">{error}</p>
        <button type="button" className="btn-ghost" onClick={refresh}>Try again</button></section>}

      {!loading && !error && data && <>
        {data.canExport && <header className="schedule-print-header print-only">
          <span className="data-label">GUC Scheduling System · Weekly schedule</span>
          <h1>{student.fullName} · {student.studentId}</h1>
          <p>{student.major} · Semester {student.currentSemester}{student.studyGroup ? ` · Group ${student.studyGroup}` : ''}
            {data.term && ` · ${capitalize(data.term.season)} ${data.term.academicYear}`} · {schedule.totalCreditHours} credit hours
            · Days off: {dayList(schedule.daysOff)}</p>
          <p>Printed {new Date().toLocaleDateString()}</p>
          {schedule.bachelorProjectSeason && <p>Bachelor project: {capitalize(schedule.bachelorProjectSeason)}</p>}
        </header>}
        <section className="card template-details no-print" aria-label="Schedule summary">
          <div className="schedule-summary">
            {!own && <SummaryItem label="Student">{student.fullName} · {student.studentId}</SummaryItem>}
            <SummaryItem label="Major and semester">{student.major} · Semester {student.currentSemester}</SummaryItem>
            {student.studentType === 'normal' && <SummaryItem label="Study group">{student.studyGroup ?? 'Not assigned'}</SummaryItem>}
            <SummaryItem label="Term">{data.term ? `${capitalize(data.term.season)} ${data.term.academicYear}` : 'No term configured'}</SummaryItem>
            <SummaryItem label="Status"><span className={`badge ${workflowStatusBadges[data.workflowStatus] ?? 'badge-cloud'}`}>{data.workflowStatus}</span></SummaryItem>
            {schedule?.bachelorProjectSeason && <SummaryItem label="Bachelor project">{capitalize(schedule.bachelorProjectSeason)}</SummaryItem>}
            {schedule && <SummaryItem label="Days off">{dayList(schedule.daysOff)}</SummaryItem>}
          </div>
        </section>

        {!data.available ? <section className="card template-details">
          <h2>No schedule to show</h2>
          <p className="template-empty">{data.message}</p>
        </section> : <>
          {own && student.studentType === 'advising' && schedule.courses.some(course => course.groups.length > 0)
            && schedule.readyForReviewAt && !schedule.processedAt && data.slotChangesOpen && <SlotChangeForm courses={schedule.courses} />}
          <SectionTabs label="Schedule sections" tabs={TABS} active={tab} onChange={setTab} />
          {data.canExport && <ScheduleExportActions student={student} term={data.term} schedule={schedule} />}
          {own && !data.canExport && <p className="schedule-note no-print" role="status">
            You can download or print your schedule once it is processed.</p>}
          {/* Hidden, not unmounted, so the calendar still prints from the other tab. */}
          <section className="card template-preview schedule-week schedule-print-keep" aria-label="Weekly schedule" hidden={tab !== 'week'}>
            <div className="template-section-heading">
              <h2>Week at a glance</h2>
              <IconButton icon="refresh" label="Refresh schedule" onClick={refresh} />
            </div>
            {!own && !schedule.processedAt && !schedule.readyForReviewAt && <p className="schedule-note" role="status">
              Draft: the student cannot see this schedule until it is marked ready for review.</p>}
            {!own && !schedule.complete && <p className="alert-error" role="alert">
              This schedule is incomplete: a course offering is missing or a required lecture, tutorial or lab group is not assigned.</p>}
            {meetings.length === 0 ? <p className="template-empty">{schedule.bachelorProjectSeason
              ? `Bachelor project scheduled for ${capitalize(schedule.bachelorProjectSeason)}. No accompanying class sessions are assigned.`
              : 'This schedule has no class sessions yet.'}</p>
              : <WeekCalendar meetings={meetings} weekDays={data.weekDays} emptyDayLabel="No classes" markDaysOff />}
          </section>
          {data.canExport && <section className="print-only" aria-hidden="true">
            <ScheduleCourseTable courses={schedule.courses} totalCreditHours={schedule.totalCreditHours} />
          </section>}
          {tab === 'courses' && <div className={`schedule-courses no-print${selectedCourse ? ' schedule-courses-open' : ''}`}>
            <RegisteredCoursesList courses={schedule.courses} totalCreditHours={schedule.totalCreditHours}
              selectedId={selectedId} onSelect={setSelectedId} />
            {selectedCourse && <CourseDetailsCard course={selectedCourse} onClose={() => setSelectedId('')} />}
          </div>}
        </>}
      </>}
    </main>
  </div>;
}
