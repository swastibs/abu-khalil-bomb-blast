import mongoose, { Schema, type Document, type Model } from "mongoose";
import {
  ACCOUNT_STATUS,
  AUTH_PROVIDERS,
  SUBSCRIPTION_PLANS,
  USER_ROLES,
  type AccountStatus,
  type AuthProvider,
  type SubscriptionPlan,
  type UserRole,
} from "../../common/constants/auth.constants.js";

export interface RefreshTokenSession {
  tokenId: string; // jti
  tokenHash: string; // SHA-256 hash of refresh token (never store raw)
  userAgent?: string;
  ipAddress?: string;
  expiresAt: Date;
  createdAt: Date;
  revokedAt?: Date;
}

export interface AuthProviderLink {
  provider: Exclude<AuthProvider, "local">;
  providerId: string;
}

export interface IUser extends Document {
  email: string;
  name?: string;
  passwordHash?: string; // omitted by default via select: false
  role: UserRole;
  plan: SubscriptionPlan;
  status: AccountStatus;
  primaryProvider: AuthProvider;
  providers: AuthProviderLink[];
  isEmailVerified: boolean;
  emailVerificationTokenHash?: string;
  emailVerificationExpiresAt?: Date;
  passwordResetTokenHash?: string;
  passwordResetExpiresAt?: Date;
  tokenVersion: number; // bump to revoke all access/session state globally
  refreshTokens: RefreshTokenSession[];
  failedLoginAttempts: number;
  lockUntil?: Date;
  lastLoginAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const refreshTokenSessionSchema = new Schema<RefreshTokenSession>(
  {
    tokenId: { type: String, required: true },
    tokenHash: { type: String, required: true },
    userAgent: { type: String },
    ipAddress: { type: String },
    expiresAt: { type: Date, required: true },
    createdAt: { type: Date, default: () => new Date() },
    revokedAt: { type: Date },
  },
  { _id: false },
);

const authProviderLinkSchema = new Schema<AuthProviderLink>(
  {
    provider: {
      type: String,
      enum: [
        AUTH_PROVIDERS.GOOGLE,
        AUTH_PROVIDERS.GITHUB,
        AUTH_PROVIDERS.LINKEDIN,
      ],
      required: true,
    },
    providerId: { type: String, required: true },
  },
  { _id: false },
);

const userSchema = new Schema<IUser>(
  {
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    name: {
      type: String,
      trim: true,
      maxlength: 120,
    },
    passwordHash: {
      type: String,
      select: false,
    },
    role: {
      type: String,
      enum: Object.values(USER_ROLES),
      default: USER_ROLES.USER,
      index: true,
    },
    plan: {
      type: String,
      enum: Object.values(SUBSCRIPTION_PLANS),
      default: SUBSCRIPTION_PLANS.FREE,
    },
    status: {
      type: String,
      enum: Object.values(ACCOUNT_STATUS),
      default: ACCOUNT_STATUS.ACTIVE,
      index: true,
    },
    primaryProvider: {
      type: String,
      enum: Object.values(AUTH_PROVIDERS),
      default: AUTH_PROVIDERS.LOCAL,
    },
    providers: {
      type: [authProviderLinkSchema],
      default: [],
    },
    isEmailVerified: {
      type: Boolean,
      default: false,
    },
    emailVerificationTokenHash: {
      type: String,
      select: false,
    },
    emailVerificationExpiresAt: {
      type: Date,
      select: false,
    },
    passwordResetTokenHash: {
      type: String,
      select: false,
    },
    passwordResetExpiresAt: {
      type: Date,
      select: false,
    },
    tokenVersion: {
      type: Number,
      default: 0,
    },
    refreshTokens: {
      type: [refreshTokenSessionSchema],
      default: [],
      select: false,
    },
    failedLoginAttempts: {
      type: Number,
      default: 0,
      select: false,
    },
    lockUntil: {
      type: Date,
      select: false,
    },
    lastLoginAt: {
      type: Date,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret: Record<string, unknown>) {
        delete ret.passwordHash;
        delete ret.refreshTokens;
        delete ret.emailVerificationTokenHash;
        delete ret.emailVerificationExpiresAt;
        delete ret.passwordResetTokenHash;
        delete ret.passwordResetExpiresAt;
        delete ret.failedLoginAttempts;
        delete ret.lockUntil;
        delete ret.__v;
        return ret;
      },
    },
  },
);

// Compound index for OAuth account linking lookups
userSchema.index(
  { "providers.provider": 1, "providers.providerId": 1 },
  { sparse: true },
);

// Mongo TTL indexes do not prune nested array dates; auth operations remove expired sessions.

const UserModel: Model<IUser> =
  mongoose.models.User ?? mongoose.model<IUser>("User", userSchema);

export default UserModel;
