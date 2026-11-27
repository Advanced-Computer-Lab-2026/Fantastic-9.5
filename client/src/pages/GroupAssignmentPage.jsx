import { BackLink } from '../components/BackLink.jsx';
import { EmptyState } from '../components/EmptyState.jsx';
import { Icon } from '../components/Icon.jsx';
import { IconButton } from '../components/IconButton.jsx';
import { LoadingState } from '../components/LoadingState.jsx';
import { Navbar } from '../components/Navbar.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { Select } from '../components/Select.jsx';
import { TemplateWeekPreview } from '../components/TemplateWeekPreview.jsx';
import { useGroupAssignment } from '../hooks/useGroupAssignment.js';
import { capitalize } from '../utils/scheduleFormat.js';
import './ScheduleTemplatePage.css';

// #30: assign or reassign a normal student to one of the published study groups for their major and
// semester. Groups are cards to compare at a glance; the chosen one is previewed on the week, and the
// assign action stays in view at the bottom.
export function GroupAssignmentPage({ studentId, onBack }) {
  const assignment = useGroupAssignment(studentId);
  const { data, selected, loading, error, saving, saveError, notice } = assignment;
  const current = data?.currentAssignment;
  const reassigning = Boolean(current);

  return <div className="page template-page">
    <Navbar />
    <main className="page-main template-main">
      <BackLink disabled={saving} onClick={onBack} />
      <PageHeader title={<>{reassigning ? 'Change' : 'Assign'} <span className="coral-text">study group</span></>}
        badge={data && <span className="template-header-meta"><strong>{data.student.fullName}</strong>
          <span>{data.student.studentId} · {data.student.major} · Semester {data.student.semester}</span></span>} />
      {notice && <p className="alert-success template-notice" role="status">{notice}</p>}
      {loading && !data && <LoadingState label="Loading available groups…" rows={4} />}
      {error && <EmptyState title="Couldn't load the groups"
        action={<button type="button" className="btn-primary" onClick={assignment.refresh}>Try again</button>}>{error}</EmptyState>}

      {!error && data && <div className="template-builder">
        <div className="template-fieldset">
          <section className="card template-section" aria-labelledby="assign-groups-title" aria-busy={loading}>
            <div className="template-section-head">
              <div>
                <h2 id="assign-groups-title">Published groups</h2>
                <p className="template-muted">Groups for {data.student.major}, semester {data.student.semester}. Choose one to preview its week.</p>
              </div>
              <div className="assign-term">
                <Select aria-label="Academic term" disabled={saving || !data.terms.length} value={data.term ?? ''} onChange={assignment.changeTerm}
                  placeholder="No academic terms configured" menuWidth={220}
                  options={data.terms.map((term) => ({ value: term._id, label: `${capitalize(term.season)} ${term.academicYear}` }))} />
                <IconButton icon="refresh" label="Reload groups" disabled={saving} busy={loading} onClick={assignment.refresh} />
              </div>
            </div>
            <p className="assign-current"><Icon name="users" size={16} />{current
              ? <>Currently in <strong>{current.groupNumber ? `group ${current.groupNumber}` : 'an existing schedule'}</strong>{current.processedAt ? ' · processed' : ''}</>
              : 'No group assigned in this term yet.'}</p>
            {data.templates.length === 0 ? <p className="template-placeholder"><Icon name="alert" size={20} />
              No published groups match this student. Create and publish a template for {data.student.major} semester {data.student.semester} first.</p>
              : <div className="assign-groups" role="radiogroup" aria-label="Study groups">
                {data.templates.map((item) => {
                  const isCurrent = current?.groupNumber === item.groupNumber;
                  const checked = selected?._id === item._id;
                  return <button key={item._id} type="button" role="radio" aria-checked={checked} disabled={saving}
                    className={`assign-group${checked ? ' is-selected' : ''}`} onClick={() => assignment.select(item._id)}>
                    <span className="assign-group-head"><strong>Group {item.groupNumber}</strong>
                      {isCurrent ? <span className="badge badge-cloud">Current</span> : checked && <Icon name="check" size={18} />}</span>
                    <span className="assign-group-meta">{item.entries.length} courses</span>
                    <span className={`assign-group-status${item.assignmentError ? ' is-blocked' : ''}`}>
                      {item.assignmentError || 'Available'}</span>
                  </button>;
                })}
              </div>}
          </section>

          {selected ? <TemplateWeekPreview offerings={selected.offerings} entries={selected.entries} weekDays={data.weekDays}
            title={`Group ${selected.groupNumber} week`} description="The schedule the student will get. Days with no classes are days off." />
            : data.templates.length > 0 && <section className="card template-section">
              <p className="template-placeholder"><Icon name="calendar" size={20} />Choose a group to preview its week.</p></section>}
        </div>

        {selected && <div className="template-action-bar" role="region" aria-label="Assign study group">
          <div className="template-action-summary">
            <strong>{reassigning && current.groupNumber ? `Group ${current.groupNumber} → Group ${selected.groupNumber}` : `Group ${selected.groupNumber}`}</strong>
            {saveError || selected.assignmentError
              ? <span className="template-action-error" role="alert">{saveError || selected.assignmentError}</span>
              : <span className="template-action-hint">{reassigning
                ? 'Replaces the schedule in this term. Seats no longer used are released.'
                : 'Reserves these groups and creates a processed schedule.'}</span>}
          </div>
          <div className="template-action-buttons">
            <button type="button" className="btn-primary" disabled={saving || Boolean(selected.assignmentError)} onClick={assignment.assign}>
              {saving ? 'Saving…' : `${reassigning ? 'Move to' : 'Assign to'} group ${selected.groupNumber}`}
            </button>
          </div>
        </div>}
      </div>}
    </main>
  </div>;
}
