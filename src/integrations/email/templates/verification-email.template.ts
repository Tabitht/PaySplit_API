import type { IEmailMessage } from '../../../interfaces/email.interface.js';

export interface IVerificationEmailOptions {
  to: string;
  firstName: string;
  verificationUrl: string;
}

const escapeHtml = (value: string): string =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');

export const createVerificationEmail = ({
  to,
  firstName,
  verificationUrl,
}: IVerificationEmailOptions): IEmailMessage => {
  const safeFirstName = escapeHtml(firstName);

  return {
    to,
    subject: 'Verify your PaySplit email address',

    html: `
      <!DOCTYPE html>
      <html lang="en">
        <head>
          <meta charset="UTF-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1.0" />
          <title>Verify your email</title>
        </head>
        <body style="margin:0;padding:0;background-color:#f4f6f8;font-family:Arial,sans-serif;color:#1f2937;">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:40px 16px;">
            <tr>
              <td align="center">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#ffffff;border-radius:12px;padding:40px;">
                  <tr>
                    <td>
                      <h1 style="margin:0 0 24px;color:#111827;font-size:26px;">Welcome to PaySplit!</h1>

                      <p style="font-size:16px;line-height:1.6;">Hi ${safeFirstName},</p>

                      <p style="font-size:16px;line-height:1.6;">
                        Thanks for creating a PaySplit account. Please verify your email address to confirm your account and continue setting up your salary allocation.
                      </p>

                      <p style="margin:32px 0;text-align:center;">
                        <a href="${verificationUrl}" style="display:inline-block;padding:14px 28px;background:#2563eb;color:#ffffff;text-decoration:none;border-radius:6px;font-weight:bold;">
                          Verify email address
                        </a>
                      </p>

                      <p style="font-size:14px;line-height:1.6;color:#6b7280;">
                        If the button doesn't work, copy and paste this link into your browser:
                      </p>

                      <p style="font-size:13px;line-height:1.6;word-break:break-all;">
                        ${verificationUrl}
                      </p>

                      <p style="font-size:14px;line-height:1.6;color:#6b7280;">
                        If you didn't create a PaySplit account, you can safely ignore this email.
                      </p>

                      <p style="margin-top:32px;font-size:14px;color:#6b7280;">
                        The PaySplit Team
                      </p>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
          </table>
        </body>
      </html>
    `,

    text: `
Welcome to PaySplit!

Hi ${firstName},

Thanks for creating a PaySplit account. Please verify your email address to confirm your account and continue setting up your salary allocation.

Verify your email address using this link:
${verificationUrl}

If you didn't create a PaySplit account, you can safely ignore this email.

The PaySplit Team
    `.trim(),
  };
};
