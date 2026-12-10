import { BackLink } from '../components/BackLink.jsx';
import { EmptyState } from '../components/EmptyState.jsx';
import { FilterBar } from '../components/FilterBar.jsx';
import { LoadingState } from '../components/LoadingState.jsx';
import { Navbar } from '../components/Navbar.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { CopilotRunDetails } from '../components/CopilotRunDetails.jsx';
import { useCopilotActivity } from '../hooks/useCopilotActivity.js';
import { useDetailRoute } from '../hooks/useDetailRoute.js';
import { OUTCOME_CHIPS, OUTCOME_LABELS } from '../utils/copilotFormat.js';
import '../components/CopilotPanel.css';
import './CopilotActivityPage.css';

const ROLE_LABELS = { advisor: 'Advisor', coordinator: 'Coordinator' };
const percent = (value) => (value === null || value === undefined ? '—' : `${Math.round(value * 100)}%`);
const dateTime = (value) => new Date(value).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

function Summary({ summary }) {
  return <dl className="copilot-activity-summary" aria-label="This term">
    <div><dt>Runs</dt><dd>{summary.runs}</dd></div>
    <div><dt>Applied</dt><dd>{summary.applied}{summary.runs > 0 && <span> · {percent(summary.appliedRate)}</span>}</dd></div>
    <div><dt>No valid option</dt><dd>{summary.noOptions}</dd></div>
    <div><dt>Preferences met on average</dt><dd>{percent(summary.averageMetShare)}</dd></div>
  </dl>;
}

function ActivityList({ onOpen }) {
  const activity = useCopilotActivity();
  const { data } = activity;
  const filtered = Boolean(activity.search.trim() || activity.outcome);
  const noun = data?.total === 1 ? 'run matches' : 'runs match';
  return <>
    {data?.term && <Summary summary={data.summary} />}
    <FilterBar label="Search and filter Copilot runs" summary={activity.loading ? 'Searching…' : `${data?.total ?? 0} ${noun}`}
      onClearAll={() => { activity.setSearch(''); activity.setOutcome(''); }}
      search={{ value: activity.search, onChange: activity.setSearch, label: 'Search Copilot runs', placeholder: 'Student name or ID' }}
      filters={[{ key: 'outcome', label: 'Outcome', allLabel: 'All outcomes', value: activity.outcome, onChange: activity.setOutcome,
        options: Object.entries(OUTCOME_LABELS).map(([value, label]) => ({ value, label })) }]} />
    {activity.loading && <LoadingState label="Loading Copilot activity…" />}
    {activity.error && <section className="card">
      <p className="alert-error" role="alert">{activity.error}</p>
      <button type="button" className="btn-primary" onClick={activity.reload}>Try again</button>
    </section>}
    {data && !data.term && <EmptyState title="No active term">Copilot activity appears once an academic term is active.</EmptyState>}
    {data?.term && data.items.length === 0 && <EmptyState title={filtered ? 'No matching Copilot runs' : 'No Copilot runs this term yet'}>
      {filtered ? 'Clear or adjust the search and outcome filter to see more runs.'
        : 'Runs appear here when an Advisor or Coordinator generates options in a student’s schedule builder.'}
    </EmptyState>}
    {data?.items.length > 0 && <>
      <div className="data-table-wrap">
        <table className="data-table">
          <thead><tr><th>Date</th><th>Student</th><th>Run by</th><th>Options</th><th>Outcome</th><th>Preferences met</th></tr></thead>
          <tbody>
            {data.items.map((item) => <tr key={item.id} className="clickable-row" onClick={() => onOpen(item.id)}>
              <td data-label="Date"><time dateTime={item.createdAt}>{dateTime(item.createdAt)}</time></td>
              <td data-label="Student">
                <button type="button" className="link-button" onClick={(event) => { event.stopPropagation(); onOpen(item.id); }}>
                  {item.student.fullName}
                </button><br /><span className="text-muted">{item.student.studentId ?? '—'}</span>
              </td>
              <td data-label="Run by">{item.createdBy.fullName}<br /><span className="text-muted">{ROLE_LABELS[item.createdBy.role] ?? item.createdBy.role}</span></td>
              <td data-label="Options">{item.optionCount}</td>
              <td data-label="Outcome"><span className={`journey-chip ${OUTCOME_CHIPS[item.outcome]}`}>
                {item.outcome === 'applied' ? `Option ${item.appliedOptionId} applied` : OUTCOME_LABELS[item.outcome]}
              </span></td>
              <td data-label="Preferences met">{percent(item.metShare)}</td>
            </tr>)}
          </tbody>
        </table>
      </div>
      {data.pages > 1 && <nav className="activity-pager" aria-label="Copilot activity pages">
        <button type="button" className="btn-ghost btn-sm" disabled={activity.page <= 1} onClick={() => activity.setPage(activity.page - 1)}>Previous</button>
        <span className="text-muted">Page {data.page} of {data.pages} · {data.total} runs</span>
        <button type="button" className="btn-ghost btn-sm" disabled={activity.page >= data.pages} onClick={() => activity.setPage(activity.page + 1)}>Next</button>
      </nav>}
    </>}
  </>;
}

// C7: how Schedule Copilot is used this term. #copilotActivity lists runs; #copilotActivity/<runId> opens one.
export function CopilotActivityPage({ onBack }) {
  const detail = useDetailRoute('copilotActivity');
  return <div className="page copilot-activity-page"><Navbar /><main className="page-main">
    {detail.id ? <CopilotRunDetails key={detail.id} runId={detail.id} onBack={detail.close} /> : <>
      <BackLink onClick={onBack} />
      <PageHeader title="Copilot activity" subtitle="Schedule Copilot runs in the current term: outcomes and how well options met students’ preferences." />
      <ActivityList onOpen={detail.open} />
    </>}
  </main></div>;
}
