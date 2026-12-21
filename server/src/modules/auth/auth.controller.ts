import crypto from "node:crypto";
import bcrypt from "bcrypt";
import jwt, { type SignOptions } from "jsonwebtoken";
import { type NextFunction, type Request, type Response } from "express";
import { envConfig } from "../../common/config/envConfig.js";
import {
  ACCOUNT_STATUS,
  AUTH_PROVIDERS,
  SUBSCRIPTION_PLANS,
  USER_ROLES,
} from "../../common/constants/auth.constants.js";
import ApiError from "../../common/utils/apiError.js";
import ApiResponse from "../../common/utils/apiResponse.js";
import type {
  ForgotPasswordInput,
  LoginInput,
  RefreshTokenInput,
  RegisterInput,
  ResetPasswordInput,
} from "./auth.dto.js";
import UserModel, {
  type IUser,
  type RefreshTokenSession,
} from "./auth.model.js";
import type { JwtAccessPayload } from "./auth.passport.js";

interface JwtRefreshPayload {
  sub: string;
  jti: string;
  tokenVersion: number;
  type: "refresh";
}

const MAX_FAILED_ATTEMPTS = 5;
const LOCK_DURATION_MS = 15 * 60 * 1000;
const EMAIL_VERIFY_TTL_MS = 24 * 60 * 60 * 1000;
const PASSWORD_RESET_TTL_MS = 30 * 60 * 1000;

function getAuthUserId(req: Request): string | null {
  return req.user?.id ?? null;
}

function hashToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

function parseDurationToMs(duration: string, fallbackMs: number): number {
  const match = /^(\d+)([smhd])$/.exec(duration.trim());
  if (!match) return fallbackMs;
  const value = Number(match[1]);
  const unit = match[2];
  if (!unit) return fallbackMs;

  const multipliers: Record<"s" | "m" | "h" | "d", number> = {
    s: 1000,
    m: 60_000,
    h: 3_600_000,
    d: 86_400_000,
  };
  return value * multipliers[unit as "s" | "m" | "h" | "d"];
}

function serializeUser(user: IUser) {
  return {
    id: String(user._id),
    email: user.email,
    name: user.name ?? null,
    role: user.role,
    plan: user.plan,
    status: user.status,
    primaryProvider: user.primaryProvider,
    isEmailVerified: user.isEmailVerified,
    lastLoginAt: user.lastLoginAt ?? null,
    createdAt: user.createdAt,
  };
}

function createTokenPair(user: IUser, req: Request) {
  const accessPayload: JwtAccessPayload = {
    sub: String(user._id),
    role: user.role,
    plan: user.plan,
    tokenVersion: user.tokenVersion,
  };

  const accessOptions: SignOptions = {
    expiresIn: envConfig.JWT_ACCESS_EXPIRES_IN as NonNullable<
      SignOptions["expiresIn"]
    >,
    issuer: envConfig.JWT_ISSUER,
    audience: envConfig.JWT_AUDIENCE,
    algorithm: "HS256",
  };

  const accessToken = jwt.sign(
    accessPayload,
    envConfig.JWT_ACCESS_SECRET,
    accessOptions,
  );

  const tokenId = crypto.randomUUID();
  const refreshPayload: JwtRefreshPayload = {
    sub: String(user._id),
    jti: tokenId,
    tokenVersion: user.tokenVersion,
    type: "refresh",
  };

  const refreshOptions: SignOptions = {
    expiresIn: envConfig.JWT_REFRESH_EXPIRES_IN as NonNullable<
      SignOptions["expiresIn"]
    >,
    issuer: envConfig.JWT_ISSUER,
    audience: envConfig.JWT_AUDIENCE,
    algorithm: "HS256",
  };

  const refreshToken = jwt.sign(
    refreshPayload,
    envConfig.JWT_REFRESH_SECRET,
    refreshOptions,
  );

  const now = new Date();
  const refreshTtlMs = parseDurationToMs(
    envConfig.JWT_REFRESH_EXPIRES_IN,
    7 * 24 * 60 * 60 * 1000,
  );
  const userAgent = req.get("user-agent");
  const ipAddress = req.ip;

  const refreshSession: RefreshTokenSession = {
    tokenId,
    tokenHash: hashToken(refreshToken),
    expiresAt: new Date(now.getTime() + refreshTtlMs),
    createdAt: now,
    ...(userAgent !== undefined ? { userAgent } : {}),
    ...(ipAddress !== undefined ? { ipAddress } : {}),
  };

  return { accessToken, refreshToken, refreshSession };
}

