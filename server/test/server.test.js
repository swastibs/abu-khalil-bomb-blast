import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { spawnSync } from "node:child_process";
import { createServer, get } from "node:http";
import Joi from "joi";
import app from "../src/app.js";
import envConfig, {
  resolveCookieSecure,
  resolveMongoUri,
} from "../src/common/config/envConfig.js";
import validate from "../src/common/middleware/validate.middleware.js";
import asyncHandler from "../src/common/utils/asyncHandler.js";
import { connectRedis, upstashRedis } from "../src/common/config/redis.js";

const exampleSchema = Joi.object({
  body: Joi.object({
    name: Joi.string().min(1).required(),
  }).unknown(false),
  query: Joi.object({}).default({}),
  params: Joi.object({}).default({}),
}).unknown(false);

describe("server foundation", () => {
  let server;
  let baseUrl;

  before(async () => {
    server = createServer(app);
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  });

  after(async () => {
    await new Promise((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
  });

  const getJson = (url) =>
    new Promise((resolve, reject) => {
      get(url, (response) => {
        let body = "";
        response.setEncoding("utf8");
        response.on("data", (chunk) => {
          body += chunk;
        });
        response.on("end", () => {
          try {
            resolve({
              status: response.statusCode,
              body: JSON.parse(body),
            });
          } catch (error) {
            reject(error);
          }
        });
      }).on("error", reject);
    });

  it("serves the health endpoint using the standard response envelope", async () => {
    const { status, body } = await getJson(
      `${baseUrl}${envConfig.API_PREFIX}/health`,
    );

    assert.equal(status, 200);
    assert.equal(body.success, true);
    assert.equal(body.data.status, "ok");
  });

  it("returns a consistent 404 for unknown routes", async () => {
    const { status, body } = await getJson(`${baseUrl}/missing`);

    assert.equal(status, 404);
    assert.equal(body.success, false);
  });

  it("selects only the MongoDB URI matching NODE_ENV", () => {
    const variables = {
      MONGO_URI_DEV: "mongodb://dev",
      MONGO_URI_STAGE: "mongodb://stage",
      MONGO_URI_PROD: "mongodb://prod",
      MONGO_URI_TEST: "mongodb://generic/atomictask_test",
    };

    assert.equal(resolveMongoUri("development", variables), "mongodb://dev");
    assert.equal(resolveMongoUri("stage", variables), "mongodb://stage");
    assert.equal(resolveMongoUri("production", variables), "mongodb://prod");
    assert.equal(
      resolveMongoUri("production", { MONGO_URI_DEV: "mongodb://dev" }),
      null,
    );
    assert.equal(
      resolveMongoUri("test", variables),
      "mongodb://generic/atomictask_test",
    );
    assert.equal(resolveMongoUri("test", { MONGO_URI: "mongodb://prod" }), null);
  });

  it("uses secure cookies in deployed environments", () => {
    assert.equal(resolveCookieSecure("development"), false);
    assert.equal(resolveCookieSecure("staging"), true);
    assert.equal(resolveCookieSecure("production"), true);
    assert.throws(
      () => resolveCookieSecure("staging", false),
      /COOKIE_SECURE must be true/,
    );
  });

  it("allows production without optional OAuth apps and keeps cookies secure", () => {
    const configModule = new URL(
      "../src/common/config/envConfig.js",
      import.meta.url,
    ).href;
    const child = spawnSync(
      process.execPath,
      [
        "--input-type=module",
        "-e",
        `import config from ${JSON.stringify(configModule)}; process.stdout.write(JSON.stringify({ secure: config.COOKIE_SECURE, sameSite: config.COOKIE_SAME_SITE, trustProxy: config.TRUST_PROXY }));`,
      ],
      {
        cwd: "/tmp",
        encoding: "utf8",
        env: {
          NODE_ENV: "production",
          MONGO_URI_PROD: "mongodb://127.0.0.1:27017/atomictask_prod",
          JWT_ACCESS_SECRET: "production-test-secret-not-for-deploy-32",
          UPSTASH_REDIS_REST_URL: "https://redis.example.invalid",
          UPSTASH_REDIS_REST_TOKEN: "test-only-redis-token",
          CORS_ORIGINS: "https://app.example.com",
          FRONTEND_URL: "https://app.example.com",
          SMTP_HOST: "localhost",
          SMTP_PORT: "1025",
          SMTP_USER: "ci-user",
          SMTP_PASSWORD: "ci-password",
          SMTP_FROM: "no-reply@example.com",
          GOOGLE_CLIENT_ID: "",
          GOOGLE_CLIENT_SECRET: "",
          GOOGLE_CALLBACK_URL: "",
          GITHUB_CLIENT_ID: "",
          GITHUB_CLIENT_SECRET: "",
          GITHUB_CALLBACK_URL: "",
          TRUST_PROXY: "2",
        },
      },
    );

    assert.equal(child.status, 0, child.stderr.toString());
    assert.deepEqual(JSON.parse(child.stdout), {
      secure: true,
      sameSite: "lax",
      trustProxy: 2,
    });
  });

  it("loads complete staging configuration and rejects an implicit proxy count", () => {
    const configModule = new URL(
      "../src/common/config/envConfig.js",
      import.meta.url,
    ).href;
    const runConfig = (env) =>
      spawnSync(
        process.execPath,
        [
          "--input-type=module",
          "-e",
          `import config from ${JSON.stringify(configModule)}; process.stdout.write(JSON.stringify({ environment: config.NODE_ENV, secure: config.COOKIE_SECURE, trustProxy: config.TRUST_PROXY }));`,
        ],
        { cwd: "/tmp", encoding: "utf8", env },
      );
    const stagingEnv = {
      NODE_ENV: "staging",
      MONGO_URI_STAGE: "mongodb://127.0.0.1:27017/atomictask_stage",
      JWT_ACCESS_SECRET: "staging-test-secret-not-for-deploy-32",
      UPSTASH_REDIS_REST_URL: "https://redis.example.invalid",
      UPSTASH_REDIS_REST_TOKEN: "test-only-staging-redis-token",
      CORS_ORIGINS: "https://app.staging.example.com",
      FRONTEND_URL: "https://app.staging.example.com",
      SMTP_HOST: "smtp.example.invalid",
      SMTP_PORT: "587",
      SMTP_USER: "staging-user",
      SMTP_PASSWORD: "staging-password",
      SMTP_FROM: "no-reply@example.com",
      TRUST_PROXY: "1",
    };

    const configured = runConfig(stagingEnv);
    assert.equal(configured.status, 0, configured.stderr.toString());
    assert.deepEqual(JSON.parse(configured.stdout), {
      environment: "staging",
      secure: true,
      trustProxy: 1,
    });

    const missingProxy = { ...stagingEnv };
    delete missingProxy.TRUST_PROXY;
    const missingProxyResult = runConfig(missingProxy);
    assert.notEqual(missingProxyResult.status, 0);
    assert.match(missingProxyResult.stderr.toString(), /TRUST_PROXY/);
  });

  it("falls back to memory rate limits when development Redis is unavailable", async () => {
    const unavailableRedis = {
      async ping() {
        throw new Error("Redis unavailable");
      },
    };

    assert.equal(await connectRedis(unavailableRedis, "development"), null);
    assert.equal(upstashRedis, null);
    await assert.rejects(
      connectRedis(unavailableRedis, "production"),
      /Redis unavailable/,
    );
    await assert.rejects(
      connectRedis(null, "staging"),
      /Upstash Redis credentials are required in deployed environments/,
    );
    await assert.rejects(
      connectRedis(unavailableRedis, "staging"),
      /Redis unavailable/,
    );
  });

  it("validates complete requests and rejects unknown properties", () => {
    const request = {
      body: { name: "Ada" },
      query: {},
      params: {},
    };
    const unknownRequest = {
      body: { name: "Ada", extra: true },
      query: {},
      params: {},
    };
    const invalidRequest = {
      body: { name: "" },
      query: {},
      params: {},
    };
    let unknownError;
    let invalidError;

    validate(exampleSchema)(request, {}, (error) => assert.ifError(error));
    validate(exampleSchema)(unknownRequest, {}, (error) => {
      unknownError = error;
    });
    validate(exampleSchema)(invalidRequest, {}, (error) => {
      invalidError = error;
    });

    assert.deepEqual(request.body, { name: "Ada" });
    assert.equal(unknownError.statusCode, 400);
    assert.equal(invalidError.statusCode, 400);
    assert.equal(invalidError.details.length, 1);
  });

  it("forwards synchronous errors from async handlers", async () => {
    const expectedError = new Error("Handler failed");
    const forwardedError = await new Promise((resolve) => {
      asyncHandler(() => {
        throw expectedError;
      })({}, {}, resolve);
    });

    assert.equal(forwardedError, expectedError);
  });
});
