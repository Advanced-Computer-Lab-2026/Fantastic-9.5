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

// #108: whether an exit exam can be requested for this student, and their earlier requests.
export function getExitExamOptionsApi(studentId, signal) {
  return request(`/api/exit-exam-requests/students/${encodeURIComponent(studentId)}`, { signal, cache: 'no-store' });
}

export function requestExitExamApi(exitExamRequest) {
  return request('/api/exit-exam-requests', { method: 'POST', body: JSON.stringify(exitExamRequest) });
}

// The Advisor's own requests with their status and the Coordinator's response.
export function getMyExitExamsApi(signal) {
  return request('/api/exit-exam-requests/mine', { signal, cache: 'no-store' });
}

// #115: the exit-exam requests submitted for me, with status and the Coordinator's response.
export function getExitExamsForMeApi(signal) {
  return request('/api/exit-exam-requests/me', { signal, cache: 'no-store' });
}

// #109: the Coordinator's pending requests and decision.
export function getPendingExitExamsApi(signal) {
  return request('/api/exit-exam-requests/pending', { signal, cache: 'no-store' });
}

export function decideExitExamApi(requestId, decision) {
  return request(`/api/exit-exam-requests/${encodeURIComponent(requestId)}/decision`,
    { method: 'PATCH', body: JSON.stringify(decision) });
}
