import { BackLink } from '../components/BackLink.jsx';
import { Navbar } from '../components/Navbar.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { RequestListFilters } from '../components/RequestListFilters.jsx';
import { SlotRequestDetails } from '../components/SlotRequestDetails.jsx';
import { SlotRequestList } from '../components/SlotRequestList.jsx';
import { useDetailRoute } from '../hooks/useDetailRoute.js';
import { EMPTY_SLOT_REQUEST_FILTERS, useSlotChangeRequests } from '../hooks/useSlotChangeRequests.js';
import { SLOT_REQUEST_STATUS_LABELS } from '../utils/slotRequestFormat.js';
import './ScheduleTemplatePage.css';
import '../components/SlotRequests.css';

// #43 slot-change requests of advising students, #44 searched by student ID, name or course code, #45 filtered by status, Advisor, course and date,
// #46 select one to open its details. Advisors see their assigned students; Coordinators see everyone.
export function SlotRequestsPage({ onBack }) {
  const requests = useSlotChangeRequests();
  // A request's details open at #slotRequests/<id>; the search and filters stay as they were.
  const detail = useDetailRoute('slotRequests');
  const selectedId = detail.id;
  const filtered = Boolean(requests.query) || Object.values(requests.filters).some(Boolean);

  // Back from the details returns to the same filtered results, refreshed so a decision shows up.
  const closeDetails = () => { detail.close(); requests.reload(); };

  return <div className="page">
    <Navbar />
    <main className="page-main">
      {selectedId
        ? <BackLink label="results" onClick={closeDetails} />
        : <BackLink onClick={onBack} />}
      <PageHeader
        title={<>Slot-change <span className="coral-text">requests</span></>} />
      {selectedId
        ? <SlotRequestDetails key={selectedId} requestId={selectedId} onResolved={closeDetails} />
        : <>
          <RequestListFilters filters={requests.filters} onChange={requests.setFilters}
            search={requests.search} onSearch={requests.setSearch} options={requests.options}
            label="Search and filter slot-change requests" statusLabels={SLOT_REQUEST_STATUS_LABELS}
            searchPlaceholder="Student ID, student name or course code, e.g. 64-12345 or CSEN 301"
            total={requests.data?.total} loading={requests.loading}
            onClear={() => { requests.setSearch(''); requests.setFilters(EMPTY_SLOT_REQUEST_FILTERS); }} />
          <SlotRequestList data={requests.data} loading={requests.loading} error={requests.error} filtered={filtered}
            page={requests.page} onPage={requests.setPage} onSelect={detail.open} onRetry={requests.reload} />
        </>}
    </main>
  </div>;
}
