import type { AuthenticatedUser } from "../../modules/auth/auth.passport.js";

declare global {
  namespace Express {
    interface User extends AuthenticatedUser {}
  }
}
