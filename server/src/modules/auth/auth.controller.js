import { randomUUID } from "node:crypto";
import mongoose from "mongoose";
import ApiError from "../../common/utils/apiError.js";
import ApiResponse from "../../common/utils/apiResponse.js";
import logger from "../../common/utils/logger.js";
import envConfig from "../../common/config/envConfig.js";
import User from "./auth.model.js";
import AuthToken from "./models/auth-token.model.js";
import RefreshToken from "./models/refresh-token.model.js";
import {
  EMAIL_VERIFICATION_TTL_MS,
  OAUTH_EXCHANGE_TTL_MS,
  PASSWORD_RESET_TTL_MS,
  REFRESH_TOKEN_TTL_MS,
  SESSION_MAX_LIFETIME_MS,
} from "./auth.constants.js";
import {
  createAccessToken,
  createOpaqueToken,
  hashToken,
} from "./utils/token.util.js";
import { comparePassword } from "./utils/password.util.js";
import {
  clearAuthCookies,
  OAUTH_EXCHANGE_COOKIE_NAME,
  issueCsrfToken as createCsrfToken,
  clearOAuthExchangeCookie,
  setOAuthExchangeCookie,
  setRefreshCookie,
} from "./utils/cookie.util.js";
import {
  sendPasswordResetEmail,
  sendVerificationEmail,
} from "./utils/email.util.js";

const EMAIL_RESPONSE =
  "If an account can use this address, you will receive an email.";
const EMAIL_RESPONSE_FLOOR_MS = 750;

const publicUser = (user) => ({
  id: String(user._id),
  email: user.email,
  name: user.name ?? null,
  role: user.role,
  emailVerified: user.emailVerified,
  timezone: user.timezone,
  theme: user.theme,
  createdAt: user.createdAt,
  updatedAt: user.updatedAt,
});

const setAccessTokenHeader = (res, user) => {
  res.setHeader("Authorization", `Bearer ${createAccessToken(user)}`);
  res.setHeader("Cache-Control", "no-store");
};

const createAuthToken = async (userId, purpose, expiresInMs, metadata = {}) => {
  const rawToken = createOpaqueToken();
  await AuthToken.updateMany(
    { userId, purpose, consumedAt: null },
    { $set: { consumedAt: new Date() } },
  );
  await AuthToken.create({
    userId,
    purpose,
    tokenHash: hashToken(rawToken),
    expiresAt: new Date(Date.now() + expiresInMs),
    metadata,
  });
  return rawToken;
};

const createRefreshTokenRecord = async (
  user,
  familyId = randomUUID(),
  session,
  rawToken = createOpaqueToken(),
  sessionExpiresAt = new Date(Date.now() + SESSION_MAX_LIFETIME_MS),
) => {
  const now = Date.now();
  await RefreshToken.create(
    [
      {
        userId: String(user._id),
        tokenHash: hashToken(rawToken),
        familyId,
        tokenVersion: user.tokenVersion,
        expiresAt: new Date(
          Math.min(now + REFRESH_TOKEN_TTL_MS, sessionExpiresAt.getTime()),
        ),
        sessionExpiresAt,
      },
    ],
    session ? { session } : undefined,
  );
  return rawToken;
};

const dispatchEmail = (promise) => {
  promise.catch((error) => {
    logger.error(
      { errorName: error.name, errorCode: error.code },
      "Authentication email delivery failed",
    );
  });
};

const waitForEmailResponseFloor = async (startedAt) => {
  const remaining = EMAIL_RESPONSE_FLOOR_MS - (Date.now() - startedAt);
  if (remaining > 0) {
    await new Promise((resolve) => setTimeout(resolve, remaining));
  }
};

const withSession = async (callback) => {
  const session = await mongoose.startSession();
  try {
    return await session.withTransaction(() => callback(session));
  } finally {
    await session.endSession();
  }
};

const setSessionResponse = (res, user, refreshToken, status = "ok") => {
  setAccessTokenHeader(res, user);
  setRefreshCookie(res, refreshToken, REFRESH_TOKEN_TTL_MS);
  const csrfToken = createCsrfToken(res);
  return ApiResponse.ok(res, "Authentication successful", {
    status,
    user: publicUser(user),
    csrfToken,
  });
};

