import { niches, ranges, types } from "./schema.js";
const form = document.querySelector(".filters"),
  results = document.querySelector("#results");
const filters = [
  ["search", "Search by name or niche"],
  ["niche", "Niche", niches],
  ["platform", "Platform", ["Instagram", "YouTube"]],
  ["location", "City or state"],
  ["language", "Language"],
  ["followers", "Follower range", ranges],
  ["collab", "Collaboration type", types],
  ["sort", "Sort by", ["Newest", "Name", "Followers"]],
];
form.innerHTML =
  filters
    .map(
      ([key, title, options]) =>
        `<label>${title}${options ? '<select name="' + key + '">' + (key === "sort" ? "" : '<option value="">All</option>') + options.map((x) => '<option value="' + (["platform", "sort"].includes(key) ? x.toLowerCase() : x) + '">' + x + "</option>").join("") + "</select>" : '<input type="search" maxlength="120" name="' + key + '">'}</label>`,
    )
    .join("") + '<button type="reset">Reset filters ↺</button>';
let timer,
  version = 0;
function card(item) {
  const article = document.createElement("article");
  function add(tag, text, href) {
    const el = document.createElement(tag);
    el.textContent = text;
    if (href) el.href = href;
    article.append(el);
    return el;
  }
  add("small", item.niche);
  add("h3", item.name);
  add("span", [item.city, item.state, item.language].join(" · "));
  add("span", item.followers + " followers · " + item.collab);
  for (const key of ["instagram", "youtube"])
    if (item[key]?.startsWith("https://www." + key + ".com/"))
      add("a", key === "youtube" ? "YouTube" : "Instagram", item[key]);
  add(
    "a",
    "Request collaboration →",
    "/brands?interest=" +
      encodeURIComponent(
        "a collaboration with " +
          item.name +
          " " +
          (item.instagram || item.youtube),
      ) +
      "#apply",
  ).className = "btn";
  return article;
}
async function load(offset = 0) {
  const current = ++version;
  const params = new URLSearchParams(new FormData(form));
  params.set("offset", offset);
  if (!offset)
    results.innerHTML =
      '<div class="grid" aria-label="Loading creators">' +
      '<div class="skeleton"></div>'.repeat(3) +
      "</div>";
  const button = results.querySelector("button");
  if (button) button.disabled = true;
  try {
    const r = await fetch("/api/directory?" + params);
    if (!r.ok) throw Error();
    const { items, more, visible } = await r.json();
    if (current !== version) return;
    document.querySelector("#shortlist").hidden = !!visible;
    document.querySelector("#catalogue").hidden = !visible;
    if (!visible) {
      results.replaceChildren();
      return;
    }
    if (!items.length && !offset) {
      const filtered = filters.some(
        ([key]) => key !== "sort" && params.get(key),
      );
      results.innerHTML = filtered
        ? "<p>No creators match these filters.</p><button>Clear filters</button>"
        : '<p>No approved public profiles yet. Creators can apply for free and choose whether to be listed.</p><a class="btn" href="/creators">Join the creator network →</a>';
      if (filtered)
        results.querySelector("button").onclick = () => form.reset();
      return;
    }
    button?.remove();
    const grid = results.querySelector(".grid");
    if (!offset) grid.replaceChildren();
    grid.removeAttribute("aria-label");
    grid.append(...items.map(card));
    if (more) {
      const next = document.createElement("button");
      next.textContent = "Load more →";
      next.onclick = () => load(offset + items.length);
      results.append(next);
    }
  } catch {
    if (current === version) {
      results.innerHTML =
        "<p>Directory unavailable.</p><button>Try again</button>";
      results.querySelector("button").onclick = () => load();
    }
  }
}
form.onsubmit = (e) => {
  e.preventDefault();
  load();
};
form.oninput = form.onreset = () => {
  version++;
  clearTimeout(timer);
  timer = setTimeout(() => load(), 300);
};
load();
