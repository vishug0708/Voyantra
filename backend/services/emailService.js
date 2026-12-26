import { sendTransactionalEmail } from '../config/brevo.js';

const formatSpacedOtp = (otpCode) => String(otpCode).split('').join(' ');

const buildVoyantraEmailLayout = ({ heading, intro, otpCode = null, footerNote }) => {
  const otpBlock = otpCode
    ? `
      <div style="margin:28px 0;padding:22px 18px;background:#FCFAF6;border:1.5px solid #D58A12;border-radius:16px;text-align:center;">
        <div style="font-size:12px;letter-spacing:0.14em;text-transform:uppercase;color:#6B665E;margin-bottom:8px;">
          Verification Code
        </div>
        <div style="font-family:'Courier New',monospace;font-size:32px;font-weight:700;letter-spacing:6px;color:#004B49;">
          ${formatSpacedOtp(otpCode)}
        </div>
        <div style="margin-top:10px;font-size:13px;color:#6B665E;">
          This code expires in <strong>5 minutes</strong>.
        </div>
      </div>
    `
    : '';

  return `
    <!DOCTYPE html>
    <html lang="en">
      <head>
        <meta charset="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
      </head>
      <body style="margin:0;padding:24px 12px;background:#F4F2ED;font-family:'DM Sans',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#191713;">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;background:#FFFFFF;border-radius:20px;overflow:hidden;border:1px solid #E5E2DC;">
          <tr>
            <td style="background:#003F46;padding:24px 28px;text-align:center;">
              <div style="font-size:18px;font-weight:700;letter-spacing:0.28em;color:#FFFFFF;text-transform:uppercase;">
                VOYANTRA
              </div>
              <div style="margin-top:4px;font-size:12px;color:#FFF0C9;letter-spacing:0.06em;">
                Your Journey, Your Way.
              </div>
            </td>
          </tr>
          <tr>
            <td style="height:4px;background:#D58A12;"></td>
          </tr>
          <tr>
            <td style="padding:32px 28px;">
              <h1 style="margin:0 0 12px;font-family:Georgia,'Times New Roman',serif;font-size:26px;font-weight:600;color:#141414;">
                ${heading}
              </h1>
              <p style="margin:0;font-size:15px;line-height:1.65;color:#303030;">
                ${intro}
              </p>
              ${otpBlock}
              <p style="margin:20px 0 0;font-size:13px;line-height:1.6;color:#6B665E;">
                ${footerNote}
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding:18px 28px;background:#FCFAF6;border-top:1px solid #E5E2DC;text-align:center;">
              <div style="font-size:12px;font-weight:700;letter-spacing:0.2em;color:#005B59;">VOYANTRA</div>
              <div style="font-size:11px;color:#6B665E;margin-top:4px;">Your Journey, Your Way.</div>
            </td>
          </tr>
        </table>
      </body>
    </html>
  `;
};

export const sendLoginOTPEmail = async ({ toEmail, toName, otpCode }) =>
  sendTransactionalEmail({
    toEmail,
    toName,
    subject: 'Your Voyantra Login Verification Code',
    htmlContent: buildVoyantraEmailLayout({
      heading: 'Verify your login',
      intro: 'Use the following verification code to log in to your Voyantra account.',
      otpCode,
      footerNote:
        'Never share this code with anyone. If you did not request this code, you may ignore this email.',
    }),
    textContent: `Verify your login\n\nUse the following verification code to log in to your Voyantra account: ${formatSpacedOtp(otpCode)}\n\nThis code expires in 5 minutes. Never share this code with anyone.\nIf you did not request this code, you may ignore this email.\n\nVOYANTRA — Your Journey, Your Way.`,
  });

