// Seats freed by a committed change (slot change, course removal, capacity increase, reassignment).
// Writers announce them after their transaction commits; the waitlist (registered by server.js)
// fills them. Decoupled so seat writers never import the waitlist and tests stay isolated: with no
// listener registered, announcing does nothing.
const listeners = new Set();

export function onSeatsFreed(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

// `seats` is an iterable of { offering, slot } (ids or strings). Never throws and never blocks the caller.
export function announceFreedSeats(seats) {
  const unique = new Map();
  for (const seat of seats ?? []) {
    if (seat?.offering && seat?.slot) unique.set(`${seat.offering}:${seat.slot}`, { offering: String(seat.offering), slot: String(seat.slot) });
  }
  if (!unique.size) return;
  for (const listener of listeners) {
    Promise.resolve().then(() => listener([...unique.values()])).catch((error) => {
      console.error('Could not fill freed seats from the waitlist:', error.message);
    });
  }
}
