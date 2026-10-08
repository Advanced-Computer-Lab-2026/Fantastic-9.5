import { useEffect, useState } from "react";
import { useAuth } from "../hooks/useAuth.js";
import { useStudentDirectory } from "../hooks/useStudentDirectory.js";
import { getStudentDetailsApi } from "../api/studentsApi.js";
import { Navbar } from "../components/Navbar.jsx";
import { StudentDetailsPanel } from "./StudentDetailsPanel.jsx";
import "./StudentDirectoryPage.css";

function formatDate(value) {
  if (!value) return "Not recorded";
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? "Not recorded" : date.toLocaleString();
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

export function StudentDirectoryPage({ onCreateTemplate, onManageTemplates, onAssignGroup }) {
  const { user } = useAuth();
  const {
    filters,
    students,
    currentTerm,
    filterOptions,
    loading,
    error,
    updatingUserId,
    setFilter,
    clearFilters,
    refresh,
    updateAccountStatus,
  } = useStudentDirectory();
  const [selectedUserId, setSelectedUserId] = useState("");
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (!selectedUserId) return undefined;
    let cancelled = false;
    getStudentDetailsApi(selectedUserId)
      .then((student) => {
        if (!cancelled) {
          setSelectedStudent(student);
          setDetailError("");
        }
      })
      .catch((requestError) => {
        if (!cancelled) setDetailError(requestError.message);
      })
      .finally(() => {
        if (!cancelled) setDetailLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedUserId]);

  function openStudent(userId) {
    setSelectedUserId(userId);
    setSelectedStudent(null);
    setDetailLoading(true);
    setDetailError("");
    setNotice("");
  }

  function closeStudent() {
    setSelectedUserId("");
    setSelectedStudent(null);
    setDetailError("");
    setNotice("");
  }

  async function toggleAccountStatus() {
    const nextStatus = !selectedStudent.isActive;
    const action = nextStatus ? "activate" : "deactivate";
    if (
      !window.confirm(
        `Are you sure you want to ${action} ${selectedStudent.fullName}'s account?`,
      )
    )
      return;

    try {
      const result = await updateAccountStatus(
        selectedStudent.userId,
        nextStatus,
      );
      setSelectedStudent((current) => ({
        ...current,
        isActive: result.isActive,
        lastUpdatedAt: result.updatedAt,
      }));
      setNotice(
        `${selectedStudent.fullName}'s account is now ${nextStatus ? "active" : "inactive"}.`,
      );
    } catch {
      setNotice("");
    }
  }

  const isAdmin = user?.role === "admin";
  const roleLabel = isAdmin ? "Administrator" : "Coordinator";

  return (
    <div className="dashboard-container student-directory-page">
      <Navbar />
      <main className="directory-main">
        <header className="directory-header">
          <div>
            <span className="badge badge-mint">{roleLabel}</span>
            <h1>{selectedStudent ? "Student details" : "Student directory"}</h1>
            <p>
              {selectedStudent
                ? "Academic profile, scheduling workflow, and account record."
                : `Review student records${currentTerm ? ` · ${currentTerm.season} ${currentTerm.academicYear}` : ""}.`}
            </p>
          </div>
          {!selectedStudent && (
            <div className="directory-header-actions">
              <span className="directory-count">{students.length} students</span>
              {user?.role === 'coordinator' && (
                <>
                  <button className="btn-ghost" type="button" onClick={onManageTemplates}>Schedule templates</button>
                  <button className="btn-primary" type="button" onClick={onCreateTemplate}>Create schedule template</button>
                </>
              )}
              {user?.role === 'admin' && (
                <>
                  <a className="btn-ghost" href="#terms">Terms</a>
                  <a className="btn-primary" href="#catalogue">Course catalogue</a>
                </>
              )}
            </div>
          )}
        </header>

        {error && (
          <p className="alert-error" role="alert">
            {error}
          </p>
        )}
        {notice && (
          <p className="alert-success" role="status">
            {notice}
          </p>
        )}

        {selectedUserId ? (
          <StudentDetailsPanel
            student={selectedStudent}
            loading={detailLoading}
            error={detailError}
            isAdmin={isAdmin}
            updating={updatingUserId === selectedUserId}
            onBack={closeStudent}
            onToggleAccount={toggleAccountStatus}
            onAssignGroup={() => onAssignGroup(selectedUserId)}
          />
        ) : (
          <>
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
                <FilterSelect
                  label="Student type"
                  value={filters.studentType}
                  onChange={(value) => setFilter("studentType", value)}
                >
                  <option value="normal">Normal</option>
                  <option value="advising">Advising</option>
                </FilterSelect>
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
                <FilterSelect
                  label="Current semester"
                  value={filters.currentSemester}
                  onChange={(value) => setFilter("currentSemester", value)}
                >
                  {(filterOptions.semesters ?? []).map((semester) => (
                    <option key={semester} value={semester}>
                      Semester {semester}
                    </option>
                  ))}
                </FilterSelect>
                <FilterSelect
                  label="Academic standing"
                  value={filters.academicStanding}
                  onChange={(value) => setFilter("academicStanding", value)}
                >
                  <option value="good">Good</option>
                  <option value="probation">Probation</option>
                </FilterSelect>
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
                <FilterSelect
                  label="Blocking step"
                  value={filters.blockingStep}
                  onChange={(value) => setFilter("blockingStep", value)}
                >
                  {(filterOptions.blockingSteps ?? []).map((step) => (
                    <option key={step} value={step}>
                      {step}
                    </option>
                  ))}
                </FilterSelect>
                <FilterSelect
                  label="Account status"
                  value={filters.accountStatus}
                  onChange={(value) => setFilter("accountStatus", value)}
                >
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </FilterSelect>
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
              </div>
            </section>

            <section
              className="card directory-results"
              aria-label="Student search results"
            >
              <div className="directory-results-heading">
                <h2>Students</h2>
                {loading && (
                  <span className="student-muted" aria-live="polite">
                    Updating results...
                  </span>
                )}
              </div>
              {students.length === 0 && !loading ? (
                <div className="directory-empty">
                  No students match these search and filter criteria.
                </div>
              ) : (
                <div className="directory-table-scroll">
                  <table className="directory-table">
                    <thead>
                      <tr>
                        <th>Student</th>
                        <th>Student ID</th>
                        <th>Type</th>
                        <th>Major / semester</th>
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
                            <button
                              type="button"
                              className="directory-student-link"
                              onClick={() => openStudent(student.userId)}
                            >
                              {student.fullName}
                            </button>
                            <span className="directory-email">
                              {student.email}
                            </span>
                          </td>
                          <td>{student.studentId}</td>
                          <td>
                            {student.studentType === "normal"
                              ? "Normal"
                              : "Advising"}
                          </td>
                          <td>
                            {student.major} · Sem {student.currentSemester}
                          </td>
                          <td>{student.assignedAdvisor?.fullName ?? "—"}</td>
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
          </>
        )}
      </main>
    </div>
  );
}
