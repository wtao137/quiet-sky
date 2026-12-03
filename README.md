# Quiet Sky — Nocturnal Deep Focus Observatory (PWA v3 · Low-CPU / Low-RAM)

A zero-dependency, installable Progressive Web App tuned for ultra-low CPU and memory footprint during all-day focus sessions.

## Resource Optimizations in v3
- **Eco Performance Profile (Default)**: 20 FPS render cap, 1× DPR (4× less framebuffer RAM on HiDPI screens), switchable to **Balanced (30 FPS)** or **Smooth (60 FPS)** in Settings.
- **Zero Per-Frame Gradients**: Sky backdrop, warm lit horizon, Anchor Star, Companion Stars, and orbiting motes are all pre-rendered into tiny cached sprites (~0.6 MB total).
- **True 0% Background CPU Sleep**: Cancels all rendering and pauses source polling whenever the tab is hidden without PiP, and pauses main canvas rendering while the Observatory Log modal is open.
- **Tiny Dedicated PiP Canvas**: Document PiP (`360×240`) and Video PiP (`360×224` at `12 FPS`) render directly to a small canvas instead of encoding the full-screen viewport at 30 FPS.
- **Zero Compositor Blur Thrashing**: Removed `backdrop-filter: blur(...)` over the animated canvas so the browser doesn't re-blur HUD regions every frame.
- **Pre-Parse Wikimedia SSE Throttling & Smart Auto Cascade**: Skips `JSON.parse()` on >97% of high-frequency Wikipedia stream events and runs a single primary stream instead of 4 concurrent API pollers.
- **Zero-CPU Web Audio Mute**: Calls `AudioContext.suspend()` when muted and uses compact 2.5s mono crossfaded noise buffers (~65% less audio RAM).
- **Memory-Leak Prevention**: `Set`-based cleanup for timeouts, `AbortController`s, and JSONP callbacks, plus zero-copy MQTT frame parsing.

## Running & Installing as a PWA
```bash
cd quiet-sky-pwa-v3
python3 -m http.server 8080
```
Open `http://localhost:8080` in Chrome or Edge and click the **Install** icon, or deploy the folder to GitHub Pages / Cloudflare Pages / Netlify / Vercel for HTTPS install on desktop & mobile.