function issueTokenPair(user: IUser, req: Request) {
  const { refreshSession, ...tokens } = createTokenPair(user, req);
  const now = new Date();
  const refreshSessions = user.refreshTokens ?? [];
  const activeSessions = refreshSessions.filter(
    (session) => !session.revokedAt && session.expiresAt > now,
  );

  const retainedActiveSessionCount = Math.max(
    0,
    envConfig.MAX_REFRESH_SESSIONS_PER_USER - 1,
  );
  const retainedRevokedSessions = refreshSessions.filter(
    (session) => session.revokedAt && session.expiresAt > now,
  );
  const evictedSessions = activeSessions
    .slice(0, Math.max(0, activeSessions.length - retainedActiveSessionCount));
  for (const session of evictedSessions) {
    session.revokedAt = now;
  }
  const cappedSessions = activeSessions.slice(
    Math.max(0, activeSessions.length - retainedActiveSessionCount),
  );

  user.refreshTokens = [
    ...retainedRevokedSessions,
    ...evictedSessions,
    ...cappedSessions,
    refreshSession,
  ];

  return tokens;
}

function isDuplicateKeyError(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    err.code === 11000
  );
}

export async function register(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const { email, password, name } = req.body as RegisterInput;

    const existing = await UserModel.findOne({ email }).lean();
    if (existing) {
      return next(ApiError.conflict("Email is already registered"));
    }

    const passwordHash = await bcrypt.hash(
      password,
      envConfig.BCRYPT_SALT_ROUNDS,
    );
    const rawVerifyToken = crypto.randomBytes(32).toString("hex");

    const user = new UserModel({
      email,
      passwordHash,
      ...(name !== undefined ? { name } : {}),
      role: USER_ROLES.USER,
      plan: SUBSCRIPTION_PLANS.FREE,
      status: ACCOUNT_STATUS.ACTIVE,
      primaryProvider: AUTH_PROVIDERS.LOCAL,
      isEmailVerified: false,
      emailVerificationTokenHash: hashToken(rawVerifyToken),
      emailVerificationExpiresAt: new Date(Date.now() + EMAIL_VERIFY_TTL_MS),
      tokenVersion: 0,
      refreshTokens: [],
    });

    const tokens = issueTokenPair(user, req);
    user.lastLoginAt = new Date();
    await user.save();

    return ApiResponse.created(res, "Account registered successfully", {
      user: serializeUser(user),
      ...tokens,
      ...(envConfig.NODE_ENV !== "production"
        ? { verificationToken: rawVerifyToken }
        : {}),
    });
  } catch (err) {
    if (isDuplicateKeyError(err)) {
      return next(ApiError.conflict("Email is already registered"));
    }
    return next(err);
  }
}

