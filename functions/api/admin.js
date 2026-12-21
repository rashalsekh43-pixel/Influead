import { review, confirmCredit, paymentRows } from "../../pay-server.js";
import { allowed, verify, hash, sameOrigin } from "../../server.js";
import { studyData, statuses } from "../../studies.js";
const respond = (data, status = 200, cookie) =>
  Response.json(data, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      ...(cookie ? { "Set-Cookie": cookie } : {}),
    },
  });
const cookie = (token, age) =>
  `__Host-influead=${token}; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=${age}`;
const error = (message, status = 400) => respond({ message }, status);
const invalid = () => error("Check the selected record and values.");
export async function onRequest(ctx) {
  const { request, env } = ctx,
    db = env.DB;
  if (!db || !env.ADMIN_HASH)
    return error("Admin access has not been configured.", 503);
  const post = request.method === "POST";
  if (!post && request.method !== "GET")
    return error("Unsupported method.", 405);
  if (
    post &&
    (!sameOrigin(request) || request.headers.get("X-Influead") !== "admin")
  )
    return error("Request declined.", 403);
  let body = {};
  if (post) {
    if (+request.headers.get("Content-Length") > 100000) return invalid();
    try {
      body = await request.json();
    } catch {
      return invalid();
    }
    if (!body || typeof body !== "object") return invalid();
  }
  const { action, id, value } = body,
    now = Math.floor(Date.now() / 1000);
  try {
    if (action === "login") {
      if (!(await allowed(ctx, "login", 5)))
        return error("Please wait ten minutes before trying again.", 429);
      if (!(await verify(body.password, env.ADMIN_HASH)))
        return error("Sign-in failed.", 401);
      const token = crypto.randomUUID() + crypto.randomUUID();
      await db.prepare("DELETE FROM sessions WHERE expires<=?").bind(now).run();
      await db
        .prepare("INSERT INTO sessions VALUES(?,?)")
        .bind(await hash(token + env.ADMIN_HASH), now + 3600)
        .run();
      return respond({ ok: true }, 200, cookie(token, 3600));
    }
    const token = request.headers
      .get("Cookie")
      ?.match(/(?:^|;\s*)__Host-influead=([a-f0-9-]{72})(?:;|$)/)?.[1];
    const digest = token && (await hash(token + env.ADMIN_HASH));
    const session =
      digest &&
      (await db
        .prepare("SELECT expires FROM sessions WHERE digest=? AND expires>?")
        .bind(digest, now)
        .first());
    if (!session) return error("Please sign in.", 401);
    if (!post) {
      const params = new URL(request.url).searchParams,
        kind = params.get("kind") || "brand";
      if (params.has("image")) {
        const item = await env.PAY_DB.prepare(
          "SELECT image FROM payment_events WHERE seq=? AND image IS NOT NULL",
        )
          .bind(params.get("image"))
          .first();
        return item
          ? new Response(new Uint8Array(item.image), {
              headers: {
                "Content-Type": "image/jpeg",
                "Cache-Control": "private, no-store",
                "X-Content-Type-Options": "nosniff",
                "Content-Security-Policy": "default-src 'none'; sandbox",
              },
            })
          : invalid();
      }
      const offset = Math.max(0, parseInt(params.get("offset")) || 0);
      const queries = {
        brand:
          "SELECT * FROM submissions WHERE kind='brand' ORDER BY created_at DESC,id",
        contact:
          "SELECT * FROM submissions WHERE kind='contact' ORDER BY created_at DESC,id",
        creator:
          "SELECT * FROM submissions WHERE kind='creator' ORDER BY created_at DESC,id",
        directory:
          "SELECT * FROM submissions WHERE kind='creator' AND approved=1 AND json_extract(data,'$.publish')=1 ORDER BY created_at DESC,id",
        consultation: "SELECT * FROM consultations ORDER BY created_at DESC,id",
        studies: "SELECT * FROM studies ORDER BY updated DESC,id",
      };
      if (kind !== "payments" && !Object.hasOwn(queries, kind))
        return invalid();
      const { results } =
        kind === "payments"
          ? { results: await paymentRows(env.PAY_DB, offset, params) }
          : await db
              .prepare(queries[kind] + " LIMIT 21 OFFSET ?")
              .bind(offset)
              .all();
      const gate = await db.prepare("SELECT * FROM directory_gate").first();
      return respond({
        gate,
        revenue:
          kind === "payments"
            ? await env.PAY_DB.prepare(
                `SELECT coalesce(sum(o.amount),0) FROM package_orders o JOIN bills b ON o.id=b.id AND o.amount=b.amount WHERE b.paid>=o.created AND length(b.ref)=12 AND b.ref NOT GLOB '*[^0-9]*' AND NOT EXISTS(SELECT 1 FROM payment_events WHERE order_id=o.id AND state='Refunded')`,
              ).first("coalesce(sum(o.amount),0)")
            : undefined,
        expiresIn: session.expires - now,
        rows: results
          .slice(0, 20)
          .map((row) => ({ ...row, data: JSON.parse(row.data) })),
        more: results.length > 20,
      });
    }
    if (action === "logout") {
      await db
        .prepare("DELETE FROM sessions WHERE digest=?")
        .bind(digest)
        .run();
      return respond({ ok: true }, 200, cookie("", 0));
    }
    const actor = "admin-" + (await hash(digest)).slice(0, 12);
    if (action === "review") {
      if (!(await allowed(ctx, "review", 30))) return error("Try later.", 429);
      return (await review(env.PAY_DB, body, actor))
        ? respond({ ok: true })
        : error("Check status and reason.", 409);
    }
    if (action === "confirmCredit") {
      if (!(await allowed(ctx, "credit", 20)))
        return error("Please wait before trying again.", 429);
      return (await confirmCredit(env.PAY_DB, body, actor))
        ? respond({ ok: true })
        : error(
            "Check the bank reference, date and amount. Previously confirmed credits cannot be reused.",
            409,
          );
    }
    let stmt;
    if (action === "visibility" && ["hidden", "auto"].includes(value))
      stmt = db.prepare("UPDATE preferences SET mode=? WHERE id=1").bind(value);
    else if (action === "study") {
      let data;
      try {
        data = JSON.stringify(studyData(value));
      } catch {
        return error(
          "Check the campaign text, local image paths and HTTPS links.",
        );
      }
      if (typeof body.published !== "boolean") return invalid();
      stmt = id
        ? db
            .prepare(
              "UPDATE studies SET data=?,published=?,updated=CURRENT_TIMESTAMP WHERE id=?",
            )
            .bind(data, +body.published, id)
        : db
            .prepare("INSERT INTO studies(id,data,published) VALUES (?,?,?)")
            .bind(crypto.randomUUID(), data, +body.published);
    } else if (action === "status" && statuses.includes(value))
      stmt = db
        .prepare("UPDATE consultations SET status=? WHERE id=?")
        .bind(value, id);
    else if (action === "approve" && typeof value === "boolean")
      stmt = db
        .prepare(
          "UPDATE submissions SET approved=? WHERE id=? AND kind='creator' AND (?=0 OR json_extract(data,'$.publish')=1)",
        )
        .bind(+value, id, +value);
    else if (action === "withdraw")
      stmt = db
        .prepare(
          "UPDATE submissions SET approved=0,data=json_set(data,'$.publish',json('false')) WHERE id=? AND kind='creator'",
        )
        .bind(id);
    else return invalid();
    const result = await stmt.run();
    return result.success && result.meta.changes === 1
      ? respond({ ok: true })
      : invalid();
  } catch {
    return error(
      "Could not complete the request. Check the database configuration or try again.",
      503,
    );
  }
}
