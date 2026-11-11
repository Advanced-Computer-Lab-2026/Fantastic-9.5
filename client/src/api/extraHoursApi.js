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
