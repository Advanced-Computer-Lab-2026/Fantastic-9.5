import { useEffect, useRef } from 'react';
import { BackLink } from '../components/BackLink.jsx';
import { MandatoryRemovalRequestDetails } from '../components/MandatoryRemovalRequestDetails.jsx';
import { MandatoryRemovalRequestTable } from '../components/MandatoryRemovalRequestTable.jsx';
import { Navbar } from '../components/Navbar.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { RequestListFilters } from '../components/RequestListFilters.jsx';
import { useDetailRoute } from '../hooks/useDetailRoute.js';
import { EMPTY_REMOVAL_REQUEST_FILTERS, useMandatoryRemovalRequests } from '../hooks/useMandatoryRemovalRequests.js';
import { REMOVAL_STATUS_LABELS } from '../utils/removalRequestFormat.js';

export function MandatoryRemovalRequestsPage({ onBack }) {
  const requests = useMandatoryRemovalRequests();
  // A request's details open at #removalRequests/<id>; the search and filters stay as they were.
  const detail = useDetailRoute('removalRequests');
  const selectedId = detail.id;
  const main = useRef(null);
  const filtered = Boolean(requests.query) || Object.values(requests.filters).some(Boolean);

  // Move focus to the page when switching between the results and a request (not on first load).
  const shownId = useRef(selectedId);
  useEffect(() => {
    if (shownId.current === selectedId) return;
    shownId.current = selectedId;
    main.current?.focus({ preventScroll: true });
  }, [selectedId]);

  function clearFilters() {
    requests.setSearch('');
    requests.setFilters(EMPTY_REMOVAL_REQUEST_FILTERS);
  }

  return <div className="page">
    <Navbar />
    <main className="page-main" ref={main} tabIndex={-1}>
      {selectedId ? <BackLink label="results" onClick={detail.close} />
        : <BackLink onClick={onBack} />}
      <PageHeader
        title={<>Mandatory-course <span className="coral-text">removals</span></>} />
      {selectedId ? <MandatoryRemovalRequestDetails key={selectedId} requestId={selectedId} /> : <>
        <RequestListFilters filters={requests.filters} onChange={requests.setFilters}
          search={requests.search} onSearch={requests.setSearch} options={requests.options}
          label="Search and filter mandatory-course removal requests" statusLabels={REMOVAL_STATUS_LABELS}
          searchPlaceholder="Student ID or email, course code, or Advisor name or email"
          total={requests.data?.total} loading={requests.loading} onClear={clearFilters} />
        <MandatoryRemovalRequestTable data={requests.data} loading={requests.loading} error={requests.error}
          filtered={filtered} page={requests.page} onPage={requests.setPage} onSelect={detail.open}
          onRetry={requests.reload} onClear={clearFilters} />
      </>}
    </main>
  </div>;
}
