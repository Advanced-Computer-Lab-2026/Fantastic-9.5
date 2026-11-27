import { FilterBar } from './FilterBar.jsx';

const STATUS_OPTIONS = [
  { value: 'awaiting_decision', label: 'Awaiting decision' },
  { value: 'accepted', label: 'Accepted' },
];

// The Coordinator's #111 filters (status, Advisor, submission date) and #112 search (student ID or name, Advisor
// name or GUC email) for submitted graduation plans. The server applies them; private drafts are never listed.
// Rejected plans are private drafts again, so "Rejected" is not a status filter here.
export function SubmittedPlanFilters({ filters, onChange, advisors, summary }) {
  const set = (key) => (value) => onChange({ ...filters, [key]: value });

  const defs = [
    { key: 'status', label: 'Status', allLabel: 'All submitted', value: filters.status,
      onChange: set('status'), options: STATUS_OPTIONS },
    { key: 'advisor', label: 'Advisor', allLabel: 'Any advisor', value: filters.advisor, onChange: set('advisor'),
      searchable: true, options: advisors.map((item) => ({ value: item.id, label: item.fullName, description: item.email })) },
    { key: 'submitted', label: 'Submitted', type: 'dateRange', from: filters.fromDate, to: filters.toDate,
      onChange: ({ from, to }) => onChange({ ...filters, fromDate: from, toDate: to }) },
  ];

  return <FilterBar label="Search and filter submitted plans" filters={defs} summary={summary}
    onClearAll={() => onChange({ ...filters, search: '', status: '', advisor: '', fromDate: '', toDate: '' })}
    search={{ value: filters.search, onChange: set('search'),
      label: 'Search by student ID, name, or Advisor name or GUC email',
      placeholder: 'Student ID, name or advisor' }} />;
}
