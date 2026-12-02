/* ==========================================================================
   Quiet Sky — Nocturnal Deep Focus Observatory (PWA)
   Pure client-side ES2020 JavaScript, zero external runtime dependencies.
   ========================================================================== */

'use strict';

/* --------------------------------------------------------------------------
   1. CONFIG, SOURCES & SAFE UTILITIES
   -------------------------------------------------------------------------- */

const STORAGE_KEYS = {
  SETTINGS: 'quiet_sky_settings_v2',
  SESSIONS: 'quiet_sky_sessions_v1',
  ACTIVE_SESSION: 'quiet_sky_active_session_v1'
};

const SOURCES = {
  auto: {
    id: 'auto',
    name: 'Auto Constellation',
    shortName: 'Auto Constellation',
    badge: 'Recommended',
    desc: 'Blends Wikimedia, Codeforces, Academic Stack Exchange & Crossref with automatic China failover.',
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
    const raw = localStorage.getItem(STORAGE_KEYS.SETTINGS);
    const parsed = raw ? JSON.parse(raw) : {};
    const merged = Object.assign({}, DEFAULT_SETTINGS, parsed && typeof parsed === 'object' ? parsed : {});
    // Automatic migration from removed Twitch source
    if (merged.source === 'twitch' || !SOURCES[merged.source]) {
      merged.source = merged.source === 'twitch' ? 'hackernews' : 'auto';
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
  } catch (_) {
    /* ignore storage quota errors */
  }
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
    } catch (_) {
      /* ignore */
    }
  }

  _recoverActiveCheckpoint() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.ACTIVE_SESSION);
      if (!raw) return;
      const cp = JSON.parse(raw);
      localStorage.removeItem(STORAGE_KEYS.ACTIVE_SESSION);
      if (!cp || !Number.isFinite(cp.start) || !Number.isFinite(cp.lastSeen)) return;
      const dur = cp.lastSeen - cp.start;
      // Recover sessions longer than 60 seconds and under 24 hours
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
    } catch (_) {
      /* ignore */
    }
  }

  startSession(sourceId) {
    if (this.activeStart !== null) return;
    this.activeStart = Date.now();
    this.activeSource = sourceId || 'auto';
    this._writeCheckpoint();
    this.checkpointTimer = setInterval(() => this._writeCheckpoint(), 5000);
  }

  _writeCheckpoint() {
    if (this.activeStart === null) return;
    try {
      localStorage.setItem(STORAGE_KEYS.ACTIVE_SESSION, JSON.stringify({
        start: this.activeStart,
        lastSeen: Date.now(),
        source: this.activeSource || 'auto'
      }));
    } catch (_) {
      /* ignore */
    }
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
    } catch (_) {
      /* ignore */
    }

    // Only log sessions lasting at least 15 seconds to prevent accidental taps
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

  /**
   * Splits a session across calendar-day boundaries cleanly with a hard iteration cap.
   */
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

  /**
   * Computes metrics for [rangeStartMs, rangeEndMs) including per-day and per-hour buckets.
   */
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

        // Distribute into 24-hour bins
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
    // 5 Circadian bands
    const bands = [
      { label: 'Dawn (5–8)', hours: [5, 6, 7], ms: 0 },
      { label: 'Morning (8–12)', hours: [8, 9, 10, 11], ms: 0 },
      { label: 'Afternoon (12–17)', hours: [12, 13, 14, 15, 16], ms: 0 },
      { label: 'Evening (17–22)', hours: [17, 18, 19, 20, 21], ms: 0 },
      { label: 'Night (22–5)', hours: [22, 23, 0, 1, 2, 3, 4], ms: 0 }
    ];
    const hourToBand = new Array(24).fill(4);
    bands.forEach((b, idx) => b.hours.forEach((h) => { hourToBand[h] = idx; }));

    // Flow depth buckets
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
      version: 1,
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
   3. PURE WEB AUDIO API SOUNDSCAPE ENGINE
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

    // 1) Night Air: gentle low-passed brown noise buffer
    const airBuf = this._createNoiseBuffer(ctx, 4, 'brown');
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

    // 2) Soft Rain: band-passed pink-ish noise + gentle stereo warmth
    const rainBuf = this._createNoiseBuffer(ctx, 4, 'pink');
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

  _createNoiseBuffer(ctx, seconds, kind) {
    const len = ctx.sampleRate * seconds;
    const buffer = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch += 1) {
      const data = buffer.getChannelData(ch);
      if (kind === 'brown') {
        let last = 0;
        for (let i = 0; i < len; i += 1) {
          const white = Math.random() * 2 - 1;
          last = (last + 0.02 * white) / 1.02;
          data[i] = last * 3.2;
        }
      } else {
        // Paul Kellet's pink noise approximation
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
    }
    return buffer;
  }

  setEnabled(on) {
    this.enabled = !!on;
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
      this.masterGain.gain.setTargetAtTime(1.0, now, 0.35);
      this._startRainMicroDrops();
    } else if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(0.0001, now, 0.25);
      this._stopRainMicroDrops();
    }
    return this.enabled;
  }

  _startRainMicroDrops() {
    this._stopRainMicroDrops();
    this.rainDropTimer = setInterval(() => {
      if (!this.enabled || !this.ctx || this.volRain <= 0.02) return;
      if (Math.random() > 0.45) return;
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
    }, 380);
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
  }

  playStellarChime() {
    if (!this.enabled || !this.ctx || this.volChimes <= 0.01) return;
    const nowMs = Date.now();
    // Rate-limited so the room remains serene and meditative
    if (nowMs - this.lastChimeAt < 4200) return;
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
   4. EPOCH-SAFE MULTI-SOURCE PRESENCE ENGINE (CHINA-ACCESSIBLE)
   -------------------------------------------------------------------------- */

class PresenceEngine {
  constructor(callbacks) {
    this.cb = callbacks; // { onStatus, onStarEvent, onExactCount, onMurmur, onSlew }
    this.switchEpoch = 0;
    this.currentSource = 'auto';
    this.customUrl = '';
    this.customKey = 'occupancy';

    this._eventSources = [];
    this._abortControllers = [];
    this._intervals = [];
    this._timeouts = [];
    this._jsonpCleanups = [];
    this._activeProviders = new Set();
    this._recentEvents = []; // timestamps in rolling 3-min window
    this._exactCount = null;
    this._seenIds = new Set();
    this._seSiteIndex = 0;
    this._seSites = ['math', 'physics', 'academia', 'tex', 'cs'];
  }

  configureCustom(url, key) {
    this.customUrl = String(url || '').trim();
    this.customKey = String(key || '').trim();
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

    // Periodic HUD count refresh
    this._addInterval(() => {
      if (epoch !== this.switchEpoch) return;
      this._refreshHudCount();
    }, 2500);
  }

  _teardownAll() {
    for (const es of this._eventSources) {
      try { es.close(); } catch (_) {}
    }
    this._eventSources = [];

    for (const ac of this._abortControllers) {
      try { ac.abort(); } catch (_) {}
    }
    this._abortControllers = [];

    for (const id of this._intervals) clearInterval(id);
    this._intervals = [];

    for (const id of this._timeouts) clearTimeout(id);
    this._timeouts = [];

    for (const fn of this._jsonpCleanups) {
      try { fn(); } catch (_) {}
    }
    this._jsonpCleanups = [];
  }

  _addInterval(fn, ms) {
    const id = setInterval(fn, ms);
    this._intervals.push(id);
    return id;
  }

  _addTimeout(fn, ms) {
    const id = setTimeout(fn, ms);
    this._timeouts.push(id);
    return id;
  }

  _newAbortController() {
    const ac = new AbortController();
    this._abortControllers.push(ac);
    return ac;
  }

  _rememberId(id) {
    if (this._seenIds.has(id)) return false;
    this._seenIds.add(id);
    if (this._seenIds.size > 500) {
      const first = this._seenIds.values().next().value;
      if (first !== undefined) this._seenIds.delete(first);
    }
    return true;
  }

  _emitStar(epoch, sourceId, murmurText) {
    if (epoch !== this.switchEpoch) return;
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
    // Prune rolling 3-minute presence window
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

    if (this._activeProviders.size === 0) {
      return;
    }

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

  /* -- Auto Constellation (blended with China failover) -- */
  _startAutoConstellation(epoch) {
    this._startWikimedia(epoch, true);
    this._startCodeforces(epoch, true);
    this._startStackExchange(epoch, true);
    this._startCrossref(epoch, true);

    // If after 7 seconds zero online providers responded (offline / captive portal), seamlessly engage Circadian Sky
    this._addTimeout(() => {
      if (epoch !== this.switchEpoch) return;
      if (this._activeProviders.size === 0) {
        this._startCircadian(epoch, true);
      }
    }, 7000);
  }

  /* -- Wikimedia Live Human Edits (SSE with 6s watchdog) -- */
  _startWikimedia(epoch, isAuto) {
    if (typeof EventSource === 'undefined') {
      if (!isAuto) this._fallbackToCircadian(epoch, 'Wikimedia unavailable');
      return;
    }

    let gotFirst = false;
    let lastEmit = 0;

    const es = new EventSource('https://stream.wikimedia.org/v2/stream/recentchange');
    this._eventSources.push(es);

    const watchdog = this._addTimeout(() => {
      if (epoch !== this.switchEpoch || gotFirst) return;
      try { es.close(); } catch (_) {}
      if (!isAuto) {
        this._fallbackToCircadian(epoch, 'Wikimedia unreachable — using Circadian Sky');
      }
    }, 6000);

    es.onmessage = (ev) => {
      if (epoch !== this.switchEpoch) return;
      try {
        const data = JSON.parse(ev.data);
        if (!data || data.bot) return;
        if (!gotFirst) {
          gotFirst = true;
          clearTimeout(watchdog);
          this._markLive(epoch, 'wikimedia');
        }
        const now = Date.now();
        // Gentle pacing so starfield breathes serenely rather than flashing frantically
        const minGap = isAuto ? 1400 : 520;
        if (now - lastEmit < minGap) return;
        lastEmit = now;

        const wiki = data.server_name || data.wiki || 'wikipedia';
        const title = data.title ? String(data.title).slice(0, 64) : 'article';
        this._emitStar(epoch, 'wikimedia', `Wikimedia · ${wiki} · ${title}`);
      } catch (_) {
        /* ignore malformed event */
      }
    };

    es.onerror = () => {
      if (epoch !== this.switchEpoch) return;
      if (!gotFirst) {
        try { es.close(); } catch (_) {}
        if (!isAuto) {
          this._fallbackToCircadian(epoch, 'Wikimedia unreachable — using Circadian Sky');
        }
      }
    };
  }

  /* -- Codeforces Recent Submissions (JSONP — China-accessible!) -- */
  _startCodeforces(epoch, isAuto) {
    const poll = (isInitial) => {
      if (epoch !== this.switchEpoch) return;
      const cbName = `__qs_cf_${epoch}_${Date.now()}_${Math.floor(Math.random() * 1e5)}`;
      const script = document.createElement('script');
      let settled = false;

      const cleanup = () => {
        if (script.parentNode) script.parentNode.removeChild(script);
        try { delete window[cbName]; } catch (_) { window[cbName] = undefined; }
      };
      this._jsonpCleanups.push(cleanup);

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
        clearTimeout(failTimer);
        cleanup();
        if (epoch !== this.switchEpoch) return;
        if (!payload || payload.status !== 'OK' || !Array.isArray(payload.result)) return;

        this._markLive(epoch, 'codeforces');
        const fresh = [];
        for (const sub of payload.result) {
          if (!sub || !sub.id) continue;
          if (this._rememberId(`cf-${sub.id}`)) {
            fresh.push(sub);
          }
        }

        const cap = isInitial ? (isAuto ? 10 : 22) : (isAuto ? 5 : 10);
        const batch = fresh.slice(0, cap);
        batch.forEach((sub, idx) => {
          const delay = isInitial ? idx * 140 : idx * 650;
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
        clearTimeout(failTimer);
        cleanup();
        if (isInitial && !isAuto && this._activeProviders.size === 0) {
          this._fallbackToCircadian(epoch, 'Codeforces unreachable — using Circadian Sky');
        }
      };

      script.src = `https://codeforces.com/api/problemset.recentStatus?count=35&jsonp=${cbName}`;
      document.head.appendChild(script);
    };

    poll(true);
    this._addInterval(() => poll(false), isAuto ? 24000 : 14000);
  }

  /* -- Academic Stack Exchange (CORS-open Math/Physics/Academia/TeX/CS) -- */
  _startStackExchange(epoch, isAuto) {
    const poll = async (isInitial) => {
      if (epoch !== this.switchEpoch) return;
      const site = this._seSites[this._seSiteIndex % this._seSites.length];
      this._seSiteIndex += 1;
      const ac = this._newAbortController();
      try {
        const url = `https://api.stackexchange.com/2.3/questions?order=desc&sort=activity&pagesize=20&site=${site}`;
        const res = await fetch(url, { signal: ac.signal });
        if (!res.ok) throw new Error('SE HTTP error');
        const json = await res.json();
        if (epoch !== this.switchEpoch) return;
        if (!json || !Array.isArray(json.items)) return;

        this._markLive(epoch, 'stackexchange');
        const fresh = json.items.filter((q) => q && q.question_id && this._rememberId(`se-${site}-${q.question_id}`));
        const batch = fresh.slice(0, isInitial ? (isAuto ? 8 : 20) : (isAuto ? 4 : 8));
        batch.forEach((q, idx) => {
          const delay = isInitial ? idx * 150 : idx * 900;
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
    this._addInterval(() => poll(false), isAuto ? 28000 : 18000);
  }

  /* -- Crossref Academic Deposits (CORS-open scholarly metadata) -- */
  _startCrossref(epoch, isAuto) {
    const poll = async (isInitial) => {
      if (epoch !== this.switchEpoch) return;
      const ac = this._newAbortController();
      try {
        const url = 'https://api.crossref.org/works?sort=deposited&order=desc&rows=20&select=DOI,title,type';
        const res = await fetch(url, { signal: ac.signal });
        if (!res.ok) throw new Error('Crossref HTTP error');
        const json = await res.json();
        if (epoch !== this.switchEpoch) return;
        const items = json && json.message && Array.isArray(json.message.items) ? json.message.items : [];
        if (items.length === 0) return;

        this._markLive(epoch, 'crossref');
        const fresh = items.filter((it) => it && it.DOI && this._rememberId(`cr-${it.DOI}`));
        const batch = fresh.slice(0, isInitial ? (isAuto ? 8 : 18) : (isAuto ? 3 : 6));
        batch.forEach((it, idx) => {
          const delay = isInitial ? idx * 170 : idx * 1100;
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
    this._addInterval(() => poll(false), isAuto ? 35000 : 25000);
  }

  /* -- Hacker News Live (Keyless CORS-open Firebase REST, 8s poll) -- */
  _startHackerNews(epoch) {
    const poll = async (isInitial) => {
      if (epoch !== this.switchEpoch) return;
      const ac = this._newAbortController();
      try {
        const res = await fetch('https://hacker-news.firebaseio.com/v0/updates.json', { signal: ac.signal });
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
        const countToSpawn = isInitial ? clamp(totalNew, 18, 26) : clamp(totalNew, 1, 12);
        const spanMs = isInitial ? 3000 : 5200;

        for (let i = 0; i < countToSpawn; i += 1) {
          const delay = Math.round((i / Math.max(1, countToSpawn)) * spanMs);
          const profileHint = freshProfiles[i % Math.max(1, freshProfiles.length)];
          this._addTimeout(() => {
            if (epoch !== this.switchEpoch) return;
            const whisper = profileHint ? `HN · @${profileHint} active` : null;
            this._emitStar(epoch, 'hackernews', whisper);
          }, delay);
        }

        // Fetch 1 fresh item per poll for a richer Quiet Murmur whisper
        if (freshItems.length > 0) {
          const pickId = freshItems[0];
          const itemAc = this._newAbortController();
          fetch(`https://hacker-news.firebaseio.com/v0/item/${pickId}.json`, { signal: itemAc.signal })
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
    this._addInterval(() => poll(false), 8000);
  }

  /* -- Custom Library Occupancy JSON URL -- */
  _startCustomLibrary(epoch) {
    if (!this.customUrl) {
      this._fallbackToCircadian(epoch, 'Add a Custom JSON URL in Settings');
      return;
    }

    const poll = async (isInitial) => {
      if (epoch !== this.switchEpoch) return;
      const ac = this._newAbortController();
      try {
        const res = await fetch(this.customUrl, { signal: ac.signal });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = await res.json();
        if (epoch !== this.switchEpoch) return;

        const val = getNestedValue(json, this.customKey);
        const num = Number(val);
        if (!Number.isFinite(num) || num < 0) {
          throw new Error('Occupancy key not numeric');
        }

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

  /* -- Offline Circadian Quiet Sky -- */
  _startCircadian(epoch, isAutoFallback) {
    this._markLive(epoch, 'circadian');
    const utcHour = new Date().getUTCHours() + new Date().getUTCMinutes() / 60;
    // Smooth global activity curve (18 to 52 stars)
    const wave = 0.5 + 0.5 * Math.sin(((utcHour - 6) / 24) * Math.PI * 2);
    const initialStars = Math.round(22 + wave * 24);

    for (let i = 0; i < initialStars; i += 1) {
      this._addTimeout(() => {
        if (epoch !== this.switchEpoch) return;
        this._emitStar(epoch, 'circadian', i === 0 ? (isAutoFallback ? 'Offline Circadian Sky · ambient constellation' : 'Circadian Quiet Sky · serene ambient presence') : null);
      }, i * 110);
    }

    this._addInterval(() => {
      if (epoch !== this.switchEpoch) return;
      this._emitStar(epoch, 'circadian', null);
    }, 3200);
  }

  _fallbackToCircadian(epoch, notice) {
    if (epoch !== this.switchEpoch) return;
    if (notice) this.cb.onMurmur(notice);
    this._startCircadian(epoch, true);
  }
}

/* --------------------------------------------------------------------------
   5. STARFIELD RENDERER (OPTICAL PSF ORBS + CELESTIAL PEARL & AIRY HALO)
   -------------------------------------------------------------------------- */

class StarfieldRenderer {
  constructor(canvas, options) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.showFilaments = options.showFilaments !== false;
    this.isLit = false;
    this.litBlend = 0; // 0 = resting pearl, 1 = incandescent ivory-gold
    this.time = 0;
    this.lastFrameAt = performance.now();
    this.errorThrottleAt = 0;

    this.width = Math.max(1, window.innerWidth);
    this.height = Math.max(1, window.innerHeight);
    this.dpr = Math.min(2, window.devicePixelRatio || 1);

    this.stars = [];
    this.bgDust = [];
    this.ripples = [];
    this.slewWaves = [];
    this.spriteCache = new Map();
    this.pipCanvasMirror = null;

    this.resize();
    this._initBackgroundDust();
    this._startLoop();
  }

  resize() {
    this.width = Math.max(1, window.innerWidth);
    this.height = Math.max(1, window.innerHeight);
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.max(1, Math.floor(this.width * this.dpr));
    this.canvas.height = Math.max(1, Math.floor(this.height * this.dpr));
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  _initBackgroundDust() {
    this.bgDust = [];
    for (let i = 0; i < 85; i += 1) {
      this.bgDust.push({
        nx: Math.random(),
        ny: Math.random(),
        r: 0.45 + Math.random() * 0.95,
        alpha: 0.08 + Math.random() * 0.24,
        phase: Math.random() * Math.PI * 2,
        speed: 0.35 + Math.random() * 0.65
      });
    }
  }

  /**
   * Pre-renders a smooth circular Gaussian PSF orb sprite (zero crosses/spikes).
   */
  _getStarSprite(rgb) {
    const key = `${rgb[0]},${rgb[1]},${rgb[2]}`;
    if (this.spriteCache.has(key)) return this.spriteCache.get(key);

    const size = 64;
    const off = document.createElement('canvas');
    off.width = size;
    off.height = size;
    const g = off.getContext('2d');
    const c = size / 2;

    const grad = g.createRadialGradient(c, c, 0, c, c, c);
    grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
    grad.addColorStop(0.14, `rgba(${Math.min(255, rgb[0] + 45)}, ${Math.min(255, rgb[1] + 45)}, ${Math.min(255, rgb[2] + 45)}, 0.92)`);
    grad.addColorStop(0.36, `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, 0.36)`);
    grad.addColorStop(0.68, `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, 0.08)`);
    grad.addColorStop(1.0, `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, 0.0)`);

    g.fillStyle = grad;
    g.fillRect(0, 0, size, size);
    this.spriteCache.set(key, off);
    return off;
  }

  setLit(lit) {
    const next = !!lit;
    if (next && !this.isLit) {
      // Expanding golden ripple wave when lighting the Anchor Star
      this.ripples.push({
        x: this.width * 0.5,
        y: this.height * 0.5,
        radius: 14,
        maxRadius: Math.min(this.width, this.height) * 0.44,
        alpha: 0.55,
        rgb: [248, 217, 152],
        speed: 170
      });
    }
    this.isLit = next;
  }

  setShowFilaments(show) {
    this.showFilaments = !!show;
  }

  setPipMirror(targetCanvas) {
    this.pipCanvasMirror = targetCanvas;
  }

  getActiveStarCount() {
    let n = 0;
    for (const s of this.stars) {
      if (!s.dissolving) n += 1;
    }
    return n;
  }

  /**
   * Celestial Slew: dissolves existing stars over ~750ms and sweeps a radial wave from the Anchor Star.
   */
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

  /**
   * Spawns a new human-presence star in one of 3 parallax depth layers.
   */
  spawnPresenceStar(rgb) {
    const cx = this.width * 0.5;
    const cy = this.height * 0.5;
    const minDim = Math.max(120, Math.min(this.width, this.height));

    // Place gently around the central Anchor Star without crowding its Airy halo
    let x = cx;
    let y = cy;
    for (let attempt = 0; attempt < 8; attempt += 1) {
      x = this.width * (0.06 + Math.random() * 0.88);
      y = this.height * (0.08 + Math.random() * 0.84);
      const dist = Math.hypot(x - cx, y - cy);
      if (dist > Math.max(76, minDim * 0.16)) break;
    }

    const layer = Math.random() < 0.32 ? 0 : (Math.random() < 0.68 ? 1 : 2); // 0 far, 1 mid, 2 near
    const baseSize = layer === 0 ? 7.5 : (layer === 1 ? 11.5 : 16.0);
    const driftSpeed = (layer + 1) * 1.6;
    const angle = Math.random() * Math.PI * 2;

    const star = {
      nx: x / Math.max(1, this.width),
      ny: y / Math.max(1, this.height),
      vx: Math.cos(angle) * driftSpeed,
      vy: Math.sin(angle) * driftSpeed,
      layer,
      size: baseSize * (0.82 + Math.random() * 0.38),
      rgb: rgb || [200, 220, 255],
      age: 0,
      life: 110 + Math.random() * 90,
      twinklePhase: Math.random() * Math.PI * 2,
      twinkleSpeed: 0.7 + Math.random() * 1.1,
      dissolving: false,
      dissolveAge: 0
    };

    this.stars.push(star);

    // Subtle gossamer kindling ripple
    this.ripples.push({
      x,
      y,
      radius: 2,
      maxRadius: 22 + layer * 9,
      alpha: 0.32,
      rgb: star.rgb,
      speed: 28
    });

    // Cap maximum simultaneous stars to keep canvas serene and smooth
    const MAX_STARS = 110;
    if (this.stars.length > MAX_STARS) {
      for (const s of this.stars) {
        if (!s.dissolving) {
          s.dissolving = true;
          s.dissolveAge = 0;
          break;
        }
      }
    }
  }

  /**
   * Adjusts starfield smoothly to match an exact headcount (used by Custom Library URL).
   */
  syncExactCount(targetCount, rgb) {
    const desired = clamp(Math.round(targetCount), 0, 110);
    let active = this.stars.filter((s) => !s.dissolving);
    if (active.length < desired) {
      const toAdd = Math.min(desired - active.length, 30);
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

  _startLoop() {
    const tick = (now) => {
      try {
        const dt = clamp((now - this.lastFrameAt) / 1000, 0, 0.1);
        this.lastFrameAt = now;
        this._update(dt);
        this._render();
      } catch (err) {
        if (now - this.errorThrottleAt > 5000) {
          this.errorThrottleAt = now;
          console.error('[Quiet Sky Render Guard]', err);
        }
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);

    // Background-tab heartbeat so floating PiP stays alive when main tab is hidden
    setInterval(() => {
      if (!document.hidden) return;
      try {
        const now = performance.now();
        const dt = clamp((now - this.lastFrameAt) / 1000, 0, 0.1);
        this.lastFrameAt = now;
        this._update(dt);
        this._render();
      } catch (_) {
        /* guarded */
      }
    }, 100);
  }

  _update(dt) {
    this.time += dt;

    // Smooth transition between resting silver-pearl and lit incandescent gold
    const targetBlend = this.isLit ? 1 : 0;
    this.litBlend += (targetBlend - this.litBlend) * clamp(dt * 2.4, 0, 1);

    const w = Math.max(1, this.width);
    const h = Math.max(1, this.height);

    // Update human-presence stars
    for (let i = this.stars.length - 1; i >= 0; i -= 1) {
      const s = this.stars[i];
      s.age += dt;
      s.nx += (s.vx * dt) / w;
      s.ny += (s.vy * dt) / h;

      // Soft wrap
      if (s.nx < 0.02) s.nx = 0.98;
      if (s.nx > 0.98) s.nx = 0.02;
      if (s.ny < 0.03) s.ny = 0.97;
      if (s.ny > 0.97) s.ny = 0.03;

      if (s.dissolving) {
        s.dissolveAge += dt;
        if (s.dissolveAge >= 0.75) {
          this.stars.splice(i, 1);
        }
      } else if (s.age >= s.life) {
        s.dissolving = true;
        s.dissolveAge = 0;
      }
    }

    // Update ripples
    for (let i = this.ripples.length - 1; i >= 0; i -= 1) {
      const rp = this.ripples[i];
      rp.radius += rp.speed * dt;
      if (rp.radius >= rp.maxRadius) {
        this.ripples.splice(i, 1);
      }
    }

    // Update Celestial Slew radial waves
    for (let i = this.slewWaves.length - 1; i >= 0; i -= 1) {
      const sw = this.slewWaves[i];
      sw.radius += 520 * dt;
      if (sw.radius >= sw.maxRadius) {
        this.slewWaves.splice(i, 1);
      }
    }
  }

  _render() {
    const ctx = this.ctx;
    const w = Math.max(1, this.width);
    const h = Math.max(1, this.height);
    const cx = w * 0.5;
    const cy = h * 0.5;

    // 1. Deep Nocturnal Sky Gradient
    const skyR = safeRadius(Math.max(w, h) * 0.78);
    const bgGrad = ctx.createRadialGradient(cx, cy * 0.9, 0, cx, cy, skyR);
    bgGrad.addColorStop(0, '#0c142c');
    bgGrad.addColorStop(0.55, '#070b1a');
    bgGrad.addColorStop(1, '#04060f');
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    // 2. Subtle Deepening Horizon Glow (warms gently when Anchor Star is lit)
    const horR = safeRadius(Math.max(w, h) * 0.65);
    const horGrad = ctx.createRadialGradient(cx, h * 1.06, 0, cx, h * 1.06, horR);
    const warmAmt = this.litBlend;
    horGrad.addColorStop(0, `rgba(${Math.round(30 + warmAmt * 42)}, ${Math.round(42 + warmAmt * 28)}, ${Math.round(88 - warmAmt * 18)}, ${0.24 + warmAmt * 0.14})`);
    horGrad.addColorStop(1, 'rgba(5, 8, 20, 0)');
    ctx.fillStyle = horGrad;
    ctx.fillRect(0, 0, w, h);

    // 3. Ambient Deep-Field Background Dust
    for (const d of this.bgDust) {
      const tw = 0.65 + 0.35 * Math.sin(this.time * d.speed + d.phase);
      ctx.fillStyle = `rgba(202, 218, 255, ${(d.alpha * tw).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(d.nx * w, d.ny * h, safeRadius(d.r), 0, Math.PI * 2);
      ctx.fill();
    }

    // 4. Optional Ultra-Faint Constellation Filaments
    if (this.showFilaments && this.stars.length > 1) {
      const maxDist = clamp(Math.min(w, h) * 0.16, 85, 165);
      ctx.lineWidth = 0.65;
      for (let i = 0; i < this.stars.length; i += 1) {
        const a = this.stars[i];
        if (a.dissolving) continue;
        const ax = a.nx * w;
        const ay = a.ny * h;
        let links = 0;
        for (let j = i + 1; j < this.stars.length && links < 2; j += 1) {
          const b = this.stars[j];
          if (b.dissolving || b.layer !== a.layer) continue;
          const bx = b.nx * w;
          const by = b.ny * h;
          const dist = Math.hypot(ax - bx, ay - by);
          if (dist < maxDist) {
            const fadeA = clamp(a.age / 1.4, 0, 1);
            const fadeB = clamp(b.age / 1.4, 0, 1);
            const alpha = (1 - dist / maxDist) * 0.11 * fadeA * fadeB;
            ctx.strokeStyle = `rgba(${a.rgb[0]}, ${a.rgb[1]}, ${a.rgb[2]}, ${alpha.toFixed(3)})`;
            ctx.beginPath();
            ctx.moveTo(ax, ay);
            ctx.lineTo(bx, by);
            ctx.stroke();
            links += 1;
          }
        }
      }
    }

    // 5. Celestial Slew Waves
    for (const sw of this.slewWaves) {
      const prog = clamp(sw.radius / Math.max(1, sw.maxRadius), 0, 1);
      const a = sw.alpha * (1 - prog) * (1 - prog);
      ctx.strokeStyle = `rgba(${sw.rgb[0]}, ${sw.rgb[1]}, ${sw.rgb[2]}, ${a.toFixed(3)})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(cx, cy, safeRadius(sw.radius), 0, Math.PI * 2);
      ctx.stroke();
    }

    // 6. Expanding Gossamer Ripples
    for (const rp of this.ripples) {
      const prog = clamp(rp.radius / Math.max(1, rp.maxRadius), 0, 1);
      const a = rp.alpha * (1 - prog) * (1 - prog);
      ctx.strokeStyle = `rgba(${rp.rgb[0]}, ${rp.rgb[1]}, ${rp.rgb[2]}, ${a.toFixed(3)})`;
      ctx.lineWidth = 1.05;
      ctx.beginPath();
      ctx.arc(rp.x, rp.y, safeRadius(rp.radius), 0, Math.PI * 2);
      ctx.stroke();
    }

    // 7. Human-Presence Optical PSF Star Orbs (Additive Blending, Zero Crosses)
    ctx.globalCompositeOperation = 'lighter';
    for (const s of this.stars) {
      const fadeIn = clamp(s.age / 1.1, 0, 1);
      const fadeOut = s.dissolving ? clamp(1 - s.dissolveAge / 0.75, 0, 1) : 1;
      // Kindling bloom in first 1.6s
      const kindleBoost = s.age < 1.6 ? 1 + (1 - s.age / 1.6) * 0.55 : 1;
      const twinkle = 0.82 + 0.18 * Math.sin(this.time * s.twinkleSpeed + s.twinklePhase);
      const alpha = fadeIn * fadeOut * twinkle * (0.58 + s.layer * 0.16);
      if (alpha <= 0.005) continue;

      const sprite = this._getStarSprite(s.rgb);
      const drawSize = safeRadius(s.size * 2.1 * kindleBoost);
      const x = s.nx * w;
      const y = s.ny * h;
      ctx.globalAlpha = clamp(alpha, 0, 1);
      ctx.drawImage(sprite, x - drawSize * 0.5, y - drawSize * 0.5, drawSize, drawSize);
    }
    ctx.globalAlpha = 1;

    // 8. Central Anchor Star — Celestial Pearl & Airy Halo (Zero Spikes / Crosses)
    this._renderAnchorStar(ctx, cx, cy);
    ctx.globalCompositeOperation = 'source-over';

    // 9. Mirror to Document PiP canvas if active
    if (this.pipCanvasMirror && this.pipCanvasMirror.width > 0 && this.pipCanvasMirror.height > 0) {
      try {
        const pCtx = this.pipCanvasMirror.getContext('2d');
        if (pCtx) {
          pCtx.clearRect(0, 0, this.pipCanvasMirror.width, this.pipCanvasMirror.height);
          pCtx.drawImage(this.canvas, 0, 0, this.pipCanvasMirror.width, this.pipCanvasMirror.height);
        }
      } catch (_) {
        /* ignore detached PiP window */
      }
    }
  }

  _renderAnchorStar(ctx, cx, cy) {
    // Serene ~7-second breathing aura
    const breath = 0.5 + 0.5 * Math.sin((this.time * Math.PI * 2) / 7.0);
    const b = this.litBlend;

    // Layer 1: Wide Atmospheric Halo
    const outerR = safeRadius((62 + b * 68) + breath * (8 + b * 14));
    const g1 = ctx.createRadialGradient(cx, cy, 0, cx, cy, outerR);
    g1.addColorStop(0, `rgba(${Math.round(210 + b * 45)}, ${Math.round(220 + b * 16)}, ${Math.round(248 - b * 68)}, ${(0.18 + b * 0.24).toFixed(3)})`);
    g1.addColorStop(0.45, `rgba(${Math.round(168 + b * 78)}, ${Math.round(188 + b * 14)}, ${Math.round(240 - b * 112)}, ${(0.07 + b * 0.11).toFixed(3)})`);
    g1.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g1;
    ctx.beginPath();
    ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
    ctx.fill();

    // Layer 2: Two Whisper-Thin Concentric Airy Interference Rings
    const ring1R = safeRadius(26 + b * 14 + breath * 2.2);
    const ring2R = safeRadius(44 + b * 22 + breath * 3.4);

    ctx.lineWidth = 1.05;
    ctx.strokeStyle = `rgba(${Math.round(205 + b * 48)}, ${Math.round(218 + b * 12)}, ${Math.round(252 - b * 74)}, ${(0.12 + b * 0.22 + breath * 0.04).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(cx, cy, ring1R, 0, Math.PI * 2);
    ctx.stroke();

    ctx.lineWidth = 0.85;
    ctx.strokeStyle = `rgba(${Math.round(188 + b * 36)}, ${Math.round(208 + b * 8)}, ${Math.round(252 - b * 30)}, ${(0.07 + b * 0.13 + breath * 0.03).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(cx, cy, ring2R, 0, Math.PI * 2);
    ctx.stroke();

    // Layer 3: Four Slowly Orbiting Stardust Motes on the Airy Rings
    const motes = [
      { r: ring1R, speed: 0.16, offset: 0.4, size: 2.1, alpha: 0.35 + b * 0.55 },
      { r: ring1R, speed: 0.16, offset: 3.54, size: 1.6, alpha: 0.25 + b * 0.45 },
      { r: ring2R, speed: -0.10, offset: 1.2, size: 1.9, alpha: 0.22 + b * 0.48 },
      { r: ring2R, speed: -0.10, offset: 4.35, size: 1.5, alpha: 0.18 + b * 0.38 }
    ];
    for (const m of motes) {
      const ang = this.time * m.speed + m.offset;
      const mx = cx + Math.cos(ang) * m.r;
      const my = cy + Math.sin(ang) * m.r;
      const mg = ctx.createRadialGradient(mx, my, 0, mx, my, safeRadius(m.size * 3.2));
      mg.addColorStop(0, `rgba(255, ${Math.round(248 - b * 6)}, ${Math.round(255 - b * 45)}, ${m.alpha.toFixed(3)})`);
      mg.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = mg;
      ctx.beginPath();
      ctx.arc(mx, my, safeRadius(m.size * 3.2), 0, Math.PI * 2);
      ctx.fill();
    }

    // Layer 4: Luminous Mid-Corona
    const midR = safeRadius(17 + b * 12 + breath * 1.8);
    const g2 = ctx.createRadialGradient(cx, cy, 0, cx, cy, midR);
    g2.addColorStop(0, `rgba(255, 253, ${Math.round(255 - b * 22)}, ${(0.72 + b * 0.26).toFixed(3)})`);
    g2.addColorStop(0.5, `rgba(${Math.round(215 + b * 36)}, ${Math.round(224 - b * 4)}, ${Math.round(250 - b * 88)}, ${(0.34 + b * 0.32).toFixed(3)})`);
    g2.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g2;
    ctx.beginPath();
    ctx.arc(cx, cy, midR, 0, Math.PI * 2);
    ctx.fill();

    // Layer 5: Incandescent Pearl Core Sphere
    const coreR = safeRadius(5.8 + b * 3.4 + breath * 0.55);
    const g3 = ctx.createRadialGradient(cx, cy, 0, cx, cy, coreR);
    g3.addColorStop(0, '#ffffff');
    g3.addColorStop(0.65, b > 0.5 ? '#fff6de' : '#eaf1ff');
    g3.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = g3;
    ctx.beginPath();
    ctx.arc(cx, cy, coreR, 0, Math.PI * 2);
    ctx.fill();
  }
}

/* --------------------------------------------------------------------------
   6. DUAL-ENGINE PICTURE-IN-PICTURE MANAGER
   -------------------------------------------------------------------------- */

class PiPManager {
  constructor(canvas, videoEl, renderer, callbacks) {
    this.canvas = canvas;
    this.videoEl = videoEl;
    this.renderer = renderer;
    this.cb = callbacks; // { onStateChange, onToggleLit, isLit, getStatusLabel }
    this.pipWindow = null;
    this.pipStatusEl = null;
    this.active = false;
    this.stream = null;

    this.videoEl.addEventListener('leavepictureinpicture', () => {
      this._cleanupVideoPiP();
      this.active = false;
      this.cb.onStateChange(false);
    });
  }

  async toggle() {
    if (this.active) {
      await this.close();
      return;
    }

    // Engine 1: Document Picture-in-Picture (interactive floating window in Chromium)
    if (window.documentPictureInPicture && typeof window.documentPictureInPicture.requestWindow === 'function') {
      try {
        await this._openDocumentPiP();
        return;
      } catch (err) {
        console.warn('[Quiet Sky PiP] Document PiP unavailable, trying Video PiP:', err);
      }
    }

    // Engine 2: Universal Canvas-to-Video PiP fallback
    if (document.pictureInPictureEnabled && typeof this.canvas.captureStream === 'function') {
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
      height: 240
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
        background: rgba(8, 12, 28, 0.72);
        border: 1px solid rgba(196, 214, 255, 0.16);
        font-size: 11px; color: rgba(237, 242, 255, 0.85);
        backdrop-filter: blur(8px);
        pointer-events: none;
      }
    `;
    doc.head.appendChild(style);

    const mirror = doc.createElement('canvas');
    mirror.width = 680;
    mirror.height = 480;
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

    this.renderer.setPipMirror(mirror);
    this.active = true;
    this.cb.onStateChange(true);

    pipWin.addEventListener('pagehide', () => {
      this.renderer.setPipMirror(null);
      this.pipWindow = null;
      this.pipStatusEl = null;
      this.active = false;
      this.cb.onStateChange(false);
    });
  }

  async _openVideoPiP() {
    this.stream = this.canvas.captureStream(30);
    this.videoEl.srcObject = this.stream;
    await this.videoEl.play();
    await this.videoEl.requestPictureInPicture();
    this.active = true;
    this.cb.onStateChange(true);
  }

  _cleanupVideoPiP() {
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    this.videoEl.srcObject = null;
  }

  _composeBadgeText() {
    const state = this.cb.isLit() ? 'Star Lit' : 'Resting';
    const src = this.cb.getStatusLabel();
    return `${state} · ${src}`;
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
      this.renderer.setPipMirror(null);
    }
    if (document.pictureInPictureElement) {
      try { await document.exitPictureInPicture(); } catch (_) {}
    }
    this._cleanupVideoPiP();
    this.active = false;
    this.cb.onStateChange(false);
  }
}

/* --------------------------------------------------------------------------
   7. OBSERVATORY LOG & ANALYTICS VIEW
   -------------------------------------------------------------------------- */

class AnalyticsView {
  constructor(store, onToast) {
    this.store = store;
    this.onToast = onToast;
    this.view = 'daily'; // daily | weekly | monthly | yearly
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

    // Manual session entry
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
      if (endMs <= startMs) {
        // Handle midnight crossing (e.g. 23:00 -> 01:00)
        endMs += 24 * 3600000;
      }
      const added = this.store.addManualSession(startMs, endMs);
      if (added) {
        this.onToast(`Logged ${formatDuration(endMs - startMs)} session`);
        this.render();
      } else {
        this.onToast('Please enter a valid duration under 24 hours.');
      }
    });

    // Export / Import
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

    // 24-hour distribution bar chart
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

    // Session log list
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

    // 365-day Starlight Heatmap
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
   8. APPLICATION BOOTSTRAP, UI WIRING & PWA SERVICE WORKER REGISTRATION
   -------------------------------------------------------------------------- */

function initApp() {
  const settings = loadSettings();
  const store = new SessionStore();
  const sound = new SoundscapeEngine(settings);

  const canvas = document.getElementById('sky-canvas');
  const pipVideo = document.getElementById('pip-video');

  const sourcePill = document.getElementById('source-pill');
  const sourceDot = document.getElementById('source-dot');
  const sourceText = document.getElementById('source-text');
  const sourcePopover = document.getElementById('source-popover');
  const sourcePopoverList = document.getElementById('source-popover-list');
  const settingsSourceList = document.getElementById('settings-source-list');
  const customUrlPanel = document.getElementById('custom-url-panel');
  const customUrlInput = document.getElementById('custom-url-input');
  const customKeyInput = document.getElementById('custom-key-input');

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
    } catch (_) {
      /* ignore wake lock denial */
    }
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
    showFilaments: settings.showFilaments
  });

  const analytics = new AnalyticsView(store, showToast);

  const presence = new PresenceEngine({
    onSlew: (meta) => {
      renderer.triggerSlew(meta);
    },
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
    getStarCount: () => renderer.getActiveStarCount()
  });

  presence.configureCustom(settings.customUrl, settings.customKey);

  const pipManager = new PiPManager(canvas, pipVideo, renderer, {
    onStateChange: (active) => {
      btnPip.classList.toggle('active', active);
      btnPip.setAttribute('aria-pressed', String(active));
    },
    onToggleLit: () => toggleLit(),
    isLit: () => isLit,
    getStatusLabel: () => lastStatusLabel,
    onNotice: (msg) => showToast(msg)
  });

  function toggleLit() {
    isLit = !isLit;
    renderer.setLit(isLit);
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
    if (isLit) {
      updateElapsedIndicator();
      if (!logModal.classList.contains('hidden')) {
        analytics.render();
      }
    }
  }, 15000);

  /* -- Source Picker Rendering (Popover + Settings Drawer) -- */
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

  /* -- Drawer & Modal Open/Close -- */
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
  }

  function closeLog() {
    logBackdrop.classList.add('hidden');
    logModal.classList.add('hidden');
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

  // Click directly on central Anchor Star to light / rest
  canvas.addEventListener('click', (e) => {
    closeSourcePopover();
    if (renderer.isPointOnAnchor(e.clientX, e.clientY)) {
      toggleLit();
    }
  });

  canvas.addEventListener('mousemove', (e) => {
    resetIdleFade();
    canvas.style.cursor = renderer.isPointOnAnchor(e.clientX, e.clientY) ? 'pointer' : 'default';
  });

  window.addEventListener('touchstart', resetIdleFade, { passive: true });
  window.addEventListener('resize', () => renderer.resize());
  document.addEventListener('click', (e) => {
    if (!sourcePopover.contains(e.target) && !sourcePill.contains(e.target)) {
      closeSourcePopover();
    }
  });

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && isLit) {
      requestWakeLock();
    }
  });

  // Keyboard shortcuts
  window.addEventListener('keydown', (e) => {
    const tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    if (e.code === 'Escape') {
      closeSourcePopover();
      closeSettings();
      closeLog();
      return;
    }

    // Don't fire global shortcuts while modal/drawer is open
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

  /* -- Proper PWA Registration & Install Prompt -- */
  const btnInstallHud = document.getElementById('btn-install-hud');
  const btnInstallDrawer = document.getElementById('btn-install-drawer');
  const pwaStatusText = document.getElementById('pwa-status-text');

  const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  if (isStandalone) {
    pwaStatusText.textContent = 'Running as an installed Quiet Sky app.';
  } else if (window.location.protocol === 'file:') {
    pwaStatusText.textContent = 'Serve over HTTPS or http://localhost to enable offline caching and PWA installation.';
  } else {
    pwaStatusText.textContent = 'Ready to install from your browser menu (or click Install when prompted).';
  }

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    btnInstallHud.classList.remove('hidden');
    btnInstallDrawer.classList.remove('hidden');
    pwaStatusText.textContent = 'Quiet Sky can be installed as a standalone desktop or mobile app.';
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
    showToast('Quiet Sky installed');
  });

  if ('serviceWorker' in navigator && (window.location.protocol === 'https:' || window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch((err) => {
        console.warn('[Quiet Sky SW]', err);
      });
    });
  }

  // Initial state setup
  renderSourceLists();
  syncSliders();
  syncSoundUI(false); // Browser autoplay rules require user gesture before audio starts
  presence.switchSource(settings.source);

  if (window.location.hash === '#log') {
    openLog();
  }
}

document.addEventListener('DOMContentLoaded', initApp);
