import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import {
  validateDuplication, validateNewSlot, validateOfferingCreate, validateOfferingParams, validateOfferingQuery,
  validateOfferingUpdate, validatePublication, validateSlotUpdate,
} from '../middleware/offeringValidation.js';
import * as offeringController from '../controllers/offering.controller.js';

const router = Router();

router.use(requireAuth, requireRole('admin'), validateOfferingParams);
router.get('/', validateOfferingQuery, offeringController.listOfferings);
router.post('/', validateOfferingCreate, offeringController.createOffering);
router.post('/duplicate', validateDuplication, offeringController.duplicateOfferings);
router.get('/course-requirements/:courseId', offeringController.getCourseRequirements);
router.get('/instructors', offeringController.listInstructorSuggestions);
router.get('/:offeringId', offeringController.getOffering);
router.patch('/:offeringId', validateOfferingUpdate, offeringController.updateOffering);
router.patch('/:offeringId/publication', validatePublication, offeringController.setPublication);
router.delete('/:offeringId', offeringController.deleteOffering);
router.post('/:offeringId/slots', validateNewSlot, offeringController.addSlot);
router.patch('/:offeringId/slots/:slotId', validateSlotUpdate, offeringController.updateSlot);
router.delete('/:offeringId/slots/:slotId', offeringController.deleteSlot);

export default router;
