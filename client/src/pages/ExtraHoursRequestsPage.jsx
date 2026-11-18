import { BackLink } from '../components/BackLink.jsx';
import { EmptyState } from '../components/EmptyState.jsx';
import { InstantSearch } from '../components/InstantSearch.jsx';
import { LoadingState } from '../components/LoadingState.jsx';
import { Navbar } from '../components/Navbar.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { useExtraHoursRequestSearch } from '../hooks/useExtraHoursRequestSearch.js';
import { capitalize } from '../utils/scheduleFormat.js';

const money = new Intl.NumberFormat(undefined, { style: 'currency', currency: 'EGP' });
const date = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });

function Results({ data, loading, error, searched, clear, reload, setPage }) {
  if (loading) return <LoadingState label="Loading extra-hours requests…" rows={5} />;
  if (error) return <EmptyState title="Could not load extra-hours requests"
    action={<button type="button" className="btn-primary" onClick={reload}>Try again</button>}>{error}</EmptyState>;
  if (!data.items.length) return searched
    ? <EmptyState title="No matching requests"
      action={<button type="button" className="btn-ghost" onClick={clear}>Clear search</button>}>
      Check the student ID and try again.
    </EmptyState>
    : <EmptyState title="No extra-hours requests yet">Submitted requests will appear here.</EmptyState>;
  return <>
    <div className="data-table-wrap">
      <table className="data-table" aria-label="Extra-hours requests">
        <thead><tr>
          <th scope="col">Student</th><th scope="col">Term and courses</th><th scope="col">Requesting Advisor</th>
          <th scope="col">Hours and cost</th><th scope="col">Submitted</th><th scope="col">Status</th>
        </tr></thead>
        <tbody>{data.items.map((item) => <tr key={item.id}>
          <td data-label="Student"><strong>{item.student.fullName}</strong>
            {item.student.studentId && <><br /><span className="text-muted">{item.student.studentId}</span></>}
          </td>
          <td data-label="Term and courses">
            {item.term && <><strong>{capitalize(item.term.season)} {item.term.academicYear}</strong><br /></>}
            {item.courses.join(', ')}
          </td>
          <td data-label="Requesting Advisor">{item.advisor}</td>
          <td data-label="Hours and cost">{item.totalHours} h · {money.format(item.totalAmount / 100)}</td>
          <td data-label="Submitted">{date.format(new Date(item.submittedAt))}</td>
          <td data-label="Status">{item.status}</td>
        </tr>)}</tbody>
      </table>
    </div>
    {data.pages > 1 && <div className="pagination">
      <button type="button" className="btn-ghost" disabled={data.page <= 1} onClick={() => setPage(data.page - 1)}>Previous</button>
      <span>Page {data.page} of {data.pages}</span>
      <button type="button" className="btn-ghost" disabled={data.page >= data.pages} onClick={() => setPage(data.page + 1)}>Next</button>
    </div>}
  </>;
}

export function ExtraHoursRequestsPage({ onBack }) {
  const { search, query, data, loading, error, changeSearch, reload, setPage } = useExtraHoursRequestSearch();
  const summary = loading ? 'Loading requests…' : data && `${data.total} ${data.total === 1 ? 'request' : 'requests'}`;
  return <div className="page">
    <Navbar />
    <main className="page-main">
      <BackLink label="dashboard" onClick={onBack} />
      <PageHeader title={<>Extra-hours <span className="coral-text">requests</span></>} />
      <InstantSearch className="instant-search-card" label="Search by student ID" placeholder="e.g. 64-12345"
        value={search} onChange={changeSearch} summary={summary} />
      <Results data={data} loading={loading} error={error} searched={Boolean(query)}
        clear={() => changeSearch('')} reload={reload} setPage={setPage} />
    </main>
  </div>;
}
