import { LoadingState } from '../components/LoadingState.jsx';
import { BackLink } from '../components/BackLink.jsx';
import { useState } from 'react';
import { Navbar } from '../components/Navbar.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { SectionTabs } from '../components/SectionTabs.jsx';
import { AcademicCourseTable } from '../components/AcademicCourseTable.jsx';
import { TranscriptPanel } from '../components/TranscriptPanel.jsx';
import { useAcademicHistory } from '../hooks/useAcademicHistory.js';
import './AcademicHistoryPage.css';

const count = (list) => `${list.length}`;

export function AcademicHistoryPage({ studentId, onBack, backLabel }) {
  const { data, loading, error, refresh } = useAcademicHistory(studentId);
  const [year, setYear] = useState('');
  const [tab, setTab] = useState('completed');
  const academicYear = data?.academicYears.includes(year) ? year : data?.academicYears[0] ?? '';
  return <div className="page academic-page"><Navbar /><main className="page-main academic-main">
    <BackLink label={backLabel} onClick={onBack} />
    <PageHeader title={<>Academic <span className="coral-text">history</span></>} />
    {loading && <LoadingState label="Loading academic history…" rows={4} />}
    {error && <section className="card"><p className="alert-error" role="alert">{error}</p>
      <button type="button" className="btn-ghost" onClick={refresh}>Try again</button></section>}
    {data && <>
      <section className="card academic-summary" aria-label="Student academic profile">
        <span className="record-eyebrow">Student</span>
        <h2 className="record-title">{data.student.fullName}</h2><p className="academic-muted">{data.student.studentId} · {data.student.email}</p>
        <dl className="academic-profile">
          <div><dt>Advisor</dt><dd>{data.student.assignedAdvisor ? <>{data.student.assignedAdvisor.fullName}
            <span>{data.student.assignedAdvisor.email}</span></> : 'No advisor assigned yet'}</dd></div>
          <div><dt>Faculty / major</dt><dd>{data.student.faculty} · {data.student.major}</dd></div>
          <div><dt>GPA</dt><dd>{data.student.gpa ?? 'Not recorded'}</dd></div>
          <div><dt>Completed hours</dt><dd>{data.student.completedHours} credit hours</dd></div>
          <div><dt>Current semester</dt><dd>Semester {data.student.currentSemester}</dd></div>
        </dl>
      </section>
      <SectionTabs label="Academic history sections" active={tab} onChange={setTab} tabs={[
        { id: 'completed', label: `Completed courses (${count(data.completedCourses)})` },
        { id: 'current', label: `Current courses (${count(data.currentCourses)})` },
        { id: 'remaining', label: `Remaining courses (${count(data.remainingCourses)})` },
        { id: 'transcript', label: 'Transcript' },
      ]} />
      {tab === 'completed' && <section className="card academic-section" aria-labelledby="completed-heading">
        <div className="academic-section-heading"><h2 id="completed-heading">Completed courses</h2><span>{data.completedCourses.length} {data.completedCourses.length === 1 ? 'course' : 'courses'}</span></div>
        <AcademicCourseTable courses={data.completedCourses} label="Completed courses" emptyMessage="No passed courses are recorded yet." />
      </section>}
      {tab === 'current' && <section className="card academic-section" aria-labelledby="current-heading">
        <div className="academic-section-heading"><h2 id="current-heading">Current courses</h2><span>{data.currentCourses.length} {data.currentCourses.length === 1 ? 'course' : 'courses'}</span></div>
        <AcademicCourseTable courses={data.currentCourses} label="Current courses" emptyMessage="No current courses are recorded." />
      </section>}
      {tab === 'remaining' && <section className="card academic-section" aria-labelledby="remaining-heading">
        <div className="academic-section-heading"><h2 id="remaining-heading">Remaining courses</h2><span>{data.remainingCourses.length} courses</span></div>
        <p className="academic-muted">Courses in the {data.student.major} catalogue that have not been passed and are not currently attended.</p>
        <AcademicCourseTable courses={data.remainingCourses} label="Remaining courses" remaining emptyMessage="No remaining courses in this major’s catalogue." />
      </section>}
      {tab === 'transcript' && <TranscriptPanel studentId={studentId} academicYears={data.academicYears} academicYear={academicYear} onYearChange={setYear} />}
    </>}
  </main></div>;
}
