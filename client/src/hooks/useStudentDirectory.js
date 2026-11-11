import { useEffect, useState } from 'react';
import { getStudentsApi, setStudentAccountStatusApi } from '../api/studentsApi.js';

const emptyFilters = {
  search: '',
  studentType: '',
  assignedAdvisor: '',
  major: '',
  currentSemester: '',
  academicStanding: '',
  advisingReason: '',
  pendingRequestType: '',
  workflowStatus: '',
  blockingStep: '',
  accountStatus: '',
};

export function useStudentDirectory() {
  const [filters, setFilters] = useState(emptyFilters);
  const [students, setStudents] = useState([]);
  const [currentTerm, setCurrentTerm] = useState(null);
  const [filterOptions, setFilterOptions] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);
  const [updatingUserId, setUpdatingUserId] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    getStudentsApi(filters, controller.signal)
      .then((result) => {
        setStudents(result.students);
        setCurrentTerm(result.currentTerm);
        setFilterOptions(result.filterOptions ?? {});
        setError('');
      })
      .catch((requestError) => {
        if (requestError.name !== 'AbortError') setError(requestError.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [filters, refreshKey]);

  function setFilter(name, value) {
    setLoading(true);
    setError('');
    setFilters((current) => ({ ...current, [name]: value }));
  }

  function clearFilters() {
    setLoading(true);
    setError('');
    setFilters({ ...emptyFilters });
  }

  function refresh() {
    setLoading(true);
    setError('');
    setRefreshKey((key) => key + 1);
  }

  async function updateAccountStatus(userId, isActive) {
    setUpdatingUserId(userId);
    setError('');
    try {
      const result = await setStudentAccountStatusApi(userId, isActive);
      setStudents((current) => current.map((student) => (
        student.userId === userId
          ? { ...student, isActive: result.isActive, lastUpdatedAt: result.updatedAt }
          : student
      )));
      return result;
    } catch (requestError) {
      setError(requestError.message);
      throw requestError;
    } finally {
      setUpdatingUserId('');
    }
  }

  return {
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
  };
}