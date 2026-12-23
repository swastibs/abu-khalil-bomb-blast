import ApiError from "../../../common/utils/apiError.js";

const validate = (schema) => (req, res, next) => {
  const { error, value } = schema.validate(
    {
      body: req.body ?? {},
      query: req.query ?? {},
      params: req.params ?? {},
    },
    { abortEarly: false, convert: true, stripUnknown: false },
  );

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

  for (const source of ["body", "query", "params"]) {
    Object.defineProperty(req, source, {
      configurable: true,
      enumerable: true,
      writable: true,
      value: value[source],
    });
  }

  return next();
};

export default validate;
