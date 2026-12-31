// Dear Naija Bride: Paystack webhook. When a Bride Blueprint seat is paid,
// emails the bride her Google Meet and Inner Circle links through Resend.
// Paystack calls this once per successful payment (and retries if it fails).
// Set as environment variables on the host (never in the code):
//   PAYSTACK_SECRET_KEY    sk_live_... (also used to check the webhook signature)
//   RESEND_API_KEY         re_...
//   DNB_EMAIL_FROM         e.g. Mivia Events <hello@miviaevents.com> (domain verified in Resend)
//   DNB_EMAIL_REPLY_TO     optional, e.g. miviaevents@gmail.com
//   DNB_ZOOM_LINK, DNB_INNER_CIRCLE_LINK  the private links
//   DNB_SEAT_PRICES_NAIRA  optional, defaults to "10000,15000"

import { createHmac, timingSafeEqual } from "node:crypto";

export const dynamic = "force-dynamic";

const ok = () => new Response("ok", { status: 200 });

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);

function signatureValid(raw: string, sig: string | null, key: string) {
  if (!sig) return false;
  const want = Buffer.from(createHmac("sha512", key).update(raw).digest("hex"));
  const got = Buffer.from(sig);
  return want.length === got.length && timingSafeEqual(want, got);
}

function emailHtml(name: string, zoom: string, inner: string) {
  const btn = (href: string, label: string, solid: boolean) =>
    `<a href="${esc(href)}" style="display:block;margin:0 0 12px;padding:15px 18px;text-align:center;text-decoration:none;font:600 13px/1.2 Arial,sans-serif;letter-spacing:.14em;text-transform:uppercase;border-radius:2px;${
      solid ? "background:#CDA562;color:#2E2024;" : "border:1px solid #CDA562;color:#87602B;"
    }">${label}</a>`;
  return `<!DOCTYPE html><html><body style="margin:0;background:#F6E3DE;padding:28px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#FFFCFB;border:1px solid #E6CFA3">
<tr><td style="padding:36px 30px;font:16px/1.6 Georgia,serif;color:#3B2A2F;text-align:center">
<p style="margin:0;font:italic 26px/1.2 Georgia,serif;color:#8E4A5A">Dear Naija Bride</p>
<p style="margin:18px 0 0;font:600 11px/1 Arial,sans-serif;letter-spacing:.24em;color:#87602B;text-transform:uppercase">Payment received</p>
<h1 style="margin:10px 0 0;font:500 28px/1.2 Georgia,serif">Your seat is confirmed${name ? ", " + esc(name) : ""}.</h1>
<p style="margin:14px 0 24px;font:15px/1.6 Arial,sans-serif;color:#6B5458">Welcome to The Bride Blueprint, Saturday 30 January 2027, 11am WAT · 10am UK, live on Google Meet.</p>
${zoom ? btn(zoom, "Open the Google Meet link", true) : ""}
${inner ? btn(inner, "Join the Inner Circle on WhatsApp", false) : ""}
<p style="margin:22px 0 0;font:14px/1.6 Arial,sans-serif;color:#6B5458;text-align:left">
<b style="color:#3B2A2F">Save this email.</b> Tap the class link on Saturday 30 January at 11am WAT (10am UK) to join.<br><br>
<b style="color:#3B2A2F">Join the Inner Circle.</b> We approve every request, so use the WhatsApp number you want us to recognise.<br><br>
These links are for you only, so please don't share them.</p>
<p style="margin:26px 0 0;font:italic 24px/1 Georgia,serif;color:#B5677A">Olivia</p>
<p style="margin:6px 0 0;font:600 10px/1 Arial,sans-serif;letter-spacing:.24em;color:#87602B">MIVIA EVENTS</p>
</td></tr></table></td></tr></table></body></html>`;
}

export async function POST(request: Request) {
  const key = process.env.PAYSTACK_SECRET_KEY;
  const resendKey = process.env.RESEND_API_KEY;
  const from = process.env.DNB_EMAIL_FROM;
  if (!key) return new Response("not configured", { status: 500 });

  const raw = await request.text();
  if (!signatureValid(raw, request.headers.get("x-paystack-signature"), key)) {
    return new Response("bad signature", { status: 401 });
  }

  type Charge = {
    status?: string; currency?: string; amount?: number; reference?: string; id?: number;
    metadata?: { referrer?: string } | null;
    customer?: { email?: string; first_name?: string | null };
  };
  let event: { event?: string; data?: Charge };
  try {
    event = JSON.parse(raw);
  } catch {
    return ok();
  }
  const t: Charge = event.data || {};
  if (event.event !== "charge.success" || t.status !== "success" || t.currency !== "NGN") return ok();

  // Only Bride Blueprint seats: exact seat prices, and from a dnb- page when Paystack says which page.
  const prices = (process.env.DNB_SEAT_PRICES_NAIRA || "10000,15000").split(",").map((n) => Number(n) * 100);
  if (!prices.includes(Number(t.amount))) return ok();
  const referrer = String(t.metadata?.referrer || "");
  if (referrer && !referrer.includes("/pay/dnb-")) return ok();

  const to = String(t.customer?.email || "");
  if (!resendKey || !from || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) return ok();

  const name = String(t.customer?.first_name || "").trim().slice(0, 40);
  const zoom = process.env.DNB_ZOOM_LINK || "";
  const inner = process.env.DNB_INNER_CIRCLE_LINK || "";

  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + resendKey,
      "Content-Type": "application/json",
      // Paystack can retry a webhook; this stops a second copy of the same email.
      "Idempotency-Key": "dnb-" + String(t.reference || t.id),
    },
    body: JSON.stringify({
      from,
      to: [to],
      reply_to: process.env.DNB_EMAIL_REPLY_TO || undefined,
      subject: "Your Bride Blueprint seat is confirmed 🤍",
      html: emailHtml(name, zoom, inner),
      text:
        `Your seat is confirmed${name ? ", " + name : ""}.\n\nThe Bride Blueprint, Saturday 30 January 2027, 11am WAT (10am UK), live on Google Meet.\n\n` +
        (zoom ? `Google Meet link: ${zoom}\n` : "") +
        (inner ? `Inner Circle on WhatsApp: ${inner}\n` : "") +
        `\nThese links are for you only, so please don't share them.\n\nOlivia, Mivia Events`,
    }),
  }).catch(() => null);

  // A failed send returns 500 so Paystack retries later.
  if (!r || (!r.ok && r.status !== 409)) return new Response("email failed", { status: 500 });
  return ok();
}
