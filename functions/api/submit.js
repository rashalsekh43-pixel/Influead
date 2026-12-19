import { allowed, sameOrigin } from "../../server.js";
import { forms, validate } from "../../schema.js";
const reply = (message, status = 400) => Response.json({ message }, { status });
export function onRequestGet({ env }) {
  return Response.json(
    { sitekey: env.TURNSTILE_SITEKEY || "" },
    { headers: { "Cache-Control": "no-store" } },
  );
}
export async function onRequestPost({ request, env }) {
  const url = new URL(request.url);
  if (!sameOrigin(request)) return reply("Invalid request.", 403);
  if (!env.DB || !env.TURNSTILE_SECRET)
    return reply("Service unavailable.", 503);
  if (Number(request.headers.get("Content-Length")) > 32768)
    return reply("Request too large.", 413);
  let body;
  try {
    const text = await request.text();
    if (text.length > 32768) return reply("Request too large.", 413);
    body = JSON.parse(text);
  } catch {
    return reply("Invalid form.");
  }
  const { kind, token, id, fields } = body || {};
  if (
    typeof kind !== "string" ||
    !Object.hasOwn(forms, kind) ||
    typeof token !== "string" ||
    !token ||
    token.length > 2048 ||
    typeof id !== "string" ||
    !/^[0-9a-f-]{36}$/.test(id) ||
    !fields
  )
    return reply("Invalid submission.");
  let data;
  try {
    data = validate(kind, fields);
  } catch (e) {
    return reply(e.message);
  }
  const ref = kind.toUpperCase() + "-" + id;
  try {
    if (!(await allowed({ request, env }, "submit", 20)))
      return reply(
        "Too many attempts. Please wait ten minutes or email us.",
        429,
      );
    const verification = await fetch(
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
    const check = await verification.json();
    if (
      !verification.ok ||
      check.success !== true ||
      check.action !== kind ||
      check.hostname !== url.hostname ||
      url.hostname !== "influead.pages.dev"
    )
      return reply("Verification failed. Please try again.", 403);
    const result =
      kind === "consultation"
        ? await env.DB.prepare(
            "INSERT INTO consultations(id,data) VALUES(?,?) ON CONFLICT DO NOTHING",
          )
            .bind(ref, JSON.stringify(data))
            .run()
        : await env.DB.prepare(
            "INSERT INTO submissions (id,kind,data) VALUES (?,?,?) ON CONFLICT DO NOTHING",
          )
            .bind(ref, kind, JSON.stringify(data))
            .run();
    if (!result.success) throw Error();
    if (result.meta.changes !== 1)
      return reply(
        "A submission with these details already exists. Email us to make changes.",
        409,
      );
    return Response.json({ reference: ref }, { status: 201 });
  } catch {
    return reply("We could not confirm your submission.", 503);
  }
}
