# Quiet Sky — Nocturnal Deep Focus Observatory (PWA)

A zero-dependency, client-side Progressive Web App designed for open-ended, timeless deep focus illuminated by live global human presence.

## Included Files
- `index.html` — Application shell with PWA manifest, Apple touch icon, and theme-color metadata
- `styles.css` — Nocturnal glassmorphic UI, responsive layouts, and Observatory Log styling
- `app.js` — Starfield renderer (Optical PSF orbs + Celestial Pearl & Airy Halo), China-accessible multi-source Presence Engine, Dual-Engine PiP, pure Web Audio soundscape, and Observatory Log analytics
- `manifest.webmanifest` — W3C Web App Manifest with standard + maskable icons and app shortcuts
- `sw.js` — Service Worker for offline app-shell caching (passes cross-origin live streams directly to the network)
- `icons/` — High-resolution anti-aliased PNG icons (`192x192`, `512x512`, `maskable 512x512`, `180x180` Apple touch icon, `32x32` favicon) and scalable `icon.svg`

## Running & Installing as a PWA
Browsers require either **`http://localhost`** or **HTTPS** to register `sw.js` and enable PWA installation (opening `index.html` directly via `file://` will still run the starfield, but disables the Service Worker).

### Local Preview
```bash
cd quiet-sky-pwa
python3 -m http.server 8080
```
Then open `http://localhost:8080` in Chrome, Edge, Safari, or Arc and click **Install Quiet Sky** in the top-right bar or browser address bar.

### Static Hosting (HTTPS)
Upload the contents of `quiet-sky-pwa/` directly to **GitHub Pages**, **Cloudflare Pages**, **Netlify**, or **Vercel** — no build step required.

## Keyboard Shortcuts
- `Space` — Light or rest your Anchor Star (or click directly on the central star)
- `P` — Toggle Picture-in-Picture (Document PiP in Chromium, Canvas-to-Video fallback elsewhere)
- `M` — Toggle Web Audio soundscape
- `L` — Open Observatory Log (Daily / Weekly / Monthly / Yearly analytics & JSON/CSV export)
- `S` — Open Settings drawer
- `Esc` — Close open drawers or modals
