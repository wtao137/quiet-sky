# Quiet Sky — Nocturnal Focus Observatory (PWA v4)

A zero-dependency, installable Progressive Web App designed for calm, ultra-low-CPU deep focus alongside live global human presence.

## What's New in v4
- **Zero-CPU Layered Sky & Low-Power WebGL**: Static CSS sky dome, GPU-composited warm lit horizon, and a single-paint deep-field + astrolabe canvas eliminate full-screen per-frame redraws. Live stars, filaments, arrival trails, and companion resonance arcs render via a zero-GC `low-power` WebGL shader (with automatic Canvas 2D fallback) — smooth natively without needing a 20 FPS throttle mode.
- **No SSE Firehose**: Replaced Wikimedia's continuous 50–150 msg/sec SSE stream with lightweight, CORS-enabled MediaWiki REST polling across multilingual Wikipedia editions.
- **Seamless Horizon Drift**: Stars glide along gentle sidereal arcs and dissolve smoothly into the outer horizon margin instead of jumping across borders.
- **Living Human Presence**: Each star represents a real person working right now. Hover or tap any star for a quiet Star Whisper showing what that light represents; click empty sky to send a soft starlight ripple; see golden resonance arcs when companions light their stars.
- **Redesigned Shared Sky Settings**: Clean Global Sky / Private Room segmented switcher, balanced invite actions, uniform starlight key, and collapsible Relay & Connection settings.
- **Upgraded Acoustic Soundscape**: Coprime loop buffers (4.1s brown / 4.7s pink), breathing altitude breeze, realistic bandpass noise-burst raindrops, D-Lydian harmonic chimes with stereo damped shimmer delay, and gentle focus cues — with full `AudioContext.suspend()` (0% CPU) when muted.
- **Bulletproof PWA Installability**: Early inline `beforeinstallprompt` capture before deferred scripts load, universally MIME-compatible `manifest.json`, immediate Service Worker registration, and clear platform-aware install guidance.

## Running & Installing as a PWA
```bash
cd quiet-sky-pwa-v4
python3 -m http.server 8080
```
Open `http://localhost:8080` in Chrome, Edge, or Safari and install, or deploy the folder to any static HTTPS host (GitHub Pages, Cloudflare Pages, Netlify, Vercel).
