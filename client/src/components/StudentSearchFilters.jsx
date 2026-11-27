import { DirectoryFilters } from "./DirectoryFilters.jsx";
import { useAuth } from "../hooks/useAuth.js";
import { ADVISING_REASON_LABELS } from "../utils/advisingReasons.js";
import { PENDING_REQUEST_TYPE_LABELS } from "../utils/pendingRequestTypes.js";

const pair = (value) => ({ value, label: value });
const fromLabels = (labels) => Object.entries(labels).map(([value, label]) => ({ value, label }));

// Every directory filter, in display order. `staff` filters are hidden from advisors and
// `advisor` filters from everyone else. `frequent` ones also sit in the toolbar; the rest live
// in the "All filters" drawer (nothing is removed, just disclosed progressively).
function filterDefs(filterOptions) {
  return [
    { key: "studentType", label: "Student type", staff: true, frequent: true,
      options: [{ value: "normal", label: "Normal" }, { value: "advising", label: "Advising" }] },
    { key: "advisingReason", label: "Advising reason", advisor: true, frequent: true, options: fromLabels(ADVISING_REASON_LABELS) },
    { key: "workflowStatus", label: "Workflow status", frequent: true, options: (filterOptions.workflowStatuses ?? []).map(pair) },
    { key: "assignedAdvisor", label: "Assigned advisor",
      options: (filterOptions.advisors ?? []).map((advisor) => ({ value: advisor.id, label: advisor.fullName })) },
    { key: "major", label: "Major", options: (filterOptions.majors ?? []).map(pair) },
    { key: "currentSemester", label: "Current semester", staff: true,
      options: (filterOptions.semesters ?? []).map((semester) => ({ value: String(semester), label: `Semester ${semester}` })) },
    { key: "academicStanding", label: "Academic standing", staff: true,
      options: [{ value: "good", label: "Good" }, { value: "probation", label: "Probation" }] },
    { key: "pendingRequestType", label: "Pending request type", advisor: true, options: fromLabels(PENDING_REQUEST_TYPE_LABELS) },
    { key: "blockingStep", label: "Blocking step", staff: true, options: (filterOptions.blockingSteps ?? []).map(pair) },
    { key: "accountStatus", label: "Account status", staff: true,
      options: [{ value: "active", label: "Active" }, { value: "inactive", label: "Inactive" }] },
  ];
}

export function StudentSearchFilters({ filters, filterOptions, loading, setFilter, clearFilters, resultCount }) {
  const { user } = useAuth();
  const isAdvisor = user?.role === "advisor";
  const defs = filterDefs(filterOptions).filter((def) => (isAdvisor ? !def.staff : !def.advisor));
  const noun = resultCount === 1 ? "student matches" : "students match";
  const summary = loading ? "Searching…" : `${resultCount} ${noun}`;

  return <DirectoryFilters label="Search and filter students" searchLabel="Search students" placeholder="ID, name or email"
    defs={defs} filters={filters} setFilter={setFilter} clearFilters={clearFilters} summary={summary} resultCount={resultCount} />;
}
