/* ==========================================================================
   Quiet Sky — Nocturnal Deep Focus Observatory (PWA v3 · Low-CPU / Low-RAM)
   Pure client-side ES2020 JavaScript, zero external runtime dependencies.
   ========================================================================== */

'use strict';

/* --------------------------------------------------------------------------
   1. CONFIG, PERFORMANCE PROFILES, SOURCES & SAFE UTILITIES
   -------------------------------------------------------------------------- */

const STORAGE_KEYS = {
  SETTINGS: 'quiet_sky_settings_v4',
  SETTINGS_LEGACY: 'quiet_sky_settings_v3',
  SETTINGS_LEGACY2: 'quiet_sky_settings_v2',
  SESSIONS: 'quiet_sky_sessions_v1',
  ACTIVE_SESSION: 'quiet_sky_active_session_v1'
};

const PERF_PROFILES = {
  eco: {
    id: 'eco',
    fps: 20,
    pipFps: 12,
    maxDpr: 1,
    maxStars: 58,
    dustCount: 42
  },
  balanced: {
    id: 'balanced',
    fps: 30,
    pipFps: 15,
    maxDpr: 1.5,
    maxStars: 82,
    dustCount: 64
  },
  smooth: {
    id: 'smooth',
    fps: 60,
    pipFps: 20,
    maxDpr: 2,
    maxStars: 110,
    dustCount: 85
  }
};

const MQTT_BROKERS = {
  emqx: {
    id: 'emqx',
    name: 'EMQX',
    url: 'wss://broker.emqx.io:8084/mqtt'
  },
  hivemq: {
    id: 'hivemq',
    name: 'HiveMQ',
    url: 'wss://broker.hivemq.com:8884/mqtt'
  }
};

const SOURCES = {
  auto: {
    id: 'auto',
    name: 'Auto Constellation',
    shortName: 'Auto Constellation',
    badge: 'Recommended',
    desc: 'Smart low-overhead cascade: Wikimedia SSE with automatic China failover to Codeforces & Academic Stack Exchange.',
    color: '#c8dcff',
    rgb: [200, 220, 255]
  },
  wikimedia: {
    id: 'wikimedia',
    name: 'Wikimedia Live Edits',
    shortName: 'Wikimedia',
    badge: 'Real-time SSE',
    desc: 'Human edits across Wikipedia, Wikidata & Wiktionary as they happen worldwide.',
    color: '#a8d1ff',
    rgb: [168, 209, 255]
  },
  codeforces: {
    id: 'codeforces',
    name: 'Codeforces Submissions',
    shortName: 'Codeforces',
    badge: 'China-friendly',
    desc: 'Live competitive programming & algorithm problem submissions via JSONP.',
    color: '#8de4d8',
    rgb: [141, 228, 216]
  },
  stackexchange: {
    id: 'stackexchange',
    name: 'Academic Stack Exchange',
    shortName: 'Stack Exchange',
    badge: 'Math & Physics',
    desc: 'Active questions & answers across Math, Physics, Academia, TeX, and CS.',
    color: '#c5b3ff',
    rgb: [197, 179, 255]
  },
  crossref: {
    id: 'crossref',
    name: 'Crossref Academic Deposits',
    shortName: 'Crossref',
    badge: 'Research',
    desc: 'Newly deposited scholarly papers, preprints, and research DOIs worldwide.',
    color: '#f7d794',
    rgb: [247, 215, 148]
  },
  hackernews: {
    id: 'hackernews',
    name: 'Hacker News Live',
    shortName: 'Hacker News',
    badge: 'Live Feed',
    desc: 'Active technical discussions, essays, and builder profiles via Firebase REST.',
    color: '#f6ad7b',
    rgb: [246, 173, 123]
  },
  custom: {
    id: 'custom',
    name: 'Custom Library URL',
    shortName: 'Custom Library',
    badge: 'Occupancy JSON',
    desc: 'Poll a public CORS-enabled library headcount JSON endpoint or personal proxy.',
    color: '#9ae6b4',
    rgb: [154, 230, 180]
  },
  circadian: {
    id: 'circadian',
    name: 'Offline Circadian Sky',
    shortName: 'Circadian Sky',
    badge: '100% Offline',
    desc: 'Zero-network ambient observatory paced by global daytime & midnight rhythms.',
    color: '#dce7ff',
    rgb: [220, 231, 255]
  }
};

const SOURCE_ORDER = [
  'auto',
  'wikimedia',
  'codeforces',
  'stackexchange',
  'crossref',
  'hackernews',
  'custom',
  'circadian'
];

const DEFAULT_SETTINGS = {
  source: 'auto',
  customUrl: '',
  customKey: 'occupancy',
  companionsEnabled: true,
  peerRoom: '',
  peerBroker: 'auto',
  peerCustomBroker: '',
  perfMode: 'eco',
  showFilaments: true,
  showMurmur: false,
  showElapsed: false,
  soundEnabled: false,
  volAir: 45,
  volRain: 25,
  volChimes: 20
};

function clamp(v, min, max) {
  if (!Number.isFinite(v)) return min;
  return v < min ? min : (v > max ? max : v);
}

function safeRadius(r) {
  return Math.max(0.01, Number.isFinite(r) ? r : 0.01);
}

function mondayIndex(date) {
  return (date.getDay() + 6) % 7;
}

function pad2(n) {
  return String(Math.max(0, Math.floor(n))).padStart(2, '0');
}

function dateKey(date) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

function parseDateKey(key) {
  const parts = String(key || '').split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
    return new Date();
  }
  return new Date(parts[0], parts[1] - 1, parts[2], 0, 0, 0, 0);
}

function startOfDay(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0, 0);
}

