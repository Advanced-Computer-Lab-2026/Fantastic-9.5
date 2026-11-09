import { LoadingState } from '../components/LoadingState.jsx';
import { BackLink } from '../components/BackLink.jsx';
import { Navbar } from '../components/Navbar.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { SelectableList } from '../components/SelectableList.jsx';
import { TemplateWeekPreview } from '../components/TemplateWeekPreview.jsx';
import { useGroupAssignment } from '../hooks/useGroupAssignment.js';
import './ScheduleTemplatePage.css';

export function GroupAssignmentPage({ studentId, onBack }) {
  const assignment = useGroupAssignment(studentId);
  const { data, selected, loading, error, saving, saveError, notice } = assignment;
  return <div className="page template-page">
    <Navbar />
    <main className="page-main template-main">
      <BackLink label="student directory" disabled={saving} onClick={onBack} />
      <PageHeader badge={<span className="badge badge-mint">Coordinator</span>}
        title={<>Assign a <span className="coral-text">study group</span></>}
        subtitle="Choose a published template, review its meetings, then assign the student’s processed schedule." />
      {notice && <p className="alert-success" role="status">{notice}</p>}
      {loading && <LoadingState label="Loading available groups…" />}
      {error && <section className="card"><p className="alert-error" role="alert">{error}</p>
        <button type="button" className="btn-ghost" onClick={assignment.refresh}>Try again</button></section>}
      {!loading && !error && data && <>
        <section className="card template-details">
          <h2>{data.student.fullName}</h2>
          <p className="template-muted">{data.student.studentId} · {data.student.major} · Semester {data.student.semester}</p>
          <div className="assignment-scope">
            <label className="form-group"><span className="form-label">Academic term</span>
              <select className="form-input" disabled={saving || !data.terms.length} value={data.term ?? ''}
                onChange={(event) => assignment.changeTerm(event.target.value)}>
                {!data.terms.length && <option value="">No academic terms configured</option>}
                {data.terms.map((term) => <option key={term._id} value={term._id}>{term.academicYear} · {term.season}</option>)}
              </select>
            </label>
            <p className="template-muted">{data.currentAssignment
              ? `Current assignment in this term: ${data.currentAssignment.groupNumber ? `group ${data.currentAssignment.groupNumber}` : 'existing schedule'}${data.currentAssignment.processedAt ? ' · Processed' : ''}.`
              : 'No group assigned in this term.'}</p>
          </div>
        </section>
        <section className="card template-details" aria-label="Published study groups">
          <div className="template-section-heading"><h2>Published groups</h2>
            <button type="button" className="btn-ghost" disabled={saving} onClick={assignment.refresh}>Reload groups</button></div>
          <p className="template-muted">Groups match this student’s major and semester. Select one to review it.</p>
          <fieldset className="template-fieldset" disabled={saving}>
            <SelectableList items={data.templates} emptyMessage="No published groups match this student. Create and publish a template first."
              onSelect={assignment.select} renderItem={(item) => <>
                <div className="template-list-summary"><strong>Group {item.groupNumber}</strong>
                  <span>{item.entries.length} courses · {item.assignmentError || 'Available for assignment'}</span></div>
                <span className={`badge ${selected?._id === item._id ? 'badge-mint' : 'badge-cloud'}`}>
                  {selected?._id === item._id ? 'Selected' : 'Preview'}</span>
              </>} />
          </fieldset>
        </section>
        {selected && <>
          <TemplateWeekPreview offerings={selected.offerings} entries={selected.entries} weekDays={data.weekDays}
            description={`Review group ${selected.groupNumber} before assigning its schedule to this student.`} />
          <section className="card template-details">
            <h2>{data.currentAssignment ? 'Reassign study group' : 'Assign study group'}</h2>
            <p className="template-muted">{data.currentAssignment
              ? 'This replaces the student’s schedule in the selected term. Seats no longer used are released; shared seats are kept.'
              : 'This reserves the selected course groups and creates a processed schedule.'}</p>
            {selected.assignmentError && <p className="alert-error" role="alert">{selected.assignmentError}</p>}
            {saveError && <p className="alert-error" role="alert">{saveError}</p>}
            <div className="template-actions"><p>Selected: group {selected.groupNumber}</p>
              <button type="button" className="btn-primary" disabled={saving || Boolean(selected.assignmentError)} onClick={assignment.assign}>
                {saving ? 'Assigning…' : `${data.currentAssignment ? 'Reassign' : 'Assign'} to group ${selected.groupNumber}`}
              </button></div>
          </section>
        </>}
      </>}
    </main>
  </div>;
}
