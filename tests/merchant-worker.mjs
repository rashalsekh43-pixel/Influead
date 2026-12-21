// Apply offline to the current package-aware Worker. Never copy bindings or secrets.
import { readFileSync, writeFileSync } from "node:fs";
import { merchant } from "../payments.js";
const [, , input, output] = process.argv;
const source = readFileSync(input, "utf8");
const first = source.indexOf("\n");
const assets = JSON.parse(
  source.slice("const assets=".length, first).trim().replace(/;$/, ""),
);
function change(text, before, after) {
  if (text.split(before).length !== 2)
    throw Error("Unexpected Worker revision at " + before);
  return text.replace(before, () => after);
}
let app = assets["/app.js"],
  server = source.slice(first);
app = change(app, "if(b.packageOrder && b.paid)", "if(b.packageOrder)");
app = change(
  app,
  "if(!b.paid){",
  `if(b.packageOrder){
 const link=document.createElement('a')
 link.href='https://influead.pages.dev/admin#payments'
 link.textContent='Review in Payments'
 row.append(link)
 }else if(!b.paid){`,
);
app = change(
  app,
  "$('strong').textContent=b.name",
  "$('strong').textContent='RASHAL SEKH · BharatPe Business'",
);
app = change(
  app,
  "$('a').href=uri",
  `$('a').href=uri
 const copy=document.createElement('button')
 copy.textContent='Copy UPI ID'
 copy.onclick=async()=>{try{await navigator.clipboard.writeText(b.upi);copy.textContent='UPI ID copied'}catch{prompt('Copy UPI ID',b.upi)}}
 box.append(copy)`,
);
// Keep the amount-specific bill QR available and distinguish the static merchant QR.
app = change(app, "Scan with a UPI app", "Scan to pay the bill amount");
app = change(
  app,
  "box.append(copy)",
  `box.append(copy)
 const details=document.createElement('details')
 const summary=document.createElement('summary')
 summary.textContent='Original BharatPe QR · enter '+money(b.amount)+' after scanning'
 const image=document.createElement('img')
 image.src='https://influead.pages.dev/assets/bharatpe.jpg'
 image.alt='Open original BharatPe QR full size'
 image.width=260
 const full=document.createElement('a')
 full.href=image.src
 full.target='_blank'
 full.rel='noopener noreferrer'
 full.append(image)
 details.append(summary,full)
 box.append(details)`,
);
server = change(
  server,
  "default-src 'self'; object-src",
  "default-src 'self'; img-src 'self' https://influead.pages.dev; object-src",
);
server = change(
  server,
  "const {UPI, PAYEE, ADMIN_HASH}=env",
  `const {ADMIN_HASH}=env
 const UPI='${merchant}',PAYEE='BharatPe Merchant'`,
);
server = change(
  server,
  "SELECT * FROM bills ORDER BY",
  "SELECT *,EXISTS(SELECT 1 FROM package_orders WHERE package_orders.id=bills.id) AS packageOrder FROM bills ORDER BY",
);
server = change(
  server,
  "AND paid IS NULL').bind(Date.now(),body.ref,id)",
  "AND paid IS NULL AND NOT EXISTS(SELECT 1 FROM package_orders WHERE package_orders.id=bills.id) AND NOT EXISTS(SELECT 1 FROM payment_events WHERE claim=?)').bind(Date.now(),body.ref,id,body.ref)",
);
assets["/app.js"] = app;
writeFileSync(output, "const assets=" + JSON.stringify(assets) + ";" + server, {
  flag: "wx",
  mode: 0o600,
});
