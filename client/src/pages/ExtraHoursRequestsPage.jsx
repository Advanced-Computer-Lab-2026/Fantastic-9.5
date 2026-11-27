import { useCallback, useRef, useState } from 'react';
import { BackLink } from '../components/BackLink.jsx';
import { DirectoryFilters } from '../components/DirectoryFilters.jsx';
import { EmptyState } from '../components/EmptyState.jsx';
import { ExtraHoursRequestDetails } from '../components/ExtraHoursRequestDetails.jsx';
import { LoadingState } from '../components/LoadingState.jsx';
import { Navbar } from '../components/Navbar.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { useDetailRoute } from '../hooks/useDetailRoute.js';
import { useRecordById } from '../hooks/useRecordById.js';
import { getExtraHoursRequestApi } from '../api/extraHoursApi.js';
import { EMPTY_EXTRA_HOURS_FILTERS, useExtraHoursRequestSearch } from '../hooks/useExtraHoursRequestSearch.js';
import {
  decisionBadges, decisionLabels, formatExtraHoursDate, settlementOptionLabels, settlementStatusBadge,
  settlementStatusLabels,
} from '../utils/extraHoursRequestFormat.js';
import { capitalize } from '../utils/scheduleFormat.js';

const fetchRequest = (id, signal) => getExtraHoursRequestApi(id, signal).then(({ request }) => request);
const toOptions = (labels) => Object.entries(labels).map(([value, label]) => ({ value, label }));

function Results({ data, loading, error, filtered, clear, reload, setPage, onSelect, selectedId }) {
  const focusOnReturn = useCallback((button) => { button?.focus(); }, []);
  if (loading) return <LoadingState label="Loading extra-hours requests…" rows={5} />;
  if (error) return <EmptyState title="Could not load extra-hours requests"
    action={<button type="button" className="btn-primary" onClick={reload}>Try again</button>}>{error}</EmptyState>;
  if (!data.items.length) return filtered
    ? <EmptyState title="No matching requests"
      action={<button type="button" className="btn-ghost" onClick={clear}>Clear search and filters</button>}>
      Check the student ID or change the filters.
    </EmptyState>
    : <EmptyState title="No extra-hours requests yet">Submitted requests will appear here.</EmptyState>;
  return <>
    <div className="data-table-wrap">
      <table className="data-table" aria-label="Extra-hours requests">
        <thead><tr>
          <th scope="col">Student</th><th scope="col">Term and courses</th><th scope="col">Requesting Advisor</th>
          <th scope="col">Submitted</th><th scope="col">Decision</th><th scope="col">Settlement status</th>
        </tr></thead>
        <tbody>{data.items.map((item) => <tr key={item.id} className="clickable-row" onClick={() => onSelect(item)}>
          <td data-label="Student"><button type="button" className="link-button"
            ref={selectedId === item.id ? focusOnReturn : null}
            onClick={(event) => { event.stopPropagation(); onSelect(item); }}>{item.student.fullName}</button>
            {item.student.studentId && <><br /><span className="text-muted">{item.student.studentId}</span></>}
          </td>
          <td data-label="Term and courses">
            {item.term && <><strong>{capitalize(item.term.season)} {item.term.academicYear}</strong><br /></>}
            {item.courses.join(', ')}
          </td>
          <td data-label="Requesting Advisor">{item.advisor}</td>
          <td data-label="Submitted">{formatExtraHoursDate(item.submittedAt)}</td>
          {/* #86 filters by these. Hours, cost and the settlement option live on the details page. */}
          <td data-label="Decision">
            <span className={`badge ${decisionBadges[item.decision] ?? 'badge-cloud'}`}>{decisionLabels[item.decision]}</span>
          </td>
          <td data-label="Settlement status">{item.settlementStatus
            ? <span className={`badge ${settlementStatusBadge(item.settlementStatus)}`}>{item.settlementStatus}</span>
            : <span className="text-muted">—</span>}</td>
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
  const { search, filters, advisors, data, loading, error, changeSearch, changeFilters, reload, setPage } = useExtraHoursRequestSearch();
  // A request's details open at #extraHoursRequests/<id>; the search and filters stay as they were.
  const detail = useDetailRoute('extraHoursRequests');
  const { record: selected, loading: selectedLoading, error: selectedError } = useRecordById(
    detail.id, data?.items.find((item) => item.id === detail.id), fetchRequest);
  const [returnFocusId, setReturnFocusId] = useState(null);
  const main = useRef(null);
  const defs = [
    { key: 'advisor', label: 'Requesting Advisor', frequent: true, options: advisors.map(({ id, fullName, email }) => ({
      value: id, label: email ? `${fullName} · ${email}` : fullName,
    })) },
    { key: 'decision', label: 'Coordinator decision', frequent: true, options: toOptions(decisionLabels) },
    { key: 'settlementOption', label: 'Settlement option', options: toOptions(settlementOptionLabels) },
    { key: 'settlementStatus', label: 'Settlement status', options: toOptions(settlementStatusLabels) },
  ];
  const filtered = Boolean(search.trim()) || Object.values(filters).some(Boolean);
  const summary = loading ? 'Loading requests…' : data && `${data.total} ${data.total === 1 ? 'request' : 'requests'}`;

  function setFilter(key, value) {
    setReturnFocusId(null);
    if (key === 'search') changeSearch(value);
    else changeFilters({ ...filters, [key]: value });
  }

  function clear() {
    setReturnFocusId(null);
    changeSearch('');
    changeFilters(EMPTY_EXTRA_HOURS_FILTERS);
  }

  function open(request) {
    detail.open(request.id);
    main.current.focus({ preventScroll: true });
  }

  function close() {
    setReturnFocusId(detail.id);
    detail.close();
  }

  return <div className="page">
    <Navbar />
    <main className="page-main" ref={main} tabIndex={-1}>
      {detail.id ? <BackLink label="results" onClick={close} /> : <BackLink onClick={onBack} />}
      <PageHeader title={<>Extra-hours <span className="coral-text">requests</span></>} />
      {detail.id ? (selected ? <ExtraHoursRequestDetails request={selected} />
        : selectedLoading ? <LoadingState label="Loading the request…" rows={4} />
          : <EmptyState title="Couldn't open this request"
            action={<button type="button" className="btn-primary" onClick={close}>Back to results</button>}>{selectedError}</EmptyState>) : <>
        <DirectoryFilters label="Search and filter extra-hours requests" searchLabel="Search by student ID"
          placeholder="e.g. 64-12345" defs={defs} filters={{ ...filters, search }} setFilter={setFilter}
          clearFilters={clear} summary={summary} resultCount={data?.total} />
        <Results data={data} loading={loading} error={error} filtered={filtered} clear={clear} reload={reload}
          setPage={(page) => { setReturnFocusId(null); setPage(page); }} onSelect={open} selectedId={returnFocusId} />
      </>}
    </main>
  </div>;
}
