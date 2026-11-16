import { FilterChips } from './FilterChips.jsx';
import { InstantSearch } from './InstantSearch.jsx';
import { EMPTY_SLOT_REQUEST_FILTERS } from '../hooks/useSlotChangeRequests.js';
import { SLOT_REQUEST_STATUS_LABELS, formatDay } from '../utils/slotRequestFormat.js';
import './SlotRequests.css';

// #44 search by student ID, student name or course code; #45 filter by status, Advisor, course and
// submission date. Every control applies at once; `options` (advisors and courses that have requests)
// come with the list response.
export function SlotRequestFilters({ filters, onChange, search, onSearch, options, total, loading }) {
  const setFilter = (name, value) => onChange({ ...filters, [name]: value });
  const advisorName = options?.advisors.find((advisor) => advisor.id === filters.advisor)?.fullName ?? 'Selected advisor';
  const course = options?.courses.find((item) => item.id === filters.course);

  const chips = [];
  if (search.trim()) chips.push({ key: 'search', label: `Search: ${search.trim()}`, onRemove: () => onSearch('') });
  if (filters.status) chips.push({ key: 'status', label: `Status: ${SLOT_REQUEST_STATUS_LABELS[filters.status]}`, onRemove: () => setFilter('status', '') });
  if (filters.advisor) chips.push({ key: 'advisor', label: `Advisor: ${advisorName}`, onRemove: () => setFilter('advisor', '') });
  if (filters.course) chips.push({ key: 'course', label: `Course: ${course?.code ?? 'Selected course'}`, onRemove: () => setFilter('course', '') });
  if (filters.from) chips.push({ key: 'from', label: `From: ${formatDay(filters.from)}`, onRemove: () => setFilter('from', '') });
  if (filters.to) chips.push({ key: 'to', label: `To: ${formatDay(filters.to)}`, onRemove: () => setFilter('to', '') });
  const summary = loading || total == null ? 'Loading requests…' : `${total} ${total === 1 ? 'request matches' : 'requests match'}`;

  return <section className="slot-request-filters" aria-label="Search and filter slot-change requests">
    <InstantSearch className="slot-request-search" label="Search requests" value={search} onChange={onSearch}
      placeholder="Student ID, student name or course code, e.g. 64-12345 or CSEN 301" />
    <div className="slot-request-filter-bar">
      <label className="form-group">
        <span className="form-label">Status</span>
        <select className="form-input" value={filters.status} onChange={(event) => setFilter('status', event.target.value)}>
          <option value="">All statuses</option>
          {Object.entries(SLOT_REQUEST_STATUS_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      <label className="form-group">
        <span className="form-label">Advisor</span>
        <select className="form-input" value={filters.advisor} onChange={(event) => setFilter('advisor', event.target.value)}>
          <option value="">All advisors</option>
          {options?.advisors.map((advisor) => <option key={advisor.id} value={advisor.id}>{advisor.fullName}</option>)}
        </select>
      </label>
      <label className="form-group">
        <span className="form-label">Course</span>
        <select className="form-input" value={filters.course} onChange={(event) => setFilter('course', event.target.value)}>
          <option value="">All courses</option>
          {options?.courses.map((item) => <option key={item.id} value={item.id}>{item.code} · {item.name}</option>)}
        </select>
      </label>
      <label className="form-group">
        <span className="form-label">Submitted from</span>
        <input className="form-input" type="date" value={filters.from} max={filters.to || undefined}
          onChange={(event) => setFilter('from', event.target.value)} />
      </label>
      <label className="form-group">
        <span className="form-label">Submitted to</span>
        <input className="form-input" type="date" value={filters.to} min={filters.from || undefined}
          onChange={(event) => setFilter('to', event.target.value)} />
      </label>
    </div>
    <FilterChips chips={chips} summary={summary} onClear={() => { onSearch(''); onChange(EMPTY_SLOT_REQUEST_FILTERS); }} />
  </section>;
}
