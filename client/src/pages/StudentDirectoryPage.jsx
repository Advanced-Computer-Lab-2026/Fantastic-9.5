import { useState } from "react";
import { useAuth } from "../hooks/useAuth.js";
import { useStudentDirectory } from "../hooks/useStudentDirectory.js";
import { useStudentDetails } from "../hooks/useStudentDetails.js";
import { AllStudentsList } from "../components/AllStudentsList.jsx";
import { BackLink } from "../components/BackLink.jsx";
import { Navbar } from "../components/Navbar.jsx";
import { SectionTabs } from "../components/SectionTabs.jsx";
import { StudentResultsTable } from "../components/StudentResultsTable.jsx";
import { StudentSearchFilters } from "../components/StudentSearchFilters.jsx";
import { StudentDetailsPanel } from "./StudentDetailsPanel.jsx";
import "./StudentDirectoryPage.css";

const DIRECTORY_TABS = [
  { id: "search", label: "Search students" },
  { id: "all", label: "All students" },
];

export function StudentDirectoryPage({ onCreateTemplate, onManageTemplates, onAssignGroup, onViewSchedule }) {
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
  const { selectedUserId, student: selectedStudent, loading: detailLoading, error: detailError,
    open, close, refresh: refreshDetails, setStudent: setSelectedStudent } = useStudentDetails();
  const [notice, setNotice] = useState("");
  // Sections: "search" (filters) -> "results" (table), and "all" (unfiltered list) as its own
  // tab. Filters live in the hook above, so they survive switching and opening a student.
  const [view, setView] = useState("search");

  function openStudent(userId) {
    open(userId);
    setNotice("");
  }

  function closeStudent() {
    close();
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
  const isAdvisor = user?.role === 'advisor';
  const roleLabel = isAdmin ? "Administrator" : isAdvisor ? 'Advisor' : "Coordinator";

  const termLabel = currentTerm ? ` · ${currentTerm.season} ${currentTerm.academicYear}` : "";
  const directoryName = isAdvisor ? "Advising students" : "Student directory";
  const pageTitle = selectedStudent ? "Student details"
    : view === "results" ? `${directoryName} results`
      : view === "all" ? `All ${isAdvisor ? "advising students" : "students"}` : directoryName;
  const pageSubtitle = selectedStudent
    ? "Academic profile, scheduling workflow, and account record."
    : view === "all" ? `Every student record you can access, without filters${termLabel}.`
    : view === "results"
      ? `${students.length} ${students.length === 1 ? "student matches" : "students match"} your search${termLabel}.`
      : `Search and filter student records${termLabel}.`;

  return (
    <div className="dashboard-container student-directory-page">
      <Navbar />
      <main className="directory-main">
        {!selectedUserId && view !== "results" && <BackLink href="#home" />}
        <header className="directory-header">
          <div>
            <span className="badge badge-mint">{roleLabel}</span>
            <h1>{pageTitle}</h1>
            <p>{pageSubtitle}</p>
          </div>
          {!selectedStudent && (
            <div className="directory-header-actions">
              {view === "search" || view === "results" ? <span className="directory-count">{students.length} students</span> : null}
              {view === "search" && user?.role === 'coordinator' && (
                <>
                  <a href="#advisors" className="btn-ghost directory-page-link">Manage advisors</a>
                  <button className="btn-ghost" type="button" onClick={onManageTemplates}>Schedule templates</button>
                  <button className="btn-primary" type="button" onClick={onCreateTemplate}>Create schedule template</button>
                </>
              )}
            </div>
          )}
        </header>

        {!selectedUserId && (
          <SectionTabs label="Student directory sections" tabs={DIRECTORY_TABS}
            active={view === "all" ? "all" : "search"} onChange={setView} />
        )}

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
            backLabel={view === "all" ? "all students" : "results"}
            onBack={closeStudent}
            onToggleAccount={toggleAccountStatus}
            onAssignGroup={() => onAssignGroup(selectedUserId)}
            onViewSchedule={() => onViewSchedule(selectedUserId)}
            onRefresh={refreshDetails}
            onAdvisorAssigned={(result) => {
              setNotice(`${result.assignedAdvisor.fullName} is now assigned to ${selectedStudent.fullName}. The student’s records and advisor history have been kept.`);
              refreshDetails();
              refresh();
            }}
          />
        ) : (
          view === "all" ? (
            <AllStudentsList onOpenStudent={openStudent} />
          ) : view === "results" ? (
            <>
              <BackLink label="search" onClick={() => setView("search")} />
              <StudentResultsTable students={students} loading={loading} onOpenStudent={openStudent} />
            </>
          ) : (
            <StudentSearchFilters
              filters={filters}
              filterOptions={filterOptions}
              loading={loading}
              setFilter={setFilter}
              clearFilters={clearFilters}
              refresh={refresh}
              onShowResults={() => setView("results")}
            />
          )
        )}
      </main>
    </div>
  );
}
