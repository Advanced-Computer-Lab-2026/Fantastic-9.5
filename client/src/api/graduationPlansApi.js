async function request(endpoint, options = {}) {
  const response = await fetch(endpoint, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });

  let json;
  try {
    const text = await response.text();
    json = text ? JSON.parse(text) : {};
  } catch {
    throw new Error(`Server returned an invalid response (HTTP ${response.status}). Please check server logs.`);
  }

  if (!response.ok || json.ok === false) {
    const error = new Error(json?.error?.message || `Request failed with status ${response.status}.`);
    error.status = response.status;
    error.details = json?.error?.details ?? [];
    throw error;
  }
  return json.data;
}

// #103: remaining courses, upcoming terms with credit-hour limits, and my own draft plan.
export function getPlanningOptionsApi(studentId, signal) {
  return request(`/api/graduation-plans/students/${encodeURIComponent(studentId)}/options`, { signal, cache: 'no-store' });
}

export function createGraduationPlanApi(plan) {
  return request('/api/graduation-plans', { method: 'POST', body: JSON.stringify(plan) });
}

// #104: replace the terms of my own draft plan; expectedVersion guards against stale tabs.
export function updateGraduationPlanApi(planId, plan) {
  return request(`/api/graduation-plans/${encodeURIComponent(planId)}`, { method: 'PUT', body: JSON.stringify(plan) });
}

// #105: delete my own draft plan at the version I am looking at.
export function deleteGraduationPlanApi(planId, expectedVersion) {
  const query = new URLSearchParams({ expectedVersion: String(expectedVersion) });
  return request(`/api/graduation-plans/${encodeURIComponent(planId)}?${query}`, { method: 'DELETE' });
}

// #107: submit my complete draft; it becomes read-only while awaiting the Coordinator's decision.
export function submitGraduationPlanApi(planId, expectedVersion) {
  return request(`/api/graduation-plans/${encodeURIComponent(planId)}/submit`, {
    method: 'POST', body: JSON.stringify({ expectedVersion }),
  });
}

// #113: the Coordinator's decision on a submitted plan.
export function decidePlanApi(planId, decision) {
  return request(`/api/graduation-plans/${encodeURIComponent(planId)}/decision`,
    { method: 'PATCH', body: JSON.stringify(decision) });
}

// #110: submitted plans with their status (Advisor: the ones I submitted, Coordinator: all), narrowed by
// #111 filters { status, advisor, fromDate, toDate } and #112 search text. Empty values are left out.
export function getSubmittedPlansApi(filters = {}, signal) {
  const query = new URLSearchParams();
  for (const key of ['search', 'status', 'advisor', 'fromDate', 'toDate']) {
    if (filters[key]) query.set(key, filters[key]);
  }
  const suffix = query.toString() ? `?${query}` : '';
  return request(`/api/graduation-plans/submitted${suffix}`, { signal, cache: 'no-store' });
}

// #111: Advisors who have submitted plans, for the Coordinator's Advisor filter.
export function getPlanAdvisorsApi(signal) {
  return request('/api/graduation-plans/submitted/advisors', { signal, cache: 'no-store' });
}

// #103 "Suggest plan": the server places the remaining required courses around my placed electives. Nothing is saved.
export function suggestGraduationPlanApi(studentId, terms) {
  return request(`/api/graduation-plans/students/${encodeURIComponent(studentId)}/suggestion`, {
    method: 'POST', body: JSON.stringify({ terms }),
  });
}

// #114: my own accepted graduation plan (null until the Coordinator accepts one).
export function getMyGraduationPlanApi(signal) {
  return request('/api/graduation-plans/mine', { signal, cache: 'no-store' });
}
