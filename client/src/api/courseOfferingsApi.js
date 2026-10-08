const apiBaseUrl = import.meta.env.VITE_API_URL || "http://localhost:4000/api";

async function request(path, options = {}) {
  const response = await fetch(`${apiBaseUrl}${path}`, {
    credentials: "include",
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
  });
  const body = await response.json();
  if (!response.ok || !body.ok) {
    throw new Error(body.error?.message || "Unable to load course offerings");
  }
  return body.data;
}

export function fetchCourseOfferings(filters) {
  const params = new URLSearchParams(filters);
  return request(`/course-offerings?${params.toString()}`);
}

export function fetchCourseOffering(id) {
  return request(`/course-offerings/${encodeURIComponent(id)}`);
}