export async function login(req: Request, res: Response, next: NextFunction) {
  try {
    const { email, password } = req.body as LoginInput;

    const user = await UserModel.findOne({ email }).select(
      "+passwordHash +failedLoginAttempts +lockUntil +refreshTokens",
    );

    if (!user) {
      return next(ApiError.unauthorized("Invalid email or password"));
    }

    if (user.status !== ACCOUNT_STATUS.ACTIVE) {
      return next(ApiError.forbidden("Account is not active"));
    }

    if (user.lockUntil && user.lockUntil > new Date()) {
      return next(
        ApiError.unauthorized("Account temporarily locked. Try again later."),
      );
    }

    if (!user.passwordHash) {
      return next(
        ApiError.badRequest(
          "This account uses OAuth sign-in. Link or set a password first.",
        ),
      );
    }

    const passwordMatches = await bcrypt.compare(password, user.passwordHash);
    if (!passwordMatches) {
      user.failedLoginAttempts = (user.failedLoginAttempts ?? 0) + 1;
      if (user.failedLoginAttempts >= MAX_FAILED_ATTEMPTS) {
        user.lockUntil = new Date(Date.now() + LOCK_DURATION_MS);
        user.failedLoginAttempts = 0;
      }
      await user.save();
      return next(ApiError.unauthorized("Invalid email or password"));
    }

    user.failedLoginAttempts = 0;
    user.set("lockUntil", undefined);
    user.lastLoginAt = new Date();

    const tokens = issueTokenPair(user, req);
    await user.save();

    return ApiResponse.ok(res, "Logged in successfully", {
      user: serializeUser(user),
      ...tokens,
    });
  } catch (err) {
    return next(err);
  }
}

export async function refresh(req: Request, res: Response, next: NextFunction) {
  try {
    const { refreshToken } = req.body as RefreshTokenInput;

    let decoded: JwtRefreshPayload;
    try {
      decoded = jwt.verify(refreshToken, envConfig.JWT_REFRESH_SECRET, {
        issuer: envConfig.JWT_ISSUER,
        audience: envConfig.JWT_AUDIENCE,
        algorithms: ["HS256"],
      }) as JwtRefreshPayload;
    } catch {
      return next(ApiError.unauthorized("Invalid or expired refresh token"));
    }

    if (decoded.type !== "refresh" || !decoded.sub || !decoded.jti) {
      return next(ApiError.unauthorized("Malformed refresh token"));
    }

    const user = await UserModel.findById(decoded.sub).select("+refreshTokens");
    if (!user || user.status !== ACCOUNT_STATUS.ACTIVE) {
      return next(ApiError.unauthorized("Session is no longer valid"));
    }

    if (user.tokenVersion !== decoded.tokenVersion) {
      return next(ApiError.unauthorized("Refresh token has been revoked"));
    }

    const incomingHash = hashToken(refreshToken);
    const session = user.refreshTokens.find((s) => s.tokenId === decoded.jti);

    if (!session) {
      return next(ApiError.unauthorized("Refresh session not found"));
    }

    if (session.revokedAt) {
      await UserModel.updateOne(
        { _id: user._id, tokenVersion: decoded.tokenVersion },
        { $inc: { tokenVersion: 1 }, $set: { refreshTokens: [] } },
      );
      return next(
        ApiError.unauthorized(
          "Refresh token reuse detected. All sessions revoked.",
        ),
      );
    }

    const now = new Date();
    if (session.tokenHash !== incomingHash || session.expiresAt <= now) {
      return next(ApiError.unauthorized("Invalid or expired refresh token"));
    }

    const { refreshSession, ...tokens } = createTokenPair(user, req);
    const rotation = await UserModel.updateOne(
      {
        _id: user._id,
        status: ACCOUNT_STATUS.ACTIVE,
        tokenVersion: decoded.tokenVersion,
        refreshTokens: {
          $elemMatch: {
            tokenId: decoded.jti,
            tokenHash: incomingHash,
            revokedAt: { $exists: false },
            expiresAt: { $gt: now },
          },
        },
      },
      [
        {
          $set: {
            refreshTokens: {
              $concatArrays: [
                {
                  $map: {
                    input: "$refreshTokens",
                    as: "session",
                    in: {
                      $cond: [
                        { $eq: ["$$session.tokenId", decoded.jti] },
                        { $mergeObjects: ["$$session", { revokedAt: now }] },
                        "$$session",
                      ],
                    },
                  },
                },
                [refreshSession],
              ],
            },
          },
        },
      ],
    );

    if (rotation.modifiedCount !== 1) {
      const reuseRevocation = await UserModel.updateOne(
        { _id: user._id, tokenVersion: decoded.tokenVersion },
        { $inc: { tokenVersion: 1 }, $set: { refreshTokens: [] } },
      );
      return next(
        ApiError.unauthorized(
          reuseRevocation.modifiedCount === 1
            ? "Refresh token reuse detected. All sessions revoked."
            : "Refresh token has been revoked",
        ),
      );
    }

    await UserModel.updateOne(
      { _id: user._id },
      { $pull: { refreshTokens: { expiresAt: { $lte: now } } } },
    );

    return ApiResponse.ok(res, "Tokens rotated successfully", {
      user: serializeUser(user),
      ...tokens,
    });
  } catch (err) {
    return next(err);
  }
}

