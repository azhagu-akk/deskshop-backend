import { Router } from 'express';
import * as userController from '../controllers/user.controller.js';
import { ROLES } from '../constants/index.js';
import { authorize, requireAuth } from '../middlewares/auth.js';
import { avatarUpload } from '../middlewares/upload.js';
import { validate } from '../middlewares/validate.js';
import {
  changePasswordSchema,
  paginationQuerySchema,
  updatePreferencesSchema,
  updateProfileSchema,
} from '../validators/user.validator.js';

const router = Router();

router.use(requireAuth);

router.get('/profile', userController.getProfile);
router.patch('/profile', validate(updateProfileSchema), userController.updateProfile);
router.post('/profile/avatar', avatarUpload.single('avatar'), userController.uploadAvatar);
router.patch('/password', validate(changePasswordSchema), userController.changePassword);
router.patch(
  '/preferences',
  validate(updatePreferencesSchema),
  userController.updatePreferences
);

router.get('/dashboard', authorize(ROLES.USER), userController.getDashboard);
router.get(
  '/bookings',
  authorize(ROLES.USER),
  validate(paginationQuerySchema),
  userController.getBookings
);

export default router;