function formatDuration(ms) {
  const totalSec = Math.max(0, Math.floor((Number.isFinite(ms) ? ms : 0) / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m`;
  return `${totalSec}s`;
}

function formatHours(ms) {
  const hours = Math.max(0, (Number.isFinite(ms) ? ms : 0) / 3600000);
  if (hours === 0) return '0h';
  if (hours < 0.1) return `${Math.max(1, Math.round(hours * 60))}m`;
  if (hours < 10) return `${hours.toFixed(1)}h`;
  return `${Math.round(hours)}h`;
}

function formatTimeHM(ts) {
  const d = new Date(ts);
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

function escapeHtml(str) {
  return String(str == null ? '' : str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function hashString32(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

function sha256ShortHex(input) {
  const bytes = new TextEncoder().encode(String(input));
  const K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
  ];
  let H0 = 0x6a09e667, H1 = 0xbb67ae85, H2 = 0x3c6ef372, H3 = 0xa54ff53a;
  let H4 = 0x510e527f, H5 = 0x9b05688c, H6 = 0x1f83d9ab, H7 = 0x5be0cd19;

  const bitLen = bytes.length * 8;
  const padLen = ((bytes.length + 9 + 63) & ~63);
  const buf = new Uint8Array(padLen);
  buf.set(bytes);
  buf[bytes.length] = 0x80;
  const view = new DataView(buf.buffer);
  view.setUint32(padLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(padLen - 4, bitLen >>> 0, false);

  const W = new Uint32Array(64);
  const rotr = (x, n) => ((x >>> n) | (x << (32 - n))) >>> 0;

  for (let off = 0; off < padLen; off += 64) {
    for (let i = 0; i < 16; i += 1) W[i] = view.getUint32(off + i * 4, false);
    for (let i = 16; i < 64; i += 1) {
      const s0 = (rotr(W[i - 15], 7) ^ rotr(W[i - 15], 18) ^ (W[i - 15] >>> 3)) >>> 0;
      const s1 = (rotr(W[i - 2], 17) ^ rotr(W[i - 2], 19) ^ (W[i - 2] >>> 10)) >>> 0;
      W[i] = (W[i - 16] + s0 + W[i - 7] + s1) >>> 0;
    }
    let a = H0, b = H1, c = H2, d = H3, e = H4, f = H5, g = H6, h = H7;
    for (let i = 0; i < 64; i += 1) {
      const S1 = (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) >>> 0;
      const ch = ((e & f) ^ ((~e) & g)) >>> 0;
      const t1 = (h + S1 + ch + K[i] + W[i]) >>> 0;
      const S0 = (rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) >>> 0;
      const maj = ((a & b) ^ (a & c) ^ (b & c)) >>> 0;
      const t2 = (S0 + maj) >>> 0;
      h = g; g = f; f = e; e = (d + t1) >>> 0;
      d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    H0 = (H0 + a) >>> 0; H1 = (H1 + b) >>> 0; H2 = (H2 + c) >>> 0; H3 = (H3 + d) >>> 0;
    H4 = (H4 + e) >>> 0; H5 = (H5 + f) >>> 0; H6 = (H6 + g) >>> 0; H7 = (H7 + h) >>> 0;
  }
  const hex = (n) => n.toString(16).padStart(8, '0');
  return hex(H0) + hex(H1);
}

function getNestedValue(obj, dotPath) {
  if (obj == null) return undefined;
  if (!dotPath || !String(dotPath).trim()) {
    if (typeof obj === 'number') return obj;
    for (const k of ['occupancy', 'count', 'current', 'people', 'headcount', 'value', 'active']) {
      if (typeof obj[k] === 'number') return obj[k];
    }
    return undefined;
  }
  const parts = String(dotPath).trim().split('.');
  let cur = obj;
  for (const p of parts) {
    if (cur == null || typeof cur !== 'object') return undefined;
    cur = cur[p];
  }
  return cur;
}

function loadSettings() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.SETTINGS)
      || localStorage.getItem(STORAGE_KEYS.SETTINGS_LEGACY)
      || localStorage.getItem(STORAGE_KEYS.SETTINGS_LEGACY2);
    const parsed = raw ? JSON.parse(raw) : {};
    const merged = Object.assign({}, DEFAULT_SETTINGS, parsed && typeof parsed === 'object' ? parsed : {});
    if (merged.source === 'twitch' || !SOURCES[merged.source]) {
      merged.source = merged.source === 'twitch' ? 'hackernews' : 'auto';
    }
    if (!['auto', 'emqx', 'hivemq', 'custom'].includes(merged.peerBroker)) {
      merged.peerBroker = 'auto';
    }
    if (!PERF_PROFILES[merged.perfMode]) {
      merged.perfMode = 'eco';
    }
    merged.volAir = clamp(Number(merged.volAir), 0, 100);
    merged.volRain = clamp(Number(merged.volRain), 0, 100);
    merged.volChimes = clamp(Number(merged.volChimes), 0, 100);
    return merged;
  } catch (_) {
    return Object.assign({}, DEFAULT_SETTINGS);
  }
}

function saveSettings(settings) {
  try {
    localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(settings));
  } catch (_) {}
}

/* --------------------------------------------------------------------------
   2. SESSION STORE & FOCUS ANALYTICS ENGINE
   -------------------------------------------------------------------------- */

class SessionStore {
  constructor() {
    this.sessions = this._loadSessions();
    this.activeStart = null;
    this.checkpointTimer = null;
    this._recoverActiveCheckpoint();
  }

  _loadSessions() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.SESSIONS);
      if (!raw) return [];
      const arr = JSON.parse(raw);
      if (!Array.isArray(arr)) return [];
      return arr
        .filter((s) => s && Number.isFinite(s.start) && Number.isFinite(s.end) && s.end > s.start)
        .map((s) => ({
          id: String(s.id || `${s.start}-${Math.random().toString(36).slice(2, 7)}`),
          start: Number(s.start),
          end: Number(s.end),
          source: typeof s.source === 'string' ? s.source : 'auto'
        }))
        .sort((a, b) => a.start - b.start);
    } catch (_) {
      return [];
    }
  }

  _saveSessions() {
    try {
      localStorage.setItem(STORAGE_KEYS.SESSIONS, JSON.stringify(this.sessions));
    } catch (_) {}
  }

  _recoverActiveCheckpoint() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.ACTIVE_SESSION);
      if (!raw) return;
      const cp = JSON.parse(raw);
      localStorage.removeItem(STORAGE_KEYS.ACTIVE_SESSION);
      if (!cp || !Number.isFinite(cp.start) || !Number.isFinite(cp.lastSeen)) return;
      const dur = cp.lastSeen - cp.start;
      if (dur >= 60000 && dur <= 24 * 3600000) {
        this.sessions.push({
          id: `rec-${cp.start}`,
          start: cp.start,
          end: cp.lastSeen,
          source: typeof cp.source === 'string' ? cp.source : 'auto'
        });
        this.sessions.sort((a, b) => a.start - b.start);
        this._saveSessions();
      }
    } catch (_) {}
  }

  startSession(sourceId) {
    if (this.activeStart !== null) return;
    this.activeStart = Date.now();
    this.activeSource = sourceId || 'auto';
    this._writeCheckpoint();
    // 10s checkpoint interval is plenty for crash recovery while cutting storage writes in half
    this.checkpointTimer = setInterval(() => this._writeCheckpoint(), 10000);
  }

  _writeCheckpoint() {
    if (this.activeStart === null) return;
    try {
      localStorage.setItem(STORAGE_KEYS.ACTIVE_SESSION, JSON.stringify({
        start: this.activeStart,
        lastSeen: Date.now(),
        source: this.activeSource || 'auto'
      }));
    } catch (_) {}
  }

  stopSession() {
    if (this.activeStart === null) return null;
    const start = this.activeStart;
    const end = Date.now();
    const source = this.activeSource || 'auto';
    this.activeStart = null;
    if (this.checkpointTimer) {
      clearInterval(this.checkpointTimer);
      this.checkpointTimer = null;
    }
    try {
      localStorage.removeItem(STORAGE_KEYS.ACTIVE_SESSION);
    } catch (_) {}

    if (end - start >= 15000) {
      const rec = {
        id: `s-${start}-${Math.random().toString(36).slice(2, 6)}`,
        start,
        end,
        source
      };
      this.sessions.push(rec);
      this.sessions.sort((a, b) => a.start - b.start);
      this._saveSessions();
      return rec;
    }
    return null;
  }

  getCurrentElapsedMs() {
    if (this.activeStart === null) return 0;
    return Math.max(0, Date.now() - this.activeStart);
  }

  getAllSessionsIncludingActive() {
    const list = this.sessions.slice();
    if (this.activeStart !== null) {
      const now = Date.now();
      if (now > this.activeStart) {
        list.push({
          id: 'active-now',
          start: this.activeStart,
          end: now,
          source: this.activeSource || 'auto',
          active: true
        });
      }
    }
    return list;
  }

  addManualSession(startMs, endMs) {
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) return null;
    if (endMs - startMs > 24 * 3600000) return null;
    const rec = {
      id: `m-${startMs}-${Math.random().toString(36).slice(2, 6)}`,
      start: startMs,
      end: endMs,
      source: 'manual'
    };
    this.sessions.push(rec);
    this.sessions.sort((a, b) => a.start - b.start);
    this._saveSessions();
    return rec;
  }

  deleteSession(id) {
    const before = this.sessions.length;
    this.sessions = this.sessions.filter((s) => s.id !== id);
    if (this.sessions.length !== before) {
      this._saveSessions();
      return true;
    }
    return false;
  }

  forEachDaySegment(startMs, endMs, callback) {
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) return;
    let cur = startMs;
    let guard = 0;
    const MAX_DAYS = 400;
    while (cur < endMs && guard < MAX_DAYS) {
      guard += 1;
      const d = new Date(cur);
      const nextMid = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, 0, 0, 0, 0).getTime();
      if (!Number.isFinite(nextMid) || nextMid <= cur) break;
      const segEnd = Math.min(endMs, nextMid);
      callback(d, cur, segEnd);
      cur = segEnd;
    }
  }

  computeRangeMetrics(rangeStartMs, rangeEndMs) {
    const all = this.getAllSessionsIncludingActive();
    const byDay = new Map();
    const byHour = new Array(24).fill(0);
    const matchingSessions = [];
    let totalMs = 0;
    let longestMs = 0;

    for (const s of all) {
      if (s.end <= rangeStartMs || s.start >= rangeEndMs) continue;
      const clippedStart = Math.max(s.start, rangeStartMs);
      const clippedEnd = Math.min(s.end, rangeEndMs);
      if (clippedEnd <= clippedStart) continue;

      const dur = clippedEnd - clippedStart;
      totalMs += dur;
      if (dur > longestMs) longestMs = dur;
      matchingSessions.push({
        id: s.id,
        start: clippedStart,
        end: clippedEnd,
        duration: dur,
        active: !!s.active,
        source: s.source
      });

      this.forEachDaySegment(clippedStart, clippedEnd, (dayDate, segStart, segEnd) => {
        const k = dateKey(dayDate);
        byDay.set(k, (byDay.get(k) || 0) + (segEnd - segStart));

        let hCur = segStart;
        let hGuard = 0;
        while (hCur < segEnd && hGuard < 26) {
          hGuard += 1;
          const hd = new Date(hCur);
          const hr = clamp(hd.getHours(), 0, 23);
          const nextHour = new Date(hd.getFullYear(), hd.getMonth(), hd.getDate(), hr + 1, 0, 0, 0).getTime();
          if (!Number.isFinite(nextHour) || nextHour <= hCur) break;
          const sliceEnd = Math.min(segEnd, nextHour);
          byHour[hr] += (sliceEnd - hCur);
          hCur = sliceEnd;
        }
      });
    }

    return {
      totalMs,
      longestMs,
      sessionCount: matchingSessions.length,
      activeDays: byDay.size,
      byDay,
      byHour,
      sessions: matchingSessions
    };
  }

  getGlobalInsights() {
    const all = this.getAllSessionsIncludingActive();
    const bands = [
      { label: 'Dawn (5–8)', hours: [5, 6, 7], ms: 0 },
      { label: 'Morning (8–12)', hours: [8, 9, 10, 11], ms: 0 },
      { label: 'Afternoon (12–17)', hours: [12, 13, 14, 15, 16], ms: 0 },
      { label: 'Evening (17–22)', hours: [17, 18, 19, 20, 21], ms: 0 },
      { label: 'Night (22–5)', hours: [22, 23, 0, 1, 2, 3, 4], ms: 0 }
    ];
    const hourToBand = new Array(24).fill(4);
    bands.forEach((b, idx) => b.hours.forEach((h) => { hourToBand[h] = idx; }));

    const depths = [
      { label: 'Brief (< 20m)', count: 0 },
      { label: 'Steady (20–45m)', count: 0 },
      { label: 'Deep (45–90m)', count: 0 },
      { label: 'Immersed (90m+)', count: 0 }
    ];

    for (const s of all) {
      const durMin = (s.end - s.start) / 60000;
      if (durMin < 20) depths[0].count += 1;
      else if (durMin < 45) depths[1].count += 1;
      else if (durMin < 90) depths[2].count += 1;
      else depths[3].count += 1;

      this.forEachDaySegment(s.start, s.end, (_day, segStart, segEnd) => {
        let cur = segStart;
        let guard = 0;
        while (cur < segEnd && guard < 26) {
          guard += 1;
          const d = new Date(cur);
          const hr = clamp(d.getHours(), 0, 23);
          const nextH = new Date(d.getFullYear(), d.getMonth(), d.getDate(), hr + 1, 0, 0, 0).getTime();
          if (!Number.isFinite(nextH) || nextH <= cur) break;
          const sliceEnd = Math.min(segEnd, nextH);
          const bIdx = hourToBand[hr];
          if (bIdx >= 0 && bIdx < bands.length) {
            bands[bIdx].ms += (sliceEnd - cur);
          }
          cur = sliceEnd;
        }
      });
    }

    return { bands, depths, totalSessions: all.length };
  }

  exportJSON() {
    return JSON.stringify({
      app: 'Quiet Sky',
      version: 3,
      exportedAt: new Date().toISOString(),
      sessions: this.sessions
    }, null, 2);
  }

  exportCSV() {
    const header = 'id,date,start_time,stop_time,duration_minutes,source';
    const rows = this.sessions.map((s) => {
      const d = new Date(s.start);
      const durMin = ((s.end - s.start) / 60000).toFixed(2);
      return `${s.id},${dateKey(d)},${formatTimeHM(s.start)},${formatTimeHM(s.end)},${durMin},${s.source || 'auto'}`;
    });
    return [header, ...rows].join('\n');
  }

  importJSON(rawText) {
    const parsed = JSON.parse(rawText);
    const list = Array.isArray(parsed) ? parsed : (parsed && Array.isArray(parsed.sessions) ? parsed.sessions : null);
    if (!list) throw new Error('Invalid JSON structure');
    const existingKeys = new Set(this.sessions.map((s) => `${s.start}-${s.end}`));
    let added = 0;
    for (const item of list) {
      if (!item || !Number.isFinite(Number(item.start)) || !Number.isFinite(Number(item.end))) continue;
      const st = Number(item.start);
      const en = Number(item.end);
      if (en <= st || en - st > 24 * 3600000) continue;
      const k = `${st}-${en}`;
      if (existingKeys.has(k)) continue;
      existingKeys.add(k);
      this.sessions.push({
        id: String(item.id || `imp-${st}-${Math.random().toString(36).slice(2, 6)}`),
        start: st,
        end: en,
        source: typeof item.source === 'string' ? item.source : 'imported'
      });
      added += 1;
    }
    this.sessions.sort((a, b) => a.start - b.start);
    this._saveSessions();
    return added;
  }
}

/* --------------------------------------------------------------------------
   3. LOW-CPU / LOW-RAM WEB AUDIO SOUNDSCAPE ENGINE
      - Suspends AudioContext completely when muted (0% audio thread CPU)
      - Compact 2.5s mono crossfaded noise buffers (~65% less RAM)
   -------------------------------------------------------------------------- */

class SoundscapeEngine {
  constructor(settings) {
    this.ctx = null;
    this.masterGain = null;
    this.airGain = null;
    this.rainGain = null;
    this.enabled = false;
    this.volAir = (settings.volAir || 45) / 100;
    this.volRain = (settings.volRain || 25) / 100;
    this.volChimes = (settings.volChimes || 20) / 100;
    this.lastChimeAt = 0;
    this.rainDropTimer = null;
    this.suspendTimer = null;
    this.pentatonic = [261.63, 293.66, 329.63, 392.00, 440.00, 523.25, 587.33, 659.25];
  }

  _ensureContext() {
    if (this.ctx) return true;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return false;

    const ctx = new AudioCtx();
    this.ctx = ctx;

    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = 0.0001;
    this.masterGain.connect(ctx.destination);

    // Compact 2.5s mono buffers (seamless loop crossfade) cut audio RAM by ~65%
    const airBuf = this._createSeamlessMonoNoise(ctx, 2.5, 'brown');
    const airSrc = ctx.createBufferSource();
    airSrc.buffer = airBuf;
    airSrc.loop = true;

    const airFilter = ctx.createBiquadFilter();
    airFilter.type = 'lowpass';
    airFilter.frequency.value = 260;
    airFilter.Q.value = 0.7;

    this.airGain = ctx.createGain();
    this.airGain.gain.value = this.volAir * 0.24;

    airSrc.connect(airFilter);
    airFilter.connect(this.airGain);
    this.airGain.connect(this.masterGain);
    airSrc.start();

    const rainBuf = this._createSeamlessMonoNoise(ctx, 2.5, 'pink');
    const rainSrc = ctx.createBufferSource();
    rainSrc.buffer = rainBuf;
    rainSrc.loop = true;

    const rainHP = ctx.createBiquadFilter();
    rainHP.type = 'highpass';
    rainHP.frequency.value = 520;

    const rainLP = ctx.createBiquadFilter();
    rainLP.type = 'lowpass';
    rainLP.frequency.value = 2600;

    this.rainGain = ctx.createGain();
    this.rainGain.gain.value = this.volRain * 0.12;

    rainSrc.connect(rainHP);
    rainHP.connect(rainLP);
    rainLP.connect(this.rainGain);
    this.rainGain.connect(this.masterGain);
    rainSrc.start();

    return true;
  }

  _createSeamlessMonoNoise(ctx, seconds, kind) {
    const len = Math.floor(ctx.sampleRate * seconds);
    const fade = Math.min(2048, Math.floor(len * 0.05));
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);

    if (kind === 'brown') {
      let last = 0;
      for (let i = 0; i < len; i += 1) {
        const white = Math.random() * 2 - 1;
        last = (last + 0.02 * white) / 1.02;
        data[i] = last * 3.2;
      }
    } else {
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < len; i += 1) {
        const w = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + w * 0.0555179;
        b1 = 0.99332 * b1 + w * 0.0750759;
        b2 = 0.96900 * b2 + w * 0.1538520;
        b3 = 0.86650 * b3 + w * 0.3104856;
        b4 = 0.55000 * b4 + w * 0.5329522;
        b5 = -0.7616 * b5 - w * 0.0168980;
        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.06;
        b6 = w * 0.115926;
      }
    }

    // Crossfade seam for click-free looping
    for (let i = 0; i < fade; i += 1) {
      const t = i / fade;
      data[i] = data[i] * t + data[len - fade + i] * (1 - t);
    }
    return buffer;
  }

  setEnabled(on) {
    this.enabled = !!on;
    if (this.suspendTimer) {
      clearTimeout(this.suspendTimer);
      this.suspendTimer = null;
    }

    if (this.enabled) {
      if (!this._ensureContext()) {
        this.enabled = false;
        return false;
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(1.0, now, 0.25);
      this._syncRainMicroDrops();
    } else if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(0.0001, now, 0.12);
      this._stopRainMicroDrops();
      // Fully suspend the audio graph once faded out -> 0% audio CPU
      this.suspendTimer = setTimeout(() => {
        this.suspendTimer = null;
        if (!this.enabled && this.ctx && this.ctx.state === 'running') {
          this.ctx.suspend().catch(() => {});
        }
      }, 360);
    }
    return this.enabled;
  }

  _syncRainMicroDrops() {
    if (!this.enabled || this.volRain <= 0.02) {
      this._stopRainMicroDrops();
      return;
    }
    if (this.rainDropTimer) return;
    this.rainDropTimer = setInterval(() => {
      if (!this.enabled || !this.ctx || this.ctx.state !== 'running' || this.volRain <= 0.02) return;
      if (Math.random() > 0.55) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      const baseFreq = 900 + Math.random() * 1400;
      osc.frequency.setValueAtTime(baseFreq, now);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.45, now + 0.045);
      const peak = 0.0045 * this.volRain;
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(peak, now + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.06);
    }, 700);
  }

  _stopRainMicroDrops() {
    if (this.rainDropTimer) {
      clearInterval(this.rainDropTimer);
      this.rainDropTimer = null;
    }
  }

  setVolumes(airPct, rainPct, chimesPct) {
    this.volAir = clamp(airPct, 0, 100) / 100;
    this.volRain = clamp(rainPct, 0, 100) / 100;
    this.volChimes = clamp(chimesPct, 0, 100) / 100;
    if (this.ctx) {
      const now = this.ctx.currentTime;
      if (this.airGain) this.airGain.gain.setTargetAtTime(this.volAir * 0.24, now, 0.15);
      if (this.rainGain) this.rainGain.gain.setTargetAtTime(this.volRain * 0.12, now, 0.15);
    }
    this._syncRainMicroDrops();
  }

  playStellarChime() {
    if (!this.enabled || !this.ctx || this.ctx.state !== 'running' || this.volChimes <= 0.01) return;
    const nowMs = Date.now();
    if (nowMs - this.lastChimeAt < 4500) return;
    this.lastChimeAt = nowMs;

    const now = this.ctx.currentTime;
    const freq = this.pentatonic[Math.floor(Math.random() * this.pentatonic.length)];
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);

    const amp = 0.028 * this.volChimes;
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(amp, now + 0.04);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 2.6);

    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 2.7);
  }
}

/* --------------------------------------------------------------------------
   4. ZERO-ACCOUNT WEBSOCKET PEER COMPANIONS (PURE-JS MQTT 3.1.1 OVER WSS)
      - Zero-copy fast path for single-packet WebSocket frames
   -------------------------------------------------------------------------- */

class PeerPresenceClient {
  constructor(callbacks) {
    this.cb = callbacks;
    this.enabled = true;
    this.roomName = '';
    this.brokerMode = 'auto';
    this.customBrokerUrl = '';
    this.isLit = false;

    const randHex = Array.from({ length: 10 }, () => Math.floor(Math.random() * 16).toString(16)).join('');
    this.peerId = `p${randHex}`;
    this.clientId = `qs_${randHex}`;

    this.ws = null;
    this.connected = false;
    this.epoch = 0;
    this.brokerIndex = 0;
    this.activeBrokerName = '';
    this.lastRttMs = null;
    this.slowPingStreak = 0;
    this.backoffStep = 0;

    this._rxBuf = null; // null in fast path (zero idle allocation)
    this._peers = new Map();
    this._pingTimer = null;
    this._pingTimeout = null;
    this._pingSentAt = 0;
    this._refreshTimer = null;
    this._pruneTimer = null;
    this._connectTimeout = null;
    this._retryTimer = null;
    this._packetId = 1;

    this._encoder = new TextEncoder();
    this._decoder = new TextDecoder();

    window.addEventListener('online', () => {
      if (this.enabled && !this.connected) {
        this.backoffStep = 0;
        this._scheduleConnect(800);
      }
    });
    window.addEventListener('offline', () => {
      if (this.connected || this.ws) {
        this._disconnect(false, 'Offline · ambient sky only');
      }
    });
    const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    if (conn && typeof conn.addEventListener === 'function') {
      conn.addEventListener('change', () => {
        if (!this.enabled) return;
        if (!this._isNetworkSuitable()) {
          this._disconnect(true, 'Paused · slow or metered network');
        } else if (!this.connected && !this.ws) {
          this.backoffStep = 0;
          this._scheduleConnect(1000);
        }
      });
    }
    window.addEventListener('pagehide', () => this.gracefulShutdown());
    window.addEventListener('beforeunload', () => this.gracefulShutdown());
  }

  configure({ enabled, roomName, brokerMode, customBrokerUrl }) {
    const nextEnabled = !!enabled;
    const nextRoom = String(roomName || '').trim().slice(0, 48);
    const nextBroker = ['auto', 'emqx', 'hivemq', 'custom'].includes(brokerMode) ? brokerMode : 'auto';
    const nextCustom = String(customBrokerUrl || '').trim();

    const changed = (
      nextEnabled !== this.enabled ||
      nextRoom !== this.roomName ||
      nextBroker !== this.brokerMode ||
      nextCustom !== this.customBrokerUrl
    );

    if (changed && this.connected) {
      this._publishSelfClear();
    }

    this.enabled = nextEnabled;
    this.roomName = nextRoom;
    this.brokerMode = nextBroker;
    this.customBrokerUrl = nextCustom;

    if (!this.enabled) {
      this._disconnect(true, 'Off · background sources only');
      return;
    }

    this.backoffStep = 0;
    this.brokerIndex = 0;
    this._disconnect(true, 'Connecting…');
    this._scheduleConnect(150);
  }

  setLit(lit) {
    this.isLit = !!lit;
    if (this.connected) {
      this._publishSelfState();
    }
  }

  getRoomDisplayName() {
    return this.roomName ? `Room "${this.roomName}"` : 'Global Sky';
  }

  getPeerCount() {
    return this._peers.size;
  }

  _getTopicPrefix() {
    const normalized = (this.roomName || 'global').toLowerCase();
    const hash = sha256ShortHex(`quiet-sky-room:${normalized}`);
    return `quietsky/v1/r/${hash}/p`;
  }

  _getSelfTopic() {
    return `${this._getTopicPrefix()}/${this.peerId}`;
  }

  _getSubFilter() {
    return `${this._getTopicPrefix()}/+`;
  }

  _isNetworkSuitable() {
    if (navigator.onLine === false) return false;
    const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    if (conn) {
      if (conn.saveData) return false;
      if (conn.effectiveType === 'slow-2g' || conn.effectiveType === '2g') return false;
      if (typeof conn.rtt === 'number' && conn.rtt > 1500) return false;
    }
    return true;
  }

  _getBrokerList() {
    if (this.brokerMode === 'emqx') return [MQTT_BROKERS.emqx];
    if (this.brokerMode === 'hivemq') return [MQTT_BROKERS.hivemq];
    if (this.brokerMode === 'custom') {
      if (!/^wss?:\/\//i.test(this.customBrokerUrl)) return [];
      return [{ id: 'custom', name: 'Custom WSS', url: this.customBrokerUrl }];
    }
    return [MQTT_BROKERS.emqx, MQTT_BROKERS.hivemq];
  }

  _scheduleConnect(delayMs) {
    if (this._retryTimer) clearTimeout(this._retryTimer);
    if (!this.enabled) return;
    this._retryTimer = setTimeout(() => {
      this._retryTimer = null;
      this._connect();
    }, delayMs);
  }

  _connect() {
    if (!this.enabled) return;
    if (!this._isNetworkSuitable()) {
      this._emitStatus('paused', 'Paused · waiting for better network');
      return;
    }

    const brokers = this._getBrokerList();
    if (brokers.length === 0) {
      this._emitStatus('paused', 'Enter a valid wss:// MQTT broker URL');
      return;
    }

    this.epoch += 1;
    const ep = this.epoch;
    this._clearTimers();
    this._rxBuf = null;
    this._peers.clear();
    this.cb.onClearPeers();
    this.cb.onCountChange(0);

    const broker = brokers[this.brokerIndex % brokers.length];
    this.activeBrokerName = broker.name;
    this._emitStatus('connecting', `Connecting via ${broker.name}…`);

    let ws;
    try {
      ws = new WebSocket(broker.url, 'mqtt');
      ws.binaryType = 'arraybuffer';
    } catch (_) {
      this._handleConnectionFailure(ep, 'Relay unavailable');
      return;
    }
    this.ws = ws;

    this._connectTimeout = setTimeout(() => {
      if (ep !== this.epoch || this.connected) return;
      try { ws.close(); } catch (_) {}
      this._handleConnectionFailure(ep, `${broker.name} timed out`);
    }, 6500);

    ws.onopen = () => {
      if (ep !== this.epoch) {
        try { ws.close(); } catch (_) {}
        return;
      }
      const pkt = this._buildConnectPacket(this.clientId, this._getSelfTopic(), 60);
      this._sendRaw(pkt);
    };

    ws.onmessage = (ev) => {
      if (ep !== this.epoch) return;
      if (ev.data instanceof ArrayBuffer) {
        this._ingestBytes(ep, new Uint8Array(ev.data));
      } else if (ev.data instanceof Blob) {
        ev.data.arrayBuffer().then((ab) => {
          if (ep === this.epoch) this._ingestBytes(ep, new Uint8Array(ab));
        }).catch(() => {});
      }
    };

    ws.onerror = () => {};

    ws.onclose = () => {
      if (ep !== this.epoch) return;
      const wasConnected = this.connected;
      this.connected = false;
      this.ws = null;
      this._clearTimers();
      if (!this.enabled) return;
      this._handleConnectionFailure(ep, wasConnected ? 'Connection paused · retrying quietly' : `${broker.name} unreachable`);
    };
  }

  _handleConnectionFailure(ep, reason) {
    if (ep !== this.epoch || !this.enabled) return;
    this.connected = false;
    this.ws = null;
    this._clearTimers();
    this._peers.clear();
    this.cb.onClearPeers();
    this.cb.onCountChange(0);

    const brokers = this._getBrokerList();
    if (brokers.length > 1 && this.brokerIndex === 0 && this.backoffStep === 0) {
      this.brokerIndex = 1;
      this._emitStatus('connecting', 'Trying backup relay…');
      this._scheduleConnect(450);
      return;
    }

    this.brokerIndex = (this.brokerIndex + 1) % Math.max(1, brokers.length);
    const delays = [10000, 30000, 90000, 180000];
    const delay = delays[Math.min(this.backoffStep, delays.length - 1)];
    this.backoffStep += 1;
    this._emitStatus('paused', `${reason}`);
    this._scheduleConnect(delay);
  }

  _disconnect(clearVisuals, statusText) {
    this.epoch += 1;
    this._clearTimers();
    if (this.ws) {
      if (this.connected) {
        this._publishSelfClear();
        this._sendRaw(new Uint8Array([0xE0, 0x00]));
      }
      try { this.ws.close(); } catch (_) {}
      this.ws = null;
    }
    this.connected = false;
    this._rxBuf = null;
    if (clearVisuals) {
      this._peers.clear();
      this.cb.onClearPeers();
      this.cb.onCountChange(0);
    }
    if (statusText) {
      this._emitStatus('paused', statusText);
    }
  }

  gracefulShutdown() {
    if (!this.ws || !this.connected) return;
    try {
      this._publishSelfClear();
      this._sendRaw(new Uint8Array([0xE0, 0x00]));
      this.ws.close();
    } catch (_) {}
  }

  _clearTimers() {
    if (this._pingTimer) { clearInterval(this._pingTimer); this._pingTimer = null; }
    if (this._pingTimeout) { clearTimeout(this._pingTimeout); this._pingTimeout = null; }
    if (this._refreshTimer) { clearInterval(this._refreshTimer); this._refreshTimer = null; }
    if (this._pruneTimer) { clearInterval(this._pruneTimer); this._pruneTimer = null; }
    if (this._connectTimeout) { clearTimeout(this._connectTimeout); this._connectTimeout = null; }
    if (this._retryTimer) { clearTimeout(this._retryTimer); this._retryTimer = null; }
  }

  _emitStatus(state, text) {
    this.cb.onStatus({ state, text, peerCount: this._peers.size });
  }

  _updateConnectedStatus() {
    if (!this.connected) return;
    const rttPart = this.lastRttMs !== null ? ` · ${Math.round(this.lastRttMs)} ms` : '';
    const n = this._peers.size;
    const peerPart = n === 0 ? ' · sky clear' : ` · ${n} companion${n === 1 ? '' : 's'}`;
    this._emitStatus('online', `Connected (${this.activeBrokerName}${rttPart}) · ${this.getRoomDisplayName()}${peerPart}`);
  }

  _encodeStr(str) {
    const bytes = this._encoder.encode(String(str));
    const out = new Uint8Array(2 + bytes.length);
    out[0] = (bytes.length >> 8) & 0xFF;
    out[1] = bytes.length & 0xFF;
    out.set(bytes, 2);
    return out;
  }

  _encodeRemainingLength(len) {
    const out = [];
    let x = len;
    do {
      let b = x % 128;
      x = Math.floor(x / 128);
      if (x > 0) b |= 128;
      out.push(b);
    } while (x > 0);
    return out;
  }

  _concatUint8(chunks) {
    let total = 0;
    for (const c of chunks) total += c.length;
    const out = new Uint8Array(total);
    let off = 0;
    for (const c of chunks) {
      out.set(c, off);
      off += c.length;
    }
    return out;
  }

  _buildConnectPacket(clientId, willTopic, keepAliveSec) {
    const vh = new Uint8Array([
      0x00, 0x04, 0x4D, 0x51, 0x54, 0x54,
      0x04,
      0x26,
      (keepAliveSec >> 8) & 0xFF,
      keepAliveSec & 0xFF
    ]);
    const cid = this._encodeStr(clientId);
    const wt = this._encodeStr(willTopic);
    const wm = new Uint8Array([0x00, 0x00]);
    const body = this._concatUint8([vh, cid, wt, wm]);
    const rem = new Uint8Array(this._encodeRemainingLength(body.length));
    return this._concatUint8([new Uint8Array([0x10]), rem, body]);
  }

  _buildSubscribePacket(topicFilter) {
    const pid = this._packetId;
    this._packetId = (this._packetId % 65534) + 1;
    const vh = new Uint8Array([(pid >> 8) & 0xFF, pid & 0xFF]);
    const tf = this._encodeStr(topicFilter);
    const qos = new Uint8Array([0x00]);
    const body = this._concatUint8([vh, tf, qos]);
    const rem = new Uint8Array(this._encodeRemainingLength(body.length));
    return this._concatUint8([new Uint8Array([0x82]), rem, body]);
  }

  _buildPublishPacket(topic, payloadStr, retain) {
    const tBytes = this._encodeStr(topic);
    const pBytes = payloadStr ? this._encoder.encode(payloadStr) : new Uint8Array(0);
    const body = this._concatUint8([tBytes, pBytes]);
    const rem = new Uint8Array(this._encodeRemainingLength(body.length));
    const headerByte = retain ? 0x31 : 0x30;
    return this._concatUint8([new Uint8Array([headerByte]), rem, body]);
  }

  _sendRaw(uint8) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    try {
      this.ws.send(uint8.buffer.slice(uint8.byteOffset, uint8.byteOffset + uint8.byteLength));
    } catch (_) {}
  }

  _publishSelfState() {
    const payload = JSON.stringify({ lit: this.isLit ? 1 : 0, ts: Date.now() });
    this._sendRaw(this._buildPublishPacket(this._getSelfTopic(), payload, true));
  }

  _publishSelfClear() {
    this._sendRaw(this._buildPublishPacket(this._getSelfTopic(), '', true));
  }

  _ingestBytes(ep, chunk) {
    let buf;
    if (this._rxBuf && this._rxBuf.length > 0) {
      buf = new Uint8Array(this._rxBuf.length + chunk.length);
      buf.set(this._rxBuf, 0);
      buf.set(chunk, this._rxBuf.length);
      this._rxBuf = null;
    } else {
      buf = chunk; // Zero-copy fast path
    }

    let pos = 0;
    let guard = 0;
    while (buf.length - pos >= 2 && guard < 128) {
      guard += 1;
      let multiplier = 1;
      let remLen = 0;
      let idx = pos + 1;
      let completeLen = false;
      const limit = Math.min(buf.length, pos + 5);
      while (idx < limit) {
        const b = buf[idx];
        remLen += (b & 127) * multiplier;
        idx += 1;
        if ((b & 128) === 0) {
          completeLen = true;
          break;
        }
        multiplier *= 128;
      }
      if (!completeLen) break;
      const pktEnd = idx + remLen;
      if (buf.length < pktEnd) break;

      this._handlePacket(ep, buf[pos], buf.subarray(idx, pktEnd));
      pos = pktEnd;
    }

    if (pos < buf.length) {
      this._rxBuf = buf.slice(pos);
    }
  }

  _handlePacket(ep, headerByte, body) {
    if (ep !== this.epoch) return;
    const type = (headerByte >> 4) & 0x0F;

    if (type === 2) {
      if (body.length >= 2 && body[1] === 0) {
        if (this._connectTimeout) { clearTimeout(this._connectTimeout); this._connectTimeout = null; }
        this.connected = true;
        this.backoffStep = 0;
        this.slowPingStreak = 0;
        this.lastRttMs = null;

        this._sendRaw(this._buildSubscribePacket(this._getSubFilter()));
        this._publishSelfState();
        this._startSessionLoops(ep);
        this._updateConnectedStatus();
      } else {
        this._handleConnectionFailure(ep, 'Relay rejected session');
      }
      return;
    }

    if (type === 3) {
      if (body.length < 2) return;
      const qos = (headerByte >> 1) & 0x03;
      const tLen = (body[0] << 8) | body[1];
      if (body.length < 2 + tLen) return;
      const topic = this._decoder.decode(body.subarray(2, 2 + tLen));
      let offset = 2 + tLen;
      if (qos > 0) {
        if (body.length < offset + 2) return;
        const pid = (body[offset] << 8) | body[offset + 1];
        offset += 2;
        if (qos === 1) {
          this._sendRaw(new Uint8Array([0x40, 0x02, (pid >> 8) & 0xFF, pid & 0xFF]));
        }
      }
      const payload = body.length > offset ? this._decoder.decode(body.subarray(offset)) : '';
      this._handlePeerMessage(topic, payload);
      return;
    }

    if (type === 13) {
      if (this._pingTimeout) { clearTimeout(this._pingTimeout); this._pingTimeout = null; }
      if (this._pingSentAt > 0) {
        const rtt = Math.max(1, performance.now() - this._pingSentAt);
        this.lastRttMs = rtt;
        this._pingSentAt = 0;
        if (rtt > 1200) {
          this.slowPingStreak += 1;
          if (this.slowPingStreak >= 2) {
            this._disconnect(true, 'Paused · high latency');
            this._scheduleConnect(45000);
            return;
          }
        } else {
          this.slowPingStreak = 0;
        }
        this._updateConnectedStatus();
      }
    }
  }

  _startSessionLoops(ep) {
    this._pingTimer = setInterval(() => {
      if (ep !== this.epoch || !this.connected) return;
      if (!this._isNetworkSuitable()) {
        this._disconnect(true, 'Paused · slow network');
        return;
      }
      this._pingSentAt = performance.now();
      this._sendRaw(new Uint8Array([0xC0, 0x00]));
      if (this._pingTimeout) clearTimeout(this._pingTimeout);
      this._pingTimeout = setTimeout(() => {
        if (ep !== this.epoch || !this.connected) return;
        this._handleConnectionFailure(ep, 'Network quality dropped');
      }, 8000);
    }, 25000);

    this._refreshTimer = setInterval(() => {
      if (ep !== this.epoch || !this.connected) return;
      this._publishSelfState();
    }, 45000);

    this._pruneTimer = setInterval(() => {
      if (ep !== this.epoch) return;
      const now = Date.now();
      let removed = false;
      for (const [id, info] of this._peers.entries()) {
        if (now - info.ts > 150000) {
          this._peers.delete(id);
          this.cb.onPeerRemove(id);
          removed = true;
        }
      }
      if (removed) {
        this.cb.onCountChange(this._peers.size);
        this._updateConnectedStatus();
      }
    }, 15000);
  }

  _handlePeerMessage(topic, payload) {
    const prefix = `${this._getTopicPrefix()}/`;
    if (!topic.startsWith(prefix)) return;
    const remoteId = topic.slice(prefix.length);
    if (!remoteId || remoteId === this.peerId || remoteId.includes('/')) return;

    if (!payload || !payload.trim()) {
      if (this._peers.delete(remoteId)) {
        this.cb.onPeerRemove(remoteId);
        this.cb.onCountChange(this._peers.size);
        this._updateConnectedStatus();
      }
      return;
    }

    try {
      const data = JSON.parse(payload);
      const ts = Number(data && data.ts);
      const now = Date.now();
      if (!Number.isFinite(ts) || now - ts > 150000 || ts - now > 300000) return;
      const lit = Boolean(data && data.lit);
      const isNew = !this._peers.has(remoteId);
      if (isNew && this._peers.size >= 60) return;

      this._peers.set(remoteId, { lit, ts: Math.min(ts, now) });
      this.cb.onPeerUpdate(remoteId, lit, isNew);
      if (isNew) {
        this.cb.onCountChange(this._peers.size);
        this._updateConnectedStatus();
      }
    } catch (_) {}
  }
}

/* --------------------------------------------------------------------------
   5. LOW-OVERHEAD MULTI-SOURCE PRESENCE ENGINE
      - Pre-parse Wikimedia SSE throttling (>97% less JSON.parse & GC churn)
      - Smart Auto Constellation cascade (1 live stream instead of 4 at once)
      - Zero memory leaks (Set-based handle cleanup) & visibility sleep gate
   -------------------------------------------------------------------------- */

class PresenceEngine {
  constructor(callbacks) {
    this.cb = callbacks;
    this.switchEpoch = 0;
    this.currentSource = 'auto';
    this.customUrl = '';
    this.customKey = 'occupancy';
    this._suspended = false;

    this._eventSources = new Set();
    this._abortControllers = new Set();
    this._intervals = new Set();
    this._timeouts = new Set();
    this._jsonpCleanups = new Set();
    this._activeProviders = new Set();
    this._recentEvents = [];
    this._exactCount = null;
    this._seenIds = new Set();
    this._seSiteIndex = 0;
    this._seSites = ['math', 'physics', 'academia', 'tex', 'cs'];
  }

  configureCustom(url, key) {
    this.customUrl = String(url || '').trim();
    this.customKey = String(key || '').trim();
  }

  setSuspended(suspended) {
    this._suspended = !!suspended;
    if (!this._suspended) {
      this._refreshHudCount();
    }
  }

  switchSource(sourceId) {
    const validId = SOURCES[sourceId] ? sourceId : 'auto';
    this.switchEpoch += 1;
    const epoch = this.switchEpoch;
    this.currentSource = validId;

    this._teardownAll();
    this._activeProviders.clear();
    this._recentEvents = [];
    this._exactCount = null;
    this._seenIds.clear();

    const meta = SOURCES[validId];
    this.cb.onSlew(meta);
    this.cb.onStatus({
      tuning: true,
      label: `Tuning · ${meta.shortName}`,
      color: meta.color,
      count: 0
    });

    if (validId === 'auto') {
      this._startAutoConstellation(epoch);
    } else if (validId === 'wikimedia') {
      this._startWikimedia(epoch, false);
    } else if (validId === 'codeforces') {
      this._startCodeforces(epoch, false);
    } else if (validId === 'stackexchange') {
      this._startStackExchange(epoch, false);
    } else if (validId === 'crossref') {
      this._startCrossref(epoch, false);
    } else if (validId === 'hackernews') {
      this._startHackerNews(epoch);
    } else if (validId === 'custom') {
      this._startCustomLibrary(epoch);
    } else {
      this._startCircadian(epoch, false);
    }

    this._addInterval(() => {
      if (epoch !== this.switchEpoch || this._suspended) return;
      this._refreshHudCount();
    }, 3500);
  }

  _teardownAll() {
    for (const es of this._eventSources) {
      try { es.close(); } catch (_) {}
    }
    this._eventSources.clear();

    for (const ac of this._abortControllers) {
      try { ac.abort(); } catch (_) {}
    }
    this._abortControllers.clear();

    for (const id of this._intervals) clearInterval(id);
    this._intervals.clear();

    for (const id of this._timeouts) clearTimeout(id);
    this._timeouts.clear();

    for (const fn of this._jsonpCleanups) {
      try { fn(); } catch (_) {}
    }
    this._jsonpCleanups.clear();
  }

  _addInterval(fn, ms) {
    const id = setInterval(fn, ms);
    this._intervals.add(id);
    return id;
  }

  _addTimeout(fn, ms) {
    const id = setTimeout(() => {
      this._timeouts.delete(id);
      fn();
    }, ms);
    this._timeouts.add(id);
    return id;
  }

  _clearTimeout(id) {
    if (id != null) {
      clearTimeout(id);
      this._timeouts.delete(id);
    }
  }

  _fetchTracked(url) {
    const ac = new AbortController();
    this._abortControllers.add(ac);
    return fetch(url, { signal: ac.signal }).finally(() => {
      this._abortControllers.delete(ac);
    });
  }

  _rememberId(id) {
    if (this._seenIds.has(id)) return false;
    this._seenIds.add(id);
    if (this._seenIds.size > 320) {
      const first = this._seenIds.values().next().value;
      if (first !== undefined) this._seenIds.delete(first);
    }
    return true;
  }

  _emitStar(epoch, sourceId, murmurText) {
    if (epoch !== this.switchEpoch || this._suspended) return;
    const now = Date.now();
    this._recentEvents.push(now);
    const meta = SOURCES[sourceId] || SOURCES[this.currentSource] || SOURCES.auto;
    this.cb.onStarEvent({
      sourceId,
      rgb: meta.rgb,
      color: meta.color
    });
    if (murmurText) {
      this.cb.onMurmur(murmurText);
    }
  }

  _markLive(epoch, providerName) {
    if (epoch !== this.switchEpoch) return;
    this._activeProviders.add(providerName);
    this._refreshHudCount();
  }

  _refreshHudCount() {
    const meta = SOURCES[this.currentSource] || SOURCES.auto;
    const now = Date.now();
    while (this._recentEvents.length > 0 && now - this._recentEvents[0] > 180000) {
      this._recentEvents.shift();
    }

    if (this._exactCount !== null) {
      this.cb.onStatus({
        tuning: false,
        label: `${this._exactCount} present · ${meta.shortName}`,
        color: meta.color,
        count: this._exactCount
      });
      return;
    }

    if (this._activeProviders.size === 0) return;

    const activeStars = Math.max(this._recentEvents.length, this.cb.getStarCount ? this.cb.getStarCount() : 0);
    const displayNum = Math.max(1, activeStars);
    const suffix = this.currentSource === 'auto'
      ? (this._activeProviders.has('circadian') && this._activeProviders.size === 1 ? 'Circadian Sky' : 'Constellation')
      : meta.shortName;

    this.cb.onStatus({
      tuning: false,
      label: `${displayNum} alight · ${suffix}`,
      color: meta.color,
      count: displayNum
    });
  }

  /* -- Smart Low-Overhead Cascade (1 active stream instead of 4 parallel pollers) -- */
  _startAutoConstellation(epoch) {
    // 1) Try Wikimedia SSE first (pre-parse throttled)
    this._startWikimedia(epoch, true, () => {
      // Called ONLY if Wikimedia fails or times out (e.g., inside China)
      if (epoch !== this.switchEpoch) return;
      this._startCodeforces(epoch, true);
      this._startStackExchange(epoch, true);
      this._addTimeout(() => {
        if (epoch !== this.switchEpoch) return;
        if (this._activeProviders.size === 0) {
          this._startCircadian(epoch, true);
        }
      }, 6500);
    });
  }

  /* -- Wikimedia SSE with Pre-Parse Throttling (cuts JSON.parse & GC by >97%) -- */
  _startWikimedia(epoch, isAuto, onAutoFail) {
    if (typeof EventSource === 'undefined') {
      if (isAuto && onAutoFail) onAutoFail();
      else if (!isAuto) this._fallbackToCircadian(epoch, 'Wikimedia unavailable');
      return;
    }

    let gotFirst = false;
    let failed = false;
    let lastEmit = 0;

    const triggerFail = () => {
      if (failed || gotFirst || epoch !== this.switchEpoch) return;
      failed = true;
      try { es.close(); } catch (_) {}
      this._eventSources.delete(es);
      if (isAuto && onAutoFail) onAutoFail();
      else if (!isAuto) this._fallbackToCircadian(epoch, 'Wikimedia unreachable — using Circadian Sky');
    };

    const es = new EventSource('https://stream.wikimedia.org/v2/stream/recentchange');
    this._eventSources.add(es);

    const watchdog = this._addTimeout(triggerFail, 5500);

    es.onmessage = (ev) => {
      if (epoch !== this.switchEpoch || this._suspended) return;

      const now = Date.now();
      const minGap = isAuto ? 1800 : 850;
      // FAST PATH: Check throttle & bot flag BEFORE running JSON.parse!
      if (gotFirst && now - lastEmit < minGap) return;
      const raw = ev.data;
      if (typeof raw !== 'string' || raw.indexOf('"bot":true') !== -1) return;

      try {
        const data = JSON.parse(raw);
        if (!data || data.bot) return;
        if (!gotFirst) {
          gotFirst = true;
          this._clearTimeout(watchdog);
          this._markLive(epoch, 'wikimedia');
        }
        lastEmit = now;
        const wiki = data.server_name || data.wiki || 'wikipedia';
        const title = data.title ? String(data.title).slice(0, 64) : 'article';
        this._emitStar(epoch, 'wikimedia', `Wikimedia · ${wiki} · ${title}`);
      } catch (_) {}
    };

    es.onerror = () => {
      if (!gotFirst) triggerFail();
    };
  }

  _startCodeforces(epoch, isAuto) {
    const poll = (isInitial) => {
      if (epoch !== this.switchEpoch || (!isInitial && this._suspended)) return;
      const cbName = `__qs_cf_${epoch}_${Date.now()}_${Math.floor(Math.random() * 1e5)}`;
      const script = document.createElement('script');
      let settled = false;

      const cleanup = () => {
        this._jsonpCleanups.delete(cleanup);
        if (script.parentNode) script.parentNode.removeChild(script);
        try { delete window[cbName]; } catch (_) { window[cbName] = undefined; }
      };
      this._jsonpCleanups.add(cleanup);

      const failTimer = this._addTimeout(() => {
        if (settled) return;
        settled = true;
        cleanup();
        if (isInitial && !isAuto && this._activeProviders.size === 0) {
          this._fallbackToCircadian(epoch, 'Codeforces unreachable — using Circadian Sky');
        }
      }, 6500);

      window[cbName] = (payload) => {
        if (settled) return;
        settled = true;
        this._clearTimeout(failTimer);
        cleanup();
        if (epoch !== this.switchEpoch) return;
        if (!payload || payload.status !== 'OK' || !Array.isArray(payload.result)) return;

        this._markLive(epoch, 'codeforces');
        const fresh = [];
        for (const sub of payload.result) {
          if (!sub || !sub.id) continue;
          if (this._rememberId(`cf-${sub.id}`)) fresh.push(sub);
        }

        const cap = isInitial ? (isAuto ? 10 : 18) : (isAuto ? 5 : 8);
        const batch = fresh.slice(0, cap);
        batch.forEach((sub, idx) => {
          const delay = isInitial ? idx * 180 : idx * 900;
          this._addTimeout(() => {
            if (epoch !== this.switchEpoch) return;
            const prob = sub.problem ? `${sub.problem.contestId || ''}${sub.problem.index || ''} ${sub.problem.name || ''}`.trim() : 'problem';
            const lang = sub.programmingLanguage || 'code';
            this._emitStar(epoch, 'codeforces', `Codeforces · ${lang} · ${prob.slice(0, 56)}`);
          }, delay);
        });
      };

      script.onerror = () => {
        if (settled) return;
        settled = true;
        this._clearTimeout(failTimer);
        cleanup();
        if (isInitial && !isAuto && this._activeProviders.size === 0) {
          this._fallbackToCircadian(epoch, 'Codeforces unreachable — using Circadian Sky');
        }
      };

      script.src = `https://codeforces.com/api/problemset.recentStatus?count=25&jsonp=${cbName}`;
      document.head.appendChild(script);
    };

    poll(true);
    this._addInterval(() => poll(false), isAuto ? 32000 : 18000);
  }

  _startStackExchange(epoch, isAuto) {
    const poll = async (isInitial) => {
      if (epoch !== this.switchEpoch || (!isInitial && this._suspended)) return;
      const site = this._seSites[this._seSiteIndex % this._seSites.length];
      this._seSiteIndex += 1;
      try {
        const url = `https://api.stackexchange.com/2.3/questions?order=desc&sort=activity&pagesize=15&site=${site}`;
        const res = await this._fetchTracked(url);
        if (!res.ok) throw new Error('SE HTTP error');
        const json = await res.json();
        if (epoch !== this.switchEpoch) return;
        if (!json || !Array.isArray(json.items)) return;

        this._markLive(epoch, 'stackexchange');
        const fresh = json.items.filter((q) => q && q.question_id && this._rememberId(`se-${site}-${q.question_id}`));
        const batch = fresh.slice(0, isInitial ? (isAuto ? 8 : 16) : (isAuto ? 4 : 7));
        batch.forEach((q, idx) => {
          const delay = isInitial ? idx * 180 : idx * 1200;
          this._addTimeout(() => {
            if (epoch !== this.switchEpoch) return;
            const title = (q.title || 'question').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
            this._emitStar(epoch, 'stackexchange', `Stack Exchange (${site}) · ${title.slice(0, 62)}`);
          }, delay);
        });
      } catch (err) {
        if (err && err.name === 'AbortError') return;
        if (isInitial && !isAuto && this._activeProviders.size === 0) {
          this._fallbackToCircadian(epoch, 'Stack Exchange unreachable — using Circadian Sky');
        }
      }
    };

    poll(true);
    this._addInterval(() => poll(false), isAuto ? 42000 : 24000);
  }

  _startCrossref(epoch, isAuto) {
    const poll = async (isInitial) => {
      if (epoch !== this.switchEpoch || (!isInitial && this._suspended)) return;
      try {
        const url = 'https://api.crossref.org/works?sort=deposited&order=desc&rows=15&select=DOI,title,type';
        const res = await this._fetchTracked(url);
        if (!res.ok) throw new Error('Crossref HTTP error');
        const json = await res.json();
        if (epoch !== this.switchEpoch) return;
        const items = json && json.message && Array.isArray(json.message.items) ? json.message.items : [];
        if (items.length === 0) return;

        this._markLive(epoch, 'crossref');
        const fresh = items.filter((it) => it && it.DOI && this._rememberId(`cr-${it.DOI}`));
        const batch = fresh.slice(0, isInitial ? (isAuto ? 8 : 15) : (isAuto ? 3 : 6));
        batch.forEach((it, idx) => {
          const delay = isInitial ? idx * 190 : idx * 1400;
          this._addTimeout(() => {
            if (epoch !== this.switchEpoch) return;
            const rawTitle = Array.isArray(it.title) && it.title[0] ? it.title[0] : it.DOI;
            this._emitStar(epoch, 'crossref', `Crossref · ${String(rawTitle).slice(0, 64)}`);
          }, delay);
        });
      } catch (err) {
        if (err && err.name === 'AbortError') return;
        if (isInitial && !isAuto && this._activeProviders.size === 0) {
          this._fallbackToCircadian(epoch, 'Crossref unreachable — using Circadian Sky');
        }
      }
    };

    poll(true);
    this._addInterval(() => poll(false), isAuto ? 45000 : 30000);
  }

  _startHackerNews(epoch) {
    const poll = async (isInitial) => {
      if (epoch !== this.switchEpoch || (!isInitial && this._suspended)) return;
      try {
        const res = await this._fetchTracked('https://hacker-news.firebaseio.com/v0/updates.json');
        if (!res.ok) throw new Error('HN HTTP error');
        const data = await res.json();
        if (epoch !== this.switchEpoch) return;

        const items = Array.isArray(data && data.items) ? data.items : [];
        const profiles = Array.isArray(data && data.profiles) ? data.profiles : [];
        this._markLive(epoch, 'hackernews');

        const freshItems = [];
        for (const id of items) {
          if (this._rememberId(`hn-i-${id}`)) freshItems.push(id);
        }
        const freshProfiles = [];
        for (const user of profiles) {
          if (this._rememberId(`hn-p-${user}`)) freshProfiles.push(user);
        }

        const totalNew = freshItems.length + freshProfiles.length;
        const countToSpawn = isInitial ? clamp(totalNew, 16, 22) : clamp(totalNew, 1, 9);
        const spanMs = isInitial ? 3000 : 6500;

        for (let i = 0; i < countToSpawn; i += 1) {
          const delay = Math.round((i / Math.max(1, countToSpawn)) * spanMs);
          const profileHint = freshProfiles[i % Math.max(1, freshProfiles.length)];
          this._addTimeout(() => {
            if (epoch !== this.switchEpoch) return;
            const whisper = profileHint ? `HN · @${profileHint} active` : null;
            this._emitStar(epoch, 'hackernews', whisper);
          }, delay);
        }

        if (freshItems.length > 0 && this.cb.wantsMurmur && this.cb.wantsMurmur()) {
          const pickId = freshItems[0];
          this._fetchTracked(`https://hacker-news.firebaseio.com/v0/item/${pickId}.json`)
            .then((r) => (r.ok ? r.json() : null))
            .then((item) => {
              if (epoch !== this.switchEpoch || !item) return;
              const author = item.by ? `@${item.by}` : 'reader';
              const detail = item.title
                ? String(item.title).slice(0, 62)
                : (item.type === 'comment' ? 'comment' : 'discussion');
              this.cb.onMurmur(`HN · ${author} · ${detail}`);
            })
            .catch(() => {});
        }
      } catch (err) {
        if (err && err.name === 'AbortError') return;
        if (isInitial && this._activeProviders.size === 0) {
          this._fallbackToCircadian(epoch, 'Hacker News unreachable — using Circadian Sky');
        }
      }
    };

    poll(true);
    this._addInterval(() => poll(false), 12000);
  }

  _startCustomLibrary(epoch) {
    if (!this.customUrl) {
      this._fallbackToCircadian(epoch, 'Add a Custom JSON URL in Settings');
      return;
    }

    const poll = async (isInitial) => {
      if (epoch !== this.switchEpoch || (!isInitial && this._suspended)) return;
      try {
        const res = await this._fetchTracked(this.customUrl);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = await res.json();
        if (epoch !== this.switchEpoch) return;

        const val = getNestedValue(json, this.customKey);
        const num = Number(val);
        if (!Number.isFinite(num) || num < 0) throw new Error('Occupancy key not numeric');

        this._exactCount = Math.round(num);
        this._markLive(epoch, 'custom');
        this.cb.onExactCount(this._exactCount, SOURCES.custom);
        this.cb.onMurmur(`Custom Library · ${this._exactCount} people currently inside`);
      } catch (err) {
        if (err && err.name === 'AbortError') return;
        if (isInitial) {
          this._fallbackToCircadian(epoch, 'Custom URL failed (check CORS or key)');
        }
      }
    };

    poll(true);
    this._addInterval(() => poll(false), 30000);
  }

  _startCircadian(epoch, isAutoFallback) {
    this._markLive(epoch, 'circadian');
    const utcHour = new Date().getUTCHours() + new Date().getUTCMinutes() / 60;
    const wave = 0.5 + 0.5 * Math.sin(((utcHour - 6) / 24) * Math.PI * 2);
    const initialStars = Math.round(20 + wave * 20);

    for (let i = 0; i < initialStars; i += 1) {
      this._addTimeout(() => {
        if (epoch !== this.switchEpoch) return;
        this._emitStar(epoch, 'circadian', i === 0 ? (isAutoFallback ? 'Offline Circadian Sky · ambient constellation' : 'Circadian Quiet Sky · serene ambient presence') : null);
      }, i * 120);
    }

    this._addInterval(() => {
      if (epoch !== this.switchEpoch || this._suspended) return;
      this._emitStar(epoch, 'circadian', null);
    }, 3600);
  }

  _fallbackToCircadian(epoch, notice) {
    if (epoch !== this.switchEpoch) return;
    if (notice) this.cb.onMurmur(notice);
    this._startCircadian(epoch, true);
  }
}

