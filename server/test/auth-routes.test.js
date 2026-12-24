import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { after, before, beforeEach, describe, it } from "node:test";
import mongoose from "mongoose";
import request from "supertest";
import envConfig from "../src/common/config/envConfig.js";
import app from "../src/app.js";
import User from "../src/modules/auth/auth.model.js";
import AuthToken from "../src/modules/auth/models/auth-token.model.js";
import RefreshToken from "../src/modules/auth/models/refresh-token.model.js";
import { assertSafeTestDatabase } from "../scripts/database-safety.js";
import { assertUniqueIndexesPresent } from "../src/common/config/db.js";
import {
  createAccessToken,
  hashToken,
} from "../src/modules/auth/utils/token.util.js";
import * as authController from "../src/modules/auth/auth.controller.js";

const AUTH_PATH = `${envConfig.API_PREFIX}/auth`;
const CLIENT_ORIGIN = "http://localhost:3000";
const AUTH_TEST_EMAILS = [
  "new@example.com",
  "pre-hijack@example.com",
  "verify@example.com",
  "login-limit@example.com",
  "other-login-limit@example.com",
  "reset@example.com",
  "oauth-only@example.com",
  "me-limit@example.com",
  "oauth-claim@example.com",
];
const authTestUsersQuery = {
  $or: [
    { email: { $regex: "^auth-" } },
    { email: { $in: AUTH_TEST_EMAILS } },
  ],
};

const getCsrfToken = async () => {
  const response = await request(app)
    .get(`${AUTH_PATH}/csrf-token`)
    .set("Origin", CLIENT_ORIGIN)
    .expect(200);
  return {
    token: response.body.data.csrfToken,
    cookie: response.headers["set-cookie"]
      .find((cookie) => cookie.startsWith("csrfToken="))
      .split(";")[0],
  };
};

const cookieFrom = (response, name) =>
  response.headers["set-cookie"]
    ?.find((cookie) => cookie.startsWith(`${name}=`))
    ?.split(";")[0];

const createUser = async ({
  email = `auth-${randomUUID()}@example.com`,
  password = "Strong-password-123",
  oauthAccounts = [],
} = {}) => {
  const user = new User({
    email,
    name: "Auth Test User",
    ...(password ? { password } : {}),
    emailVerified: true,
    emailVerifiedAt: new Date(),
    oauthAccounts,
  });

  await user.save();
  return user;
};

const createSession = async (user) => {
  const csrf = await getCsrfToken();
  const response = await request(app)
    .post(`${AUTH_PATH}/login`)
    .set("Origin", CLIENT_ORIGIN)
    .set("Cookie", csrf.cookie)
    .set("X-CSRF-Token", csrf.token)
    .send({ email: user.email, password: "Strong-password-123" })
    .expect(200);

  return {
    accessToken: response.headers.authorization.replace(/^Bearer /, ""),
    csrf,
    refreshCookie: cookieFrom(response, "refreshToken"),
  };
};