export async function logout(req: Request, res: Response, next: NextFunction) {
  try {
    const { refreshToken } = req.body as RefreshTokenInput;

    let decoded: JwtRefreshPayload | null = null;
    try {
      decoded = jwt.verify(refreshToken, envConfig.JWT_REFRESH_SECRET, {
        issuer: envConfig.JWT_ISSUER,
        audience: envConfig.JWT_AUDIENCE,
        algorithms: ["HS256"],
        ignoreExpiration: true,
      }) as JwtRefreshPayload;
    } catch {
      return ApiResponse.ok(res, "Logged out successfully");
    }

    if (!decoded?.sub || !decoded.jti) {
      return ApiResponse.ok(res, "Logged out successfully");
    }

    const user = await UserModel.findById(decoded.sub).select("+refreshTokens");
    if (user) {
      const session = user.refreshTokens.find(
        (s) => s.tokenId === decoded!.jti,
      );
      if (session && !session.revokedAt) {
        session.revokedAt = new Date();
        await user.save();
      }
    }

    return ApiResponse.ok(res, "Logged out successfully");
  } catch (err) {
    return next(err);
  }
}

export async function logoutAll(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const userId = getAuthUserId(req);
    if (!userId) {
      return next(ApiError.unauthorized("Authentication required"));
    }

    const user = await UserModel.findById(userId).select("+refreshTokens");
    if (!user) {
      return next(ApiError.notFound("User not found"));
    }

    user.tokenVersion += 1;
    user.refreshTokens = [];
    await user.save();

    return ApiResponse.ok(res, "Logged out from all devices");
  } catch (err) {
    return next(err);
  }
}

export async function me(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = getAuthUserId(req);
    if (!userId) {
      return next(ApiError.unauthorized("Authentication required"));
    }

    const user = await UserModel.findById(userId);
    if (!user) {
      return next(ApiError.notFound("User not found"));
    }

    return ApiResponse.ok(res, "Profile fetched", {
      user: serializeUser(user),
    });
  } catch (err) {
    return next(err);
  }
}

export async function sessions(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const userId = getAuthUserId(req);
    if (!userId) {
      return next(ApiError.unauthorized("Authentication required"));
    }

    const user = await UserModel.findById(userId).select("+refreshTokens");
    if (!user) {
      return next(ApiError.notFound("User not found"));
    }

    const now = new Date();
    const activeSessions = user.refreshTokens
      .filter((s) => !s.revokedAt && s.expiresAt > now)
      .map((s) => ({
        tokenId: s.tokenId,
        userAgent: s.userAgent ?? null,
        ipAddress: s.ipAddress ?? null,
        createdAt: s.createdAt,
        expiresAt: s.expiresAt,
      }));

    return ApiResponse.ok(res, "Active sessions fetched", {
      sessions: activeSessions,
    });
  } catch (err) {
    return next(err);
  }
}

export async function revokeSession(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const userId = getAuthUserId(req);
    if (!userId) {
      return next(ApiError.unauthorized("Authentication required"));
    }

    const sessionId = req.params.sessionId;
    if (!sessionId) {
      return next(ApiError.badRequest("Session ID is required"));
    }

    const user = await UserModel.findById(userId).select("+refreshTokens");
    if (!user) {
      return next(ApiError.notFound("User not found"));
    }

    const session = user.refreshTokens.find((s) => s.tokenId === sessionId);
    if (!session) {
      return next(ApiError.notFound("Session not found"));
    }

    session.revokedAt = new Date();
    await user.save();

    return ApiResponse.ok(res, "Session revoked");
  } catch (err) {
    return next(err);
  }
}

