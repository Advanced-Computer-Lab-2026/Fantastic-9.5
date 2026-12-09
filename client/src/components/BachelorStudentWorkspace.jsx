import { useState } from 'react';
import { EmptyState } from './EmptyState.jsx';

const levels = ['First choice', 'Second choice', 'Third choice'];
const rank = (index) => levels[index] ?? `Choice ${index + 1}`;

export function BachelorProjectOverview({ project, courses = [] }) {
  const labelCourse = (id) => courses.find((course) => course._id === id)?.code ?? 'Unavailable course';
  return <div className="bachelor-overview">
    <p>{project.description}</p>
    {[['Learning objectives', project.objectives], ['Expected deliverables', project.deliverables],
      ['Resources and references', project.resources]].map(([title, value]) => value && <div key={title}>
      <h4>{title}</h4><p>{value}</p>
    </div>)}
    <dl className="bachelor-facts">
      <div><dt>Supervisor</dt><dd>{project.supervisor?.fullName ?? 'Unavailable'}</dd></div>
      <div><dt>Capacity</dt><dd>{project.capacity} seats</dd></div>
      <div><dt>Majors</dt><dd>{project.majors.join(', ') || 'All majors'}</dd></div>
      <div><dt>Minimum completed hours</dt><dd>{project.minimumHours}</dd></div>
      {project.maximumGpa != null && <div><dt>GPA threshold</dt><dd>{project.maximumGpa} or better</dd></div>}
      {project.requiredCourses.length > 0 && <div><dt>Required courses</dt><dd>{project.requiredCourses.map(labelCourse).join(', ')}</dd></div>}
      {project.recommendedCourses.length > 0 && <div><dt>Recommended courses</dt><dd>{project.recommendedCourses.map(labelCourse).join(', ')}</dd></div>}
    </dl>
    {project.eligibility && <ul className="bachelor-checks" aria-label="Your eligibility">
      {project.eligibility.checks.map((check) => <li key={check.label}>
        <strong>{check.passed ? 'Met' : 'Not met'}</strong> · {check.label}
        {check.missingCourses?.length > 0 && <p>Missing {check.missingCourses.map(labelCourse).join(', ')}</p>}
        {check.reasons?.map((reason) => <p key={reason}>{reason}</p>)}
      </li>)}
    </ul>}
  </div>;
}

