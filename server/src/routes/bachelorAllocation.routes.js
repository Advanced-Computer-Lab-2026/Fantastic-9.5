import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import * as controller from '../controllers/bachelorAllocation.controller.js';

const router = Router();
router.use(requireAuth);
router.get('/', controller.listSeasons);
router.post('/', requireRole('coordinator'), controller.createSeason);
router.get('/:season', controller.getSeason);
router.post('/:season/projects', requireRole('advisor', 'coordinator', 'admin'), controller.saveProject);
router.put('/:season/projects/:project', requireRole('advisor', 'coordinator', 'admin'), controller.saveProject);
router.put('/:season/preferences', requireRole('student'), controller.savePreferences);
router.post('/:season/proposal', requireRole('coordinator'), controller.propose);
router.patch('/:season/proposal', requireRole('coordinator'), controller.override);
router.post('/:season/publication', requireRole('coordinator'), controller.publish);
export default router;