export const issueCsrfToken = (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  return ApiResponse.ok(res, "CSRF token issued", {
    csrfToken: createCsrfToken(res),
  });
};

export const register = async (req, res) => {
  const startedAt = Date.now();
  let user;

  try {
    user = await User.create({
      email: req.body.email,
      name: req.body.name,
    });
  } catch (error) {
    if (error.code !== 11000) throw error;
    user = await User.findOne({
      email: req.body.email,
      emailVerified: false,
      isActive: true,
    }).select("+password");
    if (user) {
      user.password = undefined;
      user.name = req.body.name;
      await user.save();
    }
  }

  if (!user) {
    await waitForEmailResponseFloor(startedAt);
    return ApiResponse.accepted(res, EMAIL_RESPONSE);
  }

  const verificationToken = await createAuthToken(
    String(user._id),
    "verify_email",
    EMAIL_VERIFICATION_TTL_MS,
  );
  dispatchEmail(sendVerificationEmail(user.email, verificationToken));
  await waitForEmailResponseFloor(startedAt);
  return ApiResponse.accepted(res, EMAIL_RESPONSE);
};

export const verifyEmail = async (req, res) => {
  const now = new Date();
  let verified = false;

  await withSession(async (session) => {
    verified = false;
    const tokenRecord = await AuthToken.findOneAndUpdate(
      {
        purpose: "verify_email",
        tokenHash: hashToken(req.body.token),
        consumedAt: null,
        expiresAt: { $gt: now },
      },
      { $set: { consumedAt: now } },
      { returnDocument: "after", session },
    );

    if (!tokenRecord?.userId) return;

    const user = await User.findById(tokenRecord.userId).session(session);
    if (!user || user.isActive === false || user.emailVerified) return;

    user.password = req.body.password;
    user.emailVerified = true;
    user.emailVerifiedAt = now;
    await user.save({ session });
    verified = true;
  });

  if (!verified) {
    throw ApiError.badRequest("Verification link is invalid or expired");
  }

  return ApiResponse.ok(res, "Email verified");
};

export const resendVerification = async (req, res) => {
  const startedAt = Date.now();
  const user = await User.findOne({ email: req.body.email });

  if (user && !user.emailVerified && user.isActive) {
    const verificationToken = await createAuthToken(
      String(user._id),
      "verify_email",
      EMAIL_VERIFICATION_TTL_MS,
    );
    dispatchEmail(sendVerificationEmail(user.email, verificationToken));
  }

  await waitForEmailResponseFloor(startedAt);
  return ApiResponse.accepted(res, EMAIL_RESPONSE);
};

export const login = async (req, res) => {
  const user = req.user;
  user.lastLoginAt = new Date();
  await user.save();

  const refreshToken = await createRefreshTokenRecord(user);
  return setSessionResponse(res, user, refreshToken);
};

const rotateRefreshToken = async (rawToken) => {
  const tokenHash = hashToken(rawToken);
  const now = new Date();
  let outcome = null;
  let replayDetected = false;

  await withSession(async (session) => {
    outcome = null;
    replayDetected = false;

    const currentToken = await RefreshToken.findOne({ tokenHash }).session(
      session,
    );
    if (!currentToken) return;

    if (currentToken.consumedAt) {
      await RefreshToken.updateMany(
        { familyId: currentToken.familyId, revokedAt: null },
        { $set: { revokedAt: now } },
        { session },
      );
      replayDetected = true;
      return;
    }

    if (
      currentToken.revokedAt ||
      currentToken.expiresAt <= now ||
      !currentToken.sessionExpiresAt ||
      currentToken.sessionExpiresAt <= now
    ) {
      return;
    }

    const user = await User.findById(currentToken.userId).session(session);
    if (
      !user ||
      !user.isActive ||
      user.tokenVersion !== currentToken.tokenVersion
    ) {
      await RefreshToken.updateMany(
        { familyId: currentToken.familyId, revokedAt: null },
        { $set: { revokedAt: now } },
        { session },
      );
      return;
    }

    const nextToken = createOpaqueToken();
    const consumedToken = await RefreshToken.findOneAndUpdate(
      {
        _id: currentToken._id,
        consumedAt: null,
        revokedAt: null,
        expiresAt: { $gt: now },
      },
      {
        $set: {
          consumedAt: now,
          replacedByHash: hashToken(nextToken),
        },
      },
      { returnDocument: "before", session },
    );

    if (!consumedToken) {
      const currentState = await RefreshToken.findById(
        currentToken._id,
      ).session(session);
      if (currentState?.consumedAt) {
        await RefreshToken.updateMany(
          { familyId: currentState.familyId, revokedAt: null },
          { $set: { revokedAt: now } },
          { session },
        );
        replayDetected = true;
      }
      return;
    }

    await createRefreshTokenRecord(
      user,
      currentToken.familyId,
      session,
      nextToken,
      currentToken.sessionExpiresAt,
    );
    outcome = { user, nextToken };
  });

  if (replayDetected) {
    throw ApiError.unauthorized("Refresh token reuse detected");
  }

  if (!outcome) {
    throw ApiError.unauthorized("Refresh token is invalid or expired");
  }

  return outcome;
};

