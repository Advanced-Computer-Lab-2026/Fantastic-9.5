async function request(endpoint, options = {}) {
  const response = await fetch(endpoint, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  let json;
  try {
    json = await response.json();
  } catch {
    throw new Error('The server returned an invalid response. Please try again.');
  }
  if (!response.ok || !json.ok) {
    throw new Error(json.error?.message || 'Could not complete the template request. Please try again.');
  }
  return json.data;
}

export function getTemplateOptionsApi(scope, signal) {
  const query = scope.term && scope.major && scope.semester ? `?${new URLSearchParams(scope)}` : '';
  return request(`/api/schedule-templates/options${query}`, { signal });
}

export function createTemplateApi(template) {
  return request('/api/schedule-templates', { method: 'POST', body: JSON.stringify(template) });
}

export function listTemplatesApi(filters, signal) {
  const query = new URLSearchParams(Object.entries(filters).filter(([, value]) => value !== ''));
  return request(`/api/schedule-templates${query.size ? `?${query}` : ''}`, { signal });
}

export function getTemplateApi(templateId, signal) {
  return request(`/api/schedule-templates/${encodeURIComponent(templateId)}`, { signal });
}

export function updateTemplateApi(templateId, template) {
  return request(`/api/schedule-templates/${encodeURIComponent(templateId)}`, {
    method: 'PUT', body: JSON.stringify(template),
  });
}
