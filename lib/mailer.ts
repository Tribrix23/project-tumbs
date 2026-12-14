import nodemailer from "nodemailer";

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

function buildEmailHeader(eyebrow: string, title: string): string {
  return `          <!-- Navy & Gold Header -->
          <tr>
            <td style="background-color:#132337;padding:26px 32px;border-bottom:4px solid #d4a037;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                <tr>
                  <td width="60" valign="middle" style="padding-right:16px;">
                    <img
                      src="https://jdjs.devctr.com/logo.png"
                      alt="JDJS University Crest"
                      width="52"
                      height="52"
                      style="display:block;width:52px;height:52px;object-fit:contain;"
                    />
                  </td>
                  <td valign="middle">
                    <p style="margin:0;font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#d4a037;font-weight:700;">
                      ${eyebrow}
                    </p>
                    <h1 style="margin:6px 0 0;font-family:Georgia,'Times New Roman',serif;font-size:22px;line-height:1.25;color:#ffffff;font-weight:600;">
                      ${title}
                    </h1>
                  </td>
                </tr>
              </table>
            </td>
          </tr>`;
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
                      src="https://jdjs.devctr.com/logo.png"
                      alt="JDJS University Crest"
                      width="52"
                      height="52"
                      style="display:block;width:52px;height:52px;object-fit:contain;"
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

async function sendSmtpEmail(params: {
  toEmail: string;
  toName: string;
  subject: string;
  htmlContent: string;
}): Promise<{ sent: boolean; error?: string }> {
  const host = process.env.SMTP_HOST?.trim();
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.trim();
  const secureSetting = process.env.SMTP_SECURE?.trim().toLowerCase();

  if (!host || !user || !pass) {
    return { sent: false, error: "Set SMTP_HOST, SMTP_USER, and SMTP_PASS to configure email delivery." };
  }
  if (secureSetting && secureSetting !== "true" && secureSetting !== "false") {
    return { sent: false, error: "SMTP_SECURE must be true or false." };
  }
  const port = Number(process.env.SMTP_PORT?.trim() || (secureSetting === "true" ? 465 : 587));
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    return { sent: false, error: "SMTP_PORT must be a valid port number." };
  }
  const secure = secureSetting ? secureSetting === "true" : port === 465;

  try {
    const transporter = nodemailer.createTransport({
      host,
      port,
      secure,
      requireTLS: !secure,
      auth: { user, pass },
    });
    await transporter.sendMail({
      from: { name: SENDER_NAME, address: user },
      to: { name: params.toName, address: params.toEmail },
      subject: params.subject,
      html: params.htmlContent,
    });
    return { sent: true };
  } catch (error) {
    const code = (error as { responseCode?: number } | null)?.responseCode;
    return {
      sent: false,
      error: typeof code === "number" ? `The SMTP server rejected the email (SMTP ${code}).` : "SMTP delivery failed.",
    };
  }
}

export function sendPasswordResetEmail({ email, code, accountType }: {
  email: string;
  code: string;
  accountType: "applicant" | "faculty";
}) {
  const portal = accountType === "faculty" ? "Faculty" : "Applicant";
  return sendSmtpEmail({
    toEmail: email,
    toName: "",
    subject: `JDJS ${portal} password reset code`,
    htmlContent: `<p>Enter this code to reset your JDJS ${portal} password.</p>
      <p style="font-size:28px;letter-spacing:5px"><strong>${escapeHtml(code)}</strong></p>
      <p>The code expires in 10 minutes. If you didn’t request a password reset, you can ignore this email.</p>`,
  });
}

export function sendConnectedPasswordChangeCode({ email, code }: { email: string; code: string }) {
  return sendSmtpEmail({ toEmail: email, toName: "", subject: "JDJS Club administrator password change code",
    htmlContent: `<p>Your JDJS Super Administrator approved a Club administrator password change.</p>
      <p>Enter this code to verify your inbox and complete that approved request:</p>
      <p style="font-size:28px;letter-spacing:5px"><strong>${escapeHtml(code)}</strong></p>
      <p>The code expires in 10 minutes or when the approval expires, whichever comes first. If you did not request this change, do not share this code and contact your JDJS administrator.</p>` });
}

