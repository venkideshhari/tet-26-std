# TNTET 2026 Paper II – Social Science (Interactive E-Book & Mock Portal)

Static GitHub Pages learning portal built directly from the verified TNTET 2026 handbook modules (`1,663` audited MCQs, `47` bilingual TA/EN study modules with `5` vector diagrams, `10` rapid-revision decks, timed `150`-MCQ CBT simulator, `6`-mock score tracker, and interactive `8`-column error log).

## Quick Deploy to GitHub Pages (`https://github.com/venkideshhari`)

### Method 1 — Browser Upload (Easiest, Zero CLI Auth Setup)
1. Sign in to `https://github.com/venkideshhari` in your browser and create a new repository (for example, `tntet-2026-study`).
2. Click **uploading an existing file** and drag all files/folders from this directory (`index.html`, `styles.css`, `app.js`, `.nojekyll`, `robots.txt`, `data/`, `scripts/`).
3. Open repository **Settings -> Pages -> Build and deployment -> Deploy from a branch**, pick `main` and folder `/ (root)`, and click **Save**.
4. Your live site opens at `https://venkideshhari.github.io/<repo-name>/`.

### Method 2 — Git Push (Repo-Local `venkideshhari` Identity Configured)
Inside this folder (`tntet-2026-paper2-web-ebook`):
```bash
git remote add origin https://venkideshhari@github.com/venkideshhari/<repo-name>.git
git push -u origin main
```

## Local Offline Use
Run in this folder:
```bash
python -m http.server 8080
```
Then open `http://localhost:8080` in Chrome or any browser.
