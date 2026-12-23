import express from "express";
import passport from "passport";
import ApiError from "../../common/utils/apiError.js";
import asyncHandler from "../../common/utils/asyncHandler.js";
import requireOAuthProvider from "./middlewares/oauthProvider.middleware.js";
import {
  authenticate,
  authenticateLocal,
  optionalAuthenticate,
} from "./middlewares/authenticate.middleware.js";
import {
  requireCsrfToken,
  requireTrustedOrigin,
} from "./middlewares/csrf.middleware.js";
import {
  authRateLimiter,
  forgotPasswordRateLimiter,
  loginRateLimiter,
  registerRateLimiter,
  resetPasswordRateLimiter,
  verificationRateLimiter,
} from "./middlewares/rateLimit.middleware.js";
import validate from "./middlewares/validate.middleware.js";
import { authSchemas } from "./validators/auth.validator.js";
import * as authController from "./auth.controller.js";

const router = express.Router();

const controller = (handler) => asyncHandler(handler);

const authenticateOAuth = (provider) => (req, res, next) =>
  passport.authenticate(provider, { session: false }, (error, profile) => {
    if (error || !profile) {
      return next(ApiError.unauthorized("OAuth authentication failed"));
    }

    req.oauthProfile = profile;
    return next();
  })(req, res, next);

const startOAuth = (provider) => [
  authRateLimiter,
  validate(authSchemas.empty),
  requireOAuthProvider(provider),
  optionalAuthenticate,
  passport.authenticate(provider, { session: false }),
];

const finishOAuth = (provider) => [
  authRateLimiter,
  validate(authSchemas.oauthCallback),
  requireOAuthProvider(provider),
  authenticateOAuth(provider),
  controller(authController.oauthCallback),
];

router.get(
  "/csrf-token",
  validate(authSchemas.empty),
  requireTrustedOrigin,
  controller(authController.issueCsrfToken),
);
router.post(
  "/register",
  validate(authSchemas.register),
  requireTrustedOrigin,
  registerRateLimiter,
  controller(authController.register),
);
router.post(
  "/verify-email",
  validate(authSchemas.verifyEmail),
  requireTrustedOrigin,
  verificationRateLimiter,
  controller(authController.verifyEmail),
);
router.post(
  "/resend-verification",
  validate(authSchemas.resendVerification),
  requireTrustedOrigin,
  verificationRateLimiter,
  controller(authController.resendVerification),
);
router.post(
  "/login",
  validate(authSchemas.login),
  requireTrustedOrigin,
  requireCsrfToken,
  loginRateLimiter,
  authenticateLocal,
  controller(authController.login),
);
router.post(
  "/refresh-token",
  validate(authSchemas.refreshToken),
  requireTrustedOrigin,
  requireCsrfToken,
  controller(authController.refreshToken),
);
router.post(
  "/logout",
  validate(authSchemas.empty),
  requireTrustedOrigin,
  requireCsrfToken,
  controller(authController.logout),
);
router.post(
  "/logout-all",
  validate(authSchemas.empty),
  requireTrustedOrigin,
  authenticate,
  controller(authController.logoutAll),
);
router.post(
  "/forgot-password",
  validate(authSchemas.forgotPassword),
  requireTrustedOrigin,
  forgotPasswordRateLimiter,
  controller(authController.forgotPassword),
);
router.post(
  "/reset-password",
  validate(authSchemas.resetPassword),
  requireTrustedOrigin,
  resetPasswordRateLimiter,
  controller(authController.resetPassword),
);
router.patch(
  "/change-password",
  validate(authSchemas.changePassword),
  requireTrustedOrigin,
  authenticate,
  controller(authController.changePassword),
);
router.get(
  "/me",
  validate(authSchemas.empty),
  authenticate,
  controller(authController.getMe),
);

router.get("/google", ...startOAuth("google"));
router.get("/google/callback", ...finishOAuth("google"));
router.get("/github", ...startOAuth("github"));
router.get("/github/callback", ...finishOAuth("github"));
router.post(
  "/oauth/exchange",
  authRateLimiter,
  validate(authSchemas.oauthExchange),
  requireTrustedOrigin,
  requireCsrfToken,
  controller(authController.oauthExchange),
);

export default router;
