import {
  plans,
  purchasable,
  customer,
  paySite,
  money,
  ist,
} from "./payments.js";
import { invoicePDF } from "./invoice.js";
const $ = (s) => document.querySelector(s),
  box = $("#box"),
  heading = $("#heading"),
  description = $("#description");
const params = new URLSearchParams(location.search),
  plan = params.get("plan");
let order = params.get("order"),
  poll,
  busy = false,
  done = false,
  link,
  previous;
async function request(path, body) {
  const r = await fetch("/api/order" + path, {
    method: body ? "POST" : "GET",
    cache: "no-store",
    headers: { "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(20000),
  });
  const data = await r.json();
  if (!r.ok) throw Error(data.message || "Please retry.");
  return data;
}
function fail(msg) {
  box.innerHTML = '<p role="alert"></p><button class="btn">Try again</button>';
  box.querySelector("p").textContent = msg;
  box.querySelector("button").onclick = () => location.reload();
}
async function start() {
  if (order) return check();
  if (!purchasable(plan)) {
    fail("Choose Launch or Growth on the pricing page.");
    return;
  }
  heading.textContent = plan + " package";
  box.innerHTML = `<form><small>Agency service fee</small><h2>${money(plans[plan])}</h2><p>Creator fees, products, shipping, ads and additional production are separate.</p>
 <div class="fields"><label>Full name<input name="name" autocomplete="name" maxlength="80" required></label>
 <label>Brand name<input name="brand" autocomplete="organization" maxlength="80" required></label>
 <label>Email<input type="email" name="email" autocomplete="email" maxlength="180" required></label>
 <label>Indian mobile number<input name="phone" type="tel" maxlength="20" autocomplete="tel" placeholder="+91" required></label></div>
 <p>By continuing you agree to our <a href="/terms" target="_blank" rel="noopener">terms</a> and <a href="/privacy" target="_blank" rel="noopener">privacy policy</a>. After paying, return here for your invoice.</p>
 <div class="check"></div><p role="alert"></p><button class="btn" disabled>Continue to Influead Pay →</button></form>`;
  const form = $("form"),
    button = form.querySelector("button"),
    alert = form.querySelector("[role=alert]");
  const requestId = crypto.randomUUID();
  let token = "",
    sending = false;
  const failed = () => {
    button.disabled = true;
    alert.textContent =
      "Verification unavailable. Refresh or contact us before paying.";
  };
  const { sitekey } = await request("");
  if (!sitekey) return failed();
  const script = document.createElement("script");
  script.src =
    "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
  script.onerror = failed;
  script.onload = () =>
    window.turnstile.render($(".check"), {
      sitekey,
      action: "checkout",
      size: innerWidth < 400 ? "compact" : "flexible",
      callback: (t) => {
        token = t;
        button.disabled = sending;
      },
      "expired-callback": () => {
        button.disabled = true;
        token = "";
      },
      "error-callback": failed,
    });
  form.onsubmit = async (e) => {
    e.preventDefault();
    if (sending || !token) return;
    const data = customer(Object.fromEntries(new FormData(form)));
    if (!data) {
      alert.textContent =
        "Check the email address and enter a valid 10-digit Indian mobile number.";
      return;
    }
    sending = true;
    button.disabled = true;
    button.textContent = "Creating order…";
    try {
      const response = await request("", {
        requestId,
        token,
        customer: data,
        plan,
        amount: plans[plan],
      });
      if (!response.id) throw Error("Order unconfirmed. Please try again.");
      order = response.id;
      history.replaceState(
        null,
        "",
        "/checkout?order=" + encodeURIComponent(order),
      );
      form.reset();
      if (response.fresh) {
        location.assign(paySite + "/?bill=" + encodeURIComponent(order));
        return;
      }
      box.innerHTML = "<p>Checking your order…</p>";
      await check();
    } catch (err) {
      alert.textContent = err.message;
      button.textContent = "Retry checkout →";
      sending = false;
      token = "";
      window.turnstile.reset();
    }
  };
  document.head.append(script);
}
async function check() {
  if (busy || done || !order) return;
  busy = true;
  clearTimeout(poll);
  try {
    const record = await request("?id=" + encodeURIComponent(order));
    if (
      record.id !== order ||
      !Object.hasOwn(plans, record.plan) ||
      record.amount !== plans[record.plan]
    )
      throw Error("Order unavailable.");
    if (record.receipt) {
      done = true;
      await success(record);
      return;
    }
    heading.textContent = "Awaiting bank credit";
    document.title = "Payment pending | INFLUEAD";
    description.textContent =
      "Return here after paying. Our team checks the bank statement manually. If you already paid, don’t send another payment.";
    if (!previous) {
      box.innerHTML = `<small>${record.plan} package</small><h2>${money(record.amount)}</h2><small>Order ID</small><p>${record.id}</p>
 <a class="btn" rel="noreferrer" href="${paySite}/?bill=${record.id}">Open Influead Pay ↗</a>
 <button class="check-now">Refresh payment status</button><p class="update"></p>
 <p>Bookmark this page in this browser. Your invoice is available here after verification. Keep your order ID for support.</p>`;
      previous = true;
      $(".check-now").onclick = check;
    }
    $(".update").textContent =
      "Last checked " + new Date().toLocaleTimeString();
  } catch (e) {
    if (!previous || done) fail(e.message);
    else
      $(".update").textContent =
        "Couldn’t check payment. Please refresh before paying again.";
  } finally {
    busy = false;
    if (!done && !document.hidden && previous) poll = setTimeout(check, 30000);
  }
}
async function success(record) {
  const proof = record.receipt;
  heading.textContent = "Payment successful.";
  document.title = "Payment successful | INFLUEAD";
  description.textContent =
    "Your bank credit has been verified. Thank you for choosing Influead.";
  box.innerHTML = `<small>${record.plan} package · Paid</small><h2>${money(record.amount)}</h2>
 <dl><dt>Invoice number</dt><dd>${proof.invoice}</dd><dt>Order ID</dt><dd>${record.id}</dd>
 <dt>UPI reference</dt><dd>${proof.reference}</dd><dt>Payment date</dt><dd>${ist(proof.paid)}</dd></dl>
 <p id="progress">Generating invoice…</p>`;
  const blob = await invoicePDF(record);
  link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = proof.invoice + ".pdf";
  link.className = "btn";
  link.textContent = "Download Invoice ↓";
  $("#progress").replaceWith(link);
}
document.addEventListener("visibilitychange", () => {
  clearTimeout(poll);
  if (!document.hidden) check();
});
start().catch((e) => fail(e.message));
