import { useState } from 'react';
import { BachelorProjectOverview } from './BachelorStudentWorkspace.jsx';

const empty = { title: '', topic: '', summary: '', description: '', objectives: '', deliverables: '' ,
  skills: [], resources: '', capacity: 1, minimumHours: 0, maximumGpa: null, majors: [], requiredCourses: [], recommendedCourses: [] };
const own = (project, user) => project.supervisor?._id === user.id;

export function BachelorSupervisorWorkspace({ data, user, save, busy }) {
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(empty);
  const [preview, setPreview] = useState(false);
  const projects = data.projects.filter((project) => own(project, user));
  const assignments = data.season.phase === 'published' ? (data.assignments ?? []).filter((row) => projects.some((project) => project._id === row.project)) : [];
  const available = projects.filter((project) => project.status === 'published').reduce((total, project) => total + project.capacity, 0) - assignments.length;
  const set = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  function edit(project) {
    setEditing(project?._id ?? 'new');
    setForm(project ? Object.fromEntries(Object.keys(empty).map((key) => [key, project[key] ?? empty[key]])) : empty);
    setPreview(false);
  }
  async function submit(status) {
    const saved = await save(editing === 'new' ? '/projects' : `/projects/${editing}`, { ...form, skills: form.skills.map((skill) => skill.trim()).filter(Boolean), status },
      status === 'published' ? 'Project published.' : status === 'archived' ? 'Project archived.' : 'Draft saved.',
      editing === 'new' ? 'POST' : 'PUT');
    if (saved) setEditing(null);
  }
  const input = (label, key, type = 'text') => <label>{label}<input className="form-input" type={type} value={form[key] ?? ''}
    onChange={(e) => set(key, type === 'number' ? (e.target.value === '' ? null : Number(e.target.value)) : e.target.value)} /></label>;
  const area = (label, key) => <label>{label}<textarea className="form-input" rows="3" value={form[key]} onChange={(e) => set(key, e.target.value)} /></label>;
  const courses = (label, key) => <label>{label}<select multiple className="form-input" value={form[key]}
    onChange={(e) => set(key, [...e.target.selectedOptions].map((option) => option.value))}>
    {data.courses.map((course) => <option key={course._id} value={course._id}>{course.code} · {course.name}</option>)}
  </select></label>;
  return <section className="bachelor-stack">
    <div className="bachelor-actions"><h2>My projects</h2>
      {data.season.open && <button className="btn-primary" disabled={busy} onClick={() => edit()}>Create project</button>}</div>
    <dl className="card bachelor-facts">
      {Object.entries({ Projects: projects.length, Published: projects.filter((item) => item.status === 'published').length,
        Drafts: projects.filter((item) => item.status === 'draft').length, 'Available seats': available, 'Assigned students': assignments.length,
        'First-choice submissions': projects.reduce((sum, item) => sum + (data.demand[item._id] ?? 0), 0) }).map(([title, value]) =>
        <div key={title}><dt>{title}</dt><dd>{value}</dd></div>)}
    </dl>
    {editing && <section className="card bachelor-stack" aria-label="Project editor">
      <h3>{editing === 'new' ? 'New project' : 'Edit project'}</h3>
      <details open><summary>Project information</summary><div className="bachelor-fields">
        {input('Title', 'title')}{input('Research topic', 'topic')}{area('Short summary', 'summary')}{area('Description', 'description')}
        {area('Learning objectives', 'objectives')}{area('Expected deliverables', 'deliverables')}{area('Resources and references', 'resources')}
        <label>Technical skills, one per line<textarea className="form-input" value={form.skills.join('\n')}
          onChange={(e) => set('skills', e.target.value.split('\n'))} /></label>
      </div></details>
      <details><summary>Requirements and eligibility</summary><div className="bachelor-fields">
        <label>Eligible majors<select className="form-input" multiple value={form.majors}
          onChange={(e) => set('majors', [...e.target.selectedOptions].map((option) => option.value))}><option>CS</option><option>DMET</option></select></label>
        {input('Minimum completed credit hours', 'minimumHours', 'number')}{input('Maximum GPA (optional)', 'maximumGpa', 'number')}
        {courses('Required completed courses', 'requiredCourses')}{courses('Recommended courses', 'recommendedCourses')}
      </div></details>
      <details><summary>Capacity</summary>{input('Maximum student capacity', 'capacity', 'number')}</details>
      <div className="bachelor-actions">
        <button className="btn-ghost" onClick={() => setPreview(!preview)} aria-expanded={preview}>Preview</button>
        {(editing === 'new' || projects.find((project) => project._id === editing)?.status === 'draft') &&
          <button className="btn-ghost" disabled={busy} onClick={() => submit('draft')}>Save draft</button>}
        <button className="btn-primary" disabled={busy} onClick={() => submit('published')}>Publish project</button>
        {editing !== 'new' && <button className="btn-ghost" disabled={busy} onClick={() => submit('archived')}>Archive project</button>}
        <button className="btn-ghost" onClick={() => setEditing(null)}>Close editor</button>
      </div>
      {preview && <div><h4>{form.title || 'Project preview'}</h4><BachelorProjectOverview project={{ ...form, supervisor: user }} courses={data.courses} /></div>}
    </section>}
    {projects.map((project) => <article className="card bachelor-stack" key={project._id}>
      <h3>{project.title} <span className="badge badge-cloud">{project.status}</span></h3>
      <p>{data.demand[project._id] ?? 0} first-choice submissions · Updated {new Date(project.updatedAt).toLocaleDateString()}</p>
      {data.season.phase === 'published' && <div>
        <h4>Assigned students ({assignments.filter((row) => row.project === project._id).length}/{project.capacity})</h4>
        <ul>{assignments.filter((row) => row.project === project._id).map(({ student }) => <li key={student._id}>
          <a href={`mailto:${student.email}`}>{student.fullName}</a>
        </li>)}</ul>
      </div>}
      {data.season.open && project.status !== 'archived' && <button className="btn-ghost" onClick={() => edit(project)}>Edit project</button>}
    </article>)}
    {!projects.length && <p>No projects have been created for this season.</p>}
  </section>;
}
