import { FilterChips } from './FilterChips.jsx';
import { InstantSearch } from './InstantSearch.jsx';
import './RequestListFilters.css';

const formatDay = (value) => new Date(`${value}T00:00:00`).toLocaleDateString();

export function RequestListFilters({ filters, onChange, search, onSearch, options, statusLabels, label, searchPlaceholder, total, loading, onClear }) {
  const setFilter = (name, value) => onChange({ ...filters, [name]: value });
  const advisorName = options?.advisors.find((advisor) => advisor.id === filters.advisor)?.fullName ?? 'Selected advisor';
  const course = options?.courses?.find((item) => item.id === filters.course);

  const chips = [];
  if (search.trim()) chips.push({ key: 'search', label: `Search: ${search.trim()}`, onRemove: () => onSearch('') });
  if (filters.status) chips.push({ key: 'status', label: `Status: ${statusLabels[filters.status]}`, onRemove: () => setFilter('status', '') });
  if (filters.advisor) chips.push({ key: 'advisor', label: `Advisor: ${advisorName}`, onRemove: () => setFilter('advisor', '') });
  if (filters.course) chips.push({ key: 'course', label: `Course: ${course?.code ?? 'Selected course'}`, onRemove: () => setFilter('course', '') });
  if (filters.from) chips.push({ key: 'from', label: `From: ${formatDay(filters.from)}`, onRemove: () => setFilter('from', '') });
  if (filters.to) chips.push({ key: 'to', label: `To: ${formatDay(filters.to)}`, onRemove: () => setFilter('to', '') });
  const summary = loading ? 'Loading requests…' : total == null ? '' : `${total} ${total === 1 ? 'request matches' : 'requests match'}`;

  return <section className="request-list-filters" aria-label={label}>
    <InstantSearch className="request-list-search" label="Search requests" value={search} onChange={onSearch}
      placeholder={searchPlaceholder} />
    <div className="request-list-filter-bar">
      <label className="form-group">
        <span className="form-label">Status</span>
        <select className="form-input" value={filters.status} onChange={(event) => setFilter('status', event.target.value)}>
          <option value="">All statuses</option>
          {Object.entries(statusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      <label className="form-group">
        <span className="form-label">Advisor</span>
        <select className="form-input" value={filters.advisor} onChange={(event) => setFilter('advisor', event.target.value)}>
          <option value="">All advisors</option>
          {options?.advisors.map((advisor) => <option key={advisor.id} value={advisor.id}>
            {advisor.fullName}{advisor.email ? ` · ${advisor.email}` : ''}
          </option>)}
        </select>
      </label>
      {'course' in filters && <label className="form-group">
        <span className="form-label">Course</span>
        <select className="form-input" value={filters.course} onChange={(event) => setFilter('course', event.target.value)}>
          <option value="">All courses</option>
          {options?.courses?.map((item) => <option key={item.id} value={item.id}>{item.code} · {item.name}</option>)}
        </select>
      </label>}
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
    <FilterChips chips={chips} summary={summary} onClear={onClear} />
  </section>;
}
