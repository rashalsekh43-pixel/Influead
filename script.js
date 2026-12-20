import { whatsapp, wordmark } from "./config.js";
const logo =
  '<a href="/" class="logo"><img src="/assets/mark.webp" alt="Influead home" width="90" height="45"></a>';
const email = '<a href="mailto:influead@outlook.com">influead@outlook.com</a>';
const ig =
  '<a href="https://www.instagram.com/influead/">Instagram <svg aria-hidden="true" width="1.15em" height="1.15em" style="vertical-align:middle;margin-left:.3em" viewBox="0 0 20 20" stroke="currentColor" stroke-width="2" fill="none"><path d="M4 16L16 4M4 4h12v12"/></svg></a>';
const links =
  '<a href="/">Home</a><a href="/#services">Services</a><a href="/brands">For Brands</a><a href="/creators">For Creators</a><a href="/#work">Our Work</a><a href="/#about">About</a>';
const contact = '<a href="/contact">Contact</a>';
const start =
  '<a class="btn" href="/brands#apply">Start a Campaign <svg aria-hidden="true" width="1.15em" height="1.15em" style="vertical-align:middle;margin-left:.3em" viewBox="0 0 20 20" stroke="currentColor" stroke-width="2" fill="none"><path d="M4 16L16 4M4 4h12v12"/></svg></a>';
const header = document.querySelector("header");
header.innerHTML = `<div class="wrap bar">${logo}<button class="toggle" aria-controls="menu" aria-expanded="false" aria-label="Toggle navigation"><span></span><span></span></button><nav id="menu">${links}${contact}${start}</nav></div>`;
document.querySelector("footer").innerHTML =
  `<div class="sky"><div class="wrap block"><h2>Let’s make something worth talking about.</h2><div class="actions">${start}<a class="btn outline" href="/#pay">Pay Now →</a><a class="btn outline" href="/creators">Join as a Creator →</a><a href="mailto:influead@outlook.com">Send an Email <svg aria-hidden="true" width="1.15em" height="1.15em" style="vertical-align:middle;margin-left:.3em" viewBox="0 0 20 20" stroke="currentColor" stroke-width="2" fill="none"><path d="M4 16L16 4M4 4h12v12"/></svg></a>${ig}${/^[1-9]\d{7,14}$/.test(whatsapp) ? '<a href="https://wa.me/' + whatsapp + '">WhatsApp <svg aria-hidden="true" width="1.15em" height="1.15em" style="vertical-align:middle;margin-left:.3em" viewBox="0 0 20 20" stroke="currentColor" stroke-width="2" fill="none"><path d="M4 16L16 4M4 4h12v12"/></svg></a>' : ""}</div>${location.pathname === "/" ? "<div data-consult></div>" : ""}</div></div>
<div class="wrap"><div class="foot"> <div>${logo}<p>Influencer marketing for emerging brands across India.</p>${email}</div><div>${links}</div><div>${contact}<a href="/#pay">Pay Now</a><a href="/tools">Free Tools</a><a hidden data-directory href="/directory">Creator directory</a><a href="/#pricing">Pricing</a>${ig}</div><div><a href="/privacy">Privacy Policy</a><a href="/terms">Terms and Conditions</a><a href="/cookies">Cookie Policy</a><a href="/security">Security</a></div></div>
<strong class="word">INFLUEAD</strong><small>© ${new Date().getFullYear()} Influead · West Bengal, India</small></div>`;
const toggle = header.querySelector("button");
function menu(open) {
  header.classList.toggle("open", open);
  toggle.setAttribute("aria-expanded", open);
}
toggle.onclick = () => menu(!header.classList.contains("open"));
document.addEventListener("click", (e) => {
  if (!toggle.contains(e.target)) menu(false);
});
header.onfocusout = (e) => {
  if (!header.contains(e.relatedTarget)) menu(false);
};
header.onkeydown = (e) => {
  if (e.key === "Escape") {
    menu(false);
    toggle.focus();
  }
};
const sections = [...document.querySelectorAll("section[id]")];
function active() {
  header.classList.toggle("solid", scrollY > 20);
  let id = sections
    .filter((s) => s.getBoundingClientRect().top < innerHeight * 0.4)
    .at(-1)?.id;
  for (let a of header.querySelectorAll("nav a:not(.btn)")) {
    let current =
      location.pathname === "/"
        ? (a.hash.slice(1) || a.pathname.slice(1) || "home") === id
        : !a.hash && a.pathname === location.pathname;
    if (current) a.setAttribute("aria-current", "location");
    else a.removeAttribute("aria-current");
  }
}
active();
addEventListener("scroll", active, { passive: true });
if (wordmark)
  document
    .querySelectorAll(".logo")
    .forEach((a) =>
      a.insertAdjacentHTML("beforeend", '<b aria-hidden="true">INFLUEAD</b>'),
    );
for (const slot of document.querySelectorAll("[data-consult]")) {
  slot.innerHTML = `<div><h3>Not sure where to start?</h3><p>Tell us about your brand and let's explore what your first influencer campaign could look like.</p></div><a class="btn" href="/consultation">Book a Free Consultation <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true" stroke="currentColor" stroke-width="2" fill="none"><path d="M4 16L16 4M4 4h12v12"/></svg></a>`;
}
if (location.pathname !== "/directory")
  fetch("/api/directory?visibility=1")
    .then((r) => r.json())
    .then(({ visible }) => {
      if (visible)
        document
          .querySelectorAll("[data-directory]")
          .forEach((link) => (link.hidden = false));
    })
    .catch(() => {});
else {
  const catalogue = document.querySelector("#catalogue");
  new MutationObserver(() => {
    document
      .querySelectorAll("[data-directory]")
      .forEach((link) => (link.hidden = catalogue.hidden));
  }).observe(catalogue, { attributes: true, attributeFilter: ["hidden"] });
}

const pricing = document.querySelector("section#pricing");
if (pricing) {
  pricing.insertAdjacentHTML("afterend", `
    <section id="pay" class="sky" style="scroll-margin-top:100px">
      <div class="wrap block">
        <div class="label">Influead Pay / Client billing</div>
        <h2>Pay your campaign invoice.</h2>
        <p>Paste the private payment link from Influead or enter your full request ID. You can also reopen a paid invoice to save your receipt.</p>
        <form id="invoice-lookup" autocomplete="off">
          <label for="invoice-code">Payment link or request ID</label>
          <div class="actions">
            <input id="invoice-code" placeholder="Paste your link here" required maxlength="250"
              spellcheck="false" autocapitalize="none" aria-describedby="invoice-error"
              style="font:inherit;padding:14px;border:2px solid currentColor;border-radius:10px;min-width:0;width:min(100%,420px);background:white;color:black">
            <button class="btn" type="submit">Pay Now →</button>
          </div>
          <p id="invoice-error" role="alert"></p>
        </form>
        <p>Check the amount and payee in your UPI app. Already paid? Wait for our team to confirm the credit before downloading your receipt.</p>
      </div>
    </section>`);
  const checkout = "https://influead-pay.rashalsekh43.workers.dev/?bill=";
  document.querySelector("#invoice-lookup").addEventListener("submit", (event) => {
    event.preventDefault();
    const value = document.querySelector("#invoice-code").value.trim();
    const id = value.startsWith(checkout) ? value.slice(checkout.length) : value;
    if (!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id)) {
      document.querySelector("#invoice-error").textContent =
        "Use the original Influead Pay link or full 36-character request ID.";
      return;
    }
    location.assign(checkout + id.toLowerCase());
  });
  if (location.hash === "#pay") document.getElementById("pay").scrollIntoView();
}
