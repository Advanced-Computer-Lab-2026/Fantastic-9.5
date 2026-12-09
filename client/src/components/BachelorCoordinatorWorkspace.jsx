import { useState } from 'react';
import { ConfirmDialog } from './ConfirmDialog.jsx';
import { useConfirm } from '../hooks/useConfirm.js';

export function BachelorSeasonSetup({ setup, save, busy }) {
  async function create(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await save('', { term: form.get('term'), deadline: new Date(form.get('deadline')).toISOString(),
      supervisors: form.getAll('supervisors'), priority: form.get('priority') }, 'Bachelor project season created.');
  }
  return <details className="card"><summary>Create a bachelor project season</summary>
    <form className="bachelor-fields" onSubmit={create}>
      <label>Academic term<select required name="term" className="form-input"><option value="">Select a term</option>
        {setup.terms.map((term) => <option value={term._id} key={term._id}>{term.season} {term.academicYear}</option>)}</select></label>
      <label>Preference deadline (local time)<input type="datetime-local" required name="deadline" className="form-input" /></label>
      <label>Supervisors<select name="supervisors" required multiple className="form-input">
        {setup.staff.map((member) => <option key={member._id} value={member._id}>{member.fullName} · {member.email}</option>)}</select></label>
      <label>Academic priority after choice rank<select name="priority" className="form-input">
        <option value="hours-first">Completed hours, then GPA</option><option value="gpa-first">GPA, then completed hours</option>
      </select></label>
      <button type="submit" className="btn-primary" disabled={busy}>Create season</button>
    </form>
  </details>;
}