/* --------------------------------------------------------------------------
   6. ULTRA-LIGHT STARFIELD RENDERER
      - Pre-cached 256px sky & horizon canvases (zero per-frame full-screen gradients)
      - Pre-cached Anchor, Companion & Mote sprites (zero per-frame createRadialGradient)
      - Batched dust & filament passes (zero per-frame rgba() string churn)
      - Frame-rate cap, DPR scaling & true 0%-CPU sleep when hidden without PiP
      - Direct tiny-canvas PiP rendering when main tab is hidden
   -------------------------------------------------------------------------- */

const DUST_STYLES = [
  'rgba(202, 218, 255, 0.11)',
  'rgba(202, 218, 255, 0.19)',
  'rgba(202, 218, 255, 0.27)'
];

class StarfieldRenderer {
  constructor(canvas, options) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.showFilaments = options.showFilaments !== false;
    this.profile = PERF_PROFILES[options.perfMode] || PERF_PROFILES.eco;

    this.isLit = false;
    this.litBlend = 0;
    this.time = 0;
    this.lastStepAt = performance.now();
    this.lastRenderAt = 0;
    this.lastPipRenderAt = 0;
    this.errorThrottleAt = 0;

    this.width = Math.max(1, window.innerWidth);
    this.height = Math.max(1, window.innerHeight);
    this.dpr = 1;

