import { randomUUID } from "node:crypto";
import mongoose from "mongoose";
import { OAUTH_PROVIDERS, USER_ROLES } from "./auth.constants.js";
import {
  comparePassword as comparePasswordHash,
  hashPassword as hashPasswordValue,
} from "./utils/password.util.js";
import { isValidTimeZone } from "../../common/utils/date.util.js";

const { Schema } = mongoose;

const oauthAccountSchema = new Schema(
  {
    provider: { type: String, enum: OAUTH_PROVIDERS, required: true },
    providerId: { type: String, required: true, trim: true },
  },
  { _id: false },
);

const hidePrivateFields = (_document, value) => {
  delete value.password;
  delete value.__v;
  return value;
};

const userSchema = new Schema(
  {
    _id: { type: String, default: () => randomUUID() },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 255,
    },
    name: { type: String, trim: true, maxlength: 100 },
    timezone: {
      type: String,
      default: "UTC",
      validate: {
        validator: isValidTimeZone,
        message: "timezone must be a valid IANA time zone",
      },
    },
    theme: {
      type: String,
      enum: ["system", "light", "dark"],
      default: "system",
    },
    password: {
      type: String,
      select: false,
      minlength: 12,
      validate: {
        validator: (password) =>
          !password || Buffer.byteLength(password, "utf8") <= 72,
        message: "Password must not exceed 72 UTF-8 bytes",
      },
    },
    oauthAccounts: {
      type: [oauthAccountSchema],
      default: [],
      validate: {
        validator: (accounts) => {
          const identities = accounts.map(
            ({ provider, providerId }) => `${provider}:${providerId}`,
          );
          return new Set(identities).size === identities.length;
        },
        message: "An OAuth account cannot be linked more than once",
      },
    },
    role: { type: String, enum: USER_ROLES, default: "user", required: true },
    emailVerified: { type: Boolean, default: false },
    emailVerifiedAt: { type: Date, default: null },
    isActive: { type: Boolean, default: true },
    tokenVersion: { type: Number, default: 0, min: 0 },
    lastLoginAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    toJSON: { transform: hidePrivateFields },
    toObject: { transform: hidePrivateFields },
  },
);

userSchema.index(
  { "oauthAccounts.provider": 1, "oauthAccounts.providerId": 1 },
  {
    unique: true,
    partialFilterExpression: { "oauthAccounts.providerId": { $exists: true } },
  },
);

userSchema.pre("save", async function hashPassword() {
  if (!this.isModified("password") || !this.password) {
    return;
  }

  this.password = await hashPasswordValue(this.password);
});

userSchema.methods.comparePassword = function comparePassword(
  candidatePassword,
) {
  return comparePasswordHash(candidatePassword, this.password);
};

const User = mongoose.models.User || mongoose.model("User", userSchema);

export default User;
