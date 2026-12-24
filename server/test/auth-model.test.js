import assert from "node:assert/strict";
import { describe, it } from "node:test";
import User from "../src/modules/auth/auth.model.js";
import githubOAuth from "passport-github2";
import {
  buildProviderStrategyOptions,
  verifiedEmailFromProfile,
} from "../src/modules/auth/config/passport.js";

describe("authentication user model", () => {
  it("normalizes email and creates UUID user IDs", async () => {
    const user = new User({
      email: "Alice@Example.com",
      name: "Alice",
      password: "A-strong-password-123",
    });

    await user.validate();

    assert.match(user._id, /^[0-9a-f-]{36}$/i);
    assert.equal(user.email, "alice@example.com");
    assert.equal(user.role, "user");
    assert.equal(user.tokenVersion, 0);
    assert.equal(user.toJSON().password, undefined);
  });

  it("allows OAuth-only users without a local password", async () => {
    const user = new User({
      email: "oauth@example.com",
      oauthAccounts: [{ provider: "google", providerId: "provider-user-1" }],
    });

    await assert.doesNotReject(user.validate());
  });

  it("rejects repeated OAuth identities and passwords above bcrypt's byte limit", async () => {
    const duplicateOAuthUser = new User({
      email: "duplicate@example.com",
      oauthAccounts: [
        { provider: "github", providerId: "provider-user-2" },
        { provider: "github", providerId: "provider-user-2" },
      ],
    });
    const oversizedPasswordUser = new User({
      email: "large-password@example.com",
      password: `a${"é".repeat(36)}`,
    });

    await assert.rejects(duplicateOAuthUser.validate(), /OAuth account/);
    await assert.rejects(oversizedPasswordUser.validate(), /72 UTF-8 bytes/);
  });

  it("requests raw verified GitHub email metadata", () => {
    const options = buildProviderStrategyOptions("github", {
      clientID: "test-client",
      clientSecret: "test-secret",
      callbackURL: "http://localhost:8080/api/v1/auth/github/callback",
    });
    const strategy = new githubOAuth.Strategy(options, () => {});

    assert.equal(strategy._allRawEmails, true);
    assert.deepEqual(
      verifiedEmailFromProfile("github", {
        emails: [
          { value: "private@example.com", primary: false, verified: true },
        ],
      }),
      { email: "private@example.com", verified: true },
    );
  });
});
