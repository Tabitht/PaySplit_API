import type { IEmailMessage } from '../../../interfaces/email.interface.js';

interface INotificationEmailOptions {
  to: string;
  firstName: string;
  subject: string;
  headline: string;
  message: string;
  actionUrl?: string | undefined;
}

const escapeHtml = (value: string): string =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');

export const createNotificationEmail = ({
  to,
  firstName,
  subject,
  headline,
  message,
  actionUrl,
}: INotificationEmailOptions): IEmailMessage => {
  const safeFirstName = escapeHtml(firstName);
  const safeHeadline = escapeHtml(headline);
  const safeMessage = escapeHtml(message);
  const safeActionUrl = actionUrl ? escapeHtml(actionUrl) : null;

  return {
    to,
    subject,
    html: `
      <!DOCTYPE html>
      <html lang="en">
        <head>
          <meta charset="UTF-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1.0" />
          <title>${safeHeadline}</title>
        </head>
        <body style="margin:0;padding:0;background-color:#f4f6f8;font-family:Arial,sans-serif;color:#1f2937;">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:40px 16px;">
            <tr>
              <td align="center">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#ffffff;border-radius:12px;padding:40px;">
                  <tr>
                    <td>
                      <h1 style="margin:0 0 24px;color:#111827;font-size:26px;">${safeHeadline}</h1>
                      <p style="font-size:16px;line-height:1.6;">Hi ${safeFirstName},</p>
                      <p style="font-size:16px;line-height:1.6;">${safeMessage}</p>
                      ${
                        safeActionUrl
                          ? `<p style="margin:32px 0;text-align:center;"><a href="${safeActionUrl}" style="display:inline-block;padding:14px 28px;background:#2563eb;color:#ffffff;text-decoration:none;border-radius:6px;font-weight:bold;">View in PaySplit</a></p>`
                          : ''
                      }
                      <p style="margin-top:32px;font-size:14px;color:#6b7280;">The PaySplit Team</p>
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
${headline}

Hi ${firstName},

${message}

${actionUrl ? `View in PaySplit: ${actionUrl}` : ''}

The PaySplit Team
    `.trim(),
  };
};
