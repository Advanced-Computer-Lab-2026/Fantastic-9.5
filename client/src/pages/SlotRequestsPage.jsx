import { useState } from 'react';
import { BackLink } from '../components/BackLink.jsx';
import { Navbar } from '../components/Navbar.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { SlotRequestDetails } from '../components/SlotRequestDetails.jsx';
import { SlotRequestFilters } from '../components/SlotRequestFilters.jsx';
import { SlotRequestList } from '../components/SlotRequestList.jsx';
import { useAuth } from '../hooks/useAuth.js';
import { useSlotChangeRequests } from '../hooks/useSlotChangeRequests.js';
import './ScheduleTemplatePage.css';

// #43 slot-change requests of advising students, #44 searched by student ID, name or course code, #45 filtered by status, Advisor, course and date,
// #46 select one to open its details. Advisors see their assigned students; Coordinators see everyone.
export function SlotRequestsPage({ onBack }) {
  const { user } = useAuth();
  const requests = useSlotChangeRequests();
  const [selectedId, setSelectedId] = useState('');
  const filtered = Boolean(requests.query) || Object.values(requests.filters).some(Boolean);

  // Back from the details returns to the same filtered results, refreshed so a decision shows up.
  const closeDetails = () => { setSelectedId(''); requests.reload(); };

  return <div className="page">
    <Navbar />
    <main className="page-main">
      {selectedId
        ? <BackLink label="results" onClick={closeDetails} />
        : <BackLink label="dashboard" onClick={onBack} />}
      <PageHeader badge={<span className="badge badge-mint">{user.role === 'coordinator' ? 'Coordinator' : 'Advisor'}</span>}
        title={<>Slot-change <span className="coral-text">requests</span></>}
        subtitle={user.role === 'coordinator'
          ? 'Requests from advising students to change a lecture, tutorial or lab group.'
          : 'Requests from your assigned advising students to change a lecture, tutorial or lab group.'} />
      {selectedId
        ? <SlotRequestDetails key={selectedId} requestId={selectedId} onResolved={closeDetails} />
        : <>
          <SlotRequestFilters filters={requests.filters} onChange={requests.setFilters}
            search={requests.search} onSearch={requests.setSearch} options={requests.options}
            total={requests.data?.total} loading={requests.loading} />
          <SlotRequestList data={requests.data} loading={requests.loading} error={requests.error} filtered={filtered}
            page={requests.page} onPage={requests.setPage} onSelect={setSelectedId} onRetry={requests.reload} />
        </>}
    </main>
  </div>;
}
