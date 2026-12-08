import nodemailer from "nodemailer";

const SENDER_EMAIL = "tribrix23@gmail.com";
const SENDER_NAME = "JDJS University Admissions";

export interface ConfirmationEmailParams {
  toEmail: string;
  firstName: string;
  lastName: string;
  applicantId: string;
  program: string;
  confirmUrl: string;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function buildConfirmationEmailHtml(
  params: ConfirmationEmailParams
): string {
  const fullName = escapeHtml(
    `${params.firstName} ${params.lastName}`.trim() || "Applicant"
  );
  const applicantId = escapeHtml(params.applicantId);
  const program = escapeHtml(params.program);
  const email = escapeHtml(params.toEmail);
  const confirmUrl = escapeHtml(params.confirmUrl);

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Confirm Your JDJS University Account</title>
</head>
<body style="margin:0;padding:0;background-color:#f4f6f9;font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#132337;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f4f6f9;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background-color:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e2e8f0;box-shadow:0 4px 20px rgba(19,35,55,0.08);">
          <!-- Navy & Gold Header -->
          <tr>
            <td style="background-color:#132337;padding:26px 32px;border-bottom:4px solid #d4a037;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                <tr>
                  <td width="60" valign="middle" style="padding-right:16px;">
                    <img
                      src="https://jdjs.devctr.com/icon.png"
                      alt="JDJS University Crest"
                      width="52"
                      height="52"
                      style="display:block;width:52px;height:52px;object-fit:contain;border-radius:10px;background-color:#ffffff;padding:4px;"
                    />
                  </td>
                  <td valign="middle">
                    <p style="margin:0;font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#d4a037;font-weight:700;">
                      JDJS University • Office of Admissions
                    </p>
                    <h1 style="margin:6px 0 0;font-family:Georgia,'Times New Roman',serif;font-size:23px;line-height:1.25;color:#ffffff;font-weight:600;">
                      Confirm Your Admissions Account
                    </h1>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Body -->
          <tr>
            <td style="padding:32px;">
              <p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#132337;">
                Dear <strong>${fullName}</strong>,
              </p>
              <p style="margin:0 0 20px;font-size:14px;line-height:1.65;color:#334155;">
                Thank you for registering with <strong>JDJS Hub Admissions</strong> for Academic Year 2027–2028. To activate your applicant account and access the portal, please confirm your email address using the button below.
              </p>

              <!-- Applicant Summary Box -->
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f4f6f9;border-radius:12px;border:1px solid #e2e8f0;margin-bottom:24px;">
                <tr>
                  <td style="padding:16px 20px;font-size:13px;line-height:1.7;color:#132337;">
                    <div><span style="color:#64748b;">Applicant ID:</span> <strong>${applicantId}</strong></div>
                    <div><span style="color:#64748b;">Registered Email:</span> <strong>${email}</strong></div>
                    <div><span style="color:#64748b;">Preferred Program:</span> <strong>${program}</strong></div>
                  </td>
                </tr>
              </table>

              <!-- CTA Button -->
              <table role="presentation" cellspacing="0" cellpadding="0" style="margin:0 auto 24px;">
                <tr>
                  <td align="center" style="border-radius:8px;background-color:#132337;">
                    <a href="${confirmUrl}" target="_blank" style="display:inline-block;padding:14px 32px;font-size:14px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:8px;border:1px solid #d4a037;">
                      Confirm Account &rsaquo;
                    </a>
                  </td>
                </tr>
              </table>

              <p style="margin:0 0 12px;font-size:12px;line-height:1.6;color:#64748b;">
                This confirmation link will expire in <strong>24 hours</strong>. If the button above does not work, copy and paste this URL into your browser:
              </p>
              <p style="margin:0;font-size:11px;line-height:1.5;word-break:break-all;color:#9c6e12;background-color:#fefce8;padding:10px 12px;border-radius:8px;border:1px solid #fde68a;">
                ${confirmUrl}
              </p>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background-color:#0c1826;padding:20px 32px;text-align:center;">
              <p style="margin:0;font-size:11px;letter-spacing:1.5px;text-transform:uppercase;color:#d4a037;font-weight:600;">
                Learn • Grow • Achieve
              </p>
              <p style="margin:6px 0 0;font-size:11px;color:#94a3b8;">
                JDJS University • Office of Admissions &amp; Testing • Do not reply to this automated message.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

async function sendBrevoEmail(params: {
  toEmail: string;
  toName: string;
  subject: string;
  htmlContent: string;
}): Promise<{ sent: boolean; error?: string }> {
  const brevoKey = process.env.BREVO_API_KEY?.trim();

  // 1. Try Brevo REST API when an xkeysib- API key is configured
  if (brevoKey && brevoKey.startsWith("xkeysib-")) {
    try {
      const res = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "api-key": brevoKey,
        },
        body: JSON.stringify({
          sender: { name: SENDER_NAME, email: SENDER_EMAIL },
          to: [
            {
              email: params.toEmail,
              name: params.toName,
            },
          ],
          subject: params.subject,
          htmlContent: params.htmlContent,
        }),
      });
      if (res.ok) {
        return { sent: true };
      }
      const errText = await res.text();
      console.warn("Brevo REST API failed, trying SMTP fallback:", errText);
    } catch (err) {
      console.warn("Brevo REST API error, trying SMTP fallback:", err);
    }
  }

  // 2. Fallback to Nodemailer SMTP (SMTP_SERVER, SMTP_PORT, BREVO_API_KEY)
  const smtpHost = process.env.SMTP_SERVER?.trim();
  const smtpPort = Number(process.env.SMTP_PORT || 587);
  if (smtpHost && brevoKey) {
    try {
      const transporter = nodemailer.createTransport({
        host: smtpHost,
        port: smtpPort,
        secure: smtpPort === 465,
        auth: {
          user: SENDER_EMAIL,
          pass: brevoKey,
        },
      });
      await transporter.sendMail({
        from: `"${SENDER_NAME}" <${SENDER_EMAIL}>`,
        to: params.toEmail,
        subject: params.subject,
        html: params.htmlContent,
      });
      return { sent: true };
    } catch (err) {
      return {
        sent: false,
        error: err instanceof Error ? err.message : "SMTP send failed.",
      };
    }
  }

  return {
    sent: false,
    error: "Email transport is not configured.",
  };
}

