import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { listFreeRooms } from '../controllers/freeRooms.controller.js';

const router = Router();
router.get('/', requireAuth, listFreeRooms);
export default router;
