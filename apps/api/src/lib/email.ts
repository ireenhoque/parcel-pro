import env from "../config/env.js";

interface EmailMessage {
  to: string;
  subject: string;
  text: string;
}

/**
 * Sends an email through Resend when configured.
 *
 * For local development (or before an email provider is set up) the message is
 * written to the server console instead. Password reset is only fully
 * operational once RESEND_API_KEY and EMAIL_FROM are configured.
 */
export const sendEmail = async ({ to, subject, text }: EmailMessage): Promise<void> => {
  if (!env.RESEND_API_KEY || !env.EMAIL_FROM) {
    console.warn(
      `[email] Provider not configured. Email to ${to} was not sent (subject: "${subject}").`
    );

    if (env.NODE_ENV !== "production") {
      console.info(`[email] Development message:\n${text}`);
    }

    return;
  }

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: env.EMAIL_FROM,
      to: [to],
      subject,
      text,
    }),
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Failed to send email (${response.status}): ${body}`);
  }
};
