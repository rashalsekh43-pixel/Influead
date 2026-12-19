const bytes = (value) => new TextEncoder().encode(value);
const hex = (buffer) =>
  Array.from(new Uint8Array(buffer), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
export const hash = async (value) =>
  hex(await crypto.subtle.digest("SHA-256", bytes(value)));
export async function verify(password, stored) {
  const [salt, expected] = stored.split(":");
  if (
    !/^[a-f0-9]{32}$/.test(salt) ||
    !/^[a-f0-9]{64}$/.test(expected) ||
    typeof password !== "string" ||
    password.length > 256
  )
    return false;
  const key = await crypto.subtle.importKey(
    "raw",
    bytes(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const digest = hex(
    await crypto.subtle.deriveBits(
      {
        name: "PBKDF2",
        hash: "SHA-256",
        salt: bytes(salt),
        iterations: 100000,
      },
      key,
      256,
    ),
  );
  let diff = 0;
  for (let i = 0; i < 64; i++)
    diff |= digest.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}
export async function allowed({ env, request }, scope, max) {
  const window = Math.floor(Date.now() / 600000);
  const bucket = await hash(
    [
      scope,
      window,
      request.headers.get("CF-Connecting-IP"),
      env.TURNSTILE_SECRET || env.ADMIN_HASH,
    ].join("|"),
  );
  const row = await env.DB.prepare(
    "INSERT INTO attempts VALUES (?,1,?) ON CONFLICT(bucket) DO UPDATE SET hits=hits+1 WHERE hits<? RETURNING hits",
  )
    .bind(bucket, window + 1, max)
    .first();
  if (row?.hits === 1)
    await env.DB.prepare(
      "DELETE FROM attempts WHERE bucket IN (SELECT bucket FROM attempts WHERE expires<=? LIMIT 100)",
    )
      .bind(window)
      .run();
  return !!row;
}
export function sameOrigin(request) {
  return (
    request.headers.get("Origin") === new URL(request.url).origin &&
    request.headers.get("Content-Type")?.split(";")[0] === "application/json"
  );
}
