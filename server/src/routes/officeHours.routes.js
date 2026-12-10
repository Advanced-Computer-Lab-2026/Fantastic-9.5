import { Router } from 'express';
import * as officeHours from '../controllers/officeHours.controller.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import {
  rejectQuery, validateBooking, validateId, validatePublish, validateSlotBlock, validateSlotQuery,
} from '../middleware/officeHoursValidation.js';
import { OfficeHourSlot } from '../models/OfficeHourSlot.js';
import { officeHoursBookingsRouter } from './officeHoursBookings.routes.js';

// Office hours booking (#98), mounted at /api/office-hours.
// Gebaly22: blocks and slots (publish, block, book). Adham: bookings (list, cancel, .ics).
const router = Router();

// Both roles: my bookings, cancel, calendar invite. That router checks sign-in and role itself.
router.use('/bookings', officeHoursBookingsRouter(OfficeHourSlot));

router.use(requireAuth);

// Advisor: publish and manage office hours.
router.post('/blocks', requireRole('advisor'), rejectQuery, validatePublish, officeHours.publishBlock);
router.get('/blocks/mine', requireRole('advisor'), rejectQuery, officeHours.listMyBlocks);
router.delete('/blocks/:id', requireRole('advisor'), rejectQuery, validateId, officeHours.deleteBlock);
router.patch('/slots/:id/block', requireRole('advisor'), rejectQuery, validateId, validateSlotBlock, officeHours.setSlotBlock);

// Student: find an advisor's slots and book one.
router.get('/advisors', requireRole('student'), rejectQuery, officeHours.listAdvisors);
router.get('/slots', requireRole('student', 'advisor'), validateSlotQuery, officeHours.listSlots);
router.post('/slots/:id/book', requireRole('student'), rejectQuery, validateId, validateBooking, officeHours.bookSlot);

export default router;
