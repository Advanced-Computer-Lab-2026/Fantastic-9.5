const base = '/api/bachelor-projects';
export async function bachelorRequest(path = '', options = {}) {
  const response = await fetch(base + path, {
    credentials: 'include', ...options,
    ...(options.body && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(options.body) }),
  });
  const result = await response.json();
  if (!response.ok || !result.ok) throw new Error(result.error?.message ?? 'Bachelor project data could not be loaded.');
  return result.data;
}
