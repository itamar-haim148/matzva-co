/** Brevo send to the lead recipient. Returns whether it was delivered. No-op if not configured. */
export async function sendBrevo(subject: string, htmlContent: string): Promise<boolean> {
  const key = process.env.BREVO_API_KEY;
  const to = process.env.LEADS_NOTIFY_EMAIL;
  const from = process.env.BREVO_SENDER_EMAIL;
  if (!key || !to || !from) return false;
  try {
    const res = await fetch(process.env.BREVO_API_URL || "https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      signal: AbortSignal.timeout(10_000),
      headers: { "api-key": key, "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({
        sender: { email: from, name: "מצבה יהודית — לידים" },
        to: [{ email: to }],
        subject,
        htmlContent,
      }),
    });
    if (!res.ok) console.error("[LEAD] brevo error", res.status);
    return res.ok;
  } catch (err) {
    console.error("[LEAD] brevo email failed:", (err as Error).message);
    return false;
  }
}
