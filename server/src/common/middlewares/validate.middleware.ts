import {
  type NextFunction,
  type Request,
  type RequestHandler,
  type Response,
} from "express";
import type BaseDto from "../dtos/base.dto.js";
import ApiError from "../utils/apiError.js";

export type ValidationSource = "body" | "query" | "params";

export interface DtoConstructor {
  validate<T = Record<string, unknown>>(
    data: unknown,
  ): ReturnType<typeof BaseDto.validate<T>>;
}

const validate = (
  DtoClass: DtoConstructor,
  source: ValidationSource = "body",
): RequestHandler => {
  return (req: Request, _res: Response, next: NextFunction) => {
    const { errors, value } = DtoClass.validate(req[source]);

    if (errors) {
      return next(ApiError.badRequest(errors.join(", "), errors));
    }

    if (source === "body") {
      req.body = value;
    } else if (source === "params") {
      Object.assign(req.params, value);
    } else {
      Object.assign(req.query, value);
    }

    return next();
  };
};

export default validate;
