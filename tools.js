const money = (v) =>
  v.toLocaleString("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  });
const tools = [
  [
    "engagement",
    "Instagram Engagement Rate Calculator",
    ["Followers", "Average likes", "Average comments"],
    "Add average likes and comments per post, divide by followers and multiply by 100. The bar fills at 100%.",
    ([followers, likes, comments]) => {
      const rate = ((likes + comments) / followers) * 100;
      return [
        rate.toFixed(2) + "% engagement",
        [["Average interactions", likes + comments]],
        [Math.min(rate, 100)],
      ];
    },
  ],
  [
    "budget",
    "Campaign Budget Planner",
    [
      "Total budget",
      "Agency fee",
      "Number of creators",
      "Product and shipping expenses",
      "Additional production expenses",
    ],
    "Enter total expenses in rupees. We split available funds equally, rounding down to the nearest paisa. The balance is what remains after allocation.",
    ([budget, fee, n, shipping, production]) => {
      const available =
        Math.round(budget * 100) -
        Math.round(fee * 100) -
        Math.round(shipping * 100) -
        Math.round(production * 100);
      const each = Math.max(0, Math.floor(available / n));
      return [
        money(each / 100) + " per creator",
        [
          ["Available creator budget", money(Math.max(0, available) / 100)],
          ["Agency", money(fee)],
          ["Products and shipping", money(shipping)],
          ["Production", money(production)],
          ["Creator allocation", money((each * n) / 100)],
          [
            available < 0 ? "Over budget by" : "Remaining budget",
            money(Math.abs(available - each * n) / 100),
          ],
        ],
        [(each * n) / 100, fee, shipping, production].map(
          (x) =>
            (100 * x) / Math.max(0.01, budget, fee + shipping + production),
        ),
      ];
    },
  ],
  [
    "cost",
    "Influencer Cost Calculator",
    [
      "Number of creators",
      "Cost per reel",
      "Number of reels",
      "Cost per story",
      "Number of stories",
      "Additional fees",
    ],
    "Use the same rates and number of posts per creator. Additional fees apply once to the campaign. Enter costs in rupees.",
    ([n, r, nr, s, ns, extra]) => {
      const reelPaise = n * Math.round(r * 100) * nr,
        storyPaise = n * Math.round(s * 100) * ns,
        totalPaise = reelPaise + storyPaise + Math.round(extra * 100);
      if (!Number.isSafeInteger(totalPaise))
        return [
          "Amount too large for a precise estimate. Reduce the rates or quantities.",
          [],
          [],
        ];
      const reels = reelPaise / 100,
        stories = storyPaise / 100,
        total = totalPaise / 100;
      return [
        money(total) + " estimated total",
        [
          [n * nr + " reels", money(reels)],
          [n * ns + " stories", money(stories)],
          ["Additional fees", money(extra)],
        ],
        [reels, stories, extra].map((x) => (total ? (100 * x) / total : 0)),
      ];
    },
  ],
];
for (const [id, title, labels, hint, calculate] of tools) {
  const form = document.createElement("form");
  form.id = id;
  form.className = "panel";
  form.innerHTML = `<div><h3>${title}</h3><p>${hint}</p><div class="fields">${labels
    .map((label) => {
      const count = /^Number|Followers|Average/.test(label);
      return `<label>${label}<input required type="number" min="${["Followers", "Number of creators"].includes(label) ? 1 : 0}" step="${count ? 1 : 0.01}" max="${label.startsWith("Number") ? 10000 : 1000000000}"></label>`;
    })
    .join(
      "",
    )}</div><div class="actions"><button class="btn">Calculate</button><button type="reset">Reset</button></div></div><div><output aria-live="polite">Your estimate will appear here.</output><button type="button" hidden>Copy result</button></div>`;
  document.querySelector("#tools").append(form);
  const output = form.querySelector("output"),
    copy = form.querySelector("[type=button]");
  form.oninput = form.onreset = () => {
    output.textContent = "Your estimate will appear here.";
    copy.hidden = true;
  };
  form.onsubmit = (e) => {
    e.preventDefault();
    const [total, lines, parts] = calculate(
      [...form.querySelectorAll("input")].map((el) => el.valueAsNumber),
    );
    output.innerHTML = `<strong>${total}</strong><div class="chart" aria-hidden="true">${parts.map((x) => '<span style="width:' + x + '%"></span>').join("")}</div>${lines.map(([k, v]) => "<p>" + k + " · " + v + "</p>").join("")}`;
    copy.hidden = false;
    copy.textContent = "Copy result";
    copy.onclick = async () => {
      try {
        await navigator.clipboard.writeText(output.innerText);
        copy.textContent = "Copied";
      } catch {
        copy.textContent = "Select the result to copy manually";
      }
    };
  };
}
if (location.hash)
  document.getElementById(location.hash.slice(1))?.scrollIntoView();