describe("authentication routes", () => {
  before(async () => {
    const testDatabaseUri = assertSafeTestDatabase(envConfig.MONGO_URI);
    await mongoose.connect(testDatabaseUri);
    await Promise.all([User.init(), AuthToken.init(), RefreshToken.init()]);
    await Promise.all(
      [User, AuthToken, RefreshToken].map(assertUniqueIndexesPresent),
    );
  });

  after(async () => {
    await User.deleteMany(authTestUsersQuery);
    await mongoose.disconnect();
  });

  beforeEach(async () => {
    await Promise.all([
      User.deleteMany(authTestUsersQuery),
      AuthToken.deleteMany({}),
      RefreshToken.deleteMany({}),
    ]);
  });

  it("rejects unknown fields and requests from untrusted origins", async () => {
    await request(app)
      .post(`${AUTH_PATH}/register`)
      .set("Origin", CLIENT_ORIGIN)
      .send({
        email: "new@example.com",
        name: "New User",
        password: "Strong-password-123",
        isAdmin: true,
      })
      .expect(400);

    await request(app)
      .post(`${AUTH_PATH}/register`)
      .send({
        email: "new@example.com",
        name: "New User",
      })
      .expect(403);
  });

  it("registers without disclosing whether the email is already in use", async () => {
    const body = {
      email: "new@example.com",
      name: "New User",
    };

    await request(app)
      .post(`${AUTH_PATH}/register`)
      .set("Origin", CLIENT_ORIGIN)
      .send({
        email: "attacker-controlled@example.com",
        name: "Attacker",
        password: "Attacker-password-123",
      })
      .expect(400);

    const first = await request(app)
      .post(`${AUTH_PATH}/register`)
      .set("Origin", CLIENT_ORIGIN)
      .send(body)
      .expect(202);
    const duplicate = await request(app)
      .post(`${AUTH_PATH}/register`)
      .set("Origin", CLIENT_ORIGIN)
      .send(body)
      .expect(202);

    assert.deepEqual(first.body, duplicate.body);
    assert.equal(await User.countDocuments({ email: body.email }), 1);
    assert.equal(
      (await User.findOne({ email: body.email }).select("+password")).password,
      undefined,
    );
  });

  it("replaces a pending signup password with the inbox owner's password", async () => {
    const user = await new User({
      email: "pre-hijack@example.com",
      name: "Pending User",
      password: "Attacker-password-123",
    }).save();
    const body = { email: user.email, name: "Inbox Owner" };

    await request(app)
      .post(`${AUTH_PATH}/register`)
      .set("Origin", CLIENT_ORIGIN)
      .send(body)
      .expect(202);

    const pendingUser = await User.findById(user._id).select("+password");
    assert.equal(pendingUser.password, undefined);

    const token = "inbox-owned-verification-token-value";
    await AuthToken.create({
      userId: user._id,
      purpose: "verify_email",
      tokenHash: hashToken(token),
      expiresAt: new Date(Date.now() + 60_000),
    });
    await request(app)
      .post(`${AUTH_PATH}/verify-email`)
      .set("Origin", CLIENT_ORIGIN)
      .send({ token, password: "Victim-password-123" })
      .expect(200);

    const verifiedUser = await User.findById(user._id).select("+password");
    assert.equal(await verifiedUser.comparePassword("Victim-password-123"), true);
    assert.equal(await verifiedUser.comparePassword("Attacker-password-123"), false);
  });

  it("verifies email once and sends indistinguishable resend responses", async () => {
    const user = await new User({
      email: "verify@example.com",
      name: "Verify User",
      password: "Strong-password-123",
    }).save();
    const token = "verification-token-value-that-is-long-enough";
    await AuthToken.create({
      userId: user._id,
      purpose: "verify_email",
      tokenHash: hashToken(token),
      expiresAt: new Date(Date.now() + 60_000),
    });

    await request(app)
      .post(`${AUTH_PATH}/verify-email`)
      .set("Origin", CLIENT_ORIGIN)
      .send({ token, password: "Inbox-owner-password-123" })
      .expect(200);
    await request(app)
      .post(`${AUTH_PATH}/verify-email`)
      .set("Origin", CLIENT_ORIGIN)
      .send({ token })
      .expect(400);
    assert.equal((await User.findById(user._id)).emailVerified, true);

    const existing = await request(app)
      .post(`${AUTH_PATH}/resend-verification`)
      .set("Origin", CLIENT_ORIGIN)
      .send({ email: user.email })
      .expect(202);
    const missing = await request(app)
      .post(`${AUTH_PATH}/resend-verification`)
      .set("Origin", CLIENT_ORIGIN)
      .send({ email: "missing@example.com" })
      .expect(202);
    assert.deepEqual(existing.body, missing.body);
  });

  it("requires CSRF for login and returns bearer access plus secure refresh cookies", async () => {
    const user = await createUser();
    const csrf = await getCsrfToken();

    await request(app)
      .post(`${AUTH_PATH}/login`)
      .set("Origin", CLIENT_ORIGIN)
      .set("Cookie", csrf.cookie)
      .send({ email: user.email, password: "Strong-password-123" })
      .expect(403);

    await request(app)
      .post(`${AUTH_PATH}/login`)
      .set("Origin", CLIENT_ORIGIN)
      .set("Cookie", csrf.cookie)
      .set("X-CSRF-Token", csrf.token)
      .send({ email: user.email, password: "incorrect-password" })
      .expect(401);

    const response = await request(app)
      .post(`${AUTH_PATH}/login`)
      .set("Origin", CLIENT_ORIGIN)
      .set("Cookie", csrf.cookie)
      .set("X-CSRF-Token", csrf.token)
      .send({ email: user.email, password: "Strong-password-123" })
      .expect(200);

    assert.match(response.headers.authorization, /^Bearer /);
    assert.match(
      response.headers["access-control-expose-headers"],
      /Authorization/i,
    );
    assert.equal(response.body.data.accessToken, undefined);
    assert.equal(response.body.data.refreshToken, undefined);
    assert.match(cookieFrom(response, "refreshToken"), /^refreshToken=/);
    assert.match(
      response.headers["set-cookie"].find((cookie) =>
        cookie.startsWith("refreshToken="),
      ),
      /HttpOnly/,
    );
    assert.match(
      response.headers["set-cookie"].find((cookie) =>
        cookie.startsWith("refreshToken="),
      ),
      /SameSite=Lax/i,
    );
  });

  it("does not allow refresh beyond the absolute session lifetime", async () => {
    const user = await createUser();
    const session = await createSession(user);
    const rawRefreshToken = session.refreshCookie.split("=")[1];

    await RefreshToken.updateOne(
      { tokenHash: hashToken(rawRefreshToken) },
      { $set: { sessionExpiresAt: new Date(Date.now() - 1_000) } },
    );

    await request(app)
      .post(`${AUTH_PATH}/refresh-token`)
      .set("Origin", CLIENT_ORIGIN)
      .set("Cookie", `${session.refreshCookie}; ${session.csrf.cookie}`)
      .set("X-CSRF-Token", session.csrf.token)
      .send({})
      .expect(401);
  });

  it("limits failed login attempts by account without locking another account", async () => {
    const user = await createUser({ email: "login-limit@example.com" });
    const otherUser = await createUser({ email: "other-login-limit@example.com" });
    const csrf = await getCsrfToken();
    const login = (email) =>
      request(app)
        .post(`${AUTH_PATH}/login`)
        .set("Origin", CLIENT_ORIGIN)
        .set("Cookie", csrf.cookie)
        .set("X-CSRF-Token", csrf.token)
        .send({ email, password: "incorrect-password" });

    for (let attempt = 0; attempt < 5; attempt += 1) {
      await login(user.email).expect(401);
    }
    await login(user.email).expect(429);
    await login(otherUser.email).expect(401);
  });

  it("rotates refresh tokens and revokes the family after reuse", async () => {
    const user = await createUser();
    const session = await createSession(user);
    const originalRefresh = session.refreshCookie;
    const rotated = await request(app)
      .post(`${AUTH_PATH}/refresh-token`)
      .set("Origin", CLIENT_ORIGIN)
      .set("Cookie", `${originalRefresh}; ${session.csrf.cookie}`)
      .set("X-CSRF-Token", session.csrf.token)
      .send({})
      .expect(200);
    const nextRefresh = cookieFrom(rotated, "refreshToken");

    assert.ok(nextRefresh);
    assert.notEqual(nextRefresh, originalRefresh);

    await request(app)
      .post(`${AUTH_PATH}/refresh-token`)
      .set("Origin", CLIENT_ORIGIN)
      .set("Cookie", `${originalRefresh}; ${session.csrf.cookie}`)
      .set("X-CSRF-Token", session.csrf.token)
      .send({})
      .expect(401);
    await request(app)
      .post(`${AUTH_PATH}/refresh-token`)
      .set("Origin", CLIENT_ORIGIN)
      .set("Cookie", `${nextRefresh}; ${session.csrf.cookie}`)
      .set("X-CSRF-Token", session.csrf.token)
      .send({})
      .expect(401);
    assert.equal(
      await RefreshToken.countDocuments({
        userId: user._id,
        revokedAt: { $ne: null },
      }),
      2,
    );
  });

  it("handles concurrent refresh requests without issuing two active sessions", async () => {
    const user = await createUser();
    const session = await createSession(user);
    const refreshRequest = () =>
      request(app)
        .post(`${AUTH_PATH}/refresh-token`)
        .set("Origin", CLIENT_ORIGIN)
        .set("Cookie", `${session.refreshCookie}; ${session.csrf.cookie}`)
        .set("X-CSRF-Token", session.csrf.token)
        .send({});

    const responses = await Promise.all([refreshRequest(), refreshRequest()]);

    assert.deepEqual(responses.map(({ status }) => status).sort(), [200, 401]);
    assert.equal(
      await RefreshToken.countDocuments({
        userId: user._id,
        revokedAt: null,
      }),
      0,
    );
  });

  it("revokes a single session on logout and all access tokens on logout-all", async () => {
    const user = await createUser();
    const singleSession = await createSession(user);

    await request(app)
      .post(`${AUTH_PATH}/logout`)
      .set("Origin", CLIENT_ORIGIN)
      .set(
        "Cookie",
        `${singleSession.refreshCookie}; ${singleSession.csrf.cookie}`,
      )
      .set("X-CSRF-Token", singleSession.csrf.token)
      .send({})
      .expect(200);
    await request(app)
      .post(`${AUTH_PATH}/refresh-token`)
      .set("Origin", CLIENT_ORIGIN)
      .set(
        "Cookie",
        `${singleSession.refreshCookie}; ${singleSession.csrf.cookie}`,
      )
      .set("X-CSRF-Token", singleSession.csrf.token)
      .send({})
      .expect(401);

    const allSession = await createSession(user);
    await request(app)
      .post(`${AUTH_PATH}/logout-all`)
      .set("Origin", CLIENT_ORIGIN)
      .set("Authorization", `Bearer ${allSession.accessToken}`)
      .send({})
      .expect(200);
    await request(app)
      .get(`${AUTH_PATH}/me`)
      .set("Authorization", `Bearer ${allSession.accessToken}`)
      .expect(401);
  });

  it("does not reveal password-reset eligibility and consumes reset tokens", async () => {
    const user = await createUser({ email: "reset@example.com" });
    user.emailVerified = false;
    user.emailVerifiedAt = null;
    await user.save();
    const existing = await request(app)
      .post(`${AUTH_PATH}/forgot-password`)
      .set("Origin", CLIENT_ORIGIN)
      .send({ email: user.email })
      .expect(202);
    const missing = await request(app)
      .post(`${AUTH_PATH}/forgot-password`)
      .set("Origin", CLIENT_ORIGIN)
      .send({ email: "absent@example.com" })
      .expect(202);
    assert.deepEqual(existing.body, missing.body);

    const token = "password-reset-token-value-that-is-long-enough";
    await AuthToken.create({
      userId: user._id,
      purpose: "reset_password",
      tokenHash: hashToken(token),
      expiresAt: new Date(Date.now() + 60_000),
    });
    await request(app)
      .post(`${AUTH_PATH}/reset-password`)
      .set("Origin", CLIENT_ORIGIN)
      .send({ token, password: "New-strong-password-123" })
      .expect(200);
    await request(app)
      .post(`${AUTH_PATH}/reset-password`)
      .set("Origin", CLIENT_ORIGIN)
      .send({ token, password: "Another-strong-password-123" })
      .expect(400);
    const resetUser = await User.findById(user._id);
    assert.equal(resetUser.tokenVersion, 1);
    assert.equal(resetUser.emailVerified, true);
    assert.ok(resetUser.emailVerifiedAt);
  });

  it("changes passwords only for local accounts and invalidates access tokens", async () => {
    const user = await createUser();
    const accessToken = createAccessToken(user);

    await request(app)
      .patch(`${AUTH_PATH}/change-password`)
      .set("Origin", CLIENT_ORIGIN)
      .set("Authorization", `Bearer ${accessToken}`)
      .send({
        currentPassword: "wrong-current-password",
        newPassword: "New-strong-password-123",
      })
      .expect(401);
    await request(app)
      .patch(`${AUTH_PATH}/change-password`)
      .set("Origin", CLIENT_ORIGIN)
      .set("Authorization", `Bearer ${accessToken}`)
      .send({
        currentPassword: "Strong-password-123",
        newPassword: "New-strong-password-123",
      })
      .expect(200);
    await request(app)
      .get(`${AUTH_PATH}/me`)
      .set("Authorization", `Bearer ${accessToken}`)
      .expect(401);

    const oauthUser = await createUser({
      email: "oauth-only@example.com",
      password: null,
      oauthAccounts: [{ provider: "google", providerId: "oauth-test-id" }],
    });
    const oauthAccessToken = createAccessToken(oauthUser);
    await request(app)
      .patch(`${AUTH_PATH}/change-password`)
      .set("Origin", CLIENT_ORIGIN)
      .set("Authorization", `Bearer ${oauthAccessToken}`)
      .send({
        currentPassword: "Strong-password-123",
        newPassword: "New-strong-password-123",
      })
      .expect(400);
  });

  it("protects the profile route and exchanges cookie-bound OAuth codes once", async () => {
    const user = await createUser();
    await request(app).get(`${AUTH_PATH}/me`).expect(401);

    const accessToken = createAccessToken(user);
    const profile = await request(app)
      .get(`${AUTH_PATH}/me`)
      .set("Authorization", `Bearer ${accessToken}`)
      .expect(200);
    assert.equal(profile.body.data.user.email, user.email);
    assert.equal(profile.body.data.user.password, undefined);

    const code = "oauth-exchange-code-value-long-enough";
    await AuthToken.create({
      userId: user._id,
      purpose: "oauth_exchange",
      tokenHash: hashToken(code),
      expiresAt: new Date(Date.now() + 60_000),
    });
    const exchange = await request(app)
      .post(`${AUTH_PATH}/oauth/exchange`)
      .set("Origin", CLIENT_ORIGIN)
      .set("Cookie", `oauthExchange=${code}`)
      .send({})
      .expect(200);

    assert.match(exchange.headers.authorization, /^Bearer /);
    assert.match(
      exchange.headers["set-cookie"].find((cookie) =>
        cookie.startsWith("oauthExchange="),
      ),
      /HttpOnly/,
    );
    await request(app)
      .post(`${AUTH_PATH}/oauth/exchange`)
      .set("Origin", CLIENT_ORIGIN)
      .set("Cookie", `oauthExchange=${code}`)
      .send({})
      .expect(401);
  });

  it("redirects OAuth failures to the frontend when providers are unconfigured", async () => {
    for (const provider of ["google", "github"]) {
      await request(app)
        .get(`${AUTH_PATH}/${provider}`)
        .set("Origin", CLIENT_ORIGIN)
        .expect(303)
        .expect("Location", new RegExp(`/oauth/error\\?reason=oauth_failed`));
      await request(app)
        .get(`${AUTH_PATH}/${provider}/callback`)
        .set("Origin", CLIENT_ORIGIN)
        .query({ state: "a".repeat(32) })
        .expect(303)
        .expect("Location", new RegExp(`/oauth/error\\?reason=oauth_failed`));
    }
  });

  it("accepts a same-origin CSRF-token GET without an Origin header", async () => {
    await request(app)
      .get(`${AUTH_PATH}/csrf-token`)
      .set("Host", "localhost:3000")
      .expect(200);
  });

  it("rate-limits authenticated profile reads", async () => {
    const user = await createUser({ email: "me-limit@example.com" });
    const accessToken = createAccessToken(user);

    for (let attempt = 0; attempt < 5; attempt += 1) {
      await request(app)
        .get(`${AUTH_PATH}/me`)
        .set("Authorization", `Bearer ${accessToken}`)
        .expect(200);
    }

    await request(app)
      .get(`${AUTH_PATH}/me`)
      .set("Authorization", `Bearer ${accessToken}`)
      .expect(429);
  });

  it("lets a verified OAuth provider claim an unverified pending account", async () => {
    const pending = await new User({
      email: "oauth-claim@example.com",
      name: "Pending User",
      password: "Attacker-password-123",
    }).save();
    const cookies = {};
    let redirectedUrl;
    const response = {
      setHeader() {},
      cookie(name, value, options) {
        cookies[name] = { value, options };
      },
      redirect(status, url) {
        assert.equal(status, 303);
        redirectedUrl = url;
      },
    };

    await authController.oauthCallback(
      {
        oauthProfile: {
          provider: "google",
          providerId: "google-inbox-owner",
          email: pending.email,
          emailVerified: true,
          name: "Inbox Owner",
        },
        oauthState: { provider: "google" },
      },
      response,
    );

    const claimed = await User.findById(pending._id).select("+password");
    assert.equal(claimed.emailVerified, true);
    assert.equal(claimed.password, undefined);
    assert.equal(claimed.oauthAccounts[0].providerId, "google-inbox-owner");
    assert.equal(cookies.oauthExchange.options.httpOnly, true);
    assert.equal(cookies.oauthExchange.options.sameSite, "lax");
    assert.equal(new URL(redirectedUrl).searchParams.has("code"), false);
  });
});
