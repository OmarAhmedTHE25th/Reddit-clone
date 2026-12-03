import nodemailer from 'nodemailer';

function createTransporter() {
  const host = process.env.SMTP_HOST;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;

  if (!host || !user || !pass) {
    return null;
  }

  const port = process.env.SMTP_PORT ? parseInt(process.env.SMTP_PORT, 10) : 587;
  return nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
  });
}

/**
 * Sends a 6-digit password reset OTP email.
 * Falls back to logging the OTP in the server console when SMTP is not configured.
 */
export async function sendPasswordResetOtpEmail(
  toEmail: string,
  otp: string
): Promise<void> {
  const transporter = createTransporter();

  if (!transporter) {
    console.log(
      `\n[mailer] SMTP not configured — Password Reset OTP for ${toEmail}: ${otp} (valid for 5 minutes)\n`
    );
    return;
  }

  const from = process.env.SMTP_FROM || process.env.SMTP_USER;

  await transporter.sendMail({
    from,
    to: toEmail,
    subject: 'Your Reddit Clone password reset code',
    text: `Your password reset code is: ${otp}\n\nThis code expires in 5 minutes. If you did not request this, you can ignore this email.`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto;">
        <h2 style="color: #ff4500;">Password Reset Code</h2>
        <p>Use the verification code below to reset your password:</p>
        <div style="font-size: 28px; font-weight: bold; letter-spacing: 6px; padding: 14px 20px; background: #f6f7f8; border-radius: 8px; text-align: center; margin: 16px 0;">
          ${otp}
        </div>
        <p style="color: #666; font-size: 13px;">This code is valid for 5 minutes. If you didn't request a password reset, you can safely ignore this email.</p>
      </div>
    `,
  });
}
