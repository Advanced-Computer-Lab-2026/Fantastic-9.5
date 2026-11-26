import { FilterBar } from './FilterBar.jsx';

const STATUS_OPTIONS = [
  { value: 'awaiting_decision', label: 'Awaiting decision' },
  { value: 'accepted', label: 'Accepted' },
  { value: 'rejected', label: 'Returned to me', advisorOnly: true },
];

// #111 filters (status, Advisor, submission date) and #112 search (student ID or name, Advisor name or GUC email) for
// submitted graduation plans. The server applies them; private drafts are never part of the list.
export function SubmittedPlanFilters({ filters, onChange, advisors, isCoordinator, summary }) {
  const set = (key) => (value) => onChange({ ...filters, [key]: value });
  const statuses = STATUS_OPTIONS.filter((option) => isCoordinator ? !option.advisorOnly : true)
    .map(({ value, label }) => ({ value, label }));

  const defs = [
    { key: 'status', label: 'Status', allLabel: isCoordinator ? 'All submitted' : 'Any status', value: filters.status,
      onChange: set('status'), options: statuses },
    ...(isCoordinator ? [{ key: 'advisor', label: 'Advisor', allLabel: 'Any advisor', value: filters.advisor, onChange: set('advisor'),
      searchable: true, options: advisors.map((item) => ({ value: item.id, label: item.fullName, description: item.email })) }] : []),
    { key: 'submitted', label: 'Submitted', type: 'dateRange', from: filters.fromDate, to: filters.toDate,
      onChange: ({ from, to }) => onChange({ ...filters, fromDate: from, toDate: to }) },
  ];

  return <FilterBar label="Search and filter submitted plans" filters={defs} summary={summary}
    onClearAll={() => onChange({ ...filters, search: '', status: '', advisor: '', fromDate: '', toDate: '' })}
    search={{ value: filters.search, onChange: set('search'),
      label: isCoordinator ? 'Search by student ID, name, or Advisor name or GUC email' : 'Search by student ID or name',
      placeholder: isCoordinator ? 'Student ID, name or advisor' : 'Student ID or name' }} />;
}
