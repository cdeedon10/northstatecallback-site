# northstatecallback.com

Static one-page site for Northstate Callback (Redding, CA). No build step.

- `index.html` – home page (pricing buttons for Starter/Growth go to `agreement.html?plan=...`; Pro is call-only)
- `agreement.html` – client service agreement, then Stripe Payment Link (links in `STRIPE_LINKS` at the bottom)
- `privacy.html` – privacy policy
- `brand/` – logo files

Hosting: Netlify (project steady-haupia-558fce), deploys automatically from `main`. Publish directory: repository root, no build command.

Last deploy test: 2026-12-01 (after repo made public)
