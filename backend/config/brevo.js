import axios from 'axios';
import nodemailer from 'nodemailer';
import dotenv from 'dotenv';
import { AppError } from '../middleware/errorMiddleware.js';

dotenv.config();

const BREVO_API_URL = 'https://api.brevo.com/v3/smtp/email';

const getSender = () => ({
  email: process.env.BREVO_SENDER_EMAIL || 'noreply@voyantra.in',
  name: process.env.BREVO_SENDER_NAME || 'VOYANTRA',
});

let smtpTransporter = null;

const getSmtpTransporter = () => {
  if (!process.env.BREVO_SMTP_USER || !process.env.BREVO_SMTP_PASS) {
    return null;
  }
  if (!smtpTransporter) {
    smtpTransporter = nodemailer.createTransport({
      host: 'smtp-relay.brevo.com',
      port: 587,
      secure: false,
      auth: {
        user: process.env.BREVO_SMTP_USER,
        pass: process.env.BREVO_SMTP_PASS,
      },
    });
  }
  return smtpTransporter;
};

export const sendTransactionalEmail = async ({ toEmail, toName, subject, htmlContent, textContent }) => {
  if (process.env.NODE_ENV === 'test') {
    return { skipped: true, reason: 'test_environment' };
  }

  const sender = getSender();

  // Prefer Brevo HTTPS API (recommended for Render Free where outbound SMTP ports may be blocked)
  if (process.env.BREVO_API_KEY) {
    try {
      const response = await axios.post(
        BREVO_API_URL,
        {
          sender,
          to: [{ email: toEmail, name: toName || toEmail }],
          subject,
          htmlContent,
          textContent,
        },
        {
          headers: {
            'api-key': process.env.BREVO_API_KEY,
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          timeout: 10000,
        }
      );
      return { provider: 'brevo_api', messageId: response.data?.messageId };
    } catch (error) {
      const status = error.response?.status || 'NETWORK';
      const detail = error.response?.data?.message || error.message;
      console.error(`[Brevo API Error ${status}]:`, detail);
      throw new AppError(
        'Unable to send verification email right now. Please try again later.',
        502
      );
    }
  }

  // Fallback to preserved Brevo SMTP credentials when configured
  const transporter = getSmtpTransporter();
  if (transporter) {
    try {
      const info = await transporter.sendMail({
        from: `"${sender.name}" <${sender.email}>`,
        to: toName ? `"${toName}" <${toEmail}>` : toEmail,
        subject,
        html: htmlContent,
        text: textContent,
      });
      return { provider: 'brevo_smtp', messageId: info.messageId };
    } catch (error) {
      console.error('[Brevo SMTP Error]:', error.message);
      throw new AppError(
        'Unable to send verification email right now. Please try again later.',
        502
      );
    }
  }

  console.warn('[Brevo] Email skipped: neither BREVO_API_KEY nor BREVO_SMTP_USER/PASS is configured.');
  if (process.env.NODE_ENV === 'production') {
    throw new AppError('Email service is not configured on the server.', 503);
  }
  return { skipped: true, reason: 'not_configured' };
};

export const sendVerificationEmail = ({ toEmail, toName, otpCode }) =>
  sendTransactionalEmail({
    toEmail,
    toName,
    subject: 'Verify your VOYANTRA account',
    htmlContent: `<div style="font-family:sans-serif;color:#191713"><h2>Welcome to VOYANTRA</h2><p>Your verification code is <strong style="color:#005B59;font-size:20px">${otpCode}</strong>.</p><p>This code expires in ${process.env.OTP_EXPIRY_MINUTES || 10} minutes.</p></div>`,
    textContent: `Your VOYANTRA verification code is ${otpCode}.`,
  });

export const sendPasswordResetEmail = ({ toEmail, toName, resetLink }) =>
  sendTransactionalEmail({
    toEmail,
    toName,
    subject: 'Reset your VOYANTRA password',
    htmlContent: `<div style="font-family:sans-serif;color:#191713"><h2>Password Reset</h2><p>Click <a href="${resetLink}" style="color:#005B59">here</a> to reset your password.</p></div>`,
    textContent: `Reset your VOYANTRA password: ${resetLink}`,
  });

export const sendBookingConfirmationEmail = ({ toEmail, toName, bookingCode, packageTitle, startDate, endDate, totalAmount, currency = 'INR' }) =>
  sendTransactionalEmail({
    toEmail,
    toName,
    subject: `Booking Confirmed: ${bookingCode} — ${packageTitle}`,
    htmlContent: `<div style="font-family:sans-serif;color:#191713"><h2>Your journey is confirmed</h2><p>Booking ID: <strong>${bookingCode}</strong></p><p>Package: ${packageTitle}</p><p>Dates: ${startDate} to ${endDate}</p><p>Total Paid: ${currency} ${totalAmount}</p></div>`,
    textContent: `Booking ${bookingCode} confirmed for ${packageTitle} (${startDate} - ${endDate}). Total: ${currency} ${totalAmount}.`,
  });

export const sendPaymentNotificationEmail = ({ toEmail, toName, bookingCode, amount, currency = 'INR', status }) =>
  sendTransactionalEmail({
    toEmail,
    toName,
    subject: `Payment ${status}: ${bookingCode}`,
    htmlContent: `<div style="font-family:sans-serif;color:#191713"><h2>Payment Update</h2><p>Booking ID: <strong>${bookingCode}</strong></p><p>Amount: ${currency} ${amount}</p><p>Status: ${status}</p></div>`,
    textContent: `Payment ${status} for booking ${bookingCode}: ${currency} ${amount}.`,
  });

export const sendBookingCancellationEmail = ({ toEmail, toName, bookingCode, packageTitle, refundAmount, currency = 'INR' }) =>
  sendTransactionalEmail({
    toEmail,
    toName,
    subject: `Booking Cancelled: ${bookingCode}`,
    htmlContent: `<div style="font-family:sans-serif;color:#191713"><h2>Booking Cancelled</h2><p>Your booking <strong>${bookingCode}</strong> for ${packageTitle} has been cancelled.</p><p>Estimated Refund: ${currency} ${refundAmount}</p></div>`,
    textContent: `Booking ${bookingCode} (${packageTitle}) cancelled. Estimated refund: ${currency} ${refundAmount}.`,
  });

export const sendRefundNotificationEmail = ({ toEmail, toName, bookingCode, refundAmount, currency = 'INR', status }) =>
  sendTransactionalEmail({
    toEmail,
    toName,
    subject: `Refund ${status}: ${bookingCode}`,
    htmlContent: `<div style="font-family:sans-serif;color:#191713"><h2>Refund Update</h2><p>Booking ID: <strong>${bookingCode}</strong></p><p>Refund Amount: ${currency} ${refundAmount}</p><p>Status: ${status}</p></div>`,
    textContent: `Refund ${status} for booking ${bookingCode}: ${currency} ${refundAmount}.`,
  });

export default {
  sendTransactionalEmail,
  sendVerificationEmail,
  sendPasswordResetEmail,
  sendBookingConfirmationEmail,
  sendPaymentNotificationEmail,
  sendBookingCancellationEmail,
  sendRefundNotificationEmail,
};
