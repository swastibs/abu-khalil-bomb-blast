import chalk from "chalk";
import envConfig from "../config/envConfig.js";

const errorHandler = (err, req, res, next) => {
  if (res.headersSent) {
    return next(err);
  }

  const statusCode =
    Number.isInteger(err.statusCode) && err.statusCode >= 400 && err.statusCode <= 599
      ? err.statusCode
      : 500;
  const isServerError = statusCode >= 500;
  const message =
    isServerError && envConfig.NODE_ENV === "production"
      ? "Internal server error"
      : err.message || "Internal server error";
  const response = {
    success: false,
    message,
  };

  if (!isServerError && err.details) {
    response.details = err.details;
  }

  if (envConfig.NODE_ENV === "development" && err.stack) {
    response.stack = err.stack;
  }

  if (isServerError) {
    console.error(chalk.redBright(`Request failed (${statusCode}):`), err);
  }

  return res.status(statusCode).json(response);
};

export default errorHandler;
