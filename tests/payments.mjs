import miniflare from "miniflare";
const { Miniflare, convertV4MiniflareOptions = (x) => x } = miniflare;
import { chromium } from "playwright-core";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { onRequest as order } from "../functions/api/order.js";
import { onRequest as staff } from "../functions/api/admin.js";
import { hash } from "../server.js";
import { intent, paySite } from "../payments.js";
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
  for (const n of ["001", "002", "pay-001", "pay-001", "pay-002"]) {
    if (n === "pay-001")
      await PAY_DB.prepare(
        "CREATE TABLE IF NOT EXISTS bills(id TEXT PRIMARY KEY, amount INTEGER NOT NULL, created INTEGER, paid INTEGER, ref TEXT UNIQUE, campaign TEXT)",
      ).run();
    for (const q of readFileSync("migrations/" + n + ".sql", "utf8")
      .replace(/^--.*$/gm, "")
      .split(";"))
      if (q.trim()) await (n.startsWith("pay-") ? PAY_DB : DB).prepare(q).run();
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
  const admin = (body, auth = true, query = "?kind=payments") =>
    staff({
      env,
      request: new Request(origin + "/api/admin" + query, {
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
      request: new Request(
        origin +
          "/api/order" +
          (body?.ref ? "?submit=1" : "") +
          (id ? "?id=" + id : ""),
        {
          headers: { ...headers, Cookie: other },
          method: body ? "POST" : "GET",
          body: body ? JSON.stringify(body) : undefined,
        },
      ),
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
  for (const rupees of [1999, 2500, 5000, 10000]) {
    const amount = rupees * 100;
    const uri = new URL(intent(amount, crypto.randomUUID()));
    assert.equal(uri.searchParams.get("pa"), "BHARATPE2U0E0Z6D2C15481@unitype");
    assert.equal(uri.searchParams.get("pn"), "BharatPe Merchant");
    assert.equal(uri.searchParams.get("am"), rupees.toFixed(2));
    assert.equal((await api({ ...data, amount })).status, 400);
  }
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
  let standalone;
  const workerEnv = { DB: PAY_DB, ADMIN_HASH: await hash("local-test") };
  if (worker) {
    const call = async (path, body) =>
      worker.fetch(
        new Request(paySite + "/api/" + path, {
          method: body ? "POST" : "GET",
          headers: {
            Authorization: "Bearer local-test",
            "Content-Type": "application/json",
          },
          body: JSON.stringify(body),
        }),
        workerEnv,
      );
    for (const amount of [199900, 250000, 500000, 1000000]) {
      const id = await (await call("new", { amount })).json();
      const bill = await (await call("bill/" + id)).json();
      assert.equal(bill.amount, amount);
      assert.equal(bill.upi, "BHARATPE2U0E0Z6D2C15481@unitype");
      assert.equal(bill.name, "BharatPe Merchant");
      assert.equal(bill.paid, null);
      standalone = id;
    }
    assert.equal(
      (await call("confirm/" + ids[0], { ref: "123456789013" })).status,
      409,
    );
  }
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
      const result = await worker.fetch(new Request(req.url()), workerEnv);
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
    if (u.pathname === "/api/admin") {
      const response = await admin(req.postDataJSON(), true, u.search);
      return route.fulfill({
        status: response.status,
        headers: Object.fromEntries(response.headers),
        body: Buffer.from(await response.arrayBuffer()),
      });
    }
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
  if (standalone) {
    await p.goto(paySite + "/?bill=" + standalone);
    await p.click("details summary");
    await p.waitForFunction(
      () => document.querySelector("details img")?.naturalWidth === 1312,
    );
  }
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
  await p.waitForSelector("#upi");
  await p.click("#merchant-qr summary");
  await p.waitForFunction(
    () => document.querySelector("#merchant-qr img")?.naturalWidth === 1312,
  );
  assert.equal(
    await p.getAttribute("#merchant-qr a", "href"),
    "/assets/bharatpe.jpg",
  );
  assert.match(await p.innerText("#merchant-qr"), /₹2,999/);
  const bill = new URL(p.url()).searchParams.get("order");
  for (const width of [320, 390, 1440]) {
    await p.setViewportSize({ width, height: 820 });
    assert(await p.evaluate(() => document.body.scrollWidth <= innerWidth));
  }
  await p.click("#merchant-qr summary");
  assert.equal(await p.getAttribute("#upi", "href"), intent(299900, bill));
  const claim = { id: bill, ref: "234567890123" };
  assert.equal((await api({ ...claim, ref: value.ref })).status, 409);
  assert.equal((await api(claim, "", foreign)).status, 409);
  assert.equal((await api({ ...claim, image: "AAAA" })).status, 409);
  if (worker) {
    const r = await worker.fetch(
      new Request(paySite + "/api/confirm/" + bill, {
        method: "POST",
        headers: {
          Authorization: "Bearer local-test",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ ref: "234567890123" }),
      }),
      workerEnv,
    );
    assert.equal(r.status, 409);
  }
  await p.click("#claim summary");
  await p.fill("[name=ref]", "345678901234");
  await p.setInputFiles("input[type=file]", "assets/icon-192.png");
  await p.click("#claim button");
  await p.waitForSelector("h1:text-is('Pending Verification')");
  assert.equal((await api(claim)).status, 409);
  const row = (await (await admin()).json()).rows.find((r) => r.id === bill);
  assert.equal(row.data.screenshots.length, 1);
  const imageURL = "?image=" + row.data.screenshots[0];
  assert.equal((await admin(null, false, imageURL)).status, 401);
  assert.equal(
    (await admin(null, true, imageURL)).headers.get("Content-Type"),
    "image/jpeg",
  );
  const panel = await ctx.newPage();
  panel.setDefaultTimeout(9000);
  await panel.goto(origin + "/admin#payments");
  await panel.fill("[name=q]", "345678901234");
  await panel.click("button:text-is('Filter payments')");
  await panel.waitForSelector("details:only-of-type");
  await panel.click("details summary");
  await panel.waitForFunction(
    () => document.querySelector("details img")?.naturalWidth > 0,
  );
  await panel.waitForSelector("button:text-is('Reject')");
  await panel.close();
  const reject = {
    action: "review",
    id: bill,
    value: { state: "Rejected", reason: "No matching credit" },
  };
  assert.equal((await admin(reject, false)).status, 401);
  assert.equal((await admin(reject)).status, 200);
  await p.click(".check-now");
  await p.waitForSelector("h1:text-is('Rejected')");
  assert.equal((await api({ ...claim, ref: "345678901234" })).status, 409);
  assert.equal((await api(claim)).status, 200);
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
  await p.click(".check-now");
  await p.waitForSelector("[download]");
  const dl = p.waitForEvent("download");
  await p.click("[download]");
  const file = await dl;
  assert(file.suggestedFilename().startsWith("INF-"));
  if (process.env.PDF_OUTPUT) await file.saveAs(process.env.PDF_OUTPUT);
  await p.reload();
  await p.waitForSelector("[download]");
  assert.equal((await (await admin()).json()).rows.length, 2);
  assert.equal((await (await admin()).json()).revenue, 1099800);
  assert.equal(
    (
      await admin({
        action: "review",
        id: bill,
        value: { state: "Refunded", reason: "test record" },
      })
    ).status,
    200,
  );
  assert.equal((await (await admin()).json()).revenue, 799900);
  assert.equal((await (await api(null, bill)).json()).receipt, null);
  assert.deepEqual(errors, []);
  console.log(
    "Checkout, privacy, duplicate guard, payment verification and invoice tests passed",
  );
} finally {
  await browser?.close();
  await mf.dispose();
}
