import { useState } from "react";
import { useAuth } from "../hooks/useAuth.js";
import { useStudentDirectory } from "../hooks/useStudentDirectory.js";
import { useStudentDetails } from "../hooks/useStudentDetails.js";
import { useConfirm } from "../hooks/useConfirm.js";
import { BackLink } from "../components/BackLink.jsx";
import { ConfirmDialog } from "../components/ConfirmDialog.jsx";
import { Navbar } from "../components/Navbar.jsx";
import { PageHeader } from "../components/PageHeader.jsx";
import { StudentResultsTable } from "../components/StudentResultsTable.jsx";
import { StudentSearchFilters } from "../components/StudentSearchFilters.jsx";
import { StudentDetailsPanel } from "./StudentDetailsPanel.jsx";
import "./StudentDirectoryPage.css";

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

  const hasActiveFilters = Object.values(filters).some(Boolean);
  const isAdmin = user?.role === "admin";
  const isAdvisor = user?.role === 'advisor';
  const roleLabel = isAdmin ? "Administrator" : isAdvisor ? 'Advisor' : "Coordinator";

  const termLabel = currentTerm ? ` · ${currentTerm.season} ${currentTerm.academicYear}` : "";
  const directoryName = isAdvisor ? "Advising students" : "Student directory";
  const pageTitle = selectedStudent ? "Student details" : directoryName;
  const pageSubtitle = selectedStudent
    ? "Academic profile, scheduling workflow, and account record."
    : `Search and filter student records; results update as you type${termLabel}.`;

  return (
    <div className="page student-directory-page">
      <Navbar />
      <main className="page-main directory-main">
        {!selectedUserId && <BackLink href="#home" />}
        <PageHeader badge={<span className="badge badge-mint">{roleLabel}</span>} title={pageTitle} subtitle={pageSubtitle} />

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
            backLabel="search results"
            onBack={closeStudent}
            onToggleAccount={toggleAccountStatus}
            onAssignGroup={() => onAssignGroup(selectedUserId)}
            onViewSchedule={() => onViewSchedule(selectedUserId)}
            onRefresh={refreshDetails}
            onScheduleChanged={() => { refreshDetails({ background: true }); refresh(); }}
            onAdvisorAssigned={(result) => {
              setNotice(`${result.assignedAdvisor.fullName} is now assigned to ${selectedStudent.fullName}. The student’s records and advisor history have been kept.`);
              refreshDetails();
              refresh();
            }}
          />
        ) : (
          <>
            <StudentSearchFilters
              filters={filters}
              filterOptions={filterOptions}
              loading={loading}
              setFilter={setFilter}
              clearFilters={clearFilters}
              resultCount={students.length}
            />
            <StudentResultsTable students={students} loading={loading} onOpenStudent={openStudent}
              onRefresh={refresh} onClear={clearFilters} filtered={hasActiveFilters} failed={Boolean(error)} />
          </>
        )}
        <ConfirmDialog {...dialogProps} />
      </main>
    </div>
  );
}
