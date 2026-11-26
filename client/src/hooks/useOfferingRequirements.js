import { useEffect, useState } from 'react';
import { getCourseRequirementsApi } from '../api/courseOfferingsApi.js';

// The server's contact-hour rules also apply when restoring a deleted group type.
export function useOfferingRequirements(courseId) {
  const [result, setResult] = useState(null);
  const [version, setVersion] = useState(0);
  const key = `${courseId}:${version}`;
  useEffect(() => {
    if (!courseId) return undefined;
    let active = true;
    getCourseRequirementsApi(courseId)
      .then(data => { if (active) setResult({ key, data }); })
      .catch(error => { if (active) setResult({ key, error: error.message }); });
    return () => { active = false; };
  }, [courseId, key]);
  const current = result?.key === key ? result : null;
  return { data: current?.data, error: current?.error, loading: Boolean(courseId && !current),
    reload: () => setVersion(value => value + 1) };
}