    this.stars = [];
    this.companions = new Map();
    this.bgDust = [];
    this.ripples = [];
    this.slewWaves = [];
    this.spriteCache = new Map();

    // Scheduling & PiP state
    this.rafId = null;
    this.bgPipTimer = null;
    this.pipTargetCanvas = null;
    this.pipTargetCtx = null;
    this.pipActive = false;
    this.modalPaused = false;

    this._createStaticBackdrops();
    this._createPreRenderedSprites();
    this.resize();
    this._initBackgroundDust();
    this._syncScheduling();
  }

  _createStaticBackdrops() {
    // Tiny 256x256 pre-rendered nocturnal sky (upscales smoothly via bilinear GPU filter, ~0.25 MB RAM)
    const sky = document.createElement('canvas');
    sky.width = 256;
    sky.height = 256;
    const sc = sky.getContext('2d', { alpha: false });
    const g1 = sc.createRadialGradient(128, 115, 0, 128, 128, 200);
    g1.addColorStop(0, '#0c142c');
    g1.addColorStop(0.55, '#070b1a');
    g1.addColorStop(1, '#04060f');
    sc.fillStyle = g1;
    sc.fillRect(0, 0, 256, 256);

    const gCoolHor = sc.createRadialGradient(128, 272, 0, 128, 272, 170);
    gCoolHor.addColorStop(0, 'rgba(30, 42, 88, 0.24)');
    gCoolHor.addColorStop(1, 'rgba(5, 8, 20, 0)');
    sc.fillStyle = gCoolHor;
    sc.fillRect(0, 0, 256, 256);
    this.bgSkyCanvas = sky;

    // Tiny 256x128 warm horizon glow overlay composited by globalAlpha = litBlend
    const warm = document.createElement('canvas');
    warm.width = 256;
    warm.height = 128;
    const wc = warm.getContext('2d');
    const gWarm = wc.createRadialGradient(128, 136, 0, 128, 136, 155);
    gWarm.addColorStop(0, 'rgba(78, 66, 46, 0.42)');
    gWarm.addColorStop(0.55, 'rgba(58, 48, 36, 0.16)');
    gWarm.addColorStop(1, 'rgba(5, 8, 20, 0)');
    wc.fillStyle = gWarm;
    wc.fillRect(0, 0, 256, 128);
    this.bgWarmCanvas = warm;
  }

  _makeRadialSprite(size, stops) {
    const off = document.createElement('canvas');
    off.width = size;
    off.height = size;
    const g = off.getContext('2d');
    const c = size * 0.5;
    const grad = g.createRadialGradient(c, c, 0, c, c, c);
    for (const [offset, color] of stops) {
      grad.addColorStop(offset, color);
    }
    g.fillStyle = grad;
    g.fillRect(0, 0, size, size);
    return off;
  }

  _createPreRenderedSprites() {
    this.sprites = {
      // Anchor star cool resting pearl (halo + corona + core in 1 drawImage!)
      anchorCool: this._makeRadialSprite(160, [
        [0.0,  'rgba(255, 255, 255, 1.0)'],
        [0.05, 'rgba(236, 243, 255, 0.96)'],
        [0.14, 'rgba(215, 226, 252, 0.46)'],
        [0.34, 'rgba(180, 198, 244, 0.18)'],
        [0.64, 'rgba(155, 178, 236, 0.06)'],
        [1.0,  'rgba(0, 0, 0, 0)']
      ]),
      // Anchor star warm incandescent ivory-gold
      anchorWarm: this._makeRadialSprite(160, [
        [0.0,  'rgba(255, 255, 255, 1.0)'],
        [0.06, 'rgba(255, 246, 220, 0.98)'],
        [0.16, 'rgba(252, 222, 162, 0.62)'],
        [0.38, 'rgba(246, 204, 130, 0.24)'],
        [0.68, 'rgba(240, 186, 112, 0.08)'],
        [1.0,  'rgba(0, 0, 0, 0)']
      ]),
      // Companion star resting (silver-lavender)
      compRest: this._makeRadialSprite(64, [
        [0.0,  'rgba(255, 255, 255, 0.92)'],
        [0.16, 'rgba(214, 222, 248, 0.72)'],
        [0.42, 'rgba(196, 208, 245, 0.22)'],
        [1.0,  'rgba(0, 0, 0, 0)']
      ]),
      // Companion star lit (rose-champagne)
      compLit: this._makeRadialSprite(64, [
        [0.0,  'rgba(255, 255, 255, 1.0)'],
        [0.16, 'rgba(255, 232, 206, 0.92)'],
        [0.42, 'rgba(255, 198, 152, 0.36)'],
        [0.72, 'rgba(255, 188, 144, 0.10)'],
        [1.0,  'rgba(0, 0, 0, 0)']
      ]),
      // Orbiting stardust motes
      moteCool: this._makeRadialSprite(16, [
        [0.0, 'rgba(255, 255, 255, 0.92)'],
        [0.45, 'rgba(214, 228, 255, 0.42)'],
        [1.0, 'rgba(0, 0, 0, 0)']
      ]),
      moteWarm: this._makeRadialSprite(16, [
        [0.0, 'rgba(255, 250, 232, 0.96)'],
        [0.45, 'rgba(255, 218, 164, 0.48)'],
        [1.0, 'rgba(0, 0, 0, 0)']
      ])
    };
  }

  _getStarSprite(rgb) {
    const key = `${rgb[0]},${rgb[1]},${rgb[2]}`;
    if (this.spriteCache.has(key)) return this.spriteCache.get(key);

    // 48x48 uses 44% less memory than 64x64 while staying completely soft
    const size = 48;
    const off = this._makeRadialSprite(size, [
      [0.0,  'rgba(255, 255, 255, 1.0)'],
      [0.15, `rgba(${Math.min(255, rgb[0] + 45)}, ${Math.min(255, rgb[1] + 45)}, ${Math.min(255, rgb[2] + 45)}, 0.92)`],
      [0.38, `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, 0.35)`],
      [0.70, `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, 0.08)`],
      [1.0,  'rgba(0, 0, 0, 0)']
    ]);
    this.spriteCache.set(key, off);
    return off;
  }

  setProfile(perfMode) {
    this.profile = PERF_PROFILES[perfMode] || PERF_PROFILES.eco;
    this.resize();
    this._initBackgroundDust();
    while (this.stars.length > this.profile.maxStars) {
      this.stars.shift();
    }
    this._syncScheduling();
  }

  resize() {
    this.width = Math.max(1, window.innerWidth);
    this.height = Math.max(1, window.innerHeight);
    this.dpr = Math.min(this.profile.maxDpr, window.devicePixelRatio || 1);
    this.canvas.width = Math.max(1, Math.floor(this.width * this.dpr));
    this.canvas.height = Math.max(1, Math.floor(this.height * this.dpr));
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    // Render one fresh frame immediately on resize
    if (!document.hidden) {
      this._renderToContext(this.ctx, this.width, this.height);
    }
  }

  _initBackgroundDust() {
    const count = this.profile.dustCount;
    this.bgDust = [];
    for (let i = 0; i < count; i += 1) {
      this.bgDust.push({
        nx: Math.random(),
        ny: Math.random(),
        sz: i % 3 === 0 ? 1.7 : 1.15,
        bucket: i % 3
      });
    }
  }

  setLit(lit) {
    const next = !!lit;
    if (next && !this.isLit) {
      this.ripples.push({
        nx: 0.5,
        ny: 0.5,
        radius: 14,
        maxRadius: Math.min(this.width, this.height) * 0.44,
        alpha: 0.52,
        rgb: [248, 217, 152],
        speed: 170
      });
    }
    this.isLit = next;
  }

  setShowFilaments(show) {
    this.showFilaments = !!show;
  }

  setModalPaused(paused) {
    this.modalPaused = !!paused;
    this._syncScheduling();
  }

  setPipTarget(targetCanvas, active) {
    this.pipTargetCanvas = targetCanvas || null;
    this.pipTargetCtx = targetCanvas ? targetCanvas.getContext('2d', { alpha: false }) : null;
    this.pipActive = !!active;
    if (this.pipTargetCanvas && this.pipTargetCtx) {
      this._renderToContext(this.pipTargetCtx, this.pipTargetCanvas.width, this.pipTargetCanvas.height);
    }
    this._syncScheduling();
  }

  onVisibilityChange() {
    this.lastStepAt = performance.now();
    this._syncScheduling();
  }

  /**
   * Central low-power scheduler:
   * - Hidden & no PiP: 0 timers, 0 rAF -> ~0% CPU.
   * - Hidden & PiP active: lightweight interval rendering ONLY the tiny PiP canvas.
   * - Visible & modal covering screen (no PiP): paused -> ~0% CPU.
   * - Visible: rAF gated strictly to profile.fps (20 / 30 / 60 FPS).
   */
  _syncScheduling() {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.bgPipTimer !== null) {
      clearInterval(this.bgPipTimer);
      this.bgPipTimer = null;
    }

    if (document.hidden) {
      if (this.pipActive && this.pipTargetCanvas && this.pipTargetCtx) {
        const intervalMs = Math.max(50, Math.round(1000 / this.profile.pipFps));
        this.lastStepAt = performance.now();
        this.bgPipTimer = setInterval(() => {
          if (!this.pipActive || !this.pipTargetCanvas || !this.pipTargetCtx) return;
          try {
            const now = performance.now();
            const dt = clamp((now - this.lastStepAt) / 1000, 0, 0.15);
            this.lastStepAt = now;
            this._update(dt);
            this._renderToContext(this.pipTargetCtx, this.pipTargetCanvas.width, this.pipTargetCanvas.height);
          } catch (_) {}
        }, intervalMs);
      }
      return;
    }

    if (this.modalPaused && !this.pipActive) {
      return;
    }

    const frameInterval = 1000 / this.profile.fps;
    const pipInterval = 1000 / this.profile.pipFps;
    this.lastStepAt = performance.now();

    const tick = (now) => {
      this.rafId = null;
      if (document.hidden || (this.modalPaused && !this.pipActive)) return;

      if (now - this.lastRenderAt >= frameInterval - 1.5) {
        try {
          const dt = clamp((now - this.lastStepAt) / 1000, 0, 0.12);
          this.lastStepAt = now;
          this.lastRenderAt = now;
          this._update(dt);
          if (!this.modalPaused) {
            this._renderToContext(this.ctx, this.width, this.height);
          }
          if (this.pipActive && this.pipTargetCanvas && this.pipTargetCtx && (now - this.lastPipRenderAt >= pipInterval - 1.5)) {
            this.lastPipRenderAt = now;
            this._renderToContext(this.pipTargetCtx, this.pipTargetCanvas.width, this.pipTargetCanvas.height);
          }
        } catch (err) {
          if (now - this.errorThrottleAt > 5000) {
            this.errorThrottleAt = now;
            console.error('[Quiet Sky Render Guard]', err);
          }
        }
      }
      this.rafId = requestAnimationFrame(tick);
    };

    this.rafId = requestAnimationFrame(tick);
  }

  getActiveStarCount() {
    let n = 0;
    for (const s of this.stars) {
      if (!s.dissolving) n += 1;
    }
    return n;
  }

  _companionCoords(comp, w, h) {
    const cx = w * 0.5;
    const cy = h * 0.5;
    const rx = Math.max(64, w * 0.43);
    const ry = Math.max(54, h * 0.41);
    const minDim = Math.max(110, Math.min(w, h));
    const innerPad = Math.max(46, minDim * 0.21);

    const xSpan = Math.max(16, rx - innerPad);
    const ySpan = Math.max(16, ry - innerPad);
    const px = cx + Math.cos(comp.angle) * (innerPad + comp.radialT * xSpan);
    const py = cy + Math.sin(comp.angle) * (innerPad + comp.radialT * ySpan);
    const padX = Math.min(28, w * 0.08);
    const padY = Math.min(44, h * 0.12);
    return {
      x: clamp(px, padX, Math.max(padX + 1, w - padX)),
      y: clamp(py, padY, Math.max(padY + 1, h - padY))
    };
  }

  upsertCompanion(peerId, lit) {
    const existing = this.companions.get(peerId);
    if (existing) {
      const becameLit = !existing.lit && lit;
      existing.lit = !!lit;
      existing.leaving = false;
      if (becameLit) {
        const pos = this._companionCoords(existing, this.width, this.height);
        this.ripples.push({
          nx: pos.x / Math.max(1, this.width),
          ny: pos.y / Math.max(1, this.height),
          radius: 8,
          maxRadius: 46,
          alpha: 0.44,
          rgb: [255, 206, 160],
          speed: 44
        });
      }
      return;
    }

    const h1 = hashString32(peerId);
    const h2 = hashString32(`r:${peerId}`);
    const comp = {
      id: peerId,
      lit: !!lit,
      litBlend: lit ? 1 : 0,
      angle: ((h1 % 3600) / 3600) * Math.PI * 2,
      radialT: ((h2 % 1000) / 1000),
      phase: ((h1 ^ h2) % 628) / 100,
      orbitDir: (h1 & 1) ? 1 : -1,
      alpha: 0,
      leaving: false
    };
    this.companions.set(peerId, comp);

    const pos = this._companionCoords(comp, this.width, this.height);
    this.ripples.push({
      nx: pos.x / Math.max(1, this.width),
      ny: pos.y / Math.max(1, this.height),
      radius: 5,
      maxRadius: lit ? 44 : 28,
      alpha: lit ? 0.42 : 0.22,
      rgb: lit ? [255, 206, 160] : [206, 218, 248],
      speed: 36
    });
  }

  removeCompanion(peerId) {
    const comp = this.companions.get(peerId);
    if (comp) comp.leaving = true;
  }

  fadeOutAllCompanions() {
    for (const comp of this.companions.values()) {
      comp.leaving = true;
    }
  }

  triggerSlew(sourceMeta) {
    for (const s of this.stars) {
      s.dissolving = true;
      s.dissolveAge = 0;
    }
    this.slewWaves.push({
      radius: 12,
      maxRadius: Math.hypot(this.width, this.height) * 0.62,
      rgb: (sourceMeta && sourceMeta.rgb) || [200, 220, 255],
      alpha: 0.34
    });
  }

  spawnPresenceStar(rgb) {
    const cx = this.width * 0.5;
    const cy = this.height * 0.5;
    const minDim = Math.max(120, Math.min(this.width, this.height));

    let x = cx;
    let y = cy;
    for (let attempt = 0; attempt < 8; attempt += 1) {
      x = this.width * (0.06 + Math.random() * 0.88);
      y = this.height * (0.08 + Math.random() * 0.84);
      if (Math.hypot(x - cx, y - cy) > Math.max(76, minDim * 0.16)) break;
    }

    const layer = Math.random() < 0.32 ? 0 : (Math.random() < 0.68 ? 1 : 2);
    const baseSize = layer === 0 ? 7.5 : (layer === 1 ? 11.5 : 15.5);
    const driftSpeed = (layer + 1) * 1.5;
    const angle = Math.random() * Math.PI * 2;
    const nx = x / Math.max(1, this.width);
    const ny = y / Math.max(1, this.height);

    const star = {
      nx,
      ny,
      vx: Math.cos(angle) * driftSpeed,
      vy: Math.sin(angle) * driftSpeed,
      layer,
      size: baseSize * (0.82 + Math.random() * 0.38),
      rgb: rgb || [200, 220, 255],
      age: 0,
      life: 110 + Math.random() * 90,
      twinklePhase: Math.random() * Math.PI * 2,
      twinkleSpeed: 0.7 + Math.random() * 1.0,
      dissolving: false,
      dissolveAge: 0
    };

    this.stars.push(star);

    if (this.ripples.length < 18) {
      this.ripples.push({
        nx,
        ny,
        radius: 2,
        maxRadius: 22 + layer * 8,
        alpha: 0.30,
        rgb: star.rgb,
        speed: 28
      });
    }

    if (this.stars.length > this.profile.maxStars) {
      for (const s of this.stars) {
        if (!s.dissolving) {
          s.dissolving = true;
          s.dissolveAge = 0;
          break;
        }
      }
    }
  }

  syncExactCount(targetCount, rgb) {
    const desired = clamp(Math.round(targetCount), 0, this.profile.maxStars);
    const active = this.stars.filter((s) => !s.dissolving);
    if (active.length < desired) {
      const toAdd = Math.min(desired - active.length, 24);
      for (let i = 0; i < toAdd; i += 1) {
        this.spawnPresenceStar(rgb);
      }
    } else if (active.length > desired) {
      const excess = active.length - desired;
      for (let i = 0; i < excess; i += 1) {
        active[i].dissolving = true;
        active[i].dissolveAge = 0;
      }
    }
  }

  isPointOnAnchor(clientX, clientY) {
    const cx = this.width * 0.5;
    const cy = this.height * 0.5;
    return Math.hypot(clientX - cx, clientY - cy) <= 58;
  }

  _update(dt) {
    this.time += dt;

    const targetBlend = this.isLit ? 1 : 0;
    this.litBlend += (targetBlend - this.litBlend) * clamp(dt * 2.4, 0, 1);

    const w = Math.max(1, this.width);
    const h = Math.max(1, this.height);

    for (let i = this.stars.length - 1; i >= 0; i -= 1) {
      const s = this.stars[i];
      s.age += dt;
      s.nx += (s.vx * dt) / w;
      s.ny += (s.vy * dt) / h;

      if (s.nx < 0.02) s.nx = 0.98;
      else if (s.nx > 0.98) s.nx = 0.02;
      if (s.ny < 0.03) s.ny = 0.97;
      else if (s.ny > 0.97) s.ny = 0.03;

      if (s.dissolving) {
        s.dissolveAge += dt;
        if (s.dissolveAge >= 0.75) this.stars.splice(i, 1);
      } else if (s.age >= s.life) {
        s.dissolving = true;
        s.dissolveAge = 0;
      }
    }

    for (const [id, comp] of this.companions.entries()) {
      const targetAlpha = comp.leaving ? 0 : 1;
      comp.alpha += (targetAlpha - comp.alpha) * clamp(dt * (comp.leaving ? 1.8 : 2.2), 0, 1);
      const targetLit = comp.lit ? 1 : 0;
      comp.litBlend += (targetLit - comp.litBlend) * clamp(dt * 2.2, 0, 1);
      if (comp.leaving && comp.alpha < 0.015) {
        this.companions.delete(id);
      }
    }

    for (let i = this.ripples.length - 1; i >= 0; i -= 1) {
      const rp = this.ripples[i];
      rp.radius += rp.speed * dt;
      if (rp.radius >= rp.maxRadius) this.ripples.splice(i, 1);
    }

    for (let i = this.slewWaves.length - 1; i >= 0; i -= 1) {
      const sw = this.slewWaves[i];
      sw.radius += 520 * dt;
      if (sw.radius >= sw.maxRadius) this.slewWaves.splice(i, 1);
    }
  }

  _renderToContext(ctx, w, h) {
    const cx = w * 0.5;
    const cy = h * 0.5;
    const isSmall = w < 480;
    const scale = isSmall ? clamp(w / 620, 0.45, 0.85) : 1;

    // 1. Pre-cached Nocturnal Sky Backdrop (1 drawImage, zero gradient allocations)
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.drawImage(this.bgSkyCanvas, 0, 0, w, h);

    // 2. Pre-cached Warm Horizon Glow (blended only when litBlend > 0.01)
    if (this.litBlend > 0.01) {
      ctx.globalAlpha = clamp(this.litBlend, 0, 1);
      ctx.drawImage(this.bgWarmCanvas, 0, h * 0.42, w, h * 0.58);
      ctx.globalAlpha = 1;
    }

    // 3. Batched Deep-Field Background Dust (3 fillStyle sets, zero arc/string churn)
    for (let b = 0; b < 3; b += 1) {
      ctx.fillStyle = DUST_STYLES[b];
      for (let i = 0; i < this.bgDust.length; i += 1) {
        const d = this.bgDust[i];
        if (d.bucket !== b) continue;
        ctx.fillRect(d.nx * w, d.ny * h, d.sz, d.sz);
      }
    }

    // 4. Batched Constellation Filaments (squared distance, 2 stroke calls total)
    if (this.showFilaments && !isSmall && this.stars.length > 1) {
      const maxDist = clamp(Math.min(w, h) * 0.155, 85, 160);
      const maxDistSq = maxDist * maxDist;
      const halfDistSq = maxDistSq * 0.36;
      const starCount = this.stars.length;

      ctx.lineWidth = 0.65;
      ctx.beginPath();
      let hasNear = false;
      const farSegs = [];

      for (let i = 0; i < starCount; i += 1) {
        const a = this.stars[i];
        if (a.dissolving || a.age < 0.8) continue;
        const ax = a.nx * w;
        const ay = a.ny * h;
        let links = 0;
        for (let j = i + 1; j < starCount && links < 2; j += 1) {
          const b = this.stars[j];
          if (b.dissolving || b.layer !== a.layer || b.age < 0.8) continue;
          const bx = b.nx * w;
          const by = b.ny * h;
          const dx = ax - bx;
          const dy = ay - by;
          const dSq = dx * dx + dy * dy;
          if (dSq < maxDistSq) {
            if (dSq < halfDistSq) {
              ctx.moveTo(ax, ay);
              ctx.lineTo(bx, by);
              hasNear = true;
            } else {
              farSegs.push(ax, ay, bx, by);
            }
            links += 1;
          }
        }
      }
      if (hasNear) {
        ctx.strokeStyle = 'rgba(196, 216, 255, 0.095)';
        ctx.stroke();
      }
      if (farSegs.length > 0) {
        ctx.beginPath();
        for (let k = 0; k < farSegs.length; k += 4) {
          ctx.moveTo(farSegs[k], farSegs[k + 1]);
          ctx.lineTo(farSegs[k + 2], farSegs[k + 3]);
        }
        ctx.strokeStyle = 'rgba(196, 216, 255, 0.045)';
        ctx.stroke();
      }
    }

    // 5. Celestial Slew Waves
    for (let i = 0; i < this.slewWaves.length; i += 1) {
      const sw = this.slewWaves[i];
      const prog = clamp(sw.radius / Math.max(1, sw.maxRadius), 0, 1);
      const a = sw.alpha * (1 - prog) * (1 - prog);
      ctx.strokeStyle = `rgba(${sw.rgb[0]},${sw.rgb[1]},${sw.rgb[2]},${a.toFixed(2)})`;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(cx, cy, safeRadius(sw.radius * scale), 0, Math.PI * 2);
      ctx.stroke();
    }

    // 6. Gossamer Ripples
    for (let i = 0; i < this.ripples.length; i += 1) {
      const rp = this.ripples[i];
      const prog = clamp(rp.radius / Math.max(1, rp.maxRadius), 0, 1);
      const a = rp.alpha * (1 - prog) * (1 - prog);
      ctx.strokeStyle = `rgba(${rp.rgb[0]},${rp.rgb[1]},${rp.rgb[2]},${a.toFixed(2)})`;
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.arc(rp.nx * w, rp.ny * h, safeRadius(rp.radius * scale), 0, Math.PI * 2);
      ctx.stroke();
    }

    // 7. Background Data-Source Spectral Star Orbs (Additive Blending)
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < this.stars.length; i += 1) {
      const s = this.stars[i];
      const fadeIn = clamp(s.age / 1.1, 0, 1);
      const fadeOut = s.dissolving ? clamp(1 - s.dissolveAge / 0.75, 0, 1) : 1;
      const kindleBoost = s.age < 1.6 ? 1 + (1 - s.age / 1.6) * 0.5 : 1;
      const twinkle = 0.84 + 0.16 * Math.sin(this.time * s.twinkleSpeed + s.twinklePhase);
      const alpha = fadeIn * fadeOut * twinkle * (0.56 + s.layer * 0.15);
      if (alpha <= 0.01) continue;

      const sprite = this._getStarSprite(s.rgb);
      const drawSize = safeRadius(s.size * 2.05 * kindleBoost * scale);
      const x = s.nx * w;
      const y = s.ny * h;
      ctx.globalAlpha = clamp(alpha, 0, 1);
      ctx.drawImage(sprite, x - drawSize * 0.5, y - drawSize * 0.5, drawSize, drawSize);
    }
    ctx.globalAlpha = 1;

    // 8. Live Quiet Sky Companion Stars (Pre-Cached Sprites + Signature Ring)
    this._renderCompanionStars(ctx, w, h, scale);

    // 9. Central Anchor Star (Pre-Cached Celestial Pearl + Twin Airy Rings)
    this._renderAnchorStar(ctx, cx, cy, scale);

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  _renderCompanionStars(ctx, w, h, scale) {
    if (this.companions.size === 0) return;

    for (const comp of this.companions.values()) {
      const a = clamp(comp.alpha, 0, 1);
      if (a <= 0.01) continue;

      const pos = this._companionCoords(comp, w, h);
      const breath = 0.5 + 0.5 * Math.sin(this.time * 0.85 + comp.phase);
      const lb = comp.litBlend;

      // Cross-blend pre-cached resting & lit sprites (zero createRadialGradient!)
      const glowDiam = safeRadius((26 + lb * 28 + breath * (3 + lb * 4)) * scale);
      const halfG = glowDiam * 0.5;
      if (lb < 0.99) {
        ctx.globalAlpha = clamp(a * (1 - lb), 0, 1);
        ctx.drawImage(this.sprites.compRest, pos.x - halfG, pos.y - halfG, glowDiam, glowDiam);
      }
      if (lb > 0.01) {
        ctx.globalAlpha = clamp(a * lb, 0, 1);
        ctx.drawImage(this.sprites.compLit, pos.x - halfG, pos.y - halfG, glowDiam, glowDiam);
      }

      // Signature concentric ring
      const ringR = safeRadius((9.5 + lb * 4.2 + breath * 1.1) * scale);
      ctx.globalAlpha = clamp(a * (0.18 + lb * 0.36 + breath * 0.04), 0, 1);
      ctx.lineWidth = lb > 0.3 ? 1.05 : 0.8;
      ctx.strokeStyle = lb > 0.4 ? '#ffd6ae' : '#ced8f8';
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, ringR, 0, Math.PI * 2);
      ctx.stroke();

      // Tiny orbiting stardust mote when companion's star is lit
      if (lb > 0.12) {
        const mAng = this.time * 0.28 * comp.orbitDir + comp.phase;
        const mx = pos.x + Math.cos(mAng) * ringR;
        const my = pos.y + Math.sin(mAng) * ringR;
        const mSz = 9 * scale;
        ctx.globalAlpha = clamp(a * lb * 0.92, 0, 1);
        ctx.drawImage(this.sprites.moteWarm, mx - mSz * 0.5, my - mSz * 0.5, mSz, mSz);
      }
    }
    ctx.globalAlpha = 1;
  }

  _renderAnchorStar(ctx, cx, cy, scale) {
    const breath = 0.5 + 0.5 * Math.sin((this.time * Math.PI * 2) / 7.0);
    const b = this.litBlend;

    // 1. Pre-cached Celestial Pearl glow (cross-fade cool & warm sprites — zero gradients!)
    const diam = safeRadius(((124 + b * 130) + breath * (16 + b * 24)) * scale);
    const half = diam * 0.5;
    if (b < 0.99) {
      ctx.globalAlpha = clamp(1 - b, 0, 1);
      ctx.drawImage(this.sprites.anchorCool, cx - half, cy - half, diam, diam);
    }
    if (b > 0.01) {
      ctx.globalAlpha = clamp(b, 0, 1);
      ctx.drawImage(this.sprites.anchorWarm, cx - half, cy - half, diam, diam);
    }

    // 2. Two Whisper-Thin Concentric Airy Interference Rings
    const ring1R = safeRadius((26 + b * 14 + breath * 2.2) * scale);
    const ring2R = safeRadius((44 + b * 22 + breath * 3.4) * scale);

    ctx.lineWidth = 1.05;
    ctx.strokeStyle = b > 0.45 ? '#fae0af' : '#ccd9fb';
    ctx.globalAlpha = clamp(0.13 + b * 0.23 + breath * 0.04, 0, 1);
    ctx.beginPath();
    ctx.arc(cx, cy, ring1R, 0, Math.PI * 2);
    ctx.stroke();

    ctx.lineWidth = 0.85;
    ctx.strokeStyle = b > 0.45 ? '#d9e3ff' : '#bfd2fc';
    ctx.globalAlpha = clamp(0.07 + b * 0.13 + breath * 0.03, 0, 1);
    ctx.beginPath();
    ctx.arc(cx, cy, ring2R, 0, Math.PI * 2);
    ctx.stroke();

    // 3. Four Slowly Orbiting Stardust Motes (pre-cached 16x16 sprite)
    const moteSprite = b > 0.45 ? this.sprites.moteWarm : this.sprites.moteCool;
    const motes = [
      { r: ring1R, speed: 0.16, offset: 0.4,  sz: 12 * scale, alpha: 0.35 + b * 0.55 },
      { r: ring1R, speed: 0.16, offset: 3.54, sz: 9.5 * scale, alpha: 0.25 + b * 0.45 },
      { r: ring2R, speed: -0.10, offset: 1.2, sz: 11 * scale, alpha: 0.22 + b * 0.48 },
      { r: ring2R, speed: -0.10, offset: 4.35, sz: 9 * scale, alpha: 0.18 + b * 0.38 }
    ];
    for (let i = 0; i < motes.length; i += 1) {
      const m = motes[i];
      const ang = this.time * m.speed + m.offset;
      const mx = cx + Math.cos(ang) * m.r;
      const my = cy + Math.sin(ang) * m.r;
      ctx.globalAlpha = clamp(m.alpha, 0, 1);
      ctx.drawImage(moteSprite, mx - m.sz * 0.5, my - m.sz * 0.5, m.sz, m.sz);
    }
    ctx.globalAlpha = 1;
  }
}

