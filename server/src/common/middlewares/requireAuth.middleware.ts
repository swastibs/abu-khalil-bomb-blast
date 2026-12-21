import { type NextFunction, type Request, type Response } from "express";
import passport from "../../modules/auth/auth.passport.js";
import type { AuthenticatedUser } from "../../modules/auth/auth.passport.js";
import ApiError from "../utils/apiError.js";

export function requireAuth(req: Request, _res: Response, next: NextFunction) {
  passport.authenticate(
    "jwt",
    { session: false },
    (err: unknown, user: AuthenticatedUser | false | null) => {
      if (err) {
        return next(err);
      }

      if (!user) {
        return next(ApiError.unauthorized("Missing or invalid access token"));
      }

      req.user = user;
      return next();
    },
  )(req, _res, next);
}