export const refreshToken = async (req, res) => {
  const currentToken = req.cookies.refreshToken;
  if (!currentToken) {
    throw ApiError.unauthorized("Refresh token is invalid or expired");
  }

  const { user, nextToken } = await rotateRefreshToken(currentToken);
  return setSessionResponse(res, user, nextToken);
};

export const logout = async (req, res) => {
  const rawToken = req.cookies.refreshToken;
  if (rawToken) {
    await withSession(async (session) => {
      const token = await RefreshToken.findOne({
        tokenHash: hashToken(rawToken),
      }).session(session);
      if (!token) return;

      await RefreshToken.updateMany(
        { familyId: token.familyId, revokedAt: null },
        { $set: { revokedAt: new Date() } },
        { session },
      );
    });
  }

  clearAuthCookies(res);
  return ApiResponse.ok(res, "Logged out");
};

export const logoutAll = async (req, res) => {
  await withSession(async (session) => {
    await User.updateOne(
      { _id: req.user._id },
      { $inc: { tokenVersion: 1 } },
      { session },
    );
    await RefreshToken.updateMany(
      { userId: String(req.user._id), revokedAt: null },
      { $set: { revokedAt: new Date() } },
      { session },
    );
  });

  clearAuthCookies(res);
  return ApiResponse.ok(res, "All sessions have been revoked");
};

export const forgotPassword = async (req, res) => {
  const startedAt = Date.now();
  const user = await User.findOne({
    email: req.body.email,
    isActive: true,
  }).select("+password");

  if (user?.password) {
    const resetToken = await createAuthToken(
      String(user._id),
      "reset_password",
      PASSWORD_RESET_TTL_MS,
    );
    dispatchEmail(sendPasswordResetEmail(user.email, resetToken));
  }

  await waitForEmailResponseFloor(startedAt);
  return ApiResponse.accepted(res, EMAIL_RESPONSE);
};

export const resetPassword = async (req, res) => {
  const now = new Date();
  let reset = false;

  await withSession(async (session) => {
    reset = false;
    const tokenRecord = await AuthToken.findOneAndUpdate(
      {
        purpose: "reset_password",
        tokenHash: hashToken(req.body.token),
        consumedAt: null,
        expiresAt: { $gt: now },
      },
      { $set: { consumedAt: now } },
      { returnDocument: "after", session },
    );
    if (!tokenRecord?.userId) return;

    const user = await User.findById(tokenRecord.userId)
      .select("+password")
      .session(session);
    if (!user || !user.isActive || !user.password) return;

    user.password = req.body.password;
    user.tokenVersion += 1;
    user.emailVerified = true;
    user.emailVerifiedAt ??= now;
    await user.save({ session });
    await RefreshToken.updateMany(
      { userId: String(user._id), revokedAt: null },
      { $set: { revokedAt: now } },
      { session },
    );
    reset = true;
  });

  if (!reset) {
    throw ApiError.badRequest("Reset link is invalid or expired");
  }

  clearAuthCookies(res);
  return ApiResponse.ok(res, "Password reset successful");
};

