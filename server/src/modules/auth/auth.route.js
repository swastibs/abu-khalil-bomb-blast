import express from "express";
import passport from "passport";
import envConfig from "../../common/config/envConfig.js";
import logger from "../../common/utils/logger.js";
import asyncHandler from "../../common/utils/asyncHandler.js";
import requireOAuthProvider from "./middlewares/oauthProvider.middleware.js";
import {
  authenticate,
  authenticateLocal,
} from "./middlewares/authenticate.middleware.js";
import {
  requireCsrfToken,
  requireTrustedOrigin,
} from "./middlewares/csrf.middleware.js";
import {
  changePasswordRateLimiter,
  forgotPasswordRateLimiter,
  loginRateLimiter,
  logoutAllRateLimiter,
  meRateLimiter,
  refreshTokenRateLimiter,
  registerRateLimiter,
  resetPasswordRateLimiter,
  verificationRateLimiter,
} from "./middlewares/rateLimit.middleware.js";
import validate from "../../common/middleware/validate.middleware.js";
import { authSchemas } from "./validators/auth.validator.js";
import * as authController from "./auth.controller.js";
import { clearOAuthExchangeCookie } from "./utils/cookie.util.js";

const router = express.Router();

const controller = (handler) => asyncHandler(handler);

const redirectOAuthFailure = (res) => {
  clearOAuthExchangeCookie(res);
  const redirectUrl = new URL("/oauth/error", `${envConfig.FRONTEND_URL}/`);
  redirectUrl.searchParams.set("reason", "oauth_failed");
  res.setHeader("Cache-Control", "no-store");
  return res.redirect(303, redirectUrl.toString());
};

const oauthErrorHandler = (error, req, res, next) => {
  if (res.headersSent) return next(error);

  if (!Number.isInteger(error.statusCode) || error.statusCode >= 500) {
    logger.error(
      {
        requestId: req.id,
        errorName: error.name,
        errorCode: error.code,
      },
      "OAuth flow failed",
    );
  }

  return redirectOAuthFailure(res);
};

const authenticateOAuth = (provider) => (req, res, next) =>
  passport.authenticate(provider, { session: false }, (error, profile) => {
    if (error || !profile) {
      return redirectOAuthFailure(res);
    }

    req.oauthProfile = profile;
    return next();
  })(req, res, next);

const startOAuth = (provider) => [
  validate(authSchemas.empty),
  requireOAuthProvider(provider),
  passport.authenticate(provider, { session: false }),
];

const finishOAuth = (provider) => [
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
  refreshTokenRateLimiter,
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
  logoutAllRateLimiter,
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
  changePasswordRateLimiter,
  controller(authController.changePassword),
);
router.get(
  "/me",
  validate(authSchemas.empty),
  authenticate,
  meRateLimiter,
  controller(authController.getMe),
);

router.get("/google", ...startOAuth("google"), oauthErrorHandler);
router.get("/google/callback", ...finishOAuth("google"), oauthErrorHandler);
router.get("/github", ...startOAuth("github"), oauthErrorHandler);
router.get("/github/callback", ...finishOAuth("github"), oauthErrorHandler);
router.post(
  "/oauth/exchange",
  validate(authSchemas.oauthExchange),
  requireTrustedOrigin,
  controller(authController.oauthExchange),
);

export default router;
