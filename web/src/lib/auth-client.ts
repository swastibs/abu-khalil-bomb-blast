export interface AuthUser {
  id: string;
  email: string;
  name: string | null;
  timezone: string;
  theme: "system" | "light" | "dark";
}

interface ApiEnvelope<T> {
  success: boolean;
  message: string;
  data: T | null;
}

interface SessionData {
  csrfToken: string;
  user: AuthUser;
}

export class AuthApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "AuthApiError";
  }
}

const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8080/api/v1"
).replace(/\/+$/, "");
const AUTH_URL = `${API_BASE_URL}/auth`;
const AUTH_COOKIE_LOCK = "atomictask:auth-cookie-rotation:v1";
const TOKEN_EXPIRY_SKEW_MS = 45_000;

let accessToken: string | null = null;
let accessTokenExpiresAt = 0;
let refreshInFlight: Promise<string> | null = null;
let localCookieQueue: Promise<void> = Promise.resolve();

const buildHeaders = (init?: RequestInit) => {
  const headers = new Headers(init?.headers);
  headers.set("Accept", "application/json");
  if (init?.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  return headers;
};

const parseEnvelope = async <T>(
  response: Response,
): Promise<ApiEnvelope<T>> => {
  if (!response.headers.get("content-type")?.includes("application/json")) {
    throw new AuthApiError(
      `The API returned an unexpected response (${response.status}).`,
      response.status,
    );
  }

  const envelope = (await response.json()) as ApiEnvelope<T>;
  if (!response.ok || envelope.success !== true) {
    throw new AuthApiError(
      envelope.message || "The request could not be completed.",
      response.status,
    );
  }
  return envelope;
};

const apiRequest = async <T>(
  url: string,
  init: RequestInit = {},
): Promise<ApiEnvelope<T>> => {
  const response = await fetch(url, {
    ...init,
    headers: buildHeaders(init),
    credentials: "include",
  });
  return parseEnvelope<T>(response);
};

const withLocalCookieLock = async <T>(
  operation: () => Promise<T>,
): Promise<T> => {
  const result = localCookieQueue.then(operation, operation);
  localCookieQueue = result.then(
    () => undefined,
    () => undefined,
  );
  return result;
};

const withCookieLock = <T>(
  operation: () => Promise<T>,
  requireCrossTabLock = false,
): Promise<T> => {
  if (typeof navigator !== "undefined" && navigator.locks) {
    return new Promise<T>((resolve, reject) => {
      navigator.locks
        .request(AUTH_COOKIE_LOCK, { mode: "exclusive" }, () =>
          operation().then(resolve, reject),
        )
        .catch(reject);
    });
  }
  if (requireCrossTabLock) {
    return Promise.reject(
      new Error(
        "Secure session renewal requires a browser with Web Locks support. Please sign in again in a supported browser.",
      ),
    );
  }
  return withLocalCookieLock(operation);
};

const readAccessToken = (response: Response) => {
  const authorization = response.headers.get("Authorization");
  const token = authorization?.match(/^Bearer ([^\s]+)$/i)?.[1];
  if (!token) {
    throw new AuthApiError(
      "The API did not return an access token.",
      response.status,
    );
  }

  const payload = token.split(".")[1];
  if (!payload) {
    throw new AuthApiError("The API returned an invalid access token.", 502);
  }
  const normalizedPayload = payload.replaceAll("-", "+").replaceAll("_", "/");
  const decoded = atob(
    normalizedPayload.padEnd(Math.ceil(normalizedPayload.length / 4) * 4, "="),
  );
  const expirySeconds = Number(
    (JSON.parse(decoded) as { exp?: unknown }).exp,
  );
  if (!Number.isFinite(expirySeconds)) {
    throw new AuthApiError("The API returned an invalid access token.", 502);
  }

  accessToken = token;
  accessTokenExpiresAt = expirySeconds * 1000;
  return token;
};

const storeSession = (response: Response, data: SessionData | null) => {
  if (!data || typeof data.csrfToken !== "string" || !data.user) {
    throw new AuthApiError(
      "The API returned an incomplete session.",
      response.status,
    );
  }
  const token = readAccessToken(response);
  return { accessToken: token, user: data.user };
};

const fetchCsrfToken = async () => {
  const envelope = await apiRequest<{ csrfToken: string }>(
    `${AUTH_URL}/csrf-token`,
  );
  if (!envelope.data?.csrfToken) {
    throw new AuthApiError("The API did not issue a CSRF token.", 502);
  }
  return envelope.data.csrfToken;
};

const requestRefresh = async (): Promise<string> => {
  const csrfToken = await fetchCsrfToken();
  const response = await fetch(`${AUTH_URL}/refresh-token`, {
    method: "POST",
    headers: buildHeaders({
      method: "POST",
      body: "{}",
      headers: { "X-CSRF-Token": csrfToken },
    }),
    body: "{}",
    credentials: "include",
  });
  const envelope = await parseEnvelope<SessionData>(response);
  return storeSession(response, envelope.data).accessToken;
};

const tokenIsFresh = () =>
  accessToken !== null &&
  accessTokenExpiresAt > Date.now() + TOKEN_EXPIRY_SKEW_MS;

const refreshAccessToken = (rejectedToken?: string): Promise<string> => {
  if (refreshInFlight) return refreshInFlight;

  const pending = withCookieLock(
    async () => {
      if (tokenIsFresh() && accessToken !== rejectedToken) {
        return accessToken as string;
      }
      if (accessToken === rejectedToken) {
        accessToken = null;
        accessTokenExpiresAt = 0;
      }
      return requestRefresh();
    },
    true,
  );
  refreshInFlight = pending.finally(() => {
    refreshInFlight = null;
  });
  return refreshInFlight;
};

const getValidAccessToken = async () => {
  if (tokenIsFresh()) return accessToken as string;
  return refreshAccessToken(accessToken ?? undefined);
};

const authenticatedFetch = async (
  path: string,
  init: RequestInit = {},
): Promise<Response> => {
  let token = await getValidAccessToken();
  const send = () =>
    fetch(`${API_BASE_URL}${path}`, {
      ...init,
      headers: new Headers({
        ...Object.fromEntries(buildHeaders(init).entries()),
        Authorization: `Bearer ${token}`,
      }),
      credentials: "include",
    });

  let response = await send();
  if (response.status === 401) {
    token = await refreshAccessToken(token);
    response = await send();
  }
  return response;
};

export const authenticatedRequest = async <T>(
  path: string,
  init: RequestInit = {},
): Promise<ApiEnvelope<T>> =>
  parseEnvelope<T>(await authenticatedFetch(path, init));

export const authenticatedDownload = async (path: string) => {
  const response = await authenticatedFetch(path);
  if (!response.ok) {
    await parseEnvelope<never>(response);
    throw new AuthApiError("The download could not be completed.", response.status);
  }
  return response;
};

export const clearSession = () => {
  accessToken = null;
  accessTokenExpiresAt = 0;
};

const publicAuthRequest = async <T>(
  endpoint: string,
  body: object,
): Promise<ApiEnvelope<T>> =>
  apiRequest<T>(`${AUTH_URL}/${endpoint}`, {
    method: "POST",
    body: JSON.stringify(body),
  });

export const registerAccount = (input: { name: string; email: string }) =>
  publicAuthRequest<null>("register", input);

export const resendVerification = (email: string) =>
  publicAuthRequest<null>("resend-verification", { email });

export const verifyEmail = (input: { token: string; password: string }) =>
  publicAuthRequest<null>("verify-email", input);

export const requestPasswordReset = (email: string) =>
  publicAuthRequest<null>("forgot-password", { email });

export const resetPassword = (input: { token: string; password: string }) =>
  publicAuthRequest<null>("reset-password", input);

export const login = async (input: { email: string; password: string }) =>
  withCookieLock(async () => {
    const csrfToken = await fetchCsrfToken();
    const response = await fetch(`${AUTH_URL}/login`, {
      method: "POST",
      headers: buildHeaders({
        method: "POST",
        body: JSON.stringify(input),
        headers: { "X-CSRF-Token": csrfToken },
      }),
      body: JSON.stringify(input),
      credentials: "include",
    });
    const envelope = await parseEnvelope<SessionData>(response);
    return storeSession(response, envelope.data);
  });

export const exchangeOAuthSession = async () =>
  withCookieLock(async () => {
    const response = await fetch(`${AUTH_URL}/oauth/exchange`, {
      method: "POST",
      headers: buildHeaders({ method: "POST", body: "{}" }),
      body: "{}",
      credentials: "include",
    });
    const envelope = await parseEnvelope<SessionData>(response);
    return storeSession(response, envelope.data);
  });

export const getOAuthStartUrl = (provider: "google" | "github") =>
  `${AUTH_URL}/${provider}`;

export const getProfile = async () => {
  const envelope = await authenticatedRequest<{ user: AuthUser }>("/users/me");
  if (!envelope.data?.user) {
    throw new AuthApiError("The API did not return a user profile.", 502);
  }
  return envelope.data.user;
};

export const updateProfile = async (
  input: Partial<Pick<AuthUser, "name" | "timezone" | "theme">>,
) => {
  const envelope = await authenticatedRequest<{ user: AuthUser }>("/users/me", {
    method: "PATCH",
    body: JSON.stringify(input),
    headers: { "Content-Type": "application/json" },
  });
  if (!envelope.data?.user) {
    throw new AuthApiError("The API did not return a user profile.", 502);
  }
  return envelope.data.user;
};

export const logout = async () =>
  withCookieLock(async () => {
    const csrfToken = await fetchCsrfToken();
    await apiRequest<null>(`${AUTH_URL}/logout`, {
      method: "POST",
      body: "{}",
      headers: { "X-CSRF-Token": csrfToken },
    });
    accessToken = null;
    accessTokenExpiresAt = 0;
  });

export const getErrorMessage = (error: unknown) =>
  error instanceof Error
    ? error.message
    : "Something went wrong. Please try again.";
