import { Router } from 'express';
import {
  register,
  login,
  getMe,
  forgotPassword,
  verifyResetOtp,
  resetPassword,
} from '../controllers/auth.controller.js';
import { requireAuth } from '../middlewares/auth.middleware.js';
import { validateBody } from '../middlewares/validate.middleware.js';
import {
  registerSchema,
  loginSchema,
  forgotPasswordSchema,
  verifyOtpSchema,
  resetPasswordSchema,
} from '../validations/auth.validation.js';

// Mounted at `/api/auth` in `server/src/index.ts`
const router = Router();

// Core account & session routes
router.post('/register', validateBody(registerSchema), register);
router.post('/login', validateBody(loginSchema), login);
router.get('/me', requireAuth, getMe); // Used by `AuthContext` on page load to rehydrate session

// 3-step forgot-password OTP flow (5m expiry, max 3 verification attempts)
router.post('/forgot-password', validateBody(forgotPasswordSchema), forgotPassword);
router.post('/verify-otp', validateBody(verifyOtpSchema), verifyResetOtp);
router.post('/reset-password', validateBody(resetPasswordSchema), resetPassword);

export default router;
