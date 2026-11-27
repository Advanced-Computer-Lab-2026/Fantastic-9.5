import { EmptyState } from './EmptyState.jsx';
import { SelectableList } from './SelectableList.jsx';
import { componentLabel, formatDateTime, SLOT_REQUEST_STATUS_BADGES, SLOT_REQUEST_STATUS_LABELS } from '../utils/slotRequestFormat.js';

// #43 the requests of the current page; selecting a row opens its details (#46).
export function SlotRequestList({ data, loading, error, filtered, page, onPage, onSelect, onRetry }) {
  const items = (data?.items ?? []).map((request) => ({ ...request, _id: request.id }));
  const empty = filtered
    ? <EmptyState title="No matching requests">No slot-change requests match the current search and filters. Check the student ID or course code, or clear them to see more.</EmptyState>
    : <EmptyState title="No slot-change requests yet">Requests appear here when an advising student asks to change a lecture, tutorial or lab group.</EmptyState>;
  return <>
    <SelectableList items={items} loading={loading} error={error} onRetry={onRetry} onSelect={onSelect}
      emptyMessage={empty} renderItem={(request) => <>
        <span className="slot-request-row-main">
          <strong>{request.student.fullName}</strong>
          <span className="text-muted">{request.student.studentId}</span>
        </span>
        <span className="slot-request-row-course">
          <strong>{request.course.code}</strong>
          <span className="text-muted">{componentLabel(request)}</span>
        </span>
        <span className="slot-request-row-advisor text-muted">{request.advisor?.fullName ?? 'No advisor'}</span>
        <span className="text-muted">{formatDateTime(request.submittedAt)}</span>
        <span className={`badge ${SLOT_REQUEST_STATUS_BADGES[request.status]}`}>{SLOT_REQUEST_STATUS_LABELS[request.status]}</span>
      </>} />
    {data && data.pages > 1 && <nav className="slot-request-pager" aria-label="Slot-change request pages">
      <button type="button" className="btn-ghost btn-sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>Previous</button>
      <span className="text-muted">Page {data.page} of {data.pages} · {data.total} requests</span>
      <button type="button" className="btn-ghost btn-sm" disabled={page >= data.pages} onClick={() => onPage(page + 1)}>Next</button>
    </nav>}
  </>;
}
