# Setting up the sheet-music scanner (once, free)

Photos of sheet music are read into notes by [homr](https://github.com/liebharc/homr) (AGPL-3.0), run by a
GitHub Actions job in this repo (`.github/workflows/scan.yml` → `scanner/scan_job.py`). Free: a private repo
gets 2,000 Actions minutes a month and a scan takes about 2-3. No credit card.

How it works: the phone uploads the pages to the private Supabase bucket `scans`; the app starts the job;
the job reads the pages, writes its progress and the MusicXML to the `scans` table, and deletes the photos;
the app turns the result into a score and opens the player.

## 1. Database
Run the whole `supabase/schema.sql` again in Supabase (SQL Editor). It adds the `scans` table and bucket.

## 2. Let the job read and write Supabase
GitHub → the `keyboard-practice` repo → **Settings** → **Secrets and variables** → **Actions** →
**New repository secret**, twice:
- `SUPABASE_URL` - the same value as in Vercel
- `SUPABASE_SECRET_KEY` - the same value as in Vercel

## 3. Let the app start the job
1. GitHub → your picture → **Settings** → **Developer settings** → **Personal access tokens** →
   **Fine-grained tokens** → **Generate new token**.
2. Name: `keyboard-practice scanner` · Expiration: 1 year · Repository access: **Only select repositories** →
   `keyboard-practice` · Permissions → Repository permissions → **Actions: Read and write**.
3. **Generate token** and copy it.
4. Vercel → the project → **Settings** → **Environment Variables** → add `GH_SCAN_TOKEN` = the token.
5. **Deployments** → ⋮ → **Redeploy**. `/api/health` should show `GH_SCAN_TOKEN: מוגדר` and the `scans` table.

## Notes
- The very first scan also installs homr (about 3-4 extra minutes); later scans reuse it.
- You can watch scans under the repo's **Actions** tab (each scan is a run called "scan").
- When the token expires, scans say the token isn't valid: make a new one and replace `GH_SCAN_TOKEN`.
- Optional: `GH_REPO` (default `yardenraz1-debug/keyboard-practice`) and `GH_REF` (default `main`).
