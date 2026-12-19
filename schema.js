export const niches =
  "Fashion|Beauty|Lifestyle|Technology|Gaming|Food|Travel|Fitness|Education|Finance|Entertainment|Photography|Automobile|Comedy|Regional content|Other".split(
    "|",
  );
export const ranges =
  "Under 1K|1K–10K|10K–50K|50K–100K|100K–500K|500K–1M|1M+".split("|");
export const types =
  "Paid collaboration|Barter collaboration|Affiliate marketing|Product gifting|UGC creation".split(
    "|",
  );
const name = ["name", "Full name"],
  email = ["email", "Email address", "email"],
  phone = ["phone", "Phone number", "tel", true],
  privacy = ["privacy", "I acknowledge the Privacy Policy", "checkbox"];
export const forms = {
  brand: [
    [
      "Business information",
      name,
      ["brand", "Brand name"],
      ["email", "Business email", "email"],
      phone,
      ["website", "Website or Instagram URL", "url"],
      ["category", "Business category"],
    ],
    [
      "Campaign information",
      [
        "objective",
        "Campaign objective",
        "Brand awareness|Product promotion|Website traffic|Lead generation|Sales|UGC production|Other".split(
          "|",
        ),
      ],
      ["audience", "Target audience"],
      [
        "platform",
        "Preferred platform",
        ["Instagram", "YouTube", "Facebook", "Multiple platforms"],
      ],
      ["niche", "Preferred creator category", niches],
      ["location", "Target location"],
      ["language", "Preferred language"],
      ["count", "Number of creators", "number"],
      ["timeline", "Campaign timeline"],
    ],
    [
      "Budget and details",
      [
        "budget",
        "Campaign budget",
        "Under ₹5,000|₹5,000 – ₹10,000|₹10,000 – ₹25,000|₹25,000 – ₹50,000|₹50,000 – ₹1,00,000|Above ₹1,00,000|Need guidance".split(
          "|",
        ),
      ],
      ["details", "Additional campaign requirements", "textarea", true],
      privacy,
    ],
  ],
  creator: [
    [
      "About you",
      name,
      email,
      phone,
      ["city", "City"],
      ["state", "State"],
      ["language", "Primary language"],
    ],
    [
      "Your channels",
      ["instagram", "Instagram profile URL", "url", true],
      ["youtube", "YouTube channel URL", "url", true],
      ["links", "Other social links", "textarea", true],
      ["niche", "Primary content niche", niches],
      ["secondary", "Secondary niche", niches, true],
      ["followers", "Follower range", ranges],
      ["views", "Average views", "number"],
      ["likes", "Average likes", "number"],
      ["comments", "Average comments", "number"],
    ],
    [
      "Collaborations",
      ["collab", "Preferred collaboration type", types],
      ["rate", "Expected commercial rate (₹)", "number", true],
      ["portfolio", "Portfolio or media kit URL", "url", true],
      ["intro", "Short introduction", "textarea"],
      privacy,
      [
        "publish",
        "After approval, list my name, location, language, niche, follower range, collaboration preference and public Instagram or YouTube links in the directory.",
        "checkbox",
        true,
      ],
    ],
  ],
  contact: [
    [
      "Send a message",
      name,
      email,
      [
        "type",
        "Enquiry type",
        ["Campaign", "Creator network", "Partnership", "Privacy", "Other"],
      ],
      ["subject", "Subject"],
      ["message", "Message", "textarea"],
      privacy,
    ],
  ],
};
export function validate(kind, raw, steps = forms[kind]) {
  const data = {};
  for (const [, ...fields] of steps)
    for (const [key, label, type, optional] of fields) {
      const fail = () => {
        throw new Error("Check " + label + ".");
      };
      if (type === "checkbox") {
        if (!optional && raw[key] !== true) fail();
        data[key] = raw[key] === true;
        continue;
      }
      if (typeof raw[key] !== "string" && !(optional && raw[key] == null))
        fail();
      let value = (raw[key] || "").trim();
      if (!value && optional) {
        data[key] = "";
        continue;
      }
      if (
        !value ||
        value.length > (type === "textarea" ? 2000 : 180) ||
        /[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(value)
      )
        fail();
      if (Array.isArray(type) && !type.includes(value)) fail();
      if (type === "email") {
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) fail();
        value = value.toLowerCase();
      }
      if (
        type === "tel" &&
        (!/^\+?[\d ()-]+$/.test(value) ||
          !/^\d{7,15}$/.test(value.replace(/\D/g, "")))
      )
        fail();
      if (
        type === "number" &&
        (!/^\d{1,10}$/.test(value) || (key === "count" && Number(value) < 1))
      )
        fail();
      if (type === "url") {
        let url;
        try {
          url = new URL(value);
        } catch {
          fail();
        }
        if (
          !["https:", "http:"].includes(url.protocol) ||
          url.username ||
          url.password ||
          !url.hostname.includes(".")
        )
          fail();
        if (["instagram", "youtube"].includes(key)) {
          if (
            ![
              key + ".com",
              "www." + key + ".com",
              "m." + key + ".com",
            ].includes(url.hostname)
          )
            fail();
          const path = url.pathname.replace(/\/$/, "");
          if (
            key === "instagram"
              ? !/^\/[\w.]{1,30}$/.test(path)
              : !/^\/(?:@|channel\/|c\/|user\/)[^/]+$/.test(path)
          )
            fail();
          value = "https://www." + key + ".com" + path;
        }
      }
      data[key] = value;
    }
  if ("instagram" in data && !data.instagram && !data.youtube)
    throw Error(
      "Provide at least one Instagram profile or YouTube channel URL.",
    );
  return data;
}
