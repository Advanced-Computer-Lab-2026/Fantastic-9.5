// Personal profile requests always use the session cookie, never a supplied user ID.
export async function getOwnProfileApi(signal) {
  const response = await fetch('/api/users/me', { credentials: 'include', signal });
  let result;
  try {
    result = await response.json();
  } catch {
    throw new Error('Your profile could not be loaded. Please try again.');
  }
  if (!response.ok || !result.ok) {
    throw new Error(result?.error?.message || 'Your profile could not be loaded. Please try again.');
  }
  return result.data;
}
