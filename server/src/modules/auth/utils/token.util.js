import {
  createHash,
  randomBytes,
  randomUUID,
  timingSafeEqual,
} from "node:crypto";
import jwt from "jsonwebtoken";
import envConfig from "../../../common/config/envConfig.js";
import { ACCESS_TOKEN_TTL } from "../auth.constants.js";

export const createOpaqueToken = () => randomBytes(32).toString("base64url");

export const hashToken = (token) =>
  createHash("sha256").update(token, "utf8").digest("hex");

export const createAccessToken = (user) =>
  jwt.sign(
    { tokenVersion: user.tokenVersion, tokenType: "access" },
    envConfig.JWT_ACCESS_SECRET,
    {
      algorithm: "HS256",
      subject: String(user._id),
      issuer: envConfig.JWT_ISSUER,
      audience: envConfig.JWT_AUDIENCE,
      expiresIn: ACCESS_TOKEN_TTL,
      jwtid: randomUUID(),
    },
  );

export const safeTokenCompare = (first, second) => {
  if (typeof first !== "string" || typeof second !== "string") {
    return false;
  }

  const firstBuffer = Buffer.from(first);
  const secondBuffer = Buffer.from(second);

  return (
    firstBuffer.length === secondBuffer.length &&
    timingSafeEqual(firstBuffer, secondBuffer)
  );
};
