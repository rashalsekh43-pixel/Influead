export async function onRequestGet({ env }) {
  try {
    const { results } = await env.DB.prepare(
      "SELECT data FROM studies WHERE published=1 ORDER BY updated DESC,id LIMIT 20",
    ).all();
    return Response.json(
      results.map((row) => JSON.parse(row.data)),
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return Response.json([], { status: 503 });
  }
}
