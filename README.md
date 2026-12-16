# APE-JAK — Rekap Pajak Setda Kabupaten Mempawah

Static web app. No build step, no CDN: everything it needs is in this folder.

```
index.html                 page markup (unchanged UI)
manifest.json, sw.js       install-to-home-screen + offline cache
assets/css/                6 stylesheets, loaded in this order:
                           base → dashboard → enterprise → form → branding → tax-dashboard
assets/js/                 plain scripts, loaded in this order (shared global scope):
                           config → utils → tax → state → form → render → report → export → main
assets/vendor/xlsx-populate/   xlsx-populate 1.21.0 (MIT), used for Excel export
assets/templates/          template-reguler.xlsx, template-inaproc.xlsx
assets/img/, assets/icons/ logo + app icons
```

## Deploy (GitHub Pages)
Upload the whole folder contents to the repo root (keep the `assets/` structure), then open the site once
online — the service worker caches every file, so it works offline afterwards.

## Run locally
Excel export reads the templates with `fetch()`, which browsers block on `file://`.
Use any static server instead of double-clicking `index.html`, e.g.:

    python3 -m http.server 8080      # then open http://localhost:8080

## Notes
- Script order matters: files are classic scripts sharing one global scope, not ES modules.
- If you change any file, bump `CACHE_VERSION` in `sw.js` only if you want to purge old offline caches
  (the worker is network-first, so updates are picked up automatically when online).
