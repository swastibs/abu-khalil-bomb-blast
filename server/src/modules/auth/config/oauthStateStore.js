import { randomBytes } from "node:crypto";
import AuthToken from "../models/auth-token.model.js";
import envConfig from "../../../common/config/envConfig.js";
import { hashToken, safeTokenCompare } from "../utils/token.util.js";

class OAuthStateStore {
  constructor(provider, callbackUrl) {
    this.provider = provider;
    this.cookieName = `oauthState_${provider}`;
    this.cookiePath = new URL(callbackUrl).pathname;
  }

  cookieOptions() {
    return {
      httpOnly: true,
      secure: envConfig.COOKIE_SECURE,
      sameSite: "lax",
      path: this.cookiePath,
      maxAge: 10 * 60 * 1000,
    };
  }

  store(req, state, meta, callback) {
    const rawState = randomBytes(32).toString("base64url");
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);
    const linkUserId = req.user?._id ? String(req.user._id) : null;

    AuthToken.create({
      userId: linkUserId,
      purpose: "oauth_state",
      tokenHash: hashToken(rawState),
      expiresAt,
      metadata: { provider: this.provider, linkUserId },
    })
      .then(() => {
        req.res.cookie(this.cookieName, rawState, this.cookieOptions());
        callback(null, rawState);
      })
      .catch(callback);
  }

  verify(req, providedState, meta, callback) {
    if (
      !safeTokenCompare(
        providedState,
        req.cookies?.[this.cookieName],
      )
    ) {
      req.res.clearCookie(this.cookieName, this.cookieOptions());
      callback(null, false, { message: "Invalid OAuth state" });
      return;
    }

    const now = new Date();
    AuthToken.findOneAndUpdate(
      {
        purpose: "oauth_state",
        tokenHash: hashToken(providedState),
        "metadata.provider": this.provider,
        consumedAt: null,
        expiresAt: { $gt: now },
      },
      { $set: { consumedAt: now } },
      { returnDocument: "after" },
    )
      .lean()
      .then((record) => {
        req.res.clearCookie(this.cookieName, this.cookieOptions());
        if (!record) {
          callback(null, false, { message: "Invalid OAuth state" });
          return;
        }

        req.oauthState = record.metadata;
        callback(null, true, record.metadata);
      })
      .catch(callback);
  }
}

export default OAuthStateStore;
