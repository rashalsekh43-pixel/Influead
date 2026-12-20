import { Miniflare, convertV4MiniflareOptions } from "miniflare";
import { chromium } from "playwright-core";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { onRequest as order } from "../functions/api/order.js";
import { onRequest as staff } from "../functions/api/admin.js";
import { hash } from "../server.js";
import { paySite } from "../payments.js";
const mf = new Miniflare(
  convertV4MiniflareOptions({
    modules: true,
    script: "export default {fetch(){return new Response()}}",
    d1Databases: ["DB", "PAY_DB"],
    compatibilityDate: "2025-06-01",
  }),
);
const origin = "https://influead.pages.dev";
let browser;
try {
  const DB = await mf.getD1Database("DB"),
    PAY_DB = await mf.getD1Database("PAY_DB");
  const env = {
    DB,
    PAY_DB,
    ADMIN_HASH: "local",
    TURNSTILE_SITEKEY: "test",
    TURNSTILE_SECRET: "test",
  };
  for (const n of ["001", "002", "pay-001", "pay-001"]) {
    if (n === "pay-001")
      await PAY_DB.prepare(
        "CREATE TABLE IF NOT EXISTS bills(id TEXT PRIMARY KEY, amount INTEGER NOT NULL, created INTEGER, paid INTEGER, ref TEXT UNIQUE, campaign TEXT)",
      ).run();
    for (const q of readFileSync("migrations/" + n + ".sql", "utf8")
      .replace(/^--.*$/gm, "")
      .split(";"))
      if (q.trim()) await (n === "pay-001" ? PAY_DB : DB).prepare(q).run();
  }
  const token = crypto.randomUUID() + crypto.randomUUID();
  await DB.prepare("INSERT INTO sessions VALUES (?,?)")
    .bind(
      await hash(token + env.ADMIN_HASH),
      Math.floor(Date.now() / 1000) + 1800,
    )
    .run();
  const headers = {
    Origin: origin,
    "Content-Type": "application/json",
    "X-Influead": "admin",
  };
  const admin = (body, auth = true) =>
    staff({
      env,
      request: new Request(origin + "/api/admin?kind=payments", {
        method: body ? "POST" : "GET",
        headers: { ...headers, Cookie: auth ? "__Host-influead=" + token : "" },
        body: body ? JSON.stringify(body) : undefined,
      }),
    });
  const original = global.fetch;
  global.fetch = (url, ...args) =>
    url === "https://challenges.cloudflare.com/turnstile/v0/siteverify"
      ? Response.json({
          success: args[0].body.get("response") === "local",
          action: "checkout",
          hostname: "influead.pages.dev",
        })
      : original(url, ...args);
  let cookie = "";
  const api = async (body, id = "", other = cookie) => {
    const r = await order({
      env,
      request: new Request(origin + "/api/order" + (id ? "?id=" + id : ""), {
        headers: { ...headers, Cookie: other },
        method: body ? "POST" : "GET",
        body: body ? JSON.stringify(body) : undefined,
      }),
    });
    if (r.headers.has("Set-Cookie"))
      cookie = r.headers.get("Set-Cookie").split(";")[0];
    return r;
  };
  await api();
  const data = {
    requestId: crypto.randomUUID(),
    plan: "Growth",
    amount: 799900,
    token: "local",
    customer: {
      name: "Local test",
      email: "sample@example.org",
      brand: "Sample",
      phone: "9000000000",
    },
  };
  for (const invalid of [
    { amount: 1 },
    { plan: "Scale" },
    { customer: {} },
    { token: "forged" },
  ])
    assert((await api({ ...data, ...invalid })).status >= 400);
  const attempts = await Promise.all([
    api(data),
    api({ ...data, requestId: crypto.randomUUID() }),
  ]);
  const ids = await Promise.all(attempts.map(async (r) => (await r.json()).id));
  assert(ids[0] && ids[0] === ids[1]);
  assert.equal(
    (await PAY_DB.prepare("SELECT count(*) n FROM bills").first()).n,
    1,
  );
  const foreign = "__Host-orders=" + crypto.randomUUID() + crypto.randomUUID();
  assert.equal((await api(null, ids[0], foreign)).status, 404);
  assert.equal(
    (await api({ ...data, requestId: crypto.randomUUID() }, "", foreign))
      .status,
    409,
  );
  const value = {
    ref: "123456789012",
    verified: true,
    amount: 799900,
    credited: Date.now(),
  };
  const confirm = { action: "confirmCredit", id: ids[0], value };
  assert.equal((await admin(confirm, false)).status, 401);
  for (const invalid of [
    { ref: "123" },
    { verified: false },
    { amount: 299900 },
    { credited: Date.now() + 360000 },
  ])
    assert.equal(
      (await admin({ ...confirm, value: { ...value, ...invalid } })).status,
      409,
    );
  assert.equal((await (await api(null, ids[0])).json()).receipt, null);
  assert.equal((await admin(confirm)).status, 200);
  assert.equal((await admin(confirm)).status, 409);
  assert.equal(
    (await (await api(null, ids[0])).json()).receipt.reference,
    value.ref,
  );
  const worker = process.env.LOCAL_WORKER
    ? (await import(process.env.LOCAL_WORKER)).default
    : null;
  browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || "/usr/bin/chromium",
    args: ["--no-sandbox"],
  });
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 850 },
    reducedMotion: "reduce",
  });
  const errors = [];
  ctx.on("page", (p) => p.on("pageerror", (err) => errors.push(err.message)));
  await ctx.route("**/*", async (route) => {
    const req = route.request(),
      u = new URL(req.url());
    if (u.origin === paySite) {
      if (!worker) return route.fulfill({ body: "Local UPI checkout" });
      const result = await worker.fetch(new Request(req.url()), {
        DB: PAY_DB,
        UPI: "demo@invalid",
        PAYEE: "Test",
        ADMIN_HASH: "a".repeat(64),
      });
      return route.fulfill({
        status: result.status,
        headers: Object.fromEntries(result.headers),
        body: await result.text(),
      });
    }
    if (u.hostname === "challenges.cloudflare.com")
      return route.fulfill({
        contentType: "text/javascript",
        body: 'window.turnstile={render:(el,opt)=>opt.callback("local"),reset(){}}',
      });
    if (u.pathname === "/api/order") {
      const r = await api(
        req.postDataJSON() || undefined,
        u.searchParams.get("id"),
      );
      return route.fulfill({ status: r.status, json: await r.json() });
    }
    if (u.pathname.startsWith("/api/"))
      return route.fulfill({
        json: u.pathname === "/api/studies" ? [] : { visible: false },
      });
    let path = u.pathname.slice(1) || "index.html";
    if (!path.includes(".")) path += ".html";
    return route.fulfill({ path });
  });
  const p = await ctx.newPage();
  p.setDefaultTimeout(6000);
  await p.goto(origin + "/#pricing");
  assert.equal(await p.locator(".buy").count(), 2);
  assert.equal(
    await p.locator("#pay,.prices article:last-child .buy").count(),
    0,
  );
  await p.locator(".buy").first().click();
  for (const width of [320, 390, 768, 1024, 1440]) {
    await p.setViewportSize({ width, height: 840 });
    assert(await p.evaluate(() => document.body.scrollWidth <= innerWidth));
  }
  await p.setViewportSize({ width: 390, height: 840 });
  for (const [k, v] of Object.entries({
    name: "Test Reader",
    brand: "Local Brand",
    email: "reader@example.org",
    phone: "9000000001",
  }))
    await p.fill("[name=" + k + "]", v);

  await p.click("form button");
  const second = p;
  await second.waitForURL(paySite + "/**");
  const bill = new URL(second.url()).searchParams.get("bill");
  assert(bill);
  if (worker) {
    await second.waitForSelector("canvas");
    assert((await second.innerText("h1")).includes("2,999"));
  }
  if (worker) await p.click('a[href*="checkout?order"]');
  else await p.goBack();
  await p.waitForSelector(".check-now");
  assert.equal(bill, new URL(p.url()).searchParams.get("order"));
  assert.equal(await p.locator("[download]").count(), 0);
  const proof = { ...value, amount: 299900, credited: Date.now() };
  assert.equal(
    (await admin({ ...confirm, id: bill, value: proof })).status,
    409,
  );
  assert.equal(
    (
      await admin({
        ...confirm,
        id: bill,
        value: { ...proof, ref: "234567890123" },
      })
    ).status,
    200,
  );
  if (worker) {
    await p.click('a[href*="?bill="]');
    await p.waitForURL(origin + "/checkout?order=" + bill);
  } else await p.click(".check-now");
  await p.waitForSelector("[download]");
  const dl = p.waitForEvent("download");
  await p.click("[download]");
  const file = await dl;
  assert(file.suggestedFilename().startsWith("INF-"));
  if (process.env.PDF_OUTPUT) await file.saveAs(process.env.PDF_OUTPUT);
  await p.reload();
  await p.waitForSelector("[download]");
  assert.equal((await (await admin()).json()).rows.length, 2);
  assert.deepEqual(errors, []);
  console.log(
    "Checkout, privacy, duplicate guard, payment verification and invoice tests passed",
  );
} finally {
  await browser?.close();
  await mf.dispose();
}
