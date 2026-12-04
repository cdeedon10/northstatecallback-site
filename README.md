# solveonsystems.com (formerly northstatecallback.com)

Static one-page site for Solveon Systems (Redding, CA). No build step.

- `index.html` – home page (pricing buttons for Starter/Growth go to `agreement.html?plan=...`; Pro is call-only)
- `agreement.html` – client service agreement, then Stripe Payment Link (links in `STRIPE_LINKS` at the bottom)
- `privacy.html` – privacy policy
- `welcome.html` – where Stripe sends clients after paying (`?plan=starter|growth`). Step 1 embeds the GoHighLevel "Setup Call" calendar (hours and reminders are set in GoHighLevel). Step 2 is the `setup-info` Netlify form (form detection must be on).
- `brand/` – logo files

Hosting: Netlify (project steady-haupia-558fce), deploys automatically from `main`. Publish directory: repository root, no build command.

Last deploy test: 2026-12-01 (after repo made public)

## New clients copied into GHL

`netlify/functions/submission-created.mjs` runs each time the welcome page setup form ("setup-info") is sent. It adds the client as a contact in the Solveon Systems GHL sub-account, with tags and a note holding all their answers.
It needs the Netlify secret `GHL_TOKEN` (a GHL Private Integration key with View/Edit Contacts). The key is never stored in this repo. After changing the key, publish the site again so Netlify picks it up.
