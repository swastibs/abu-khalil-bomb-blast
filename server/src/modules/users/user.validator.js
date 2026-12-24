import Joi from "joi";
import { isValidTimeZone } from "../../common/utils/date.util.js";

const strictObject = (shape = {}) => Joi.object(shape).unknown(false);
const requestSchema = ({ body, query, params }) =>
  Joi.object({
    body: (body ?? strictObject()).default({}),
    query: (query ?? strictObject()).default({}),
    params: (params ?? strictObject()).default({}),
  }).unknown(false);

const timeZone = Joi.string()
  .trim()
  .min(1)
  .max(100)
  .custom((value, helpers) =>
    isValidTimeZone(value) ? value : helpers.error("string.timeZone"),
  )
  .messages({
    "string.timeZone": "{{#label}} must be a valid IANA time zone",
  });

export const userSchemas = {
  empty: requestSchema({}),
  update: requestSchema({
    body: strictObject({
      name: Joi.string().trim().min(1).max(100),
      timezone: timeZone,
      theme: Joi.string().valid("system", "light", "dark"),
    }).min(1),
  }),
  delete: requestSchema({
    body: strictObject({ confirm: Joi.boolean().valid(true).required() }),
  }),
};
