import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validateCreateTemplate, validateTemplateOptions, validateTemplateFilters,
  validateTemplateId, validateUpdateTemplate } from '../middleware/scheduleTemplateValidation.js';
import * as templateController from '../controllers/scheduleTemplate.controller.js';

const router = Router();
router.use(requireAuth, requireRole('coordinator'));
router.get('/options', validateTemplateOptions, templateController.getTemplateOptions);
router.get('/', validateTemplateFilters, templateController.listTemplates);
router.get('/:templateId', validateTemplateId, templateController.getTemplate);
router.post('/', validateCreateTemplate, templateController.createTemplate);
router.put('/:templateId', validateTemplateId, validateUpdateTemplate, templateController.updateTemplate);

export default router;
