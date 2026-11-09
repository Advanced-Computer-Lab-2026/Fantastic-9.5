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
