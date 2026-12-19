import { forms, validate, services } from "./schema.js";
const panel = document.querySelector("#apply"),
  kind = panel.dataset.kind,
  steps = forms[kind];
const data = {},
  id = crypto.randomUUID();
const interest = new URLSearchParams(location.search).get("interest");
if (kind === "brand" && interest) {
  if (services.includes(interest)) data.service = interest;
  else data.details = "Interested in " + interest.slice(0, 140);
  const note = document.createElement("p");
  note.textContent = "Campaign interest · " + interest.slice(0, 140);

  note.className = "interest";
  panel.parentElement.firstElementChild.prepend(note);
}
let step = 0,
  widget,
  token = "",
  busy = false,
  loader;
const fallback =
  '<p>Prefer email? <a href="mailto:influead@outlook.com">influead@outlook.com</a></p>';
function field([key, label, type = "text", optional]) {
  const attrs = `name="${key}" ${optional ? "" : "required"}`;
  const title = label + (optional ? " (optional)" : " *");
  if (type === "checkbox")
    return `<label class="wide"><input type="checkbox" ${attrs}> ${title.replace("Privacy Policy", '<a target="_blank" rel="noopener" href="/privacy">Privacy Policy</a>')}</label>`;
  let control = Array.isArray(type)
    ? `<select ${attrs}><option value="">Select…</option>${type.map((v) => "<option>" + v + "</option>").join("")}</select>`
    : type === "textarea"
      ? `<textarea ${attrs} maxlength="2000"></textarea>`
      : `<input ${attrs} type="${type}" maxlength="180" ${type === "number" ? 'min="' + (key === "count" ? 1 : 0) + '" max="9999999999"' : ""} ${type === "url" ? 'placeholder="https://…"' : ""}>`;
  return `<label class="${type === "textarea" ? "wide" : ""}">${title}${control}</label>`;
}
function load() {
  if (!loader)
    loader = Promise.all([
      fetch("/api/submit").then((r) => r.json()),
      new Promise((resolve, reject) => {
        const s = document.createElement("script");
        s.src =
          "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
        s.onload = resolve;
        s.onerror = reject;
        document.head.append(s);
      }),
    ]);
  return loader;
}
function render(focus = false) {
  if (widget !== undefined) {
    window.turnstile.remove(widget);
    widget = undefined;
  }
  token = "";
  const last = steps.length === 1 || step === steps.length;
  const [title, ...fields] = steps[step] || ["Review submission"];
  panel.innerHTML = `<form>${steps.length > 1 ? "<small>Step " + (step + 1) + " of " + (steps.length + 1) + '</small><progress aria-label="Progress" value="' + (step + 1) + '" max="' + (steps.length + 1) + '"></progress>' : ""}
 <h3 tabindex="-1">${title}</h3>${fields.some((f) => f[0] === "instagram") ? "<p>Include at least one Instagram or YouTube profile. Use your primary channel for averages.</p>" : ""}
 <small>* Required</small><div class="fields">${fields.map(field).join("")}</div><dl></dl><div class="check"></div><p role="alert"></p>
 <div class="actions">${step ? '<button type="button">← Back</button>' : ""}<button type="submit" class="btn">${last ? "Submit" : "Next →"}</button></div>${fallback}</form>`;
  const form = panel.querySelector("form"),
    error = form.querySelector("[role=alert]"),
    send = form.querySelector("[type=submit]"),
    back = form.querySelector("[type=button]");
  if (focus) {
    form.querySelector("h3").focus({ preventScroll: true });
    panel.scrollIntoView({ block: "start" });
  }
  for (const [key] of fields) {
    const input = form.elements.namedItem(key);
    if (input.type === "checkbox") input.checked = !!data[key];
    else input.value = data[key] ?? "";
  }
  if (step === steps.length)
    for (const [, ...group] of steps)
      for (const [key, label] of group) {
        const dt = document.createElement("dt"),
          dd = document.createElement("dd");
        dt.textContent = label;
        dd.textContent =
          typeof data[key] === "boolean"
            ? data[key]
              ? "Yes"
              : "No"
            : data[key] || "—";
        form.querySelector("dl").append(dt, dd);
      }
  if (last) {
    send.disabled = true;
    const status = document.createElement("p");
    status.setAttribute("role", "status");
    status.textContent = "Loading verification…";
    form.querySelector(".check").before(status);
    const timeout = setTimeout(() => {
      if (form.isConnected && !token)
        error.textContent =
          "Verification is taking longer than expected. You can also email us below.";
    }, 15000);
    const fail = () => {
      clearTimeout(timeout);
      status.textContent = "";
      if (form.isConnected) {
        token = "";
        send.disabled = true;
        error.textContent =
          "Verification unavailable. Refresh or email us below.";
      }
    };
    load()
      .then(([{ sitekey }]) => {
        if (!form.isConnected) return;
        if (!sitekey) return fail();
        status.textContent = "";
        widget = window.turnstile.render(form.querySelector(".check"), {
          sitekey,
          action: kind,
          size: matchMedia("(max-width: 380px)").matches
            ? "compact"
            : "flexible",
          callback: (t) => {
            clearTimeout(timeout);
            status.textContent = "";
            token = t;
            send.disabled = false;
            if (error.textContent.startsWith("Verification"))
              error.textContent = "";
          },
          "expired-callback": () => {
            status.textContent = "Verification expired. Please verify again.";
            token = "";
            send.disabled = true;
          },
          "error-callback": fail,
        });
      })
      .catch(fail);
  }
  function read() {
    for (const [key] of fields) {
      const el = form.elements.namedItem(key);
      data[key] = el.type === "checkbox" ? el.checked : el.value;
    }
  }
  if (back)
    back.onclick = () => {
      read();
      step--;
      render(true);
    };
  form.onsubmit = async (e) => {
    e.preventDefault();
    if (busy) return;
    read();
    try {
      Object.assign(
        data,
        validate(kind, data, steps[step] ? [steps[step]] : steps),
      );
    } catch (err) {
      error.textContent = err.message;
      return;
    }
    if (
      kind === "consultation" &&
      data.method === "Phone" &&
      !data.phone &&
      step === 1
    ) {
      error.textContent = "Go back to add your phone number or select email.";
      return;
    }
    if (!last) {
      step++;
      render(true);
      return;
    }
    if (!token) return;
    busy = true;
    send.disabled = true;
    if (back) back.disabled = true;
    send.textContent = "Submitting…";
    try {
      const response = await fetch("/api/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, id, fields: data, token }),
        signal: AbortSignal.timeout(20000),
      });
      const result = await response.json();
      if (response.status !== 201 || !result.reference) {
        error.textContent =
          result.message || "Submission unconfirmed. Please email us.";
        return;
      }
      panel.innerHTML =
        '<h3 tabindex="-1">Thank you.</h3><p>Your ' +
        (kind === "creator" ? "application ID" : "enquiry reference") +
        "</p><strong></strong>" +
        (kind === "consultation"
          ? "<p>Request received. Your preferred time is subject to confirmation by our team.</p>"
          : "") +
        fallback;
      panel.querySelector("strong").textContent = result.reference;
      panel.querySelector("h3").focus();
    } catch {
      error.textContent = "We couldn’t confirm receipt. Please email us below.";
    } finally {
      busy = false;
      if (form.isConnected) {
        if (back) back.disabled = false;
        send.textContent = "Submit";
        token = "";
        window.turnstile.reset(widget);
      }
    }
  };
}
render();
if (location.hash === "#apply") panel.scrollIntoView();
