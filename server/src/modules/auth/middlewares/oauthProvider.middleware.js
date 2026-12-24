import ApiError from "../../../common/utils/apiError.js";
import { hasOAuthProvider } from "../config/passport.js";

const requireOAuthProvider = (provider) => (req, res, next) => {
  if (!hasOAuthProvider(provider)) {
    return next(
      ApiError.serviceUnavailable("OAuth provider is not configured"),
    );
  }

  return next();
};

export default requireOAuthProvider;
