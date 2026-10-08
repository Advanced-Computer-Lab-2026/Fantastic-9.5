import { Navbar } from '../components/Navbar.jsx';
import { SelectableList } from '../components/SelectableList.jsx';
import { WeekCalendar } from '../components/WeekCalendar.jsx';
import { useSwapOptions } from '../hooks/useSwapOptions.js';
import { capitalize, dayList, toMeetings } from '../utils/scheduleFormat.js';
import './ScheduleTemplatePage.css';
import './StudentSchedulePage.css';

function groupLabel(group) {
  return `${group.major} · Semester ${group.semester} · Group ${group.groupNumber}`;
}

function deadlineLabel(deadline) {
  if (!deadline) return 'Not announced';
  const date = new Date(deadline);
  return `${date.toLocaleDateString()}${date < new Date() ? ' (passed)' : ''}`;
}

// #34: groups a normal student could swap their whole schedule into, with full weekly schedules.
export function SwapGroupsPage({ onBack }) {
  const { data, groups, selected, loading, error, refresh, select } = useSwapOptions();

  return <div className="template-page">
    <Navbar />
    <main className="template-main">
      <button className="btn-ghost" type="button" onClick={onBack}>← Back to dashboard</button>
      <header className="template-header">
        <span className="badge badge-mint">Whole-schedule swap</span>
        <h1>Compare swap <span className="coral-text">groups</span></h1>
        <p>Only groups in this term with exactly the same subjects as yours are listed. Select a group to see its full weekly schedule.</p>
      </header>

      {loading && <p className="template-empty" role="status">Loading eligible groups…</p>}
      {error && <section className="card"><p className="alert-error" role="alert">{error}</p>
        <button type="button" className="btn-ghost" onClick={refresh}>Try again</button></section>}

      {!loading && !error && data && <>
        <section className="card template-details" aria-label="Your current group">
          <div className="schedule-summary">
            <div className="schedule-summary-item"><span className="form-label">Your group</span>
              <p>{data.currentGroup ? `Group ${data.currentGroup}` : 'Not assigned'}</p></div>
            <div className="schedule-summary-item"><span className="form-label">Term</span>
              <p>{data.term ? `${capitalize(data.term.season)} ${data.term.academicYear}` : 'No term configured'}</p></div>
            <div className="schedule-summary-item"><span className="form-label">Swap deadline</span>
              <p>{deadlineLabel(data.term?.swapDeadline)}</p></div>
            <div className="schedule-summary-item"><span className="form-label">Your subjects</span>
              {data.courseCodes.length ? <div className="swap-codes">{data.courseCodes.map((code) =>
                <span className="badge badge-cloud" key={code}>{code}</span>)}</div> : <p>None yet</p>}</div>
          </div>
        </section>

        <section className="card template-details" aria-label="Eligible groups">
          <div className="template-section-heading">
            <h2>Eligible groups</h2>
            <button type="button" className="btn-ghost" onClick={refresh}>Reload groups</button>
          </div>
          <SelectableList items={groups} emptyMessage={data.message} onSelect={select} renderItem={(group) => <>
            <div className="template-list-summary"><strong>{groupLabel(group)}</strong>
              <span>{group.courses.length} courses · {group.totalCreditHours} credit hours · Days off: {dayList(group.daysOff)}</span></div>
            <span className={`badge ${selected?._id === group._id ? 'badge-mint' : 'badge-cloud'}`}>
              {selected?._id === group._id ? 'Selected' : 'View schedule'}</span>
          </>} />
        </section>

        {selected && <section className="card template-preview" aria-label={`${groupLabel(selected)} weekly schedule`}>
          <h2>Group {selected.groupNumber} weekly schedule</h2>
          <p className="template-muted">{groupLabel(selected)}. Every lecture, tutorial and lab with its time and room.</p>
          <WeekCalendar meetings={toMeetings(selected.courses)} weekDays={data.weekDays} emptyDayLabel="No classes" markDaysOff />
        </section>}
      </>}
    </main>
  </div>;
}
