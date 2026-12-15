# Owner TODO — Hearth and Trail

Action items for project setup, CurseForge publishing, and upcoming operations.

---

## Auto-Publishing Future Releases to CurseForge

Automated publishing workflow: [`.github/workflows/release-curseforge.yml`](../.github/workflows/release-curseforge.yml)

- [x] Wire approved CurseForge Project ID `1877080` into [`addon/HearthAndTrail/HearthAndTrail.toc`](../addon/HearthAndTrail/HearthAndTrail.toc) and set GitHub Actions variable `CURSEFORGE_PROJECT_ID=1877080`.
- [ ] Generate a CurseForge API Token in your CurseForge Account Settings → **API Tokens**.
- [ ] Save the token as GitHub repository secret **`CF_API_KEY`**:
  ```powershell
  gh secret set CF_API_KEY
  ```
  *(Or add it under GitHub Repo **Settings → Secrets and variables → Actions → Secrets**.)*
- [ ] Test/trigger **Publish Addon to CurseForge** on the next `v*` tag push (e.g. `git tag v0.3.1 && git push origin v0.3.1`) or manually via GitHub Actions `workflow_dispatch`.
- [ ] *(Optional)* Paste your live CurseForge project URL so we can add **"Install via CurseForge"** buttons on `/sync`, `/settings`, and public Chronicles.
