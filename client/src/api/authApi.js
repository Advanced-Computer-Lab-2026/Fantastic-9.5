async function request(endpoint, options = {}) {
  const defaultOptions = {
    headers: {
      'Content-Type': 'application/json',
    },
    credentials: 'include',
    ...options,
  };

  const response = await fetch(endpoint, defaultOptions);

  let json;
  try {
    const text = await response.text();
    json = text ? JSON.parse(text) : {};
  } catch {
    throw new Error(`Server returned an invalid response (HTTP ${response.status}). Please check server logs.`);
  }

  if (!response.ok || json.ok === false) {
    const errorMessage = json?.error?.message || `Request failed with status ${response.status}.`;
    const error = new Error(errorMessage);
    error.status = response.status;
    error.details = json?.error?.details;
    throw error;
  }

  return json.data;
}

export async function loginApi({ email, password }) {
  return request('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
}

export async function logoutApi() {
  return request('/api/auth/logout', {
    method: 'POST',
  });
}

export async function forgotPasswordApi({ email }) {
  return request('/api/auth/forgot-password', {
    method: 'POST',
    body: JSON.stringify({ email }),
  });
}

export async function resetPasswordApi({ email, otp, newPassword }) {
  return request('/api/auth/reset-password', {
    method: 'POST',
    body: JSON.stringify({ email, otp, newPassword }),
  });
}

export async function getMeApi() {
  return request('/api/auth/me', {
    method: 'GET',
  });
}
