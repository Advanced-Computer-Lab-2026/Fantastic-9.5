import { useId } from 'react';
import { FilterChips } from './FilterChips.jsx';
import { InstantSearch } from './InstantSearch.jsx';

const STATUS_OPTIONS = [
  { value: 'awaiting_decision', label: 'Awaiting decision' },
  { value: 'accepted', label: 'Accepted' },
];

// The Coordinator's #111 filters (status, Advisor, submission date) and #112 search (student ID or name, Advisor
// name or GUC email) for submitted graduation plans. The server applies them; private drafts are never listed.
// Rejected plans are private drafts again, so "Rejected" is not a status filter here.
export function SubmittedPlanFilters({ filters, onChange, advisors, summary }) {
  const statusId = useId();
  const advisorId = useId();
  const fromId = useId();
  const toId = useId();
  const set = (key) => (event) => onChange({ ...filters, [key]: event.target.value });
  const clear = (key) => () => onChange({ ...filters, [key]: '' });
  const advisorName = advisors.find((item) => item.id === filters.advisor)?.fullName ?? 'Selected Advisor';

  const chips = [
    filters.status && { key: 'status', label: STATUS_OPTIONS.find((option) => option.value === filters.status)?.label, onRemove: clear('status') },
    filters.advisor && { key: 'advisor', label: `Advisor: ${advisorName}`, onRemove: clear('advisor') },
    filters.fromDate && { key: 'from', label: `From ${filters.fromDate}`, onRemove: clear('fromDate') },
    filters.toDate && { key: 'to', label: `To ${filters.toDate}`, onRemove: clear('toDate') },
  ].filter(Boolean);

  return (
    <div className="card plan-filters">
      <InstantSearch value={filters.search} onChange={(search) => onChange({ ...filters, search })}
        label="Search by student ID, name, or Advisor name or GUC email"
        placeholder="e.g. 64-12345 or amr.talaat@guc.edu.eg" />
      <div className="plan-filters-row">
        <div className="form-group">
          <label className="form-label" htmlFor={statusId}>Status</label>
          <select id={statusId} className="form-input" value={filters.status} onChange={set('status')}>
            <option value="">All submitted</option>
            {STATUS_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        </div>
        <div className="form-group">
          <label className="form-label" htmlFor={advisorId}>Advisor</label>
          <select id={advisorId} className="form-input" value={filters.advisor} onChange={set('advisor')}>
            <option value="">All Advisors</option>
            {advisors.map((item) => <option key={item.id} value={item.id}>{item.fullName}</option>)}
          </select>
        </div>
        <div className="form-group">
          <label className="form-label" htmlFor={fromId}>Submitted from</label>
          <input id={fromId} type="date" className="form-input" value={filters.fromDate} max={filters.toDate || undefined}
            onChange={set('fromDate')} />
        </div>
        <div className="form-group">
          <label className="form-label" htmlFor={toId}>Submitted to</label>
          <input id={toId} type="date" className="form-input" value={filters.toDate} min={filters.fromDate || undefined}
            onChange={set('toDate')} />
        </div>
      </div>
      <FilterChips chips={chips} summary={summary}
        onClear={() => onChange({ ...filters, status: '', advisor: '', fromDate: '', toDate: '' })} />
    </div>
  );
}
