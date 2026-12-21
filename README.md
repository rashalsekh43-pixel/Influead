# INFLUEAD

HTML, CSS, ES modules and Cloudflare Pages Functions. The existing GitHub integration for rashalsekh43-pixel/Influead serves the repository root with no build command. No production npm install or Wrangler configuration is required. Only /api/* invokes Functions. The root is public, including documentation. Never put private exports, keys or unapproved media here.

## Release after approval only

1. Review the pull request. Cloudflare can build the feature branch as a preview. It must have neither production credentials nor production D1. Production runs at https://influead.pages.dev/ from main. Keep the root, build settings and existing variables unchanged.
2. In Cloudflare Dashboard → Workers & Pages → influead → Settings, verify production D1 binding **DB** points to **influead**, ID **0e94c98e-9348-41c1-8ff4-f0875d8dbe91**. Check the existing encrypted TURNSTILE_SECRET and public TURNSTILE_SITEKEY. The widget must allow influead.pages.dev. One widget covers brand, creator, contact and consultation actions. The server compares both hostname and action. Do not use production keys in a preview.
3. After release approval, check D1 Time Travel availability and run the following in the existing database's D1 Studio console. Record only the grouped counts privately. Confirm submissions and directory exist. Copy and run the SQL from [002](migrations/002.sql) in order. If the console accepts one statement at a time, run each through its semicolon. Run the checks again. Counts of existing rows should be unchanged except for genuine incoming traffic. Do not run 001 on production. It is the baseline for an empty local database.

~~~sql
SELECT name FROM sqlite_master WHERE type IN ('table','view');
SELECT kind, COUNT(*) FROM submissions GROUP BY kind;
SELECT COUNT(*) FROM directory;
~~~

After 002 check the gate and empty consultation inbox.

~~~sql
SELECT mode, visible FROM directory_gate;
SELECT COUNT(*) FROM consultations;
~~~

4. Set up the single staff account. Run this Node command in a private terminal on a trusted computer. Save the generated password in a password manager. In Pages → influead → Settings → Variables and Secrets → Production add **ADMIN_HASH** as an encrypted secret containing only the salt and hash printed after ADMIN_HASH. Never put the password, hash or terminal output in GitHub, chat or frontend configuration.

~~~sh
node --input-type=module -e 'import {randomBytes,pbkdf2Sync} from "node:crypto";const password=randomBytes(32).toString("base64url"),salt=randomBytes(16).toString("hex");console.log("Password",password);console.log("ADMIN_HASH",salt+":"+pbkdf2Sync(password,salt,100000,32,"sha256").toString("hex"))'
~~~

Use the generated high-entropy password. The server uses salted PBKDF2-HMAC-SHA256 with 100,000 iterations. Replacing ADMIN_HASH and redeploying invalidates prior session tokens. Access fails closed if it is absent.

5. Only upon approval, merge to main. The existing GitHub workflow deploys automatically. Verify the commit under Deployments. Without sending test enquiries, check the following from a terminal and sign in at /admin privately. Verify the actual agency inbox, directory setting and draft controls. Check logout. Do not test submissions against real records.

~~~sh
curl -fsS https://influead.pages.dev/api/directory?visibility=1
curl -fsS https://influead.pages.dev/api/studies
curl -fsS https://influead.pages.dev/api/submit
curl -i https://influead.pages.dev/api/admin
~~~

Expect visibility metadata, published studies, a public widget key and an unauthenticated 401 respectively. If rollback is required use the preceding Pages deployment and leave the additive schema in place. The older directory endpoint lacks the five-profile gate, so check public visibility before rollback.

## Operations

- /admin provides a private inbox with 20 records per page and a CSV export of the displayed page. Treat exports as private. Open as text when importing to spreadsheets. Remove unnecessary copies. No emails or scheduling notifications are sent. Use influead@outlook.com to confirm arrangements directly.
- Consultations are requests in India time, UTC+05:30. They start as New. Select Contacted, Scheduled, Completed or Cancelled after taking the corresponding action. A preferred time is not a reserved slot. Requests from one email for the same time are deduplicated unless cancelled.
- Review applications in Creators. Check ownership, accuracy and public suitability before approval. The Approved directory tab works even when the listing is hidden. Auto requires at least five approved, consenting applications. Hidden always suppresses public listing. Unlist preserves permission. Record withdrawal clears consent and approval after a verified request. For deletion requests, verify identity and remove the specific row in D1 according to retention obligations. Do not include private information in public fields.
- Campaigns manages real case studies. Add or edit text and HTTPS video links, and reference existing local images under /assets/ such as /assets/campaigns/photo.webp. Add approved WebP, AVIF, JPEG or PNG files through GitHub first. This repository is public even when the case study is a draft. No private uploads. Publish only with client approval. Clear the checkbox to unpublish. The homepage displays the newest 20 published studies ahead of the three illustrative concepts. Blank testimonials are omitted.
- config.js controls quoteOnly, service packages, optional wordmark, verifiedLinkedIn (verified https://www.linkedin.com/in/ profile), founderPhoto (approved local /assets/ path), and whatsapp (international digits only, blank by default). Keep RS until an authentic image is available. Hero and filmmaker imagery are illustrative. Font licences are under assets.
- schema.js holds shared validation. POST /api/submit handles four form kinds. GET /api/directory projects only approved, public fields. Public endpoints use no-store responses for dynamic data. No service worker, third-party analytics or tracking cookies. Staff cookies are essential, Secure, HttpOnly, SameSite Strict and last one hour. Session digests are stored in D1. Expired sessions are removed on login. Origin and custom request headers protect staff writes. Fixed ten-minute windows allow 5 sign-in attempts and 20 validated form attempts per network address. Expired hashed counters are cleaned on new activity.
- Remain on Cloudflare Free. Watch D1 and Workers usage in the dashboard. Traffic above free allowances can interrupt service. The public email remains available as a fallback. No automatic upgrades or paid integrations.

## Local QA

Use Node 24 and installed Chromium. Install development tools in a clean parent directory outside the public site. Commands below assume the checkout is named Influead. These packages are only for testing.

~~~sh
cd ..
npm install --no-save miniflare@5.20261216.0 playwright-core@1.66.1
cd Influead
CHROME_PATH=/usr/bin/chromium node tests/qa.mjs
~~~

The suite runs the actual handlers against temporary Miniflare D1, applies both migrations, checks migration replay, uses synthetic local records, simulates Siteverify and intercepts browser requests. It checks forms, failures, access controls, directory visibility, campaign publication, consultations, calculators and keyboard paths. It does not use production data. Run in an isolated test environment. No production credentials are required.

For manual review use Pages preview for static pages. Preview forms intentionally cannot verify the production hostname. Use isolated tests for writes. Pages has no wrangler.toml or wrangler.jsonc because configuration lives in the existing Pages project. Do not add a second database or change the GitHub build command.

## Fixed-price orders

- Production Pages uses a second D1 binding PAY_DB to the existing influead-pay database (911b6fc6-5710-4931-946e-2a1937961c4a). DB remains the agency database. Run migrations/pay-001.sql only on influead-pay after confirming the existing bills table. The original Worker owns bills. Follow the BharatPe rollout below. Never copy payment credentials into the repository.
- Only Launch (299900 paise) and Growth (799900 paise) are sold. Price changes require updating payments.js, the display configuration and the database constraint with a reviewed migration that preserves historical invoices. Set quoteOnly to disable new orders.
- POST /api/order verifies the checkout Turnstile action, validates the fields and price, and creates the customer order and payment request in a single batch. The same email or mobile and package cannot create a second pending bill or repeat a purchase within 24 hours of a verified payment. Matching retries from the original browser return to the order. For lost cookies or changed details, verify the buyer privately and reconcile the original bill before any further payment.
- Influead Pay keeps its legacy checkout. The historical tests/worker-patch.mjs has already been applied. Use tests/merchant-worker.mjs for this release. Package customers return to /checkout?order=UUID. The public Worker exposes no customer contact details or bank reference. Private receipt access requires the purchasing browser's secure 30-day cookie. The A4 PDF is generated locally after confirmation. No email is sent. This is a commercial invoice without invented tax or registration details.
- Use Payments in /admin or View payments in Android v1.1. Independently match the order, payer, full amount and settled credit in the receiving bank statement. Enter the actual amount in rupees, credit time in India and the bank's 12-digit reference. Verify once. A screenshot, return URL or customer claim is insufficient. Never confirm a pending transfer, partial payment or unmatched deposit. Use the Worker owner interface to confirm standalone bills only. Package approvals require Pages admin authentication.
- No bank feed or automatic settlement is available. Duplicate recording is blocked by the shared unique bank reference and pending-only update. External UPI apps can still send multiple transfers. Reconcile exceptions manually.
- Run node tests/payments.mjs with the local QA dependencies. Optionally set LOCAL_WORKER to a file URL for a local copy of the patched Worker module and PDF_OUTPUT to a temporary path outside the public tree. Tests intercept all browser traffic and use temporary D1, simulated Siteverify and synthetic records only.

## BharatPe Business rollout

1. Check RASHAL SEKH and `BHARATPE2U0E0Z6D2C15481@unitype` in your BharatPe account. The intent uses the supplied name BharatPe Merchant and INR. Before rollout, decode the original merchant QR offline and verify its recipient and any amount constraints. Add the unchanged PNG at `assets/bharatpe.png` and set Pages variable `MERCHANT_QR_READY=true` only after verification. Until then the package QR stays hidden. Never regenerate a signed QR. The standalone Worker still offers its existing dynamically generated bill QR, which is separate from the original merchant QR.
2. Record the existing Pages and Worker versions and back up influead-pay. Keep DB, PAY_DB, TURNSTILE_SITEKEY, TURNSTILE_SECRET and ADMIN_HASH on Pages. Keep the Worker's own DB binding to influead-pay and its separate ADMIN_HASH. No R2 binding is needed. Run migrations/pay-002.sql once in the influead-pay D1 console after pay-001.sql. This adds an event table and index. Do not reinitialise bills or customer tables.
3. Prepare both deployments before switching traffic. Download the current package-aware influead-pay Worker module outside the public directory. Run `node tests/merchant-worker.mjs /private/current.mjs /private/merchant.mjs` from the repository. Review the diff and run the tests below. The script fails on changed anchors. Upload the resulting ES module to the same Worker, preserving bindings, routes and compatibility settings. Retire obsolete personal UPI and PAYEE variables after switching. The patched Worker reads its public payee from the build. Keep its existing owner key private.
4. Deploy Pages from this branch after migration and coordinate the Worker switch in the same maintenance window. Production order creation requires influead.pages.dev and Turnstile for that hostname. Confirm both Buy Now links, merchant identity, APK handoff and admin login without authorising a transfer. Old package links require the purchasing browser. If a problem arises, pause sales with quoteOnly and keep the event history intact. Do not restore a personal payee or an older confirmation endpoint while taking orders.

### Payment operations

Open /admin#payments. Search by name, order or UTR and filter by order date in India. Revenue is all-time verified package revenue excluding refunds. CSV exports the displayed page. Review a bank statement independently before approval. Rejection requires a customer-visible reason. Customers can correct a rejected claim with a different unused reference. Investigate disputed references privately. Expire only unpaid orders. Record a refund only after the bank completes it. These actions never initiate transfers. The history records session pseudonyms for the shared admin login. Refresh pauses while reviewing expanded records.

Screenshots are optional, re-encoded from PNG/JPEG (5 MB input) to JPEG up to 375 KB and stored in private D1. Monitor free storage and establish a retention policy. Customer access requires the original HttpOnly cookie. Save the PDF promptly. After cookie loss or expiry, reconcile identity privately before providing records.

A merchant VPA alone does not establish webhook access. No account-specific API entitlement was available to verify. Keep manual verification until BharatPe supplies written eligibility, official credentials and signed notification specifications. Bank, app, device and merchant controls may still reject an intent or amount. Never split or retry an uncertain debit.

### Local checks

Use Node 24 with miniflare 4 and playwright-core installed outside the published directory. Set CHROME_PATH if Chromium is elsewhere. Run `LOCAL_WORKER=file:///private/merchant.mjs PDF_OUTPUT=/private/test.pdf node tests/payments.mjs`. Omit LOCAL_WORKER for Pages-only coverage. Worker bill simulations exercise ₹1,999, ₹2,500, ₹5,000 and ₹10,000. Package orders reject all four as price overrides.
