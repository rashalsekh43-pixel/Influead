# INFLUEAD

Static HTML, CSS, ES modules and Cloudflare Pages Functions for https://influead.pages.dev/. Pages publishes the repository root from main with an empty build command. Every push to main can go live. Do not store secrets, exports, private files or application data in this public repository.

## Editing

- Edit page content in the corresponding HTML, shared navigation and footer in script.js, services, concepts and FAQ in home.js and design tokens in style.css.
- In config.js set quoteOnly to true to replace all package prices with Request a quote. The WhatsApp link stays hidden until whatsapp contains the business number in international digits without punctuation. No checkout or payment collection.
- schema.js defines form steps, enumerations and validation shared by the browser and server. Editing fields may require corresponding changes to the SQL view and privacy notice.
- The original wordmark and cloud background are retained. The generated editorial illustrations represent fictional scenarios. Inter and IBM Plex Mono are bundled with their licences.

## Operations

Production uses D1 database influead bound as DB. Apply migrations/001.sql once in D1 before enabling forms. Pages production variables are TURNSTILE_SITEKEY (public) and TURNSTILE_SECRET (encrypted). The managed widget covers influead.pages.dev. The production handler requires this exact hostname and the action brand, creator or contact. Preview environments must stay separate from production data.

Open Cloudflare D1 Studio for influead. Enquiries are stored here only. There are no email notifications. For an inbox view run

~~~sql
SELECT id, kind, created_at, approved FROM submissions ORDER BY created_at DESC LIMIT 100;
~~~

Inspect the data JSON for the chosen row privately. Review profile ownership, names, links, consent and suitability before approving. For public listings replace the placeholder with the exact application ID.

~~~sql
UPDATE submissions SET approved=1 WHERE id='APPLICATION_ID' AND kind='creator' AND json_extract(data,'$.publish')=1;
~~~

To unlist, set approved=0 for the chosen row. On withdrawal also update the stored publish preference to false. Verify deletion requests privately and remove the record if no longer needed. The directory view exposes only selected fields and requires both approval and opt-in.

## Local checks

For a static preview serve the root with an HTTP server supporting extensionless HTML. For function tests use a local D1-compatible database with the migration applied and mocked Siteverify responses. Do not use production keys locally. To smoke-test, verify invalid entries stay on their step, back preserves values, a failed write never shows a reference, and duplicate email or social URLs are rejected. Test directory inclusion with both consent and approval on and off. Check the calculators using 1,000 followers, 45 likes and 5 comments for 5% engagement.
