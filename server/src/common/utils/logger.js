import pino from "pino";
import envConfig from "../config/envConfig.js";

const logger = pino({
  level: envConfig.LOG_LEVEL,
  base: {
    service: "atomictask-api",
    environment: envConfig.NODE_ENV,
  },
  timestamp: pino.stdTimeFunctions.isoTime,
  redact: {
    paths: [
      "req.headers.authorization",
      "req.headers.cookie",
      "req.headers['set-cookie']",
      "res.headers['set-cookie']",
      "password",
      "passwordHash",
      "token",
      "tokenHash",
      "refreshToken",
      "refreshTokenHash",
      "accessToken",
      "authorization",
      "cookie",
    ],
    censor: "[REDACTED]",
  },
});

export default logger;
