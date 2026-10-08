import { useEffect, useState } from 'react';
import { getMyScheduleApi, getStudentScheduleApi } from '../api/schedulesApi.js';

// Flattens resolved courses into one calendar meeting per session.
function toMeetings(courses) {
  return courses.flatMap((course) => course.groups.flatMap((group) => group.sessions.map((session, index) => ({
    ...session, code: course.code, name: course.name, type: group.type, groupNumber: group.groupNumber,
    key: `${course.offering}-${group.type}-${index}`,
  }))));
}

// Loads the signed-in student's schedule, or a given student's schedule for staff.
export function useStudentSchedule(studentId) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const load = studentId ? getStudentScheduleApi(studentId, controller.signal) : getMyScheduleApi(controller.signal);
    load.then((result) => {
      if (!controller.signal.aborted) { setData(result); setError(''); }
    }).catch((requestError) => {
      if (!controller.signal.aborted) setError(requestError.message);
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [studentId, refreshKey]);

  function refresh() {
    setLoading(true); setError(''); setRefreshKey((key) => key + 1);
  }
  return { data, meetings: data?.schedule ? toMeetings(data.schedule.courses) : [], loading, error, refresh };
}
