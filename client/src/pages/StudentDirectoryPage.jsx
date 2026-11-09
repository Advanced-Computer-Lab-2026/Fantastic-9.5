import { useState } from "react";
import { useAuth } from "../hooks/useAuth.js";
import { useStudentDirectory } from "../hooks/useStudentDirectory.js";
import { useStudentDetails } from "../hooks/useStudentDetails.js";
import { useConfirm } from "../hooks/useConfirm.js";
import { AllStudentsList } from "../components/AllStudentsList.jsx";
import { BackLink } from "../components/BackLink.jsx";
import { ConfirmDialog } from "../components/ConfirmDialog.jsx";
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

export function StudentDirectoryPage({ onAssignGroup, onViewSchedule }) {
  const { user } = useAuth();
  const { confirm, dialogProps } = useConfirm();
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
  // Sections: "search" (filters with live results below) and "all" (every student, with its own
  // search box). Filters live in the hook above, so they survive switching and opening a student.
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
    if (!(await confirm({
      title: `${nextStatus ? "Activate" : "Deactivate"} this account?`,
      message: nextStatus
        ? `${selectedStudent.fullName} will be able to sign in again.`
        : `${selectedStudent.fullName} will no longer be able to sign in. Academic records are retained.`,
      confirmLabel: `${nextStatus ? "Activate" : "Deactivate"} account`, cancelLabel: "Cancel", destructive: !nextStatus,
    }))) return;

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
    : view === "all" ? `All ${isAdvisor ? "advising students" : "students"}` : directoryName;
  const pageSubtitle = selectedStudent
    ? "Academic profile, scheduling workflow, and account record."
    : view === "all" ? `Every student record you can access, searchable by ID, name or email${termLabel}.`
      : `Search and filter student records; results update as you type${termLabel}.`;

  return (
    <div className="dashboard-container student-directory-page">
      <Navbar />
      <main className="directory-main">
        {!selectedUserId && <BackLink href="#home" />}
        <header className="directory-header">
          <div>
            <span className="badge badge-mint">{roleLabel}</span>
            <h1>{pageTitle}</h1>
            <p>{pageSubtitle}</p>
          </div>
          {!selectedStudent && (
            <div className="directory-header-actions">
              {view === "search" ? <span className="directory-count">{students.length} students</span> : null}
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
            backLabel={view === "all" ? "all students" : "search results"}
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
          ) : (
            <>
              <StudentSearchFilters
                filters={filters}
                filterOptions={filterOptions}
                loading={loading}
                setFilter={setFilter}
                clearFilters={clearFilters}
                refresh={refresh}
                resultCount={students.length}
              />
              <StudentResultsTable students={students} loading={loading} onOpenStudent={openStudent} />
            </>
          )
        )}
        <ConfirmDialog {...dialogProps} />
      </main>
    </div>
  );
}
