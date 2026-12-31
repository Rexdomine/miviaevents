// Shared helpers for the Dear Naija Bride (The Bride Blueprint) routes.
// Environment variables (set on the host, never in the code):
//   PAYSTACK_SECRET_KEY                 sk_live_...
//   GMAIL_USER, GMAIL_APP_PASSWORD      send email through Gmail (preferred)
//   RESEND_API_KEY, DNB_EMAIL_FROM      or send through Resend instead
//   DNB_EMAIL_REPLY_TO                  optional reply-to address
//   DNB_MIN_AMOUNT_NAIRA                optional, defaults to 10000

import nodemailer from "nodemailer";

export type Charge = {
  status?: string;
  currency?: string;
  amount?: number;
  reference?: string;
  id?: number;
  paid_at?: string;
  metadata?: { referrer?: string } | null;
  customer?: { email?: string; first_name?: string | null; last_name?: string | null; phone?: string | null };
};

export const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);

export const validReference = (r: string) => /^[A-Za-z0-9_.=-]{6,100}$/.test(r);

/** Looks the payment up on Paystack. Returns the charge only if it is a real, full seat payment. */
export async function paidSeat(reference: string): Promise<Charge | null | "unreachable" | "not_configured"> {
  const key = process.env.PAYSTACK_SECRET_KEY;
  if (!key) return "not_configured";
  try {
    const r = await fetch("https://api.paystack.co/transaction/verify/" + encodeURIComponent(reference), {
      headers: { Authorization: "Bearer " + key },
      cache: "no-store",
    });
    const body = await r.json().catch(() => ({}));
    const t: Charge = body?.data || {};
    const minKobo = Number(process.env.DNB_MIN_AMOUNT_NAIRA || 10000) * 100;
    const ok = r.ok && body?.status === true && t.status === "success" && t.currency === "NGN" && Number(t.amount) >= minKobo;
    return ok ? t : null;
  } catch {
    return "unreachable";
  }
}

let gmail: nodemailer.Transporter | null = null;

export const mailConfigured = () =>
  !!(process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD) || !!(process.env.RESEND_API_KEY && process.env.DNB_EMAIL_FROM);

/** Sends an email through Gmail if it is set up, otherwise through Resend. Returns false if neither is set up or the send fails. */
export async function sendMail(m: { to: string; subject: string; html: string; text: string; replyTo?: string; key?: string }) {
  const replyTo = m.replyTo || process.env.DNB_EMAIL_REPLY_TO || undefined;
  const user = process.env.GMAIL_USER;
  const pass = process.env.GMAIL_APP_PASSWORD;
  if (user && pass) {
    gmail ??= nodemailer.createTransport({ service: "gmail", auth: { user, pass: pass.replace(/\s+/g, "") } });
    try {
      await gmail.sendMail({ from: `Mivia Events <${user}>`, to: m.to, subject: m.subject, html: m.html, text: m.text, replyTo });
      return true;
    } catch (e) {
      console.error("dnb gmail send failed", e);
      return false;
    }
  }
  const resendKey = process.env.RESEND_API_KEY;
  const from = process.env.DNB_EMAIL_FROM;
  if (!resendKey || !from) return false;
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + resendKey,
      "Content-Type": "application/json",
      ...(m.key ? { "Idempotency-Key": m.key } : {}),
    },
    body: JSON.stringify({ from, to: [m.to], reply_to: replyTo, subject: m.subject, html: m.html, text: m.text }),
  }).catch(() => null);
  return !!r && (r.ok || r.status === 409);
}
