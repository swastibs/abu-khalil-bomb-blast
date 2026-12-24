import ApiError from "../../../common/utils/apiError.js";
import envConfig from "../../../common/config/envConfig.js";
import { CSRF_COOKIE_NAME } from "../utils/cookie.util.js";
import { safeTokenCompare } from "../utils/token.util.js";

export const requireTrustedOrigin = (req, res, next) => {
  const origin = req.get("origin");

  if (
    !origin &&
    req.method === "GET" &&
    req.path === "/csrf-token" &&
    envConfig.CORS_ORIGINS.includes(`${req.protocol}://${req.get("host")}`)
  ) {
    return next();
  }

  if (!origin || !envConfig.CORS_ORIGINS.includes(origin)) {
    return next(ApiError.forbidden("Request origin is not allowed"));
  }

  return next();
};

export const requireCsrfToken = (req, res, next) => {
  const cookieToken = req.cookies?.[CSRF_COOKIE_NAME];
  const headerToken = req.get("x-csrf-token");

  if (!safeTokenCompare(cookieToken, headerToken)) {
    return next(ApiError.forbidden("Invalid CSRF token"));
  }

  return next();
};