export function BachelorStudentWorkspace({ data, save, busy }) {
  const [query, setQuery] = useState('');
  const [topic, setTopic] = useState('');
  const [major, setMajor] = useState('');
  const [eligibleOnly, setEligibleOnly] = useState(false);
  const [sort, setSort] = useState('title');
  const [choices, setChoices] = useState(data.preference?.choices ?? []);
  const [dragging, setDragging] = useState(null);
  const projects = new Map(data.projects.map((project) => [project._id, project]));
  const topics = [...new Set(data.projects.map((project) => project.topic))].sort();
  const shown = data.projects.filter((project) =>
    (!topic || project.topic === topic) && (!major || !project.majors.length || project.majors.includes(major))
    && (!eligibleOnly || project.eligibility.eligible)
    && [project.title, project.topic, project.supervisor?.fullName, ...project.skills].join(' ').toLowerCase().includes(query.trim().toLowerCase()));
  if (sort === 'capacity') shown.sort((a, b) => b.capacity - a.capacity || a.title.localeCompare(b.title));
  const open = data.season.open;
  function move(from, to) {
    if (!open || from == null || to < 0 || to >= choices.length) return;
    setChoices((current) => {
      const next = [...current];
      next.splice(to, 0, ...next.splice(from, 1));
      return next;
    });
  }
  const result = data.result;
  const assigned = projects.get(result?.project);
  return <>
    {data.season.phase === 'published' && <section className="card bachelor-result">
      <h2>Your published result</h2>
      <p><strong>{assigned ? assigned.title : 'Unassigned'}</strong></p>
      <p>{result?.explanation ?? 'There is no submitted allocation entry for you in this season. Contact the program coordinator for next steps.'}</p>
      {result?.rank && <p>{rank(result.rank - 1)}</p>}
      <p>Published {new Date(data.season.publishedAt).toLocaleDateString()}</p>
      {assigned && <><p>Contact your supervisor to arrange your project kickoff.</p>
        {assigned.supervisor?.email && <a href={`mailto:${assigned.supervisor.email}`}>{assigned.supervisor.fullName}</a>}
        <BachelorProjectOverview project={assigned} courses={data.courses} /></>}
    </section>}
    <div className="bachelor-split">
      <section aria-label="Project catalog">
        <h2>Project catalog</h2>
        <div className="bachelor-filters">
          <label>Search projects<input className="form-input" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Title, topic, supervisor or skill" /></label>
          <label>Research topic<select value={topic} onChange={(e) => setTopic(e.target.value)} className="form-input"><option value="">All topics</option>{topics.map((item) => <option key={item}>{item}</option>)}</select></label>
          <label>Major<select className="form-input" value={major} onChange={(e) => setMajor(e.target.value)}><option value="">All majors</option><option>CS</option><option>DMET</option></select></label>
          <label>Sort by<select className="form-input" value={sort} onChange={(e) => setSort(e.target.value)}><option value="title">Title</option><option value="capacity">Highest capacity</option></select></label>
          <label><input type="checkbox" checked={eligibleOnly} onChange={(e) => setEligibleOnly(e.target.checked)} /> Eligible for me</label>
        </div>
        <div className="bachelor-project-grid">
          {shown.length ? shown.map((project) => <article key={project._id} className="card bachelor-card">
            <span className="badge badge-cloud">{project.topic}</span>
            <h3>{project.title}</h3><p>{project.supervisor?.fullName}</p><p>{project.summary}</p>
            {project.skills.length > 0 && <p>{project.skills.join(' · ')}</p>}
            <p>{project.capacity} seats · {project.eligibility.eligible ? 'Eligible' : 'Eligibility requirements unmet'}</p>
            <details><summary>View details</summary><BachelorProjectOverview project={project} courses={data.courses} /></details>
            <button type="button" className="btn-ghost" disabled={!open || busy || !project.eligibility.eligible || choices.includes(project._id) || choices.length >= 30}
              onClick={() => setChoices((current) => [...current, project._id])}>{choices.includes(project._id) ? 'Ranked' : 'Add to preferences'}</button>
          </article>) : <EmptyState title="No matching projects">Adjust your search or check back when more projects are published.</EmptyState>}
        </div>
      </section>
      <section className="card bachelor-ranking" aria-label="Ranked preferences">
        <h2>Ranked preferences</h2>
        <p>{data.preference?.submittedAt ? 'Submitted preferences on file.' : 'Preferences not submitted.'} Ranking a project does not guarantee a seat.</p>
        {data.preference?.submittedAt && (data.preference.submittedChoices ?? []).join() !== choices.join() &&
          <p role="status">Your ranking differs from your last submission. Submit again to use this order for allocation.</p>}
        <ol>{choices.map((choice, index) => <li key={choice} draggable={open && !busy}
          onDragStart={() => setDragging(index)} onDragEnd={() => setDragging(null)}
          onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); move(dragging, index); setDragging(null); }}>
          <strong>{rank(index)}</strong><p>{projects.get(choice)?.title ?? 'Unavailable project'}</p>
          {open && <div className="bachelor-actions">
            <button className="btn-ghost btn-sm" disabled={busy || index === 0} onClick={() => move(index, index - 1)}>Move up</button>
            <button className="btn-ghost btn-sm" disabled={busy || index === choices.length - 1} onClick={() => move(index, index + 1)}>Move down</button>
            <button className="btn-ghost btn-sm" disabled={busy} onClick={() => setChoices((current) => current.filter((id) => id !== choice))}>Remove</button>
          </div>}
        </li>)}</ol>
        {!choices.length && <p>Add eligible projects from the catalog to rank them here.</p>}
        {open && <div className="bachelor-actions">
          <button className="btn-ghost" disabled={busy} onClick={() => save('/preferences', { choices, submit: false }, 'Draft saved.', 'PUT')}>Save draft</button>
          <button className="btn-primary" disabled={busy || !choices.length} onClick={() => save('/preferences', { choices, submit: true }, 'Ranked preferences submitted.', 'PUT')}>Submit preferences</button>
        </div>}
      </section>
    </div>
  </>;
}