export const sendRegistrationOTPEmail = async ({ toEmail, toName, otpCode }) =>
  sendTransactionalEmail({
    toEmail,
    toName,
    subject: 'Verify your email – Voyantra',
    htmlContent: buildVoyantraEmailLayout({
      heading: 'Welcome to Voyantra',
      intro: 'Use the verification code below to complete your account registration.',
      otpCode,
      footerNote:
        'Never share this code with anyone. If you did not create a Voyantra account, you may ignore this email.',
    }),
    textContent: `Welcome to Voyantra\n\nUse the verification code below to complete your account registration: ${formatSpacedOtp(otpCode)}\n\nThis code expires in 5 minutes.\n\nVOYANTRA — Your Journey, Your Way.`,
  });

export const sendPasswordResetOTPEmail = async ({ toEmail, toName, otpCode }) =>
  sendTransactionalEmail({
    toEmail,
    toName,
    subject: 'Reset your Voyantra password',
    htmlContent: buildVoyantraEmailLayout({
      heading: 'Reset your password',
      intro: 'Use the verification code below to reset the password for your Voyantra account.',
      otpCode,
      footerNote:
        'Never share this code with anyone. If you did not request a password reset, please secure your account.',
    }),
    textContent: `Reset your Voyantra password\n\nVerification code: ${formatSpacedOtp(otpCode)}\n\nThis code expires in 5 minutes.\n\nVOYANTRA — Your Journey, Your Way.`,
  });

export const sendWelcomeEmail = async ({ toEmail, toName }) =>
  sendTransactionalEmail({
    toEmail,
    toName,
    subject: 'Welcome to VOYANTRA — Your Journey, Your Way.',
    htmlContent: buildVoyantraEmailLayout({
      heading: `Welcome aboard, ${toName || 'User'}`,
      intro:
        'Your Voyantra user account is now verified. Explore curated escapes across India and beyond, save your favourite itineraries, and manage every booking in one place.',
      footerNote: 'Need assistance? Reach us anytime at support@voyantra.in.',
    }),
    textContent: `Welcome aboard, ${toName || 'User'}! Your Voyantra user account is now verified.\n\nVOYANTRA — Your Journey, Your Way.`,
  });

export const sendPasswordChangedEmail = async ({ toEmail, toName }) =>
  sendTransactionalEmail({
    toEmail,
    toName,
    subject: 'Your Voyantra password was changed',
    htmlContent: buildVoyantraEmailLayout({
      heading: 'Password updated',
      intro:
        'Your Voyantra account password was recently changed and all previous active sessions have been signed out.',
      footerNote:
        'If you did not make this change, please contact Voyantra support immediately.',
    }),
    textContent: `Your Voyantra account password was recently changed. If you did not make this change, please contact support immediately.\n\nVOYANTRA — Your Journey, Your Way.`,
  });

export const sendBookingConfirmationEmail = async ({
  toEmail,
  toName,
  bookingCode,
  packageTitle,
  destination,
  travelDates,
  travellersText,
  accommodationText,
  transfersText,
  totalPaidText,
  myBookingsUrl,
}) =>
  sendTransactionalEmail({
    toEmail,
    toName,
    subject: 'Booking Confirmed — Your Voyantra Journey Awaits!',
    htmlContent: buildVoyantraEmailLayout({
      heading: 'Booking Confirmed!',
      intro: `Hi ${toName || 'Traveller'}, your booking <strong>${bookingCode}</strong> for <strong>${packageTitle}</strong> (${destination}) is confirmed and paid in full.`,
      footerNote: `<strong>Dates:</strong> ${travelDates}<br/><strong>Travellers:</strong> ${travellersText}<br/><strong>Stay:</strong> ${accommodationText}<br/><strong>Transfers:</strong> ${transfersText}<br/><strong>Total Paid:</strong> ${totalPaidText} (Paid in Full)<br/><br/>Your local guide and pickup details will be shared with you by email two days before your departure.<br/><br/><a href="${myBookingsUrl || 'https://voyantra-self.vercel.app/my-bookings'}" style="color:#00484B;font-weight:700;">View My Bookings</a>`,
    }),
    textContent: `Booking Confirmed! Ref: ${bookingCode}\nPackage: ${packageTitle} (${destination})\nDates: ${travelDates}\nTravellers: ${travellersText}\nTotal Paid: ${totalPaidText} (Paid in Full)\nYour local guide and pickup details will be shared by email two days before departure.\n\nVOYANTRA — Your Journey, Your Way.`,
  });

