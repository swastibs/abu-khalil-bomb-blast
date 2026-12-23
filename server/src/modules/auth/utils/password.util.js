import bcrypt from "bcryptjs";

export const PASSWORD_SALT_ROUNDS = 12;

export const hashPassword = (password) =>
  bcrypt.hash(password, PASSWORD_SALT_ROUNDS);

export const comparePassword = (password, passwordHash) => {
  if (
    typeof password !== "string" ||
    typeof passwordHash !== "string" ||
    !passwordHash
  ) {
    return Promise.resolve(false);
  }

  return bcrypt.compare(password, passwordHash);
};