export const changePassword = async (req, res) => {
  let changed = false;

  await withSession(async (session) => {
    changed = false;
    const user = await User.findById(req.user._id)
      .select("+password")
      .session(session);
    if (!user || !user.isActive) {
      throw ApiError.unauthorized();
    }
    if (!user.password) {
      throw ApiError.badRequest(
        "Password sign-in is not enabled for this account",
      );
    }

    const passwordMatches = await comparePassword(
      req.body.currentPassword,
      user.password,
    );
    if (!passwordMatches) {
      throw ApiError.unauthorized("Current password is incorrect");
    }

    if (await comparePassword(req.body.newPassword, user.password)) {
      throw ApiError.badRequest("New password must be different");
    }

    user.password = req.body.newPassword;
    user.tokenVersion += 1;
    await user.save({ session });
    await RefreshToken.updateMany(
      { userId: String(user._id), revokedAt: null },
      { $set: { revokedAt: new Date() } },
      { session },
    );
    changed = true;
  });

  if (!changed) {
    throw ApiError.badRequest("Password could not be changed");
  }

  clearAuthCookies(res);
  return ApiResponse.ok(res, "Password changed; sign in again");
};

export const getMe = (req, res) =>
  ApiResponse.ok(res, "Account retrieved", { user: publicUser(req.user) });

export const oauthCallback = async (req, res) => {
  const profile = req.oauthProfile;
  const state = req.oauthState;
  if (
    !profile ||
    !state ||
    state.provider !== profile.provider ||
    !profile.emailVerified
  ) {
    throw ApiError.unauthorized("OAuth authentication failed");
  }

  let user = await User.findOne({
    oauthAccounts: {
      $elemMatch: {
        provider: profile.provider,
        providerId: profile.providerId,
      },
    },
  });

  if (user) {
    if (!user.isActive) {
      throw ApiError.unauthorized("OAuth authentication failed");
    }
    if (!user.emailVerified) {
      user.password = undefined;
      user.emailVerified = true;
      user.emailVerifiedAt = new Date();
      await user.save();
    }
  } else {
    user = await User.findOne({ email: profile.email });
    if (user) {
      if (!user.isActive) {
        throw ApiError.unauthorized("OAuth authentication failed");
      }
      if (!user.emailVerified) {
        user.password = undefined;
        user.emailVerified = true;
        user.emailVerifiedAt = new Date();
      }
      user.oauthAccounts.push({
        provider: profile.provider,
        providerId: profile.providerId,
      });
      await user.save();
    } else {
      user = await User.create({
        email: profile.email,
        name: profile.name,
        emailVerified: true,
        emailVerifiedAt: new Date(),
        oauthAccounts: [
          {
            provider: profile.provider,
            providerId: profile.providerId,
          },
        ],
      });
    }
  }

  const exchangeCode = createOpaqueToken();
  await AuthToken.create({
    userId: String(user._id),
    purpose: "oauth_exchange",
    tokenHash: hashToken(exchangeCode),
    expiresAt: new Date(Date.now() + OAUTH_EXCHANGE_TTL_MS),
  });

  setOAuthExchangeCookie(res, exchangeCode, OAUTH_EXCHANGE_TTL_MS);
  const redirectUrl = new URL("/oauth/callback", `${envConfig.FRONTEND_URL}/`);
  res.setHeader("Cache-Control", "no-store");
  return res.redirect(303, redirectUrl.toString());
};

export const oauthExchange = async (req, res) => {
  const now = new Date();
  const exchangeCode = req.cookies[OAUTH_EXCHANGE_COOKIE_NAME];
  let result = null;

  if (!exchangeCode) {
    clearOAuthExchangeCookie(res);
    throw ApiError.unauthorized("OAuth exchange code is invalid or expired");
  }

  await withSession(async (session) => {
    result = null;
    const code = await AuthToken.findOneAndUpdate(
      {
        purpose: "oauth_exchange",
        tokenHash: hashToken(exchangeCode),
        consumedAt: null,
        expiresAt: { $gt: now },
      },
      { $set: { consumedAt: now } },
      { returnDocument: "after", session },
    );
    if (!code?.userId) return;

    const user = await User.findById(code.userId).session(session);
    if (!user || !user.isActive || !user.emailVerified) return;

    const refreshToken = await createRefreshTokenRecord(
      user,
      randomUUID(),
      session,
    );
    result = { user, refreshToken };
  });

  if (!result) {
    clearOAuthExchangeCookie(res);
    throw ApiError.unauthorized("OAuth exchange code is invalid or expired");
  }

  clearOAuthExchangeCookie(res);
  return setSessionResponse(res, result.user, result.refreshToken);
};
