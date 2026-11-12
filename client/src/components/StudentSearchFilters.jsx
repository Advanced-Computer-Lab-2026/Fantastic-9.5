import { useAuth } from "../hooks/useAuth.js";
import { ADVISING_REASON_LABELS } from "../utils/advisingReasons.js";
import { PENDING_REQUEST_TYPE_LABELS } from "../utils/pendingRequestTypes.js";

function FilterSelect({ label, value, onChange, children }) {
  return (
    <label className="directory-filter">
      <span className="form-label">{label}</span>
      <select
        className="form-input"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        <option value="">All</option>
        {children}
      </select>
    </label>
  );
}

// Search box and filters for the student directory; "Show" moves on to the results table.
export function StudentSearchFilters({
  filters, filterOptions, loading, setFilter, clearFilters, refresh, onShowResults,
}) {
  const { user } = useAuth();
  const isAdvisor = user?.role === "advisor";

  return (
    <section
      className="card directory-filters"
      aria-label="Search and filter students"
    >
      <label className="directory-search">
        <span className="form-label">Search students</span>
        <input
          className="form-input"
          type="search"
          value={filters.search}
          onChange={(event) => setFilter("search", event.target.value)}
          placeholder="Student ID, name, or GUC email"
        />
      </label>

      <div className="directory-filter-grid">
        {!isAdvisor && <FilterSelect
          label="Student type"
          value={filters.studentType}
          onChange={(value) => setFilter("studentType", value)}
        >
          <option value="normal">Normal</option>
          <option value="advising">Advising</option>
        </FilterSelect>}
        <FilterSelect
          label="Assigned advisor"
          value={filters.assignedAdvisor}
          onChange={(value) => setFilter("assignedAdvisor", value)}
        >
          {(filterOptions.advisors ?? []).map((advisor) => (
            <option key={advisor.id} value={advisor.id}>
              {advisor.fullName}
            </option>
          ))}
        </FilterSelect>
        <FilterSelect
          label="Major"
          value={filters.major}
          onChange={(value) => setFilter("major", value)}
        >
          {(filterOptions.majors ?? []).map((major) => (
            <option key={major} value={major}>
              {major}
            </option>
          ))}
        </FilterSelect>
        {!isAdvisor && <FilterSelect
          label="Current semester"
          value={filters.currentSemester}
          onChange={(value) => setFilter("currentSemester", value)}
        >
          {(filterOptions.semesters ?? []).map((semester) => (
            <option key={semester} value={semester}>
              Semester {semester}
            </option>
          ))}
        </FilterSelect>}
        {!isAdvisor && <FilterSelect
          label="Academic standing"
          value={filters.academicStanding}
          onChange={(value) => setFilter("academicStanding", value)}
        >
          <option value="good">Good</option>
          <option value="probation">Probation</option>
        </FilterSelect>}
        {isAdvisor && <FilterSelect
          label="Advising reason"
          value={filters.advisingReason}
          onChange={(value) => setFilter("advisingReason", value)}
        >
          {Object.entries(ADVISING_REASON_LABELS).map(([reason, label]) => (
            <option key={reason} value={reason}>
              {label}
            </option>
          ))}
        </FilterSelect>}
        {isAdvisor && <FilterSelect
          label="Pending request type"
          value={filters.pendingRequestType}
          onChange={(value) => setFilter("pendingRequestType", value)}
        >
          {Object.entries(PENDING_REQUEST_TYPE_LABELS).map(([type, label]) => (
            <option key={type} value={type}>
              {label}
            </option>
          ))}
        </FilterSelect>}
        <FilterSelect
          label="Workflow status"
          value={filters.workflowStatus}
          onChange={(value) => setFilter("workflowStatus", value)}
        >
          {(filterOptions.workflowStatuses ?? []).map((status) => (
            <option key={status} value={status}>
              {status}
            </option>
          ))}
        </FilterSelect>
        {!isAdvisor && <FilterSelect
          label="Blocking step"
          value={filters.blockingStep}
          onChange={(value) => setFilter("blockingStep", value)}
        >
          {(filterOptions.blockingSteps ?? []).map((step) => (
            <option key={step} value={step}>
              {step}
            </option>
          ))}
        </FilterSelect>}
        {!isAdvisor && <FilterSelect
          label="Account status"
          value={filters.accountStatus}
          onChange={(value) => setFilter("accountStatus", value)}
        >
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
        </FilterSelect>}
      </div>

      <div className="directory-filter-actions">
        <button
          type="button"
          className="btn-ghost"
          onClick={clearFilters}
        >
          Clear filters
        </button>
        <button
          type="button"
          className="btn-quick"
          onClick={refresh}
          disabled={loading}
        >
          Refresh
        </button>
        <button
          type="button"
          className="btn-primary"
          onClick={onShowResults}
          disabled={loading}
        >
          {loading ? "Searching..." : "Show"}
        </button>
      </div>
    </section>
  );
}
