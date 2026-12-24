import assert from "node:assert/strict";
import { after, before, beforeEach, describe, it } from "node:test";
import mongoose from "mongoose";
import request from "supertest";
import envConfig from "../src/common/config/envConfig.js";
import app from "../src/app.js";
import User from "../src/modules/auth/auth.model.js";
import AuthToken from "../src/modules/auth/models/auth-token.model.js";
import RefreshToken from "../src/modules/auth/models/refresh-token.model.js";
import {
  createAccessToken,
  hashToken,
} from "../src/modules/auth/utils/token.util.js";

const routeSuite = envConfig.MONGO_URI ? describe : describe.skip;
const AUTH_PATH = `${envConfig.API_PREFIX}/auth`;
const CLIENT_ORIGIN = "http://localhost:3000";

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
  email = "auth-user@example.com",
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

routeSuite("authentication routes", () => {
  before(async () => {
    await mongoose.connect(envConfig.MONGO_URI);
    await Promise.all([User.init(), AuthToken.init(), RefreshToken.init()]);
  });

  after(async () => {
    await mongoose.disconnect();
  });

  beforeEach(async () => {
    await Promise.all([
      User.deleteMany({}),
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
        password: "Strong-password-123",
      })
      .expect(403);
  });

  it("registers without disclosing whether the email is already in use", async () => {
    const body = {
      email: "new@example.com",
      name: "New User",
      password: "Strong-password-123",
    };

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
      .send({ token })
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
    assert.equal((await User.findById(user._id)).tokenVersion, 1);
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

  it("protects the profile route and exchanges OAuth codes once", async () => {
    const user = await createUser();
    await request(app).get(`${AUTH_PATH}/me`).expect(401);

    const accessToken = createAccessToken(user);
    const profile = await request(app)
      .get(`${AUTH_PATH}/me`)
      .set("Authorization", `Bearer ${accessToken}`)
      .expect(200);
    assert.equal(profile.body.data.user.email, user.email);
    assert.equal(profile.body.data.user.password, undefined);

    const csrf = await getCsrfToken();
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
      .set("Cookie", csrf.cookie)
      .set("X-CSRF-Token", csrf.token)
      .send({ code })
      .expect(200);

    assert.match(exchange.headers.authorization, /^Bearer /);
    await request(app)
      .post(`${AUTH_PATH}/oauth/exchange`)
      .set("Origin", CLIENT_ORIGIN)
      .set("Cookie", csrf.cookie)
      .set("X-CSRF-Token", csrf.token)
      .send({ code })
      .expect(401);
  });

  it("fails safely when OAuth providers are unconfigured", async () => {
    for (const provider of ["google", "github"]) {
      await request(app)
        .get(`${AUTH_PATH}/${provider}`)
        .set("Origin", CLIENT_ORIGIN)
        .expect(503);
      await request(app)
        .get(`${AUTH_PATH}/${provider}/callback`)
        .set("Origin", CLIENT_ORIGIN)
        .query({ state: "a".repeat(32) })
        .expect(503);
    }
  });
});
