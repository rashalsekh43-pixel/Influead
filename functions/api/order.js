import { allowed, hash, sameOrigin } from "../../server.js";
import { plans, purchasable, customer } from "../../payments.js";
import {
  submit,
  status,
  create,
  orderQuery,
  receipt,
} from "../../pay-server.js";
const reply = (data, status = 200, headers = {}) =>
  Response.json(data, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      ...headers,
    },
  });
const error = (message, status = 400) => reply({ message }, status);
const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
export async function onRequest(ctx) {
  const { request, env } = ctx,
    url = new URL(request.url),
    db = env.PAY_DB;
  if (!db)
    return error("Checkout is temporarily unavailable. Please email us.", 503);
  const key = request.headers
    .get("Cookie")
    ?.match(/(?:^|;\s*)__Host-orders=([a-f0-9-]{72})(?:;|$)/)?.[1];
  try {
    if (request.method === "GET" && !url.searchParams.has("id")) {
      const token = key || crypto.randomUUID() + crypto.randomUUID();
      return reply({ sitekey: env.TURNSTILE_SITEKEY || "" }, 200, {
        "Set-Cookie":
          "__Host-orders=" +
          token +
          "; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=2592000",
      });
    }
    if (!key)
      return error(
        "Use the original browser with cookies enabled or contact support.",
        403,
      );
    const owner = await hash(key);
    if (request.method === "GET") {
      const id = url.searchParams.get("id");
      if (!uuid.test(id)) return error("Invalid order link.");
      const row = await db
        .prepare(orderQuery + " WHERE o.id=? AND o.owner=?")
        .bind(id, owner)
        .first();
      if (!row)
        return error(
          "Open this order in the original browser or contact support.",
          404,
        );
      return reply({
        id,
        plan: row.plan,
        amount: row.amount,
        status: status(row),
        reason: row.reason && row.state === "Rejected" ? row.reason : null,
        qr: env.MERCHANT_QR_READY === "true",
        receipt: status(row) === "Verified" ? receipt(row) : null,
      });
    }
    if (
      request.method !== "POST" ||
      !sameOrigin(request) ||
      url.hostname !== "influead.pages.dev"
    )
      return error("Request declined.", 403);
    const claim = url.searchParams.has("submit");
    if (claim && !(await allowed(ctx, "claim", 10)))
      return error("Try again in ten minutes.", 429);
    const limit = claim ? 510000 : 10000;
    if (Number(request.headers.get("Content-Length")) > limit)
      return error("Request too large.", 413);
    const reader = request.body?.getReader();
    if (!reader) return error("Missing details.");
    let raw = "",
      size = 0;
    const decoder = new TextDecoder();
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) return error("Request too large.", 413);
      raw += decoder.decode(value, { stream: true });
    }
    let body;
    try {
      body = JSON.parse(raw + decoder.decode());
    } catch {
      return error("Invalid details.");
    }
    if (claim)
      return (await submit(db, owner, body || {}))
        ? reply({ ok: true })
        : error(
            "Check your order, screenshot and 12-digit UTR. Duplicate submissions are blocked. Contact support if already debited.",
            409,
          );
    const { plan, amount, token, requestId } = body || {},
      data = customer(body?.customer);
    if (
      !data ||
      !purchasable(plan) ||
      amount !== plans[plan] ||
      typeof requestId !== "string" ||
      !uuid.test(requestId)
    )
      return error("Check your details and package price.");
    if (
      !env.TURNSTILE_SECRET ||
      typeof token !== "string" ||
      !token ||
      token.length > 2048
    )
      return error("Please complete verification.", 403);
    if (!(await allowed(ctx, "checkout", 12)))
      return error("Too many attempts. Try again in ten minutes.", 429);
    const response = await fetch(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      {
        method: "POST",
        body: new URLSearchParams({
          secret: env.TURNSTILE_SECRET,
          response: token,
        }),
        signal: AbortSignal.timeout(10000),
      },
    );
    const check = await response.json();
    if (
      !response.ok ||
      check.success !== true ||
      check.action !== "checkout" ||
      check.hostname !== url.hostname
    )
      return error("Verification failed. Please try again.", 403);
    const order = await create(db, owner, requestId, plan, data);
    return order
      ? reply(order, order.fresh ? 201 : 200)
      : error(
          "We could not open another order. Check your original browser or email us before paying again.",
          409,
        );
  } catch {
    return error(
      "Could not confirm the order status. Please retry before making a payment.",
      503,
    );
  }
}
