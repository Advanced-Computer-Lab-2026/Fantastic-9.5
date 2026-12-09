import { BackLink } from '../components/BackLink.jsx';
import { Navbar } from '../components/Navbar.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { EmptyState } from '../components/EmptyState.jsx';
import { LoadingState } from '../components/LoadingState.jsx';
import { BachelorStudentWorkspace } from '../components/BachelorStudentWorkspace.jsx';
import { BachelorSupervisorWorkspace } from '../components/BachelorSupervisorWorkspace.jsx';
import { BachelorCoordinatorWorkspace, BachelorSeasonSetup } from '../components/BachelorCoordinatorWorkspace.jsx';
import { useBachelorWorkspace } from '../hooks/useBachelorWorkspace.js';
import { useAuth } from '../hooks/useAuth.js';
import './BachelorProjectsPage.css';

export function BachelorProjectsPage({ seasonId = '' }) {
  const { user } = useAuth();
  const { data, loading, error, feedback, save, reload } = useBachelorWorkspace(seasonId);
  const shared = { data, save, busy: feedback.busy };
  return <div className="page"><Navbar /><main className="page-main">
    <BackLink {...(seasonId && { href: '#bachelorProjects', label: 'bachelor project seasons' })} />
    <PageHeader title="Bachelor projects" />
    {feedback.message && <p className="alert-success" role="status">{feedback.message}</p>}
    {(error || feedback.error) && <div role="alert" className="alert-error">{error || feedback.error}
      {error && <button className="btn-ghost" onClick={reload}>Try again</button>}
    </div>}
    {loading && <LoadingState label="Loading bachelor projects…" rows={4} />}
    {data && !seasonId && <section className="bachelor-stack">
      {data.setup && <BachelorSeasonSetup setup={data.setup} save={save} busy={feedback.busy} />}
      <h2>Seasons</h2>
      {data.seasons.length ? <div className="bachelor-project-grid">{data.seasons.map((season) => <article className="card bachelor-card" key={season._id}>
        <h3><a href={`#bachelorProjects/${season._id}`}>{season.term.season} {season.term.academicYear}</a></h3>
        <p>Preference deadline {new Date(season.deadline).toLocaleString()}</p>
        <span className="badge badge-cloud">{season.phase}</span>
      </article>)}</div> : <EmptyState title="No bachelor project seasons">Available seasons will appear here.</EmptyState>}
    </section>}
    {data && seasonId && <section className="bachelor-stack">
      <div className="card">
        <h2>{data.season.termSeason} {data.season.academicYear}</h2>
        <p><strong>Preference deadline</strong> · {new Date(data.season.deadline).toLocaleString()}</p>
        <p>{data.season.open ? 'Accepting preferences' : data.season.phase === 'published' ? 'Assignments published' : 'Preferences closed'}</p>
      </div>
      {user.role === 'student' && <BachelorStudentWorkspace {...shared} />}
      {user.role === 'coordinator' && <BachelorCoordinatorWorkspace {...shared} />}
      {data.supervisor && <BachelorSupervisorWorkspace {...shared} user={user} />}
    </section>}
  </main></div>;
}
