// API calls for Extra Credit Hours (#83, #87, #95, #102, #127)

async function request(endpoint, options = {}) {
  const defaultOptions = {
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    ...options,
  };

  const response = await fetch(endpoint, defaultOptions);
  let json;
  try {
    const text = await response.text();
    json = text ? JSON.parse(text) : {};
  } catch {
    throw new Error(`Server returned an invalid response (HTTP ${response.status}).`);
  }

  if (!response.ok || json.ok === false) {
    const message = json?.error?.message || `Request failed with status ${response.status}.`;
    const err = new Error(message);
    err.status = response.status;
    err.details = json?.error?.details;
    throw err;
  }

  return json.data;
}

export function listExtraHoursRequestsApi({ search, page, filters }, signal) {
  const query = new URLSearchParams({ search, page });
  for (const [key, value] of Object.entries(filters)) {
    if (value) query.set(key, value);
  }
  return request(`/api/extra-hours/requests?${query}`, { signal });
}

// #86 One request's details (Coordinator), when its details page is opened from a link.
export function getExtraHoursRequestApi(requestId, signal) {
  return request(`/api/extra-hours/requests/${encodeURIComponent(requestId)}`, { signal });
}

// #83 Options & Eligibility
export async function getExtraHoursOptionsApi(studentId, termId = '') {
  const query = termId ? `?termId=${encodeURIComponent(termId)}` : '';
  return request(`/api/extra-hours/students/${studentId}/options${query}`);
}

// #83 Pricing preview
export async function previewExtraHoursPricingApi(studentId, courseIds) {
  return request(`/api/extra-hours/students/${studentId}/preview`, {
    method: 'POST',
    body: JSON.stringify({ courseIds }),
  });
}

// #83 Submit extra hours request
export async function requestExtraHoursApi(studentId, payload) {
  return request(`/api/extra-hours/students/${studentId}`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

// #87 Coordinator decision (approve / reject)
export async function decideExtraHoursRequestApi(requestId, payload) {
  return request(`/api/extra-hours/${requestId}/decision`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function withdrawExtraHoursRequestApi(requestId) {
  return request(`/api/extra-hours/${encodeURIComponent(requestId)}/withdraw`, { method: 'POST' });
}

// Cancel approved request
export async function cancelApprovedExtraHoursRequestApi(requestId, payload) {
  return request(`/api/extra-hours/${requestId}/cancel`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

// #95 List student extra hours requests & history
export async function getExtraHoursRequestsApi(studentId) {
  return request(`/api/extra-hours/students/${studentId}`);
}

// #98-#101 Financial records list
export async function getFinancialRecordsApi(params = {}) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value) query.append(key, value);
  }
  const qs = query.toString() ? `?${query.toString()}` : '';
  return request(`/api/extra-hours/finance/records${qs}`);
}

// #101 The complete details of one extra-hours financial record, addressed by its
// type ('payment' or 'deferred') and its own id.
export async function getFinancialRecordDetailsApi(recordType, recordId, signal) {
  return request(`/api/extra-hours/finance/records/${encodeURIComponent(recordType)}/${encodeURIComponent(recordId)}`, { signal });
}

// #97/#101 The same details for the owning student's own record (#94/#97 history).
export async function getMyFinancialRecordDetailsApi(recordType, recordId, signal) {
  return request(`/api/extra-hours/me/history/${encodeURIComponent(recordType)}/${encodeURIComponent(recordId)}`, { signal });
}

// #102 Refund paid charge or cancel deferred charge
export async function refundOrCancelFinancialRecordApi(requestId, payload) {
  return request(`/api/extra-hours/finance/${requestId}/refund-or-cancel`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

// #127 Export filtered financial records to CSV
export async function exportFinancialRecordsCsvApi(params = {}) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value) query.append(key, value);
  }
  const qs = query.toString() ? `?${query.toString()}` : '';
  const response = await fetch(`/api/extra-hours/finance/export${qs}`, {
    credentials: 'include',
  });
  if (!response.ok) {
    throw new Error('Failed to export financial records CSV.');
  }
  const blob = await response.blob();
  const filename = response.headers.get('content-disposition')?.split('filename=')?.[1]?.replace(/"/g, '')
    || `extra-hours-finance-${new Date().toISOString().split('T')[0]}.csv`;

  const url = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.URL.revokeObjectURL(url);
}

// Student settlement and payment (/api/extra-hours/...)
async function settlementRequest(path, options = {}) {
  const response = await fetch(`/api/extra-hours${path}`, { credentials: 'include', ...options });
  let json;
  try { json = await response.json(); }
  catch { throw new Error('The server returned an invalid response. Please try again.'); }
  if (!response.ok || !json.ok) throw new Error(json.error?.message || 'Could not load extra-hours requests. Please try again.');
  return json.data;
}

export const getMyExtraHoursApi = (signal) => settlementRequest('/me', { signal });
export const getMyExtraHoursHistoryApi = (signal) => settlementRequest('/me/history', { signal });
export const confirmSettlementChoiceApi = (id, settlementOption, expectedVersion, signal) => settlementRequest(`/${id}/settlement-choice`, {
  method: 'PUT', signal, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ settlementOption, expectedVersion }),
});
export const getExtraHoursPaymentApi = (id, signal) => settlementRequest(`/${id}/payment`, { signal });
export const startExtraHoursPaymentApi = (id, method, expectedVersion, signal, recordId) => settlementRequest(`/${id}/payment`, {
  method: 'POST', signal, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ method, expectedVersion, recordId }),
});
export const checkExtraHoursPaymentApi = (id, signal, recordId) => settlementRequest(`/${id}/payment/check`, {
  method: 'POST', signal, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ recordId }),
});
export const retryExtraHoursPaymentApi = (id, expectedVersion, expectedAttempt, signal) => settlementRequest(`/${id}/payment/retry`, {
  method: 'POST', signal, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ expectedVersion, expectedAttempt }),
});
export const cancelExtraHoursCheckoutApi = (id, expectedAttempt, signal) => settlementRequest(`/${id}/payment/cancel`, {
  method: 'POST', signal, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ expectedAttempt }),
});
export const getExtraHoursInstallmentApi = (id, signal) => settlementRequest(`/${id}/installment`, { signal });
export const getExtraHoursDocumentApi = (id, signal) => settlementRequest(`/${id}/document`, { signal });
export const confirmExtraHoursInstallmentApi = (id, expectedVersion, expectedDueDate, signal) => settlementRequest(`/${id}/installment`, {
  method: 'POST', signal, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ expectedVersion, expectedDueDate }),
});
