import { useEffect, useState } from 'react';
import { getMandatoryCoursesApi } from '../api/advisingStudentsApi.js';

export function useMandatoryCourses(studentId) {
  const [result, setResult] = useState(null);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let active = true;
    getMandatoryCoursesApi(studentId)
      .then((data) => { if (active) setResult({ studentId, revision, data }); })
      .catch((error) => { if (active) setResult({ studentId, revision, error: error.message }); });
    return () => { active = false; };
  }, [studentId, revision]);
  const current = result?.studentId === studentId && result.revision === revision;
  return { courses: current ? result.data?.mandatoryCourses ?? [] : [], error: current ? result.error : '',
    loading: !current, refresh: () => setRevision((value) => value + 1) };
}
