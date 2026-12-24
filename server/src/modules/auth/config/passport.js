import passport from "passport";
import passportLocal from "passport-local";
import passportJwt from "passport-jwt";
import googleOAuth from "passport-google-oauth20";
import githubOAuth from "passport-github2";
import envConfig from "../../../common/config/envConfig.js";
import User from "../auth.model.js";
import OAuthStateStore from "./oauthStateStore.js";
import { comparePassword, hashPassword } from "../utils/password.util.js";
import { OAUTH_PROVIDERS } from "../auth.constants.js";

const { Strategy: LocalStrategy } = passportLocal;
const { Strategy: JwtStrategy, ExtractJwt } = passportJwt;
const { Strategy: GoogleStrategy } = googleOAuth;
const { Strategy: GitHubStrategy } = githubOAuth;

const dummyPasswordHash = hashPassword("invalid-authentication-candidate");

passport.use(
  "local",
  new LocalStrategy(
    { usernameField: "email", passwordField: "password" },
    async (email, password, done) => {
      try {
        const user = await User.findOne({ email }).select("+password");
        const passwordHash = user?.password ?? (await dummyPasswordHash);
        const passwordMatches = await comparePassword(password, passwordHash);

        if (
          !user ||
          !passwordMatches ||
          !user.isActive ||
          !user.emailVerified
        ) {
          return done(null, false, {
            message: "Invalid email or password",
          });
        }

        return done(null, user);
      } catch (error) {
        return done(error);
      }
    },
  ),
);

passport.use(
  "jwt",
  new JwtStrategy(
    {
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      secretOrKey: envConfig.JWT_ACCESS_SECRET,
      issuer: envConfig.JWT_ISSUER,
      audience: envConfig.JWT_AUDIENCE,
      algorithms: ["HS256"],
    },
    async (payload, done) => {
      try {
        if (
          payload.tokenType !== "access" ||
          typeof payload.tokenVersion !== "number"
        ) {
          return done(null, false);
        }

        const user = await User.findById(payload.sub);
        if (
          !user ||
          !user.isActive ||
          user.tokenVersion !== payload.tokenVersion
        ) {
          return done(null, false);
        }

        return done(null, user);
      } catch (error) {
        return done(error);
      }
    },
  ),
);

const providerCredentials = {
  google: {
    clientID: envConfig.GOOGLE_CLIENT_ID,
    clientSecret: envConfig.GOOGLE_CLIENT_SECRET,
    callbackURL: envConfig.GOOGLE_CALLBACK_URL,
  },
  github: {
    clientID: envConfig.GITHUB_CLIENT_ID,
    clientSecret: envConfig.GITHUB_CLIENT_SECRET,
    callbackURL: envConfig.GITHUB_CALLBACK_URL,
  },
};

export const verifiedEmailFromProfile = (provider, profile) => {
  if (provider === "google") {
    const email = profile.emails?.[0]?.value;
    return {
      email: email?.trim().toLowerCase() ?? null,
      verified:
        profile._json?.email_verified === true ||
        profile._json?.email_verified === "true",
    };
  }

  const verifiedEmail =
    profile.emails?.find(({ verified, primary }) => verified && primary) ??
    profile.emails?.find(({ verified }) => verified);

  return {
    email: verifiedEmail?.value?.trim().toLowerCase() ?? null,
    verified: Boolean(verifiedEmail),
  };
};

export const buildProviderStrategyOptions = (provider, credentials) => ({
  ...credentials,
  passReqToCallback: true,
  store: new OAuthStateStore(provider, credentials.callbackURL),
  ...(provider === "google"
    ? { scope: ["profile", "email"] }
    : { scope: ["user:email"], allRawEmails: true }),
});

for (const provider of OAUTH_PROVIDERS) {
  const credentials = providerCredentials[provider];
  if (!credentials?.clientID || !credentials.clientSecret) continue;

  const Strategy = provider === "google" ? GoogleStrategy : GitHubStrategy;
  const strategy = new Strategy(
    buildProviderStrategyOptions(provider, credentials),
    (req, accessToken, refreshToken, profile, done) => {
      const { email, verified } = verifiedEmailFromProfile(provider, profile);
      if (!email || !verified || !profile.id) {
        return done(null, false, { message: "OAuth authentication failed" });
      }

      return done(null, {
        provider,
        providerId: String(profile.id),
        email,
        emailVerified: verified,
        name: profile.displayName?.trim() || null,
      });
    },
  );

  passport.use(provider, strategy);
}

export const hasOAuthProvider = (provider) => {
  const credentials = providerCredentials[provider];
  return Boolean(
    credentials?.clientID &&
    credentials.clientSecret &&
    credentials.callbackURL,
  );
};

export default passport;
