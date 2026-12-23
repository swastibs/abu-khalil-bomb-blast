export const USER_ROLES = Object.freeze(["user", "team_admin", "admin"]);
export const OAUTH_PROVIDERS = Object.freeze(["google", "github", "linkedin"]);
export const ACCESS_TOKEN_TTL = "15m";
export const REFRESH_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export const EMAIL_VERIFICATION_TTL_MS = 30 * 60 * 1000;
export const PASSWORD_RESET_TTL_MS = 15 * 60 * 1000;
export const OAUTH_STATE_TTL_MS = 10 * 60 * 1000;
export const OAUTH_EXCHANGE_TTL_MS = 60 * 1000;