/* --------------------------------------------------------------------------
   7. LOW-CPU DUAL-ENGINE PICTURE-IN-PICTURE MANAGER
      - Document PiP renders at crisp 1x 360x240 directly (no 4K copy)
      - Video PiP captures a tiny 360x224 offscreen canvas at 12–15 FPS
        instead of encoding the full-screen canvas at 30 FPS (>90% less CPU)
   -------------------------------------------------------------------------- */

class PiPManager {
  constructor(videoEl, renderer, callbacks) {
    this.videoEl = videoEl;
    this.renderer = renderer;
    this.cb = callbacks;
    this.pipWindow = null;
    this.pipStatusEl = null;
    this.videoCanvas = null;
    this.active = false;
    this.stream = null;

    this.videoEl.addEventListener('leavepictureinpicture', () => {
      this._cleanupVideoPiP();
      this.active = false;
      this.renderer.setPipTarget(null, false);
      this.cb.onStateChange(false);
    });
  }

  async toggle() {
    if (this.active) {
      await this.close();
      return;
    }

    if (window.documentPictureInPicture && typeof window.documentPictureInPicture.requestWindow === 'function') {
      try {
        await this._openDocumentPiP();
        return;
      } catch (err) {
        console.warn('[Quiet Sky PiP] Document PiP unavailable, trying Video PiP:', err);
      }
    }

    const testCanvas = document.createElement('canvas');
    if (document.pictureInPictureEnabled && typeof testCanvas.captureStream === 'function') {
      try {
        await this._openVideoPiP();
        return;
      } catch (err) {
        console.warn('[Quiet Sky PiP] Video PiP failed:', err);
      }
    }

    this.cb.onNotice('Picture-in-Picture is not supported in this browser.');
  }

