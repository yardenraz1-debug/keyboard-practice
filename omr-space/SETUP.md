# Setting up the sheet-music scanner (once, free)

The scanner reads photos of sheet music into notes. It runs on a free Hugging Face "Space"
(Vercel can't run it). About 10 minutes, no credit card.

## 1. Create the Space
1. Sign up at https://huggingface.co (free).
2. Top right: your picture → **New Space**.
3. Space name: `sheet-music-scanner` · License: **agpl-3.0** · SDK: **Docker** → **Blank** ·
   Hardware: **CPU basic (free)** · Visibility: **Public**. Click **Create Space**.

## 2. Upload the three files
1. In the Space: **Files** → **+ Add file** → **Upload files**.
2. Upload `Dockerfile`, `app.py` and `README.md` from this folder (`omr-space/`). Replace the existing README.
3. **Commit changes to main**.
4. The Space builds for about 5-10 minutes (Building → Running).
5. Check: open `https://YOUR-USERNAME-sheet-music-scanner.hf.space/` - it should show `{"ok":true,...}`.
   (The address is also under ⋮ → **Embed this Space** → Direct URL.)

## 3. Tell the app where it is
1. Vercel → the keyboard-practice project → **Settings** → **Environment Variables**.
2. Add `OMR_URL` = the address from step 2.5 (no slash at the end).
3. **Deployments** → ⋮ on the latest → **Redeploy**.
4. `/api/health` should show `OMR_URL: מוגדר`.

## Notes
- A free Space goes to sleep after a while without use. The first scan after that wakes it (a minute or two);
  the app waits and shows "מעיר את הסורק".
- Each page takes about half a minute to a minute. Pages are read one after another.
- Photos are processed and deleted; results are kept 30 minutes for the app to collect.
