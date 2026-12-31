// Dear Naija Bride: confirms a Paystack payment and, only if it is real and
// paid in full, returns the private Google Meet and Inner Circle links.
// Set these as environment variables on the host (never in the code):
//   PAYSTACK_SECRET_KEY  sk_live_...
//   DNB_ZOOM_LINK        Google Meet link for the class (name kept from the first setup)
//   DNB_INNER_CIRCLE_LINK  Inner Circle WhatsApp group invite link
//   DNB_MIN_AMOUNT_NAIRA optional, defaults to 10000 (the early-bird price)

export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };
const reply = (body: object, status: number) => Response.json(body, { status, headers });

export async function GET(request: Request) {
  const q = new URL(request.url).searchParams;
  const reference = (q.get("reference") || q.get("trxref") || "").trim();
  if (!/^[A-Za-z0-9_.=-]{6,100}$/.test(reference)) return reply({ ok: false, reason: "missing_reference" }, 400);

  const key = process.env.PAYSTACK_SECRET_KEY;
  if (!key) return reply({ ok: false, reason: "not_configured" }, 500);

  try {
    const r = await fetch("https://api.paystack.co/transaction/verify/" + encodeURIComponent(reference), {
      headers: { Authorization: "Bearer " + key },
      cache: "no-store",
    });
    const body = await r.json().catch(() => ({}));
    const t = body?.data;
    const minKobo = Number(process.env.DNB_MIN_AMOUNT_NAIRA || 10000) * 100;
    const paid = r.ok && body?.status === true && t?.status === "success" && t?.currency === "NGN" && Number(t?.amount) >= minKobo;
    if (!paid) return reply({ ok: false, reason: "not_paid" }, 402);

    return reply({
      ok: true,
      name: t?.customer?.first_name || "",
      zoom: process.env.DNB_ZOOM_LINK || "",
      innerCircle: process.env.DNB_INNER_CIRCLE_LINK || "",
    }, 200);
  } catch {
    return reply({ ok: false, reason: "paystack_unreachable" }, 502);
  }
}
