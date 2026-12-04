/* ==========================================================================
   Quiet Sky v4 — Nocturnal Focus Observatory (Zero-Dependency PWA)
   - Zero-CPU static sky dome + GPU-composited warm hearth + static astrolabe
   - Low-power WebGL analytic starfield renderer (automatic 2D fallback)
   - Polled lightweight presence feeds (zero 100-msg/s SSE CPU burn)
   - Seamless horizon edge fading (zero border teleporting)
   - Interactive human star whispers, companion resonance arcs & sky ripples
   - Spacious Web Audio acoustic soundscape with realistic rain & stereo chimes
   ========================================================================== */

'use strict';

/* --------------------------------------------------------------------------
   1. CONFIG, SPECTRAL PALETTE, SOURCES & SAFE UTILITIES
   -------------------------------------------------------------------------- */

const STORAGE_KEYS = {
  SETTINGS: 'quiet_sky_settings_v5',
  SETTINGS_LEGACY: 'quiet_sky_settings_v4',
  SETTINGS_LEGACY2: 'quiet_sky_settings_v3',
  SESSIONS: 'quiet_sky_sessions_v1',
  ACTIVE_SESSION: 'quiet_sky_active_session_v1'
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

// Curated astronomical blackbody & aurora palette (harmonious starlight hues)
const SOURCES = {
  auto: {
    id: 'auto',
    name: 'Auto Constellation',
    shortName: 'Auto Constellation',
    badge: 'Recommended',
    desc: 'Low-overhead cascade: Wikimedia edits with automatic failover to Codeforces & Stack Exchange.',
    color: '#dce8ff',
    rgb: [220, 232, 255]
  },
  wikimedia: {
    id: 'wikimedia',
    name: 'Wikimedia Live Edits',
    shortName: 'Wikimedia',
    badge: 'Global Edits',
    desc: 'Real human edits across multilingual Wikipedia editions via lightweight REST polling.',
    color: '#9ec8ff',
    rgb: [158, 200, 255]
  },
  codeforces: {
    id: 'codeforces',
    name: 'Codeforces Submissions',
    shortName: 'Codeforces',
    badge: 'China-friendly',
    desc: 'Live competitive programming & algorithm problem submissions via JSONP.',
    color: '#84ddd0',
    rgb: [132, 221, 208]
  },
  stackexchange: {
    id: 'stackexchange',
    name: 'Academic Stack Exchange',
    shortName: 'Stack Exchange',
    badge: 'Math & Physics',
    desc: 'Active questions & answers across Math, Physics, Academia, TeX, and CS.',
    color: '#a8d8ea',
    rgb: [168, 216, 234]
  },
  crossref: {
    id: 'crossref',
    name: 'Crossref Research',
    shortName: 'Crossref',
    badge: 'Scholarship',
    desc: 'Newly deposited scholarly papers, preprints, and research DOIs worldwide.',
    color: '#f5d692',
    rgb: [245, 214, 146]
  },
  hackernews: {
    id: 'hackernews',
    name: 'Hacker News Live',
    shortName: 'Hacker News',
    badge: 'Builders',
    desc: 'Active technical discussions, essays, and builder activity via Firebase REST.',
    color: '#f2b086',
    rgb: [242, 176, 134]
  },
  custom: {
    id: 'custom',
    name: 'Custom Library URL',
    shortName: 'Custom Library',
    badge: 'Occupancy JSON',
    desc: 'Poll a public CORS-enabled library headcount JSON endpoint or personal proxy.',
    color: '#96dfb2',
    rgb: [150, 223, 178]
  },
  circadian: {
    id: 'circadian',
    name: 'Offline Circadian Sky',
    shortName: 'Circadian Sky',
    badge: '100% Offline',
    desc: 'Zero-network ambient observatory paced by global evening, midnight, and dawn zones.',
    color: '#e6ecf8',
    rgb: [230, 236, 248]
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

const PREFERS_REDUCED = Boolean(
  window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches
);

const SOUND_PRESETS = {
  cabin: { rain: 55, thunder: 20, fire: 40, wind: 0, waves: 0, brown: 0 },
  focus: { rain: 30, thunder: 0, fire: 0, wind: 20, waves: 0, brown: 50 },
  coastal: { rain: 0, thunder: 0, fire: 20, wind: 35, waves: 55, brown: 0 }
};

const DEFAULT_SETTINGS = {
  source: 'auto',
  customUrl: '',
  customKey: 'occupancy',
  companionsEnabled: true,
  peerRoom: '',
  peerBroker: 'auto',
  peerCustomBroker: '',
  showFilaments: true,
  showMeridian: true,
  calmMotion: PREFERS_REDUCED,
  showMurmur: false,
  showElapsed: false,
  soundEnabled: false,
  volRain: 55,
  volThunder: 20,
  volFire: 40,
  volWind: 0,
  volWaves: 0,
  volBrown: 0
};

function clamp(v, min, max) {
  if (!Number.isFinite(v)) return min;
  return v < min ? min : (v > max ? max : v);
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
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

function formatAgo(sec) {
  const s = Math.max(0, Math.floor(sec));
  if (s < 5) return 'just kindled';
  if (s < 60) return `${s}s ago`;
  const m = Math.floor(s / 60);
  return `${m}m ago`;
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
    // Migrate legacy volAir users cleanly onto the new focus soundscape
    if (parsed && parsed.volBrown == null && parsed.volWind == null && parsed.volAir != null && parsed.volRain === 25 && !parsed.volFire) {
      merged.volRain = DEFAULT_SETTINGS.volRain;
      merged.volThunder = DEFAULT_SETTINGS.volThunder;
      merged.volFire = DEFAULT_SETTINGS.volFire;
    }
    merged.volRain = clamp(Number(merged.volRain), 0, 100);
    merged.volThunder = clamp(Number(merged.volThunder), 0, 100);
    merged.volFire = clamp(Number(merged.volFire), 0, 100);
    merged.volWind = clamp(Number(merged.volWind), 0, 100);
    merged.volWaves = clamp(Number(merged.volWaves), 0, 100);
    merged.volBrown = clamp(Number(merged.volBrown), 0, 100);
    merged.showMeridian = merged.showMeridian !== false;
    merged.calmMotion = Boolean(merged.calmMotion);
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
    this.checkpointTimer = setInterval(() => this._writeCheckpoint(), 15000);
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
      version: 4,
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
   3. CURATED STEREO FOCUS SOUNDSCAPE ENGINE (Moodist-Inspired)
      - 6 organic nocturnal focus layers: Rain on Window, Distant Thunder,
        Hearth Fire, Wind in Pines, Midnight Surf, Warm Brown Noise
      - True 2-channel uncorrelated stereo coprime buffers (~1.1 MB total)
      - Zero idle DSP: every channel & timer runs ONLY when enabled && vol > 0
      - Full AudioContext.suspend() when muted (0% audio CPU)
   -------------------------------------------------------------------------- */

class SoundscapeEngine {
  constructor(settings) {
    this.ctx = null;
    this.masterGain = null;

    this.bufBrown = null;
    this.bufPink = null;
    this.bufWhite = null;

    // Lazy continuous stereo channel handles
    this._rainNode = null;
    this._fireNode = null;
    this._windNode = null;
    this._brownNode = null;

    // Event-driven organic texture timers
    this._rainDropTimer = null;
    this._thunderTimer = null;
    this._fireCrackleTimer = null;
    this._waveTimer = null;
    this._suspendTimer = null;

    this.enabled = false;
    this.vols = {
      rain: clamp(settings.volRain != null ? settings.volRain : 55, 0, 100) / 100,
      thunder: clamp(settings.volThunder != null ? settings.volThunder : 20, 0, 100) / 100,
      fire: clamp(settings.volFire != null ? settings.volFire : 40, 0, 100) / 100,
      wind: clamp(settings.volWind != null ? settings.volWind : 0, 0, 100) / 100,
      waves: clamp(settings.volWaves != null ? settings.volWaves : 0, 0, 100) / 100,
      brown: clamp(settings.volBrown != null ? settings.volBrown : 0, 0, 100) / 100
    };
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

    // 3 compact 2-channel uncorrelated stereo coprime noise buffers (~1.1 MB total)
    this.bufBrown = this._createStereoNoise(ctx, 4.3, 'brown');
    this.bufPink = this._createStereoNoise(ctx, 5.1, 'pink');
    this.bufWhite = this._createStereoNoise(ctx, 1.5, 'white');
    return true;
  }

  _createStereoNoise(ctx, seconds, kind) {
    const len = Math.floor(ctx.sampleRate * seconds);
    const fade = Math.min(3584, Math.floor(len * 0.07));
    const buffer = ctx.createBuffer(2, len, ctx.sampleRate);

    for (let ch = 0; ch < 2; ch += 1) {
      const data = buffer.getChannelData(ch);
      if (kind === 'white') {
        for (let i = 0; i < len; i += 1) {
          data[i] = Math.random() * 2 - 1;
        }
        continue;
      }

      if (kind === 'brown') {
        let last = 0;
        for (let i = 0; i < len; i += 1) {
          const white = Math.random() * 2 - 1;
          last = (last + 0.017 * white) / 1.017;
          data[i] = clamp(last * 3.5, -0.95, 0.95);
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
          data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.058;
          b6 = w * 0.115926;
        }
      }

      for (let i = 0; i < fade; i += 1) {
        const t = 0.5 - 0.5 * Math.cos((i / fade) * Math.PI);
        data[i] = data[i] * t + data[len - fade + i] * (1 - t);
      }
    }
    return buffer;
  }

  _connectPanned(node, panVal, dest) {
    if (typeof this.ctx.createStereoPanner === 'function') {
      const pan = this.ctx.createStereoPanner();
      pan.pan.value = clamp(panVal, -0.82, 0.82);
      node.connect(pan);
      pan.connect(dest);
      return pan;
    }
    node.connect(dest);
    return null;
  }

  /* -- 1. Rain on Window (Warm indoor glass-muffled stereo wash + gentle pane taps) -- */
  _syncRainChannel() {
    const want = this.enabled && this.vols.rain > 0.005;
    if (!want) {
      if (this._rainNode) {
        const handle = this._rainNode;
        this._rainNode = null;
        this._fadeAndStopHandle(handle);
      }
      if (this._rainDropTimer) {
        clearTimeout(this._rainDropTimer);
        this._rainDropTimer = null;
      }
      return;
    }
    if (!this.ctx) return;

    if (!this._rainNode) {
      const ctx = this.ctx;
      const src = ctx.createBufferSource();
      src.buffer = this.bufPink;
      src.loop = true;

      // Muffled glass-pane spectral shaping (cozy, zero harsh sibilance)
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 380;

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 2450;
      lp.Q.value = 0.6;

      const soften = ctx.createBiquadFilter();
      soften.type = 'peaking';
      soften.frequency.value = 1450;
      soften.Q.value = 0.9;
      soften.gain.value = -3.2;

      const gain = ctx.createGain();
      gain.gain.value = 0.0001;

      src.connect(hp);
      hp.connect(lp);
      lp.connect(soften);
      soften.connect(gain);
      gain.connect(this.masterGain);
      src.start();

      this._rainNode = { gain, sources: [src] };
    }
    this._rainNode.gain.gain.setTargetAtTime(this.vols.rain * 0.145, this.ctx.currentTime, 0.18);

    if (!this._rainDropTimer) {
      const scheduleDrop = () => {
        if (!this.enabled || this.vols.rain <= 0.005) {
          this._rainDropTimer = null;
          return;
        }
        const waitMs = 150 + Math.random() * 420;
        this._rainDropTimer = setTimeout(() => {
          this._rainDropTimer = null;
          if (!this.enabled || !this.ctx || this.ctx.state !== 'running' || this.vols.rain <= 0.005) return;

          const now = this.ctx.currentTime;
          const src = this.ctx.createBufferSource();
          src.buffer = this.bufWhite;

          const bp = this.ctx.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.value = 1350 + Math.random() * 2100;
          bp.Q.value = 3.8 + Math.random() * 2.6;

          const env = this.ctx.createGain();
          const dur = 0.014 + Math.random() * 0.018;
          const peak = (0.009 + Math.random() * 0.013) * this.vols.rain;
          env.gain.setValueAtTime(0.0001, now);
          env.gain.linearRampToValueAtTime(peak, now + 0.0022);
          env.gain.exponentialRampToValueAtTime(0.0001, now + dur);

          src.connect(bp);
          bp.connect(env);
          this._connectPanned(env, (Math.random() * 2 - 1) * 0.76, this.masterGain);
          src.start(now, Math.random() * 1.1, dur + 0.01);

          scheduleDrop();
        }, waitMs);
      };
      scheduleDrop();
    }
  }

  /* -- 2. Distant Thunder (Rolling far-off storm swells traveling slowly across horizon) -- */
  _syncThunderChannel() {
    const want = this.enabled && this.vols.thunder > 0.005;
    if (!want) {
      if (this._thunderTimer) {
        clearTimeout(this._thunderTimer);
        this._thunderTimer = null;
      }
      return;
    }
    if (this._thunderTimer) return;

    const triggerRoll = (initial) => {
      const waitMs = initial ? (1800 + Math.random() * 2400) : (10500 + Math.random() * 14500);
      this._thunderTimer = setTimeout(() => {
        this._thunderTimer = null;
        if (!this.enabled || !this.ctx || this.ctx.state !== 'running' || this.vols.thunder <= 0.005) return;

        const now = this.ctx.currentTime;
        const dur = 3.8 + Math.random() * 2.8;
        const src = this.ctx.createBufferSource();
        src.buffer = this.bufBrown;
        src.loop = true;

        const lp = this.ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(165 + Math.random() * 55, now);
        lp.frequency.exponentialRampToValueAtTime(46, now + dur);
        lp.Q.value = 1.1;

        const env = this.ctx.createGain();
        const peak = (0.16 + Math.random() * 0.11) * this.vols.thunder;
        env.gain.setValueAtTime(0.0001, now);
        env.gain.linearRampToValueAtTime(peak, now + 0.28 + Math.random() * 0.35);
        env.gain.linearRampToValueAtTime(peak * 0.44, now + dur * 0.38);
        env.gain.linearRampToValueAtTime(peak * 0.74, now + dur * 0.54);
        env.gain.exponentialRampToValueAtTime(0.0001, now + dur);

        src.connect(lp);
        lp.connect(env);
        const startPan = (Math.random() * 2 - 1) * 0.55;
        const panNode = this._connectPanned(env, startPan, this.masterGain);
        if (panNode) {
          panNode.pan.linearRampToValueAtTime(clamp(startPan + (Math.random() - 0.5) * 0.65, -0.75, 0.75), now + dur);
        }
        src.start(now, Math.random() * 2.2, dur + 0.12);

        triggerRoll(false);
      }, waitMs);
    };
    triggerRoll(true);
  }

  /* -- 3. Hearth Fire (Warm ember draft + soft flame bed + authentic dry-wood crackles) -- */
  _syncFireChannel() {
    const want = this.enabled && this.vols.fire > 0.005;
    if (!want) {
      if (this._fireNode) {
        const handle = this._fireNode;
        this._fireNode = null;
        this._fadeAndStopHandle(handle);
      }
      if (this._fireCrackleTimer) {
        clearTimeout(this._fireCrackleTimer);
        this._fireCrackleTimer = null;
      }
      return;
    }
    if (!this.ctx) return;

    if (!this._fireNode) {
      const ctx = this.ctx;
      const srcDraft = ctx.createBufferSource();
      srcDraft.buffer = this.bufBrown;
      srcDraft.loop = true;

      const draftBp = ctx.createBiquadFilter();
      draftBp.type = 'bandpass';
      draftBp.frequency.value = 102;
      draftBp.Q.value = 0.85;

      const flickerLfo = ctx.createOscillator();
      flickerLfo.type = 'sine';
      flickerLfo.frequency.value = 0.31;
      const flickerDepth = ctx.createGain();
      flickerDepth.gain.value = 24;
      flickerLfo.connect(flickerDepth);
      flickerDepth.connect(draftBp.frequency);

      // Gentle breathing flame hiss layer
      const srcFlame = ctx.createBufferSource();
      srcFlame.buffer = this.bufPink;
      srcFlame.loop = true;

      const flameBp = ctx.createBiquadFilter();
      flameBp.type = 'bandpass';
      flameBp.frequency.value = 680;
      flameBp.Q.value = 1.1;

      const flameGain = ctx.createGain();
      flameGain.gain.value = 0.11;

      const gain = ctx.createGain();
      gain.gain.value = 0.0001;

      srcDraft.connect(draftBp);
      draftBp.connect(gain);
      srcFlame.connect(flameBp);
      flameBp.connect(flameGain);
      flameGain.connect(gain);
      gain.connect(this.masterGain);

      srcDraft.start();
      srcFlame.start(0, 1.3);
      flickerLfo.start();

      this._fireNode = { gain, sources: [srcDraft, srcFlame, flickerLfo] };
    }
    this._fireNode.gain.gain.setTargetAtTime(this.vols.fire * 0.25, this.ctx.currentTime, 0.18);

    if (!this._fireCrackleTimer) {
      const scheduleCrackle = () => {
        if (!this.enabled || this.vols.fire <= 0.005) {
          this._fireCrackleTimer = null;
          return;
        }
        const delay = 130 + Math.random() * 640;
        this._fireCrackleTimer = setTimeout(() => {
          this._fireCrackleTimer = null;
          if (!this.enabled || !this.ctx || this.ctx.state !== 'running' || this.vols.fire <= 0.005) return;

          const burst = Math.random() < 0.34 ? 2 : 1;
          for (let b = 0; b < burst; b += 1) {
            const now = this.ctx.currentTime + b * (0.016 + Math.random() * 0.026);
            const src = this.ctx.createBufferSource();
            src.buffer = this.bufWhite;

            // Mix crisp fine ember crackles with occasional deeper woody log pops
            const isWoodPop = Math.random() < 0.24;
            const bp = this.ctx.createBiquadFilter();
            bp.type = 'bandpass';
            bp.frequency.value = isWoodPop ? (760 + Math.random() * 580) : (2500 + Math.random() * 3200);
            bp.Q.value = isWoodPop ? 4.2 : (2.6 + Math.random() * 2.0);

            const env = this.ctx.createGain();
            const dur = isWoodPop ? (0.014 + Math.random() * 0.012) : (0.0055 + Math.random() * 0.010);
            const amp = (isWoodPop ? 0.032 : (0.015 + Math.random() * 0.024)) * this.vols.fire;
            env.gain.setValueAtTime(0.0001, now);
            env.gain.linearRampToValueAtTime(amp, now + 0.0012);
            env.gain.exponentialRampToValueAtTime(0.0001, now + dur);

            src.connect(bp);
            bp.connect(env);
            this._connectPanned(env, (Math.random() * 2 - 1) * 0.38, this.masterGain);
            src.start(now, Math.random() * 1.1, dur + 0.008);
          }
          scheduleCrackle();
        }, delay);
      };
      scheduleCrackle();
    }
  }

  /* -- 4. Wind in Pines (Dual-band stereo forest breeze with asynchronous slow gusts) -- */
  _syncWindChannel() {
    const want = this.enabled && this.vols.wind > 0.005;
    if (!want) {
      if (this._windNode) {
        const handle = this._windNode;
        this._windNode = null;
        this._fadeAndStopHandle(handle);
      }
      return;
    }
    if (!this.ctx) return;

    if (!this._windNode) {
      const ctx = this.ctx;
      const src = ctx.createBufferSource();
      src.buffer = this.bufPink;
      src.loop = true;

      // Low pine-canopy sigh
      const bpLow = ctx.createBiquadFilter();
      bpLow.type = 'bandpass';
      bpLow.frequency.value = 310;
      bpLow.Q.value = 1.6;

      // Upper needle rustle
      const bpHigh = ctx.createBiquadFilter();
      bpHigh.type = 'bandpass';
      bpHigh.frequency.value = 740;
      bpHigh.Q.value = 2.0;

      // Irrational-ratio slow LFOs so gusts breathe organically without repeating
      const lfo1 = ctx.createOscillator();
      lfo1.type = 'sine';
      lfo1.frequency.value = 0.043;
      const lfo1Depth = ctx.createGain();
      lfo1Depth.gain.value = 115;
      lfo1.connect(lfo1Depth);
      lfo1Depth.connect(bpLow.frequency);

      const lfo2 = ctx.createOscillator();
      lfo2.type = 'sine';
      lfo2.frequency.value = 0.067;
      const lfo2Depth = ctx.createGain();
      lfo2Depth.gain.value = 230;
      lfo2.connect(lfo2Depth);
      lfo2Depth.connect(bpHigh.frequency);

      const highGain = ctx.createGain();
      highGain.gain.value = 0.38;

      const gain = ctx.createGain();
      gain.gain.value = 0.0001;

      src.connect(bpLow);
      bpLow.connect(gain);
      src.connect(bpHigh);
      bpHigh.connect(highGain);
      highGain.connect(gain);
      gain.connect(this.masterGain);

      src.start(0, 0.7);
      lfo1.start();
      lfo2.start();
      this._windNode = { gain, sources: [src, lfo1, lfo2] };
    }
    this._windNode.gain.gain.setTargetAtTime(this.vols.wind * 0.19, this.ctx.currentTime, 0.22);
  }

  /* -- 5. Midnight Surf (Natural irregular ocean swells & soft receding foam wash) -- */
  _syncWavesChannel() {
    const want = this.enabled && this.vols.waves > 0.005;
    if (!want) {
      if (this._waveTimer) {
        clearTimeout(this._waveTimer);
        this._waveTimer = null;
      }
      return;
    }
    if (this._waveTimer) return;

    const triggerWave = (initial) => {
      const waitMs = initial ? 180 : (6200 + Math.random() * 4400);
      this._waveTimer = setTimeout(() => {
        this._waveTimer = null;
        if (!this.enabled || !this.ctx || this.ctx.state !== 'running' || this.vols.waves <= 0.005) return;

        const now = this.ctx.currentTime;
        const swellIn = 2.8 + Math.random() * 1.4;
        const washOut = 4.6 + Math.random() * 2.2;
        const total = swellIn + washOut;
        const level = this.vols.waves;

        // Deep incoming surf swell (stereo brown)
        const srcSwell = this.ctx.createBufferSource();
        srcSwell.buffer = this.bufBrown;
        srcSwell.loop = true;

        const lpSwell = this.ctx.createBiquadFilter();
        lpSwell.type = 'lowpass';
        lpSwell.frequency.setValueAtTime(75, now);
        lpSwell.frequency.linearRampToValueAtTime(240 + Math.random() * 60, now + swellIn);
        lpSwell.frequency.exponentialRampToValueAtTime(65, now + total);

        const envSwell = this.ctx.createGain();
        envSwell.gain.setValueAtTime(0.0001, now);
        envSwell.gain.linearRampToValueAtTime(0.18 * level, now + swellIn);
        envSwell.gain.exponentialRampToValueAtTime(0.0001, now + total);

        srcSwell.connect(lpSwell);
        lpSwell.connect(envSwell);
        envSwell.connect(this.masterGain);
        srcSwell.start(now, Math.random() * 2.0, total + 0.15);

        // Soft foaming crest & receding shore shimmer (stereo pink)
        const srcFoam = this.ctx.createBufferSource();
        srcFoam.buffer = this.bufPink;
        srcFoam.loop = true;

        const bpFoam = this.ctx.createBiquadFilter();
        bpFoam.type = 'bandpass';
        bpFoam.frequency.setValueAtTime(950, now + swellIn * 0.45);
        bpFoam.frequency.linearRampToValueAtTime(1650, now + swellIn + 0.35);
        bpFoam.frequency.exponentialRampToValueAtTime(520, now + total);
        bpFoam.Q.value = 0.7;

        const envFoam = this.ctx.createGain();
        envFoam.gain.setValueAtTime(0.0001, now);
        envFoam.gain.setValueAtTime(0.0001, now + swellIn * 0.45);
        envFoam.gain.linearRampToValueAtTime(0.085 * level, now + swellIn + 0.3);
        envFoam.gain.exponentialRampToValueAtTime(0.0001, now + total);

        srcFoam.connect(bpFoam);
        bpFoam.connect(envFoam);
        envFoam.connect(this.masterGain);
        srcFoam.start(now + swellIn * 0.4, Math.random() * 2.4, total - swellIn * 0.35);

        triggerWave(false);
      }, waitMs);
    };
    triggerWave(true);
  }

  /* -- 6. Warm Brown Noise (Velvety stereo deep-focus blanket, Moodist favorite) -- */
  _syncBrownChannel() {
    const want = this.enabled && this.vols.brown > 0.005;
    if (!want) {
      if (this._brownNode) {
        const handle = this._brownNode;
        this._brownNode = null;
        this._fadeAndStopHandle(handle);
      }
      return;
    }
    if (!this.ctx) return;

    if (!this._brownNode) {
      const ctx = this.ctx;
      const src = ctx.createBufferSource();
      src.buffer = this.bufBrown;
      src.loop = true;

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 350;
      lp.Q.value = 0.55;

      const warmth = ctx.createBiquadFilter();
      warmth.type = 'lowshelf';
      warmth.frequency.value = 110;
      warmth.gain.value = 2.5;

      const gain = ctx.createGain();
      gain.gain.value = 0.0001;

      src.connect(lp);
      lp.connect(warmth);
      warmth.connect(gain);
      gain.connect(this.masterGain);
      src.start(0, 1.7);

      this._brownNode = { gain, sources: [src] };
    }
    this._brownNode.gain.gain.setTargetAtTime(this.vols.brown * 0.27, this.ctx.currentTime, 0.2);
  }

  _fadeAndStopHandle(handle) {
    if (!handle || !this.ctx) return;
    const now = this.ctx.currentTime;
    try {
      handle.gain.gain.cancelScheduledValues(now);
      handle.gain.gain.setTargetAtTime(0.0001, now, 0.055);
    } catch (_) {}
    setTimeout(() => {
      for (const s of handle.sources) {
        try { s.stop(); } catch (_) {}
        try { s.disconnect(); } catch (_) {}
      }
      try { handle.gain.disconnect(); } catch (_) {}
    }, 240);
  }

  _syncAllChannels() {
    this._syncRainChannel();
    this._syncThunderChannel();
    this._syncFireChannel();
    this._syncWindChannel();
    this._syncWavesChannel();
    this._syncBrownChannel();
  }

  setEnabled(on) {
    this.enabled = !!on;
    if (this._suspendTimer) {
      clearTimeout(this._suspendTimer);
      this._suspendTimer = null;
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
      this._syncAllChannels();
    } else if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(0.0001, now, 0.12);
      this._syncAllChannels();
      this._suspendTimer = setTimeout(() => {
        this._suspendTimer = null;
        if (!this.enabled && this.ctx && this.ctx.state === 'running') {
          this.ctx.suspend().catch(() => {});
        }
      }, 380);
    }
    return this.enabled;
  }

  setVolumes(map) {
    if (!map) return;
    for (const k of ['rain', 'thunder', 'fire', 'wind', 'waves', 'brown']) {
      if (map[k] != null) {
        this.vols[k] = clamp(Number(map[k]), 0, 100) / 100;
      }
    }
    if (this.ctx) {
      this._syncAllChannels();
    }
  }

  // Subtle self-disposing warm confirmation cue when lighting/resting the anchor star
  playAnchorCue(lit) {
    if (!this.enabled || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const notes = lit ? [196.0, 293.66] : [220.0, 146.83];
    notes.forEach((freq, idx) => {
      const start = now + idx * 0.09;
      const dur = lit ? 1.55 : 1.15;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);

      const env = this.ctx.createGain();
      env.gain.setValueAtTime(0.0001, start);
      env.gain.linearRampToValueAtTime(0.014, start + 0.045);
      env.gain.exponentialRampToValueAtTime(0.0001, start + dur);

      osc.connect(env);
      env.connect(this.masterGain);
      osc.start(start);
      osc.stop(start + dur + 0.05);
    });
  }

  // Keep non-intrusive no-ops so background presence events never interrupt deep focus
  playStellarChime() {}
  playSkyRipple() {}
}

/* --------------------------------------------------------------------------
   4. ZERO-ACCOUNT WEBSOCKET PEER COMPANIONS (PURE-JS MQTT 3.1.1 OVER WSS)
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

    this._rxBuf = null;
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
        this._disconnect(false, 'Offline', 'Offline · ambient sky only');
      }
    });
    const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    if (conn && typeof conn.addEventListener === 'function') {
      conn.addEventListener('change', () => {
        if (!this.enabled) return;
        if (!this._isNetworkSuitable()) {
          this._disconnect(true, 'Paused', 'Paused · slow or metered network');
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
      this._disconnect(true, 'Off', 'Peer sharing is turned off.');
      return;
    }

    this.backoffStep = 0;
    this.brokerIndex = 0;
    this._disconnect(true, 'Connecting…', 'Opening quiet peer relay…');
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
      this._emitStatus('paused', 'Paused', 'Waiting for a steadier connection.', 'Paused');
      return;
    }

    const brokers = this._getBrokerList();
    if (brokers.length === 0) {
      this._emitStatus('paused', 'Setup needed', 'Enter a valid wss:// relay URL below.', 'Custom');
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
    this._emitStatus('connecting', 'Connecting…', `Joining ${this.getRoomDisplayName()}…`, broker.name);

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
      this._handleConnectionFailure(ep, wasConnected ? 'Reconnecting quietly' : `${broker.name} unreachable`);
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
      this._emitStatus('connecting', 'Switching…', 'Trying backup relay…', 'Failover');
      this._scheduleConnect(450);
      return;
    }

    this.brokerIndex = (this.brokerIndex + 1) % Math.max(1, brokers.length);
    const delays = [10000, 30000, 90000, 180000];
    const delay = delays[Math.min(this.backoffStep, delays.length - 1)];
    this.backoffStep += 1;
    this._emitStatus('paused', 'Paused', `${reason} · retrying quietly.`, 'Standby');
    this._scheduleConnect(delay);
  }

  _disconnect(clearVisuals, shortText, detailText) {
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
    if (shortText) {
      this._emitStatus('paused', shortText, detailText || shortText, this.brokerMode === 'auto' ? 'Auto' : this.brokerMode.toUpperCase());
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

  _emitStatus(state, shortText, detailText, relayMeta) {
    this.cb.onStatus({
      state,
      shortText,
      detailText,
      relayMeta: relayMeta || (this.activeBrokerName || 'Auto'),
      peerCount: this._peers.size
    });
  }

  _updateConnectedStatus() {
    if (!this.connected) return;
    const n = this._peers.size;
    const shortText = n === 0 ? 'Live' : `${n} nearby`;
    const detailText = n === 0
      ? (this.roomName ? `In "${this.roomName}" · waiting for peers.` : 'Sharing the open observatory anonymously.')
      : `${n} fellow focuser${n === 1 ? '' : 's'} in ${this.getRoomDisplayName()}.`;
    const rttPart = this.lastRttMs !== null ? ` · ${Math.round(this.lastRttMs)} ms` : '';
    const relayMeta = `${this.activeBrokerName || 'Auto'}${rttPart}`;
    this._emitStatus('online', shortText, detailText, relayMeta);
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
      buf = chunk;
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
            this._disconnect(true, 'Paused', 'Paused due to high latency.');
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
        this._disconnect(true, 'Paused', 'Paused · slow network.');
        return;
      }
      this._pingSentAt = performance.now();
      this._sendRaw(new Uint8Array([0xC0, 0x00]));
      if (this._pingTimeout) clearTimeout(this._pingTimeout);
      this._pingTimeout = setTimeout(() => {
        if (ep !== this.epoch || !this.connected) return;
        this._handleConnectionFailure(ep, 'Network quality dropped');
      }, 8000);
    }, 28000);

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
   5. LOW-CPU MULTI-SOURCE PRESENCE ENGINE
      - Replaces 100-msg/s Wikimedia SSE firehose with gentle 15s REST polling
      - Enriches every star with truthful human context for interactive whispers
      - Complete suspend when tab is hidden without PiP
   -------------------------------------------------------------------------- */

const CIRCADIAN_CITIES = [
  { name: 'Tokyo', offset: 9 },
  { name: 'Seoul', offset: 9 },
  { name: 'Taipei', offset: 8 },
  { name: 'Singapore', offset: 8 },
  { name: 'Bengaluru', offset: 5.5 },
  { name: 'Istanbul', offset: 3 },
  { name: 'Berlin', offset: 1 },
  { name: 'Paris', offset: 1 },
  { name: 'London', offset: 0 },
  { name: 'São Paulo', offset: -3 },
  { name: 'New York', offset: -5 },
  { name: 'Toronto', offset: -5 },
  { name: 'Chicago', offset: -6 },
  { name: 'San Francisco', offset: -8 },
  { name: 'Sydney', offset: 10 }
];

class PresenceEngine {
  constructor(callbacks) {
    this.cb = callbacks;
    this.switchEpoch = 0;
    this.currentSource = 'auto';
    this.customUrl = '';
    this.customKey = 'occupancy';
    this._suspended = false;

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
    this._wikiIndex = 0;
    this._wikiLangs = ['en', 'de', 'fr', 'ja', 'es'];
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
      this._startWikimediaRest(epoch, false);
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
    }, 4000);
  }

  _teardownAll() {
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

  _fetchTracked(url, timeoutMs) {
    const ac = new AbortController();
    this._abortControllers.add(ac);
    let timer = null;
    if (timeoutMs) {
      timer = setTimeout(() => {
        try { ac.abort(); } catch (_) {}
      }, timeoutMs);
    }
    return fetch(url, { signal: ac.signal }).finally(() => {
      if (timer) clearTimeout(timer);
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

  _emitStar(epoch, sourceId, personInfo, murmurText) {
    if (epoch !== this.switchEpoch || this._suspended) return;
    const now = Date.now();
    this._recentEvents.push(now);
    const meta = SOURCES[sourceId] || SOURCES[this.currentSource] || SOURCES.auto;
    const rgb = (personInfo && personInfo.rgb) || meta.rgb;
    const color = (personInfo && personInfo.color) || meta.color;
    this.cb.onStarEvent({
      sourceId,
      rgb,
      color,
      primary: (personInfo && personInfo.primary) || `Someone active · ${meta.shortName}`,
      meta: (personInfo && personInfo.meta) || meta.shortName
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

  _startAutoConstellation(epoch) {
    // Try lightweight Wikimedia REST first; fail over gracefully if unreachable
    this._startWikimediaRest(epoch, true, () => {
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

  /* -- Lightweight MediaWiki RecentChanges REST Poller (replaces 100-msg/s SSE firehose) -- */
  _startWikimediaRest(epoch, isAuto, onAutoFail) {
    let failedInitial = false;

    const poll = async (isInitial) => {
      if (epoch !== this.switchEpoch || (!isInitial && this._suspended)) return;
      const lang = isInitial ? 'en' : this._wikiLangs[this._wikiIndex % this._wikiLangs.length];
      this._wikiIndex += 1;
      try {
        const url = `https://${lang}.wikipedia.org/w/api.php?action=query&list=recentchanges&rcshow=!bot&rcprop=title|ids|timestamp|sizes&rclimit=14&format=json&origin=*`;
        const res = await this._fetchTracked(url, 6000);
        if (!res.ok) throw new Error(`Wiki HTTP ${res.status}`);
        const json = await res.json();
        if (epoch !== this.switchEpoch) return;

        const list = json && json.query && Array.isArray(json.query.recentchanges)
          ? json.query.recentchanges
          : [];
        if (list.length === 0) return;

        this._markLive(epoch, 'wikimedia');
        const fresh = list.filter((rc) => rc && rc.rcid && this._rememberId(`wk-${lang}-${rc.rcid}`));
        const cap = isInitial ? (isAuto ? 12 : 14) : (isAuto ? 5 : 7);
        const batch = fresh.slice(0, cap);

        batch.forEach((rc, idx) => {
          const delay = isInitial ? idx * 210 : idx * 1850;
          this._addTimeout(() => {
            if (epoch !== this.switchEpoch) return;
            const title = String(rc.title || 'article').slice(0, 52);
            const delta = Number.isFinite(rc.newlen) && Number.isFinite(rc.oldlen)
              ? rc.newlen - rc.oldlen
              : null;
            const sizeNote = delta != null && delta !== 0
              ? ` · ${delta > 0 ? '+' : ''}${delta} B`
              : '';
            this._emitStar(
              epoch,
              'wikimedia',
              {
                primary: `Editing "${title}"`,
                meta: `Wikipedia (${lang})${sizeNote}`
              },
              `Wikimedia (${lang}) · ${title}`
            );
          }, delay);
        });
      } catch (_) {
        if (isInitial && !failedInitial && this._activeProviders.size === 0) {
          failedInitial = true;
          if (isAuto && onAutoFail) onAutoFail();
          else if (!isAuto) this._fallbackToCircadian(epoch, 'Wikimedia unreachable — using Circadian Sky');
        }
      }
    };

    poll(true);
    this._addInterval(() => poll(false), isAuto ? 16000 : 12000);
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

        const cap = isInitial ? (isAuto ? 10 : 16) : (isAuto ? 5 : 7);
        const batch = fresh.slice(0, cap);
        batch.forEach((sub, idx) => {
          const delay = isInitial ? idx * 190 : idx * 1500;
          this._addTimeout(() => {
            if (epoch !== this.switchEpoch) return;
            const prob = sub.problem ? `${sub.problem.contestId || ''}${sub.problem.index || ''} ${sub.problem.name || ''}`.trim() : 'algorithm problem';
            const lang = sub.programmingLanguage || 'code';
            this._emitStar(
              epoch,
              'codeforces',
              {
                primary: `Solving ${prob.slice(0, 44)}`,
                meta: `Codeforces · ${lang}`
              },
              `Codeforces · ${lang} · ${prob.slice(0, 56)}`
            );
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

      script.src = `https://codeforces.com/api/problemset.recentStatus?count=22&jsonp=${cbName}`;
      document.head.appendChild(script);
    };

    poll(true);
    this._addInterval(() => poll(false), isAuto ? 32000 : 20000);
  }

  _startStackExchange(epoch, isAuto) {
    const poll = async (isInitial) => {
      if (epoch !== this.switchEpoch || (!isInitial && this._suspended)) return;
      const site = this._seSites[this._seSiteIndex % this._seSites.length];
      this._seSiteIndex += 1;
      try {
        const url = `https://api.stackexchange.com/2.3/questions?order=desc&sort=activity&pagesize=14&site=${site}`;
        const res = await this._fetchTracked(url, 6500);
        if (!res.ok) throw new Error('SE HTTP error');
        const json = await res.json();
        if (epoch !== this.switchEpoch) return;
        if (!json || !Array.isArray(json.items)) return;

        this._markLive(epoch, 'stackexchange');
        const fresh = json.items.filter((q) => q && q.question_id && this._rememberId(`se-${site}-${q.question_id}`));
        const batch = fresh.slice(0, isInitial ? (isAuto ? 8 : 14) : (isAuto ? 4 : 6));
        batch.forEach((q, idx) => {
          const delay = isInitial ? idx * 190 : idx * 1600;
          this._addTimeout(() => {
            if (epoch !== this.switchEpoch) return;
            const title = (q.title || 'question').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
            this._emitStar(
              epoch,
              'stackexchange',
              {
                primary: title.slice(0, 52),
                meta: `Stack Exchange · ${site}`
              },
              `Stack Exchange (${site}) · ${title.slice(0, 62)}`
            );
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
    this._addInterval(() => poll(false), isAuto ? 42000 : 26000);
  }

  _startCrossref(epoch, isAuto) {
    const poll = async (isInitial) => {
      if (epoch !== this.switchEpoch || (!isInitial && this._suspended)) return;
      try {
        const url = 'https://api.crossref.org/works?sort=deposited&order=desc&rows=14&select=DOI,title,type';
        const res = await this._fetchTracked(url, 7000);
        if (!res.ok) throw new Error('Crossref HTTP error');
        const json = await res.json();
        if (epoch !== this.switchEpoch) return;
        const items = json && json.message && Array.isArray(json.message.items) ? json.message.items : [];
        if (items.length === 0) return;

        this._markLive(epoch, 'crossref');
        const fresh = items.filter((it) => it && it.DOI && this._rememberId(`cr-${it.DOI}`));
        const batch = fresh.slice(0, isInitial ? (isAuto ? 8 : 14) : (isAuto ? 3 : 5));
        batch.forEach((it, idx) => {
          const delay = isInitial ? idx * 200 : idx * 1700;
          this._addTimeout(() => {
            if (epoch !== this.switchEpoch) return;
            const rawTitle = Array.isArray(it.title) && it.title[0] ? it.title[0] : it.DOI;
            this._emitStar(
              epoch,
              'crossref',
              {
                primary: String(rawTitle).slice(0, 52),
                meta: `Crossref · ${it.type || 'research work'}`
              },
              `Crossref · ${String(rawTitle).slice(0, 64)}`
            );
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
    this._addInterval(() => poll(false), isAuto ? 45000 : 32000);
  }

  _startHackerNews(epoch) {
    const poll = async (isInitial) => {
      if (epoch !== this.switchEpoch || (!isInitial && this._suspended)) return;
      try {
        const res = await this._fetchTracked('https://hacker-news.firebaseio.com/v0/updates.json', 6500);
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
        const countToSpawn = isInitial ? clamp(totalNew, 14, 20) : clamp(totalNew, 1, 7);
        const spanMs = isInitial ? 2800 : 8500;

        for (let i = 0; i < countToSpawn; i += 1) {
          const delay = Math.round((i / Math.max(1, countToSpawn)) * spanMs);
          const profileHint = freshProfiles[i % Math.max(1, freshProfiles.length)];
          this._addTimeout(() => {
            if (epoch !== this.switchEpoch) return;
            const whisper = profileHint ? `HN · @${profileHint} active` : null;
            this._emitStar(
              epoch,
              'hackernews',
              {
                primary: profileHint ? `Builder @${profileHint}` : 'Active HN discussion',
                meta: 'Hacker News Live'
              },
              whisper
            );
          }, delay);
        }

        if (freshItems.length > 0 && this.cb.wantsMurmur && this.cb.wantsMurmur()) {
          const pickId = freshItems[0];
          this._fetchTracked(`https://hacker-news.firebaseio.com/v0/item/${pickId}.json`, 5000)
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
    this._addInterval(() => poll(false), 16000);
  }

  _startCustomLibrary(epoch) {
    if (!this.customUrl) {
      this._fallbackToCircadian(epoch, 'Add a Custom JSON URL in Settings');
      return;
    }

    const poll = async (isInitial) => {
      if (epoch !== this.switchEpoch || (!isInitial && this._suspended)) return;
      try {
        const res = await this._fetchTracked(this.customUrl, 7000);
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

  _makeCircadianPersona() {
    const nowUtc = new Date();
    const utcHrs = nowUtc.getUTCHours() + nowUtc.getUTCMinutes() / 60;
    const city = CIRCADIAN_CITIES[Math.floor(Math.random() * CIRCADIAN_CITIES.length)];
    const localHr = (utcHrs + city.offset + 24) % 24;
    let phase = 'Quiet work';
    let period = 'daylight';
    let rgb = [166, 218, 224];
    let color = '#a6dae0';
    if (localHr >= 22 || localHr < 5) {
      phase = 'Late-night focus';
      period = 'midnight hours';
      rgb = [166, 204, 255];
      color = '#a6ccff';
    } else if (localHr >= 5 && localHr < 9) {
      phase = 'Early-morning study';
      period = 'dawn';
      rgb = [246, 198, 168];
      color = '#f6c6a8';
    } else if (localHr >= 18 && localHr < 22) {
      phase = 'Evening reading';
      period = 'dusk';
      rgb = [245, 214, 148];
      color = '#f5d694';
    }
    return {
      primary: `${phase} · ${city.name}`,
      meta: `Circadian Sky · ${period}`,
      rgb,
      color
    };
  }

  _startCircadian(epoch, isAutoFallback) {
    this._markLive(epoch, 'circadian');
    const utcHour = new Date().getUTCHours() + new Date().getUTCMinutes() / 60;
    const wave = 0.5 + 0.5 * Math.sin(((utcHour - 6) / 24) * Math.PI * 2);
    const initialStars = Math.round(22 + wave * 18);

    for (let i = 0; i < initialStars; i += 1) {
      this._addTimeout(() => {
        if (epoch !== this.switchEpoch) return;
        const persona = this._makeCircadianPersona();
        this._emitStar(
          epoch,
          'circadian',
          persona,
          i === 0 ? (isAutoFallback ? 'Offline Circadian Sky · ambient constellation' : 'Circadian Quiet Sky · serene ambient presence') : null
        );
      }, i * 115);
    }

    this._addInterval(() => {
      if (epoch !== this.switchEpoch || this._suspended) return;
      this._emitStar(epoch, 'circadian', this._makeCircadianPersona(), null);
    }, 3800);
  }

  _fallbackToCircadian(epoch, notice) {
    if (epoch !== this.switchEpoch) return;
    if (notice) this.cb.onMurmur(notice);
    this._startCircadian(epoch, true);
  }
}

/* --------------------------------------------------------------------------
   6. DUAL-LAYER ULTRA-LOW-CPU STARFIELD RENDERER
      - Static Layer (#sky-static): Milky Way veil, 160 pinpoint deep-field stars
        & optional observatory astrolabe meridian (drawn ONLY on resize -> 0% CPU)
      - Dynamic Layer (#sky-canvas): Low-power WebGL analytic shader renderer
        with zero-GC Float32Array batching (automatic Canvas 2D fallback)
      - Smooth horizon edge-fade envelope & sidereal drift (ZERO border jumping)
      - Human-presence features: arrival trails, companion resonance arcs,
        interactive hover/tap inspection & sky ripples
   -------------------------------------------------------------------------- */

const MAX_STARS = 74;
const MAX_LINES = 320;
const MAX_QUADS = 380;

const LINE_VS = `
attribute vec2 aPos;
attribute vec4 aColor;
uniform vec2 uRes;
varying vec4 vColor;
void main() {
  vec2 clip = (aPos / uRes) * 2.0 - 1.0;
  gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
  vColor = aColor;
}
`;

const LINE_FS = `
precision mediump float;
varying vec4 vColor;
void main() {
  gl_FragColor = vec4(vColor.rgb * vColor.a, vColor.a);
}
`;

const QUAD_VS = `
attribute vec2 aPos;
attribute vec2 aUv;
attribute vec4 aColor;
attribute vec3 aMeta;
uniform vec2 uRes;
varying vec2 vUv;
varying vec4 vColor;
varying vec3 vMeta;
void main() {
  vec2 clip = (aPos / uRes) * 2.0 - 1.0;
  gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
  vUv = aUv;
  vColor = aColor;
  vMeta = aMeta;
}
`;

// vMeta.x = kind (0 = photometric star, 1 = crisp airy ring, 2 = expanding wave, 3 = hover reticle)
// vMeta.y = param (star diffraction glint / ring stroke thickness in UV)
// vMeta.z = extra (core warmth / inner softness)
const QUAD_FS = `
precision mediump float;
varying vec2 vUv;
varying vec4 vColor;
varying vec3 vMeta;

void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r2 = dot(p, p);
  if (r2 > 1.0) discard;
  float kind = vMeta.x;

  if (kind < 0.5) {
    // Photometric human star: pinpoint core + airy halo + delicate 4-point diffraction glint
    float r = sqrt(r2);
    float core = exp(-r2 * 48.0);
    float inner = exp(-r2 * 11.5) * 0.58;
    float halo = exp(-r * 3.85) * 0.34 * (1.0 - r);
    float glintAmt = vMeta.y;
    float glint = 0.0;
    if (glintAmt > 0.01) {
      vec2 ap = abs(p);
      if (ap.y < 0.22 || ap.x < 0.22) {
        float ax = ap.y < 0.22 ? exp(-ap.y * 34.0 - ap.x * 3.8) : 0.0;
        float ay = ap.x < 0.22 ? exp(-ap.x * 34.0 - ap.y * 3.8) : 0.0;
        glint = (ax + ay) * glintAmt * (1.0 - r) * 0.55;
      }
    }
    float intensity = clamp(core + inner + halo + glint, 0.0, 1.35);
    vec3 col = mix(vColor.rgb, vec3(1.0, 0.99, 0.97), clamp(core * 0.85 + inner * 0.25, 0.0, 1.0));
    float a = clamp(intensity * vColor.a, 0.0, 1.0);
    gl_FragColor = vec4(col * a, a);
    return;
  }

  if (kind < 1.5) {
    // Analytic anti-aliased thin celestial ring (discard hollow center to save ~50% fillrate)
    if (r2 < 0.45) discard;
    float r = sqrt(r2);
    float thick = max(0.012, vMeta.y);
    float dist = abs(r - 0.86);
    float edge = 1.0 - smoothstep(thick * 0.35, thick * 1.45, dist);
    float aura = exp(-dist * 14.0) * 0.22;
    float a = clamp((edge + aura) * vColor.a, 0.0, 1.0);
    gl_FragColor = vec4(vColor.rgb * a, a);
    return;
  }

  if (kind < 2.5) {
    // Expanding gossamer ripple / slew wave (discard hollow interior)
    if (r2 < 0.25) discard;
    float r = sqrt(r2);
    float thick = max(0.014, vMeta.y);
    float dist = abs(r - 0.92);
    float ring = 1.0 - smoothstep(thick * 0.3, thick * 1.6, dist);
    float tail = smoothstep(0.55, 0.92, r) * (1.0 - smoothstep(0.92, 1.0, r)) * 0.22;
    float a = clamp((ring + tail) * vColor.a, 0.0, 1.0);
    gl_FragColor = vec4(vColor.rgb * a, a);
    return;
  }

  // Hover celestial reticle: 4 delicate corner arcs (discard hollow interior)
  if (r2 < 0.48) discard;
  float r = sqrt(r2);
  float dist = abs(r - 0.84);
  float ring = 1.0 - smoothstep(0.025, 0.075, dist);
  float corner = smoothstep(0.32, 0.52, abs(p.x * p.y) / max(0.001, r2));
  float a = clamp(ring * corner * vColor.a, 0.0, 1.0);
  gl_FragColor = vec4(vColor.rgb * a, a);
}
`;

// Pre-allocated anchor mote descriptors (zero per-frame heap allocation)
const ANCHOR_MOTES = [
  { ring: 1, speed: 0.16, offset: 0.4, sz: 5.5, baseA: 0.42, litA: 0.52 },
  { ring: 1, speed: 0.16, offset: 3.54, sz: 4.3, baseA: 0.30, litA: 0.45 },
  { ring: 2, speed: -0.10, offset: 1.2, sz: 4.8, baseA: 0.26, litA: 0.46 },
  { ring: 2, speed: -0.10, offset: 4.35, sz: 4.0, baseA: 0.22, litA: 0.38 }
];

class StarfieldRenderer {
  constructor(staticCanvas, canvas, options) {
    this.staticCanvas = staticCanvas;
    this.staticCtx = staticCanvas.getContext('2d');
    this.canvas = canvas;

    this.showFilaments = options.showFilaments !== false;
    this.showMeridian = options.showMeridian !== false;
    this.calmMotion = Boolean(options.calmMotion);

    this.isLit = false;
    this.litBlend = 0;
    this.time = 0;
    this.lastStepAt = performance.now();
    this.lastRenderAt = 0;
    this.lastPipRenderAt = 0;
    this.boostUntil = performance.now() + 1400;
    this.errorThrottleAt = 0;
    this._compPos = { x: 0, y: 0 };
    this._glLineResDirty = true;
    this._glQuadResDirty = true;

    this.width = Math.max(1, window.innerWidth);
    this.height = Math.max(1, window.innerHeight);
    this.dpr = 1;

    this.stars = [];
    this.companions = new Map();
    this.ripples = [];
    this.slewWaves = [];
    this.resonanceArcs = [];
    this.hoveredTarget = null;

    // Deterministic static deep-field seed
    this.staticStars = this._generateStaticStars(170);

    // Scheduling & PiP state
    this.rafId = null;
    this.bgPipTimer = null;
    this.pipTargetCanvas = null;
    this.pipTargetCtx = null;
    this.pipActive = false;
    this.modalPaused = false;

    // Try low-power WebGL first; automatically fallback to Canvas 2D if unavailable
    this.gl = null;
    this.ctx2d = null;
    this.spriteCache2d = new Map();
    this._initRenderBackend();

    this.resize();
    this._syncScheduling();
  }

  _generateStaticStars(count) {
    const out = [];
    let seed = 918273645;
    const rand = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const tints = [
      [216, 230, 255],
      [194, 216, 255],
      [245, 236, 218],
      [226, 234, 248]
    ];
    for (let i = 0; i < count; i += 1) {
      out.push({
        nx: rand(),
        ny: rand(),
        r: 0.45 + rand() * 0.95,
        alpha: 0.08 + rand() * 0.28,
        tint: tints[Math.floor(rand() * tints.length)]
      });
    }
    return out;
  }

  _initRenderBackend() {
    try {
      const gl = this.canvas.getContext('webgl', {
        alpha: true,
        antialias: false,
        depth: false,
        stencil: false,
        premultipliedAlpha: true,
        preserveDrawingBuffer: false,
        powerPreference: 'low-power'
      });
      if (gl && this._setupWebGL(gl)) {
        this.gl = gl;
        this.canvas.addEventListener('webglcontextlost', (e) => {
          e.preventDefault();
          this.gl = null;
        });
        this.canvas.addEventListener('webglcontextrestored', () => {
          if (this._setupWebGL(gl)) {
            this.gl = gl;
            this.resize();
          }
        });
        return;
      }
    } catch (_) {}

    this.gl = null;
    this.ctx2d = this.canvas.getContext('2d', { alpha: true });
    this._init2dSprites();
  }

  _compileShader(gl, type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      gl.deleteShader(sh);
      return null;
    }
    return sh;
  }

  _linkProgram(gl, vsSrc, fsSrc) {
    const vs = this._compileShader(gl, gl.VERTEX_SHADER, vsSrc);
    const fs = this._compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
    if (!vs || !fs) return null;
    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      gl.deleteProgram(prog);
      return null;
    }
    return prog;
  }

  _setupWebGL(gl) {
    const lineProg = this._linkProgram(gl, LINE_VS, LINE_FS);
    const quadProg = this._linkProgram(gl, QUAD_VS, QUAD_FS);
    if (!lineProg || !quadProg) return false;

    this.glRes = {
      lineProg,
      linePosLoc: gl.getAttribLocation(lineProg, 'aPos'),
      lineColLoc: gl.getAttribLocation(lineProg, 'aColor'),
      lineResLoc: gl.getUniformLocation(lineProg, 'uRes'),
      lineBuf: gl.createBuffer(),
      lineData: new Float32Array(MAX_LINES * 2 * 6),
      lineVerts: 0,

      quadProg,
      quadPosLoc: gl.getAttribLocation(quadProg, 'aPos'),
      quadUvLoc: gl.getAttribLocation(quadProg, 'aUv'),
      quadColLoc: gl.getAttribLocation(quadProg, 'aColor'),
      quadMetaLoc: gl.getAttribLocation(quadProg, 'aMeta'),
      quadResLoc: gl.getUniformLocation(quadProg, 'uRes'),
      quadBuf: gl.createBuffer(),
      quadIdxBuf: gl.createBuffer(),
      quadData: new Float32Array(MAX_QUADS * 4 * 11),
      quadCount: 0
    };

    const indices = new Uint16Array(MAX_QUADS * 6);
    for (let i = 0; i < MAX_QUADS; i += 1) {
      const v = i * 4;
      const o = i * 6;
      indices[o] = v;
      indices[o + 1] = v + 1;
      indices[o + 2] = v + 2;
      indices[o + 3] = v;
      indices[o + 4] = v + 2;
      indices[o + 5] = v + 3;
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.glRes.quadIdxBuf);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);

    gl.bindBuffer(gl.ARRAY_BUFFER, this.glRes.lineBuf);
    gl.bufferData(gl.ARRAY_BUFFER, this.glRes.lineData.byteLength, gl.DYNAMIC_DRAW);

    gl.bindBuffer(gl.ARRAY_BUFFER, this.glRes.quadBuf);
    gl.bufferData(gl.ARRAY_BUFFER, this.glRes.quadData.byteLength, gl.DYNAMIC_DRAW);

    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.clearColor(0, 0, 0, 0);
    return true;
  }

  _makeRadialSprite2d(size, stops) {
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

  _init2dSprites() {
    if (this.sprites2d) return;
    this.sprites2d = {
      anchorCool: this._makeRadialSprite2d(144, [
        [0.0, 'rgba(255, 255, 255, 1.0)'],
        [0.06, 'rgba(236, 244, 255, 0.96)'],
        [0.16, 'rgba(210, 226, 255, 0.44)'],
        [0.40, 'rgba(174, 198, 244, 0.16)'],
        [1.0, 'rgba(0, 0, 0, 0)']
      ]),
      anchorWarm: this._makeRadialSprite2d(144, [
        [0.0, 'rgba(255, 255, 255, 1.0)'],
        [0.07, 'rgba(255, 246, 224, 0.98)'],
        [0.18, 'rgba(248, 216, 154, 0.62)'],
        [0.44, 'rgba(240, 194, 122, 0.22)'],
        [1.0, 'rgba(0, 0, 0, 0)']
      ]),
      compRest: this._makeRadialSprite2d(56, [
        [0.0, 'rgba(255, 255, 255, 0.94)'],
        [0.16, 'rgba(208, 222, 246, 0.72)'],
        [0.46, 'rgba(188, 206, 240, 0.20)'],
        [1.0, 'rgba(0, 0, 0, 0)']
      ]),
      compLit: this._makeRadialSprite2d(56, [
        [0.0, 'rgba(255, 255, 255, 1.0)'],
        [0.16, 'rgba(255, 232, 206, 0.92)'],
        [0.46, 'rgba(242, 190, 155, 0.34)'],
        [1.0, 'rgba(0, 0, 0, 0)']
      ]),
      moteCool: this._makeRadialSprite2d(16, [
        [0.0, 'rgba(255, 255, 255, 0.92)'],
        [0.45, 'rgba(210, 226, 255, 0.42)'],
        [1.0, 'rgba(0, 0, 0, 0)']
      ]),
      moteWarm: this._makeRadialSprite2d(16, [
        [0.0, 'rgba(255, 250, 234, 0.96)'],
        [0.45, 'rgba(246, 212, 156, 0.48)'],
        [1.0, 'rgba(0, 0, 0, 0)']
      ])
    };
  }

  _getStarSprite2d(rgb) {
    const key = `${rgb[0]},${rgb[1]},${rgb[2]}`;
    if (this.spriteCache2d.has(key)) return this.spriteCache2d.get(key);
    const off = this._makeRadialSprite2d(48, [
      [0.0, 'rgba(255, 255, 255, 1.0)'],
      [0.14, `rgba(${Math.min(255, rgb[0] + 45)}, ${Math.min(255, rgb[1] + 45)}, ${Math.min(255, rgb[2] + 45)}, 0.92)`],
      [0.36, `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, 0.34)`],
      [0.72, `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, 0.07)`],
      [1.0, 'rgba(0, 0, 0, 0)']
    ]);
    this.spriteCache2d.set(key, off);
    return off;
  }

  /* -- Single-Paint Static Deep-Field & Astrolabe Layer (0% Per-Frame CPU) -- */
  _renderStaticLayer() {
    const ctx = this.staticCtx;
    if (!ctx) return;
    const w = this.width;
    const h = this.height;
    const cx = w * 0.5;
    const cy = h * 0.5;
    const minDim = Math.min(w, h);

    ctx.clearRect(0, 0, w, h);

    // 1. Whisper-faint tilted Milky Way starlight veil
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-0.42);
    const mw = ctx.createLinearGradient(0, -minDim * 0.42, 0, minDim * 0.42);
    mw.addColorStop(0.0, 'rgba(148, 178, 232, 0)');
    mw.addColorStop(0.35, 'rgba(148, 178, 232, 0.018)');
    mw.addColorStop(0.5, 'rgba(182, 206, 246, 0.036)');
    mw.addColorStop(0.65, 'rgba(148, 178, 232, 0.018)');
    mw.addColorStop(1.0, 'rgba(148, 178, 232, 0)');
    ctx.fillStyle = mw;
    ctx.fillRect(-w, -minDim * 0.42, w * 2, minDim * 0.84);
    ctx.restore();

    // 2. Crisp pinpoint deep-field background stars
    for (let i = 0; i < this.staticStars.length; i += 1) {
      const st = this.staticStars[i];
      const sx = st.nx * w;
      const sy = st.ny * h;
      ctx.fillStyle = `rgba(${st.tint[0]},${st.tint[1]},${st.tint[2]},${st.alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(sx, sy, st.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3. Delicate Observatory Astrolabe / Meridian Arcs
    if (this.showMeridian) {
      ctx.save();
      ctx.strokeStyle = 'rgba(198, 218, 250, 0.048)';
      ctx.lineWidth = 1;

      const rOuter = Math.max(160, minDim * 0.42);
      const rMid = rOuter * 0.64;

      ctx.beginPath();
      ctx.arc(cx, cy, rOuter, 0, Math.PI * 2);
      ctx.stroke();

      ctx.setLineDash([2, 8]);
      ctx.strokeStyle = 'rgba(198, 218, 250, 0.036)';
      ctx.beginPath();
      ctx.arc(cx, cy, rMid, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Subtle 12-hour cardinal & meridian degree ticks on outer ring
      ctx.strokeStyle = 'rgba(206, 224, 252, 0.075)';
      for (let t = 0; t < 24; t += 1) {
        const ang = (t / 24) * Math.PI * 2;
        const len = t % 6 === 0 ? 8 : 4;
        const x1 = cx + Math.cos(ang) * (rOuter - len);
        const y1 = cy + Math.sin(ang) * (rOuter - len);
        const x2 = cx + Math.cos(ang) * (rOuter + len * 0.35);
        const y2 = cy + Math.sin(ang) * (rOuter + len * 0.35);
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }

      // Faint celestial equator curve
      ctx.strokeStyle = 'rgba(198, 218, 250, 0.032)';
      ctx.beginPath();
      ctx.ellipse(cx, cy, rOuter * 1.18, rOuter * 0.34, -0.24, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  _boost(ms) {
    this.boostUntil = Math.max(this.boostUntil, performance.now() + (ms || 1400));
  }

  resize() {
    const nextW = Math.max(1, window.innerWidth);
    const nextH = Math.max(1, window.innerHeight);
    const rawDpr = window.devicePixelRatio || 1;
    // Static backdrop paints once on resize: keep up to 2x crispness at 0 runtime cost
    const staticDpr = Math.min(2, rawDpr);
    // Live glowing starfield: cap at 1.25x on 4K/ultrawide (>2M px), 1.5x otherwise
    const maxLiveDpr = (nextW * nextH > 2000000) ? 1.25 : 1.5;
    const nextDpr = Math.min(maxLiveDpr, rawDpr);

    const nextStaticW = Math.max(1, Math.floor(nextW * staticDpr));
    const nextStaticH = Math.max(1, Math.floor(nextH * staticDpr));
    const nextLiveW = Math.max(1, Math.floor(nextW * nextDpr));
    const nextLiveH = Math.max(1, Math.floor(nextH * nextDpr));

    // Avoid clearing WebGL/2D buffers if backing pixel dimensions did not change
    if (
      this.width === nextW
      && this.height === nextH
      && this.dpr === nextDpr
      && this.staticCanvas.width === nextStaticW
      && this.staticCanvas.height === nextStaticH
      && this.canvas.width === nextLiveW
      && this.canvas.height === nextLiveH
    ) {
      return;
    }

    this.width = nextW;
    this.height = nextH;
    this.dpr = nextDpr;

    this.staticCanvas.width = nextStaticW;
    this.staticCanvas.height = nextStaticH;
    this.staticCtx.setTransform(staticDpr, 0, 0, staticDpr, 0, 0);
    this._renderStaticLayer();

    this.canvas.width = nextLiveW;
    this.canvas.height = nextLiveH;
    this._glLineResDirty = true;
    this._glQuadResDirty = true;

    if (this.gl) {
      this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    } else if (this.ctx2d) {
      this.ctx2d.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    }

    if (!document.hidden) {
      this._renderMain();
    }
  }

  setLit(lit) {
    const next = !!lit;
    this._boost(1800);
    if (next && !this.isLit) {
      this.ripples.push({
        nx: 0.5,
        ny: 0.5,
        radius: 14,
        maxRadius: Math.min(this.width, this.height) * 0.46,
        alpha: 0.52,
        rgb: [243, 209, 146],
        speed: 185,
        kind: 'anchor'
      });
    }
    this.isLit = next;
  }

  setShowFilaments(show) {
    this.showFilaments = !!show;
  }

  setShowMeridian(show) {
    this.showMeridian = !!show;
    this._renderStaticLayer();
  }

  setCalmMotion(calm) {
    this.calmMotion = !!calm;
  }

  setModalPaused(paused) {
    this.modalPaused = !!paused;
    this._syncScheduling();
  }

  setHoveredTarget(target) {
    if (target || this.hoveredTarget) this._boost(600);
    this.hoveredTarget = target || null;
  }

  triggerSkyRipple(clientX, clientY) {
    this._boost(1800);
    const nx = clamp(clientX / Math.max(1, this.width), 0, 1);
    const ny = clamp(clientY / Math.max(1, this.height), 0, 1);
    if (this.ripples.length < 20) {
      this.ripples.push({
        nx,
        ny,
        radius: 4,
        maxRadius: Math.min(this.width, this.height) * 0.24,
        alpha: 0.36,
        rgb: this.isLit ? [243, 209, 146] : [182, 214, 255],
        speed: 130,
        kind: 'touch'
      });
    }
    // Gently shimmer nearby stars as the ripple originates
    for (let i = 0; i < this.stars.length; i += 1) {
      const s = this.stars[i];
      const dx = (s.nx - nx) * this.width;
      const dy = (s.ny - ny) * this.height;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d < 220) {
        s.shimmerBoost = Math.max(s.shimmerBoost, (1 - d / 220) * 0.85);
      }
    }
  }

  setPipTarget(targetCanvas, active) {
    this.pipTargetCanvas = targetCanvas || null;
    this.pipTargetCtx = targetCanvas ? targetCanvas.getContext('2d', { alpha: false }) : null;
    this.pipActive = !!active;
    if (this.pipTargetCanvas && this.pipTargetCtx) {
      this._init2dSprites();
      this._renderPipCanvas(this.pipTargetCtx, this.pipTargetCanvas.width, this.pipTargetCanvas.height);
    }
    this._syncScheduling();
  }

  onVisibilityChange() {
    this.lastStepAt = performance.now();
    this._syncScheduling();
  }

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
        this._init2dSprites();
        this.lastStepAt = performance.now();
        this.bgPipTimer = setInterval(() => {
          if (!this.pipActive || !this.pipTargetCanvas || !this.pipTargetCtx) return;
          try {
            const now = performance.now();
            const dt = clamp((now - this.lastStepAt) / 1000, 0, 0.15);
            this.lastStepAt = now;
            this._update(dt);
            this._renderPipCanvas(this.pipTargetCtx, this.pipTargetCanvas.width, this.pipTargetCanvas.height);
          } catch (_) {}
        }, 72);
      }
      return;
    }

    if (this.modalPaused && !this.pipActive) {
      return;
    }

    this.lastStepAt = performance.now();
    const tick = (now) => {
      this.rafId = null;
      if (document.hidden || (this.modalPaused && !this.pipActive)) return;

      // Adaptive Frame Pacing:
      // - 60 FPS during active interactions, ripples, slew waves, hover, or anchor lighting
      // - 30 FPS smooth meditative cruise (stars drift ~1.5 px/s = 0.05 px/frame -> identical visuals, 50-80% less CPU/GPU)
      // - 20 FPS in Calm Motion mode
      const targetLit = this.isLit ? 1 : 0;
      const interactive = now < this.boostUntil
        || this.hoveredTarget !== null
        || this.slewWaves.length > 0
        || this.ripples.length > 0
        || Math.abs(this.litBlend - targetLit) > 0.004;
      const minInterval = this.calmMotion ? (interactive ? 24 : 48) : (interactive ? 15 : 32);

      if (now - this.lastRenderAt >= minInterval) {
        try {
          const dt = clamp((now - this.lastStepAt) / 1000, 0, 0.1);
          this.lastStepAt = now;
          this.lastRenderAt = now;
          this._update(dt);
          if (!this.modalPaused) {
            this._renderMain();
          }
          if (this.pipActive && this.pipTargetCanvas && this.pipTargetCtx && (now - this.lastPipRenderAt >= 66)) {
            this.lastPipRenderAt = now;
            this._renderPipCanvas(this.pipTargetCtx, this.pipTargetCanvas.width, this.pipTargetCanvas.height);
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

  _companionCoords(comp, w, h, out) {
    const cx = w * 0.5;
    const cy = h * 0.5;
    const rx = Math.max(64, w * 0.42);
    const ry = Math.max(54, h * 0.40);
    const minDim = Math.max(110, Math.min(w, h));
    const innerPad = Math.max(54, minDim * 0.21);

    const xSpan = Math.max(16, rx - innerPad);
    const ySpan = Math.max(16, ry - innerPad);
    // Very slow celestial drift around the anchor
    const driftAng = comp.angle + this.time * 0.0045 * comp.orbitDir * (this.calmMotion ? 0.4 : 1);
    const px = cx + Math.cos(driftAng) * (innerPad + comp.radialT * xSpan);
    const py = cy + Math.sin(driftAng) * (innerPad + comp.radialT * ySpan);
    const padX = Math.min(34, w * 0.08);
    const padY = Math.min(48, h * 0.12);
    const dest = out || { x: 0, y: 0 };
    dest.x = clamp(px, padX, Math.max(padX + 1, w - padX));
    dest.y = clamp(py, padY, Math.max(padY + 1, h - padY));
    return dest;
  }

  upsertCompanion(peerId, lit) {
    const existing = this.companions.get(peerId);
    if (existing) {
      const becameLit = !existing.lit && lit;
      existing.lit = !!lit;
      existing.leaving = false;
      if (becameLit) {
        const pos = this._companionCoords(existing, this.width, this.height);
        this._spawnCompanionResonance(pos.x / Math.max(1, this.width), pos.y / Math.max(1, this.height));
        this.ripples.push({
          nx: pos.x / Math.max(1, this.width),
          ny: pos.y / Math.max(1, this.height),
          radius: 8,
          maxRadius: 48,
          alpha: 0.45,
          rgb: [242, 190, 155],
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
      joinedAt: Date.now(),
      leaving: false
    };
    this.companions.set(peerId, comp);

    const pos = this._companionCoords(comp, this.width, this.height);
    const nx = pos.x / Math.max(1, this.width);
    const ny = pos.y / Math.max(1, this.height);
    if (lit) {
      this._spawnCompanionResonance(nx, ny);
    }
    this.ripples.push({
      nx,
      ny,
      radius: 5,
      maxRadius: lit ? 46 : 28,
      alpha: lit ? 0.44 : 0.24,
      rgb: lit ? [242, 190, 155] : [200, 214, 240],
      speed: 36
    });
  }

  _spawnCompanionResonance(targetNx, targetNy) {
    if (this.resonanceArcs.length >= 8) this.resonanceArcs.shift();
    this.resonanceArcs.push({
      tx: targetNx,
      ty: targetNy,
      age: 0,
      duration: 4.8,
      rgb: [242, 196, 152]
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
      rgb: (sourceMeta && sourceMeta.rgb) || [220, 232, 255],
      alpha: 0.34
    });
  }

  spawnPresenceStar(ev) {
    const baseRgb = (ev && ev.rgb) || [220, 232, 255];
    const tempShift = Math.round((Math.random() - 0.5) * 24);
    const rgb = [
      clamp(baseRgb[0] + tempShift, 110, 255),
      clamp(baseRgb[1] + Math.round(tempShift * 0.25), 110, 255),
      clamp(baseRgb[2] - tempShift, 110, 255)
    ];
    const cx = this.width * 0.5;
    const cy = this.height * 0.5;
    const minDim = Math.max(120, Math.min(this.width, this.height));

    // Spawn comfortably inside the horizon envelope (never clipped at the rim)
    let x = cx;
    let y = cy;
    for (let attempt = 0; attempt < 10; attempt += 1) {
      x = this.width * (0.10 + Math.random() * 0.80);
      y = this.height * (0.11 + Math.random() * 0.78);
      if (Math.hypot(x - cx, y - cy) > Math.max(82, minDim * 0.17)) break;
    }

    const layer = Math.random() < 0.34 ? 0 : (Math.random() < 0.72 ? 1 : 2);
    const baseSize = layer === 0 ? 10.5 : (layer === 1 ? 15.0 : 20.5);
    const nx = x / Math.max(1, this.width);
    const ny = y / Math.max(1, this.height);

    // Gentle tangential sidereal drift + slight random breeze so stars arc softly across the dome
    const dx = x - cx;
    const dy = y - cy;
    const dist = Math.max(1, Math.hypot(dx, dy));
    const tangX = -dy / dist;
    const tangY = dx / dist;
    const speed = (0.75 + layer * 0.45) * (0.8 + Math.random() * 0.45);
    const jitterAng = (Math.random() - 0.5) * 0.9;
    const cosJ = Math.cos(jitterAng);
    const sinJ = Math.sin(jitterAng);
    const vx = (tangX * cosJ - tangY * sinJ) * speed;
    const vy = (tangX * sinJ + tangY * cosJ) * speed;

    // Short arrival trail origin slightly behind trajectory
    const trailAngle = Math.atan2(vy, vx) + Math.PI;
    const star = {
      nx,
      ny,
      vx,
      vy,
      trailDx: Math.cos(trailAngle) * (24 + layer * 10),
      trailDy: Math.sin(trailAngle) * (24 + layer * 10),
      layer,
      size: baseSize * (0.85 + Math.random() * 0.35),
      rgb,
      color: (ev && ev.color) || `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`,
      sourceId: (ev && ev.sourceId) || 'auto',
      primary: (ev && ev.primary) || 'Someone focusing quietly',
      meta: (ev && ev.meta) || 'Quiet Sky',
      createdAt: Date.now(),
      age: 0,
      life: 115 + Math.random() * 95,
      twinklePhase: Math.random() * Math.PI * 2,
      twinkleSpeed: 0.65 + Math.random() * 0.9,
      shimmerBoost: 0,
      edgeFade: 1,
      dissolving: false,
      dissolveAge: 0
    };

    this.stars.push(star);

    if (this.ripples.length < 18) {
      this.ripples.push({
        nx,
        ny,
        radius: 2,
        maxRadius: 24 + layer * 8,
        alpha: 0.28,
        rgb: star.rgb,
        speed: 30
      });
    }

    if (this.stars.length > MAX_STARS) {
      for (const s of this.stars) {
        if (!s.dissolving) {
          s.dissolving = true;
          s.dissolveAge = 0;
          break;
        }
      }
    }

    return star;
  }

  syncExactCount(targetCount, meta) {
    const desired = clamp(Math.round(targetCount), 0, MAX_STARS);
    const active = this.stars.filter((s) => !s.dissolving);
    if (active.length < desired) {
      const toAdd = Math.min(desired - active.length, 24);
      for (let i = 0; i < toAdd; i += 1) {
        this.spawnPresenceStar({
          sourceId: 'custom',
          rgb: meta.rgb,
          color: meta.color,
          primary: 'Quiet reader present',
          meta: 'Custom Library'
        });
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
    return Math.hypot(clientX - cx, clientY - cy) <= 56;
  }

  hitTest(clientX, clientY) {
    const cx = this.width * 0.5;
    const cy = this.height * 0.5;
    if (Math.hypot(clientX - cx, clientY - cy) <= 54) {
      return {
        type: 'anchor',
        x: cx,
        y: cy,
        color: this.isLit ? '#f3d192' : '#dce8ff'
      };
    }

    // Check companion stars first (higher visual prominence)
    let bestComp = null;
    let bestDist = 26;
    for (const comp of this.companions.values()) {
      if (comp.alpha < 0.2) continue;
      const pos = this._companionCoords(comp, this.width, this.height);
      const d = Math.hypot(clientX - pos.x, clientY - pos.y);
      if (d < bestDist) {
        bestDist = d;
        bestComp = { type: 'companion', comp, x: pos.x, y: pos.y };
      }
    }
    if (bestComp) return bestComp;

    // Check human presence stars
    let bestStar = null;
    bestDist = 24;
    for (let i = 0; i < this.stars.length; i += 1) {
      const s = this.stars[i];
      if (s.dissolving || s.edgeFade < 0.15) continue;
      const sx = s.nx * this.width;
      const sy = s.ny * this.height;
      const d = Math.hypot(clientX - sx, clientY - sy);
      if (d < bestDist) {
        bestDist = d;
        bestStar = { type: 'star', star: s, x: sx, y: sy };
      }
    }
    return bestStar;
  }

  _computeEdgeFade(nx, ny) {
    const fx = smoothstep(-0.01, 0.085, nx) * smoothstep(1.01, 0.915, nx);
    const fy = smoothstep(-0.01, 0.085, ny) * smoothstep(1.01, 0.915, ny);
    return fx * fy;
  }

  _update(dt) {
    const motionScale = this.calmMotion ? 0.42 : 1.0;
    this.time += dt * motionScale;

    const targetBlend = this.isLit ? 1 : 0;
    this.litBlend += (targetBlend - this.litBlend) * clamp(dt * 2.2, 0, 1);

    const w = Math.max(1, this.width);
    const h = Math.max(1, this.height);
    const cx = w * 0.5;
    const cy = h * 0.5;

    for (let i = this.stars.length - 1; i >= 0; i -= 1) {
      const s = this.stars[i];
      s.age += dt;
      if (s.shimmerBoost > 0.001) {
        s.shimmerBoost = Math.max(0, s.shimmerBoost - dt * 0.65);
      }

      // Gentle sidereal curvature keeps stars gliding gracefully without harsh straight-line exits
      const x = s.nx * w;
      const y = s.ny * h;
      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.max(24, Math.sqrt(dx * dx + dy * dy));
      const orbitBias = this.litBlend * 0.25 + 0.12;
      const curVx = s.vx + (-dy / dist) * orbitBias;
      const curVy = s.vy + (dx / dist) * orbitBias;

      s.nx += (curVx * dt * motionScale) / w;
      s.ny += (curVy * dt * motionScale) / h;
      s.edgeFade = this._computeEdgeFade(s.nx, s.ny);

      // Seamless horizon exit: star is already 0% opacity past the border — never teleports!
      if (s.nx < -0.025 || s.nx > 1.025 || s.ny < -0.025 || s.ny > 1.025) {
        this.stars.splice(i, 1);
        continue;
      }

      if (s.dissolving) {
        s.dissolveAge += dt;
        if (s.dissolveAge >= 0.9) this.stars.splice(i, 1);
      } else if (s.age >= s.life) {
        s.dissolving = true;
        s.dissolveAge = 0;
      }
    }

    for (const [id, comp] of this.companions.entries()) {
      const targetAlpha = comp.leaving ? 0 : 1;
      comp.alpha += (targetAlpha - comp.alpha) * clamp(dt * (comp.leaving ? 1.7 : 2.1), 0, 1);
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

    for (let i = this.resonanceArcs.length - 1; i >= 0; i -= 1) {
      const arc = this.resonanceArcs[i];
      arc.age += dt;
      if (arc.age >= arc.duration) this.resonanceArcs.splice(i, 1);
    }
  }

  _renderMain() {
    if (this.gl) {
      this._renderWebGL(this.width, this.height);
    } else if (this.ctx2d) {
      this._render2dFallback(this.ctx2d, this.width, this.height, true);
    }
  }

  /* -- WebGL Zero-GC Batch Helpers -- */
  _pushLine(x1, y1, r1, g1, b1, a1, x2, y2, r2, g2, b2, a2) {
    const res = this.glRes;
    if (res.lineVerts + 2 > MAX_LINES * 2) return;
    const d = res.lineData;
    let o = res.lineVerts * 6;
    d[o] = x1; d[o + 1] = y1; d[o + 2] = r1; d[o + 3] = g1; d[o + 4] = b1; d[o + 5] = a1;
    o += 6;
    d[o] = x2; d[o + 1] = y2; d[o + 2] = r2; d[o + 3] = g2; d[o + 4] = b2; d[o + 5] = a2;
    res.lineVerts += 2;
  }

  _pushQuad(cx, cy, halfSize, r, g, b, a, kind, param, extra) {
    const res = this.glRes;
    if (res.quadCount >= MAX_QUADS || a <= 0.004 || halfSize <= 0.25) return;
    const d = res.quadData;
    let o = res.quadCount * 4 * 11;
    const x0 = cx - halfSize;
    const y0 = cy - halfSize;
    const x1 = cx + halfSize;
    const y1 = cy + halfSize;

    // v0: top-left
    d[o] = x0; d[o + 1] = y0; d[o + 2] = 0; d[o + 3] = 0;
    d[o + 4] = r; d[o + 5] = g; d[o + 6] = b; d[o + 7] = a;
    d[o + 8] = kind; d[o + 9] = param; d[o + 10] = extra;
    o += 11;
    // v1: top-right
    d[o] = x1; d[o + 1] = y0; d[o + 2] = 1; d[o + 3] = 0;
    d[o + 4] = r; d[o + 5] = g; d[o + 6] = b; d[o + 7] = a;
    d[o + 8] = kind; d[o + 9] = param; d[o + 10] = extra;
    o += 11;
    // v2: bottom-right
    d[o] = x1; d[o + 1] = y1; d[o + 2] = 1; d[o + 3] = 1;
    d[o + 4] = r; d[o + 5] = g; d[o + 6] = b; d[o + 7] = a;
    d[o + 8] = kind; d[o + 9] = param; d[o + 10] = extra;
    o += 11;
    // v3: bottom-left
    d[o] = x0; d[o + 1] = y1; d[o + 2] = 0; d[o + 3] = 1;
    d[o + 4] = r; d[o + 5] = g; d[o + 6] = b; d[o + 7] = a;
    d[o + 8] = kind; d[o + 9] = param; d[o + 10] = extra;

    res.quadCount += 1;
  }

  _renderWebGL(w, h) {
    const gl = this.gl;
    const res = this.glRes;
    const cx = w * 0.5;
    const cy = h * 0.5;
    const isSmall = w < 480;
    const scale = isSmall ? clamp(w / 620, 0.52, 0.88) : 1;

    res.lineVerts = 0;
    res.quadCount = 0;

    // 1. Constellation Filaments (fast AABB reject + smooth distance & horizon fade)
    if (this.showFilaments && !isSmall && this.stars.length > 1) {
      const maxDist = clamp(Math.min(w, h) * 0.165, 92, 175);
      const maxDistSq = maxDist * maxDist;
      const invMaxDist = 1 / maxDist;
      const litFactor = 0.14 + this.litBlend * 0.04;
      const n = this.stars.length;

      for (let i = 0; i < n; i += 1) {
        const a = this.stars[i];
        if (a.dissolving || a.age < 0.7 || a.edgeFade < 0.05) continue;
        const ax = a.nx * w;
        const ay = a.ny * h;
        let links = 0;
        for (let j = i + 1; j < n && links < 2; j += 1) {
          const b = this.stars[j];
          if (b.dissolving || b.layer !== a.layer || b.age < 0.7 || b.edgeFade < 0.05) continue;
          const bx = b.nx * w;
          const dx = ax - bx;
          if (dx > maxDist || dx < -maxDist) continue;
          const by = b.ny * h;
          const dy = ay - by;
          if (dy > maxDist || dy < -maxDist) continue;
          const dSq = dx * dx + dy * dy;
          if (dSq < maxDistSq) {
            const distFade = 1.0 - Math.sqrt(dSq) * invMaxDist;
            const alpha = distFade * distFade * a.edgeFade * b.edgeFade * litFactor;
            if (alpha > 0.008) {
              const r = (a.rgb[0] + b.rgb[0]) / 510;
              const g = (a.rgb[1] + b.rgb[1]) / 510;
              const bl = (a.rgb[2] + b.rgb[2]) / 510;
              this._pushLine(ax, ay, r, g, bl, alpha, bx, by, r, g, bl, alpha);
            }
            links += 1;
          }
        }
      }
    }

    // 2. Ephemeral Arrival Light Trails (when a new human star kindles)
    for (let i = 0; i < this.stars.length; i += 1) {
      const s = this.stars[i];
      if (s.age > 1.8 || s.dissolving) continue;
      const t = s.age / 1.8;
      const a = (1 - t) * (1 - t) * 0.32 * s.edgeFade;
      if (a <= 0.01) continue;
      const sx = s.nx * w;
      const sy = s.ny * h;
      const tx = sx + s.trailDx * (1 - t * 0.65);
      const ty = sy + s.trailDy * (1 - t * 0.65);
      this._pushLine(
        sx, sy, s.rgb[0] / 255, s.rgb[1] / 255, s.rgb[2] / 255, a,
        tx, ty, s.rgb[0] / 255, s.rgb[1] / 255, s.rgb[2] / 255, 0.0
      );
    }

    // 3. Companion Resonance Arcs (gossamer golden curve when a companion lights up)
    for (let i = 0; i < this.resonanceArcs.length; i += 1) {
      const arc = this.resonanceArcs[i];
      const p = clamp(arc.age / arc.duration, 0, 1);
      const env = Math.sin(p * Math.PI) * 0.24;
      if (env <= 0.006) continue;
      const x2 = arc.tx * w;
      const y2 = arc.ty * h;
      const mx = (cx + x2) * 0.5 - (y2 - cy) * 0.14;
      const my = (cy + y2) * 0.5 + (x2 - cx) * 0.14;
      const segs = 12;
      const r = arc.rgb[0] / 255;
      const g = arc.rgb[1] / 255;
      const b = arc.rgb[2] / 255;
      let px = cx;
      let py = cy;
      for (let k = 1; k <= segs; k += 1) {
        const u = k / segs;
        const inv = 1 - u;
        const qx = inv * inv * cx + 2 * inv * u * mx + u * u * x2;
        const qy = inv * inv * cy + 2 * inv * u * my + u * u * y2;
        const segA1 = env * Math.sin(((k - 1) / segs) * Math.PI);
        const segA2 = env * Math.sin(u * Math.PI);
        this._pushLine(px, py, r, g, b, segA1, qx, qy, r, g, b, segA2);
        px = qx;
        py = qy;
      }
    }

    // 4. Celestial Slew Waves & Gossamer Ripples
    for (let i = 0; i < this.slewWaves.length; i += 1) {
      const sw = this.slewWaves[i];
      const prog = clamp(sw.radius / Math.max(1, sw.maxRadius), 0, 1);
      const a = sw.alpha * (1 - prog) * (1 - prog);
      const half = safeRadius(sw.radius * scale / 0.92);
      const thick = clamp(2.2 / Math.max(12, half), 0.012, 0.08);
      this._pushQuad(cx, cy, half, sw.rgb[0] / 255, sw.rgb[1] / 255, sw.rgb[2] / 255, a, 2.0, thick, 0);
    }

    for (let i = 0; i < this.ripples.length; i += 1) {
      const rp = this.ripples[i];
      const prog = clamp(rp.radius / Math.max(1, rp.maxRadius), 0, 1);
      const a = rp.alpha * (1 - prog) * (1 - prog);
      const half = safeRadius(rp.radius * scale / 0.92);
      const thick = clamp(2.0 / Math.max(10, half), 0.014, 0.12);
      this._pushQuad(rp.nx * w, rp.ny * h, half, rp.rgb[0] / 255, rp.rgb[1] / 255, rp.rgb[2] / 255, a, 2.0, thick, 0);
    }

    // 5. Background Human Presence Stars (Photometric Core + Halo + Diffraction Glint)
    for (let i = 0; i < this.stars.length; i += 1) {
      const s = this.stars[i];
      const fadeIn = smoothstep(0.0, 1.25, s.age);
      const fadeOut = s.dissolving ? clamp(1 - s.dissolveAge / 0.9, 0, 1) : 1;
      const kindle = s.age < 2.2 ? (1 - s.age / 2.2) : 0;
      const twinkle = 0.86 + 0.14 * Math.sin(this.time * s.twinkleSpeed + s.twinklePhase);
      const alpha = fadeIn * fadeOut * s.edgeFade * twinkle * (0.64 + s.layer * 0.15 + s.shimmerBoost * 0.35);
      if (alpha <= 0.01) continue;

      const half = safeRadius(s.size * (1.0 + kindle * 0.45 + s.shimmerBoost * 0.25) * scale);
      const glint = clamp((s.layer === 2 ? 0.55 : (s.layer === 1 ? 0.22 : 0.0)) + kindle * 0.75 + s.shimmerBoost * 0.5, 0, 1.0);
      this._pushQuad(
        s.nx * w,
        s.ny * h,
        half,
        s.rgb[0] / 255,
        s.rgb[1] / 255,
        s.rgb[2] / 255,
        clamp(alpha, 0, 1),
        0.0,
        glint,
        0
      );
    }

    // 6. Live Companion Stars (Rose-Champagne Lit / Silver-Pearl Resting + Signature Ring + Orbiting Mote)
    for (const comp of this.companions.values()) {
      const a = clamp(comp.alpha, 0, 1);
      if (a <= 0.01) continue;
      const pos = this._companionCoords(comp, w, h, this._compPos);
      const breath = 0.5 + 0.5 * Math.sin(this.time * 0.85 + comp.phase);
      const lb = comp.litBlend;

      const r = (204 + lb * (244 - 204)) / 255;
      const g = (218 + lb * (194 - 218)) / 255;
      const b = (245 + lb * (154 - 245)) / 255;
      const half = safeRadius((15 + lb * 14 + breath * (2 + lb * 2.5)) * scale);
      this._pushQuad(pos.x, pos.y, half, r, g, b, clamp(a * (0.78 + lb * 0.22), 0, 1), 0.0, 0.25 + lb * 0.55, 0);

      const ringR = safeRadius((10 + lb * 4.4 + breath * 1.1) * scale);
      const ringHalf = ringR / 0.86;
      const ringThick = clamp(1.35 / Math.max(8, ringHalf), 0.025, 0.09);
      this._pushQuad(pos.x, pos.y, ringHalf, r, g, b, clamp(a * (0.24 + lb * 0.42 + breath * 0.05), 0, 1), 1.0, ringThick, 0);

      if (lb > 0.12) {
        const mAng = this.time * 0.30 * comp.orbitDir + comp.phase;
        const mx = pos.x + Math.cos(mAng) * ringR;
        const my = pos.y + Math.sin(mAng) * ringR;
        this._pushQuad(mx, my, 4.8 * scale, 1.0, 0.91, 0.76, clamp(a * lb * 0.95, 0, 1), 0.0, 0.0, 0);
      }
    }

    // 7. Central Anchor Star (Celestial Pearl + Twin Airy Rings + 4 Orbiting Stardust Motes)
    const breath = 0.5 + 0.5 * Math.sin((this.time * Math.PI * 2) / 7.2);
    const lb = this.litBlend;
    const ar = (214 + lb * (248 - 214)) / 255;
    const ag = (228 + lb * (212 - 228)) / 255;
    const ab = (255 + lb * (146 - 255)) / 255;

    const anchorHalf = safeRadius((58 + lb * 56 + breath * (7 + lb * 10)) * scale);
    this._pushQuad(cx, cy, anchorHalf, ar, ag, ab, 0.96, 0.0, 0.32 + lb * 0.52, 0);

    const ring1R = safeRadius((26 + lb * 14 + breath * 2.1) * scale);
    const ring2R = safeRadius((44 + lb * 22 + breath * 3.2) * scale);
    const r1Half = ring1R / 0.86;
    const r2Half = ring2R / 0.86;

    this._pushQuad(cx, cy, r1Half, ar, ag, ab, clamp(0.18 + lb * 0.28 + breath * 0.04, 0, 1), 1.0, clamp(1.3 / r1Half, 0.015, 0.06), 0);
    this._pushQuad(cx, cy, r2Half, 0.82, 0.88, 1.0, clamp(0.10 + lb * 0.16 + breath * 0.03, 0, 1), 1.0, clamp(1.05 / r2Half, 0.012, 0.05), 0);

    for (let i = 0; i < ANCHOR_MOTES.length; i += 1) {
      const m = ANCHOR_MOTES[i];
      const rad = m.ring === 1 ? ring1R : ring2R;
      const ang = this.time * m.speed + m.offset;
      const mx = cx + Math.cos(ang) * rad;
      const my = cy + Math.sin(ang) * rad;
      this._pushQuad(mx, my, m.sz * scale, ar, ag, ab, clamp(m.baseA + lb * m.litA, 0, 1), 0.0, 0.0, 0);
    }

    // 8. Hover Celestial Reticle (when inspecting a person-star)
    if (this.hoveredTarget) {
      const ht = this.hoveredTarget;
      let hx = null;
      let hy = null;
      let hr = 18 * scale;
      if (ht.type === 'star' && this.stars.includes(ht.star)) {
        hx = ht.star.nx * w;
        hy = ht.star.ny * h;
        hr = 16 * scale;
      } else if (ht.type === 'companion' && this.companions.has(ht.comp.id)) {
        const pos = this._companionCoords(ht.comp, w, h, this._compPos);
        hx = pos.x;
        hy = pos.y;
        hr = 22 * scale;
      } else if (ht.type === 'anchor') {
        hx = cx;
        hy = cy;
        hr = ring2R + 10 * scale;
      }
      if (hx !== null) {
        this._pushQuad(hx, hy, hr, 0.96, 0.86, 0.64, 0.65, 3.0, 0.0, 0);
      }
    }

    // --- Execute 2 Minimal GPU Draw Calls ---
    gl.clear(gl.COLOR_BUFFER_BIT);

    // Draw Call 1: Constellation Filaments, Arrival Trails & Resonance Arcs
    if (res.lineVerts > 0) {
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(res.lineProg);
      if (this._glLineResDirty) {
        gl.uniform2f(res.lineResLoc, w, h);
        this._glLineResDirty = false;
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, res.lineBuf);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, res.lineData.subarray(0, res.lineVerts * 6));

      gl.enableVertexAttribArray(res.linePosLoc);
      gl.vertexAttribPointer(res.linePosLoc, 2, gl.FLOAT, false, 24, 0);
      gl.enableVertexAttribArray(res.lineColLoc);
      gl.vertexAttribPointer(res.lineColLoc, 4, gl.FLOAT, false, 24, 8);
      gl.drawArrays(gl.LINES, 0, res.lineVerts);
    }

    // Draw Call 2: Additive Photometric Stars, Rings, Ripples & Reticle
    if (res.quadCount > 0) {
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.useProgram(res.quadProg);
      if (this._glQuadResDirty) {
        gl.uniform2f(res.quadResLoc, w, h);
        this._glQuadResDirty = false;
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, res.quadBuf);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, res.quadData.subarray(0, res.quadCount * 4 * 11));
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, res.quadIdxBuf);

      const stride = 44;
      gl.enableVertexAttribArray(res.quadPosLoc);
      gl.vertexAttribPointer(res.quadPosLoc, 2, gl.FLOAT, false, stride, 0);
      gl.enableVertexAttribArray(res.quadUvLoc);
      gl.vertexAttribPointer(res.quadUvLoc, 2, gl.FLOAT, false, stride, 8);
      gl.enableVertexAttribArray(res.quadColLoc);
      gl.vertexAttribPointer(res.quadColLoc, 4, gl.FLOAT, false, stride, 16);
      gl.enableVertexAttribArray(res.quadMetaLoc);
      gl.vertexAttribPointer(res.quadMetaLoc, 3, gl.FLOAT, false, stride, 32);

      gl.drawElements(gl.TRIANGLES, res.quadCount * 6, gl.UNSIGNED_SHORT, 0);
    }
  }

  /* -- Lightweight Canvas 2D Fallback & Dedicated PiP Renderer -- */
  _renderPipCanvas(ctx, w, h) {
    // PiP canvas is opaque small 360x224, so draw a simple dark fill first
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.fillStyle = this.litBlend > 0.35 ? '#0a0f1f' : '#060a17';
    ctx.fillRect(0, 0, w, h);
    this._render2dFallback(ctx, w, h, false);
  }

  _render2dFallback(ctx, w, h, transparentClear) {
    this._init2dSprites();
    const cx = w * 0.5;
    const cy = h * 0.5;
    const isSmall = w < 480;
    const scale = isSmall ? clamp(w / 620, 0.48, 0.85) : 1;

    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    if (transparentClear) {
      ctx.clearRect(0, 0, w, h);
    }

    // Filaments
    if (this.showFilaments && !isSmall && this.stars.length > 1) {
      const maxDist = clamp(Math.min(w, h) * 0.16, 90, 170);
      const maxDistSq = maxDist * maxDist;
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      let count = 0;
      for (let i = 0; i < this.stars.length; i += 1) {
        const a = this.stars[i];
        if (a.dissolving || a.age < 0.7 || a.edgeFade < 0.08) continue;
        const ax = a.nx * w;
        const ay = a.ny * h;
        let links = 0;
        for (let j = i + 1; j < this.stars.length && links < 2; j += 1) {
          const b = this.stars[j];
          if (b.dissolving || b.layer !== a.layer || b.age < 0.7 || b.edgeFade < 0.08) continue;
          const bx = b.nx * w;
          const by = b.ny * h;
          const dx = ax - bx;
          const dy = ay - by;
          if (dx * dx + dy * dy < maxDistSq) {
            ctx.moveTo(ax, ay);
            ctx.lineTo(bx, by);
            count += 1;
            links += 1;
          }
        }
      }
      if (count > 0) {
        ctx.strokeStyle = 'rgba(196, 218, 252, 0.085)';
        ctx.stroke();
      }
    }

    // Ripples & slew waves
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

    // Stars
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < this.stars.length; i += 1) {
      const s = this.stars[i];
      const fadeIn = smoothstep(0, 1.2, s.age);
      const fadeOut = s.dissolving ? clamp(1 - s.dissolveAge / 0.9, 0, 1) : 1;
      const twinkle = 0.86 + 0.14 * Math.sin(this.time * s.twinkleSpeed + s.twinklePhase);
      const alpha = fadeIn * fadeOut * s.edgeFade * twinkle * (0.62 + s.layer * 0.14);
      if (alpha <= 0.01) continue;
      const sprite = this._getStarSprite2d(s.rgb);
      const drawSize = safeRadius(s.size * 1.9 * scale);
      ctx.globalAlpha = clamp(alpha, 0, 1);
      ctx.drawImage(sprite, s.nx * w - drawSize * 0.5, s.ny * h - drawSize * 0.5, drawSize, drawSize);
    }

    // Companions
    for (const comp of this.companions.values()) {
      const a = clamp(comp.alpha, 0, 1);
      if (a <= 0.01) continue;
      const pos = this._companionCoords(comp, w, h);
      const breath = 0.5 + 0.5 * Math.sin(this.time * 0.85 + comp.phase);
      const lb = comp.litBlend;
      const diam = safeRadius((26 + lb * 26 + breath * 4) * scale);
      ctx.globalAlpha = clamp(a, 0, 1);
      ctx.drawImage(lb > 0.5 ? this.sprites2d.compLit : this.sprites2d.compRest, pos.x - diam * 0.5, pos.y - diam * 0.5, diam, diam);

      const ringR = safeRadius((10 + lb * 4.2 + breath) * scale);
      ctx.globalAlpha = clamp(a * (0.22 + lb * 0.38), 0, 1);
      ctx.lineWidth = 1.0;
      ctx.strokeStyle = lb > 0.4 ? '#f2be9b' : '#c8d6ee';
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, ringR, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Anchor Star
    const breath = 0.5 + 0.5 * Math.sin((this.time * Math.PI * 2) / 7.2);
    const lb = this.litBlend;
    const diam = safeRadius((116 + lb * 116 + breath * (14 + lb * 18)) * scale);
    if (lb < 0.99) {
      ctx.globalAlpha = clamp(1 - lb, 0, 1);
      ctx.drawImage(this.sprites2d.anchorCool, cx - diam * 0.5, cy - diam * 0.5, diam, diam);
    }
    if (lb > 0.01) {
      ctx.globalAlpha = clamp(lb, 0, 1);
      ctx.drawImage(this.sprites2d.anchorWarm, cx - diam * 0.5, cy - diam * 0.5, diam, diam);
    }

    const ring1R = safeRadius((26 + lb * 14 + breath * 2.1) * scale);
    const ring2R = safeRadius((44 + lb * 22 + breath * 3.2) * scale);
    ctx.lineWidth = 1.05;
    ctx.strokeStyle = lb > 0.45 ? '#f5daa8' : '#ccd9fb';
    ctx.globalAlpha = clamp(0.16 + lb * 0.25, 0, 1);
    ctx.beginPath();
    ctx.arc(cx, cy, ring1R, 0, Math.PI * 2);
    ctx.stroke();

    ctx.lineWidth = 0.85;
    ctx.strokeStyle = '#c8daf8';
    ctx.globalAlpha = clamp(0.08 + lb * 0.14, 0, 1);
    ctx.beginPath();
    ctx.arc(cx, cy, ring2R, 0, Math.PI * 2);
    ctx.stroke();

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }
}

/* --------------------------------------------------------------------------
   7. LOW-CPU DUAL-ENGINE PICTURE-IN-PICTURE MANAGER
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
        overflow: hidden; background: #040711;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        color: #edf3ff; user-select: none; cursor: pointer;
      }
      canvas { width: 100%; height: 100%; display: block; }
      .pip-badge {
        position: fixed; left: 10px; bottom: 10px;
        padding: 4px 10px; border-radius: 999px;
        background: rgba(8, 13, 26, 0.88);
        border: 1px solid rgba(196, 216, 248, 0.18);
        font-size: 11px; color: rgba(237, 243, 255, 0.88);
        pointer-events: none;
      }
    `;
    doc.head.appendChild(style);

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
    const vc = document.createElement('canvas');
    vc.width = 360;
    vc.height = 224;
    this.videoCanvas = vc;

    this.active = true;
    this.renderer.setPipTarget(vc, true);

    this.stream = vc.captureStream(15);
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
            ${s.active ? '' : `<button type="button" class="btn-del" data-del-id="${escapeHtml(s.id)}" title="Delete session" aria-label="Delete session"><svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M4.5 4.5l7 7m0-7l-7 7" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg></button>`}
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
      const bgStyle = ms > 0 ? `background:rgba(243,209,146,${intensity.toFixed(2)});` : '';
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
      let bg = 'rgba(196,216,248,0.06)';
      if (ms > 0) {
        const alpha = clamp(0.22 + (ms / maxDayMs) * 0.72, 0.22, 0.95);
        bg = `rgba(243,209,146,${alpha.toFixed(2)})`;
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
   9. APPLICATION BOOTSTRAP, UI WIRING & BULLETPROOF PWA INSTALLABILITY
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

  const staticCanvas = document.getElementById('sky-static');
  const canvas = document.getElementById('sky-canvas');
  const pipVideo = document.getElementById('pip-video');

  const starWhisper = document.getElementById('star-whisper');
  const whisperDot = document.getElementById('whisper-dot');
  const whisperPrimary = document.getElementById('whisper-primary');
  const whisperMeta = document.getElementById('whisper-meta');

  const sourcePill = document.getElementById('source-pill');
  const sourceDot = document.getElementById('source-dot');
  const sourceText = document.getElementById('source-text');
  const companionPillBadge = document.getElementById('companion-pill-badge');
  const popoverBackdrop = document.getElementById('popover-backdrop');
  const sourcePopover = document.getElementById('source-popover');
  const sourcePopoverList = document.getElementById('source-popover-list');
  const settingsSourceList = document.getElementById('settings-source-list');
  const customUrlPanel = document.getElementById('custom-url-panel');
  const customUrlInput = document.getElementById('custom-url-input');
  const customKeyInput = document.getElementById('custom-key-input');

  // Redesigned Shared Sky elements
  const optCompanions = document.getElementById('opt-companions');
  const companionStatusDot = document.getElementById('companion-status-dot');
  const companionStatusShort = document.getElementById('companion-status-short');
  const companionStatusText = document.getElementById('companion-status-text');
  const companionRelayMeta = document.getElementById('companion-relay-meta');
  const companionControls = document.getElementById('companion-controls');
  const peerModeTabs = document.getElementById('peer-mode-tabs');
  const paneRoomGlobal = document.getElementById('pane-room-global');
  const paneRoomPrivate = document.getElementById('pane-room-private');
  const peerRoomInput = document.getElementById('peer-room-input');
  const peerBrokerSelect = document.getElementById('peer-broker-select');
  const customBrokerWrap = document.getElementById('custom-broker-wrap');
  const peerCustomBrokerInput = document.getElementById('peer-custom-broker');

  const btnAnchor = document.getElementById('btn-anchor');
  const anchorLabel = document.getElementById('anchor-label');
  const elapsedIndicator = document.getElementById('elapsed-indicator');
  const murmurLine = document.getElementById('murmur-line');
  const btnSound = document.getElementById('btn-sound');
  const btnSoundDrawer = document.getElementById('btn-sound-drawer');
  const btnPip = document.getElementById('btn-pip');
  const pipDrawerRow = document.getElementById('pip-drawer-row');
  const btnPipDrawer = document.getElementById('btn-pip-drawer');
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
  let whisperHideTimer = null;
  let lastStatusLabel = 'Tuning';
  let lastPeerCount = 0;
  let activeRoomMode = settings.peerRoom ? 'private' : 'global';

  function updateCompanionPillBadge(count) {
    lastPeerCount = count;
    if (count > 0) {
      const compact = window.innerWidth <= 520;
      companionPillBadge.textContent = compact ? `+${count}` : `+${count} nearby`;
      companionPillBadge.classList.remove('hidden');
    } else {
      companionPillBadge.classList.add('hidden');
      companionPillBadge.textContent = '';
    }
  }

  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.remove('hidden');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.add('hidden'), 2800);
  }

  function copyText(text, okMsg) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(
        () => showToast(okMsg),
        () => showToast(text)
      );
    } else {
      showToast(text);
    }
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
      }, 4800);
    }
  }

  const renderer = new StarfieldRenderer(staticCanvas, canvas, {
    showFilaments: settings.showFilaments,
    showMeridian: settings.showMeridian,
    calmMotion: settings.calmMotion
  });

  const analytics = new AnalyticsView(store, showToast);

  const peers = new PeerPresenceClient({
    onStatus: (st) => {
      companionStatusShort.textContent = st.shortText;
      companionStatusText.textContent = st.detailText;
      companionRelayMeta.textContent = st.relayMeta;
      companionStatusDot.classList.toggle('online', st.state === 'online');
      companionStatusDot.classList.toggle('paused', st.state !== 'online');
    },
    onPeerUpdate: (peerId, lit, isNew) => {
      renderer.upsertCompanion(peerId, lit);
      if (isNew && lit) sound.playStellarChime(0.5, true);
    },
    onPeerRemove: (peerId) => {
      renderer.removeCompanion(peerId);
    },
    onClearPeers: () => {
      renderer.fadeOutAllCompanions();
    },
    onCountChange: (count) => {
      updateCompanionPillBadge(count);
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
      const star = renderer.spawnPresenceStar(ev);
      sound.playStellarChime(star ? star.nx : 0.5, false);
    },
    onExactCount: (count, meta) => {
      renderer.syncExactCount(count, meta);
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

  const pipSupported = Boolean(
    (window.documentPictureInPicture && typeof window.documentPictureInPicture.requestWindow === 'function')
    || (document.pictureInPictureEnabled && typeof document.createElement('canvas').captureStream === 'function')
  );
  if (pipDrawerRow && pipSupported) {
    pipDrawerRow.classList.remove('hidden');
  }

  const pipManager = new PiPManager(pipVideo, renderer, {
    onStateChange: (active) => {
      btnPip.classList.toggle('active', active);
      btnPip.setAttribute('aria-pressed', String(active));
      if (btnPipDrawer) {
        btnPipDrawer.textContent = active ? 'Close' : 'Open';
        btnPipDrawer.classList.toggle('active', active);
      }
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
    document.body.classList.toggle('star-lit', isLit);
    renderer.setLit(isLit);
    peers.setLit(isLit);
    sound.playAnchorCue(isLit);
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

  /* -- Interactive Human Star Whisper (Hover / Tap Inspection) -- */
  function hideStarWhisper() {
    renderer.setHoveredTarget(null);
    starWhisper.classList.add('hidden');
    if (whisperHideTimer) {
      clearTimeout(whisperHideTimer);
      whisperHideTimer = null;
    }
  }

  function showStarWhisper(hit, autoHideMs) {
    if (!hit) {
      hideStarWhisper();
      return;
    }
    renderer.setHoveredTarget(hit);
    let color = '#dce8ff';
    let primary = '';
    let meta = '';

    if (hit.type === 'anchor') {
      color = isLit ? '#f3d192' : '#dce8ff';
      primary = isLit ? 'Your Star · Lit' : 'Your Star · Resting';
      const elapsed = isLit ? formatDuration(store.getCurrentElapsedMs()) : 'Tap to light your star';
      meta = isLit ? `Focusing for ${elapsed}` : elapsed;
    } else if (hit.type === 'companion') {
      const lit = hit.comp.lit;
      color = lit ? '#f2be9b' : '#c8d6ee';
      primary = lit ? 'Quiet Companion · Focusing now' : 'Quiet Companion · Resting';
      meta = `${peers.getRoomDisplayName()} · ${formatAgo((Date.now() - hit.comp.joinedAt) / 1000)}`;
    } else if (hit.type === 'star') {
      const s = hit.star;
      color = s.color || '#dce8ff';
      primary = s.primary;
      meta = `${s.meta} · ${formatAgo(s.age)}`;
    }

    whisperDot.style.backgroundColor = color;
    whisperDot.style.color = color;
    whisperPrimary.textContent = primary;
    whisperMeta.textContent = meta;

    starWhisper.classList.remove('hidden');
    const halfW = Math.max(60, Math.ceil(starWhisper.offsetWidth * 0.5)) + 12;
    const clampedX = clamp(hit.x, halfW, Math.max(halfW, window.innerWidth - halfW));
    const preferAbove = hit.y > 118;
    const clampedY = preferAbove ? (hit.y - 22) : (hit.y + 64);
    starWhisper.style.left = `${Math.round(clampedX)}px`;
    starWhisper.style.top = `${Math.round(clampedY)}px`;

    if (whisperHideTimer) clearTimeout(whisperHideTimer);
    if (autoHideMs) {
      whisperHideTimer = setTimeout(hideStarWhisper, autoHideMs);
    }
  }

  /* -- Custom Quiet Sky Select Dropdown for Relay Broker -- */
  const peerBrokerDropdown = document.getElementById('peer-broker-dropdown');
  const peerBrokerTrigger = document.getElementById('peer-broker-trigger');
  const peerBrokerValueEl = document.getElementById('peer-broker-value');
  const peerBrokerMenu = document.getElementById('peer-broker-menu');
  const BROKER_LABELS = {
    auto: 'Auto Failover (EMQX → HiveMQ)',
    emqx: 'EMQX Public WSS (China-friendly)',
    hivemq: 'HiveMQ Public WSS',
    custom: 'Custom MQTT WSS URL'
  };

  function closeBrokerMenu() {
    if (!peerBrokerMenu || !peerBrokerTrigger) return;
    peerBrokerMenu.classList.add('hidden');
    peerBrokerTrigger.setAttribute('aria-expanded', 'false');
  }

  function openBrokerMenu() {
    if (!peerBrokerMenu || !peerBrokerTrigger) return;
    peerBrokerMenu.classList.remove('hidden');
    peerBrokerTrigger.setAttribute('aria-expanded', 'true');
  }

  function selectBrokerOption(val) {
    if (!BROKER_LABELS[val]) return;
    closeBrokerMenu();
    settings.peerBroker = val;
    if (settings.peerBroker !== 'custom') {
      applyCompanionConfig();
    } else {
      saveSettings(settings);
      syncCompanionControlsUI();
      setTimeout(() => peerCustomBrokerInput.focus(), 40);
    }
  }

  /* -- Redesigned Shared Sky / Companion Controls -- */
  function syncCompanionControlsUI() {
    optCompanions.checked = !!settings.companionsEnabled;
    companionControls.classList.toggle('hidden', !settings.companionsEnabled);

    peerModeTabs.querySelectorAll('.seg-btn').forEach((btn) => {
      const active = btn.dataset.roomMode === activeRoomMode;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });
    paneRoomGlobal.classList.toggle('hidden', activeRoomMode !== 'global');
    paneRoomPrivate.classList.toggle('hidden', activeRoomMode !== 'private');

    peerRoomInput.value = settings.peerRoom || '';
    const brokerVal = BROKER_LABELS[settings.peerBroker] ? settings.peerBroker : 'auto';
    peerBrokerSelect.value = brokerVal;
    if (peerBrokerValueEl) {
      peerBrokerValueEl.textContent = BROKER_LABELS[brokerVal];
    }
    if (peerBrokerMenu) {
      peerBrokerMenu.querySelectorAll('.custom-select-option').forEach((opt) => {
        const isSelected = opt.dataset.value === brokerVal;
        opt.classList.toggle('active', isSelected);
        opt.setAttribute('aria-selected', String(isSelected));
      });
    }
    peerCustomBrokerInput.value = settings.peerCustomBroker || '';
    customBrokerWrap.classList.toggle('hidden', brokerVal !== 'custom');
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

  peerModeTabs.addEventListener('click', (e) => {
    const btn = e.target.closest('.seg-btn');
    if (!btn) return;
    const mode = btn.dataset.roomMode;
    if (mode === activeRoomMode) return;
    activeRoomMode = mode;
    if (mode === 'global' && settings.peerRoom) {
      settings.peerRoom = '';
      applyCompanionConfig();
      showToast('Returned to Global Sky');
    } else {
      syncCompanionControlsUI();
      if (mode === 'private') {
        setTimeout(() => peerRoomInput.focus(), 40);
      }
    }
  });

  function joinPrivateRoom() {
    const val = peerRoomInput.value.trim().slice(0, 48);
    if (!val) {
      showToast('Enter a room name to create or join a private sky.');
      peerRoomInput.focus();
      return;
    }
    settings.peerRoom = val;
    activeRoomMode = 'private';
    applyCompanionConfig();
    showToast(`Joined private room "${val}"`);
  }

  document.getElementById('btn-apply-room').addEventListener('click', joinPrivateRoom);
  peerRoomInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      joinPrivateRoom();
    }
  });

  document.getElementById('btn-copy-global').addEventListener('click', () => {
    const base = `${window.location.origin}${window.location.pathname}`;
    copyText(base, 'Observatory link copied');
  });

  document.getElementById('btn-copy-room').addEventListener('click', () => {
    const room = (peerRoomInput.value.trim() || settings.peerRoom || '').slice(0, 48);
    const base = `${window.location.origin}${window.location.pathname}`;
    const url = room ? `${base}?sky=${encodeURIComponent(room)}` : base;
    copyText(url, room ? `Invite link for "${room}" copied` : 'Observatory link copied');
  });

  if (peerBrokerTrigger && peerBrokerMenu) {
    peerBrokerTrigger.addEventListener('click', (e) => {
      e.stopPropagation();
      const willOpen = peerBrokerMenu.classList.contains('hidden');
      if (willOpen) openBrokerMenu();
      else closeBrokerMenu();
    });

    peerBrokerTrigger.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        openBrokerMenu();
        const opts = [...peerBrokerMenu.querySelectorAll('.custom-select-option')];
        const curIdx = Math.max(0, opts.findIndex((o) => o.classList.contains('active')));
        const nextIdx = e.key === 'ArrowDown' ? (curIdx + 1) % opts.length : (curIdx - 1 + opts.length) % opts.length;
        opts[nextIdx].focus();
      } else if (e.key === 'Escape') {
        closeBrokerMenu();
      }
    });

    peerBrokerMenu.addEventListener('click', (e) => {
      const opt = e.target.closest('.custom-select-option');
      if (!opt) return;
      e.stopPropagation();
      selectBrokerOption(opt.dataset.value);
      peerBrokerTrigger.focus();
    });

    peerBrokerMenu.addEventListener('keydown', (e) => {
      const opts = [...peerBrokerMenu.querySelectorAll('.custom-select-option')];
      const idx = opts.indexOf(document.activeElement);
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        opts[(idx + 1 + opts.length) % opts.length].focus();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        opts[(idx - 1 + opts.length) % opts.length].focus();
      } else if (e.key === 'Home') {
        e.preventDefault();
        opts[0].focus();
      } else if (e.key === 'End') {
        e.preventDefault();
        opts[opts.length - 1].focus();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        closeBrokerMenu();
        peerBrokerTrigger.focus();
      }
    });

    document.addEventListener('click', (e) => {
      if (peerBrokerDropdown && !peerBrokerDropdown.contains(e.target)) {
        closeBrokerMenu();
      }
    });
  }

  peerBrokerSelect.addEventListener('change', () => {
    selectBrokerOption(peerBrokerSelect.value);
  });

  document.getElementById('btn-apply-broker').addEventListener('click', () => {
    settings.peerCustomBroker = peerCustomBrokerInput.value.trim();
    applyCompanionConfig();
    showToast('Connecting to custom WebSocket relay');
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
          <span class="source-card-dot-wrap"><span class="source-dot" style="background:${s.color};color:${s.color}"></span></span>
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
    if (popoverBackdrop) popoverBackdrop.classList.add('hidden');
    sourcePill.setAttribute('aria-expanded', 'false');
  }

  sourcePill.addEventListener('click', (e) => {
    e.stopPropagation();
    const open = sourcePopover.classList.contains('hidden');
    sourcePopover.classList.toggle('hidden', !open);
    if (popoverBackdrop) popoverBackdrop.classList.toggle('hidden', !open);
    sourcePill.setAttribute('aria-expanded', String(open));
    if (open) hideStarWhisper();
  });

  if (popoverBackdrop) {
    popoverBackdrop.addEventListener('click', (e) => {
      e.stopPropagation();
      closeSourcePopover();
    });
  }
  const btnClosePopover = document.getElementById('btn-close-popover');
  if (btnClosePopover) {
    btnClosePopover.addEventListener('click', (e) => {
      e.stopPropagation();
      closeSourcePopover();
    });
  }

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

  /* -- 6-Channel Curated Stereo Soundscape Controls & Presets -- */
  const SOUND_CHANNELS = [
    { key: 'rain', setting: 'volRain', sliderId: 'vol-rain', valId: 'val-rain', fallback: 55 },
    { key: 'thunder', setting: 'volThunder', sliderId: 'vol-thunder', valId: 'val-thunder', fallback: 25 },
    { key: 'fire', setting: 'volFire', sliderId: 'vol-fire', valId: 'val-fire', fallback: 45 },
    { key: 'wind', setting: 'volWind', sliderId: 'vol-wind', valId: 'val-wind', fallback: 35 },
    { key: 'waves', setting: 'volWaves', sliderId: 'vol-waves', valId: 'val-waves', fallback: 55 },
    { key: 'brown', setting: 'volBrown', sliderId: 'vol-brown', valId: 'val-brown', fallback: 50 }
  ];
  const lastNonZeroVol = {};
  const soundPresetTabs = document.getElementById('sound-preset-tabs');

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

  function syncSliders() {
    const map = {};
    for (const ch of SOUND_CHANNELS) {
      const val = clamp(Number(settings[ch.setting] || 0), 0, 100);
      if (val > 0) lastNonZeroVol[ch.key] = val;
      map[ch.key] = val;
      const sl = document.getElementById(ch.sliderId);
      const vl = document.getElementById(ch.valId);
      const row = document.querySelector(`.sound-channel[data-channel="${ch.key}"]`);
      if (sl) sl.value = val;
      if (vl) vl.textContent = `${val}%`;
      if (row) row.classList.toggle('active', val > 0);
    }
    sound.setVolumes(map);

    if (soundPresetTabs) {
      soundPresetTabs.querySelectorAll('[data-sound-preset]').forEach((btn) => {
        const p = SOUND_PRESETS[btn.dataset.soundPreset];
        const matches = Boolean(p && SOUND_CHANNELS.every((ch) => Number(settings[ch.setting] || 0) === p[ch.key]));
        btn.classList.toggle('active', matches);
        btn.setAttribute('aria-pressed', String(matches));
      });
    }
  }

  for (const ch of SOUND_CHANNELS) {
    const sl = document.getElementById(ch.sliderId);
    if (sl) {
      sl.addEventListener('input', () => {
        settings[ch.setting] = clamp(Number(sl.value), 0, 100);
        saveSettings(settings);
        syncSliders();
      });
    }
    const tog = document.querySelector(`[data-toggle-channel="${ch.key}"]`);
    if (tog) {
      tog.addEventListener('click', () => {
        const cur = Number(settings[ch.setting] || 0);
        settings[ch.setting] = cur > 0 ? 0 : (lastNonZeroVol[ch.key] || ch.fallback);
        if (settings[ch.setting] > 0 && !sound.enabled) {
          const next = sound.setEnabled(true);
          settings.soundEnabled = next;
          syncSoundUI(next);
        }
        saveSettings(settings);
        syncSliders();
      });
    }
  }

  if (soundPresetTabs) {
    soundPresetTabs.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-sound-preset]');
      if (!btn) return;
      const preset = SOUND_PRESETS[btn.dataset.soundPreset];
      if (!preset) return;
      for (const ch of SOUND_CHANNELS) {
        settings[ch.setting] = preset[ch.key];
      }
      if (!sound.enabled) {
        const next = sound.setEnabled(true);
        settings.soundEnabled = next;
        syncSoundUI(next);
      }
      saveSettings(settings);
      syncSliders();
      showToast(`Soundscape · ${btn.textContent.trim()}`);
    });
  }

  /* -- Sky & Presence Toggles -- */
  const optFilaments = document.getElementById('opt-filaments');
  const optMeridian = document.getElementById('opt-meridian');
  const optCalmMotion = document.getElementById('opt-calm-motion');
  const optMurmur = document.getElementById('opt-murmur');
  const optElapsed = document.getElementById('opt-elapsed');

  optFilaments.checked = !!settings.showFilaments;
  optMeridian.checked = !!settings.showMeridian;
  optCalmMotion.checked = !!settings.calmMotion;
  optMurmur.checked = !!settings.showMurmur;
  optElapsed.checked = !!settings.showElapsed;
  murmurLine.classList.toggle('hidden', !settings.showMurmur);

  optFilaments.addEventListener('change', () => {
    settings.showFilaments = optFilaments.checked;
    renderer.setShowFilaments(settings.showFilaments);
    saveSettings(settings);
  });

  optMeridian.addEventListener('change', () => {
    settings.showMeridian = optMeridian.checked;
    renderer.setShowMeridian(settings.showMeridian);
    saveSettings(settings);
  });

  optCalmMotion.addEventListener('change', () => {
    settings.calmMotion = optCalmMotion.checked;
    renderer.setCalmMotion(settings.calmMotion);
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

  /* -- Drawer & Modal Open/Close -- */
  function openSettings() {
    closeSourcePopover();
    closeLog();
    hideStarWhisper();
    settingsBackdrop.classList.remove('hidden');
    settingsDrawer.classList.remove('hidden');
    document.body.classList.remove('ui-idle');
  }

  function closeSettings() {
    closeBrokerMenu();
    settingsBackdrop.classList.add('hidden');
    settingsDrawer.classList.add('hidden');
    resetIdleFade();
  }

  function openLog() {
    closeSourcePopover();
    closeSettings();
    hideStarWhisper();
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
  if (btnPipDrawer) {
    btnPipDrawer.addEventListener('click', () => {
      closeSettings();
      pipManager.toggle();
    });
  }
  btnSettings.addEventListener('click', openSettings);
  btnLog.addEventListener('click', openLog);
  document.getElementById('btn-close-settings').addEventListener('click', closeSettings);
  settingsBackdrop.addEventListener('click', closeSettings);
  document.getElementById('btn-close-log').addEventListener('click', closeLog);
  const btnCloseLogMobile = document.getElementById('btn-close-log-mobile');
  if (btnCloseLogMobile) btnCloseLogMobile.addEventListener('click', closeLog);
  logBackdrop.addEventListener('click', closeLog);

  // Interactive Sky: click anchor to toggle, click a star to inspect, click sky for gentle ripple
  canvas.addEventListener('click', (e) => {
    closeSourcePopover();
    const hit = renderer.hitTest(e.clientX, e.clientY);
    if (hit && hit.type === 'anchor') {
      hideStarWhisper();
      toggleLit();
      return;
    }
    if (hit) {
      showStarWhisper(hit, 4200);
      return;
    }
    hideStarWhisper();
    renderer.triggerSkyRipple(e.clientX, e.clientY);
    sound.playSkyRipple(e.clientX / Math.max(1, window.innerWidth));
  });

  let lastHoverCheck = 0;
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType && e.pointerType !== 'mouse') return;
    resetIdleFade();
    const now = performance.now();
    if (now - lastHoverCheck < 55) return;
    lastHoverCheck = now;

    if (!settingsDrawer.classList.contains('hidden') || !logModal.classList.contains('hidden')) {
      hideStarWhisper();
      return;
    }

    const hit = renderer.hitTest(e.clientX, e.clientY);
    canvas.style.cursor = hit ? 'pointer' : 'default';
    if (hit) {
      showStarWhisper(hit, 0);
    } else {
      hideStarWhisper();
    }
  }, { passive: true });

  canvas.addEventListener('pointerleave', hideStarWhisper);

  window.addEventListener('touchstart', resetIdleFade, { passive: true });
  window.addEventListener('resize', () => {
    if (resizeTimer) clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      renderer.resize();
      updateCompanionPillBadge(lastPeerCount);
    }, 120);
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
      hideStarWhisper();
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

  /* -- Window Controls Overlay (Installed Desktop PWA Draggable Titlebar) -- */
  function syncWindowControlsOverlay() {
    const rootStyle = document.documentElement.style;
    const wco = navigator.windowControlsOverlay;
    const wcoMedia = window.matchMedia && window.matchMedia('(display-mode: window-controls-overlay)').matches;
    if (wco && wco.visible && typeof wco.getTitlebarAreaRect === 'function') {
      const rect = wco.getTitlebarAreaRect();
      const h = Math.max(32, Math.round(rect.height || 36));
      rootStyle.setProperty('--wco-x', `${Math.max(0, Math.round(rect.x || 0))}px`);
      rootStyle.setProperty('--wco-w', rect.width > 0 ? `${Math.round(rect.width)}px` : '100%');
      rootStyle.setProperty('--wco-h', `${h}px`);
      document.body.classList.add('wco-active');
    } else if (wcoMedia) {
      rootStyle.removeProperty('--wco-x');
      rootStyle.removeProperty('--wco-w');
      rootStyle.removeProperty('--wco-h');
      document.body.classList.add('wco-active');
    } else {
      rootStyle.setProperty('--wco-x', '0px');
      rootStyle.setProperty('--wco-w', '100%');
      rootStyle.setProperty('--wco-h', '0px');
      document.body.classList.remove('wco-active');
    }
  }
  syncWindowControlsOverlay();
  if (navigator.windowControlsOverlay && typeof navigator.windowControlsOverlay.addEventListener === 'function') {
    navigator.windowControlsOverlay.addEventListener('geometrychange', syncWindowControlsOverlay);
  }
  if (window.matchMedia) {
    const wcoMq = window.matchMedia('(display-mode: window-controls-overlay)');
    if (typeof wcoMq.addEventListener === 'function') {
      wcoMq.addEventListener('change', syncWindowControlsOverlay);
    }
  }

  /* -- Bulletproof PWA Registration & Install UI -- */
  const btnInstallHud = document.getElementById('btn-install-hud');
  const btnInstallDrawer = document.getElementById('btn-install-drawer');
  const btnCopyServeCmd = document.getElementById('btn-copy-serve-cmd');
  const pwaStatusText = document.getElementById('pwa-status-text');
  const pwaBadge = document.getElementById('pwa-badge');
  const pwaHintText = document.getElementById('pwa-hint-text');

  const ua = navigator.userAgent || '';
  const isIOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isSafari = /^((?!chrome|android|edg).)*safari/i.test(ua);
  const isStandalone = window.matchMedia('(display-mode: standalone)').matches
    || window.matchMedia('(display-mode: window-controls-overlay)').matches
    || window.navigator.standalone === true;
  const isSecureHost = Boolean(window.isSecureContext)
    || window.location.protocol === 'https:'
    || window.location.hostname === 'localhost'
    || window.location.hostname === '127.0.0.1'
    || window.location.hostname === '[::1]';

  let installDismissed = false;

  const pwaActionsBox = document.querySelector('#pwa-status-box .pwa-actions');

  function refreshPwaUI() {
    const pwaState = window.__qsPwa || {};
    const hasPrompt = Boolean(pwaState.promptEvent);
    const installed = isStandalone || Boolean(pwaState.installed);

    btnInstallHud.classList.toggle('hidden', !hasPrompt || installed);
    btnInstallDrawer.classList.toggle('hidden', !hasPrompt || installed);
    btnCopyServeCmd.classList.add('hidden');
    pwaBadge.classList.add('hidden');

    const syncActionsContainer = () => {
      if (!pwaActionsBox) return;
      const anyVisible = !btnInstallDrawer.classList.contains('hidden') || !btnCopyServeCmd.classList.contains('hidden');
      pwaActionsBox.classList.toggle('hidden', !anyVisible);
    };

    if (installed) {
      pwaStatusText.textContent = 'Running as an installed Quiet Sky app.';
      pwaBadge.textContent = 'Installed';
      pwaBadge.classList.remove('hidden');
      pwaHintText.classList.add('hidden');
      syncActionsContainer();
      return;
    }

    if (!isSecureHost) {
      pwaStatusText.textContent = 'Serve over localhost or HTTPS to install.';
      pwaHintText.textContent = 'Browsers disable PWA installation on file:// URLs. Run "python3 -m http.server 8080" in this folder and open http://localhost:8080.';
      pwaHintText.classList.remove('hidden');
      btnCopyServeCmd.classList.remove('hidden');
      syncActionsContainer();
      return;
    }

    if (hasPrompt) {
      pwaStatusText.textContent = 'Ready to install Quiet Sky.';
      pwaBadge.textContent = 'Ready';
      pwaBadge.classList.remove('hidden');
      pwaHintText.textContent = 'Installs offline with its own standalone observatory window.';
      pwaHintText.classList.remove('hidden');
      syncActionsContainer();
      return;
    }

    if (isIOS) {
      pwaStatusText.textContent = 'Installable on iOS / iPadOS.';
      pwaHintText.textContent = 'Tap the Share button in Safari, then choose "Add to Home Screen".';
      pwaHintText.classList.remove('hidden');
      syncActionsContainer();
      return;
    }

    if (isSafari) {
      pwaStatusText.textContent = 'Installable on macOS Safari.';
      pwaHintText.textContent = 'Choose File → "Add to Dock…" in Safari to launch Quiet Sky in its own window.';
      pwaHintText.classList.remove('hidden');
      syncActionsContainer();
      return;
    }

    if (installDismissed) {
      pwaStatusText.textContent = 'Install prompt dismissed.';
      pwaHintText.textContent = 'You can still install anytime using the Install icon in your browser address bar or Menu → Install Quiet Sky.';
      pwaHintText.classList.remove('hidden');
      syncActionsContainer();
      return;
    }

    pwaStatusText.textContent = 'PWA offline cache & manifest active.';
    pwaHintText.textContent = 'Click the Install icon in the browser address bar (or Menu → Cast, save, and share → Install page as app).';
    pwaHintText.classList.remove('hidden');
    syncActionsContainer();
  }

  async function triggerInstall() {
    const pwaState = window.__qsPwa;
    if (!pwaState || !pwaState.promptEvent) return;
    const ev = pwaState.promptEvent;
    pwaState.promptEvent = null;
    try {
      await ev.prompt();
      const choice = await ev.userChoice;
      if (choice && choice.outcome === 'accepted') {
        showToast('Installing Quiet Sky…');
      } else {
        installDismissed = true;
      }
    } catch (_) {
      installDismissed = true;
    }
    refreshPwaUI();
  }

  btnInstallHud.addEventListener('click', triggerInstall);
  btnInstallDrawer.addEventListener('click', triggerInstall);
  btnCopyServeCmd.addEventListener('click', () => {
    copyText('python3 -m http.server 8080', 'Local server command copied');
  });

  if (window.__qsPwa) {
    window.__qsPwa.onChange = () => {
      if (window.__qsPwa.installed) {
        showToast('Quiet Sky installed');
      }
      refreshPwaUI();
    };
  }

  // Register Service Worker immediately (no risk of missing window 'load' event)
  if ('serviceWorker' in navigator && isSecureHost) {
    navigator.serviceWorker.register('./sw.js', { scope: './' })
      .then((reg) => {
        if (reg && typeof reg.update === 'function') {
          reg.update().catch(() => {});
        }
      })
      .catch((err) => {
        console.warn('[Quiet Sky SW]', err);
      });
  }

  // Initial state setup
  refreshPwaUI();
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

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initApp);
} else {
  initApp();
}
