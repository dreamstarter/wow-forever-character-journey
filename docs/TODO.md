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
