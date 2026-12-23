import nodemailer from "nodemailer";
import ApiError from "../../../common/utils/apiError.js";
import envConfig from "../../../common/config/envConfig.js";

const mailTransport =
  envConfig.SMTP_HOST && envConfig.SMTP_FROM
    ? nodemailer.createTransport({
        host: envConfig.SMTP_HOST,
        port: envConfig.SMTP_PORT,
        secure: envConfig.SMTP_PORT === 465,
        ...(envConfig.SMTP_USER && envConfig.SMTP_PASSWORD
          ? {
              auth: {
                user: envConfig.SMTP_USER,
                pass: envConfig.SMTP_PASSWORD,
              },
            }
          : {}),
      })
    : null;

const sendEmail = async ({ to, subject, text }) => {
  if (!mailTransport) {
    throw ApiError.serviceUnavailable("Email delivery is not configured");
  }

  return mailTransport.sendMail({
    from: envConfig.SMTP_FROM,
    to,
    subject,
    text,
  });
};

const tokenLink = (path, token) => {
  const url = new URL(path, `${envConfig.FRONTEND_URL}/`);
  url.searchParams.set("token", token);
  return url.toString();
};

export const sendVerificationEmail = (email, token) =>
  sendEmail({
    to: email,
    subject: "Verify your AtomicTask account",
    text: `Use this link to verify your email address: ${tokenLink("/verify-email", token)}`,
  });

export const sendPasswordResetEmail = (email, token) =>
  sendEmail({
    to: email,
    subject: "Reset your AtomicTask password",
    text: `Use this link to reset your password: ${tokenLink("/reset-password", token)}`,
  });
