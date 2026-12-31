// Dear Naija Bride: turns off the ₦10,000 early-bird Paystack page once the
// early-bird week is over, so a saved link can't be used after 7 January.
// The page calls this after the early-bird deadline; it checks the date itself.
//   DNB_EARLY_PAGE   optional, defaults to "dnb-earlybird" (the page's custom link)
//   DNB_EARLY_END    optional, defaults to 2027-01-07T23:59:59+01:00

export const dynamic = "force-dynamic";

let closed = false;

export async function POST() {
  const end = new Date(process.env.DNB_EARLY_END || "2027-01-07T23:59:59+01:00");
  if (Date.now() <= end.getTime()) return Response.json({ ok: true, closed: false, reason: "early_bird_open" });
  if (closed) return Response.json({ ok: true, closed: true });

  const key = process.env.PAYSTACK_SECRET_KEY;
  if (!key) return Response.json({ ok: false, reason: "not_configured" }, { status: 500 });
  const page = encodeURIComponent(process.env.DNB_EARLY_PAGE || "dnb-earlybird");
  try {
    const r = await fetch("https://api.paystack.co/page/" + page, {
      method: "PUT",
      headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
      body: JSON.stringify({ active: false }),
      cache: "no-store",
    });
    const body = await r.json().catch(() => ({}));
    if (r.ok && body?.status === true) {
      closed = true;
      return Response.json({ ok: true, closed: true });
    }
    console.error("dnb close-early failed", r.status, body?.message);
    return Response.json({ ok: false, reason: "paystack_refused" }, { status: 502 });
  } catch {
    return Response.json({ ok: false, reason: "paystack_unreachable" }, { status: 502 });
  }
}
