import { useState, useEffect, useCallback } from 'react';
import * as extraHoursApi from '../api/extraHoursApi.js';

export function useExtraHours(studentId, termId = '') {
  const [requests, setRequests] = useState([]);
  const [eligibility, setEligibility] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!studentId) return undefined;
    let isMounted = true;
    Promise.all([
      extraHoursApi.getExtraHoursRequestsApi(studentId),
      extraHoursApi.getExtraHoursOptionsApi(studentId, termId).catch(() => null),
    ])
      .then(([reqList, elig]) => {
        if (isMounted) {
          setRequests(reqList);
          setEligibility(elig);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (isMounted) {
          setError(err.message || 'Failed to load extra credit hours details.');
          setLoading(false);
        }
      });

    return () => { isMounted = false; };
  }, [studentId, termId, reloadKey]);

  const reload = useCallback(() => {
    setLoading(true);
    setReloadKey((prev) => prev + 1);
  }, []);

  const requestExtraHours = async (courseIds) => {
    try {
      setError(null);
      await extraHoursApi.requestExtraHoursApi(studentId, { termId, courseIds });
      reload();
    } catch (err) {
      setError(err.message || 'Failed to submit extra hours request.');
      throw err;
    }
  };

  const decideRequest = async (requestId, decision, decisionNote) => {
    try {
      setError(null);
      await extraHoursApi.decideExtraHoursRequestApi(requestId, { decision, decisionNote });
      reload();
    } catch (err) {
      setError(err.message || 'Failed to decide extra hours request.');
      throw err;
    }
  };

  const cancelRequest = async (requestId, reason) => {
    try {
      setError(null);
      await extraHoursApi.cancelApprovedExtraHoursRequestApi(requestId, { reason });
      reload();
    } catch (err) {
      setError(err.message || 'Failed to cancel extra hours request.');
      throw err;
    }
  };

  return {
    requests,
    eligibility,
    loading,
    error,
    reload,
    requestExtraHours,
    decideRequest,
    cancelRequest,
  };
}