export async function sendConfirmationEmail(
  params: ConfirmationEmailParams
): Promise<{ sent: boolean; error?: string }> {
  return sendBrevoEmail({
    toEmail: params.toEmail,
    toName: `${params.firstName} ${params.lastName}`.trim(),
    subject: `Confirm Your JDJS University Admissions Account (${params.applicantId})`,
    htmlContent: buildConfirmationEmailHtml(params),
  });
}

export async function sendApplicantVerifiedEmail(params: {
  toEmail: string;
  firstName: string;
  lastName: string;
  applicantId: string;
  program: string;
}): Promise<{ sent: boolean; error?: string }> {
  const fullName = escapeHtml(
    `${params.firstName} ${params.lastName}`.trim() || "Applicant"
  );
  const applicantId = escapeHtml(params.applicantId);

  const htmlContent = `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8" /><title>Application Verified</title></head>
<body style="margin:0;padding:0;background-color:#f4f6f9;font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#132337;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f4f6f9;padding:32px 16px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background-color:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e2e8f0;">
        <tr>
          <td style="background-color:#132337;padding:24px 32px;border-bottom:4px solid #d4a037;">
            <p style="margin:0;font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#d4a037;font-weight:700;">JDJS University • Office of Admissions</p>
            <h1 style="margin:6px 0 0;font-family:Georgia,'Times New Roman',serif;font-size:22px;color:#ffffff;font-weight:600;">Documents Verified &amp; Approved</h1>
          </td>
        </tr>
        <tr>
          <td style="padding:32px;">
            <p style="margin:0 0 14px;font-size:15px;">Dear <strong>${fullName}</strong>,</p>
            <p style="margin:0 0 18px;font-size:14px;line-height:1.65;color:#334155;">
              Congratulations! Your submitted admission documents for your <strong>Entrance Application</strong> (Applicant ID: <strong>${applicantId}</strong>) have been <strong>Verified &amp; Approved</strong> by the Admissions Faculty.
            </p>
            <p style="margin:0 0 18px;font-size:14px;line-height:1.65;color:#334155;">
              You may now sign in to the Student Portal to review your Exam Calendar and proceed with your Online Examination.
            </p>
          </td>
        </tr>
        <tr>
          <td style="background-color:#0c1826;padding:18px 32px;text-align:center;">
            <p style="margin:0;font-size:11px;letter-spacing:1.5px;text-transform:uppercase;color:#d4a037;font-weight:600;">Learn • Grow • Achieve</p>
          </td>
        </tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;

  return sendBrevoEmail({
    toEmail: params.toEmail,
    toName: `${params.firstName} ${params.lastName}`.trim(),
    subject: "JDJS University: Your Application & Documents Are Verified",
    htmlContent,
  });
}

export async function sendApplicantProblemEmail(params: {
  toEmail: string;
  firstName: string;
  lastName: string;
  applicantId: string;
  program: string;
  documents: string[];
  message: string;
}): Promise<{ sent: boolean; error?: string }> {
  const fullName = escapeHtml(
    `${params.firstName} ${params.lastName}`.trim() || "Applicant"
  );
  const note = escapeHtml(params.message).replace(/\n/g, "<br/>");
  const docItems = params.documents
    .map((d) => `<li style="margin:4px 0;font-weight:600;color:#132337;">${escapeHtml(d)}</li>`)
    .join("");

  const htmlContent = `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8" /><title>Document Issue Notice</title></head>
<body style="margin:0;padding:0;background-color:#f4f6f9;font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#132337;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f4f6f9;padding:32px 16px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background-color:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e2e8f0;">
        <tr>
          <td style="background-color:#132337;padding:24px 32px;border-bottom:4px solid #d4a037;">
            <p style="margin:0;font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#d4a037;font-weight:700;">JDJS University • Admissions Review</p>
            <h1 style="margin:6px 0 0;font-family:Georgia,'Times New Roman',serif;font-size:22px;color:#ffffff;font-weight:600;">Action Required on Submitted Documents</h1>
          </td>
        </tr>
        <tr>
          <td style="padding:32px;">
            <p style="margin:0 0 14px;font-size:15px;">Dear <strong>${fullName}</strong>,</p>
            <p style="margin:0 0 16px;font-size:14px;line-height:1.65;color:#334155;">
              During the review of your <strong>Entrance Application</strong>, the Admissions Proctor flagged an issue with the following submitted document(s):
            </p>
            <ul style="margin:0 0 18px;padding-left:20px;background-color:#fefce8;border:1px solid #fde68a;border-radius:10px;padding:12px 24px;">
              ${docItems}
            </ul>
            <div style="background-color:#f4f6f9;border-left:4px solid #132337;padding:14px 16px;border-radius:8px;margin-bottom:18px;">
              <p style="margin:0 0 4px;font-size:11px;text-transform:uppercase;letter-spacing:1px;color:#64748b;font-weight:700;">Proctor Message</p>
              <p style="margin:0;font-size:14px;line-height:1.6;color:#132337;">${note}</p>
            </div>
            <p style="margin:0;font-size:13px;color:#475569;">
              Please sign in to the JDJS Student Portal and update the flagged file(s) under <strong>Credentials &amp; Docs</strong>.
            </p>
          </td>
        </tr>
        <tr>
          <td style="background-color:#0c1826;padding:18px 32px;text-align:center;">
            <p style="margin:0;font-size:11px;letter-spacing:1.5px;text-transform:uppercase;color:#d4a037;font-weight:600;">Learn • Grow • Achieve</p>
          </td>
        </tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;

  return sendBrevoEmail({
    toEmail: params.toEmail,
    toName: `${params.firstName} ${params.lastName}`.trim(),
    subject: "JDJS University: Action Required on Your Submitted Documents",
    htmlContent,
  });
}
