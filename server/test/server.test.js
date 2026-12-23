import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { createServer, get } from "node:http";
import Joi from "joi";
import app from "../src/app.js";
import BaseDto from "../src/common/dto/baseDto.js";
import envConfig, {
  resolveMongoUri,
} from "../src/common/config/envConfig.js";
import validate from "../src/common/middleware/validate.middleware.js";
import asyncHandler from "../src/common/utils/asyncHandler.js";

class ExampleDto extends BaseDto {
  static schema = Joi.object({
    name: Joi.string().min(1).required(),
  });
}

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
      MONGO_URI: "mongodb://generic",
    };

    assert.equal(resolveMongoUri("development", variables), "mongodb://dev");
    assert.equal(resolveMongoUri("stage", variables), "mongodb://stage");
    assert.equal(resolveMongoUri("production", variables), "mongodb://prod");
    assert.equal(
      resolveMongoUri("production", { MONGO_URI_DEV: "mongodb://dev" }),
      null,
    );
    assert.equal(resolveMongoUri("test", variables), "mongodb://generic");
  });

  it("validates DTO input and strips unknown properties", () => {
    const valid = ExampleDto.validate({ name: "Ada", extra: true });
    const invalid = ExampleDto.validate({ name: "" });
    const request = { body: { name: "Ada", extra: true } };
    const invalidRequest = { body: { name: "" } };
    let validationError;

    assert.deepEqual(valid.value, { name: "Ada" });
    assert.equal(valid.error, undefined);
    assert.ok(invalid.error);

    validate(ExampleDto)(request, {}, (error) => assert.ifError(error));
    validate(ExampleDto)(invalidRequest, {}, (error) => {
      validationError = error;
    });

    assert.deepEqual(request.body, { name: "Ada" });
    assert.equal(validationError.statusCode, 400);
    assert.equal(validationError.details.length, 1);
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
