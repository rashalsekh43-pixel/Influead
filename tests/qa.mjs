// Runs with isolated local D1. Chromium requests are all intercepted.
import { Miniflare, convertV4MiniflareOptions } from "miniflare";
import { chromium } from "playwright-core";
import { readFileSync } from "node:fs";
import { pbkdf2Sync, randomBytes } from "node:crypto";
import assert from "node:assert/strict";
import { onRequestPost } from "../functions/api/submit.js";
import { onRequestGet as directory } from "../functions/api/directory.js";
import { onRequestGet as studies } from "../functions/api/studies.js";
import { onRequest as admin } from "../functions/api/admin.js";
import { forms, validate } from "../schema.js";
import { studyFields, statuses } from "../studies.js";
const mf = new Miniflare(
  convertV4MiniflareOptions({
    workers: [
      {
        name: "qa",
        modules: true,
        script: "export default {fetch(){return new Response()}}",
        d1Databases: ["DB"],
        compatibilityDate: "2025-06-01",
      },
    ],
  }),
);
let browser;
try {
  const DB = await mf.getD1Database("DB");
  async function migrate(n) {
    for (const sql of readFileSync("migrations/" + n + ".sql", "utf8")
      .replace(/^--.*$/gm, "")
      .split(";"))
      if (sql.trim()) await DB.prepare(sql).run();
  }
  await migrate("001");
  await DB.prepare(
    "INSERT INTO submissions(id,kind,data) VALUES ('original','contact','{}')",
  ).run();
  await migrate("002");
  await migrate("002");
  assert.equal(
    (
      await DB.prepare(
        "SELECT data FROM submissions WHERE id='original'",
      ).first()
    ).data,
    "{}",
  );
  const password = randomBytes(32).toString("hex"),
    salt = randomBytes(16).toString("hex");
  const env = {
    DB,
    TURNSTILE_SECRET: "local",
    ADMIN_HASH:
      salt +
      ":" +
      pbkdf2Sync(password, salt, 100000, 32, "sha256").toString("hex"),
  };
  const host = "https://influead.pages.dev";
  let action,
    success = true;
  const original = global.fetch;
  global.fetch = (url, ...args) =>
    url === "https://challenges.cloudflare.com/turnstile/v0/siteverify"
      ? Response.json({ success, action, hostname: "influead.pages.dev" })
      : original(url, ...args);
  const headers = {
    Origin: host,
    "Content-Type": "application/json",
    "X-Influead": "admin",
  };
  const post = (payload, bindings = env) =>
    onRequestPost({
      request: new Request(host + "/api/submit", {
        method: "POST",
        headers,
        body: JSON.stringify(payload),
      }),
      env: bindings,
    });
  const get = async (query = "") =>
    (
      await directory({
        request: new Request(host + "/api/directory" + query),
        env,
      })
    ).json();
  let cookie = "";
  const staff = (body, kind = "brand", override = {}) =>
    admin({
      request: new Request(host + "/api/admin?kind=" + kind, {
        method: body ? "POST" : "GET",
        headers: { ...headers, cookie, ...override },
        body: JSON.stringify(body),
      }),
      env,
    });
  const rows = async (kind) =>
    (await (await staff(undefined, kind)).json()).rows;
  const change = async (action, id, value) =>
    assert.equal((await staff({ action, id, value })).status, 200);
  assert.equal((await staff()).status, 401);
  assert.equal(
    (await staff({ action: "login", password: "invalid" })).status,
    401,
  );
  let auth = await staff({ action: "login", password });
  assert.equal(auth.status, 200);
  const header = auth.headers.get("Set-Cookie");
  assert.match(header, /Secure; HttpOnly; SameSite=Strict/);
  cookie = header.split(";")[0];
  assert.equal(
    (
      await staff({ action: "visibility", value: "hidden" }, "brand", {
        Origin: "https://example.org",
      })
    ).status,
    403,
  );
  assert.equal(
    (
      await staff({ action: "visibility", value: "hidden" }, "brand", {
        "X-Influead": "",
      })
    ).status,
    403,
  );
  browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || "/usr/bin/chromium",
    args: ["--no-sandbox"],
  });
  const p = await browser.newPage({
    viewport: { width: 390, height: 844 },
    reducedMotion: "reduce",
  });
  p.setDefaultTimeout(6000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  let payload;
  await p.route("**/*", async (route) => {
    let req = route.request(),
      url = new URL(req.url());
    if (url.hostname === "challenges.cloudflare.com")
      return route.fulfill({
        contentType: "text/javascript",
        body: "window.turnstile={render:(node,opt)=>{opt.callback('test');return 1},remove(){},reset(){}}",
      });
    if (url.pathname === "/api/submit") {
      if (req.method() === "GET")
        return route.fulfill({ json: { sitekey: "local" } });
      payload = req.postDataJSON();
      action = payload.kind;
      const r = await post(payload);
      return route.fulfill({ status: r.status, json: await r.json() });
    }
    if (url.pathname === "/api/admin") {
      const r = await admin({
        env,
        request: new Request(req.url(), {
          headers: await req.allHeaders(),
          method: req.method(),
          body: req.postData() || undefined,
        }),
      });
      return route.fulfill({
        status: r.status,
        headers: Object.fromEntries(r.headers),
        json: await r.json(),
      });
    }
    if (url.pathname === "/api/studies")
      return route.fulfill({ json: await (await studies({ env })).json() });
    if (url.pathname === "/api/directory")
      return route.fulfill({ json: await get(url.search) });
    let file = url.pathname.slice(1) || "index.html";
    if (!file.includes(".")) file += ".html";
    return route.fulfill({ path: file });
  });
  await p.goto(host);
  await p.locator(".toggle").focus();
  await p.keyboard.press("Enter");
  await p.keyboard.press("Tab");
  assert(
    await p
      .locator("nav a")
      .first()
      .evaluate((el) => el === document.activeElement),
  );
  await p.keyboard.press("Escape");
  assert(!(await p.locator("nav").isVisible()));
  for (const selector of [
    "#s0",
    "#s1",
    "#s2",
    "#s3",
    "#s4",
    "#s5",
    "#p0",
    "#p1",
    "#p2",
  ]) {
    await p.click(selector);
    assert(await p.locator("dialog").isVisible());
    await p.keyboard.press("Escape");
  }
  await p.click('#brands a[href*="interest"]');
  await p.waitForSelector(".interest");
  assert.match(await p.innerText(".interest"), /Creator Discovery/);
  for (const kind of ["brand", "creator", "contact", "consultation"]) {
    if (kind !== "brand")
      await p.goto(host + "/" + kind + (["creator"].includes(kind) ? "s" : ""));
    const submit = p.locator("#apply [type=submit]");
    for (const [index, [, ...fields]] of forms[kind].entries()) {
      if (index === 0)
        assert.equal(
          await p.locator("#apply form").evaluate((el) => el.checkValidity()),
          false,
        );
      for (let [key, label, type, optional] of fields) {
        const el = p.locator('[name="' + key + '"]');
        if (key === "service") {
          assert.equal(await el.inputValue(), "Creator Discovery");
          continue;
        }
        if (Array.isArray(type)) await el.selectOption({ index: 1 });
        else if (type === "checkbox") await el.check();
        else if (!optional || key === "instagram")
          await el.fill(
            type === "email"
              ? "test@example.org"
              : type === "number"
                ? "5"
                : type === "datetime-local"
                  ? "2099-05-05T08:30"
                  : type === "url"
                    ? "https://www.instagram.com/sample/"
                    : "Sample",
          );
      }
      await submit.click();
      if (index === 0 && kind !== "contact") {
        await p.click("#apply button[type=button]");
        assert.equal(await p.inputValue("[name=name]"), "Sample");
        await submit.click();
      }
    }
    if (kind !== "contact") await submit.click();
    await p.waitForSelector("#apply strong");
    const id = await p.innerText("#apply strong");
    const row = (await rows(kind)).find((r) => r.id === id);
    assert(row);
    assert.equal((await post(payload)).status, 409);
    assert.equal((await post({ ...payload, fields: {} })).status, 400);
    assert.equal((await post(payload, {})).status, 503);
    success = false;
    assert.equal((await post(payload)).status, 403);
    success = true;
    assert.throws(() => validate(kind, { ...payload.fields, email: "bad" }));
    if (kind === "brand") {
      assert.equal(row.data.service, "Creator Discovery");
      assert.throws(() =>
        validate(kind, { ...payload.fields, website: "invalid" }),
      );
    }
    if (kind === "consultation") {
      assert.equal(row.status, "New");
      assert.throws(() =>
        validate(kind, { ...payload.fields, preferred: "2020-01-01T13:00" }),
      );
      for (let status of statuses) {
        await change("status", id, status);
        assert.equal((await rows(kind))[0].status, status);
      }
    }
    if (kind === "creator") {
      assert.equal(
        (await post({ ...payload, id: crypto.randomUUID() })).status,
        409,
      );
      await change("approve", id, true);
      for (let i = 1; i < 5; i++) {
        const data = {
          ...row.data,
          email: i + "@example.org",
          instagram: "https://www.instagram.com/qa" + i,
        };
        await DB.prepare(
          "INSERT INTO submissions(id,kind,data,approved) VALUES (?,'creator',?,1)",
        )
          .bind("local" + i, JSON.stringify(data))
          .run();
        if (i === 3) assert.equal((await get()).items.length, 0);
      }
      const found = await get(
        "?search=sam&location=sample&platform=instagram&sort=followers",
      );
      assert.equal(found.items.length, 5);
      assert(!("email" in found.items[0]));
      await p.goto(host + "/directory");
      await p.waitForSelector("#results article");
      await change("visibility", null, "hidden");
      assert.equal((await get()).items.length, 0);
      assert.equal((await rows("directory")).length, 5);
      await change("visibility", null, "auto");
      await change("withdraw", id);
      assert.equal((await get()).items.length, 0);
      assert.equal(
        (await staff({ action: "approve", id, value: true })).status,
        400,
      );
      await p.reload();
      await p.waitForSelector("#shortlist a");
    }
    console.log(kind, "ok");
  }
  const value = Object.fromEntries(
    Object.keys(studyFields).map((k) => [k, ""]),
  );
  Object.assign(value, {
    client: "Local",
    title: "Campaign",
    description: "Test",
  });
  assert.equal(
    (await staff({ action: "study", value, published: false })).status,
    200,
  );
  const study = (await rows("studies"))[0];
  assert.equal((await (await studies({ env })).json()).length, 0);
  assert.equal(
    (await staff({ action: "study", id: study.id, value, published: true }))
      .status,
    200,
  );
  assert.equal((await (await studies({ env })).json()).length, 1);
  await p.goto(host + "/admin");
  await p.waitForSelector("#notice:not(:empty)");
  await p.fill("#login input", password);
  await p.click("#login button");
  await p.waitForSelector("#dashboard summary");
  await p.getByText("Consultations", { exact: true }).click();
  await p.waitForSelector('summary:has-text("Cancelled")');
  await p.getByText("Sign out", { exact: true }).click();
  await p.waitForSelector("#login input");
  await DB.prepare("UPDATE sessions SET expires=0").run();
  assert.equal((await staff()).status, 401);
  await p.goto(host + "/tools");
  for (let [key, values, result] of [
    ["engagement", [1000, 45, 5], "5.00%"],
    ["budget", [10000, 3000, 2, 1000, 500], "2,750"],
    ["budget", [500, 600, 2, 0, 0], "Over budget by"],
    ["cost", [2, 500, 2, 100, 3, 200], "2,800"],
  ]) {
    const f = p.locator("#" + key);
    for (const [i, v] of values.entries())
      await f.locator("input").nth(i).fill(String(v));
    await f.locator(".btn").click();
    assert((await f.locator("output").innerText()).includes(result));
    await f.locator("[type=reset]").click();
    assert(
      !(await f
        .locator("input")
        .first()
        .evaluate((el) => el.validity.valid)),
    );
  }
  for (let i = 0; i < 6; i++) {
    const attempt = await staff(
      { action: "login", password: "invalid" },
      "brand",
      { "CF-Connecting-IP": "192.0.2.7" },
    );
    assert.equal(attempt.status, i < 5 ? 401 : 429);
  }
  await p.route("**/api/submit", (r) =>
    r.fulfill({ status: 503, json: { message: "Unavailable" } }),
  );
  await p.goto(host + "/contact");
  await p.waitForSelector("[role=alert]:not(:empty)");
  assert(await p.locator('#apply a[href^="mailto:"]').isVisible());
  assert(!(await p.locator("#apply strong").count()));
  await DB.prepare(
    "CREATE TRIGGER simulated_failure BEFORE INSERT ON consultations BEGIN SELECT RAISE(ABORT, 'simulation'); END",
  ).run();
  const failed = await post({
    ...payload,
    id: crypto.randomUUID(),
    fields: { ...payload.fields, email: "fail@example.org" },
  });
  assert.equal(failed.status, 503);
  assert(!("reference" in (await failed.json())));
  assert.deepEqual(errors, []);
  console.log("Local QA passed");
} finally {
  await browser?.close();
  await mf.dispose();
}
