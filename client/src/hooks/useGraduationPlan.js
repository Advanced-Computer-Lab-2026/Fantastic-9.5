import { useEffect, useState } from 'react';
import { createGraduationPlanApi, getPlanningOptionsApi } from '../api/graduationPlansApi.js';

// Loads the planning options for one student and saves a new plan (#103).
export function useGraduationPlan(studentId) {
  const [result, setResult] = useState(null);
  const [revision, setRevision] = useState(0);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    getPlanningOptionsApi(studentId, controller.signal)
      .then((data) => { if (!controller.signal.aborted) setResult({ studentId, revision, data }); })
      .catch((error) => { if (!controller.signal.aborted) setResult({ studentId, revision, error: error.message }); });
    return () => controller.abort();
  }, [studentId, revision]);

  const current = result?.studentId === studentId && result.revision === revision;
  const refresh = () => setRevision((value) => value + 1);

  async function createPlan(terms) {
    setSaving(true); setSaveError(null); setSaved(false);
    try {
      await createGraduationPlanApi({ student: studentId, terms });
      setSaved(true);
      refresh();
      return true;
    } catch (error) {
      setSaveError({ message: error.message, details: error.details ?? [] });
      return false;
    } finally {
      setSaving(false);
    }
  }

  return { data: current ? result.data : null, error: current ? result.error : '', loading: !current,
    refresh, createPlan, saving, saveError, saved };
}
