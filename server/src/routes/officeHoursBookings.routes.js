import { Router } from 'express';
import mongoose from 'mongoose';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { BadRequestError } from '../utils/errors.js';
import { sendSuccess } from '../utils/response.js';
import { cancelBooking, getBookingInvite, listMyBookings } from '../services/officeHoursBookings.service.js';

// Mount at /api/office-hours/bookings when the shared slot model lands.
export function officeHoursBookingsRouter(Slot) {
  const router = Router();
  router.use(requireAuth, requireRole('student', 'advisor'));
  router.param('id', (_req, _res, next, id) => {
    next(mongoose.isObjectIdOrHexString(id) ? undefined : new BadRequestError('Invalid booking ID.'));
  });
  router.get('/mine', async (req, res) => sendSuccess(res, await listMyBookings(Slot, req.user)));
  router.post('/:id/cancel', async (req, res) => {
    const bookedAt = req.body?.bookedAt;
    if (bookedAt !== undefined && (typeof bookedAt !== 'string' || !Number.isFinite(Date.parse(bookedAt)))) {
      throw new BadRequestError('Invalid booking timestamp.');
    }
    sendSuccess(res, await cancelBooking(Slot, req.user, req.params.id, bookedAt));
  });
  router.get('/:id/ics', async (req, res) => {
    const invite = await getBookingInvite(Slot, req.user, req.params.id);
    res.set('Cache-Control', 'private, no-store').attachment('office-hours.ics').type('text/calendar').send(invite);
  });
  return router;
}
