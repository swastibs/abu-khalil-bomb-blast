import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  assertSafeTestDatabase,
  TEST_DATABASE_NAME,
} from "../scripts/database-safety.js";

describe("test database safety", () => {
  it("accepts only the dedicated test database", () => {
    const uri = `mongodb://127.0.0.1:27017/${TEST_DATABASE_NAME}?replicaSet=rs0`;

    assert.equal(assertSafeTestDatabase(uri), uri);
  });

  it("rejects missing, invalid, and non-test MongoDB URIs", () => {
    assert.throws(() => assertSafeTestDatabase(""), /MONGO_URI_TEST is required/);
    assert.throws(
      () => assertSafeTestDatabase("not-a-mongodb-uri"),
      /valid MongoDB URI/,
    );
    assert.throws(
      () => assertSafeTestDatabase("mongodb://127.0.0.1:27017/atomictask"),
      /dedicated "atomictask_test" database/,
    );
    assert.throws(
      () =>
        assertSafeTestDatabase(
          "mongodb://database.example.com:27017/atomictask_test",
        ),
      /local MongoDB instance/,
    );
    assert.throws(
      () =>
        assertSafeTestDatabase(
          "mongodb://127.0.0.1:27017/atomictask_test/extra",
        ),
      /dedicated "atomictask_test" database/,
    );
  });
});