export function BachelorCoordinatorWorkspace({ data, save, busy }) {
  const { confirm, dialogProps } = useConfirm();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('');
  const { season, assignments = [], participation, demand } = data;
  const projects = data.projects.filter((project) => project.status === 'published');
  const byId = new Map(projects.map((project) => [project._id, project]));
  const selectedTitle = (id) => byId.get(id)?.title ?? 'Unassigned';
  const assigned = assignments.filter((row) => row.project);
  const conflicts = assignments.filter((row) => row.conflict).length;
  const utilization = new Map(projects.map((project) => [project._id, assigned.filter((row) => row.project === project._id).length]));
  const metrics = {
    Participating: participation.drafts, Submitted: participation.submitted,
    Seats: projects.reduce((total, project) => total + project.capacity, 0),
    Assigned: assigned.length, Unassigned: assignments.length - assigned.length,
    'First choice': assignments.length ? `${Math.round(100 * assigned.filter((row) => row.rank === 1).length / assignments.length)}%` : '—',
    'Top three choices': assignments.length ? `${Math.round(100 * assigned.filter((row) => row.rank && row.rank <= 3).length / assignments.length)}%` : '—',
    Oversubscribed: projects.filter((project) => demand[project._id] > project.capacity).length,
    'Projects with unused seats': projects.filter((project) => utilization.get(project._id) < project.capacity).length,
  };
  async function publish() {
    if (await confirm({ title: 'Publish assignments?', message: `${assigned.length} students assigned and ${assignments.length - assigned.length} unassigned. Results and notifications will become visible immediately.`, confirmLabel: 'Publish assignments' })) {
      await save('/publication', { revision: season.revision, confirm: true }, 'Assignments published.');
    }
  }
  async function adjust(event, row) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const partner = assignments.find((item) => item.student?._id === form.get('partner'));
    const project = partner ? partner.project : form.get('project') || null;
    const moves = [{ student: row.student._id, project }];
    if (partner) moves.push({ student: partner.student._id, project: row.project });
    if (await confirm({ title: 'Apply this adjustment?', message: `${row.student.fullName}: ${selectedTitle(row.project)} → ${selectedTitle(project)}.${partner ? ` ${partner.student.fullName}: ${selectedTitle(partner.project)} → ${selectedTitle(row.project)}.` : ''}`, confirmLabel: 'Apply adjustment' })) {
      await save('/proposal', { revision: season.revision, moves, reason: form.get('reason') }, 'Adjustment recorded.', 'PATCH');
    }
  }
  return <section className="bachelor-stack">
    <ConfirmDialog {...dialogProps} />
    <h2>Allocation review</h2><p>Applicants are considered by choice round.</p>
    <p>{season.priority === 'hours-first' ? 'Higher completed hours take priority, followed by better GPA.' : 'Better GPA takes priority, followed by higher completed hours.'} Lower GPA is better. A stable student reference breaks ties.</p>
    <dl className="card bachelor-facts">{Object.entries(metrics).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    {season.phase === 'open' && <button className="btn-primary" disabled={busy || season.open || !participation.submitted}
      onClick={() => save('/proposal', { revision: season.revision }, 'Allocation proposal generated.')}>Generate proposal</button>}
    {season.phase === 'review' && <>
      {conflicts > 0 && <p className="alert-error" role="status">{conflicts} assignments need eligibility review before publishing.</p>}
      <button className="btn-primary" disabled={busy || conflicts > 0} onClick={publish}>Publish assignments</button>
    </>}
    <details className="card"><summary>Project capacity and first-choice demand</summary>
      <ul>{projects.map((project) => <li key={project._id}>{project.title} · {utilization.get(project._id)}/{project.capacity} assigned · {demand[project._id] ?? 0} first choices
        {demand[project._id] > project.capacity ? ' · Oversubscribed' : ''}</li>)}</ul>
    </details>
    {!!assignments.length && <>
      <div className="bachelor-filters">
        <label>Search assignments<input className="form-input" value={search} onChange={(e) => setSearch(e.target.value)} type="search" /></label>
        <label>Assignment status<select className="form-input" value={filter} onChange={(e) => setFilter(e.target.value)}>
          <option value="">All</option><option value="assigned">Assigned</option><option value="unassigned">Unassigned</option>
        </select></label>
      </div>
      <div className="data-table-wrap"><table className="data-table">
        <thead><tr><th>Student</th><th>Assignment</th><th>Reason</th><th>Review</th></tr></thead>
        <tbody>{assignments.filter((row) => (!filter || (row.project ? 'assigned' : 'unassigned') === filter)
        && `${row.student?.fullName} ${row.studentId ?? ''} ${row.student?.email} ${selectedTitle(row.project)}`.toLowerCase().includes(search.trim().toLowerCase())).map((row) =>
        <tr key={row._id}>
          <td data-label="Student"><strong>{row.student?.fullName ?? 'Unavailable student'}</strong><br />
            {row.studentId && `${row.studentId} · `}{row.student?.email}</td>
          <td data-label="Assignment">{selectedTitle(row.project)}{row.rank ? ` · Choice ${row.rank}` : ''}
            {row.conflict && <p className="badge badge-coral">Eligibility conflict</p>}</td>
          <td data-label="Reason">{row.explanation}</td>
          <td data-label="Review"><div className="bachelor-stack">{row.audit.length > 0 && <details><summary>Adjustment history</summary><ol>{row.audit.map((entry) => <li key={entry._id}>
            {selectedTitle(entry.from)} → {selectedTitle(entry.to)} · {entry.reason} · {new Date(entry.at).toLocaleString()}
          </li>)}</ol></details>}
          {season.phase === 'review' && row.student && <details><summary>Adjust assignment</summary>
            <form className="bachelor-fields" onSubmit={(e) => adjust(e, row)}>
              <label>Destination<select className="form-input" name="project" defaultValue={row.project ?? ''}>
                <option value="">Unassigned</option>{projects.map((project) => <option value={project._id} key={project._id}>
                  {project.title} ({utilization.get(project._id)}/{project.capacity})
                </option>)}</select></label>
              <label>Or swap with<select className="form-input" name="partner"><option value="">No swap</option>
                {assignments.filter((other) => other.student && other._id !== row._id).map((other) => <option key={other._id} value={other.student._id}>{other.student.fullName}</option>)}</select></label>
              <label>Reason<input className="form-input" name="reason" required maxLength={500} /></label>
              <button type="submit" className="btn-ghost" disabled={busy}>Review adjustment</button>
            </form>
          </details>}
          </div></td>
        </tr>)}</tbody>
      </table></div>
    </>}
  </section>;
}
