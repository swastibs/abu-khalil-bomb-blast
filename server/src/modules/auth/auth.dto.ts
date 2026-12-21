import Joi from "joi";
import BaseDto from "../../common/dtos/base.dto.js";

// --- Payload Types ---
export interface RegisterInput {
  email: string;
  password: string;
  name?: string;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface RefreshTokenInput {
  refreshToken: string;
}

export interface ForgotPasswordInput {
  email: string;
}

export interface ResetPasswordInput {
  token: string;
  newPassword: string;
}

// --- Shared Joi Rules ---
const emailRule = Joi.string().trim().lowercase().email().max(255).required();

const passwordRule = Joi.string().min(8).max(128).required().messages({
  "string.min": "Password must be at least 8 characters long",
  "string.max": "Password must not exceed 128 characters",
});

// --- DTO Classes ---
export class RegisterDto extends BaseDto {
  static override schema = Joi.object<RegisterInput>({
    email: emailRule,
    password: passwordRule,
    name: Joi.string().trim().min(1).max(120).optional(),
  });
}

export class LoginDto extends BaseDto {
  static override schema = Joi.object<LoginInput>({
    email: emailRule,
    password: Joi.string().required(),
  });
}

export class RefreshTokenDto extends BaseDto {
  static override schema = Joi.object<RefreshTokenInput>({
    refreshToken: Joi.string().trim().required(),
  });
}

export class ForgotPasswordDto extends BaseDto {
  static override schema = Joi.object<ForgotPasswordInput>({
    email: emailRule,
  });
}

export class ResetPasswordDto extends BaseDto {
  static override schema = Joi.object<ResetPasswordInput>({
    token: Joi.string().trim().required(),
    newPassword: passwordRule,
  });
}
