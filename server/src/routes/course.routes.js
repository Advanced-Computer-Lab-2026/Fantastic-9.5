import { Router } from 'express';
import multer from 'multer';
import { requireAuth, requireRole } from '../middleware/auth.js';
import * as courseController from '../controllers/course.controller.js';
import { BadRequestError } from '../utils/errors.js';

const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, callback) => callback(null, file.mimetype === 'text/csv' || file.originalname.toLowerCase().endsWith('.csv')),
});

router.use(requireAuth, requireRole('admin'));
router.get('/', courseController.listCourses);
router.get('/:courseId', courseController.getCourse);
router.post('/', courseController.createCourse);
router.put('/:courseId', courseController.updateCourse);
router.delete('/:courseId', courseController.deleteCourse);
router.post('/import', (req, res, next) => upload.single('file')(req, res, (error) => {
  if (error) return next(new BadRequestError('Please upload a CSV file no larger than 5 MB.'));
  if (!req.file) return next(new BadRequestError('A CSV file is required.'));
  return next();
}), courseController.importCourses);

export default router;
