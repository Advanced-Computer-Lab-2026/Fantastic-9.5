async function request(path, options = {}) {
  const response = await fetch(`/api/extra-hours${path}`, { credentials: 'include', ...options });
  let json;
  try { json = await response.json(); }
  catch { throw new Error('The server returned an invalid response. Please try again.'); }
  if (!response.ok || !json.ok) throw new Error(json.error?.message || 'Could not load extra-hours requests. Please try again.');
  return json.data;
}

export const getMyExtraHoursApi = (signal) => request('/me', { signal });
export const confirmSettlementChoiceApi = (id, settlementOption, expectedVersion, signal) => request(`/${id}/settlement-choice`, {
  method: 'PUT', signal, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ settlementOption, expectedVersion }),
});
export const getExtraHoursPaymentApi = (id, signal) => request(`/${id}/payment`, { signal });
export const startExtraHoursPaymentApi = (id, method, expectedVersion, signal) => request(`/${id}/payment`, {
  method: 'POST', signal, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ method, expectedVersion }),
});
export const checkExtraHoursPaymentApi = (id, signal) => request(`/${id}/payment/check`, { method: 'POST', signal });
export const retryExtraHoursPaymentApi = (id, expectedVersion, expectedAttempt, signal) => request(`/${id}/payment/retry`, {
  method: 'POST', signal, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ expectedVersion, expectedAttempt }),
});
export const cancelExtraHoursCheckoutApi = (id, expectedAttempt, signal) => request(`/${id}/payment/cancel`, {
  method: 'POST', signal, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ expectedAttempt }),
});
export const getExtraHoursInstallmentApi = (id, signal) => request(`/${id}/installment`, { signal });
export const getExtraHoursDocumentApi = (id, signal) => request(`/${id}/document`, { signal });
export const confirmExtraHoursInstallmentApi = (id, expectedVersion, expectedDueDate, signal) => request(`/${id}/installment`, {
  method: 'POST', signal, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ expectedVersion, expectedDueDate }),
});
