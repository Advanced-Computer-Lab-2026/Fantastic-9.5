import { useEffect, useState } from 'react';
import { getCoursesApi } from '../api/coursesApi.js';
import { createOfferingApi, listInstructorSuggestionsApi } from '../api/courseOfferingsApi.js';

function useOptions(load) {
  const [version, setVersion] = useState(0);
  const [result, setResult] = useState(null);
  useEffect(() => {
    let active = true;
    load().then(data => { if (active) setResult({ version, data }); })
      .catch(error => { if (active) setResult({ version, error: error.message }); });
    return () => { active = false; };
  }, [load, version]);
  const current = result?.version === version ? result : null;
  return { ...current, loading: !current, retry: () => setVersion(value => value + 1) };
}

async function loadCatalogue() {
  const items = [];
  for (let page = 1, pages = 1; page <= pages; page += 1) {
    const data = await getCoursesApi({ page, limit: 100 });
    items.push(...data.items);
    pages = data.pages;
  }
  return items;
}

export function useOfferingCreateData() {
  return { catalogue: useOptions(loadCatalogue), create: createOfferingApi };
}

export function useInstructorSuggestions() {
  return useOptions(listInstructorSuggestionsApi);
}
