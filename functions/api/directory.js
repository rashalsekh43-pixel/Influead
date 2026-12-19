import { ranges } from "../../schema.js";
export async function onRequestGet({ request, env }) {
  const params = new URL(request.url).searchParams;
  const values = [],
    where = [];
  for (const key of [
    "niche",
    "language",
    "followers",
    "collab",
    "location",
    "search",
  ]) {
    const value = params.get(key)?.trim().slice(0, 120);
    if (!value) continue;
    const column =
      key === "location"
        ? "city || ' ' || state"
        : key === "search"
          ? "name || ' ' || niche || ' ' || city"
          : key;
    where.push(
      ["language", "location", "search"].includes(key)
        ? `instr(lower(${column}),lower(?))>0`
        : key + "=?",
    );
    values.push(value);
  }
  const platform = params.get("platform");
  if (["instagram", "youtube"].includes(platform))
    where.push(platform + " != ''");
  const order =
    params.get("sort") === "name"
      ? "name COLLATE NOCASE"
      : params.get("sort") === "followers"
        ? `CASE followers ${ranges.map((v, i) => "WHEN '" + v + "' THEN " + i).join(" ")} END DESC`
        : "created_at DESC";
  const offset = Math.min(
    100000,
    Math.max(0, parseInt(params.get("offset")) || 0),
  );
  try {
    const gate = await env.DB.prepare(
      "SELECT visible FROM directory_gate",
    ).first();
    if (!gate?.visible || params.has("visibility"))
      return Response.json(
        { visible: !!gate?.visible, items: [], more: false },
        { headers: { "Cache-Control": "no-store" } },
      );
    where.push("(SELECT visible FROM directory_gate)=1");
    const { results } = await env.DB.prepare(
      `SELECT name,city,state,language,followers,instagram,youtube,collab,niche FROM directory ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY ${order}, name,instagram,youtube LIMIT 13 OFFSET ?`,
    )
      .bind(...values, offset)
      .all();
    return Response.json(
      { visible: true, items: results.slice(0, 12), more: results.length > 12 },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return Response.json({ message: "Directory unavailable" }, { status: 503 });
  }
}
