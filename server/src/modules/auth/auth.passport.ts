import passport from "passport";
import {
  ExtractJwt,
  Strategy as JwtStrategy,
  type StrategyOptions,
  type VerifiedCallback,
} from "passport-jwt";
import { envConfig } from "../../common/config/envConfig.js";
import {
  ACCOUNT_STATUS,
  type AccountStatus,
  type SubscriptionPlan,
  type UserRole,
} from "../../common/constants/auth.constants.js";
import ApiError from "../../common/utils/apiError.js";
import UserModel from "./auth.model.js";

export interface JwtAccessPayload {
  sub: string;
  role: UserRole;
  plan: SubscriptionPlan;
  tokenVersion: number;
  iat?: number;
  exp?: number;
}

export interface AuthenticatedUser {
  id: string;
  email: string;
  name?: string;
  role: UserRole;
  plan: SubscriptionPlan;
  status: AccountStatus;
  tokenVersion: number;
}

const strategyOptions: StrategyOptions = {
  jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
  secretOrKey: envConfig.JWT_ACCESS_SECRET,
  issuer: envConfig.JWT_ISSUER,
  audience: envConfig.JWT_AUDIENCE,
  algorithms: ["HS256"],
};

passport.use(
  "jwt",
  new JwtStrategy(
    strategyOptions,
    async (payload: JwtAccessPayload, done: VerifiedCallback) => {
      try {
        if (!payload?.sub) {
          return done(ApiError.unauthorized("Invalid token payload"), false);
        }

        const user = await UserModel.findById(payload.sub)
          .select("email name role plan status tokenVersion")
          .lean();

        if (!user) {
          return done(ApiError.unauthorized("User no longer exists"), false);
        }

        if (user.status !== ACCOUNT_STATUS.ACTIVE) {
          return done(ApiError.forbidden("Account is not active"), false);
        }

        if (user.tokenVersion !== payload.tokenVersion) {
          return done(ApiError.unauthorized("Token has been revoked"), false);
        }

        const authUser: AuthenticatedUser = {
          id: String(user._id),
          email: user.email,
          role: user.role,
          plan: user.plan,
          status: user.status,
          tokenVersion: user.tokenVersion,
          ...(user.name !== undefined ? { name: user.name } : {}),
        };

        return done(null, authUser);
      } catch (err) {
        return done(err, false);
      }
    },
  ),
);

export default passport;
