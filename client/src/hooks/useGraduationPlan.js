import { useEffect, useState } from 'react';
import {
  createGraduationPlanApi, deleteGraduationPlanApi, getPlanningOptionsApi, submitGraduationPlanApi, updateGraduationPlanApi,
} from '../api/graduationPlansApi.js';

// Loads the planning options for one student, creates a plan (#103), updates (#104), deletes (#105)
// or submits (#107) my draft.
export function useGraduationPlan(studentId) {
  const [result, setResult] = useState(null);
  const [revision, setRevision] = useState(0);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(null);
  const [saved, setSaved] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    getPlanningOptionsApi(studentId, controller.signal)
      .then((data) => { if (!controller.signal.aborted) setResult({ studentId, revision, data }); })
      .catch((error) => { if (!controller.signal.aborted) setResult({ studentId, revision, error: error.message }); });
    return () => controller.abort();
  }, [studentId, revision]);

  const current = result?.studentId === studentId && result.revision === revision;
  const data = current ? result.data : null;
  const refresh = () => { setSaveError(null); setRevision((value) => value + 1); };

  // Saves the builder's terms: updates my existing draft, otherwise creates a new plan.
  async function savePlan(terms) {
    setSaving(true); setSaveError(null); setSaved('');
    try {
      if (data?.plan) {
        await updateGraduationPlanApi(data.plan.id, { terms, expectedVersion: data.plan.version });
        setSaved('updated');
      } else {
        await createGraduationPlanApi({ student: studentId, terms });
        setSaved('created');
      }
      setRevision((value) => value + 1);
      return true;
    } catch (error) {
      setSaveError({ message: error.message, details: error.details ?? [], status: error.status });
      return false;
    } finally {
      setSaving(false);
    }
  }

  // Runs one action on my saved plan and reloads the options on success.
  async function runPlanAction(call, outcome) {
    setSaving(true); setSaveError(null); setSaved('');
    try {
      await call(data.plan.id, data.plan.version);
      setSaved(outcome);
      setRevision((value) => value + 1);
      return true;
    } catch (error) {
      setSaveError({ message: error.message, details: error.details ?? [], status: error.status });
      return false;
    } finally {
      setSaving(false);
    }
  }

  const deletePlan = () => runPlanAction(deleteGraduationPlanApi, 'deleted');
  const submitPlan = () => runPlanAction(submitGraduationPlanApi, 'submitted');

  return { data, error: current ? result.error : '', loading: !current,
    refresh, savePlan, deletePlan, submitPlan, saving, saveError, saved, clearFeedback: () => { setSaveError(null); setSaved(''); } };
}
