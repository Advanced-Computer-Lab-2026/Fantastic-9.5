import { useState } from "react";
import { useAuth } from "../hooks/useAuth.js";
import { FilterChips } from "./FilterChips.jsx";
import { FilterDrawer } from "./FilterDrawer.jsx";
import { InstantSearch } from "./InstantSearch.jsx";
import { ADVISING_REASON_LABELS } from "../utils/advisingReasons.js";
import { PENDING_REQUEST_TYPE_LABELS } from "../utils/pendingRequestTypes.js";
import "./StudentSearchFilters.css";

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

function FilterSelect({ def, value, onChange }) {
  return (
    <label className="form-group">
      <span className="form-label">{def.label}</span>
      <select className="form-input" value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="">All</option>
        {def.options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
    </label>
  );
}

// Search box, the frequent filters, an "All filters" drawer and removable chips for the active
// ones. Results update on every change and are listed right below by the page, so there is no
// separate "Show" step.
export function StudentSearchFilters({ filters, filterOptions, loading, setFilter, clearFilters, resultCount }) {
  const { user } = useAuth();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const isAdvisor = user?.role === "advisor";
  const defs = filterDefs(filterOptions).filter((def) => (isAdvisor ? !def.staff : !def.advisor));
  const active = defs.filter((def) => filters[def.key]);
  const chips = active.map((def) => ({
    key: def.key,
    label: `${def.label}: ${def.options.find((option) => option.value === filters[def.key])?.label ?? filters[def.key]}`,
    onRemove: () => setFilter(def.key, ""),
  }));
  if (filters.search) chips.unshift({ key: "search", label: `Search: ${filters.search}`, onRemove: () => setFilter("search", "") });

  const noun = resultCount === 1 ? "student matches" : "students match";
  const summary = loading ? "Searching…" : `${resultCount} ${noun}`;

  return (
    <section className="student-filters" aria-label="Search and filter students">
      <div className="student-filter-bar">
        <InstantSearch className="student-filter-search" label="Search students" placeholder="ID, name or email"
          value={filters.search} onChange={(value) => setFilter("search", value)} />
        {defs.filter((def) => def.frequent).map((def) => (
          <div className="student-filter-inline" key={def.key}>
            <FilterSelect def={def} value={filters[def.key]} onChange={(value) => setFilter(def.key, value)} />
          </div>
        ))}
        <button type="button" className="btn-ghost student-filter-open" onClick={() => setDrawerOpen(true)}
          aria-haspopup="dialog">
          All filters{active.length ? ` (${active.length})` : ""}
        </button>
      </div>

      <FilterChips chips={chips} summary={summary} onClear={clearFilters} />

      <FilterDrawer open={drawerOpen} onClose={() => setDrawerOpen(false)} onClear={clearFilters}
        activeCount={chips.length} resultLabel={`Show ${resultCount} ${resultCount === 1 ? "result" : "results"}`}>
        {defs.map((def) => (
          <FilterSelect key={def.key} def={def} value={filters[def.key]} onChange={(value) => setFilter(def.key, value)} />
        ))}
      </FilterDrawer>
    </section>
  );
}
