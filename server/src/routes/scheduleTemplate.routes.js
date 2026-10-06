import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validateCreateTemplate, validateTemplateOptions } from '../middleware/scheduleTemplateValidation.js';
import * as templateController from '../controllers/scheduleTemplate.controller.js';

const router = Router();
router.use(requireAuth, requireRole('coordinator'));
router.get('/options', validateTemplateOptions, templateController.getTemplateOptions);
router.post('/', validateCreateTemplate, templateController.createTemplate);
// #29 update routes will be added with that user story.

export default router;
