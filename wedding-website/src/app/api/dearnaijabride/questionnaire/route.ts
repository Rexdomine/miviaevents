// Dear Naija Bride: the short questionnaire on the thank-you page.
// Only brides with a real paid seat can send it (the payment reference is
// checked with Paystack). Answers are emailed to Mivia Events.
//   DNB_FORM_TO  optional, defaults to miviaevents@gmail.com

import { esc, paidSeat, sendMail, validReference } from "@/lib/dnb";

export const dynamic = "force-dynamic";

const reply = (body: object, status: number) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

const QUESTIONS = [
  ["started", "Have you started planning your wedding?"],
  ["stage", "What stage of planning are you currently at?"],
  ["challenge", "What has been your biggest challenge?"],
  ["struggles", "Are you struggling with budgeting, vendors, coordination or family expectations?"],
  ["wish", "What is one thing you wish someone would explain about wedding planning?"],
] as const;

const clean = (v: unknown, max = 1500) =>
  (Array.isArray(v) ? v.map(String).join(", ") : typeof v === "string" ? v : "").trim().slice(0, max);

export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return reply({ ok: false, reason: "bad_request" }, 400);
  }
  const reference = clean(body.reference, 100);
  if (!validReference(reference)) return reply({ ok: false, reason: "missing_reference" }, 400);

  const answers = QUESTIONS.map(([k, q]) => [q, clean(body[k])] as const);
  if (answers.every(([, a]) => !a)) return reply({ ok: false, reason: "empty" }, 400);

  const t = await paidSeat(reference);
  if (t === "not_configured") return reply({ ok: false, reason: "not_configured" }, 500);
  if (t === "unreachable") return reply({ ok: false, reason: "paystack_unreachable" }, 502);
  if (!t) return reply({ ok: false, reason: "not_paid" }, 402);

  const c = t.customer || {};
  const name = [c.first_name, c.last_name].filter(Boolean).join(" ").trim() || "A bride";
  const email = String(c.email || "");
  const phone = String(c.phone || "");
  const seat = Number(t.amount) / 100;

  const rows = answers
    .map(([q, a]) => `<tr><td style="padding:12px 0;border-bottom:1px solid #EFE2DE"><p style="margin:0;font:600 13px/1.4 Arial,sans-serif;color:#87602B">${esc(q)}</p><p style="margin:6px 0 0;font:15px/1.55 Arial,sans-serif;color:#3B2A2F;white-space:pre-wrap">${a ? esc(a) : "<i style='color:#9a8a8d'>No answer</i>"}</p></td></tr>`)
    .join("");
  const html = `<div style="background:#F6E3DE;padding:24px 12px"><table role="presentation" width="100%" style="max-width:560px;margin:0 auto;background:#FFFCFB;border:1px solid #E6CFA3"><tr><td style="padding:28px 26px">
<p style="margin:0;font:600 11px/1 Arial,sans-serif;letter-spacing:.22em;color:#87602B;text-transform:uppercase">The Bride Blueprint 2.0 · Questionnaire</p>
<h1 style="margin:10px 0 4px;font:500 24px/1.25 Georgia,serif;color:#3B2A2F">${esc(name)}</h1>
<p style="margin:0 0 14px;font:14px/1.6 Arial,sans-serif;color:#6B5458">${esc(email)}${phone ? " · " + esc(phone) : ""} · ₦${seat.toLocaleString("en-NG")} seat · ref ${esc(reference)}</p>
<table role="presentation" width="100%">${rows}</table></td></tr></table></div>`;
  const text =
    `The Bride Blueprint 2.0 questionnaire\n${name} · ${email}${phone ? " · " + phone : ""} · ₦${seat} seat · ref ${reference}\n\n` +
    answers.map(([q, a]) => `${q}\n${a || "(no answer)"}`).join("\n\n");

  const sent = await sendMail({
    to: process.env.DNB_FORM_TO || "miviaevents@gmail.com",
    replyTo: email || undefined,
    subject: `Bride Blueprint 2.0 questionnaire: ${name}`,
    html,
    text,
  });
  if (!sent) return reply({ ok: false, reason: "email_failed" }, 502);
  return reply({ ok: true }, 200);
}
