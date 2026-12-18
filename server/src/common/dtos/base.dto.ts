import Joi, { type ObjectSchema } from "joi";

export interface ValidationResult<T> {
  errors: string[] | null;
  value: T | null;
}

class BaseDto {
  static schema: ObjectSchema = Joi.object({});

  static validate<T = Record<string, unknown>>(
    data: unknown,
  ): ValidationResult<T> {
    const { error, value } = this.schema.validate(data, {
      abortEarly: false,
      stripUnknown: true,
    });

    if (error) {
      return {
        errors: error.details.map((detail) => detail.message),
        value: null,
      };
    }

    return {
      errors: null,
      value: value as T,
    };
  }
}

export default BaseDto;
