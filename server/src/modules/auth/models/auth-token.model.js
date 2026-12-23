import { randomUUID } from "node:crypto";
import mongoose from "mongoose";

const { Schema } = mongoose;

export const AUTH_TOKEN_PURPOSES = Object.freeze([
  "verify_email",
  "reset_password",
  "oauth_exchange",
  "oauth_state",
]);

const authTokenSchema = new Schema(
  {
    _id: { type: String, default: () => randomUUID() },
    userId: { type: String, ref: "User", default: null },
    purpose: {
      type: String,
      enum: AUTH_TOKEN_PURPOSES,
      required: true,
    },
    tokenHash: { type: String, required: true, unique: true, select: false },
    expiresAt: { type: Date, required: true },
    consumedAt: { type: Date, default: null },
    metadata: { type: Schema.Types.Mixed, default: () => ({}) },
  },
  { timestamps: true },
);

authTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const AuthToken =
  mongoose.models.AuthToken || mongoose.model("AuthToken", authTokenSchema);

export default AuthToken;
