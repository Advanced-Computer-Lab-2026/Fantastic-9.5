export async function getRoomTimetables(date, signal) {
  const response = await fetch('/api/free-rooms?' + new URLSearchParams({ date }), {
    credentials: 'include', cache: 'no-store', signal,
  });
  const json = await response.json().catch(() => null);
  if (!response.ok || !json?.ok) throw new Error(json?.error?.message || 'Could not load the room timetable.');
  return json.data;
}
