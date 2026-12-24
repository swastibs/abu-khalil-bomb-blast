import { randomBytes } from "node:crypto";
import envConfig from "../../../common/config/envConfig.js";

export const REFRESH_COOKIE_NAME = "refreshToken";
export const CSRF_COOKIE_NAME = "csrfToken";
export const OAUTH_EXCHANGE_COOKIE_NAME = "oauthExchange";

const authCookiePath = `${envConfig.API_PREFIX}/auth`;
const cookieDefaults = {
  secure: envConfig.COOKIE_SECURE,
  sameSite: envConfig.COOKIE_SAME_SITE,
  path: authCookiePath,
};

export const issueCsrfToken = (res) => {
  const token = randomBytes(32).toString("base64url");
  res.cookie(CSRF_COOKIE_NAME, token, {
    ...cookieDefaults,
    httpOnly: true,
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
  return token;
};

export const setRefreshCookie = (res, token, maxAge) => {
  res.cookie(REFRESH_COOKIE_NAME, token, {
    ...cookieDefaults,
    httpOnly: true,
    maxAge,
  });
};

export const setOAuthExchangeCookie = (res, token, maxAge) => {
  res.cookie(OAUTH_EXCHANGE_COOKIE_NAME, token, {
    ...cookieDefaults,
    httpOnly: true,
    maxAge,
  });
};

export const clearOAuthExchangeCookie = (res) => {
  res.clearCookie(OAUTH_EXCHANGE_COOKIE_NAME, {
    ...cookieDefaults,
    httpOnly: true,
  });
};

export const clearAuthCookies = (res) => {
  res.clearCookie(REFRESH_COOKIE_NAME, {
    ...cookieDefaults,
    httpOnly: true,
  });
  res.clearCookie(CSRF_COOKIE_NAME, {
    ...cookieDefaults,
    httpOnly: true,
  });
  clearOAuthExchangeCookie(res);
};
