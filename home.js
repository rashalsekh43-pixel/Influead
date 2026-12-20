import { purchasable } from "./payments.js";
import { packages, quoteOnly } from "./config.js";
const $ = (s) => document.querySelector(s);
$("#burst").setAttribute(
  "d",
  Array.from({ length: 36 }, (_, i) => {
    const r = i % 2 ? 48 : 60;
    return (
      (i ? "L" : "M") +
      (60 + r * Math.cos((i * Math.PI) / 18)) +
      " " +
      (60 + r * Math.sin((i * Math.PI) / 18))
    );
  }).join("") + "Z",
);
const strip =
  "Influencer marketing|Creator partnerships|UGC content|Campaign management|Brand strategy|Regional marketing|Product seeding"
    .split("|")
    .map(
      (x) =>
        x +
        '<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="3"><path d="M0 12h24M12 0v24M3 3l18 18M3 21L21 3"/></svg>',
    )
    .join("");
$(".ticker").innerHTML =
  `<div>${strip}</div><div aria-hidden="true">${strip}</div>`;
const services = [
  [
    "Influencer Marketing",
    "Connect with relevant creators who understand your audience.",
    "Audience and channel plan|Instagram Reels or YouTube integrations|Creator briefs and disclosure guidance",
    "M3 10v5h5l13 5V4L8 10ZM8 10v5l2 6H6l-2-6",
  ],
  [
    "Creator Discovery",
    "Find creators based on niche, audience, location and engagement.",
    "Regional and language filters|Content and engagement review|Shortlist with fit notes and indicative rates",
    "M17 17l5 5M19 11a8 8 0 1 1-16 0 8 8 0 1 1 16 0M9 9a2 2 0 1 0 4 0 2 2 0 1 0-4 0M7 15q4-5 8 0",
  ],
  [
    "Campaign Management",
    "From campaign planning to content approvals and delivery.",
    "Outreach and rate negotiation|Approval calendar and draft tracking|Live post links and follow-up",
    "M3 5h18v16H3ZM7 3v4M17 3v4M3 10h18M8 15l3 3 5-6",
  ],
  [
    "UGC Production",
    "Authentic product-focused content created for your brand.",
    "Creative prompts and shot list|Product demos and edits|Agreed formats and usage rights",
    "M2 5h20v14H2ZM10 9l5 3-5 3Z",
  ],
  [
    "Product Seeding",
    "Introduce your products to relevant creators through gifting campaigns.",
    "Opt-in gifting list|Dispatch coordination|Feedback and voluntary coverage tracking",
    "M3 9h18v12H3ZM2 6h20v4H2ZM12 6v15M12 6Q3 6 6 2Q10 0 12 6Q14 0 18 2Q21 6 12 6",
  ],
  [
    "Performance Reporting",
    "Understand campaign results through meaningful performance metrics.",
    "Reach and engagement by post|Traffic or code usage where tracked|Recommendations for the next brief",
    "M3 3v18h18M7 17v-5M12 17V6M17 17V9",
  ],
];
const list = (x) =>
  "<ul>" +
  x
    .split("|")
    .map((v) => "<li>" + v + "</li>")
    .join("") +
  "</ul>";
