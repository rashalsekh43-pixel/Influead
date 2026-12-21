import { packages, quoteOnly } from "./config.js";
export const plans = Object.freeze({ Launch: 299900, Growth: 799900 });
export const money = (amount) => "₹" + (amount / 100).toLocaleString("en-IN");
export function purchasable(plan) {
  return (
    !quoteOnly &&
    typeof plan === "string" &&
    Object.hasOwn(plans, plan) &&
    packages.some(
      ([name, price]) => name === plan && price === money(plans[plan]),
    )
  );
}
export const paySite = "https://influead-pay.rashalsekh43.workers.dev";
export const ist = (ms) =>
  new Date(ms).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  }) + " IST";
export function customer(input) {
  const result = {};
  for (const key of ["name", "brand", "email", "phone"]) {
    const value = input?.[key];
    if (
      typeof value !== "string" ||
      !value.trim() ||
      value.length > (key === "email" ? 180 : 80) ||
      /[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/.test(value)
    )
      return null;
    result[key] = value.trim();
  }
  result.email = result.email.toLowerCase();
  if (
    !/^[^\s@<>]+@(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/i.test(
      result.email,
    ) ||
    result.email.includes("..")
  )
    return null;
  const phone = result.phone.replace(/[ ()-]/g, "");
  if (!/^(?:\+?91|0)?[6-9]\d{9}$/.test(phone)) return null;
  result.phone = "+91" + phone.slice(-10);
  return result;
}

export const merchant = "BHARATPE2U0E0Z6D2C15481@unitype";
export function intent(amount, id) {
  return (
    "upi://pay?pa=" +
    encodeURIComponent(merchant) +
    "&pn=BharatPe%20Merchant&am=" +
    (amount / 100).toFixed(2) +
    "&cu=INR&tn=" +
    encodeURIComponent("Influead " + id)
  );
}
