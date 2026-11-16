import { BackLink } from '../components/BackLink.jsx';
import { InstantSearch } from '../components/InstantSearch.jsx';
import { MandatoryRemovalRequestTable } from '../components/MandatoryRemovalRequestTable.jsx';
import { Navbar } from '../components/Navbar.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { useMandatoryRemovalRequests } from '../hooks/useMandatoryRemovalRequests.js';

// #65 every mandatory-course removal request for the Coordinator, #66 searched by student ID,
// course code or the requesting Advisor's name or GUC email.
export function MandatoryRemovalRequestsPage({ onBack }) {
  const requests = useMandatoryRemovalRequests();
  const total = requests.data?.total;
  const summary = requests.loading || total == null ? 'Loading requests…'
    : `${total} ${total === 1 ? 'request' : 'requests'}${requests.query ? ` match “${requests.query}”` : ''}`;

  return <div className="page">
    <Navbar />
    <main className="page-main">
      <BackLink label="dashboard" onClick={onBack} />
      <PageHeader badge={<span className="badge badge-mint">Coordinator</span>}
        title={<>Mandatory-course <span className="coral-text">removals</span></>}
        subtitle="Requests from Advisors to remove a course from an advising student's mandatory list." />
      <InstantSearch className="instant-search-card" label="Search requests" value={requests.search} onChange={requests.setSearch}
        placeholder="Student ID, course code, or Advisor name or email, e.g. 64-12345, CSEN 301" summary={summary} />
      <MandatoryRemovalRequestTable data={requests.data} loading={requests.loading} error={requests.error}
        searched={Boolean(requests.query)} page={requests.page} onPage={requests.setPage} onRetry={requests.reload}
        onClearSearch={() => requests.setSearch('')} />
    </main>
  </div>;
}
