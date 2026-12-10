// Schedule Copilot for an advising student's draft (Advisor, Coordinator).
async function request(url, options = {}) {
  const response = await fetch(url, { credentials: 'include', headers: { 'Content-Type': 'application/json' }, ...options });
  const json = await response.json().catch(() => null);
  if (!response.ok || !json?.ok) {
    const failure = new Error(json?.error?.message || 'Copilot could not complete this request. Try again.');
    failure.details = json?.error?.details ?? [];
    failure.status = response.status;
    throw failure;
  }
  return json.data;
}

const student = (studentId) => `/api/copilot/students/${encodeURIComponent(studentId)}`;
const runPath = (runId) => `/api/copilot/runs/${encodeURIComponent(runId)}`;

export const getCopilotContextApi = (studentId, signal) => request(`${student(studentId)}/context`, { signal });
export const readNoteConstraintsApi = (studentId) => request(`${student(studentId)}/note-constraints`, { method: 'POST', body: '{}' });
export const generateCopilotRunApi = (studentId, body) => request(`${student(studentId)}/runs`, {
  method: 'POST', body: JSON.stringify(body),
});
export const getCopilotRunApi = (runId, signal) => request(runPath(runId), { signal });
export const applyCopilotOptionApi = (runId, optionId, expectedVersion) => request(`${runPath(runId)}/apply`, {
  method: 'POST', body: JSON.stringify({ optionId, expectedVersion }),
});
