import passport from "../config/passport.js";
import ApiError from "../../../common/utils/apiError.js";

const authenticateWith = (strategy) => (req, res, next) =>
  passport.authenticate(strategy, { session: false }, (error, user) => {
    if (error) return next(error);
    if (!user) return next(ApiError.unauthorized());

    req.user = user;
    return next();
  })(req, res, next);

export const authenticate = authenticateWith("jwt");
export const authenticateLocal = authenticateWith("local");

export const optionalAuthenticate = (req, res, next) => {
  if (!req.get("authorization")) {
    return next();
  }

  return authenticate(req, res, next);
};
