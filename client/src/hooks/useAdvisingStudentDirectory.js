import { useEffect, useState } from 'react';
import { getAdvisingStudentsApi } from '../api/advisingStudentsApi.js';

const emptyFilters = {
  search: '',
  assignedAdvisor: '',
  major: '',
  advisingReason: '',
  workflowStatus: '',
  blockingStep: '',
};

export function useAdvisingStudentDirectory() {
  const [filters, setFilters] = useState(emptyFilters);
  const [students, setStudents] = useState([]);
  const [currentTerm, setCurrentTerm] = useState(null);
  const [filterOptions, setFilterOptions] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    getAdvisingStudentsApi(filters, controller.signal)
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

  return {
    filters,
    students,
    currentTerm,
    filterOptions,
    loading,
    error,
    setFilter,
    clearFilters,
    refresh,
  };
}

