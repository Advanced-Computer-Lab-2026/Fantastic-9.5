import { useCallback, useEffect, useState } from 'react';
import {
  addEligibleCourseApi, assignCourseSlotsApi, createAdvisingDraftApi, getAdvisingDraftApi,
  removeCourseSlotApi, removeDraftCourseApi, selectMandatoryCoursesApi,
} from '../api/advisingScheduleApi.js';

// The advising draft for one student plus every edit action (#62-#63, #71-#78).
// Each action resolves to true on success so callers can close dialogs or reset forms.
export function useAdvisingScheduleDraft(studentId) {
  const [reloadKey, setReloadKey] = useState(0);
  const [loaded, setLoaded] = useState({ key: '', data: null, error: '' });
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState({ error: '', notice: '' });
  const key = `${studentId}:${reloadKey}`;
  const loading = loaded.key !== key;

  useEffect(() => {
    const controller = new AbortController();
    getAdvisingDraftApi(studentId, controller.signal)
      .then((data) => setLoaded({ key, data, error: '' }))
      .catch((failure) => { if (!controller.signal.aborted) setLoaded({ key, data: null, error: failure.message }); });
    return () => controller.abort();
  }, [studentId, key]);

  const reload = useCallback(() => { setFeedback({ error: '', notice: '' }); setReloadKey((value) => value + 1); }, []);
  const data = loaded.data;
  const version = data?.schedule?.version;

  async function act(action, successMessage) {
    setSaving(true); setFeedback({ error: '', notice: '' });
    try {
      const next = await action();
      setLoaded((current) => ({ ...current, data: next }));
      setFeedback({ error: '', notice: successMessage });
      return true;
    } catch (failure) {
      setFeedback({ error: failure.message, notice: '' });
      return false;
    } finally { setSaving(false); }
  }

  return {
    data, loading, saving, reload,
    error: feedback.error || loaded.error,
    notice: feedback.notice,
    start: () => act(() => createAdvisingDraftApi(studentId), 'Draft opened. Your changes are saved as you edit.'),
    selectMandatory: (ids) => act(() => selectMandatoryCoursesApi(studentId, ids, version), 'Mandatory course selection saved.'),
    addCourse: (id) => act(() => addEligibleCourseApi(studentId, id, version), 'Course added to the draft.'),
    removeCourse: (course) => act(() => removeDraftCourseApi(studentId, course.courseId, version),
      `${course.code} removed from the draft. Its group seats were released.`),
    assignSlots: (course, slots) => act(() => assignCourseSlotsApi(studentId, course.courseId, slots, version),
      `${course.code} groups saved.`),
    removeSlot: (course, type) => act(() => removeCourseSlotApi(studentId, course.courseId, type, version),
      `${course.code} ${type} group removed. Its seat was released.`),
  };
}
