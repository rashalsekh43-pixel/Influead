import {
  plans,
  purchasable,
  customer,
  merchant,
  intent,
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
    heading.textContent = record.status;
    document.title = record.status + " | INFLUEAD";
    description.textContent =
      "We match every payment against bank records. Already debited? Don’t pay again. Save this page in this browser for your invoice (30-day cookie).";
    if (previous !== record.status) {
      const open = record.status === "Pending Payment";
      box.innerHTML = `<small>● ${record.status} · ${record.plan}</small><h2>${money(record.amount)}</h2>
    <small>Order ID</small><p>${record.id}</p>
    <strong>BharatPe Business · RASHAL SEKH</strong>
    <p>${merchant}</p><p id="reason"></p>
    ${
      open
        ? `<p>Check the recipient and exact amount before authorising. The app may show BharatPe Merchant.</p>
    <a class="btn" id="upi">Open UPI App ↗</a>
    <button id="copy">Copy UPI ID</button>
    <p>Use Google Pay, PhonePe, Paytm, BHIM or another compatible app. On desktop, copy the ID into your phone’s UPI app and enter ${money(record.amount)}.</p>
    <details id="merchant-qr"><summary>Scan BharatPe QR</summary>
    <p>Scan with a UPI app and enter <strong>${money(record.amount)}</strong>. Check the recipient before paying. Select the image to open it full size.</p>
    <a href="/assets/bharatpe.jpg" target="_blank" rel="noopener noreferrer"><img src="/assets/bharatpe.jpg" width="1312" height="1840" alt="Open RASHAL SEKH’s BharatPe QR at full size"></a></details>
    <p>If your app restricts this payment, contact your bank or our team. Check any pending debit first.</p>`
        : ""
    }
    ${
      open || record.status === "Rejected"
        ? `<details id="claim"><summary>I Have Paid</summary>
    <form><p>We’ll use the customer details entered at checkout. Enter the bank reference from your UPI transaction.</p>
    <label>UTR (12 digits)<input required name="ref" inputmode="numeric" pattern="[0-9]{12}" maxlength="12"></label>
    <label>Optional screenshot · PNG or JPEG, up to 5 MB<input type="file" accept="image/png,image/jpeg"></label>
    <p role="alert"></p><button class="btn">Submit for Verification</button></form></details>`
        : ""
    }
    <button class="check-now">Refresh payment status</button><p class="update"></p>
    <a href="/#pricing">← Back</a> ${open ? ' · <a href="/#pricing" id="cancel">Cancel Payment</a>' : ""}`;
      previous = record.status;
      $("#reason").textContent = record.reason || "";
      if (open) {
        $("#upi").href = intent(record.amount, order);
        $("#cancel").onclick = () =>
          confirm(
            "Leave checkout? This cannot reverse a bank transfer. You can resume this order later.",
          );
        $("#copy").onclick = async () => {
          try {
            await navigator.clipboard.writeText(merchant);
            $("#copy").textContent = "UPI ID copied ✓";
          } catch {
            prompt("Copy this UPI ID", merchant);
          }
        };
      }
      if ($("#claim"))
        $("#claim form").onsubmit = async (e) => {
          e.preventDefault();
          const form = e.currentTarget,
            button = form.querySelector("button");
          button.disabled = true;
          try {
            const file = form.querySelector("[type=file]").files[0];
            await request("?submit=1", {
              id: order,
              ref: form.elements.ref.value,
              image: file ? await screenshot(file) : undefined,
            });
            form.reset();
            form.textContent = "Submitted. Checking review status…";
            await check();
          } catch (err) {
            form.querySelector("p[role]").textContent = err.message;
            button.disabled = false;
          }
        };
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

async function screenshot(file) {
  if (file.size > 5000000 || !["image/jpeg", "image/png"].includes(file.type))
    throw Error("Choose a JPEG or PNG up to 5 MB.");
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  const ratio = Math.min(1, 1400 / Math.max(bitmap.width, bitmap.height));
  canvas.width = bitmap.width * ratio;
  canvas.height = bitmap.height * ratio;
  canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const image = canvas.toDataURL("image/jpeg", 0.78).split(",")[1];
  if (!image || image.length > 500000)
    throw Error("Crop the screenshot to the payment details and try again.");
  return image;
}
