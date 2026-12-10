const base = '/api/office-hours/bookings';

async function request(path, options = {}) {
  const response = await fetch(base + path, { credentials: 'include', cache: 'no-store', ...options });
  const json = await response.json().catch(() => null);
  if (!response.ok || !json?.ok) throw new Error(json?.error?.message || 'Could not load office hours.');
  return json.data;
}

export const listMyBookings = (signal) => request('/mine', { signal });
export const cancelMyBooking = (booking) => request('/' + encodeURIComponent(booking.id) + '/cancel', {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ bookedAt: booking.bookedAt }),
});
export const inviteUrl = (id) => base + '/' + encodeURIComponent(id) + '/ics';