export async function forgotPassword(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const { email } = req.body as ForgotPasswordInput;

    const user = await UserModel.findOne({ email }).select(
      "+passwordResetTokenHash +passwordResetExpiresAt",
    );

    if (!user || user.status !== ACCOUNT_STATUS.ACTIVE) {
      return ApiResponse.ok(
        res,
        "If an account exists with that email, a reset link has been sent",
      );
    }

    const rawResetToken = crypto.randomBytes(32).toString("hex");
    user.passwordResetTokenHash = hashToken(rawResetToken);
    user.passwordResetExpiresAt = new Date(Date.now() + PASSWORD_RESET_TTL_MS);
    await user.save();

    return ApiResponse.ok(
      res,
      "If an account exists with that email, a reset link has been sent",
      envConfig.NODE_ENV !== "production"
        ? { resetToken: rawResetToken }
        : null,
    );
  } catch (err) {
    return next(err);
  }
}

export async function resetPassword(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const { token, newPassword } = req.body as ResetPasswordInput;
    const tokenHash = hashToken(token);

    const user = await UserModel.findOne({
      passwordResetTokenHash: tokenHash,
      passwordResetExpiresAt: { $gt: new Date() },
    }).select(
      "+passwordHash +passwordResetTokenHash +passwordResetExpiresAt +refreshTokens",
    );

    if (!user) {
      return next(ApiError.badRequest("Invalid or expired reset token"));
    }

    user.passwordHash = await bcrypt.hash(
      newPassword,
      envConfig.BCRYPT_SALT_ROUNDS,
    );
    user.set("passwordResetTokenHash", undefined);
    user.set("passwordResetExpiresAt", undefined);
    user.tokenVersion += 1;
    user.refreshTokens = [];
    await user.save();

    return ApiResponse.ok(
      res,
      "Password reset successful. Please sign in again.",
    );
  } catch (err) {
    return next(err);
  }
}

export async function requestEmailVerification(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const userId = getAuthUserId(req);
    if (!userId) {
      return next(ApiError.unauthorized("Authentication required"));
    }

    const user = await UserModel.findById(userId).select(
      "+emailVerificationTokenHash +emailVerificationExpiresAt",
    );
    if (!user) {
      return next(ApiError.notFound("User not found"));
    }

    if (user.isEmailVerified) {
      return ApiResponse.ok(res, "Email is already verified");
    }

    const rawToken = crypto.randomBytes(32).toString("hex");
    user.emailVerificationTokenHash = hashToken(rawToken);
    user.emailVerificationExpiresAt = new Date(
      Date.now() + EMAIL_VERIFY_TTL_MS,
    );
    await user.save();

    return ApiResponse.ok(
      res,
      "Verification token generated",
      envConfig.NODE_ENV !== "production"
        ? { verificationToken: rawToken }
        : null,
    );
  } catch (err) {
    return next(err);
  }
}

export async function verifyEmail(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const token =
      typeof req.body?.token === "string"
        ? req.body.token.trim()
        : typeof req.query?.token === "string"
          ? req.query.token.trim()
          : "";

    if (!token) {
      return next(ApiError.badRequest("Verification token is required"));
    }

    const tokenHash = hashToken(token);
    const user = await UserModel.findOne({
      emailVerificationTokenHash: tokenHash,
      emailVerificationExpiresAt: { $gt: new Date() },
    }).select("+emailVerificationTokenHash +emailVerificationExpiresAt");

    if (!user) {
      return next(ApiError.badRequest("Invalid or expired verification token"));
    }

    user.isEmailVerified = true;
    user.set("emailVerificationTokenHash", undefined);
    user.set("emailVerificationExpiresAt", undefined);
    await user.save();

    return ApiResponse.ok(res, "Email verified successfully");
  } catch (err) {
    return next(err);
  }
}
