import { useRef, useState } from 'react';
import { BackLink } from '../components/BackLink.jsx';
import { MandatoryRemovalRequestDetails } from '../components/MandatoryRemovalRequestDetails.jsx';
import { MandatoryRemovalRequestTable } from '../components/MandatoryRemovalRequestTable.jsx';
import { Navbar } from '../components/Navbar.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { RequestListFilters } from '../components/RequestListFilters.jsx';
import { EMPTY_REMOVAL_REQUEST_FILTERS, useMandatoryRemovalRequests } from '../hooks/useMandatoryRemovalRequests.js';
import { REMOVAL_STATUS_LABELS } from '../utils/removalRequestFormat.js';

export function MandatoryRemovalRequestsPage({ onBack }) {
  const requests = useMandatoryRemovalRequests();
  const [selectedId, setSelectedId] = useState(null);
  const main = useRef(null);
  const filtered = Boolean(requests.query) || Object.values(requests.filters).some(Boolean);

  function selectRequest(id) {
    setSelectedId(id);
    main.current.focus();
  }

  function clearFilters() {
    requests.setSearch('');
    requests.setFilters(EMPTY_REMOVAL_REQUEST_FILTERS);
  }

  return <div className="page">
    <Navbar />
    <main className="page-main" ref={main} tabIndex={-1}>
      {selectedId ? <BackLink label="results" onClick={() => selectRequest(null)} />
        : <BackLink label="dashboard" onClick={onBack} />}
      <PageHeader badge={<span className="badge badge-mint">Coordinator</span>}
        title={<>Mandatory-course <span className="coral-text">removals</span></>}
        subtitle="Requests from Advisors to remove a course from an advising student's mandatory list." />
      {selectedId ? <MandatoryRemovalRequestDetails key={selectedId} requestId={selectedId} /> : <>
        <RequestListFilters filters={requests.filters} onChange={requests.setFilters}
          search={requests.search} onSearch={requests.setSearch} options={requests.options}
          label="Search and filter mandatory-course removal requests" statusLabels={REMOVAL_STATUS_LABELS}
          searchPlaceholder="Student ID, course code, or Advisor name or email"
          total={requests.data?.total} loading={requests.loading} onClear={clearFilters} />
        <MandatoryRemovalRequestTable data={requests.data} loading={requests.loading} error={requests.error}
          filtered={filtered} page={requests.page} onPage={requests.setPage} onSelect={selectRequest}
          onRetry={requests.reload} onClear={clearFilters} />
      </>}
    </main>
  </div>;
}