export const sendGuideDetailsEmail = async ({
  toEmail,
  toName,
  bookingCode,
  destination,
  guideName,
  guidePhone,
  pickupLocation,
  pickupTime,
  vehicleInfo,
  specialInstructions,
  isUpdate = false,
}) =>
  sendTransactionalEmail({
    toEmail,
    toName,
    subject: isUpdate
      ? `Updated Pickup & Local Guide Details — ${bookingCode}`
      : 'Your Trip Starts in Two Days — Meet Your Local Guide',
    htmlContent: buildVoyantraEmailLayout({
      heading: isUpdate ? 'Updated Local Guide & Pickup Details' : 'Meet Your Local Guide',
      intro: `Hi ${toName || 'Traveller'}, here are your local guide and pickup details for booking <strong>${bookingCode}</strong> in <strong>${destination}</strong>.`,
      footerNote: `<strong>Guide:</strong> ${guideName}<br/><strong>Contact:</strong> ${guidePhone}<br/><strong>Pickup Location:</strong> ${pickupLocation}<br/><strong>Pickup Time:</strong> ${pickupTime}<br/>${vehicleInfo ? `<strong>Vehicle:</strong> ${vehicleInfo}<br/>` : ''}${specialInstructions ? `<strong>Notes:</strong> ${specialInstructions}` : ''}`,
    }),
    textContent: `${isUpdate ? 'Updated' : 'Upcoming'} Local Guide Details (${bookingCode} - ${destination})\nGuide: ${guideName}\nContact: ${guidePhone}\nPickup: ${pickupLocation} at ${pickupTime}\n${vehicleInfo ? `Vehicle: ${vehicleInfo}\n` : ''}\nVOYANTRA — Your Journey, Your Way.`,
  });

export const sendBookingCancellationEmail = async ({
  toEmail,
  toName,
  bookingCode,
  packageTitle,
  refundAmountText,
  reason,
}) =>
  sendTransactionalEmail({
    toEmail,
    toName,
    subject: `Booking Cancelled — ${bookingCode}`,
    htmlContent: buildVoyantraEmailLayout({
      heading: 'Booking Cancelled',
      intro: `Hi ${toName || 'Traveller'}, your booking <strong>${bookingCode}</strong> (${packageTitle}) has been cancelled.`,
      footerNote: `<strong>Estimated Refund:</strong> ${refundAmountText}<br/><strong>Reason:</strong> ${reason || 'Cancelled by traveller'}<br/>You can track your refund status in My Bookings.`,
    }),
    textContent: `Booking ${bookingCode} (${packageTitle}) has been cancelled. Estimated refund: ${refundAmountText}.\n\nVOYANTRA — Your Journey, Your Way.`,
  });

export const sendRefundUpdateEmail = async ({
  toEmail,
  toName,
  bookingCode,
  refundStatus,
  refundAmountText,
}) =>
  sendTransactionalEmail({
    toEmail,
    toName,
    subject: `Refund Update — ${bookingCode}`,
    htmlContent: buildVoyantraEmailLayout({
      heading: 'Refund Status Update',
      intro: `Hi ${toName || 'Traveller'}, the refund status for booking <strong>${bookingCode}</strong> is now <strong>${refundStatus}</strong>.`,
      footerNote: `<strong>Refund Amount:</strong> ${refundAmountText}`,
    }),
    textContent: `Refund update for ${bookingCode}: status=${refundStatus}, amount=${refundAmountText}.\n\nVOYANTRA — Your Journey, Your Way.`,
  });

export default {
  sendLoginOTPEmail,
  sendRegistrationOTPEmail,
  sendPasswordResetOTPEmail,
  sendWelcomeEmail,
  sendPasswordChangedEmail,
  sendBookingConfirmationEmail,
  sendGuideDetailsEmail,
  sendBookingCancellationEmail,
  sendRefundUpdateEmail,
};
