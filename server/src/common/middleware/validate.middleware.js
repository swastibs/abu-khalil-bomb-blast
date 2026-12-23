import ApiError from "../utils/apiError.js";

const validate = (DtoClass) => (req, res, next) => {
  const { error, value } = DtoClass.validate(req.body);

  if (error) {
    return next(
      ApiError.badRequest(
        "Request validation failed",
        error.details.map((detail) => ({
          field: detail.path.join("."),
          code: detail.type,
        })),
      ),
    );
  }

  req.body = value;
  return next();
};

export default validate;
