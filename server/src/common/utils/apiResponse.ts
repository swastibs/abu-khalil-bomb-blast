import { type Response } from "express";

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}

export interface ApiResponseBody<T = unknown> {
  success: boolean;
  message: string;
  data: T | null;
  meta?: PaginationMeta;
}

class ApiResponse {
  static custom<T = unknown>(
    res: Response,
    statusCode: number,
    success: boolean,
    message: string,
    data: T | null = null,
    meta?: PaginationMeta,
  ) {
    const body: ApiResponseBody<T> = {
      success,
      message,
      data,
      ...(meta ? { meta } : {}),
    };
    return res.status(statusCode).json(body);
  }

  // --- 2xx Success ---
  static ok<T = unknown>(res: Response, message = "OK", data: T | null = null) {
    return this.custom(res, 200, true, message, data);
  }

  static created<T = unknown>(
    res: Response,
    message = "Created",
    data: T | null = null,
  ) {
    return this.custom(res, 201, true, message, data);
  }

  static accepted<T = unknown>(
    res: Response,
    message = "Accepted",
    data: T | null = null,
  ) {
    return this.custom(res, 202, true, message, data);
  }

  static noContent(res: Response) {
    return res.status(204).send();
  }

  static paginated<T = unknown>(
    res: Response,
    message: string,
    items: T[],
    pagination: { page: number; limit: number; total: number },
  ) {
    const limit = Math.max(1, pagination.limit);
    const totalPages = Math.max(1, Math.ceil(pagination.total / limit));
    const meta: PaginationMeta = {
      page: pagination.page,
      limit,
      total: pagination.total,
      totalPages,
      hasNextPage: pagination.page < totalPages,
      hasPrevPage: pagination.page > 1,
    };

    return this.custom(res, 200, true, message, items, meta);
  }

  // --- 3xx Redirect ---
  static redirect(
    res: Response,
    url: string,
    statusCode: 301 | 302 | 307 | 308 = 302,
  ) {
    return res.redirect(statusCode, url);
  }

  // --- 4xx / 5xx Errors ---
  static fail<T = unknown>(
    res: Response,
    statusCode: number,
    message: string,
    data: T | null = null,
  ) {
    return this.custom(res, statusCode, false, message, data);
  }

  static badRequest<T = unknown>(
    res: Response,
    message = "Bad request",
    data: T | null = null,
  ) {
    return this.fail(res, 400, message, data);
  }

  static unauthorized<T = unknown>(
    res: Response,
    message = "Unauthorized",
    data: T | null = null,
  ) {
    return this.fail(res, 401, message, data);
  }

  static paymentRequired<T = unknown>(
    res: Response,
    message = "Payment required",
    data: T | null = null,
  ) {
    return this.fail(res, 402, message, data);
  }

  static forbidden<T = unknown>(
    res: Response,
    message = "Forbidden",
    data: T | null = null,
  ) {
    return this.fail(res, 403, message, data);
  }

  static notFound<T = unknown>(
    res: Response,
    message = "Not found",
    data: T | null = null,
  ) {
    return this.fail(res, 404, message, data);
  }

  static methodNotAllowed<T = unknown>(
    res: Response,
    message = "Method not allowed",
    data: T | null = null,
  ) {
    return this.fail(res, 405, message, data);
  }

  static conflict<T = unknown>(
    res: Response,
    message = "Conflict",
    data: T | null = null,
  ) {
    return this.fail(res, 409, message, data);
  }

  static gone<T = unknown>(
    res: Response,
    message = "Gone",
    data: T | null = null,
  ) {
    return this.fail(res, 410, message, data);
  }

  static payloadTooLarge<T = unknown>(
    res: Response,
    message = "Payload too large",
    data: T | null = null,
  ) {
    return this.fail(res, 413, message, data);
  }

  static unsupportedMediaType<T = unknown>(
    res: Response,
    message = "Unsupported media type",
    data: T | null = null,
  ) {
    return this.fail(res, 415, message, data);
  }

  static unprocessableEntity<T = unknown>(
    res: Response,
    message = "Validation failed",
    data: T | null = null,
  ) {
    return this.fail(res, 422, message, data);
  }

  static tooManyRequests<T = unknown>(
    res: Response,
    message = "Too many requests",
    data: T | null = null,
  ) {
    return this.fail(res, 429, message, data);
  }

  static internalServerError<T = unknown>(
    res: Response,
    message = "Internal server error",
    data: T | null = null,
  ) {
    return this.fail(res, 500, message, data);
  }

  static notImplemented<T = unknown>(
    res: Response,
    message = "Not implemented",
    data: T | null = null,
  ) {
    return this.fail(res, 501, message, data);
  }

  static badGateway<T = unknown>(
    res: Response,
    message = "Bad gateway",
    data: T | null = null,
  ) {
    return this.fail(res, 502, message, data);
  }

  static serviceUnavailable<T = unknown>(
    res: Response,
    message = "Service unavailable",
    data: T | null = null,
  ) {
    return this.fail(res, 503, message, data);
  }

  static gatewayTimeout<T = unknown>(
    res: Response,
    message = "Gateway timeout",
    data: T | null = null,
  ) {
    return this.fail(res, 504, message, data);
  }
}

export default ApiResponse;
