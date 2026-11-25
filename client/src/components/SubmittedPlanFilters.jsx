import { useId } from 'react';
import { FilterChips } from './FilterChips.jsx';
import { InstantSearch } from './InstantSearch.jsx';

const STATUS_OPTIONS = [
  { value: 'awaiting_decision', label: 'Awaiting decision' },
  { value: 'accepted', label: 'Accepted' },
  { value: 'rejected', label: 'Returned to me', advisorOnly: true },
];

// #111 filters (status, Advisor, submission date) and #112 search (student ID, Advisor name or GUC email) for
// submitted graduation plans. The server applies them; private drafts are never part of the list.
export function SubmittedPlanFilters({ filters, onChange, advisors, isCoordinator, summary }) {
  const statusId = useId();
  const advisorId = useId();
  const fromId = useId();
  const toId = useId();
  const set = (key) => (event) => onChange({ ...filters, [key]: event.target.value });
  const clear = (key) => () => onChange({ ...filters, [key]: '' });
  const statuses = STATUS_OPTIONS.filter((option) => isCoordinator ? !option.advisorOnly : true);
  const advisorName = advisors.find((item) => item.id === filters.advisor)?.fullName ?? 'Selected Advisor';

  const chips = [
    filters.status && { key: 'status', label: statuses.find((option) => option.value === filters.status)?.label, onRemove: clear('status') },
    filters.advisor && { key: 'advisor', label: `Advisor: ${advisorName}`, onRemove: clear('advisor') },
    filters.submittedFrom && { key: 'from', label: `From ${filters.submittedFrom}`, onRemove: clear('submittedFrom') },
    filters.submittedTo && { key: 'to', label: `To ${filters.submittedTo}`, onRemove: clear('submittedTo') },
  ].filter(Boolean);

  return (
    <div className="card plan-filters">
      <InstantSearch value={filters.q} onChange={(q) => onChange({ ...filters, q })}
        label={isCoordinator ? 'Search by student ID, Advisor name or GUC email' : 'Search by student ID'}
        placeholder={isCoordinator ? 'e.g. 64-12345 or amr.talaat@guc.edu.eg' : 'e.g. 64-12345'} />
      <div className="plan-filters-row">
        <div className="form-group">
          <label className="form-label" htmlFor={statusId}>Status</label>
          <select id={statusId} className="form-input" value={filters.status} onChange={set('status')}>
            <option value="">{isCoordinator ? 'All submitted' : 'All'}</option>
            {statuses.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        </div>
        {isCoordinator && (
          <div className="form-group">
            <label className="form-label" htmlFor={advisorId}>Advisor</label>
            <select id={advisorId} className="form-input" value={filters.advisor} onChange={set('advisor')}>
              <option value="">All Advisors</option>
              {advisors.map((item) => <option key={item.id} value={item.id}>{item.fullName}</option>)}
            </select>
          </div>
        )}
        <div className="form-group">
          <label className="form-label" htmlFor={fromId}>Submitted from</label>
          <input id={fromId} type="date" className="form-input" value={filters.submittedFrom} max={filters.submittedTo || undefined}
            onChange={set('submittedFrom')} />
        </div>
        <div className="form-group">
          <label className="form-label" htmlFor={toId}>Submitted to</label>
          <input id={toId} type="date" className="form-input" value={filters.submittedTo} min={filters.submittedFrom || undefined}
            onChange={set('submittedTo')} />
        </div>
      </div>
      <FilterChips chips={chips} summary={summary}
        onClear={() => onChange({ ...filters, status: '', advisor: '', submittedFrom: '', submittedTo: '' })} />
    </div>
  );
}
