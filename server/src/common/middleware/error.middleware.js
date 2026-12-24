import logger from "../utils/logger.js";

const errorHandler = (err, req, res, next) => {
  if (res.headersSent) {
    return next(err);
  }

  const statusCode =
    Number.isInteger(err.statusCode) &&
    err.statusCode >= 400 &&
    err.statusCode <= 599
      ? err.statusCode
      : 500;
  const isServerError = statusCode >= 500;
  const message = isServerError
    ? "Internal server error"
    : err.message || "Request failed";
  const response = {
    success: false,
    message,
    data: null,
  };

  if (!isServerError && err.details) {
    response.errors = err.details;
  }

  if (isServerError) {
    logger.error(
      {
        requestId: req.id,
        statusCode,
        errorName: err.name,
        errorCode: err.code,
      },
      "Request failed",
    );
  }

  return res.status(statusCode).json(response);
};

export default errorHandler;
