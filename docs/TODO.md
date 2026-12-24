# Owner TODO — Hearth and Trail

Action items for project setup, CurseForge publishing, and upcoming operations.

---

## Auto-Publishing Future Releases to CurseForge — ✅ Active

Automated publishing workflow: [`.github/workflows/release-curseforge.yml`](../.github/workflows/release-curseforge.yml)

- [x] Wire approved CurseForge Project ID `1877080` into [`addon/HearthAndTrail/HearthAndTrail.toc`](../addon/HearthAndTrail/HearthAndTrail.toc) and set GitHub Actions variable `CURSEFORGE_PROJECT_ID=1877080`.
- [x] Generate a CurseForge API Token in your CurseForge Account Settings → **API Tokens**.
- [x] Save the token as GitHub repository secret **`CF_API_KEY`**:

  ```powershell
  gh secret set CF_API_KEY
  ```

  *(Or add it under GitHub Repo **Settings → Secrets and variables → Actions → Secrets**.)*
- [x] Test/trigger **Publish Addon to CurseForge** on the next `v*` tag push (verified live on `v0.9.0` -> `HearthAndTrail-v0.9.0-forever.zip` uploaded to CurseForge project `1877080`).
- [x] Wired live CurseForge URL (`https://www.curseforge.com/wow/addons/hearth-and-trail`) into **"Install via CurseForge"** buttons across `/sync`, `/settings`, public Chronicles, home showcase, and footer.

---

## Enable Google & Discord OAuth in Supabase Dashboard (SSO Login) — ✅ Complete

- [x] **Battle.net SSO** (`/api/auth/battlenet/login`) active using `BNET_CLIENT_ID`, `BNET_CLIENT_SECRET`, and `BNET_REDIRECT_URI` (automatically links existing Battle.net-connected profiles and discovers characters).
- [x] **Supabase Auth URL Configuration:** Site URL (`https://hearth-and-trail.vercel.app`) + Redirect URLs (`https://hearth-and-trail.vercel.app/auth/callback`, `http://localhost:3000/auth/callback`).
- [x] **Discord OAuth:** Configured redirect `https://elhwwousgjiuitrmanbv.supabase.co/auth/v1/callback` in Discord Developer Portal and enabled in Supabase (`external.discord = true`).
- [x] **Google OAuth:** Configured Web OAuth Client + Branding + Published Audience (`External`) in Google Auth Platform (`https://elhwwousgjiuitrmanbv.supabase.co/auth/v1/callback`) and enabled in Supabase (`external.google = true`).

---

## Configure Stripe Checkout & Webhooks (Phase 2 Monetization) — ✅ Complete

Required to activate live/test payments on `/pricing` and `/c/[region]/[slug]/poster` (see [`apps/web/src/app/api/billing/checkout/route.ts`](../apps/web/src/app/api/billing/checkout/route.ts) and [`webhook/route.ts`](../apps/web/src/app/api/billing/webhook/route.ts)).

- [x] **Create Stripe Products & Prices** in the Stripe Dashboard:
  - **Hearth and Trail — Solo Pro:** `$5 / month` recurring subscription (copy its `price_...` ID).
  - **Journey Poster Keepsake:** `$12` one-time payment (copy its `price_...` ID).
- [x] **Add Environment Variables** to both `apps/web/.env.local` and Vercel Project Environment Variables:
  - `STRIPE_SECRET_KEY` (`sk_test_...` for testing, `sk_live_...` for production)
  - `STRIPE_WEBHOOK_SECRET` (`whsec_...`)
  - `STRIPE_SOLO_PRO_PRICE_ID`
  - `STRIPE_KEEPSAKE_POSTER_PRICE_ID`
  - `STRIPE_GUILD_MUSEUM_PRICE_ID` (`$12 / month` recurring Guild Museum Plan)
  - `NEXT_PUBLIC_APP_URL` (`https://hearth-and-trail.vercel.app` in production, `http://localhost:3000` locally)
- [x] **Configure Stripe Webhook Endpoint** pointing to `https://hearth-and-trail.vercel.app/api/billing/webhook` subscribed to:
  - `checkout.session.completed`
  - `customer.subscription.updated`
  - `customer.subscription.deleted`
- [x] **Enable Stripe Customer Billing Portal** in Stripe Dashboard (**Settings → Billing → Customer portal**) so Solo Pro subscribers can manage or cancel plans via `/api/billing/portal`.
- [x] **Verify End-to-End in Stripe Test Mode:**
  ```powershell
  stripe listen --forward-to localhost:3000/api/billing/webhook
  ```
  Test both a **Solo Pro** subscription checkout (confirming custom theme unlock + >20 screenshot cap lift) and a one-time **Journey Poster** checkout (confirming unwatermarked HD PNG download unlock).
