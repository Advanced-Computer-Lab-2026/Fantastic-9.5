import { useAuth } from '../hooks/useAuth.js';
import { useAdvisingStudentDirectory } from '../hooks/useAdvisingStudentDirectory.js';
import { Navbar } from '../components/Navbar.jsx';
import './StudentDirectoryPage.css';

const ADVISING_REASON_LABELS = {
  probation: 'Probation',
  failedOrUnattended: 'Failed / Unattended',
  transfer: 'Transfer',
  undeclaredMajor: 'Undeclared Major',
};

function formatDate(value) {
  if (!value) return 'Not recorded';
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? 'Not recorded' : date.toLocaleString();
}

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

export function AdvisingStudentDirectoryPage({ onSelectStudent, onBack }) {
  const { user } = useAuth();
  const {
    filters,
    students,
    currentTerm,
    filterOptions,
    loading,
    error,
    setFilter,
    clearFilters,
    refresh,
  } = useAdvisingStudentDirectory();

  const isMyAssignedSelected = user?.role === 'advisor' && filters.assignedAdvisor === user?.id;

  return (
    <div className="dashboard-container student-directory-page">
      <Navbar />
      <main className="directory-main">
        {onBack && (
          <button type="button" className="btn-ghost student-back-button" onClick={onBack}>
            <span aria-hidden="true">←</span> Back to dashboard
          </button>
        )}

        <header className="directory-header">
          <div>
            <span className="badge badge-mint">{user?.role === 'coordinator' ? 'Coordinator' : 'Advisor'}</span>
            <h1>Advising student directory</h1>
            <p>
              {`Review advising student records and status${
                currentTerm ? ` · ${currentTerm.season} ${currentTerm.academicYear}` : ''
              }.`}
            </p>
          </div>
          <div className="directory-header-actions">
            <span className="directory-count">{students.length} advising students</span>
          </div>
        </header>

        {error && (
          <p className="alert-error" role="alert">
            {error}
          </p>
        )}

        <section className="card directory-filters" aria-label="Search and filter advising students">
          <label className="directory-search">
            <span className="form-label">Search advising students</span>
            <input
              className="form-input"
              type="search"
              value={filters.search}
              onChange={(event) => setFilter('search', event.target.value)}
              placeholder="Student ID (e.g. 64-12345), name, or GUC email"
            />
          </label>

          <div className="directory-filter-grid">
            <FilterSelect
              label="Advisor"
              value={filters.assignedAdvisor}
              onChange={(value) => setFilter('assignedAdvisor', value)}
            >
              {user?.role === 'advisor' && (
                <option value={user.id}>
                  My assigned students ({user.fullName})
                </option>
              )}
              {(filterOptions.advisors ?? [])
                .filter((advisor) => advisor.id !== user?.id)
                .map((advisor) => (
                  <option key={advisor.id} value={advisor.id}>
                    {advisor.fullName}
                  </option>
                ))}
            </FilterSelect>

            <FilterSelect
              label="Major"
              value={filters.major}
              onChange={(value) => setFilter('major', value)}
            >
              {(filterOptions.majors ?? []).map((major) => (
                <option key={major} value={major}>
                  {major}
                </option>
              ))}
            </FilterSelect>

            <FilterSelect
              label="Advising reason"
              value={filters.advisingReason}
              onChange={(value) => setFilter('advisingReason', value)}
            >
              {(filterOptions.advisingReasons ?? []).map((reason) => (
                <option key={reason} value={reason}>
                  {ADVISING_REASON_LABELS[reason] || reason}
                </option>
              ))}
            </FilterSelect>

            <FilterSelect
              label="Workflow status"
              value={filters.workflowStatus}
              onChange={(value) => setFilter('workflowStatus', value)}
            >
              {(filterOptions.workflowStatuses ?? []).map((status) => (
                <option key={status} value={status}>
                  {status}
                </option>
              ))}
            </FilterSelect>

            <FilterSelect
              label="Blocking step"
              value={filters.blockingStep}
              onChange={(value) => setFilter('blockingStep', value)}
            >
              {(filterOptions.blockingSteps ?? []).map((step) => (
                <option key={step} value={step}>
                  {step}
                </option>
              ))}
            </FilterSelect>
          </div>

          <div className="directory-filter-actions">
            {user?.role === 'advisor' && !isMyAssignedSelected && (
              <button
                type="button"
                className="btn-ghost"
                onClick={() => setFilter('assignedAdvisor', user.id)}
              >
                My assigned students
              </button>
            )}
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
          </div>
        </section>

        <section className="card directory-results" aria-label="Advising student search results">
          <div className="directory-results-heading">
            <h2>Advising Students</h2>
            {loading && (
              <span className="student-muted" aria-live="polite">
                Updating results...
              </span>
            )}
          </div>
          {students.length === 0 && !loading ? (
            <div className="directory-empty">
              No advising students match these search and filter criteria.
            </div>
          ) : (
            <div className="directory-table-scroll">
              <table className="directory-table">
                <thead>
                  <tr>
                    <th>Student</th>
                    <th>Student ID</th>
                    <th>Major</th>
                    <th>Advising reason</th>
                    <th>Advisor</th>
                    <th>Workflow</th>
                    <th>Blocking step</th>
                    <th>Last update</th>
                  </tr>
                </thead>
                <tbody>
                  {students.map((student) => (
                    <tr key={student.userId}>
                      <td>
                        {onSelectStudent ? (
                          <button
                            type="button"
                            className="directory-student-link"
                            onClick={() => onSelectStudent(student.userId)}
                          >
                            {student.fullName}
                          </button>
                        ) : (
                          <span className="directory-student-name" style={{ fontWeight: 600 }}>
                            {student.fullName}
                          </span>
                        )}
                        <span className="directory-email">
                          {student.email}
                        </span>
                      </td>
                      <td>{student.studentId}</td>
                      <td>
                        {student.major} · Sem {student.currentSemester}
                      </td>
                      <td>
                        <span className="badge badge-butter">
                          {ADVISING_REASON_LABELS[student.advisingReason] || student.advisingReason || '—'}
                        </span>
                      </td>
                      <td>{student.assignedAdvisor?.fullName ?? '—'}</td>
                      <td>
                        <span className="badge badge-cloud">
                          {student.workflowStatus}
                        </span>
                      </td>
                      <td>{student.blockingStep}</td>
                      <td>{formatDate(student.lastUpdatedAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