  async _openDocumentPiP() {
    const pipWin = await window.documentPictureInPicture.requestWindow({
      width: 340,
      height: 230
    });
    this.pipWindow = pipWin;
    const doc = pipWin.document;

    doc.title = 'Quiet Sky';
    const style = doc.createElement('style');
    style.textContent = `
      html, body {
        margin: 0; padding: 0; width: 100%; height: 100%;
        overflow: hidden; background: #050814;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        color: #edf2ff; user-select: none; cursor: pointer;
      }
      canvas { width: 100%; height: 100%; display: block; }
      .pip-badge {
        position: fixed; left: 10px; bottom: 10px;
        padding: 4px 10px; border-radius: 999px;
        background: rgba(8, 12, 28, 0.86);
        border: 1px solid rgba(196, 214, 255, 0.18);
        font-size: 11px; color: rgba(237, 242, 255, 0.88);
        pointer-events: none;
      }
    `;
    doc.head.appendChild(style);

    // Compact 360x240 buffer (72% fewer pixels than 680x480)
    const mirror = doc.createElement('canvas');
    mirror.width = 360;
    mirror.height = 240;
    doc.body.appendChild(mirror);

    const badge = doc.createElement('div');
    badge.className = 'pip-badge';
    badge.textContent = this._composeBadgeText();
    doc.body.appendChild(badge);
    this.pipStatusEl = badge;

    doc.body.title = 'Click anywhere to light or rest your star';
    doc.body.addEventListener('click', () => {
      this.cb.onToggleLit();
      this.syncStatus();
    });

    this.active = true;
    this.renderer.setPipTarget(mirror, true);
    this.cb.onStateChange(true);

    pipWin.addEventListener('pagehide', () => {
      this.renderer.setPipTarget(null, false);
      this.pipWindow = null;
      this.pipStatusEl = null;
      this.active = false;
      this.cb.onStateChange(false);
    });
  }

  async _openVideoPiP() {
    // Tiny dedicated offscreen canvas for Video PiP cuts video encoding CPU & RAM by >90%
    const vc = document.createElement('canvas');
    vc.width = 360;
    vc.height = 224;
    this.videoCanvas = vc;

    this.active = true;
    this.renderer.setPipTarget(vc, true);

    const fps = this.renderer.profile ? this.renderer.profile.pipFps : 12;
    this.stream = vc.captureStream(fps);
    this.videoEl.srcObject = this.stream;
    await this.videoEl.play();
    await this.videoEl.requestPictureInPicture();
    this.cb.onStateChange(true);
  }

  _cleanupVideoPiP() {
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    this.videoEl.srcObject = null;
    if (this.videoCanvas) {
      this.videoCanvas.width = 0;
      this.videoCanvas.height = 0;
      this.videoCanvas = null;
    }
  }

  _composeBadgeText() {
    const state = this.cb.isLit() ? 'Star Lit' : 'Resting';
    const src = this.cb.getStatusLabel();
    const peers = this.cb.getPeerCount ? this.cb.getPeerCount() : 0;
    const peerPart = peers > 0 ? ` · ${peers} nearby` : '';
    return `${state} · ${src}${peerPart}`;
  }

  syncStatus() {
    if (this.pipStatusEl) {
      this.pipStatusEl.textContent = this._composeBadgeText();
    }
  }

  async close() {
    if (this.pipWindow) {
      try { this.pipWindow.close(); } catch (_) {}
      this.pipWindow = null;
      this.pipStatusEl = null;
    }
    if (document.pictureInPictureElement) {
      try { await document.exitPictureInPicture(); } catch (_) {}
    }
    this._cleanupVideoPiP();
    this.active = false;
    this.renderer.setPipTarget(null, false);
    this.cb.onStateChange(false);
  }
}

/* --------------------------------------------------------------------------
   8. OBSERVATORY LOG & ANALYTICS VIEW
   -------------------------------------------------------------------------- */

class AnalyticsView {
  constructor(store, onToast) {
    this.store = store;
    this.onToast = onToast;
    this.view = 'daily';
    this.anchorDate = startOfDay(new Date());

    this.elTabs = document.getElementById('log-tabs');
    this.elLabel = document.getElementById('log-period-label');
    this.elKpis = document.getElementById('log-kpis');
    this.elMainViz = document.getElementById('log-main-viz');
    this.elSecondary = document.getElementById('log-secondary-panel');
    this.elCircadian = document.getElementById('insight-circadian');
    this.elDepth = document.getElementById('insight-depth');

    this._bindEvents();
  }

  _bindEvents() {
    this.elTabs.addEventListener('click', (e) => {
      const btn = e.target.closest('.seg-btn');
      if (!btn) return;
      this.setView(btn.dataset.view);
    });

    document.getElementById('log-prev').addEventListener('click', () => this.shiftPeriod(-1));
    document.getElementById('log-next').addEventListener('click', () => this.shiftPeriod(1));
    document.getElementById('log-today').addEventListener('click', () => {
      this.anchorDate = startOfDay(new Date());
      this.render();
    });

    const manualDate = document.getElementById('manual-date');
    manualDate.value = dateKey(new Date());
    document.getElementById('manual-session-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const dStr = manualDate.value;
      const sStr = document.getElementById('manual-start').value;
      const eStr = document.getElementById('manual-end').value;
      if (!dStr || !sStr || !eStr) return;

      const base = parseDateKey(dStr);
      const [sh, sm] = sStr.split(':').map(Number);
      const [eh, em] = eStr.split(':').map(Number);
      const startMs = new Date(base.getFullYear(), base.getMonth(), base.getDate(), sh, sm, 0, 0).getTime();
      let endMs = new Date(base.getFullYear(), base.getMonth(), base.getDate(), eh, em, 0, 0).getTime();
      if (endMs <= startMs) endMs += 24 * 3600000;
      const added = this.store.addManualSession(startMs, endMs);
      if (added) {
        this.onToast(`Logged ${formatDuration(endMs - startMs)} session`);
        this.render();
      } else {
        this.onToast('Please enter a valid duration under 24 hours.');
      }
    });

    document.getElementById('btn-export-json').addEventListener('click', () => {
      this._downloadFile(`quiet-sky-log-${dateKey(new Date())}.json`, this.store.exportJSON(), 'application/json');
    });

    document.getElementById('btn-export-csv').addEventListener('click', () => {
      this._downloadFile(`quiet-sky-log-${dateKey(new Date())}.csv`, this.store.exportCSV(), 'text/csv');
    });

