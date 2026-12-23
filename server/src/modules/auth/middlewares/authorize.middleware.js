import ApiError from "../../../common/utils/apiError.js";
import { USER_ROLES } from "../auth.constants.js";

const authorize = (...roles) => {
  const invalidRoles = roles.filter((role) => !USER_ROLES.includes(role));
  if (invalidRoles.length) {
    throw new TypeError("authorize received an unsupported user role");
  }

  return (req, res, next) => {
    if (!req.user) {
      return next(ApiError.unauthorized());
    }

    if (!roles.includes(req.user.role)) {
      return next(ApiError.forbidden("Insufficient permissions"));
    }

    return next();
  };
};

export default authorize;
