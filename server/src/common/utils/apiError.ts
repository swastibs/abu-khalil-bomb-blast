import { type NextFunction, type Request, type Response } from "express";
import { envConfig } from "../config/envConfig.js";
import ApiResponse from "./apiResponse.js";

class ApiError extends Error {
  public readonly statusCode: number;
  public readonly isOperational: boolean;
  public readonly details: unknown;

  constructor(
    statusCode: number,
    message: string,
    details: unknown = null,
    isOperational = true,
  ) {
    super(message);
    this.name = "ApiError";
    this.statusCode = statusCode;
    this.details = details;
    this.isOperational = isOperational;

    Object.setPrototypeOf(this, new.target.prototype);
    Error.captureStackTrace?.(this, this.constructor);
  }

  static badRequest(message = "Bad request", details: unknown = null) {
    return new ApiError(400, message, details);
  }

  static unauthorized(message = "Unauthorized", details: unknown = null) {
    return new ApiError(401, message, details);
  }

  static forbidden(message = "Forbidden", details: unknown = null) {
    return new ApiError(403, message, details);
  }

  static notFound(message = "Not found", details: unknown = null) {
    return new ApiError(404, message, details);
  }

  static conflict(message = "Conflict", details: unknown = null) {
    return new ApiError(409, message, details);
  }

  static internal(message = "Internal server error", details: unknown = null) {
    return new ApiError(500, message, details, false);
  }
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
) {
  if (err instanceof ApiError && err.isOperational) {
    return ApiResponse.fail(res, err.statusCode, err.message, err.details);
  }

  console.error("Unhandled request error:", err);
  const message =
    envConfig.NODE_ENV === "production"
      ? "Internal server error"
      : err instanceof Error
        ? err.message
        : "Internal server error";
  return ApiResponse.fail(res, 500, message);
}

export default ApiError;