    document.getElementById('input-import-json').addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const added = this.store.importJSON(String(reader.result || ''));
          this.onToast(`Imported ${added} session${added === 1 ? '' : 's'}`);
          this.render();
        } catch (_) {
          this.onToast('Could not import file — invalid Quiet Sky JSON.');
        }
        e.target.value = '';
      };
      reader.readAsText(file);
    });
  }

  _downloadFile(filename, content, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  setView(view) {
    if (!['daily', 'weekly', 'monthly', 'yearly'].includes(view)) return;
    this.view = view;
    this.elTabs.querySelectorAll('.seg-btn').forEach((btn) => {
      const isAct = btn.dataset.view === view;
      btn.classList.toggle('active', isAct);
      btn.setAttribute('aria-selected', String(isAct));
    });
    this.render();
  }

  shiftPeriod(delta) {
    const d = new Date(this.anchorDate.getTime());
    if (this.view === 'daily') d.setDate(d.getDate() + delta);
    else if (this.view === 'weekly') d.setDate(d.getDate() + delta * 7);
    else if (this.view === 'monthly') d.setMonth(d.getMonth() + delta);
    else d.setFullYear(d.getFullYear() + delta);
    this.anchorDate = startOfDay(d);
    this.render();
  }

  jumpToDay(key) {
    this.anchorDate = parseDateKey(key);
    this.setView('daily');
  }

  render() {
    if (this.view === 'daily') this._renderDaily();
    else if (this.view === 'weekly') this._renderWeekly();
    else if (this.view === 'monthly') this._renderMonthly();
    else this._renderYearly();

    this._renderGlobalInsights();
  }

  _renderKpis(cards) {
    this.elKpis.innerHTML = cards.map((c) => `
      <div class="kpi-card">
        <div class="kpi-label">${escapeHtml(c.label)}</div>
        <div class="kpi-value">${escapeHtml(c.value)}</div>
        <div class="kpi-sub">${escapeHtml(c.sub || '')}</div>
      </div>
    `).join('');
  }

  _renderDaily() {
    const d = this.anchorDate;
    const startMs = d.getTime();
    const endMs = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime();
    const m = this.store.computeRangeMetrics(startMs, endMs);

    const isToday = dateKey(d) === dateKey(new Date());
    const fmt = d.toLocaleDateString(undefined, { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' });
    this.elLabel.textContent = isToday ? `Today · ${fmt}` : fmt;

    this._renderKpis([
      { label: 'Star Lit', value: formatDuration(m.totalMs), sub: `${(m.totalMs / 3600000).toFixed(2)} hrs` },
      { label: 'Sessions', value: String(m.sessionCount), sub: 'Completed & live' },
      { label: 'Longest Flow', value: m.longestMs ? formatDuration(m.longestMs) : '—', sub: 'Single sitting' },
      { label: 'Peak Hour', value: this._peakHourLabel(m.byHour), sub: 'Most illuminated' }
    ]);

    const maxHr = Math.max(600000, ...m.byHour);
    const bars = m.byHour.map((ms, hr) => {
      const pct = Math.round((ms / maxHr) * 100);
      const showLbl = hr % 3 === 0 ? `${pad2(hr)}` : '';
      return `
        <div class="bar-col" title="${pad2(hr)}:00 — ${formatDuration(ms)}">
          <div class="bar-track">
            <div class="bar-fill ${ms === 0 ? 'empty' : ''}" style="height:${Math.max(2, pct)}%"></div>
          </div>
          <div class="bar-lbl">${showLbl}</div>
        </div>
      `;
    }).join('');

    this.elMainViz.innerHTML = `
      <div class="panel-title"><span>24-Hour Light Distribution</span><span>${formatHours(m.totalMs)}</span></div>
      <div class="bar-chart">${bars}</div>
    `;

    this.elSecondary.classList.remove('hidden');
    if (m.sessions.length === 0) {
      this.elSecondary.innerHTML = `
        <div class="panel-title"><span>Sessions</span><span>0</span></div>
        <div class="empty-note">Your star rested quietly on this day.</div>
      `;
    } else {
      const rows = m.sessions.slice().reverse().map((s) => `
        <div class="session-row">
          <span class="session-time">${formatTimeHM(s.start)} — ${s.active ? 'Lit now' : formatTimeHM(s.end)}</span>
          <span class="session-meta">
            <span class="session-dur">${formatDuration(s.duration)}</span>
            ${s.active ? '' : `<button type="button" class="btn-del" data-del-id="${escapeHtml(s.id)}" title="Delete session">&times;</button>`}
          </span>
        </div>
      `).join('');

      this.elSecondary.innerHTML = `
        <div class="panel-title"><span>Sessions</span><span>${m.sessions.length}</span></div>
        <div class="session-list">${rows}</div>
      `;

      this.elSecondary.querySelectorAll('.btn-del').forEach((btn) => {
        btn.addEventListener('click', () => {
          if (this.store.deleteSession(btn.dataset.delId)) {
            this.onToast('Session removed');
            this.render();
          }
        });
      });
    }
  }

  _renderWeekly() {
    const d = this.anchorDate;
    const offset = mondayIndex(d);
    const mon = new Date(d.getFullYear(), d.getMonth(), d.getDate() - offset);
    const sun = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + 6);
    const endExcl = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + 7).getTime();

    const m = this.store.computeRangeMetrics(mon.getTime(), endExcl);
    const fmtShort = (dt) => dt.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    this.elLabel.textContent = `${fmtShort(mon)} – ${fmtShort(sun)}, ${sun.getFullYear()}`;

    const avgMs = m.totalMs / 7;
    this._renderKpis([
      { label: 'Weekly Total', value: formatDuration(m.totalMs), sub: `${(m.totalMs / 3600000).toFixed(1)} hrs` },
      { label: 'Daily Average', value: formatDuration(avgMs), sub: 'Across 7 days' },
      { label: 'Active Days', value: `${m.activeDays} / 7`, sub: 'Days star was lit' },
      { label: 'Longest Flow', value: m.longestMs ? formatDuration(m.longestMs) : '—', sub: `${m.sessionCount} sessions` }
    ]);

    const dayNames = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const days = [];
    for (let i = 0; i < 7; i += 1) {
      const cur = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + i);
      const k = dateKey(cur);
      days.push({ key: k, name: dayNames[i], num: cur.getDate(), ms: m.byDay.get(k) || 0 });
    }
    const maxDay = Math.max(1800000, ...days.map((x) => x.ms));

    const cols = days.map((day) => {
      const pct = Math.round((day.ms / maxDay) * 100);
      return `
        <div class="bar-col clickable" data-jump-day="${day.key}" title="${day.name} ${day.num} — ${formatDuration(day.ms)}">
          <div class="bar-val">${day.ms > 0 ? formatHours(day.ms) : ''}</div>
          <div class="bar-track">
            <div class="bar-fill ${day.ms === 0 ? 'empty' : ''}" style="height:${Math.max(2, pct)}%"></div>
          </div>
          <div class="bar-lbl">${day.name}</div>
        </div>
      `;
    }).join('');

    this.elMainViz.innerHTML = `
      <div class="panel-title"><span>Mon – Sun Overview</span><span>Click any bar for day details</span></div>
      <div class="bar-chart">${cols}</div>
    `;
    this.elMainViz.querySelectorAll('[data-jump-day]').forEach((el) => {
      el.addEventListener('click', () => this.jumpToDay(el.dataset.jumpDay));
    });

    this.elSecondary.classList.add('hidden');
  }

  _renderMonthly() {
    const year = this.anchorDate.getFullYear();
    const month = this.anchorDate.getMonth();
    const first = new Date(year, month, 1);
    const nextMonth = new Date(year, month + 1, 1);
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const m = this.store.computeRangeMetrics(first.getTime(), nextMonth.getTime());

    this.elLabel.textContent = first.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });

    let bestDayMs = 0;
    for (const v of m.byDay.values()) {
      if (v > bestDayMs) bestDayMs = v;
    }

    this._renderKpis([
      { label: 'Monthly Total', value: formatDuration(m.totalMs), sub: `${(m.totalMs / 3600000).toFixed(1)} hrs` },
      { label: 'Active Days', value: `${m.activeDays} / ${daysInMonth}`, sub: 'Days star was lit' },
      { label: 'Best Day', value: bestDayMs ? formatDuration(bestDayMs) : '—', sub: 'Peak single day' },
      { label: 'Sessions', value: String(m.sessionCount), sub: `Avg ${m.activeDays ? formatDuration(m.totalMs / m.activeDays) : '0m'}/active day` }
    ]);

    const leadBlanks = mondayIndex(first);
    const todayK = dateKey(new Date());
    const maxScale = Math.max(3600000, bestDayMs);
    const cells = [];

    for (let b = 0; b < leadBlanks; b += 1) {
      cells.push('<div class="cal-cell outside"></div>');
    }
    for (let day = 1; day <= daysInMonth; day += 1) {
      const cur = new Date(year, month, day);
      const k = dateKey(cur);
      const ms = m.byDay.get(k) || 0;
      const intensity = ms > 0 ? clamp(0.12 + (ms / maxScale) * 0.42, 0.12, 0.56) : 0;
      const bgStyle = ms > 0 ? `background:rgba(245,211,147,${intensity.toFixed(2)});` : '';
      cells.push(`
        <div class="cal-cell ${k === todayK ? 'today' : ''}" data-jump-day="${k}" style="${bgStyle}" title="${k} — ${formatDuration(ms)}">
          <span class="cal-day-num">${day}</span>
          <span class="cal-day-hrs">${ms > 0 ? formatHours(ms) : ''}</span>
        </div>
      `);
    }

    this.elMainViz.innerHTML = `
      <div class="panel-title"><span>Monthly Starlight Calendar</span><span>Click any date to inspect</span></div>
      <div class="cal-weekdays"><span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span>Sat</span><span>Sun</span></div>
      <div class="cal-grid">${cells.join('')}</div>
    `;
    this.elMainViz.querySelectorAll('[data-jump-day]').forEach((el) => {
      el.addEventListener('click', () => this.jumpToDay(el.dataset.jumpDay));
    });

    this.elSecondary.classList.add('hidden');
  }

  _renderYearly() {
    const year = this.anchorDate.getFullYear();
    const startYear = new Date(year, 0, 1);
    const endYear = new Date(year + 1, 0, 1);
    const m = this.store.computeRangeMetrics(startYear.getTime(), endYear.getTime());

    this.elLabel.textContent = String(year);

    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const monthTotals = new Array(12).fill(0);
    for (const [k, ms] of m.byDay.entries()) {
      const parts = k.split('-').map(Number);
      if (parts[0] === year && parts[1] >= 1 && parts[1] <= 12) {
        monthTotals[parts[1] - 1] += ms;
      }
    }

    let peakMIdx = -1;
    let peakMMs = 0;
    monthTotals.forEach((v, idx) => {
      if (v > peakMMs) {
        peakMMs = v;
        peakMIdx = idx;
      }
    });

    this._renderKpis([
      { label: 'Yearly Total', value: `${(m.totalMs / 3600000).toFixed(1)}h`, sub: formatDuration(m.totalMs) },
      { label: 'Active Days', value: String(m.activeDays), sub: `In ${year}` },
      { label: 'Peak Month', value: peakMIdx >= 0 ? monthNames[peakMIdx] : '—', sub: peakMMs ? formatHours(peakMMs) : '' },
      { label: 'Sessions', value: String(m.sessionCount), sub: `Longest ${m.longestMs ? formatDuration(m.longestMs) : '—'}` }
    ]);

    const maxMonth = Math.max(3600000, ...monthTotals);
    const cols = monthTotals.map((ms, idx) => {
      const pct = Math.round((ms / maxMonth) * 100);
      return `
        <div class="bar-col clickable" data-jump-month="${idx}" title="${monthNames[idx]} ${year} — ${formatDuration(ms)}">
          <div class="bar-val">${ms > 0 ? formatHours(ms) : ''}</div>
          <div class="bar-track">
            <div class="bar-fill ${ms === 0 ? 'empty' : ''}" style="height:${Math.max(2, pct)}%"></div>
          </div>
          <div class="bar-lbl">${monthNames[idx]}</div>
        </div>
      `;
    }).join('');

    this.elMainViz.innerHTML = `
      <div class="panel-title"><span>12-Month Constellation</span><span>Click a month to open</span></div>
      <div class="bar-chart">${cols}</div>
    `;
    this.elMainViz.querySelectorAll('[data-jump-month]').forEach((el) => {
      el.addEventListener('click', () => {
        const mIdx = Number(el.dataset.jumpMonth);
        this.anchorDate = new Date(year, mIdx, 1);
        this.setView('monthly');
      });
    });

    this.elSecondary.classList.remove('hidden');
    let maxDayMs = 3600000;
    for (const v of m.byDay.values()) {
      if (v > maxDayMs) maxDayMs = v;
    }

    const lead = mondayIndex(startYear);
    const hmCells = [];
    for (let i = 0; i < lead; i += 1) {
      hmCells.push('<div class="hm-cell" style="opacity:0;pointer-events:none"></div>');
    }
    const cursor = new Date(year, 0, 1);
    let safety = 0;
    while (cursor.getFullYear() === year && safety < 370) {
      safety += 1;
      const k = dateKey(cursor);
      const ms = m.byDay.get(k) || 0;
      let bg = 'rgba(196,214,255,0.06)';
      if (ms > 0) {
        const alpha = clamp(0.22 + (ms / maxDayMs) * 0.72, 0.22, 0.95);
        bg = `rgba(245,211,147,${alpha.toFixed(2)})`;
      }
      hmCells.push(`<div class="hm-cell" data-jump-day="${k}" style="background:${bg}" title="${k} · ${formatDuration(ms)}"></div>`);
      cursor.setDate(cursor.getDate() + 1);
    }

    this.elSecondary.innerHTML = `
      <div class="panel-title"><span>${year} Starlight Heatmap</span><span>${m.activeDays} nights &amp; days lit</span></div>
      <div class="heatmap-scroll"><div class="heatmap-grid">${hmCells.join('')}</div></div>
    `;
    this.elSecondary.querySelectorAll('[data-jump-day]').forEach((el) => {
      el.addEventListener('click', () => this.jumpToDay(el.dataset.jumpDay));
    });
  }

  _renderGlobalInsights() {
    const ins = this.store.getGlobalInsights();

    const maxBand = Math.max(1, ...ins.bands.map((b) => b.ms));
    this.elCircadian.innerHTML = `
      <div class="panel-title"><span>Circadian Light Profile</span><span>All time</span></div>
      <div class="horiz-bars">
        ${ins.bands.map((b) => `
          <div class="hbar-row">
            <span>${escapeHtml(b.label)}</span>
            <div class="hbar-track"><div class="hbar-fill" style="width:${b.ms > 0 ? Math.max(4, Math.round((b.ms / maxBand) * 100)) : 0}%"></div></div>
            <span class="hbar-val">${b.ms > 0 ? formatHours(b.ms) : '—'}</span>
          </div>
        `).join('')}
      </div>
    `;

    const maxDepth = Math.max(1, ...ins.depths.map((d) => d.count));
    this.elDepth.innerHTML = `
      <div class="panel-title"><span>Flow Depth Distribution</span><span>${ins.totalSessions} total</span></div>
      <div class="horiz-bars">
        ${ins.depths.map((d) => `
          <div class="hbar-row">
            <span>${escapeHtml(d.label)}</span>
            <div class="hbar-track"><div class="hbar-fill" style="width:${d.count > 0 ? Math.max(4, Math.round((d.count / maxDepth) * 100)) : 0}%"></div></div>
            <span class="hbar-val">${d.count}</span>
          </div>
        `).join('')}
      </div>
    `;
  }

  _peakHourLabel(byHour) {
    let bestH = -1;
    let bestV = 0;
    byHour.forEach((v, hr) => {
      if (v > bestV) {
        bestV = v;
        bestH = hr;
      }
    });
    return bestH >= 0 ? `${pad2(bestH)}:00` : '—';
  }
}

/* --------------------------------------------------------------------------
   9. APPLICATION BOOTSTRAP, UI WIRING & PWA INSTALLABILITY
   -------------------------------------------------------------------------- */