const modal = $("dialog");
modal.querySelector("button").onclick = () => modal.close();
function detail(selector, html) {
  $(selector).onclick = () => {
    modal.querySelector("article").innerHTML = html;
    modal.showModal();
    modal.scrollTop = 0;
  };
}
services.forEach(([title, desc, items, path], i) => {
  $(".services").insertAdjacentHTML(
    "beforeend",
    `<article><div class="label">0${i + 1}<svg viewBox="0 0 24 24"><path d="${path}"/></svg></div><h3>${title}</h3><p>${desc}</p><button id="s${i}" aria-label="Learn more about ${title}">Learn more <svg aria-hidden="true" width="1.15em" height="1.15em" style="vertical-align:middle;margin-left:.3em" viewBox="0 0 20 20" stroke="currentColor" stroke-width="2" fill="none"><path d="M4 16L16 4M4 4h12v12"/></svg></button></article>`,
  );
  detail(
    "#s" + i,
    `<h3>${title}</h3><p>${desc}</p><b>What we deliver</b>${list(items)}<a class="btn" href="/brands?interest=${encodeURIComponent(title)}#apply">Enquire about this service <svg aria-hidden="true" width="1.15em" height="1.15em" style="vertical-align:middle;margin-left:.3em" viewBox="0 0 20 20" stroke="currentColor" stroke-width="2" fill="none"><path d="M4 16L16 4M4 4h12v12"/></svg></a>`,
  );
});
const projects = [
  [
    "Offlane",
    "One drop, three streets",
    "Film a match cut between three city streets as each creator styles the same oversized tee.",
    "Urban streetwear fans aged 18–25",
    "Introduce a new collection and drive drop-day visits",
    "Fashion micro-influencers",
    "3 styling Reels and 6 Stories with trackable links",
    "3 weeks for fittings, filming and launch",
    "₹30,000 total · ₹18,000 creators, ₹4,000 samples and shipping, ₹8,000 coordination",
    "Reel reach, saves, link taps and collection visits",
  ],
  [
    "Baredew",
    "The morning shelf",
    "Shoot a serum routine in natural window light. Show texture, application and candid impressions without medical claims.",
    "First-time serum buyers aged 20–35",
    "Build a library of relatable product demonstrations",
    "Skincare UGC creators",
    "4 vertical demos and 4 stills with a 30-day organic licence",
    "2 weeks for trial, filming and review",
    "₹20,000 total · ₹12,000 production and rights, ₹2,000 products, ₹6,000 coordination",
    "Video completion, saves and product page clicks",
  ],
  [
    "Para Café",
    "Meet me around the corner",
    "Follow a Bengali voiceover from a neighbourhood landmark to the first sip of iced coffee.",
    "Students and young professionals in Kolkata",
    "Encourage local café visits",
    "Bengali food micro-creators",
    "2 location-tagged Reels and 4 Stories with a counter code",
    "10 days across two weekends",
    "₹12,000 total · ₹7,000 creators, ₹2,000 hospitality, ₹3,000 coordination",
    "Map taps, local reach and counter code redemptions",
  ],
];
projects.forEach(([brand, title, ...copy], i) => {
  const tag = '<span class="label">Concept campaign — not client work</span>';
  $(".projects").insertAdjacentHTML(
    "beforeend",
    `<button id="p${i}">${tag}<h3>${brand} <svg aria-hidden="true" width="1.15em" height="1.15em" style="vertical-align:middle;margin-left:.3em" viewBox="0 0 20 20" stroke="currentColor" stroke-width="2" fill="none"><path d="M4 16L16 4M4 4h12v12"/></svg></h3>${title}</button>`,
  );
  detail(
    "#p" + i,
    tag +
      `<h3>${brand} / ${title}</h3><h4>Campaign strategy</h4><p>${["Give each creator a different styling brief and release the three looks in sequence. Compare visits by creator using tagged links.", "Pair a routine video with a texture close-up. Compare completion and saves by format over the same period.", "Stagger visits across two weekends and tally redemptions by creator at the counter."][i]}</p>` +
      copy
        .map(
          (x, j) =>
            "<h4>" +
            [
              "Visual direction",
              "Audience",
              "Objective",
              "Creator fit",
              "Proposed deliverables",
              "Timeline",
              "Illustrative budget",
              "Measurement strategy",
            ][j] +
            "</h4>" +
            x,
        )
        .join(""),
  );
});
$(".prices").innerHTML = packages
  .map(
    ([name, price, items], i) =>
      `<article><div class="label">0${i + 1} / ${name}</div><h3>${quoteOnly ? "Request a quote" : price ? "<small>Starting from</small>" + price : "Custom pricing"}</h3>${list(items)}${purchasable(name) ? `<a class="btn buy" aria-label="Buy Now · ${name} ${price}" href="/checkout?plan=${name}">Buy Now →</a>` : ""}<a href="/brands?interest=${name}#apply">Discuss ${name} <svg aria-hidden="true" width="1.15em" height="1.15em" style="vertical-align:middle;margin-left:.3em" viewBox="0 0 20 20" stroke="currentColor" stroke-width="2" fill="none"><path d="M4 16L16 4M4 4h12v12"/></svg></a></article>`,
  )
  .join("");
