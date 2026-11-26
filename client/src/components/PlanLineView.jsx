import { useState } from 'react';
import { MetroLine } from './MetroLine.jsx';
import { StopDetails } from './StopDetails.jsx';
import { termKey, termLabel } from '../utils/graduationPlanFormat.js';
import './GraduationPlanner.css';

// A saved graduation plan as a read-only metro line: submitted plans (#107, #110), the Coordinator's review
// (#113) and the student's accepted plan (#114). `terms` are { academicYear, season, courses: [{ id, code, name,
// creditHours, type? }] } in calendar order; `exitExamCourse` is the failed course an approved exit exam replaces.
export function PlanLineView({ terms, exitExamCourse, label = 'Graduation plan line' }) {
  const [activeKey, setActiveKey] = useState(() => (terms[0] ? termKey(terms[0]) : ''));
  if (!terms.length) return <p className="planner-muted">This plan has no terms.</p>;
  const hoursOf = (term) => term.courses.reduce((sum, course) => sum + course.creditHours, 0);
  const stops = terms.map((term) => ({
    key: termKey(term), academicYear: term.academicYear, season: term.season, hours: hoursOf(term), count: term.courses.length,
  }));
  const active = terms.find((term) => termKey(term) === activeKey) ?? terms[0];
  return (
    <div className="plan-line-view">
      <MetroLine stops={stops} activeKey={termKey(active)} onStopClick={setActiveKey}
        graduationDetail={`after ${termLabel(terms.at(-1))}`} label={label}
        branch={exitExamCourse && { code: exitExamCourse.code, status: 'approved' }} />
      {exitExamCourse && (
        <p className="planner-notice"><strong>{exitExamCourse.code} {exitExamCourse.name}</strong> takes the exit-exam branch into
          Graduation: its approved exit exam replaces it, so it is not placed in a term.</p>
      )}
      <StopDetails stop={active} courses={active.courses} hours={hoursOf(active)} editable={false} />
    </div>
  );
}