function initApp() {
  const settings = loadSettings();

  try {
    const params = new URLSearchParams(window.location.search);
    const urlSky = params.get('sky');
    if (urlSky && urlSky.trim()) {
      settings.peerRoom = urlSky.trim().slice(0, 48);
      settings.companionsEnabled = true;
      saveSettings(settings);
    }
  } catch (_) {}

  const store = new SessionStore();
  const sound = new SoundscapeEngine(settings);

  const canvas = document.getElementById('sky-canvas');
  const pipVideo = document.getElementById('pip-video');

  const sourcePill = document.getElementById('source-pill');
  const sourceDot = document.getElementById('source-dot');
  const sourceText = document.getElementById('source-text');
  const companionPillBadge = document.getElementById('companion-pill-badge');
  const sourcePopover = document.getElementById('source-popover');
  const sourcePopoverList = document.getElementById('source-popover-list');
  const settingsSourceList = document.getElementById('settings-source-list');
  const customUrlPanel = document.getElementById('custom-url-panel');
  const customUrlInput = document.getElementById('custom-url-input');
  const customKeyInput = document.getElementById('custom-key-input');

  const optCompanions = document.getElementById('opt-companions');
  const companionStatusDot = document.getElementById('companion-status-dot');
  const companionStatusText = document.getElementById('companion-status-text');
  const companionControls = document.getElementById('companion-controls');
  const peerRoomInput = document.getElementById('peer-room-input');
  const peerBrokerSelect = document.getElementById('peer-broker-select');
  const customBrokerWrap = document.getElementById('custom-broker-wrap');
  const peerCustomBrokerInput = document.getElementById('peer-custom-broker');
  const optPerfMode = document.getElementById('opt-perf-mode');

  const btnAnchor = document.getElementById('btn-anchor');
  const anchorLabel = document.getElementById('anchor-label');
  const elapsedIndicator = document.getElementById('elapsed-indicator');
  const murmurLine = document.getElementById('murmur-line');
  const btnSound = document.getElementById('btn-sound');
  const btnSoundDrawer = document.getElementById('btn-sound-drawer');
  const btnPip = document.getElementById('btn-pip');
  const btnLog = document.getElementById('btn-log');
  const btnSettings = document.getElementById('btn-settings');

  const settingsBackdrop = document.getElementById('settings-backdrop');
  const settingsDrawer = document.getElementById('settings-drawer');
  const logBackdrop = document.getElementById('log-backdrop');
  const logModal = document.getElementById('log-modal');
  const toastEl = document.getElementById('toast');

  let isLit = false;
  let wakeLock = null;
  let idleTimer = null;
  let toastTimer = null;
  let resizeTimer = null;
  let lastStatusLabel = 'Tuning';
  let deferredInstallPrompt = null;

  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.remove('hidden');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.add('hidden'), 2800);
  }

  async function requestWakeLock() {
    if (!('wakeLock' in navigator)) return;
    try {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => { wakeLock = null; });
    } catch (_) {}
  }

  async function releaseWakeLock() {
    if (!wakeLock) return;
    try { await wakeLock.release(); } catch (_) {}
    wakeLock = null;
  }

  function resetIdleFade() {
    document.body.classList.remove('ui-idle');
    if (idleTimer) clearTimeout(idleTimer);
    if (isLit && settingsDrawer.classList.contains('hidden') && logModal.classList.contains('hidden')) {
      idleTimer = setTimeout(() => {
        if (isLit && settingsDrawer.classList.contains('hidden') && logModal.classList.contains('hidden')) {
          document.body.classList.add('ui-idle');
        }
      }, 4500);
    }
  }

  const renderer = new StarfieldRenderer(canvas, {
    showFilaments: settings.showFilaments,
    perfMode: settings.perfMode
  });

  const analytics = new AnalyticsView(store, showToast);

  const peers = new PeerPresenceClient({
    onStatus: (st) => {
      companionStatusText.textContent = st.text;
      companionStatusDot.classList.toggle('online', st.state === 'online');
      companionStatusDot.classList.toggle('paused', st.state !== 'online');
    },
    onPeerUpdate: (peerId, lit, isNew) => {
      renderer.upsertCompanion(peerId, lit);
      if (isNew && lit) sound.playStellarChime();
    },
    onPeerRemove: (peerId) => {
      renderer.removeCompanion(peerId);
    },
    onClearPeers: () => {
      renderer.fadeOutAllCompanions();
    },
    onCountChange: (count) => {
      if (count > 0) {
        companionPillBadge.textContent = `+${count} nearby`;
        companionPillBadge.classList.remove('hidden');
      } else {
        companionPillBadge.classList.add('hidden');
        companionPillBadge.textContent = '';
      }
      pipManager.syncStatus();
    }
  });

  const presence = new PresenceEngine({
    onSlew: (meta) => renderer.triggerSlew(meta),
    onStatus: (st) => {
      lastStatusLabel = st.label;
      sourceText.textContent = st.label;
      sourceDot.style.backgroundColor = st.color;
      sourceDot.style.color = st.color;
      sourceDot.classList.toggle('tuning', !!st.tuning);
      pipManager.syncStatus();
    },
    onStarEvent: (ev) => {
      renderer.spawnPresenceStar(ev.rgb);
      sound.playStellarChime();
    },
    onExactCount: (count, meta) => {
      renderer.syncExactCount(count, meta.rgb);
    },
    onMurmur: (text) => {
      if (!settings.showMurmur || !text) return;
      murmurLine.textContent = text;
    },
    wantsMurmur: () => !!settings.showMurmur,
    getStarCount: () => renderer.getActiveStarCount()
  });

  presence.configureCustom(settings.customUrl, settings.customKey);

  function syncBackgroundSleep() {
    const shouldSleep = document.hidden && !pipManager.active;
    presence.setSuspended(shouldSleep);
    renderer.onVisibilityChange();
  }

  const pipManager = new PiPManager(pipVideo, renderer, {
    onStateChange: (active) => {
      btnPip.classList.toggle('active', active);
      btnPip.setAttribute('aria-pressed', String(active));
      syncBackgroundSleep();
    },
    onToggleLit: () => toggleLit(),
    isLit: () => isLit,
    getStatusLabel: () => lastStatusLabel,
    getPeerCount: () => peers.getPeerCount(),
    onNotice: (msg) => showToast(msg)
  });

  function toggleLit() {
    isLit = !isLit;
    renderer.setLit(isLit);
    peers.setLit(isLit);
    btnAnchor.classList.toggle('lit', isLit);
    btnAnchor.setAttribute('aria-pressed', String(isLit));
    anchorLabel.textContent = isLit ? 'Rest Your Star' : 'Light Your Star';

    if (isLit) {
      store.startSession(settings.source);
      requestWakeLock();
      resetIdleFade();
    } else {
      const saved = store.stopSession();
      releaseWakeLock();
      document.body.classList.remove('ui-idle');
      if (idleTimer) clearTimeout(idleTimer);
      if (saved) {
        showToast(`Star rested · ${formatDuration(saved.end - saved.start)} recorded`);
      }
      if (!logModal.classList.contains('hidden')) {
        analytics.render();
      }
    }
    updateElapsedIndicator();
    pipManager.syncStatus();
  }

  function updateElapsedIndicator() {
    if (!isLit || !settings.showElapsed) {
      elapsedIndicator.classList.add('hidden');
      elapsedIndicator.textContent = '';
      return;
    }
    const mins = Math.floor(store.getCurrentElapsedMs() / 60000);
    elapsedIndicator.textContent = mins < 1 ? 'Just lit' : `Lit · ${mins} min`;
    elapsedIndicator.classList.remove('hidden');
  }

  setInterval(() => {
    if (!isLit || document.hidden) return;
    updateElapsedIndicator();
    if (!logModal.classList.contains('hidden')) {
      analytics.render();
    }
  }, 20000);

  /* -- Performance Profile Selector -- */
  optPerfMode.value = settings.perfMode;
  optPerfMode.addEventListener('change', () => {
    settings.perfMode = optPerfMode.value;
    saveSettings(settings);
    renderer.setProfile(settings.perfMode);
    showToast(`Performance profile: ${settings.perfMode}`);
  });

  /* -- Companion Sky Controls -- */
  function syncCompanionControlsUI() {
    optCompanions.checked = !!settings.companionsEnabled;
    companionControls.classList.toggle('hidden', !settings.companionsEnabled);
    peerRoomInput.value = settings.peerRoom || '';
    peerBrokerSelect.value = settings.peerBroker || 'auto';
    peerCustomBrokerInput.value = settings.peerCustomBroker || '';
    customBrokerWrap.classList.toggle('hidden', settings.peerBroker !== 'custom');
  }

  function applyCompanionConfig() {
    saveSettings(settings);
    syncCompanionControlsUI();
    peers.configure({
      enabled: settings.companionsEnabled,
      roomName: settings.peerRoom,
      brokerMode: settings.peerBroker,
      customBrokerUrl: settings.peerCustomBroker
    });
  }

  optCompanions.addEventListener('change', () => {
    settings.companionsEnabled = optCompanions.checked;
    applyCompanionConfig();
  });

  document.getElementById('btn-apply-room').addEventListener('click', () => {
    settings.peerRoom = peerRoomInput.value.trim().slice(0, 48);
    applyCompanionConfig();
    showToast(settings.peerRoom ? `Joined sky room "${settings.peerRoom}"` : 'Joined Global Sky');
  });

  peerRoomInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      settings.peerRoom = peerRoomInput.value.trim().slice(0, 48);
      applyCompanionConfig();
      showToast(settings.peerRoom ? `Joined sky room "${settings.peerRoom}"` : 'Joined Global Sky');
    }
  });

  document.getElementById('btn-copy-room').addEventListener('click', () => {
    const room = peerRoomInput.value.trim().slice(0, 48);
    const base = `${window.location.origin}${window.location.pathname}`;
    const url = room ? `${base}?sky=${encodeURIComponent(room)}` : base;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(
        () => showToast(room ? 'Private sky link copied' : 'Quiet Sky link copied'),
        () => showToast(url)
      );
    } else {
      showToast(url);
    }
  });

  peerBrokerSelect.addEventListener('change', () => {
    settings.peerBroker = peerBrokerSelect.value;
    if (settings.peerBroker !== 'custom') {
      applyCompanionConfig();
    } else {
      saveSettings(settings);
      syncCompanionControlsUI();
    }
  });

  document.getElementById('btn-apply-broker').addEventListener('click', () => {
    settings.peerCustomBroker = peerCustomBrokerInput.value.trim();
    applyCompanionConfig();
    showToast('Connecting to custom WebSocket broker');
  });

  /* -- Source Picker Rendering -- */
  function renderSourceLists() {
    sourcePopoverList.innerHTML = SOURCE_ORDER.map((id) => {
      const s = SOURCES[id];
      const active = settings.source === id ? 'active' : '';
      return `
        <button type="button" class="popover-item ${active}" data-source-id="${id}" role="option" aria-selected="${active ? 'true' : 'false'}">
          <span class="source-dot" style="background:${s.color};color:${s.color}"></span>
          <span class="item-meta">
            <span class="item-name">${escapeHtml(s.name)}</span>
            <span class="item-sub">${escapeHtml(s.badge)}</span>
          </span>
        </button>
      `;
    }).join('');

    settingsSourceList.innerHTML = SOURCE_ORDER.map((id) => {
      const s = SOURCES[id];
      const active = settings.source === id ? 'active' : '';
      return `
        <button type="button" class="source-card ${active}" data-source-id="${id}">
          <span class="source-dot" style="background:${s.color};color:${s.color}"></span>
          <div>
            <div class="source-card-title">
              <span>${escapeHtml(s.name)}</span>
              <span class="source-badge">${escapeHtml(s.badge)}</span>
            </div>
            <div class="source-card-desc">${escapeHtml(s.desc)}</div>
          </div>
        </button>
      `;
    }).join('');

    customUrlPanel.classList.toggle('hidden', settings.source !== 'custom');
  }

  function selectSource(id) {
    if (!SOURCES[id]) return;
    settings.source = id;
    saveSettings(settings);
    renderSourceLists();
    closeSourcePopover();
    presence.switchSource(id);
  }

  function closeSourcePopover() {
    sourcePopover.classList.add('hidden');
    sourcePill.setAttribute('aria-expanded', 'false');
  }

  sourcePill.addEventListener('click', (e) => {
    e.stopPropagation();
    const open = sourcePopover.classList.contains('hidden');
    sourcePopover.classList.toggle('hidden', !open);
    sourcePill.setAttribute('aria-expanded', String(open));
  });

  sourcePopoverList.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-source-id]');
    if (!btn) return;
    selectSource(btn.dataset.sourceId);
  });

  settingsSourceList.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-source-id]');
    if (!btn) return;
    selectSource(btn.dataset.sourceId);
  });

  customUrlInput.value = settings.customUrl || '';
  customKeyInput.value = settings.customKey || 'occupancy';
  document.getElementById('btn-apply-custom').addEventListener('click', () => {
    settings.customUrl = customUrlInput.value.trim();
    settings.customKey = customKeyInput.value.trim();
    saveSettings(settings);
    presence.configureCustom(settings.customUrl, settings.customKey);
    if (settings.source === 'custom') {
      presence.switchSource('custom');
    }
    showToast('Custom library endpoint updated');
  });

  /* -- Soundscape Controls -- */
  function syncSoundUI(enabled) {
    btnSound.classList.toggle('active', enabled);
    btnSound.setAttribute('aria-pressed', String(enabled));
    btnSound.querySelector('.icon-sound-on').classList.toggle('hidden', !enabled);
    btnSound.querySelector('.icon-sound-off').classList.toggle('hidden', enabled);
    btnSoundDrawer.textContent = enabled ? 'On' : 'Off';
    btnSoundDrawer.classList.toggle('active', enabled);
  }

  function toggleSound() {
    const next = sound.setEnabled(!sound.enabled);
    settings.soundEnabled = next;
    saveSettings(settings);
    syncSoundUI(next);
  }

  btnSound.addEventListener('click', toggleSound);
  btnSoundDrawer.addEventListener('click', toggleSound);

  const volAirEl = document.getElementById('vol-air');
  const volRainEl = document.getElementById('vol-rain');
  const volChimesEl = document.getElementById('vol-chimes');
  const valAirEl = document.getElementById('val-air');
  const valRainEl = document.getElementById('val-rain');
  const valChimesEl = document.getElementById('val-chimes');

  function syncSliders() {
    volAirEl.value = settings.volAir;
    volRainEl.value = settings.volRain;
    volChimesEl.value = settings.volChimes;
    valAirEl.textContent = `${settings.volAir}%`;
    valRainEl.textContent = `${settings.volRain}%`;
    valChimesEl.textContent = `${settings.volChimes}%`;
    sound.setVolumes(settings.volAir, settings.volRain, settings.volChimes);
  }

  [volAirEl, volRainEl, volChimesEl].forEach((el) => {
    el.addEventListener('input', () => {
      settings.volAir = Number(volAirEl.value);
      settings.volRain = Number(volRainEl.value);
      settings.volChimes = Number(volChimesEl.value);
      saveSettings(settings);
      syncSliders();
    });
  });

  /* -- Sky & Visual Toggles -- */
  const optFilaments = document.getElementById('opt-filaments');
  const optMurmur = document.getElementById('opt-murmur');
  const optElapsed = document.getElementById('opt-elapsed');

  optFilaments.checked = !!settings.showFilaments;
  optMurmur.checked = !!settings.showMurmur;
  optElapsed.checked = !!settings.showElapsed;
  murmurLine.classList.toggle('hidden', !settings.showMurmur);

  optFilaments.addEventListener('change', () => {
    settings.showFilaments = optFilaments.checked;
    renderer.setShowFilaments(settings.showFilaments);
    saveSettings(settings);
  });

  optMurmur.addEventListener('change', () => {
    settings.showMurmur = optMurmur.checked;
    murmurLine.classList.toggle('hidden', !settings.showMurmur);
    if (!settings.showMurmur) murmurLine.textContent = '';
    saveSettings(settings);
  });

  optElapsed.addEventListener('change', () => {
    settings.showElapsed = optElapsed.checked;
    saveSettings(settings);
    updateElapsedIndicator();
  });

  /* -- Drawer & Modal Open/Close (pauses main canvas while full-screen Log modal is open) -- */
  function openSettings() {
    closeSourcePopover();
    closeLog();
    settingsBackdrop.classList.remove('hidden');
    settingsDrawer.classList.remove('hidden');
    document.body.classList.remove('ui-idle');
  }

  function closeSettings() {
    settingsBackdrop.classList.add('hidden');
    settingsDrawer.classList.add('hidden');
    resetIdleFade();
  }

  function openLog() {
    closeSourcePopover();
    closeSettings();
    analytics.render();
    logBackdrop.classList.remove('hidden');
    logModal.classList.remove('hidden');
    document.body.classList.remove('ui-idle');
    renderer.setModalPaused(true);
  }

  function closeLog() {
    logBackdrop.classList.add('hidden');
    logModal.classList.add('hidden');
    renderer.setModalPaused(false);
    resetIdleFade();
  }

  btnAnchor.addEventListener('click', toggleLit);
  btnPip.addEventListener('click', () => pipManager.toggle());
  btnSettings.addEventListener('click', openSettings);
  btnLog.addEventListener('click', openLog);
  document.getElementById('btn-close-settings').addEventListener('click', closeSettings);
  settingsBackdrop.addEventListener('click', closeSettings);
  document.getElementById('btn-close-log').addEventListener('click', closeLog);
  logBackdrop.addEventListener('click', closeLog);

  canvas.addEventListener('click', (e) => {
    closeSourcePopover();
    if (renderer.isPointOnAnchor(e.clientX, e.clientY)) {
      toggleLit();
    }
  });

  let lastCursorCheck = 0;
  canvas.addEventListener('mousemove', (e) => {
    resetIdleFade();
    const now = performance.now();
    if (now - lastCursorCheck > 80) {
      lastCursorCheck = now;
      canvas.style.cursor = renderer.isPointOnAnchor(e.clientX, e.clientY) ? 'pointer' : 'default';
    }
  }, { passive: true });

  window.addEventListener('touchstart', resetIdleFade, { passive: true });
  window.addEventListener('resize', () => {
    if (resizeTimer) clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => renderer.resize(), 120);
  });

  document.addEventListener('click', (e) => {
    if (!sourcePopover.contains(e.target) && !sourcePill.contains(e.target)) {
      closeSourcePopover();
    }
  });

  document.addEventListener('visibilitychange', () => {
    syncBackgroundSleep();
    if (!document.hidden && isLit) {
      requestWakeLock();
      updateElapsedIndicator();
    }
  });

  window.addEventListener('keydown', (e) => {
    const tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    if (e.code === 'Escape') {
      closeSourcePopover();
      closeSettings();
      closeLog();
      return;
    }

    const panelOpen = !settingsDrawer.classList.contains('hidden') || !logModal.classList.contains('hidden');
    if (e.code === 'Space' && !panelOpen) {
      e.preventDefault();
      toggleLit();
    } else if (e.key === 'p' || e.key === 'P') {
      pipManager.toggle();
    } else if (e.key === 'm' || e.key === 'M') {
      toggleSound();
    } else if (e.key === 'l' || e.key === 'L') {
      if (logModal.classList.contains('hidden')) openLog();
      else closeLog();
    } else if (e.key === 's' || e.key === 'S') {
      if (settingsDrawer.classList.contains('hidden')) openSettings();
      else closeSettings();
    }
  });

  /* -- Proper PWA Registration & Platform-Aware Installability -- */
  const btnInstallHud = document.getElementById('btn-install-hud');
  const btnInstallDrawer = document.getElementById('btn-install-drawer');
  const pwaStatusText = document.getElementById('pwa-status-text');
  const pwaHintText = document.getElementById('pwa-hint-text');

  const ua = navigator.userAgent || '';
  const isIOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isSafari = /^((?!chrome|android|edg).)*safari/i.test(ua);
  const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  const isSecureHost = window.location.protocol === 'https:' || window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';

  if (isStandalone) {
    pwaStatusText.textContent = 'Installed and running in standalone Quiet Sky mode.';
  } else if (!isSecureHost) {
    pwaStatusText.textContent = 'Local file mode — install requires HTTPS or http://localhost.';
    pwaHintText.textContent = 'Run "python3 -m http.server 8080" in this folder and open http://localhost:8080, or host on GitHub Pages / Cloudflare Pages.';
    pwaHintText.classList.remove('hidden');
  } else if (isIOS) {
    pwaStatusText.textContent = 'Installable on iOS / iPadOS.';
    pwaHintText.textContent = 'Tap the Share button in Safari/Chrome, then choose "Add to Home Screen".';
    pwaHintText.classList.remove('hidden');
  } else if (isSafari) {
    pwaStatusText.textContent = 'Installable on macOS Safari.';
    pwaHintText.textContent = 'Choose File → "Add to Dock…" in Safari to launch Quiet Sky as a standalone window.';
    pwaHintText.classList.remove('hidden');
  } else {
    pwaStatusText.textContent = 'PWA manifest & offline cache active.';
    pwaHintText.textContent = 'Use the Install icon in the browser address bar or the button below once available.';
    pwaHintText.classList.remove('hidden');
  }

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    btnInstallHud.classList.remove('hidden');
    btnInstallDrawer.classList.remove('hidden');
    pwaStatusText.textContent = 'Ready to install Quiet Sky as a standalone app.';
    pwaHintText.classList.add('hidden');
  });

  async function triggerInstall() {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    const choice = await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
    btnInstallHud.classList.add('hidden');
    btnInstallDrawer.classList.add('hidden');
    if (choice && choice.outcome === 'accepted') {
      showToast('Installing Quiet Sky…');
    }
  }

  btnInstallHud.addEventListener('click', triggerInstall);
  btnInstallDrawer.addEventListener('click', triggerInstall);

  window.addEventListener('appinstalled', () => {
    btnInstallHud.classList.add('hidden');
    btnInstallDrawer.classList.add('hidden');
    pwaStatusText.textContent = 'Quiet Sky is installed on this device.';
    pwaHintText.classList.add('hidden');
    showToast('Quiet Sky installed');
  });

  if ('serviceWorker' in navigator && isSecureHost) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js', { scope: './' }).catch((err) => {
        console.warn('[Quiet Sky SW]', err);
      });
    });
  }

  // Initial state setup
  renderSourceLists();
  syncSliders();
  syncSoundUI(false);
  syncCompanionControlsUI();
  presence.switchSource(settings.source);
  peers.configure({
    enabled: settings.companionsEnabled,
    roomName: settings.peerRoom,
    brokerMode: settings.peerBroker,
    customBrokerUrl: settings.peerCustomBroker
  });
  syncBackgroundSleep();

  if (window.location.hash === '#log') {
    openLog();
  }
}

document.addEventListener('DOMContentLoaded', initApp);
