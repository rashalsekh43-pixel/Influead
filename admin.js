import { money } from "./payments.js";
let filters = "";
import { statuses, studyFields } from "./studies.js";
const root = document.querySelector("#dashboard"),
  login = document.querySelector("#login"),
  notice = document.querySelector("#notice");
let expiryTimer;
let kind = location.hash === "#payments" ? "payments" : "brand",
  offset = 0,
  rows = [],
  timer;
function message(text) {
  notice.textContent = text;
  clearTimeout(timer);
  if (text) timer = setTimeout(() => (notice.textContent = ""), 7000);
}
function clear() {
  clearTimeout(expiryTimer);
  rows = [];
  root.replaceChildren();
  root.hidden = true;
  login.hidden = false;
  login.reset();
  offset = 0;
}
addEventListener("pagehide", clear);
async function request(body) {
  const r = await fetch(
    "/api/admin" +
      (body
        ? ""
        : "?kind=" +
          kind +
          "&offset=" +
          offset +
          (kind === "payments" ? filters : "")),
    {
      cache: "no-store",
      method: body ? "POST" : "GET",
      headers: { "Content-Type": "application/json", "X-Influead": "admin" },
      body: JSON.stringify(body),
    },
  );
  if (r.status === 401) clear();
  const data = await r.json();
  if (!r.ok) throw Error(data.message);
  return data;
}
let busy = false;
async function run(fn) {
  if (busy) return;
  busy = true;
  root.inert = true;
  login.inert = true;
  message("Working…");
  try {
    await fn();
  } catch (e) {
    message(e.message || "Request failed. Try again.");
  } finally {
    busy = false;
    root.inert = false;
    login.inert = false;
  }
}
function add(parent, tag, text = "") {
  const el = document.createElement(tag);
  el.textContent = text;
  parent.append(el);
  return el;
}
function button(parent, text, fn) {
  const el = add(parent, "button", text);
  el.type = "button";
  el.onclick = () => run(fn);
  return el;
}
function select(parent, label, options, current) {
  const wrapper = add(parent, "label", label);
  const el = add(wrapper, "select");
  for (const v of options) add(el, "option", v);
  el.value = current;
  return el;
}
function mutate(action, id, value, extra = {}) {
  return async () => {
    await request({ action, id, value, ...extra });
    await load();
    message("Saved.");
  };
}
function editor(parent, record) {
  const details = add(parent, "details");
  add(
    details,
    "summary",
    record
      ? (record.published ? "Published · " : "Draft · ") + record.data.title
      : "New case study",
  );
  const form = add(details, "form");
  add(
    form,
    "p",
    "Use approved material only. Enter image paths under /assets/ and one HTTPS video URL per line. Client, title and description are required.",
  );
  for (const [key, label] of Object.entries(studyFields)) {
    const field = add(
      add(form, "label", label),
      ["title", "client", "logo"].includes(key) ? "input" : "textarea",
    );
    field.name = key;
    field.maxLength = 2000;
    field.required = ["client", "title", "description"].includes(key);
    field.value = record?.data[key] || "";
  }
  const published = add(
    add(form, "label", "Publish with client permission "),
    "input",
  );
  published.type = "checkbox";
  published.checked = !!record?.published;
  add(form, "button", "Save case study").className = "btn";
  form.onsubmit = (e) => {
    e.preventDefault();
    run(
      mutate("study", record?.id, Object.fromEntries(new FormData(form)), {
        published: published.checked,
      }),
    );
  };
}
function csv() {
  const items = rows.map(({ data, ...meta }) => ({ ...meta, ...data }));
  const keys = [...new Set(items.flatMap(Object.keys))];
  function cell(value) {
    let text = String(value ?? "").replace(/[\x00-\x1f]/g, " ");
    if (/^\s*[=+@\-＝＋＠－]/.test(text)) text = "'" + text;
    return '"' + text.replaceAll('"', '""') + '"';
  }
  const blob = new Blob(
    [
      [keys, ...items.map((r) => keys.map((k) => r[k]))]
        .map((line) => line.map(cell).join(","))
        .join("\r\n"),
    ],
    { type: "text/csv;charset=utf-8" },
  );
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = kind + "-" + offset + ".csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  message("Exported this page. Keep the file private.");
}
async function load() {
  const data = await request();
  clearTimeout(expiryTimer);
  expiryTimer = setTimeout(
    () => {
      clear();
      message("Session expired. Sign in again.");
    },
    (data.expiresIn ?? 3600) * 1000,
  );
  rows = data.rows;
  login.hidden = true;
  root.hidden = false;
  root.replaceChildren();
  const bar = add(root, "div");
  bar.className = "actions";
  for (const [key, label] of Object.entries({
    brand: "Brands",
    payments: "Payments",
    creator: "Creators",
    directory: "Approved directory",
    contact: "Contact",
    consultation: "Consultations",
    studies: "Campaigns",
  })) {
    const tab = button(bar, label, async () => {
      kind = key;
      offset = 0;
      await load();
    });
    tab.setAttribute("aria-pressed", key === kind);
  }
  button(bar, "Sign out", async () => {
    await request({ action: "logout" });
    clear();
    message("Signed out.");
  });
  if (kind === "payments") {
    add(root, "h2", "Verified revenue · " + money(data.revenue));
    const form = add(root, "form"),
      params = new URLSearchParams(filters);
    for (const [key, label, type] of [
      ["q", "Customer, package, order or UTR", "search"],
      ["day", "Order date (IST)", "date"],
    ]) {
      const input = add(add(form, "label", label), "input");
      input.name = key;
      input.type = type;
      input.value = params.get(key) || "";
    }
    add(form, "button", "Filter payments");
    form.onsubmit = (e) => {
      e.preventDefault();
      filters = "&" + new URLSearchParams(new FormData(form));
      offset = 0;
      run(load);
    };
  }
  if (["directory", "creator"].includes(kind)) {
    const mode = select(
      root,
      "Directory visibility",
      ["auto", "hidden"],
      data.gate.mode,
    );
    add(
      root,
      "p",
      "Automatic visibility requires five approved profiles with public consent. Currently " +
        (data.gate.visible ? "public." : "hidden."),
    );
    button(root, "Save visibility", () =>
      mutate("visibility", null, mode.value)(),
    );
  }
  if (kind === "studies") editor(root);
  if (!rows.length) add(root, "p", "No records on this page.");
  else button(root, "Export page as CSV", csv);
  for (const row of rows) {
    if (kind === "studies") {
      editor(root, row);
      continue;
    }
    const d = add(root, "details");
    add(
      d,
      "summary",
      [
        row.data.name,
        row.data.package,
        row.data.amount,
        row.data.brand || row.data.subject,
        row.status ||
          (row.kind === "creator"
            ? row.approved
              ? "Approved"
              : "Private"
            : ""),
        row.created_at + " UTC",
      ]
        .filter(Boolean)
        .join(" · "),
    );
    add(d, "small", row.id);
    const list = add(d, "dl");
    for (const [key, v] of Object.entries(row.data)) {
      add(list, "dt", key === "preferred" ? "Requested time (IST)" : key);
      add(list, "dd", String(v));
    }
    if (kind === "payments") {
      for (const seq of row.data.screenshots) {
        const img = add(d, "img");
        img.loading = "lazy";
        img.alt = "Submitted screenshot";
        img.style.maxWidth = "100%";
        img.src = "/api/admin?image=" + seq;
      }
      const state = {
        "Pending Verification": "Rejected",
        "Pending Payment": "Expired",
        Verified: "Refunded",
      }[row.status];
      if (state)
        button(
          d,
          {
            Rejected: "Reject",
            Expired: "Expire unpaid order",
            Refunded: "Record completed refund",
          }[state],
          async () => {
            const reason = prompt(
              state === "Refunded"
                ? "Enter bank refund reference after returning funds. This does not transfer money."
                : "Reason (required, up to 300 characters)",
            );
            if (reason) await mutate("review", row.id, { state, reason })();
          },
        );
    }
    if (
      kind === "payments" &&
      ["Pending Payment", "Pending Verification"].includes(row.status)
    ) {
      const f = add(d, "form");
      add(
        f,
        "p",
        "Match the payer, order and exact amount against a settled credit in your bank statement. Never rely on a screenshot or payment claim.",
      );
      const inputs = {};
      for (const [key, label, type] of [
        ["ref", "Bank UPI reference (12 digits)", "text"],
        ["amount", "Credited amount in rupees", "number"],
        ["credited", "Bank credit time (IST)", "datetime-local"],
        [
          "verified",
          "I verified this credit in the bank statement",
          "checkbox",
        ],
      ]) {
        const field = (inputs[key] = add(add(f, "label", label), "input"));
        field.type = type;
        field.required = true;
      }
      inputs.ref.pattern = "[0-9]{12}";
      inputs.ref.inputMode = "numeric";
      add(f, "button", "Approve bank credit").className = "btn";
      f.onsubmit = (e) => {
        e.preventDefault();
        if (
          confirm(
            "Permanently confirm " + row.data.amount + " for " + row.id + "?",
          )
        )
          run(
            mutate("confirmCredit", row.id, {
              ref: inputs.ref.value,
              amount: Number(inputs.amount.value) * 100,
              credited: Date.parse(inputs.credited.value + "+05:30"),
              verified: inputs.verified.checked,
            }),
          );
      };
    }
    if (row.kind === "creator" && row.data.publish) {
      button(
        d,
        row.approved ? "Unlist" : "Approve listing",
        mutate("approve", row.id, !row.approved),
      );
      button(d, "Record withdrawal", async () => {
        if (confirm("Remove public consent and unlist this creator?"))
          await mutate("withdraw", row.id)();
        else message("No changes made.");
      });
    }
    if (kind === "consultation") {
      const status = select(d, "Request status", statuses, row.status);
      add(
        d,
        "p",
        "Confirm arrangements directly with the requester. No automatic emails are sent.",
      );
      button(d, "Update status", () =>
        mutate("status", row.id, status.value)(),
      );
    }
  }
  if (offset)
    button(root, "Previous", async () => {
      offset -= 20;
      await load();
    });
  if (data.more)
    button(root, "Next", async () => {
      offset += 20;
      await load();
    });
  message("");
}
login.onsubmit = (e) => {
  e.preventDefault();
  const password = login.elements.password.value;
  login.reset();
  run(async () => {
    await request({ action: "login", password });
    await load();
  });
};
addEventListener("pageshow", () => run(load));

setInterval(() => {
  if (
    kind === "payments" &&
    !root.hidden &&
    !document.hidden &&
    !root.querySelector("details[open],:focus") &&
    !Array.from(root.querySelectorAll("form input")).some(
      (i) =>
        i.matches("input[type=search],input[type=date]") &&
        i.value !== (new URLSearchParams(filters).get(i.name) || ""),
    )
  )
    run(load);
}, 30000);
