import { Router } from 'express';
import * as officeHours from '../controllers/officeHours.controller.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import {
  rejectQuery, validateBooking, validateId, validatePublish, validateSlotBlock, validateSlotQuery,
} from '../middleware/officeHoursValidation.js';
import { AppError } from '../utils/errors.js';

// Office hours booking (#98), mounted at /api/office-hours.
// Gebaly22: blocks and slots (publish, block, book). Adham: bookings (list, cancel, .ics) — replace the
// three /bookings stubs below with officeHoursBookingsRouter(OfficeHourSlot) when it lands.
const router = Router();

const notYet = (req, res) => { throw new AppError('Office hours are not available yet.', 501); };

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

// Both: bookings (Adham).
router.get('/bookings/mine', requireRole('student', 'advisor'), notYet);
router.post('/bookings/:id/cancel', requireRole('student', 'advisor'), notYet);
router.get('/bookings/:id/ics', requireRole('student', 'advisor'), notYet);

export default router;