export async function sendConfirmationEmail(
  params: ConfirmationEmailParams
): Promise<{ sent: boolean; error?: string }> {
  return sendSmtpEmail({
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
          ${buildEmailHeader("JDJS University • Office of Admissions", "Documents Verified &amp; Approved")}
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

  return sendSmtpEmail({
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
          ${buildEmailHeader("JDJS University • Admissions Review", "Action Required on Submitted Documents")}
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

  return sendSmtpEmail({
    toEmail: params.toEmail,
    toName: `${params.firstName} ${params.lastName}`.trim(),
    subject: "JDJS University: Action Required on Your Submitted Documents",
    htmlContent,
  });
}

export async function sendExamResultEmail(params: {
  toEmail: string;
  applicantName: string;
  testTitle: string;
  appliedProgram?: string;
  totalScore: number;
  totalPossiblePoints: number;
  computedGpa: number;
  minGpaRequired?: number;
  qualified: boolean;
  availableCourses: Array<{
    name: string;
    minGpa: number;
    isBoardCourse: boolean;
  }>;
}): Promise<{ sent: boolean; error?: string }> {
  const fullName = escapeHtml(params.applicantName.trim() || "Applicant");
  const testTitle = escapeHtml(
    params.testTitle.trim() || "College Admission Test"
  );
  const appliedProgram = params.appliedProgram
    ? escapeHtml(params.appliedProgram)
    : null;
  const gpaStr = params.computedGpa.toFixed(2);
  const minGpaStr =
    params.minGpaRequired !== undefined
      ? params.minGpaRequired.toFixed(2)
      : null;

  const coursesHtml =
    params.availableCourses.length > 0
      ? params.availableCourses
          .map(
            (c) =>
              `<li style="margin:6px 0;font-size:13px;color:#132337;"><strong>${escapeHtml(
                c.name
              )}</strong>${
                c.isBoardCourse
                  ? ' <span style="font-size:11px;color:#9c6e12;font-weight:700;">(Board Course)</span>'
                  : ""
              } <span style="color:#64748b;">• Min GPA: ${c.minGpa.toFixed(2)}</span></li>`
          )
          .join("")
      : `<li style="margin:6px 0;font-size:13px;color:#334155;line-height:1.6;">
          Your current GPA (<strong>${gpaStr}</strong>) is below the minimum cut-off for the listed degree programs.
          Please note that you <strong>cannot retake the entrance examination until next academic year</strong>.
          However, having a low GPA does not automatically stop you from entering JDJS University—please <strong>stay tuned as the Office of Admissions may still call you</strong> for further evaluation, though admission will be competitive and difficult so please keep realistic expectations.
        </li>`;

  const statusBadge = params.qualified
    ? `<span style="display:inline-block;padding:4px 12px;border-radius:999px;background-color:#dcfce7;color:#166534;font-size:12px;font-weight:700;">Qualified</span>`
    : `<span style="display:inline-block;padding:4px 12px;border-radius:999px;background-color:#fef3c7;color:#92400e;font-size:12px;font-weight:700;">Below Program Cut-off</span>`;

  const htmlContent = `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8" /><title>Official Entrance Examination Result</title></head>
<body style="margin:0;padding:0;background-color:#f4f6f9;font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#132337;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f4f6f9;padding:32px 16px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background-color:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e2e8f0;">
        ${buildEmailHeader("JDJS University • Office of Admissions", "Official Entrance Examination Result")}
        <tr>
          <td style="padding:32px;">
            <p style="margin:0 0 14px;font-size:15px;">Dear <strong>${fullName}</strong>,</p>
            <p style="margin:0 0 18px;font-size:14px;line-height:1.65;color:#334155;">
              Your official result for <strong>${testTitle}</strong> has been released by the Office of Admissions.
            </p>

            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f4f6f9;border-radius:12px;border:1px solid #e2e8f0;margin-bottom:20px;">
              <tr>
                <td style="padding:18px 20px;font-size:13px;line-height:1.8;color:#132337;">
                  <div><span style="color:#64748b;">Examination Score:</span> <strong>${params.totalScore} / ${params.totalPossiblePoints}</strong></div>
                  <div><span style="color:#64748b;">Computed Entrance GPA:</span> <strong style="color:#9c6e12;">${gpaStr} / 4.00</strong></div>
                  ${
                    appliedProgram
                      ? `<div><span style="color:#64748b;">Applied Program:</span> <strong>${appliedProgram}</strong>${minGpaStr ? ` (Min GPA: ${minGpaStr})` : ""} &nbsp;${statusBadge}</div>`
                      : `<div><span style="color:#64748b;">Result Status:</span> ${statusBadge}</div>`
                  }
                </td>
              </tr>
            </table>

            <p style="margin:0 0 8px;font-size:12px;letter-spacing:1px;text-transform:uppercase;color:#64748b;font-weight:700;">
              Available Courses You Can Enroll In
            </p>
            <ul style="margin:0 0 20px;padding:12px 24px;background-color:#ffffff;border:1px solid #e2e8f0;border-radius:10px;">
              ${coursesHtml}
            </ul>

            <p style="margin:0;font-size:13px;color:#475569;">
              Please sign in to the <strong>JDJS Student Portal</strong> for your complete admissions summary and next steps.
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

  return sendSmtpEmail({
    toEmail: params.toEmail,
    toName: params.applicantName.trim() || "Applicant",
    subject: `JDJS University: Your Entrance Examination Result (GPA ${gpaStr})`,
    htmlContent,
  });
}

export async function sendCourseExamReminderEmail(params: {
  toEmail: string;
  applicantName: string;
  courseName: string;
  examDateLabel: string;
  examTimeLabel?: string;
}) {
  const htmlContent = `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8" /><title>Course Entrance Examination Reminder</title></head>
<body style="margin:0;padding:0;background-color:#f4f6f9;font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#132337;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f4f6f9;padding:32px 16px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background-color:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e2e8f0;">
        ${buildEmailHeader("JDJS University • Course Admissions", "Upcoming Examination Reminder")}
        <tr>
          <td style="padding:32px;">
            <p style="margin:0 0 16px;font-size:15px;">Dear <strong>${escapeHtml(params.applicantName || "Applicant")}</strong>,</p>
            <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#334155;">
              Your departmental entrance examination for <strong>${escapeHtml(params.courseName)}</strong> is scheduled on
              <strong>${escapeHtml(params.examDateLabel)}</strong>${
                params.examTimeLabel
                  ? ` (<strong>${escapeHtml(params.examTimeLabel)}</strong>)`
                  : ""
              }.
            </p>
            <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#334155;">
              Please log in to your Student Portal on your scheduled exam date to take the online examination, and ensure your camera, lighting, and internet connection are ready.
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

  return sendSmtpEmail({
    toEmail: params.toEmail,
    toName: params.applicantName.trim() || "Applicant",
    subject: `JDJS University: ${params.courseName} Exam Reminder (${params.examDateLabel})`,
    htmlContent,
  });
}

export function isExampleEmail(email: string): boolean {
  const domain = email.trim().toLowerCase().split("@")[1] ?? "";
  return (
    !domain ||
    domain === "example.com" ||
    domain === "example.org" ||
    domain === "example.net" ||
    domain === "example.test"
  );
}

export async function sendCourseAcceptanceEmail(params: {
  toEmail: string;
  firstName: string;
  lastName: string;
  applicantId: string;
  courseName: string;
}): Promise<{ sent: boolean; skipped?: boolean; error?: string }> {
  if (isExampleEmail(params.toEmail)) {
    return { sent: false, skipped: true };
  }

  const fullName = escapeHtml(
    `${params.firstName} ${params.lastName}`.trim() || "Applicant"
  );
  const applicantId = escapeHtml(params.applicantId);
  const courseName = escapeHtml(params.courseName);

  const htmlContent = `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8" /><title>Official Admission Acceptance</title></head>
<body style="margin:0;padding:0;background-color:#f4f6f9;font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#132337;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f4f6f9;padding:32px 16px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background-color:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e2e8f0;">
        <tr>
          ${buildEmailHeader("JDJS University • Course Admissions", "Official Acceptance Announcement")}
        </tr>
        <tr>
          <td style="padding:32px;">
            <p style="margin:0 0 14px;font-size:15px;">Dear <strong>${fullName}</strong>,</p>
            <p style="margin:0 0 18px;font-size:14px;line-height:1.65;color:#334155;">
              Congratulations! We are pleased to inform you that you have been <strong>officially accepted</strong> into <strong>${courseName}</strong> at JDJS University (Applicant ID: <strong>${applicantId}</strong>).
            </p>
            <p style="margin:0 0 18px;font-size:14px;line-height:1.65;color:#334155;">
              Please sign in to your Student Portal to view your updated admission status and official announcements.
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

  return sendSmtpEmail({
    toEmail: params.toEmail,
    toName: `${params.firstName} ${params.lastName}`.trim() || "Applicant",
    subject: `JDJS University: Officially Accepted to ${params.courseName}`,
    htmlContent,
  });
}

export async function sendSupportTicketEmail(params: {
  draftText: string;
  transcript: Array<{ role: "user" | "assistant"; text: string }>;
}): Promise<{ sent: boolean; error?: string }> {
  const supportEmail = "university.jdjs.edu@gmail.com";
  const safeDraft = escapeHtml(params.draftText).replace(/\n/g, "<br />");
  const safeTranscript = params.transcript
    .slice(-12)
    .map(
      (item) =>
        `<p style="margin:0 0 8px;font-size:12px;color:#334155;"><strong>${
          item.role === "user" ? "User" : "Vin (Assistant)"
        }:</strong> ${escapeHtml(item.text)}</p>`
    )
    .join("");

  const htmlContent = `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8" /><title>Admissions Support Request Ticket</title></head>
<body style="margin:0;padding:0;background-color:#f4f6f9;font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#132337;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f4f6f9;padding:32px 16px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:640px;background-color:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e2e8f0;">
        <tr>
          ${buildEmailHeader("JDJS University • Vin Assistant", "New Support Request Ticket")}
        </tr>
        <tr>
          <td style="padding:28px 32px;">
            <p style="margin:0 0 12px;font-size:13px;font-weight:700;text-transform:uppercase;letter-spacing:1px;color:#d4a037;">Drafted Request Summary</p>
            <div style="margin:0 0 22px;padding:16px;border-radius:12px;background-color:#f8fafc;border:1px solid #e2e8f0;font-size:14px;line-height:1.6;color:#132337;">
              ${safeDraft}
            </div>
            <p style="margin:0 0 10px;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:1px;color:#64748b;">Recent Conversation Context</p>
            <div style="padding:14px;border-radius:10px;background-color:#f8fafc;border:1px solid #e2e8f0;">
              ${safeTranscript}
            </div>
          </td>
        </tr>
        <tr>
          <td style="background-color:#0c1826;padding:16px 32px;text-align:center;">
            <p style="margin:0;font-size:11px;letter-spacing:1.5px;text-transform:uppercase;color:#d4a037;font-weight:600;">JDJS University Admissions Support</p>
          </td>
        </tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;

  return sendSmtpEmail({
    toEmail: supportEmail,
    toName: "JDJS University Admissions Support",
    subject: "JDJS Hub Admissions: New Support Request Ticket from Vin",
    htmlContent,
  });
}

export async function sendConnectedSiteAdminCreatedEmail(params: {
  toEmail: string;
  displayName: string;
  systemName: string;
  password: string;
}): Promise<{ sent: boolean; error?: string }> {
  const safeName = escapeHtml(params.displayName.trim() || "Administrator");
  const safeEmail = escapeHtml(params.toEmail);
  const safeSystem = escapeHtml(params.systemName);
  const safePassword = escapeHtml(params.password);

  const htmlContent = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Administrator Access Granted</title>
</head>
<body style="margin:0;padding:0;background-color:#f4f6f9;font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#132337;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f4f6f9;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background-color:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e2e8f0;box-shadow:0 4px 20px rgba(19,35,55,0.08);">
${buildEmailHeader("JDJS University • System Administration", "Administrator Access Granted")}
          <tr>
            <td style="padding:32px;">
              <p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#132337;">
                Hello <strong>${safeName}</strong>,
              </p>
              <p style="margin:0 0 20px;font-size:14px;line-height:1.65;color:#334155;">
                You have been given administrator access to the <strong>${safeSystem}</strong> system. Use the credentials below to sign in to your connected site administrator account.
              </p>

              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f4f6f9;border-radius:12px;border:1px solid #e2e8f0;margin-bottom:20px;">
                <tr>
                  <td style="padding:16px 20px;font-size:13px;line-height:1.8;color:#132337;">
                    <div><span style="color:#64748b;">System:</span> <strong>${safeSystem}</strong></div>
                    <div><span style="color:#64748b;">Email:</span> <strong>${safeEmail}</strong></div>
                    <div><span style="color:#64748b;">Password:</span> <code style="background-color:#ffffff;padding:2px 6px;border-radius:4px;border:1px solid #cbd5e1;font-family:Consolas,Monaco,monospace;font-size:13px;">${safePassword}</code></div>
                  </td>
                </tr>
              </table>

              <div style="margin:0;padding:14px 16px;border-radius:10px;background-color:#fefce8;border:1px solid #fde68a;font-size:13px;line-height:1.6;color:#854d0e;">
                <strong>Confidentiality Notice:</strong> Please keep this email hidden and private. Do not share your password or forward this message to anyone.
              </div>
            </td>
          </tr>
          <tr>
            <td style="background-color:#0c1826;padding:18px 32px;text-align:center;">
              <p style="margin:0;font-size:11px;letter-spacing:1.5px;text-transform:uppercase;color:#d4a037;font-weight:600;">
                JDJS University • User Management
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  return sendSmtpEmail({
    toEmail: params.toEmail,
    toName: params.displayName.trim() || "Administrator",
    subject: `Administrator Access Granted: ${params.systemName} System`,
    htmlContent,
  });
}