const questions = [
  [
    [
      "What does Influead do?",
      "We manage creator campaigns, from sourcing and outreach to content approval and reporting.",
    ],
    [
      "How much does influencer marketing cost?",
      "Costs depend on creator rates, content formats, rights and logistics. See our project fees above or <a href='/consultation'>book a free consultation</a>.",
    ],
    [
      "Can small businesses work with Influead?",
      "Yes. We can start with a single region, product or small group of nano-creators. <a href='/consultation'>Book a Free Consultation ↗</a>",
    ],
    [
      "How are creators selected?",
      "We review niche, audience location, language, engagement quality and previous content.",
    ],
    [
      "Are creator payments included in agency fees?",
      "Only if your quotation explicitly includes them.",
    ],
    [
      "Can I approve content before publication?",
      "Yes. We agree on review rounds and deadlines during planning.",
    ],
    [
      "Can I run a regional campaign?",
      "Yes. Tell us your target cities, states and languages.",
    ],
    [
      "How are campaign results measured?",
      "We agree on metrics such as reach, saves, link clicks or tracked redemptions and report available data.",
    ],
    [
      "Do you guarantee sales?",
      "No. Sales depend on the offer, audience, product and purchase experience.",
    ],
  ],
  [
    ["Is registration free?", "Yes. There is no fee to apply."],
    [
      "Do I need a minimum number of followers?",
      "No minimum is needed to apply. Individual briefs may have audience requirements.",
    ],
    [
      "How are collaborations selected?",
      "We compare your content, language, location and preferences with each brief. Brands review the shortlist.",
    ],
    [
      "Are collaborations guaranteed?",
      "No. Opportunities depend on suitable briefs and brand approval.",
    ],
    [
      "Can I participate in barter campaigns?",
      "Yes. Select barter when applying and agree on the exchange before creating content.",
    ],
    [
      "How are payments handled?",
      "For paid work, confirm the payer, amount, payment method and due date in writing before starting.",
    ],
    [
      "Can I remove my profile?",
      "Email influead@outlook.com from your registered address to request removal or withdraw permission.",
    ],
  ],
];
$(".faq .split").innerHTML = questions
  .map(
    (group, i) =>
      "<div><h3>For " +
      (i ? "creators" : "brands") +
      "</h3>" +
      group
        .map(
          ([q, a]) => `<details><summary>${q}</summary><p>${a}</p></details>`,
        )
        .join("") +
      "</div>",
  )
  .join("");
import { founderPhoto, verifiedLinkedIn } from "./config.js";
if (/^\/assets\/[\w./-]+$/.test(founderPhoto)) {
  const pic = new Image();
  pic.alt = "Rashal Sekh";
  pic.onload = () => $(".founder strong").replaceWith(pic);
  pic.src = founderPhoto;
}
if (/^https:\/\/(www\.)?linkedin\.com\/in\/[\w-]+\/?$/.test(verifiedLinkedIn)) {
  const a = document.createElement("a");
  a.href = verifiedLinkedIn;
  a.textContent = "LinkedIn →";
  $(".founder .actions").append(a);
}
async function clientWork() {
  const response = await fetch("/api/studies");
  if (!response.ok) return;
  const cases = await response.json();
  if (!cases.length) return;
  const root = $("#clients");
  function add(parent, tag, text) {
    const el = document.createElement(tag);
    el.textContent = text;
    parent.append(el);
    return el;
  }
  add(root, "h3", "Client campaigns");
  for (const c of cases) {
    const section = add(root, "details", "");
    const summary = add(section, "summary", c.client + " / " + c.title);
    function picture(parent, path, alt) {
      const img = new Image();
      img.loading = "lazy";
      img.alt = alt;
      img.src = path;
      parent.prepend(img);
    }
    if (c.logo) picture(summary, c.logo, c.client);
    add(section, "p", c.description);
    for (const [key, label] of [
      ["objectives", "Objectives"],
      ["deliverables", "Deliverables"],
      ["metrics", "Results"],
    ])
      if (c[key]) {
        add(section, "h4", label);
        add(section, "p", c[key]);
      }
    if (c.photos) {
      const images = add(section, "div", "");
      images.className = "grid";
      for (const path of c.photos.split(/\r?\n/))
        picture(images, path, c.title);
    }
    if (c.videos)
      c.videos.split(/\r?\n/).forEach((url, i) => {
        add(section, "a", "Watch video " + (i + 1) + " →").href = url;
      });
    if (c.testimonial) add(section, "blockquote", c.testimonial);
  }
  root.hidden = false;
}
clientWork().catch(() => {});
