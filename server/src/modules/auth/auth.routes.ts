import { Router } from "express";
import rateLimit from "express-rate-limit";
import validate from "../../common/middlewares/validate.middleware.js";
import { requireAuth } from "../../common/middlewares/requireAuth.middleware.js";
import {
  ForgotPasswordDto,
  LoginDto,
  RefreshTokenDto,
  RegisterDto,
  ResetPasswordDto,
} from "./auth.dto.js";
import {
  forgotPassword,
  login,
  logout,
  logoutAll,
  me,
  refresh,
  register,
  requestEmailVerification,
  revokeSession,
  sessions,
  verifyEmail,
  resetPassword,
} from "./auth.controller.js";

const router: Router = Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many auth requests. Try again later.",
    data: null,
  },
});

// Public
router.post("/register", authLimiter, validate(RegisterDto), register);
router.post("/login", authLimiter, validate(LoginDto), login);
router.post("/refresh", authLimiter, validate(RefreshTokenDto), refresh);
router.post("/logout", validate(RefreshTokenDto), logout);
router.post(
  "/forgot-password",
  authLimiter,
  validate(ForgotPasswordDto),
  forgotPassword,
);
router.post(
  "/reset-password",
  authLimiter,
  validate(ResetPasswordDto),
  resetPassword,
);
router.post("/verify-email", verifyEmail);
router.get("/verify-email", verifyEmail);

// Protected (JWT via Passport, session: false)
router.get("/me", requireAuth, me);
router.post("/logout-all", requireAuth, logoutAll);
router.get("/sessions", requireAuth, sessions);
router.delete("/sessions/:sessionId", requireAuth, revokeSession);
router.post("/verify-email/request", requireAuth, requestEmailVerification);

export default router;
