import { useEffect, useState } from 'react';
import { getCourseSlotsApi } from '../api/advisingScheduleApi.js';

// #75 Lecture, tutorial and lab groups of one draft course. Refetches whenever the draft
// version changes so remaining capacity and clash markers stay current after each save.
export function useAdvisingCourseSlots(studentId, courseId, version) {
  const [loaded, setLoaded] = useState({ key: '', data: null, error: '' });
  const key = `${studentId}:${courseId}:${version}`;

  useEffect(() => {
    const controller = new AbortController();
    getCourseSlotsApi(studentId, courseId, controller.signal)
      .then((data) => setLoaded({ key, data, error: '' }))
      .catch((failure) => { if (!controller.signal.aborted) setLoaded({ key, data: null, error: failure.message }); });
    return () => controller.abort();
  }, [studentId, courseId, key]);

  const loading = loaded.key !== key;
  // Keep showing the previous groups while a refresh loads, so the picker does not flicker.
  return { data: loaded.data, loading: loading && !loaded.data, error: loading ? '' : loaded.error };
}
