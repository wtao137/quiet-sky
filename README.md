# Quiet Sky — Nocturnal Focus Observatory (PWA v4)

A zero-dependency, responsive, installable Progressive Web App designed for calm, ultra-low-CPU deep focus alongside live global human presence.

## Highlights
- **Zero-CPU Layered Sky & Low-Power WebGL**: Static CSS sky dome, GPU-composited warm lit horizon, and a single-paint deep-field + astrolabe canvas eliminate full-screen per-frame redraws. Live stars, filaments, arrival trails, and companion resonance arcs render via a zero-GC `low-power` WebGL shader (with automatic Canvas 2D fallback).
- **No SSE Firehose**: Polls MediaWiki's lightweight CORS-enabled RecentChanges REST API instead of keeping a 50–150 msg/sec SSE stream open.
- **Seamless Horizon Drift**: Stars glide along gentle sidereal arcs and dissolve smoothly into the outer horizon margin instead of jumping across borders.
- **Living Human Presence**: Hover or tap any star for an on-demand Star Whisper showing what that light represents; tap empty sky for a soft starlight ripple; see golden resonance arcs when companions light their stars.
- **Fully Responsive Mobile Design**: Non-overflowing adaptive top HUD, native mobile bottom sheets for Source Switcher and Observatory Settings, touch-sized controls (`16px` inputs to prevent iOS auto-zoom), `100dvh` safe-area layout, and a 2-row responsive Observatory Log modal.
- **Upgraded Acoustic Soundscape**: Coprime loop buffers (4.1s brown / 4.7s pink), breathing altitude breeze, realistic bandpass noise-burst raindrops, D-Lydian harmonic chimes with stereo damped shimmer delay, and focus cues — suspending `AudioContext` (0% CPU) when muted.
- **Multi-PWA Same-Domain Ready**: Uses a dedicated manifest `"id": "quiet-sky-observatory"`, relative `"scope": "./"`, `"start_url": "./"`, subpath-isolated Service Worker fetch interception, and prefixed CacheStorage (`quiet-sky-shell-*`) so Quiet Sky installs as a completely independent PWA alongside other PWAs on the same domain under different slash paths.

## Deploying Under a Subpath (Alongside Another PWA on the Same Domain)
You can host this folder at any slash path (for example `https://yourdomain.com/quiet-sky/`):
1. Serve the folder with a trailing slash (e.g. `https://yourdomain.com/quiet-sky/`).
2. Quiet Sky registers its own Service Worker strictly scoped to `/quiet-sky/`, uses manifest `id: "quiet-sky-observatory"`, and only manages `quiet-sky-shell-*` caches and `quiet_sky_*` localStorage keys — leaving any sibling PWA at `/` or `/other-app/` untouched.

## Running Locally
```bash
cd quiet-sky-pwa-v4
python3 -m http.server 8080
```
Open `http://localhost:8080` in Chrome, Edge, or Safari to test and install.
