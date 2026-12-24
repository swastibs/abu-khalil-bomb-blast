import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { assertUniqueIndexesPresent } from "../src/common/config/db.js";

const modelWithIndexes = (indexes) => ({
  modelName: "User",
  schema: {
    indexes: () => [[{ email: 1 }, { unique: true }]],
  },
  listIndexes: async () => indexes,
});

describe("MongoDB unique-index startup checks", () => {
  it("fails when a required unique index is absent", async () => {
    await assert.rejects(
      assertUniqueIndexesPresent(modelWithIndexes([])),
      /Missing required unique MongoDB index for User: email/,
    );
  });

  it("accepts a matching unique index", async () => {
    await assert.doesNotReject(
      assertUniqueIndexesPresent(
        modelWithIndexes([{ key: { email: 1 }, unique: true }]),
      ),
    );
  });
});
