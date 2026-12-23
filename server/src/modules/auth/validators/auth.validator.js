import Joi from "joi";

const strictObject = (shape = {}) => Joi.object(shape).unknown(false);

const requestSchema = ({ body, query, params }) =>
  Joi.object({
    body: (body ?? strictObject()).default({}),
    query: (query ?? strictObject()).default({}),
    params: (params ?? strictObject()).default({}),
  }).unknown(false);

const password = Joi.string()
  .min(12)
  .custom((value, helpers) => {
    if (Buffer.byteLength(value, "utf8") > 72) {
      return helpers.error("string.max", { limit: 72 });
    }
    return value;
  }, "bcrypt input byte limit");
const loginPassword = Joi.string()
  .min(1)
  .custom((value, helpers) => {
    if (Buffer.byteLength(value, "utf8") > 72) {
      return helpers.error("string.max", { limit: 72 });
    }
    return value;
  }, "bcrypt input byte limit");

const email = Joi.string().trim().lowercase().email().max(255);
const token = Joi.string().trim().min(32).max(512);

export const authSchemas = {
  empty: requestSchema({}),
  register: requestSchema({
    body: strictObject({
      email: email.required(),
      name: Joi.string().trim().min(1).max(100).required(),
      password: password.required(),
    }),
  }),
  verifyEmail: requestSchema({
    body: strictObject({ token: token.required() }),
  }),
  resendVerification: requestSchema({
    body: strictObject({ email: email.required() }),
  }),
  login: requestSchema({
    body: strictObject({
      email: email.required(),
      password: loginPassword.required(),
    }),
  }),
  refreshToken: requestSchema({
    body: strictObject({}),
  }),
  forgotPassword: requestSchema({
    body: strictObject({ email: email.required() }),
  }),
  resetPassword: requestSchema({
    body: strictObject({
      token: token.required(),
      password: password.required(),
    }),
  }),
  changePassword: requestSchema({
    body: strictObject({
      currentPassword: loginPassword.required(),
      newPassword: password.required(),
    }),
  }),
  oauthExchange: requestSchema({
    body: strictObject({ code: token.required() }),
  }),
  oauthCallback: requestSchema({
    query: strictObject({
      code: Joi.string().min(1).max(4096),
      state: Joi.string().min(32).max(512).required(),
      scope: Joi.string().max(2048),
      error: Joi.string().max(128),
      error_description: Joi.string().max(1024),
      error_uri: Joi.string().uri().max(2048),
      authuser: Joi.string().max(128),
      hd: Joi.string().max(255),
      prompt: Joi.string().max(128),
      iss: Joi.string().uri().max(2048),
    }),
  }),
};
