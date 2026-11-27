import { db } from "@/lib/db";

export type Mail = {
  to: string;
  subject: string;
  text: string;
  html: string;
  kind: "review" | "admin-alert" | "digest" | "join-request";
  headers?: Record<string, string>;
};

/** Base URL used for links inside emails. */
export const appUrl = () =>
  (
    process.env.APP_URL ??
    (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3070")
  ).replace(/\/$/, "");

const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const oneLine = (s: string) => s.replace(/[\r\n]+/g, " ").trim();

/**
 * Send an email and record it in the outbox. Never throws: a mail problem must not break the
 * action that triggered it. Without SMTP_URL nothing leaves the machine; the message is only logged.
 */
export async function sendMail(mail: Mail): Promise<"SENT" | "LOGGED" | "FAILED"> {
  const subject = oneLine(mail.subject);
  let status: "SENT" | "LOGGED" | "FAILED" = "LOGGED";
  let error: string | null = null;

  try {
    const smtp = process.env.SMTP_URL;
    const postal = process.env.MAIL_POSTAL_ADDRESS?.trim();
    if (smtp) {
      const { createTransport } = await import("nodemailer");
      await createTransport(smtp).sendMail({
        from: process.env.MAIL_FROM ?? "Next Shindig <no-reply@localhost>",
        to: mail.to,
        subject,
        // Commercial-email rules (CAN-SPAM) require the sender's postal address in the message
        text: postal ? `${mail.text}
--
${postal}
` : mail.text,
        html: postal ? mail.html.replace("</body>", `<p style="max-width:560px;margin:0 auto;font-size:12px;color:#64748b">${escapeHtml(postal)}</p></body>`) : mail.html,
        headers: mail.headers,
      });
      status = "SENT";
    } else {
      console.info(`[mail:logged] ${mail.kind} -> ${mail.to}: ${subject}`);
    }
  } catch (e) {
    status = "FAILED";
    error = e instanceof Error ? e.message.slice(0, 300) : "unknown error";
    console.error(`[mail:failed] ${mail.kind} -> ${mail.to}: ${error}`);
  }

  try {
    await db.emailLog.create({ data: { to: mail.to, subject, body: mail.text, kind: mail.kind, status, error } });
  } catch (e) {
    console.error("[mail] could not write outbox record:", e instanceof Error ? e.message : e);
  }
  return status;
}
