(() => {
'use strict';

// Incrémenté à chaque modification du jeu !
const GAME_VERSION = 'v28.19';

/* ============================================================================
   1. MATH UTILITIES (Vec3 & Mat4)
============================================================================ */
const DEG2RAD = Math.PI / 180;
function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
function lerp(a, b, t) { return a + (b - a) * t; }
function rand(a, b) { return a + Math.random() * (b - a); }
function randInt(a, b) { return Math.floor(rand(a, b + 1)); }
function normAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}
function dist2D(ax, az, bx, bz) { return Math.hypot(bx - ax, bz - az); }
function dist3D(ax, ay, az, bx, by, bz) { return Math.hypot(bx - ax, by - ay, bz - az); }

function mat4Create() {
  const m = new Float32Array(16);
  m[0] = m[5] = m[10] = m[15] = 1;
  return m;
}
function mat4Identity(m) {
  m.fill(0); m[0] = m[5] = m[10] = m[15] = 1; return m;
}
function mat4Perspective(out, fovY, aspect, near, far) {
  const f = 1.0 / Math.tan(fovY * 0.5);
  const nf = 1 / (near - far);
  out.fill(0);
  out[0] = f / aspect;
  out[5] = f;
  out[10] = (far + near) * nf;
  out[11] = -1;
  out[14] = (2 * far * near) * nf;
  return out;
}
function mat4Ortho(out, left, right, bottom, top, near, far) {
  const lr = 1 / (left - right), bt = 1 / (bottom - top), nf = 1 / (near - far);
  out.fill(0);
  out[0] = -2 * lr;
  out[5] = -2 * bt;
  out[10] = 2 * nf;
  out[12] = (left + right) * lr;
  out[13] = (top + bottom) * bt;
  out[14] = (far + near) * nf;
  out[15] = 1;
  return out;
}
function mat4LookAt(out, ex, ey, ez, cx, cy, cz, ux, uy, uz) {
  let zx = ex - cx, zy = ey - cy, zz = ez - cz;
  let len = Math.hypot(zx, zy, zz) || 1;
  zx /= len; zy /= len; zz /= len;
  let xx = uy * zz - uz * zy, xy = uz * zx - ux * zz, xz = ux * zy - uy * zx;
  len = Math.hypot(xx, xy, xz) || 1;
  xx /= len; xy /= len; xz /= len;
  const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
  out[0] = xx; out[1] = yx; out[2] = zx; out[3] = 0;
  out[4] = xy; out[5] = yy; out[6] = zy; out[7] = 0;
  out[8] = xz; out[9] = yz; out[10] = zz; out[11] = 0;
  out[12] = -(xx * ex + xy * ey + xz * ez);
  out[13] = -(yx * ex + yy * ey + yz * ez);
  out[14] = -(zx * ex + zy * ey + zz * ez);
  out[15] = 1;
  return out;
}
function mat4Mul(out, a, b) {
  const o = out === a || out === b ? new Float32Array(16) : out;
  for (let c = 0; c < 4; c++) {
    const b0 = b[c * 4], b1 = b[c * 4 + 1], b2 = b[c * 4 + 2], b3 = b[c * 4 + 3];
    o[c * 4]     = a[0] * b0 + a[4] * b1 + a[8]  * b2 + a[12] * b3;
    o[c * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9]  * b2 + a[13] * b3;
    o[c * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
    o[c * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
  }
  if (o !== out) out.set(o);
  return out;
}
function mat4TRS(out, tx, ty, tz, rx, ry, rz, sx, sy, sz) {
  const cx = Math.cos(rx), sxr = Math.sin(rx);
  const cy = Math.cos(ry), syr = Math.sin(ry);
  const cz = Math.cos(rz), szr = Math.sin(rz);
  // R = Ry * Rx * Rz
  const r00 = cy * cz + syr * sxr * szr;
  const r01 = -cy * szr + syr * sxr * cz;
  const r02 = syr * cx;
  const r10 = cx * szr;
  const r11 = cx * cz;
  const r12 = -sxr;
  const r20 = -syr * cz + cy * sxr * szr;
  const r21 = syr * szr + cy * sxr * cz;
  const r22 = cy * cx;
  out[0] = r00 * sx; out[1] = r10 * sx; out[2] = r20 * sx; out[3] = 0;
  out[4] = r01 * sy; out[5] = r11 * sy; out[6] = r21 * sy; out[7] = 0;
  out[8] = r02 * sz; out[9] = r12 * sz; out[10] = r22 * sz; out[11] = 0;
  out[12] = tx; out[13] = ty; out[14] = tz; out[15] = 1;
  return out;
}

/* ============================================================================
   2. WEB AUDIO SYNTHESIZER (Zero external audio files)
============================================================================ */
class SoundEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.noiseBuf = null;
    this.volume = 0.7;
  }
  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    const comp = this.ctx.createDynamicsCompressor();
    comp.threshold.value = -12;
    comp.ratio.value = 6;
    this.master = this.ctx.createGain();
    this.master.gain.value = this.volume;
    comp.connect(this.master);
    this.master.connect(this.ctx.destination);
    this.dest = comp;

    // Pre-generate 2s white noise buffer
    const sr = this.ctx.sampleRate;
    this.noiseBuf = this.ctx.createBuffer(1, sr * 2, sr);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  setVolume(v) {
    this.volume = clamp(v, 0, 1);
    if (this.master) this.master.gain.value = this.volume;
  }
  attenuate(dist) {
    if (dist <= 2) return 1;
    return clamp(1 / (1 + dist * 0.055), 0.04, 1);
  }
  playGunshot(weaponId, dist = 0, silenced = false) {
    if (!this.ctx || !this.noiseBuf) return;
    const gScale = this.attenuate(dist) * (silenced ? 0.48 : 1.0);
    if (gScale < 0.04) return;
    const now = this.ctx.currentTime;

    const cfg = silenced ? { dur: 0.09, freq: 2450, q: 1.4, punch: 230, gain: 0.36 } : ({
      ak47:   { dur: 0.22, freq: 920,  q: 0.7, punch: 115, gain: 0.56 },
      m4a1:   { dur: 0.17, freq: 1450, q: 0.9, punch: 155, gain: 0.44 },
      famas:  { dur: 0.14, freq: 1620, q: 0.9, punch: 168, gain: 0.42 },
      galil:  { dur: 0.19, freq: 1080, q: 0.8, punch: 128, gain: 0.49 },
      aug:    { dur: 0.17, freq: 1320, q: 0.85,punch: 140, gain: 0.47 },
      sg552:  { dur: 0.19, freq: 1050, q: 0.75,punch: 125, gain: 0.50 },
      awp:    { dur: 0.50, freq: 500,  q: 0.5, punch: 66,  gain: 0.88 },
      scout:  { dur: 0.30, freq: 860,  q: 0.7, punch: 95,  gain: 0.62 },
      m3:     { dur: 0.34, freq: 620,  q: 0.5, punch: 72,  gain: 0.78 },
      xm1014: { dur: 0.27, freq: 720,  q: 0.6, punch: 84,  gain: 0.68 },
      m249:   { dur: 0.20, freq: 840,  q: 0.65,punch: 102, gain: 0.62 },
      deagle: { dur: 0.28, freq: 1100, q: 0.8, punch: 95,  gain: 0.65 },
      elites: { dur: 0.13, freq: 1740, q: 1.0, punch: 168, gain: 0.36 },
      mp5:    { dur: 0.12, freq: 1800, q: 1.0, punch: 170, gain: 0.36 },
      ump45:  { dur: 0.15, freq: 1250, q: 0.85,punch: 138, gain: 0.42 },
      p90:    { dur: 0.11, freq: 2100, q: 1.1, punch: 195, gain: 0.34 },
      usp:    { dur: 0.14, freq: 1600, q: 1.0, punch: 160, gain: 0.38 },
      glock:  { dur: 0.13, freq: 1900, q: 0.9, punch: 185, gain: 0.35 },
    }[weaponId] || { dur: 0.18, freq: 1200, q: 0.8, punch: 130, gain: 0.45 });

    // Noise burst
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(cfg.freq * (dist > 15 ? 0.65 : 1), now);
    filt.frequency.exponentialRampToValueAtTime(silenced ? 750 : 220, now + cfg.dur);
    filt.Q.value = cfg.q;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(cfg.gain * gScale, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + cfg.dur);
    src.connect(filt); filt.connect(ng); ng.connect(this.dest);
    src.start(now, Math.random() * 0.5, cfg.dur + 0.02);

    // Low thump oscillator
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(cfg.punch, now);
    osc.frequency.exponentialRampToValueAtTime(silenced ? 70 : 32, now + Math.min(0.16, cfg.dur));
    const og = this.ctx.createGain();
    og.gain.setValueAtTime(cfg.gain * (silenced ? 0.4 : 0.85) * gScale, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + Math.min(0.18, cfg.dur));
    osc.connect(og); og.connect(this.dest);
    osc.start(now); osc.stop(now + cfg.dur);
  }
  playSilencerToggle() {
    this.playBeep(720, 0.05, 0);
    setTimeout(() => this.playBeep(520, 0.06, 0), 75);
  }
  playStreak(n) {
    if (!this.ctx) return;
    const base = [523, 659, 784, 1046];
    const cnt = Math.min(n, 4);
    for (let i = 0; i < cnt; i++) {
      setTimeout(() => this.playBeep(base[i], 0.11, 0), i * 70);
    }
  }
  playKnife(heavy = false) {
    if (!this.ctx || !this.noiseBuf) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'highpass'; f.frequency.setValueAtTime(heavy ? 1200 : 1850, now);
    f.frequency.exponentialRampToValueAtTime(heavy ? 320 : 520, now + (heavy ? 0.19 : 0.13));
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(heavy ? 0.30 : 0.21, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.20 : 0.14));
    src.connect(f); f.connect(g); g.connect(this.dest);
    src.start(now, 0, 0.22);
  }
  playKnifeDraw(style = 'classic') {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const click = (t, freq, dur = 0.035, gain = 0.14) => {
      const o = this.ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.setValueAtTime(freq, now + t);
      o.frequency.exponentialRampToValueAtTime(freq * 0.45, now + t + dur);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(gain, now + t);
      g.gain.exponentialRampToValueAtTime(0.001, now + t + dur + 0.01);
      o.connect(g); g.connect(this.dest);
      o.start(now + t); o.stop(now + t + dur + 0.02);
    };
    if (style === 'butterfly') {
      // Iconic Balisong clack-clack-shing!
      click(0.00, 1950, 0.03, 0.13);
      click(0.075, 2450, 0.03, 0.14);
      click(0.155, 3100, 0.07, 0.15);
    } else if (style === 'karambit') {
      // High-pitched metallic Karambit ring spin
      click(0.00, 3400, 0.08, 0.13);
      click(0.09, 2650, 0.06, 0.11);
    } else {
      click(0.00, 2200, 0.07, 0.12);
    }
  }
  playBoltAction() {
    if (!this.ctx) return;
    setTimeout(() => this.playBeep(820, 0.04, 0), 220);
    setTimeout(() => this.playBeep(1180, 0.045, 0), 340);
    setTimeout(() => this.playBeep(680, 0.04, 0), 460);
  }
  playPumpAction() {
    if (!this.ctx) return;
    setTimeout(() => this.playBeep(520, 0.045, 0), 175);
    setTimeout(() => this.playBeep(760, 0.05, 0), 295);
  }
  playKillConfirm(isHS = false) {
    if (!this.ctx) return;
    this.playBeep(isHS ? 1680 : 1120, 0.055, 0);
    if (isHS) setTimeout(() => this.playBeep(2340, 0.075, 0), 45);
  }
  playZombieRoar() {
    if (!this.ctx || !this.noiseBuf) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(145, now);
    osc.frequency.exponentialRampToValueAtTime(58, now + 0.55);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.32, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.62);
    osc.connect(g); g.connect(this.dest);
    osc.start(now); osc.stop(now + 0.65);
  }
  speakAnnounce(text) {
    if (!game.voiceAnnouncer || game.muted || game.bossMode) return;
    try {
      if (typeof speechSynthesis === 'undefined') return;
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'en-US'; u.rate = 1.08; u.pitch = 0.85; u.volume = clamp(SFX.volume * 0.85, 0, 1);
      speechSynthesis.speak(u);
    } catch (_) {}
  }
  playHit(isHeadshot, helmeted = false) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = isHeadshot ? (helmeted ? 'triangle' : 'square') : 'sine';
    osc.frequency.setValueAtTime(isHeadshot ? (helmeted ? 2150 : 1480) : 320, now);
    osc.frequency.exponentialRampToValueAtTime(isHeadshot ? (helmeted ? 980 : 720) : 120, now + (isHeadshot ? 0.13 : 0.07));
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(isHeadshot ? 0.32 : 0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + (isHeadshot ? 0.14 : 0.08));
    osc.connect(g); g.connect(this.dest);
    osc.start(now); osc.stop(now + 0.15);
    if (isHeadshot && helmeted) {
      // Classic CS:Source metallic helmet "DINK!" overtone
      const dink = this.ctx.createOscillator();
      dink.type = 'sine';
      dink.frequency.setValueAtTime(3180, now);
      dink.frequency.exponentialRampToValueAtTime(2400, now + 0.09);
      const dg = this.ctx.createGain();
      dg.gain.setValueAtTime(0.22, now);
      dg.gain.exponentialRampToValueAtTime(0.001, now + 0.10);
      dink.connect(dg); dg.connect(this.dest);
      dink.start(now); dink.stop(now + 0.11);
    }
  }
  playUIClick() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(980, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.025);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.09, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.028);
    osc.connect(g); g.connect(this.dest);
    osc.start(now); osc.stop(now + 0.03);
  }
  playEmptyClick() {
    if (!this.ctx) return;
    this.playBeep(1450, 0.025, 0);
  }
  playPickup() {
    if (!this.ctx) return;
    this.playBeep(640, 0.04, 0);
    setTimeout(() => this.playBeep(920, 0.045, 0), 45);
  }
  playSpray() {
    if (!this.ctx || !this.noiseBuf) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass'; f.frequency.value = 3400; f.Q.value = 1.4;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
    src.connect(f); f.connect(g); g.connect(this.dest);
    src.start(now, Math.random() * 0.5, 0.35);
  }
  playRadioChime() {
    if (!this.ctx) return;
    this.playBeep(1780, 0.035, 0);
    setTimeout(() => this.playBeep(1320, 0.04, 0), 42);
  }
  playLevelUp() {
    if (!this.ctx) return;
    [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => this.playBeep(f, 0.09, 0), i * 55));
  }
  playReload() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    [0, 0.35, 0.72].forEach((dt, idx) => {
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(idx === 2 ? 780 : 480, now + dt);
      osc.frequency.exponentialRampToValueAtTime(190, now + dt + 0.05);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.14, now + dt);
      g.gain.exponentialRampToValueAtTime(0.001, now + dt + 0.06);
      osc.connect(g); g.connect(this.dest);
      osc.start(now + dt); osc.stop(now + dt + 0.07);
    });
  }
  playFootstep(dist = 0, surfaceTex = 0) {
    if (!this.ctx || !this.noiseBuf) return;
    const s = this.attenuate(dist) * 0.13;
    if (s < 0.015) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();

    if (surfaceTex === TEX_IDS.WATER_SURFACE) {
      f.type = 'bandpass'; f.frequency.setValueAtTime(1450, now);
      f.frequency.exponentialRampToValueAtTime(420, now + 0.13); f.Q.value = 1.2;
      g.gain.setValueAtTime(s * 1.4, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      src.connect(f); f.connect(g); g.connect(this.dest);
      src.start(now, Math.random(), 0.16);
    } else if (surfaceTex === TEX_IDS.SNOW_GROUND || surfaceTex === TEX_IDS.ICE_WALL) {
      f.type = 'bandpass'; f.frequency.value = 2300 + Math.random() * 500; f.Q.value = 1.1;
      g.gain.setValueAtTime(s * 1.15, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
      src.connect(f); f.connect(g); g.connect(this.dest);
      src.start(now, Math.random(), 0.10);
    } else if (surfaceTex === TEX_IDS.WOOD_BRIDGE || surfaceTex === TEX_IDS.WOOD_CRATE) {
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle'; osc.frequency.setValueAtTime(175 + Math.random() * 30, now);
      osc.frequency.exponentialRampToValueAtTime(75, now + 0.06);
      const og = this.ctx.createGain();
      og.gain.setValueAtTime(s * 1.35, now); og.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
      osc.connect(og); og.connect(this.dest);
      osc.start(now); osc.stop(now + 0.07);
    } else if (surfaceTex >= TEX_IDS.LEGO_YELLOW && surfaceTex <= TEX_IDS.LEGO_GREEN) {
      f.type = 'bandpass'; f.frequency.value = 1250 + Math.random() * 250; f.Q.value = 2.2;
      g.gain.setValueAtTime(s * 1.1, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
      src.connect(f); f.connect(g); g.connect(this.dest);
      src.start(now, Math.random(), 0.055);
    } else {
      f.type = 'lowpass'; f.frequency.value = 520 + Math.random() * 240;
      g.gain.setValueAtTime(s, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
      src.connect(f); f.connect(g); g.connect(this.dest);
      src.start(now, Math.random(), 0.08);
    }
  }
  playBeep(freq = 2600, dur = 0.07, dist = 0) {
    if (!this.ctx) return;
    const s = this.attenuate(dist) * 0.25;
    if (s < 0.02) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine'; osc.frequency.value = freq;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(s, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(g); g.connect(this.dest);
    osc.start(now); osc.stop(now + dur + 0.01);
  }
  playExplosion(dist = 0) {
    if (!this.ctx || !this.noiseBuf) return;
    const s = this.attenuate(dist * 0.45);
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.setValueAtTime(600, now);
    f.frequency.exponentialRampToValueAtTime(60, now + 0.9);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.9 * s, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 1.0);
    src.connect(f); f.connect(g); g.connect(this.dest);
    src.start(now, 0, 1.05);
    const osc = this.ctx.createOscillator();
    osc.type = 'sine'; osc.frequency.setValueAtTime(95, now);
    osc.frequency.exponentialRampToValueAtTime(22, now + 0.7);
    const og = this.ctx.createGain();
    og.gain.setValueAtTime(0.7 * s, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.75);
    osc.connect(og); og.connect(this.dest);
    osc.start(now); osc.stop(now + 0.8);
  }
  playFlashRing() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine'; osc.frequency.value = 3400;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 1.8);
    osc.connect(g); g.connect(this.dest);
    osc.start(now); osc.stop(now + 1.85);
  }
  playSmokeHiss(dist = 0) {
    if (!this.ctx || !this.noiseBuf) return;
    const s = this.attenuate(dist) * 0.2;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'highpass'; f.frequency.value = 1800;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.01, now);
    g.gain.linearRampToValueAtTime(s, now + 0.15);
    g.gain.exponentialRampToValueAtTime(0.001, now + 1.2);
    src.connect(f); f.connect(g); g.connect(this.dest);
    src.start(now, 0, 1.25);
  }
  playFireCrackle(dist = 0) {
    if (!this.ctx || !this.noiseBuf) return;
    const s = this.attenuate(dist) * 0.42;
    if (s < 0.01) return;
    const now = this.ctx.currentTime;
    // Glass shatter + rushing flame roar
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass'; f.frequency.setValueAtTime(900, now);
    f.frequency.exponentialRampToValueAtTime(280, now + 0.9);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(s, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.95);
    src.connect(f); f.connect(g); g.connect(this.dest);
    src.start(now, 0, 1.0);
    // High glass clink
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle'; osc.frequency.setValueAtTime(3200, now);
    osc.frequency.exponentialRampToValueAtTime(1100, now + 0.12);
    const og = this.ctx.createGain();
    og.gain.setValueAtTime(s * 0.45, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(og); og.connect(this.dest);
    osc.start(now); osc.stop(now + 0.15);
  }
  playSteamExtinguish(dist = 0) {
    if (!this.ctx || !this.noiseBuf) return;
    const s = this.attenuate(dist) * 0.34;
    if (s < 0.01) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'highpass'; f.frequency.setValueAtTime(2400, now);
    f.frequency.exponentialRampToValueAtTime(900, now + 0.85);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(s, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.9);
    src.connect(f); f.connect(g); g.connect(this.dest);
    src.start(now, 0, 0.95);
  }
  playPing3D(isEnemy = false) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(isEnemy ? 980 : 1240, now);
    osc.frequency.setValueAtTime(isEnemy ? 1480 : 1680, now + 0.065);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(g); g.connect(this.dest);
    osc.start(now); osc.stop(now + 0.24);
  }
  playAchievement() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.075);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now + idx * 0.075);
      g.gain.linearRampToValueAtTime(0.16, now + idx * 0.075 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.075 + 0.32);
      osc.connect(g); g.connect(this.dest);
      osc.start(now + idx * 0.075);
      osc.stop(now + idx * 0.075 + 0.35);
    });
  }
  playPinPull() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1650, now);
    osc.frequency.exponentialRampToValueAtTime(620, now + 0.045);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.16, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    osc.connect(g); g.connect(this.dest);
    osc.start(now); osc.stop(now + 0.06);
  }
  playThrow(shortLob = false) {
    if (!this.ctx || !this.noiseBuf) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(shortLob ? 650 : 1200, now);
    f.frequency.exponentialRampToValueAtTime(280, now + 0.14);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(shortLob ? 0.12 : 0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    src.connect(f); f.connect(g); g.connect(this.dest);
    src.start(now, 0, 0.17);
  }
  playGrenadeBounce(dist = 0) {
    if (!this.ctx) return;
    const s = this.attenuate(dist) * 0.20;
    if (s < 0.015) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(920 + Math.random() * 240, now);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.045);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(s, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.connect(g); g.connect(this.dest);
    osc.start(now); osc.stop(now + 0.055);
  }
  playBuy() { this.playBeep(1100, 0.05, 0); setTimeout(() => this.playBeep(1560, 0.07, 0), 55); }
  playRoundStinger(win) {
    if (!this.ctx) return;
    const notes = win ? [440, 554, 659, 880] : [392, 349, 311, 261];
    notes.forEach((n, i) => {
      setTimeout(() => this.playBeep(n, 0.14, 0), i * 95);
    });
  }
}
const SFX = new SoundEngine();

/* ============================================================================
   3. WEAPONS & ECONOMY DEFINITIONS (Full Authentic CS:Source Arsenal)
============================================================================ */
const WEAPONS = {
  // Pistols (Cat 1)
  glock:  { id:'glock',  name:'9x19mm Sidearm (Glock)', short:'Glock-18',     slot:2, cost:400,  cat:1, team:'T',    mag:20, res:120, rpm:420, dmg:25, hs:3.9, pen:0.50, auto:false, spread:0.015, recoil:0.018, reload:1.6, speed:6.4, killReward:300, canBurst:true,  desc:'Grand chargeur • Clic D: Rafale x3' },
  usp:    { id:'usp',    name:'KM .45 Tactical (USP)',  short:'USP .45',      slot:2, cost:500,  cat:1, team:'CT',   mag:12, res:100, rpm:360, dmg:33, hs:3.9, pen:0.55, auto:false, spread:0.011, recoil:0.022, reload:1.7, speed:6.4, killReward:300, canSilence:true,desc:'Ultra précis • Clic D: Silencieux' },
  deagle: { id:'deagle', name:'Night Hawk .50C (Deagle)',short:'Deagle',      slot:2, cost:650,  cat:1, team:'BOTH', mag:7,  res:35,  rpm:215, dmg:59, hs:4.0, pen:0.93, auto:false, spread:0.011, recoil:0.054, reload:1.9, speed:6.2, killReward:300, desc:'One-tap tête légendaire à toute distance' },
  elites: { id:'elites', name:'.40 Dual Elites',        short:'Dual Elites',  slot:2, cost:800,  cat:1, team:'T',    mag:30, res:120, rpm:520, dmg:28, hs:3.7, pen:0.54, auto:false, spread:0.018, recoil:0.020, reload:2.5, speed:6.3, killReward:300, desc:'Double Beretta 30 balles, cadence rapide' },

  // Shotguns (Cat 2)
  m3:     { id:'m3',     name:'Leone 12 Gauge (M3)',    short:'M3 Super 90',  slot:1, cost:1700, cat:2, team:'BOTH', mag:8,  res:32,  rpm:74,  dmg:22, hs:2.4, pen:0.62, auto:false, spread:0.068, recoil:0.080, reload:2.5, speed:6.0, killReward:900, pellets:8, desc:'Fusil à pompe (8 plombs, $900/kill)' },
  xm1014: { id:'xm1014', name:'Leone YG1265 (XM1014)',  short:'XM1014',       slot:1, cost:3000, cat:2, team:'BOTH', mag:7,  res:32,  rpm:190, dmg:17, hs:2.3, pen:0.60, auto:true,  spread:0.074, recoil:0.064, reload:2.6, speed:5.9, killReward:900, pellets:7, desc:'Pompe automatique dévastateur en tunnel ($900/kill)' },

  // SMGs (Cat 3)
  mp5:    { id:'mp5',    name:'KM Sub-Machine (MP5)',   short:'MP5 Navy',     slot:1, cost:1500, cat:3, team:'BOTH', mag:30, res:120, rpm:750, dmg:26, hs:3.5, pen:0.58, auto:true,  spread:0.020, recoil:0.016, reload:2.1, speed:6.2, killReward:600, desc:'Classique CS:S, mobile et stable ($600/kill)' },
  ump45:  { id:'ump45',  name:'KM UMP45',               short:'UMP-45',       slot:1, cost:1700, cat:3, team:'BOTH', mag:25, res:100, rpm:600, dmg:32, hs:3.6, pen:0.66, auto:true,  spread:0.017, recoil:0.021, reload:2.3, speed:6.1, killReward:600, desc:'Forts dégâts de près, $600/kill' },
  p90:    { id:'p90',    name:'ES C90 (P90)',           short:'P90',          slot:1, cost:2350, cat:3, team:'BOTH', mag:50, res:100, rpm:840, dmg:24, hs:3.5, pen:0.70, auto:true,  spread:0.023, recoil:0.015, reload:2.4, speed:6.1, killReward:300, desc:'50 balles haute cadence — roi du Rush B' },

  // Rifles (Cat 4)
  galil:  { id:'galil',  name:'IDF Defender (Galil)',   short:'Galil',        slot:1, cost:2000, cat:4, team:'T',    mag:35, res:90,  rpm:640, dmg:30, hs:3.8, pen:0.75, auto:true,  spread:0.013, recoil:0.026, reload:2.4, speed:5.8, killReward:300, desc:'35 balles, fusil économique Terroriste' },
  famas:  { id:'famas',  name:'Clarion 5.56 (FAMAS)',   short:'FAMAS',        slot:1, cost:2250, cat:4, team:'CT',   mag:25, res:90,  rpm:710, dmg:30, hs:3.6, pen:0.72, auto:true,  spread:0.011, recoil:0.022, reload:2.3, speed:5.9, killReward:300, desc:'Fusil CT éco, haute cadence et précis' },
  ak47:   { id:'ak47',   name:'CV-47 (AK-47)',          short:'AK-47',        slot:1, cost:2500, cat:4, team:'T',    mag:30, res:90,  rpm:600, dmg:36, hs:4.0, pen:0.79, auto:true,  spread:0.010, recoil:0.031, reload:2.3, speed:5.7, killReward:300, desc:'1 balle tête même casqué — icône CS:Source' },
  m4a1:   { id:'m4a1',   name:'Maverick M4A1 Carbine',  short:'M4A1',         slot:1, cost:3100, cat:4, team:'CT',   mag:30, res:90,  rpm:666, dmg:33, hs:3.6, pen:0.71, auto:true,  spread:0.008, recoil:0.023, reload:2.2, speed:5.9, killReward:300, canSilence:true,desc:'Précision chirurgicale • Clic D: Silencieux' },
  scout:  { id:'scout',  name:'Schmidt Scout',          short:'Scout',        slot:1, cost:2750, cat:4, team:'BOTH', mag:10, res:90,  rpm:56,  dmg:75, hs:4.0, pen:0.88, auto:false, spread:0.002, recoil:0.052, reload:2.4, speed:6.6, killReward:300, scope:true, desc:'Sniper ultra léger, précis en sautant !' },
  sg552:  { id:'sg552',  name:'Krieg 552 (SG 552)',     short:'SG 552',       slot:1, cost:3500, cat:4, team:'T',    mag:30, res:90,  rpm:640, dmg:34, hs:3.9, pen:0.84, auto:true,  spread:0.008, recoil:0.026, reload:2.5, speed:5.6, killReward:300, augZoom:true, desc:'Fusil T avec lunette tactique (Clic D)' },
  aug:    { id:'aug',    name:'Bullpup (AUG)',          short:'AUG',          slot:1, cost:3500, cat:4, team:'CT',   mag:30, res:90,  rpm:666, dmg:34, hs:3.7, pen:0.82, auto:true,  spread:0.008, recoil:0.024, reload:2.5, speed:5.6, killReward:300, augZoom:true, desc:'Fusil CT avec lunette tactique (Clic D)' },
  awp:    { id:'awp',    name:'Magnum Sniper (AWP)',    short:'AWP',          slot:1, cost:4750, cat:4, team:'BOTH', mag:10, res:30,  rpm:44,  dmg:115,hs:4.0, pen:0.98, auto:false, spread:0.002, recoil:0.090, reload:2.8, speed:5.2, killReward:100, scope:true, desc:'Double zoom, 1 tir létal poitrine/tête' },

  // Machine Guns (Cat 5)
  m249:   { id:'m249',   name:'M249 Para',              short:'M249',         slot:1, cost:5750, cat:5, team:'BOTH', mag:100,res:200, rpm:750, dmg:32, hs:3.6, pen:0.80, auto:true,  spread:0.026, recoil:0.032, reload:3.6, speed:5.1, killReward:300, desc:'Mitrailleuse lourde 100 balles !' },

  // Melee & Equipment (Cat 6)
  knife:  { id:'knife',  name:'Couteau',                short:'Couteau',      slot:3, cost:0,    cat:0, team:'BOTH', mag:0,  res:0,   rpm:115, dmg:44, hs:1.7, pen:0.85, auto:false, spread:0,     recoil:0,     reload:0,   speed:6.9, killReward:1500, melee:true, desc:'Clic G: Rapide • Clic D: Coup lourd (1-shot dos)' },
  he:     { id:'he',     name:'Grenade HE',             short:'HE',           slot:4, cost:300,  cat:6, team:'BOTH', mag:1,  res:0,   rpm:60,  dmg:90, hs:1,   pen:0.7,  auto:false, grenade:true, speed:6.5, desc:'Explose après 1.7s — gros dégâts de zone' },
  flash:  { id:'flash',  name:'Flashbang',              short:'Flash',        slot:4, cost:200,  cat:6, team:'BOTH', mag:1,  res:0,   rpm:60,  dmg:0,  hs:1,   pen:0,    auto:false, grenade:true, speed:6.5, desc:'Aveugle ennemis & bots (regarder ailleurs !)' },
  smoke:   { id:'smoke',   name:'Grenade Fumigène',       short:'Smoke',        slot:4, cost:300,  cat:6, team:'BOTH', mag:1,  res:0,   rpm:60,  dmg:0,  hs:1,   pen:0,    auto:false, grenade:true, speed:6.5, desc:'Écran de fumée 100% opaque (18s) • Éteint les Molotovs !' },
  molotov: { id:'molotov', name:'Cocktail Molotov',       short:'Molotov',      slot:4, cost:400,  cat:6, team:'BOTH', mag:1,  res:0,   rpm:60,  dmg:40, hs:1,   pen:1.0,  auto:false, grenade:true, speed:6.5, killReward:300, desc:'Zone de feu 7s (40 HP/s) • Éteint instantanément par une Smoke !' },
  c4:      { id:'c4',      name:'C4 Bombe',               short:'C4',           slot:5, cost:0,    cat:0, team:'T',    mag:1,  res:0,   rpm:30,  dmg:0,  hs:1,   pen:0,    auto:false, speed:6.5 },
};

const GUN_GAME_LADDER = [
  'glock', 'usp', 'elites', 'deagle',
  'm3', 'xm1014', 'mp5', 'ump45', 'p90',
  'galil', 'famas', 'ak47', 'm4a1', 'awp', 'knife'
];

const RADIO_MENUS = {
  Z: {
    title: 'Ordres Radio [W / Z]',
    items: [
      { key: '1', text: 'Cover Me!', fr: 'Couvrez-moi !', cmd: 'FOLLOW' },
      { key: '2', text: 'You Take the Point', fr: 'Prenez la tête !', cmd: 'PUSH' },
      { key: '3', text: 'Hold This Position', fr: 'Tenez cette position !', cmd: 'HOLD' },
      { key: '4', text: 'Regroup Team', fr: 'Regroupez-vous ici !', cmd: 'FOLLOW' },
      { key: '5', text: 'Follow Me', fr: 'Suivez-moi !', cmd: 'FOLLOW' },
    ]
  },
  X: {
    title: 'Tactiques Équipe [X]',
    items: [
      { key: '1', text: 'Go Go Go!', fr: 'Go Go Go ! À l\'attaque !', cmd: 'PUSH' },
      { key: '2', text: 'Team, Fall Back!', fr: 'Repli général !', cmd: 'FALLBACK' },
      { key: '3', text: 'Stick Together, Team', fr: 'Restez groupés !', cmd: 'FOLLOW' },
      { key: '4', text: 'Go Site A!', fr: 'Direction Site A !', cmd: 'GO_A' },
      { key: '5', text: 'Go Site B!', fr: 'Direction Site B !', cmd: 'GO_B' },
    ]
  },
  C: {
    title: 'Rapports Radio [C]',
    items: [
      { key: '1', text: 'Affirmative / Roger That', fr: 'Affirmatif !', cmd: null },
      { key: '2', text: 'Enemy Spotted!', fr: 'Ennemi repéré !', cmd: 'BACKUP' },
      { key: '3', text: 'Need Backup!', fr: 'Besoin de renforts !', cmd: 'BACKUP' },
      { key: '4', text: 'Sector Clear', fr: 'Secteur dégagé.', cmd: null },
      { key: '5', text: 'Negative', fr: 'Négatif.', cmd: null },
    ]
  }
};

/* ============================================================================
   4. CS:SOURCE MAPS (de_dust2, de_aztec, fy_iceworld, aim_map)
============================================================================ */
const TEX_IDS = {
  SAND_GROUND:    0,
  SAND_WALL:      1,
  SAND_ARCH:      2,
  WOOD_CRATE:     3,
  WOOD_DOOR:      4,
  TUNNEL_WALL:    5,
  TUNNEL_FLOOR:   6,
  METAL_BLUE:     7,
  SITE_A:         8,
  SITE_B:         9,
  RAMP_STEPS:     10,
  FLAT_WHITE:     11,
  ICE_WALL:       12,
  SNOW_GROUND:    13,
  AZTEC_STONE:    14,
  AZTEC_GROUND:   15,
  BRICK_WALL:     16,
  CONCRETE_FLOOR: 17,
  WOOD_BRIDGE:    18,
  WATER_SURFACE:  19,
  LEGO_YELLOW:    20,
  LEGO_RED:       21,
  LEGO_BLUE:      22,
  LEGO_GREEN:     23,
  INFERNO_PLASTER:24,
  COBBLESTONE:    25,
  CS2_TEAL:       26,
  CS2_CRATE_OLIVE:27,
  SPRAY_TARGET:   28,
  SPRAY_SKULL:    29,
  SPRAY_LAMBDA:   30,
  SPRAY_GG:       31,
  SPRAY_CROWN:    32,
  SPRAY_FLAME:    33,
  SPRAY_BOLT:     34,
  SPRAY_CUSTOM:   35,
};

const MAP_CATALOG = [
  { id: 'de_dust2',    name: 'de_dust2',    tag: 'CS2 DÉSERT', desc: 'Style CS2 : muret T-Spawn, Suicide, Pit creusé, Catwalk + X-Box, caisses olive & volets bleu-turq.', color: '#e2c588' },
  { id: 'de_mirage',   name: 'de_mirage',   tag: 'MAROC CS2',  desc: 'Palace A, Rampe, Tetris, Window Mid, Connector, Appartements B & Van !', color: '#e8b36b' },
  { id: 'de_inferno',  name: 'de_inferno',  tag: 'ITALIE',     desc: 'Village italien • Banana, Fontaine B, Balcon A & Mid', color: '#df8c62' },
  { id: 'de_aztec',    name: 'de_aztec',    tag: 'TEMPLE',     desc: 'Temple Maya • Pont suspendu, rivière, double portes & A/B', color: '#6b9467' },
  { id: 'fy_iceworld', name: 'fy_iceworld', tag: 'LAN CULTE',  desc: 'Arène glacée ultra rapide • 4 piliers de glace, action non-stop', color: '#7cc6e8' },
  { id: 'aim_map',     name: 'aim_map',     tag: '1V1 / AIM',  desc: 'Arène symétrique brique & caisses • Parfait pour duels & Gun Game', color: '#c47552' },
  { id: 'aim_botz',    name: 'aim_botz',    tag: 'WARM-UP',    desc: 'Stand d\'entraînement 360° • Podium central pour flicks AWP & spray AK', color: '#4fc3f7' },
  { id: 'awp_lego_2',  name: 'awp_lego_2',  tag: 'AWP CULTE',  desc: 'Arène Lego colorée • Tour centrale sniper & duels mythiques', color: '#f2c738' },
  { id: 'custom_forge',name: 'ma_map_forge',tag: '🛠️ FORGE',   desc: 'Votre carte 3D créée dans l\'Éditeur Forge (.json & synchro P2P auto !)', color: '#ff9c38' },
];

function buildDust2Map() {
  const boxes = [];  // {x1,y1,z1,x2,y2,z2,tex,tile,shade,solid}
  const ramps = [];  // {x1,z1,x2,z2,yLow,yHigh,dir,tex,shade} dir: 'N'(-z high),'S'(+z high),'E'(+x high),'W'(-x high)

  function addBox(x1, y1, z1, x2, y2, z2, tex, shade = 1.0, tile = 0.25, solid = true) {
    if (x1 > x2) [x1, x2] = [x2, x1];
    if (y1 > y2) [y1, y2] = [y2, y1];
    if (z1 > z2) [z1, z2] = [z2, z1];
    boxes.push({ x1, y1, z1, x2, y2, z2, tex, shade, tile, solid });
  }
  function addRamp(x1, z1, x2, z2, yLow, yHigh, dir, tex = TEX_IDS.RAMP_STEPS, shade = 0.98) {
    if (x1 > x2) [x1, x2] = [x2, x1];
    if (z1 > z2) [z1, z2] = [z2, z1];
    ramps.push({ x1, z1, x2, z2, yLow, yHigh, dir, tex, shade });
  }
  function addCrate(cx, y, cz, sx = 1.6, sy = 1.6, sz = 1.6) {
    addBox(cx - sx/2, y, cz - sz/2, cx + sx/2, y + sy, cz + sz/2, TEX_IDS.WOOD_CRATE, 0.96, 1 / Math.max(sx, sy), true);
  }
  function addOliveCrate(cx, y, cz, sx = 1.8, sy = 1.8, sz = 1.8) {
    addBox(cx - sx/2, y, cz - sz/2, cx + sx/2, y + sy, cz + sz/2, TEX_IDS.CS2_CRATE_OLIVE, 0.98, 1 / Math.max(sx, sy), true);
  }
  function addCar(x1, y, z1, x2, z2) {
    // Classic Dust2 parked car silhouette (chassis + cabin + dark wheels)
    const cx = (x1 + x2) * 0.5, cz = (z1 + z2) * 0.5;
    const dx = x2 - x1, dz = z2 - z1;
    addBox(x1, y + 0.18, z1, x2, y + 1.05, z2, TEX_IDS.METAL_BLUE, 0.96, 0.35, true);
    addBox(cx - dx * 0.36, y + 1.05, cz - dz * 0.28, cx + dx * 0.36, y + 1.72, cz + dz * 0.28, TEX_IDS.METAL_BLUE, 0.88, 0.42, true);
    // Wheels
    addBox(x1 + 0.1, y, z1 + 0.25, x1 + 0.45, y + 0.45, z1 + 1.05, TEX_IDS.TUNNEL_WALL, 0.55, 0.5, false);
    addBox(x2 - 0.45, y, z1 + 0.25, x2 - 0.1, y + 0.45, z1 + 1.05, TEX_IDS.TUNNEL_WALL, 0.55, 0.5, false);
    addBox(x1 + 0.1, y, z2 - 1.05, x1 + 0.45, y + 0.45, z2 - 0.25, TEX_IDS.TUNNEL_WALL, 0.55, 0.5, false);
    addBox(x2 - 0.45, y, z2 - 1.05, x2 - 0.1, y + 0.45, z2 - 0.25, TEX_IDS.TUNNEL_WALL, 0.55, 0.5, false);
  }

  // --- OUTER PERIMETER WALLS (Authentic Moroccan sandstone skyline) ---
  addBox(-44, -4, -42,  44, 12.5, -39, TEX_IDS.SAND_WALL, 1.00, 0.15); // North boundary
  addBox(-44, -4,  48,  44, 12.5,  50, TEX_IDS.SAND_WALL, 0.95, 0.15); // South boundary
  addBox(-44, -4, -39, -42, 12.5,  48, TEX_IDS.SAND_WALL, 0.92, 0.15); // West boundary
  addBox( 42, -4, -39,  44, 12.5,  48, TEX_IDS.SAND_WALL, 0.96, 0.15); // East boundary

  // Decorative background Dust2 skyline buildings (non-solid)
  addBox(-52, 0, -48, -38, 19, -42, TEX_IDS.SAND_ARCH, 0.95, 0.14, false);
  addBox( 26, 0, -49,  46, 21, -42, TEX_IDS.SAND_ARCH, 1.02, 0.14, false);
  addBox( 44, 0, -16,  52, 18,  18, TEX_IDS.SAND_WALL, 0.92, 0.14, false);
  addBox(-50, 0,   8, -44, 17,  36, TEX_IDS.SAND_WALL, 0.90, 0.14, false);
  addBox( -8, 0, -50,  14, 16, -42, TEX_IDS.SAND_WALL, 0.96, 0.14, false);

  // --- BASE FLOOR (Y = 0) split cleanly around REAL SUNKEN PIT (X=27..41, Z=-2.5..11.5) ---
  addBox(-42, -4.0, -39, 27, 0.0, 48, TEX_IDS.SAND_GROUND, 1.0, 0.22);   // West + Center
  addBox( 27, -4.0, -39, 42, 0.0, -2.5, TEX_IDS.SAND_GROUND, 1.0, 0.22); // North-East (Long A / A Cross / A Site base)
  addBox( 27, -4.0, 11.5, 42, 0.0, 48, TEX_IDS.SAND_GROUND, 1.0, 0.22);  // South-East (Long Doors / Outside Long)
  addBox( 41, -4.0, -2.5, 42, 0.0, 11.5, TEX_IDS.SAND_GROUND, 0.95, 0.22);

  // --- REAL SUNKEN PIT (Long A South-East, Y = -1.6) ---
  addRamp(27, -2.5, 36.5, 3.5, -1.6, 0.0, 'N', TEX_IDS.SAND_GROUND, 0.91); // Slopes DOWN into Pit (+Z)
  addBox(27, -4.0, 3.5, 36.5, -1.6, 11.5, TEX_IDS.SAND_GROUND, 0.86, 0.25); // Sunken Pit floor
  addBox(36.5, -4.0, -2.5, 41.0, -0.35, 11.5, TEX_IDS.SAND_GROUND, 0.92, 0.25); // Pit East elevated ledge
  addCrate(29.8, -1.6, 8.6, 1.7, 1.45, 1.7); // Pit cover crate
  addBox(27.0, -1.6, 10.6, 36.5, -0.3, 11.5, TEX_IDS.SAND_ARCH, 0.92, 0.25); // South Pit rear step

  // --- T SPAWN TERRACE (South, Y = 3.0, X=-18..18, Z=32..48) ---
  addBox(-18, 0, 32, 18, 3.0, 48, TEX_IDS.SAND_GROUND, 1.02, 0.22);
  // CS2 T-Spawn Mid Screen Wall blocking spawn-to-CT-Mid AWP peek (walk around left/right into Suicide!)
  addBox(-5.2, 3.0, 32.0, 5.2, 6.0, 33.2, TEX_IDS.SAND_ARCH, 1.00, 0.24);
  addBox(-18,  3.0, 32.0, -9.2, 4.3, 33.2, TEX_IDS.SAND_ARCH, 1.00, 0.25);
  addBox( 9.2, 3.0, 32.0,  18,  4.3, 33.2, TEX_IDS.SAND_ARCH, 1.00, 0.25);
  // T Spawn upper Suicide drop-down landing (Z=29..32, Y=3.0) behind screen wall
  addBox(-9.2, 0, 29.0, 9.2, 3.0, 32.0, TEX_IDS.SAND_GROUND, 1.00, 0.22);
  // Iconic T Spawn back arches & columns
  addBox(-16, 3.0, 45.2, -13.5, 9.5, 47.8, TEX_IDS.SAND_ARCH, 0.98, 0.22);
  addBox( -5, 3.0, 45.2,  -2.5, 9.5, 47.8, TEX_IDS.SAND_ARCH, 0.98, 0.22);
  addBox(  2.5, 3.0, 45.2,  5.0, 9.5, 47.8, TEX_IDS.SAND_ARCH, 0.98, 0.22);
  addBox( 13.5, 3.0, 45.2, 16.0, 9.5, 47.8, TEX_IDS.SAND_ARCH, 0.98, 0.22);
  addBox(-16, 7.2, 45.2, 16.0, 9.5, 47.8, TEX_IDS.SAND_ARCH, 1.00, 0.20, false);
  // T Spawn Car (West) + Olive Cover Crates (East)
  addCar(-14.2, 3.0, 37.2, -9.8, 40.6);
  addOliveCrate(10.8, 3.0, 39.2, 1.8, 1.8, 1.8);
  addCrate(12.5, 3.0, 37.4, 1.5, 1.2, 1.5);

  // --- SUICIDE & TOP MID SLOPE (CS2: drop from T Spawn into Suicide to peek Mid!) ---
  addRamp(-3.0, 18, 3.0, 29, 1.5, 3.0, 'S', TEX_IDS.SAND_GROUND, 0.97); // Suicide ramp down to Top Mid
  addBox(-18, 0, 18, -3.0, 9.8, 29, TEX_IDS.SAND_WALL, 0.95, 0.18);     // West Suicide building
  addBox( 3.0, 0, 18,  18, 9.8, 29, TEX_IDS.SAND_WALL, 0.98, 0.18);     // East Suicide building
  addBox(-18, 0, 29, -9.2, 9.8, 32, TEX_IDS.SAND_WALL, 0.95, 0.18);
  addBox( 9.2, 0, 29,  18, 9.8, 32, TEX_IDS.SAND_WALL, 0.98, 0.18);

  // Top Mid terrace (Y = 1.5, X=-6..13.5, Z=10..18)
  addBox(-6, 0, 10, 13.5, 1.5, 18, TEX_IDS.SAND_GROUND, 1.0, 0.22);
  // Top Mid overhead sandstone arch spanning East to Catwalk entry
  addBox(7.2, 5.2, 13.5, 13.5, 8.6, 15.0, TEX_IDS.SAND_ARCH, 0.98, 0.22, false);
  addCrate(-4.2, 1.5, 13.8, 1.8, 1.8, 1.8); // Top Mid West cover crate
  addCrate(10.8, 1.5, 16.2, 1.6, 1.4, 1.6); // Top Mid East corner box
  // Mid Slope down from Top Mid (Z=10, Y=1.5) to Lower Mid (Z=-4, Y=0.0)
  addRamp(-6, -4, 7.5, 10, 0.0, 1.5, 'S', TEX_IDS.SAND_GROUND, 0.98);

  // --- OUTSIDE LONG (T Spawn East -> Long Doors) ---
  addRamp(18, 28, 28, 40, 0.0, 3.0, 'W', TEX_IDS.SAND_GROUND, 0.96); // Ramp down to Outside Long
  addBox(18, 0, 40, 42, 9.8, 48, TEX_IDS.SAND_WALL, 0.93, 0.16);     // South wall behind T-to-Long
  addCrate(24.0, 1.2, 36.8, 1.7, 1.7, 1.7);                          // Outside Long ramp cover
  addCrate(35.8, 0.0, 30.8, 1.8, 1.8, 1.8);                          // Outside Long corner crate

  // --- LONG DOORS HOUSE (X=22.5..42, Z=12..22, Y=0) ---
  // Split roof with sunlit skylight in center!
  addBox(22.5, 4.8, 12, 29.5, 6.4, 22, TEX_IDS.SAND_WALL, 0.85, 0.20);
  addBox(33.5, 4.8, 12, 42.0, 6.4, 22, TEX_IDS.SAND_WALL, 0.85, 0.20);
  addBox(29.5, 4.8, 12, 33.5, 6.4, 15.2, TEX_IDS.SAND_WALL, 0.85, 0.20);
  addBox(29.5, 4.8, 18.8, 33.5, 6.4, 22, TEX_IDS.SAND_WALL, 0.85, 0.20);
  // South wall (Z=21..22) with wide entrance X=28..35
  addBox(22.5, 0, 21, 28, 4.8, 22, TEX_IDS.SAND_WALL, 0.88, 0.22);
  addBox(35, 0, 21, 42, 4.8, 22, TEX_IDS.SAND_WALL, 0.88, 0.22);
  // North wall (Z=12..13) with Main Double Doors (X=26.5..31.0) AND Pit-side Bedroom Door (X=34.5..38.5)
  addBox(22.5, 0, 12, 26.5, 4.8, 13, TEX_IDS.SAND_WALL, 0.92, 0.22);
  addBox(31.0, 0, 12, 34.5, 4.8, 13, TEX_IDS.SAND_WALL, 0.92, 0.22);
  addBox(38.5, 0, 12, 42.0, 4.8, 13, TEX_IDS.SAND_WALL, 0.92, 0.22);
  // Iconic wooden double doors ajar + CS2 Moroccan teal side door
  addBox(26.1, 0, 10.6, 26.6, 3.6, 12.2, TEX_IDS.WOOD_DOOR, 0.95, 0.45);
  addBox(30.9, 0, 10.7, 31.4, 3.6, 12.2, TEX_IDS.WOOD_DOOR, 0.95, 0.45);
  addBox(38.2, 0, 10.9, 38.7, 3.6, 12.2, TEX_IDS.CS2_TEAL, 0.98, 0.45);
  addCrate(39.8, 0, 16.5, 1.5, 1.5, 1.5); // Inside Long Doors crate
  // Solid building separating Long A / Long Doors from Mid & Catwalk
  addBox(13.5, 0, -15, 22.5, 10.5, 22, TEX_IDS.SAND_WALL, 0.97, 0.16);
  addBox(13.5, 0, 18, 18.0, 9.8, 22, TEX_IDS.SAND_WALL, 0.95, 0.18);

  // --- LONG A LANDMARKS (X=22.5..42, Z=-18..12) ---
  // Long Corner cover (CS2 olive crate + wood box)
  addOliveCrate(24.0, 0, 7.5, 1.8, 1.8, 1.8);
  addCrate(24.0, 0, 5.4, 1.6, 1.2, 1.6);
  // Long A Blue Car (East wall before A Cross)
  addCar(36.4, 0.0, -12.4, 40.6, -7.0);
  // Long A West wall crates
  addCrate(23.8, 0, -6.5, 1.8, 1.8, 1.8);
  addOliveCrate(23.7, 0, -14.2, 1.8, 1.9, 1.8);

  // --- BOMBSITE A, A RAMP & ELEVATOR (North-East, Y = 3.0) ---
  addBox(18.5, 0, -39, 42, 3.0, -26, TEX_IDS.SAND_GROUND, 1.03, 0.22);
  addBox(23.5, 3.01, -32.5, 27.5, 3.04, -28.5, TEX_IDS.SITE_A, 1.0, 0.25, false); // Painted A decal
  // A Ramp (Z=-26..-18, X=24..41, Y=0 -> 3.0)
  addRamp(24, -26, 41, -18, 0.0, 3.0, 'N', TEX_IDS.SAND_GROUND, 1.0);
  addBox(41, 0, -26, 42, 4.4, -18, TEX_IDS.SAND_WALL, 0.95, 0.2);
  addCrate(39.4, 1.4, -22.2, 1.6, 1.6, 1.6); // A Ramp side box
  // A Site CS2 crates: Default Double (Olive + Wood), Triple Box, Goose
  addOliveCrate(21.8, 3.0, -30.5, 1.9, 1.9, 1.9);
  addCrate(21.8, 4.9, -30.5, 1.4, 1.4, 1.4);
  addOliveCrate(28.5, 3.0, -31.5, 1.9, 1.9, 1.9);
  addCrate(30.4, 3.0, -31.5, 1.6, 1.4, 1.6);
  addOliveCrate(36.8, 3.0, -36.5, 2.0, 2.0, 2.0); // Goose corner cover
  addCrate(38.9, 3.0, -36.5, 1.5, 1.3, 1.5);
  // Parapet on South edge of A Site overlooking CT Spawn
  addBox(22.2, 3.0, -26.5, 24.2, 4.05, -25.8, TEX_IDS.SAND_ARCH, 0.98, 0.3);
  // CT ELEVATOR (2-step jump crates from CT Spawn Y=0 up to A Site Y=3.0!)
  addCrate(19.6, 0.0, -24.5, 1.7, 1.1, 1.7);
  addCrate(21.3, 0.0, -25.0, 1.7, 2.1, 1.8);

  // --- CATWALK / SHORT A (Connected BOTH to Top Mid AND via X-Box jump!) ---
  // 1. Authentic Top Mid -> Catwalk Ramp (X=7.5..13.5, Z=3..10, Y=1.5 -> 2.6)
  addRamp(7.5, 3, 13.5, 10, 1.5, 2.6, 'N', TEX_IDS.RAMP_STEPS, 0.98);
  // 2. Catwalk Mid deck (X=7.5..13.5, Z=-15..3, Y=2.6)
  addBox(7.5, 0, -15, 13.5, 2.6, 3, TEX_IDS.SAND_GROUND, 1.0, 0.22);
  // 3. Catwalk OVERPASS Bridge above CT Spawn (Z=-24..-15, Y=2.3..2.6 -> 2.3m clearance under!)
  addBox(7.5, 2.3, -24, 13.5, 2.6, -15, TEX_IDS.SAND_ARCH, 0.96, 0.22);
  // 4. Short Corner (X=7.5..13.5, Z=-31..-24, Y=2.6) + North wall behind Short
  addBox(7.5, 0, -31, 13.5, 2.6, -24, TEX_IDS.SAND_GROUND, 1.0, 0.22);
  addBox(7.0, 0, -39, 18.5, 9.8, -31, TEX_IDS.SAND_WALL, 0.96, 0.18);
  // 5. Short Stairs climbing East from Short Corner (Y=2.6) onto Bombsite A (Y=3.0)
  addRamp(13.5, -31, 18.5, -25.4, 2.6, 3.0, 'E', TEX_IDS.RAMP_STEPS, 0.99);
  // Short South parapet overlooking CT Spawn
  addBox(13.5, 2.6, -25.4, 18.5, 3.7, -24.7, TEX_IDS.SAND_ARCH, 0.98, 0.3);
  // Waist-high parapet along West edge of Catwalk, with clean 2.8m gap at X-Box (Z=-7.8..-5.0)!
  addBox(7.5, 2.6, -24.0, 8.1, 3.65, -7.8, TEX_IDS.SAND_ARCH, 0.98, 0.3);
  addBox(7.5, 2.6,  -5.0, 8.1, 3.65,  3.0, TEX_IDS.SAND_ARCH, 0.98, 0.3);
  // Short Ninja corner box + CS2 2024 Catwalk self-boost crate!
  addCrate(12.2, 2.6, -29.6, 1.4, 1.4, 1.4);
  addCrate(11.8, 2.6, -15.8, 1.2, 1.1, 1.2); // CS2 Short self-boost crate

  // --- MID DOORS & X-BOX ---
  // Iconic CS2 X-Box tucked RIGHT against Catwalk at the parapet gap (jump Y=0 -> 1.48 -> 2.60!)
  addOliveCrate(6.3, 0, -6.4, 2.1, 1.48, 2.1);
  // Mid Doors Wall at Z=-15..-14 spanning X=-6..7.5, with iconic sniper crack gap X=-2.0..1.2
  addBox(-6.0, 0, -15, -2.0, 5.6, -14, TEX_IDS.SAND_WALL, 0.94, 0.2);
  addBox( 1.2, 0, -15,  7.5, 5.6, -14, TEX_IDS.SAND_WALL, 0.94, 0.2);
  addBox(-2.0, 3.7, -15, 1.2, 5.6, -14, TEX_IDS.SAND_ARCH, 0.92, 0.25); // Header arch
  // Iconic wooden Double Doors ajar (shootable / wallbangable)
  addBox(-2.1, 0, -16.2, -1.65, 3.65, -14.7, TEX_IDS.WOOD_DOOR, 0.92, 0.45);
  addBox( 0.95, 0, -16.3, 1.40, 3.65, -14.7, TEX_IDS.WOOD_DOOR, 0.92, 0.45);

  // --- CT SPAWN & CT MID (X=-14.5..22.5, Z=-39..-15, Y=0.0) ---
  addBox(-15, 0, -39, 7.0, 9.8, -36, TEX_IDS.SAND_WALL, 0.96, 0.18); // North wall CT Mid
  addBox(13.5, 0, -24.5, 14.8, 2.6, -23.0, TEX_IDS.SAND_ARCH, 0.92, 0.3); // Overpass support arch pillar
  // CT Mid & CT Spawn tactical crates (CS2 olive CT box!)
  addOliveCrate(-4.5, 0, -24.5, 1.9, 1.9, 1.9); // CT Box
  addCrate( 4.2, 0, -31.0, 1.8, 1.7, 1.8); // CT Spawn back box
  addCrate(-11.2, 0, -22.0, 1.7, 1.6, 1.7); // Mid-to-B cover

  // --- OUTSIDE B (T-Plat) & UPPER TUNNELS (West, Y=1.5) ---
  addRamp(-26, 30, -18, 42, 1.5, 3.0, 'E', TEX_IDS.SAND_GROUND, 0.96);
  addBox(-42, 0, 20, -26, 1.5, 48, TEX_IDS.SAND_GROUND, 0.98, 0.22);
  addBox(-26, 0, 42, -18, 1.5, 48, TEX_IDS.SAND_GROUND, 0.95, 0.22);
  // Outside B Archway & Cover
  addBox(-42, 1.5, 33, -37.5, 8.2, 34.4, TEX_IDS.SAND_ARCH, 0.96, 0.22);
  addBox(-27.5, 1.5, 33, -26, 8.2, 34.4, TEX_IDS.SAND_ARCH, 0.96, 0.22);
  addBox(-37.5, 5.2, 33, -27.5, 8.2, 34.4, TEX_IDS.SAND_ARCH, 0.98, 0.22, false);
  addCrate(-33.5, 1.5, 27.5, 2.0, 1.9, 2.0);
  addCrate(-29.0, 1.5, 39.0, 1.8, 1.6, 1.8);

  // Upper Tunnels (X=-42..-22, Z=-12..20, Y=1.5)
  addBox(-42, 0, -12, -22, 1.5, 20, TEX_IDS.TUNNEL_FLOOR, 0.72, 0.25);
  addBox(-42, 5.8, -14, -22, 9.0, 20, TEX_IDS.TUNNEL_WALL, 0.65, 0.20); // Vaulted ceiling
  // Interior tunnel stone arch ribs
  addBox(-42, 4.9, 11.5, -22, 5.8, 12.6, TEX_IDS.TUNNEL_WALL, 0.60, 0.24, false);
  addBox(-42, 4.9,  1.5, -22, 5.8,  2.6, TEX_IDS.TUNNEL_WALL, 0.60, 0.24, false);
  addBox(-42, 4.9, -7.5, -22, 5.8, -6.4, TEX_IDS.TUNNEL_WALL, 0.60, 0.24, false);
  // South wall (Z=19..20) with wide entrance X=-34..-26
  addBox(-42, 1.5, 19, -34, 5.8, 20, TEX_IDS.TUNNEL_WALL, 0.78, 0.22);
  addBox(-26, 1.5, 19, -22, 5.8, 20, TEX_IDS.TUNNEL_WALL, 0.78, 0.22);
  // East wall (X=-22..-20.5) with Lower Tunnels opening at Z=-10.5..-2.5
  addBox(-22, 0, -2.5, -20.5, 9.2, 20, TEX_IDS.TUNNEL_WALL, 0.76, 0.20);
  addBox(-22, 0, -14,  -20.5, 9.2, -10.5, TEX_IDS.TUNNEL_WALL, 0.76, 0.20);
  // Solid block between Tunnels and Top Mid
  addBox(-20.5, 0, -2.5, -6, 9.8, 18, TEX_IDS.SAND_WALL, 0.94, 0.18);
  // Interior Tunnels pillar & cover crates
  addBox(-33.5, 1.5, 3.0, -30.8, 5.8, 5.6, TEX_IDS.TUNNEL_WALL, 0.70, 0.25);
  addCrate(-25.5, 1.5, 9.0, 1.8, 1.8, 1.8);
  addCrate(-38.0, 1.5, -4.5, 1.7, 1.7, 1.7);

  // --- LOWER TUNNELS (Upper Tunnels X=-22, Y=1.5 -> Lower Mid X=-6, Y=0.0) ---
  addRamp(-22, -10.5, -6, -2.5, 0.0, 1.5, 'W', TEX_IDS.TUNNEL_FLOOR, 0.72);
  addBox(-22, 4.6, -11, -6, 7.5, -2.0, TEX_IDS.TUNNEL_WALL, 0.68, 0.22); // Ceiling
  addBox(-7.0, 3.6, -10.5, -6, 4.6, -2.5, TEX_IDS.SAND_ARCH, 0.85, 0.24, false); // Lower Mid arch lintel
  addBox(-21, 0, -14, -6, 9.2, -10.5, TEX_IDS.SAND_WALL, 0.90, 0.18);

  // --- BOMBSITE B (North-West, X=-42..-15, Z=-39..-14, Y=0.5) ---
  addBox(-42, 0, -39, -15, 0.5, -14, TEX_IDS.SAND_GROUND, 0.98, 0.22);
  addRamp(-34, -16, -26, -12, 0.5, 1.5, 'S', TEX_IDS.TUNNEL_FLOOR, 0.85); // Tunnels exit ramp into B
  addBox(-42, 0, -14, -34, 6.8, -12, TEX_IDS.SAND_WALL, 0.88, 0.2);
  addBox(-26, 0, -14, -15, 6.8, -12, TEX_IDS.SAND_WALL, 0.88, 0.2);

  // B East Wall (X=-15.5..-14.5) with B DOORS (Z=-20.5..-16.5) & B WINDOW (Z=-29.5..-25.5)
  addBox(-15.5, 0, -16.5, -14.5, 7.8, -14.0, TEX_IDS.SAND_WALL, 0.93, 0.2);
  addBox(-15.5, 0, -25.5, -14.5, 7.8, -20.5, TEX_IDS.SAND_WALL, 0.93, 0.2);
  addBox(-15.5, 0, -39.0, -14.5, 7.8, -29.5, TEX_IDS.SAND_WALL, 0.93, 0.2);
  addBox(-15.5, 3.8, -20.5, -14.5, 7.8, -16.5, TEX_IDS.SAND_ARCH, 0.90, 0.25); // B Doors header
  // B Double Doors ajar
  addBox(-16.7, 0.5, -20.6, -15.3, 3.7, -20.2, TEX_IDS.WOOD_DOOR, 0.92, 0.45);
  addBox(-16.6, 0.5, -16.7, -15.3, 3.7, -16.3, TEX_IDS.WOOD_DOOR, 0.92, 0.45);
  // B Window sill (Y=0..1.35) + header (Y=3.7..7.8) + jump boxes on BOTH sides!
  addBox(-15.5, 0, -29.5, -14.5, 1.35, -25.5, TEX_IDS.SAND_ARCH, 0.92, 0.28);
  addBox(-15.5, 3.7, -29.5, -14.5, 7.8, -25.5, TEX_IDS.SAND_ARCH, 0.90, 0.28);
  addCrate(-13.5, 0.0, -27.5, 1.5, 0.90, 1.8); // CT Window step box
  addCrate(-16.5, 0.5, -27.5, 1.5, 0.85, 1.8); // B Window step box

  // B Back Platform (X=-42..-27, Z=-39..-30, Y=1.8) + ramp + Big Box
  addBox(-42, 0.5, -39, -27, 1.8, -30, TEX_IDS.SAND_GROUND, 0.96, 0.24);
  addRamp(-27, -36, -23, -30, 0.5, 1.8, 'W', TEX_IDS.RAMP_STEPS, 0.95);
  addBox(-31.5, 0.51, -27.5, -27.5, 0.54, -23.5, TEX_IDS.SITE_B, 1.0, 0.25, false); // Painted B decal
  // B Site CS2 Double Stack (Olive + Wood), B Car, B Closet & Back Plat Box
  addOliveCrate(-26.0, 0.5, -24.0, 2.0, 2.0, 2.0);
  addCrate(-26.0, 2.5, -24.0, 1.5, 1.5, 1.5);
  addOliveCrate(-35.5, 1.8, -34.0, 2.0, 1.9, 2.0); // Back Plat box
  addCrate(-18.5, 0.5, -15.6, 1.6, 1.5, 1.6); // B Closet corner cover
  addCar(-40.5, 0.5, -22.2, -36.8, -17.0);   // Iconic B Car near Tunnel exit

  // --- CS2 MOROCCAN TURQUOISE SHUTTERS, LANTERNS & SKYLINE LANDMARKS ---
  addBox(24.0, 5.4, -38.95, 27.0, 8.4, -38.82, TEX_IDS.SITE_A, 1.0, 0.33, false);
  addBox(-31.5, 3.8, -38.95, -28.5, 6.8, -38.82, TEX_IDS.SITE_B, 1.0, 0.33, false);
  // Warm indoor lantern sconces (Upper Tunnels, Lower Tunnels, Long Doors)
  addBox(-31.0, 4.4,  6.0, -30.5, 4.9,  6.5, TEX_IDS.SITE_A, 1.4, 0.25, false);
  addBox(-14.2, 3.8, -6.7, -13.7, 4.2, -6.2, TEX_IDS.SITE_A, 1.4, 0.25, false);
  addBox( 32.0, 4.1, 16.5,  32.5, 4.5, 17.0, TEX_IDS.SITE_A, 1.4, 0.25, false);
  addBox( 32, 20, -47,  39, 26, -42, TEX_IDS.SAND_ARCH, 1.04, 0.2, false);
  addBox( 34, 26, -46,  37, 32, -43, TEX_IDS.SAND_WALL, 1.06, 0.2, false);
  addBox(-49, 18, -46, -43, 27, -42, TEX_IDS.SAND_ARCH, 0.96, 0.2, false);
  addBox(  1, 16, -48,   9, 23, -42, TEX_IDS.SAND_ARCH, 1.00, 0.2, false);
  addBox( 44, 17,  -4,  49, 26,   2, TEX_IDS.SAND_ARCH, 0.98, 0.2, false);
  addBox(-48, 16,  10, -43, 24,  17, TEX_IDS.SAND_ARCH, 0.97, 0.2, false);
  addBox( 43, 14,  24,  49, 22,  32, TEX_IDS.SAND_WALL, 1.02, 0.2, false);
  // Overhead timber beams & CS2 Moroccan turquoise-teal wooden shutters/awnings
  addBox( -6, 9.6,   4.0,   7, 9.95,   4.45, TEX_IDS.WOOD_DOOR, 0.85, 0.5, false);
  addBox( -6, 9.2,  -4.5,   7, 9.55,  -4.10, TEX_IDS.WOOD_DOOR, 0.85, 0.5, false);
  addBox( 22, 8.8,  -6.0,  40, 9.10,  -5.65, TEX_IDS.WOOD_DOOR, 0.86, 0.5, false);
  addBox( 22, 9.0,   4.2,  40, 9.25,   4.50, TEX_IDS.WOOD_DOOR, 0.86, 0.5, false);
  addBox(-39, 8.6, -24.0, -18, 8.95, -23.60, TEX_IDS.WOOD_DOOR, 0.84, 0.5, false);
  addBox( 41.82, 6.2, -32.0, 41.98, 8.4, -30.0, TEX_IDS.CS2_TEAL, 0.95, 0.4, false);
  addBox( 41.82, 6.2, -25.0, 41.98, 8.4, -23.0, TEX_IDS.CS2_TEAL, 0.95, 0.4, false);
  addBox( 41.82, 6.0,  -2.0, 41.98, 8.2,   0.2, TEX_IDS.CS2_TEAL, 0.95, 0.4, false);
  addBox( -8.0,  6.8, -38.95, -5.8, 9.0, -38.80, TEX_IDS.CS2_TEAL, 0.95, 0.4, false);
  addBox( 20.0,  7.4, -38.95, 22.2, 9.6, -38.80, TEX_IDS.CS2_TEAL, 0.95, 0.4, false);
  addBox(-41.95, 5.8, -28.0,-41.80, 7.8, -26.0, TEX_IDS.CS2_TEAL, 0.95, 0.4, false);
  addBox(-12.0, 7.2, 44.5, -5.0, 7.5, 46.0, TEX_IDS.CS2_TEAL, 0.96, 0.35, false);
  addBox(  5.0, 7.2, 44.5, 12.0, 7.5, 46.0, TEX_IDS.CS2_TEAL, 0.96, 0.35, false);
  addBox( 21.0, 9.2,-38.8, 30.0, 9.5,-37.2, TEX_IDS.CS2_TEAL, 0.92, 0.4, false);

  const domes = [
    { x: 35.5, y: 32.0, z: -44.5, r: 2.4, col: [0.88, 0.79, 0.62] },
    { x:  5.0, y: 23.0, z: -45.0, r: 3.4, col: [0.85, 0.75, 0.58] },
    { x:-46.0, y: 27.0, z: -44.0, r: 2.6, col: [0.84, 0.74, 0.57] },
    { x: 46.5, y: 26.0, z:  -1.0, r: 2.6, col: [0.86, 0.76, 0.60] },
    { x:-45.5, y: 24.0, z:  13.5, r: 2.4, col: [0.83, 0.73, 0.56] },
  ];

  // Iconic Dust2 Palm Trees (Top Mid, T Spawn, CT Mid, Long A, Outside B)
  const palms = [
    { x: -15.5, y: 3.0, z: 43.2, h: 6.2 }, // T Spawn West
    { x:  15.5, y: 3.0, z: 43.2, h: 5.8 }, // T Spawn East
    { x:   5.2, y: 1.5, z: 11.2, h: 5.6 }, // Iconic Top Mid Palm
    { x:   2.2, y: 0.0, z: -34.2, h: 6.4 }, // CT Mid Palm
    { x:  40.2, y: 0.0, z: -15.8, h: 5.9 }, // Long A Corner Palm
    { x: -39.5, y: 1.5, z: 24.5, h: 5.7 },  // Outside B Palm
  ];

  // --- BOMBSITES ---
  const sites = {
    A: { name: 'A', x: 25.5, y: 3.0, z: -30.5, radius: 5.8 },
    B: { name: 'B', x: -29.5, y: 0.5, z: -25.5, radius: 6.0 }
  };

  // --- SPAWN POINTS (5 CT, 5 T) ---
  const spawns = {
    CT: [
      { x:  6.0, y: 0.0, z: -20.5, yaw: Math.PI },
      { x:  9.5, y: 0.0, z: -19.5, yaw: Math.PI },
      { x: 12.2, y: 0.0, z: -20.5, yaw: Math.PI },
      { x:  7.5, y: 0.0, z: -23.0, yaw: Math.PI },
      { x: 11.5, y: 0.0, z: -23.0, yaw: Math.PI },
    ],
    T: [
      { x: -6.0, y: 3.0, z: 38.5, yaw: 0 },
      { x: -2.0, y: 3.0, z: 40.0, yaw: 0 },
      { x:  2.0, y: 3.0, z: 39.5, yaw: 0 },
      { x:  6.0, y: 3.0, z: 38.5, yaw: 0 },
      { x:  0.0, y: 3.0, z: 42.5, yaw: 0 },
    ]
  };

  // --- WAYPOINT NAVIGATION GRAPH (40 verified walkable nodes including TopMid->Catwalk & Pit!) ---
  const wpList = [
    // T Spawn & Outside (0..4)
    { id:0,  name:'T_SPAWN_C',   x:  7.5, z: 36.0 },
    { id:1,  name:'T_SPAWN_E',   x: 17.2, z: 34.0 },
    { id:2,  name:'T_SPAWN_W',   x:-16.5, z: 36.0 },
    { id:3,  name:'OUT_LONG',    x: 29.5, z: 27.5 },
    { id:4,  name:'OUT_B',       x:-30.0, z: 26.5 },

    // Long Doors, Pit & Long A (5..11)
    { id:5,  name:'LONG_DOORS_S',x: 31.5, z: 22.5 },
    { id:6,  name:'LONG_DOORS_I',x: 31.0, z: 16.5 },
    { id:7,  name:'LONG_DOORS_N',x: 28.8, z:  9.5 },
    { id:8,  name:'LONG_PIT',    x: 32.5, z:  5.0 },
    { id:9,  name:'LONG_A_MID',  x: 28.5, z: -3.5 },
    { id:10, name:'LONG_A_CAR',  x: 31.5, z:-11.5 },
    { id:11, name:'A_CROSS',     x: 28.5, z:-17.8 },

    // Bombsite A & Ramp (12..15)
    { id:12, name:'A_RAMP_TOP',  x: 32.5, z:-27.2 },
    { id:13, name:'SITE_A',      x: 25.5, z:-34.5 },
    { id:14, name:'A_GOOSE',     x: 33.5, z:-35.5 },
    { id:15, name:'A_SHORT_ENT', x: 16.5, z:-28.5 },

    // Mid, Top Mid & Catwalk / Short (16..23)
    { id:16, name:'SUICIDE',     x:  0.0, z: 24.0 },
    { id:17, name:'TOP_MID',     x:  0.0, z: 14.5 },
    { id:18, name:'TOP_MID_E',   x:  9.8, z: 13.0 },
    { id:19, name:'MID_CENTER',  x:  0.5, z:  3.0 },
    { id:20, name:'MID_XBOX',    x:  0.5, z: -6.5 },
    { id:21, name:'CATWALK_S',   x: 10.5, z:  0.5 },
    { id:22, name:'CATWALK_M',   x: 10.5, z:-11.5 },
    { id:23, name:'CATWALK_N',   x: 10.5, z:-27.5 },

    // Mid Doors, CT Mid, CT Spawn (24..29)
    { id:24, name:'MID_DOORS_S', x: -0.4, z:-12.0 },
    { id:25, name:'MID_DOORS_N', x: -0.4, z:-18.0 },
    { id:26, name:'CT_MID',      x: -5.5, z:-20.5 },
    { id:27, name:'CT_SPAWN',    x: 10.0, z:-20.5 },
    { id:28, name:'CT_CROSS',    x: 18.5, z:-19.0 },
    { id:29, name:'CT_B_OUT',    x:-11.2, z:-18.5 },

    // Upper & Lower Tunnels (30..34)
    { id:30, name:'UTUN_ENT',    x:-30.0, z: 18.5 },
    { id:31, name:'UTUN_MID',    x:-27.5, z:  4.5 },
    { id:32, name:'UTUN_N',      x:-30.0, z: -7.0 },
    { id:33, name:'LTUN_W',      x:-17.5, z: -6.5 },
    { id:34, name:'LTUN_E',      x: -7.5, z: -6.5 },

    // Bombsite B (35..39) + Suicide CS2 corner (40)
    { id:35, name:'B_TUN_EXIT',  x:-30.0, z:-17.5 },
    { id:36, name:'SITE_B',      x:-29.5, z:-25.5 },
    { id:37, name:'B_PLAT',      x:-30.5, z:-34.0 },
    { id:38, name:'B_BACK',      x:-20.5, z:-32.5 },
    { id:39, name:'B_DOORS_IN',  x:-18.5, z:-18.5 },
    { id:40, name:'SUICIDE_ENT', x:  7.2, z: 30.5 },
  ];

  const wpEdges = [
    [0,1],[0,2],[0,40],[40,16],
    [1,3],[3,5],[5,6],[6,7],[7,8],[7,9],[8,9],[9,10],[10,11],
    [11,12],[11,28],[12,14],[13,14],[13,15],
    [15,23],[23,22],[22,21],[21,18],[18,17],
    [16,17],[17,19],[19,20],[20,24],[24,25],[25,26],[25,27],
    [27,28],[27,26],[26,29],[29,39],
    [2,4],[4,30],[30,31],[31,32],[32,33],[33,34],[34,20],
    [32,35],[35,36],[35,39],[36,38],[37,38],[38,39]
  ];

  const adj = wpList.map(() => []);
  for (const [a, b] of wpEdges) {
    const d = dist2D(wpList[a].x, wpList[a].z, wpList[b].x, wpList[b].z);
    adj[a].push({ to: b, cost: d });
    adj[b].push({ to: a, cost: d });
  }

  const map = {
    id: 'de_dust2',
    name: 'de_dust2',
    boxes, ramps, sites, spawns, wpList, adj, palms, domes,
    bounds: { xMin: -41.4, xMax: 41.4, zMin: -38.4, zMax: 47.4 },
    siteAWP: 13, siteBWP: 36,
    defWPsA: [12, 13, 14, 15], defWPsB: [35, 36, 37, 38],
    ctHoldWPs: [10, 13, 26, 37, 39],
    tAttackA: [13, 12, 15], tAttackB: [36, 37, 26],
    arenaSpawns: [
      { ct: { x: -0.4, y: 0.0, z: -18.0, yaw: Math.PI }, t: { x: 0.0, y: 1.5, z: 14.5, yaw: 0 } },
      { ct: { x: 29.0, y: 0.0, z: -14.0, yaw: Math.PI }, t: { x: 28.8, y: 0.0, z: 9.5, yaw: 0 } },
      { ct: { x: -24.0, y: 0.5, z: -33.0, yaw: Math.PI }, t: { x: -30.0, y: 1.5, z: -7.5, yaw: 0 } },
      { ct: { x: 26.5, y: 3.0, z: -33.5, yaw: -Math.PI * 0.55 }, t: { x: 10.5, y: 2.6, z: -13.0, yaw: 0.25 } },
    ],
    menuCam: { r: 28, cx: 4, cy: 13.5, cz: -6, lx: 6, ly: 2.0, lz: -12 },
    theme: {
      horizon: [0.94, 0.85, 0.70], midSky: [0.44, 0.70, 0.90], zenith: [0.16, 0.44, 0.78],
      fog: [0.91, 0.83, 0.69], fogDensity: 0.00009,
      sunCol: [1.32, 1.17, 0.95], dustCol: [1.0, 0.95, 0.80],
    },
    getCallout(x, y, z) {
      if (z > 32 && x > -18 && x < 18) return 'T SPAWN';
      if (z > 18 && z <= 32 && x >= -3.5 && x <= 3.5) return 'SUICIDE';
      if (z > 12 && z <= 22 && x >= 22.5) return 'LONG DOORS';
      if (z > 22 && x >= 18) return 'OUTSIDE LONG';
      if (x >= 27 && z >= -2.5 && z <= 11.5 && y < -0.2) return 'PIT (LONG A)';
      if (x >= 22.5 && z <= 12 && z > -16) return z > 1 ? 'LONG CORNER' : 'LONG A';
      if (x >= 18.5 && z <= -26 && y >= 2.3) return x > 32 ? 'GOOSE (A)' : 'BOMBSITE A';
      if (x >= 22 && z <= -16 && z > -26) return 'A RAMP / CROSS';
      if (x >= 7.5 && x <= 18.5 && z <= -15 && z >= -31 && y >= 2.0) return 'SHORT A';
      if (x >= 7.5 && x <= 13.5 && z > -15 && z <= 10 && y >= 1.8) return 'CATWALK';
      if (x >= 4 && x <= 21 && z <= -15 && z >= -28 && y < 2.1) return 'CT SPAWN';
      if (x >= -15 && x < 4 && z <= -15) return 'CT MID';
      if (x >= -6 && x <= 13.5 && z > -15 && z <= 18) return z > 9 ? 'TOP MID' : (z < -10 ? 'MID DOORS' : 'MID');
      if (x < -15 && z <= -14) return z < -29 ? 'B PLAT' : 'BOMBSITE B';
      if (x >= -22 && x < -6 && z >= -11 && z <= -2.5) return 'LOWER TUNNELS';
      if (x <= -21 && z > -14 && z <= 20) return 'UPPER TUNNELS';
      if (x < -18 && z > 20) return 'OUTSIDE B';
      return 'DE_DUST2';
    }
  };
  attachMapHelpers(map, (wp) => (wp.id === 25 || wp.id === 26 || wp.id === 27 || wp.id === 28) ? 0.3 : (wp.id === 8 ? -0.8 : 3.5));
  return map;
}

function attachMapHelpers(map, hintFn = null) {
  const { boxes, ramps, wpList } = map;
  map.getFloorY = (x, z, curY) => {
    let bestY = -10;
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i];
      if (!b.solid) continue;
      if (x >= b.x1 - 0.34 && x <= b.x2 + 0.34 && z >= b.z1 - 0.34 && z <= b.z2 + 0.34) {
        if (b.y2 <= curY + 0.62 && b.y2 > bestY) bestY = b.y2;
      }
    }
    for (let i = 0; i < ramps.length; i++) {
      const r = ramps[i];
      if (x >= r.x1 - 0.30 && x <= r.x2 + 0.30 && z >= r.z1 - 0.30 && z <= r.z2 + 0.30) {
        const y = sampleRampY(r, x, z);
        if (y <= curY + 0.72 && y > bestY) bestY = y;
      }
    }
    return bestY > -9 ? bestY : 0;
  };
  map.getFloorTex = (x, z, curY) => {
    let bestY = -10, bestTex = TEX_IDS.SAND_GROUND;
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i];
      if (!b.solid) continue;
      if (x >= b.x1 - 0.34 && x <= b.x2 + 0.34 && z >= b.z1 - 0.34 && z <= b.z2 + 0.34) {
        if (b.y2 <= curY + 0.62 && b.y2 > bestY) { bestY = b.y2; bestTex = b.tex; }
      }
    }
    for (let i = 0; i < ramps.length; i++) {
      const r = ramps[i];
      if (x >= r.x1 - 0.30 && x <= r.x2 + 0.30 && z >= r.z1 - 0.30 && z <= r.z2 + 0.30) {
        const y = sampleRampY(r, x, z);
        if (y <= curY + 0.72 && y > bestY) { bestY = y; bestTex = r.tex; }
      }
    }
    return bestTex;
  };
  for (const wp of wpList) {
    const hintY = hintFn ? hintFn(wp) : 4.5;
    wp.y = map.getFloorY(wp.x, wp.z, hintY);
  }
}

function buildGraphAdj(wpList, wpEdges) {
  const adj = wpList.map(() => []);
  for (const [a, b] of wpEdges) {
    const d = dist2D(wpList[a].x, wpList[a].z, wpList[b].x, wpList[b].z);
    adj[a].push({ to: b, cost: d });
    adj[b].push({ to: a, cost: d });
  }
  return adj;
}

/* --- MAP 2: DE_AZTEC (Iconic Maya Temple, Suspension Bridge, River & Double Doors) --- */
function buildAztecMap() {
  const boxes = [], ramps = [];
  const addBox = (x1, y1, z1, x2, y2, z2, tex, shade = 1.0, tile = 0.25, solid = true) => {
    if (x1 > x2) [x1, x2] = [x2, x1];
    if (y1 > y2) [y1, y2] = [y2, y1];
    if (z1 > z2) [z1, z2] = [z2, z1];
    boxes.push({ x1, y1, z1, x2, y2, z2, tex, shade, tile, solid });
  };
  const addRamp = (x1, z1, x2, z2, yLow, yHigh, dir, tex = TEX_IDS.RAMP_STEPS, shade = 0.94) => {
    if (x1 > x2) [x1, x2] = [x2, x1];
    if (z1 > z2) [z1, z2] = [z2, z1];
    ramps.push({ x1, z1, x2, z2, yLow, yHigh, dir, tex, shade });
  };
  const addCrate = (cx, y, cz, sx = 1.7, sy = 1.7, sz = 1.7) =>
    addBox(cx - sx/2, y, cz - sz/2, cx + sx/2, y + sy, cz + sz/2, TEX_IDS.WOOD_CRATE, 0.92, 1 / Math.max(sx, sy), true);

  // Outer Maya Temple Perimeter Walls
  addBox(-34, -4, -34,  34, 11, -32, TEX_IDS.AZTEC_STONE, 0.96, 0.18);
  addBox(-34, -4,  32,  34, 11,  34, TEX_IDS.AZTEC_STONE, 0.92, 0.18);
  addBox(-34, -4, -32, -32, 11,  32, TEX_IDS.AZTEC_STONE, 0.90, 0.18);
  addBox( 32, -4, -32,  34, 11,  32, TEX_IDS.AZTEC_STONE, 0.94, 0.18);

  // Distant Maya Ziggurat Pyramids outside playable bounds (visual atmosphere!)
  addBox(-44, 0, -44, -34, 10, -34, TEX_IDS.AZTEC_STONE, 0.88, 0.15, false);
  addBox(-42, 10, -42, -36, 17, -36, TEX_IDS.AZTEC_STONE, 0.92, 0.18, false);
  addBox( 34, 0, -44,  46, 11, -34, TEX_IDS.AZTEC_STONE, 0.90, 0.15, false);
  addBox( 36, 11, -42,  44, 19, -36, TEX_IDS.AZTEC_STONE, 0.94, 0.18, false);
  addBox( 34, 0,  16,  44, 14,  32, TEX_IDS.AZTEC_STONE, 0.86, 0.15, false);

  // River Bed Floor (Y = -2.0) running East-West across center (Z = -6..6)
  addBox(-32, -4.0, -32, 32, -2.0, 32, TEX_IDS.WATER_SURFACE, 0.92, 0.20);
  // North Temple Plateau (CT Side & Bombsites A/B, Y = 1.5, Z = -32..-6)
  addBox(-32, -2.0, -32, 32, 1.5, -6, TEX_IDS.AZTEC_GROUND, 0.96, 0.22);
  // South Temple Plateau (T Spawn & Bridge Room, Y = 1.5, Z = 6..32)
  addBox(-32, -2.0,  6,  32, 1.5,  32, TEX_IDS.AZTEC_GROUND, 0.94, 0.22);

  // Iconic Wooden Suspension Bridge across the River (X = -4..4, Z = -6..6, Y = 1.5)
  addBox(-4.2, 1.15, -6.2,  4.2, 1.5,  6.2, TEX_IDS.WOOD_BRIDGE, 0.96, 0.35);
  addBox(-4.2, 1.5, -6.0, -3.9, 2.35, 6.0, TEX_IDS.WOOD_DOOR, 0.88, 0.45); // Left bridge railing
  addBox( 3.9, 1.5, -6.0,  4.2, 2.35, 6.0, TEX_IDS.WOOD_DOOR, 0.88, 0.45); // Right bridge railing
  addBox(-4.2, 4.6, -6.0,  4.2, 5.0, -5.6, TEX_IDS.WOOD_DOOR, 0.84, 0.4, false); // Bridge arch beam N
  addBox(-4.2, 4.6,  5.6,  4.2, 5.0,  6.0, TEX_IDS.WOOD_DOOR, 0.84, 0.4, false); // Bridge arch beam S

  // Walkable Stone Ramps down into the River & back up on both flanks!
  addRamp(-28, -6, -22,  0, -2.0, 1.5, 'N', TEX_IDS.AZTEC_GROUND, 0.88); // West River -> North (B side)
  addRamp(-28,  0, -22,  6, -2.0, 1.5, 'S', TEX_IDS.AZTEC_GROUND, 0.88); // West River -> South (T side)
  addRamp( 22, -6,  28,  0, -2.0, 1.5, 'N', TEX_IDS.AZTEC_GROUND, 0.90); // East River -> North (A side)
  addRamp( 22,  0,  28,  6, -2.0, 1.5, 'S', TEX_IDS.AZTEC_GROUND, 0.90); // East River -> South (T side)
  // River cover boulders / pillars
  addBox(-12, -2.0, -1.5, -9.5, 0.6, 1.5, TEX_IDS.AZTEC_STONE, 0.85, 0.3);
  addBox(  9.5, -2.0, -1.5, 12.0, 0.6, 1.5, TEX_IDS.AZTEC_STONE, 0.85, 0.3);

  // Classic Aztec Double Doors Wall (West flank separating T from Site B, Z = -8..-6.8, X = -22..-8)
  addBox(-22, 1.5, -8.0, -17.0, 6.2, -6.8, TEX_IDS.AZTEC_STONE, 0.92, 0.22);
  addBox(-13.0, 1.5, -8.0, -4.2, 6.2, -6.8, TEX_IDS.AZTEC_STONE, 0.92, 0.22);
  addBox(-17.0, 4.6, -8.0, -13.0, 6.2, -6.8, TEX_IDS.AZTEC_STONE, 0.90, 0.25);
  addBox(-17.2, 1.5, -9.3, -16.8, 4.5, -7.8, TEX_IDS.WOOD_DOOR, 0.92, 0.45);
  addBox(-13.2, 1.5, -9.3, -12.8, 4.5, -7.8, TEX_IDS.WOOD_DOOR, 0.92, 0.45);

  // Central Temple Divider separating CT Spawn, Site A (East) and Site B (West)
  addBox(-8, 1.5, -24, -4, 7.5, -13, TEX_IDS.AZTEC_STONE, 0.94, 0.2);
  addBox( 4, 1.5, -24,  8, 7.5, -13, TEX_IDS.AZTEC_STONE, 0.94, 0.2);
  // T Side Temple House framing Bridge Entrance
  addBox(-16, 1.5, 12, -5.5, 7.2, 20, TEX_IDS.AZTEC_STONE, 0.92, 0.2);
  addBox(  5.5, 1.5, 12, 16, 7.2, 20, TEX_IDS.AZTEC_STONE, 0.92, 0.2);

  // Bombsite A (East Courtyard, X = 12..28, Z = -28..-12)
  addBox(18.5, 1.52, -21.5, 22.5, 1.55, -17.5, TEX_IDS.SITE_A, 1.0, 0.25, false);
  addBox(19.0, 4.0, -31.95, 22.0, 7.0, -31.82, TEX_IDS.SITE_A, 1.0, 0.33, false);
  addCrate(16.0, 1.5, -19.5, 2.0, 2.0, 2.0);
  addCrate(16.0, 3.5, -19.5, 1.4, 1.4, 1.4);
  addCrate(25.5, 1.5, -23.0, 1.9, 1.8, 1.9);
  addBox(27.5, 1.5, -14.0, 30.0, 3.4, -11.5, TEX_IDS.AZTEC_STONE, 0.95, 0.3);

  // Bombsite B (West Courtyard, X = -28..-12, Z = -28..-12)
  addBox(-22.5, 1.52, -21.5, -18.5, 1.55, -17.5, TEX_IDS.SITE_B, 1.0, 0.25, false);
  addBox(-22.0, 4.0, -31.95, -19.0, 7.0, -31.82, TEX_IDS.SITE_B, 1.0, 0.33, false);
  addCrate(-16.0, 1.5, -20.5, 2.0, 2.0, 2.0);
  addCrate(-25.0, 1.5, -24.5, 1.9, 1.9, 1.9);
  addBox(-29.0, 1.5, -16.0, -26.5, 3.6, -13.5, TEX_IDS.AZTEC_STONE, 0.92, 0.3);

  // CT & T Spawn tactical cover crates
  addCrate( 0.0, 1.5, -24.0, 1.8, 1.8, 1.8);
  addCrate(-10.5, 1.5, 24.0, 1.8, 1.7, 1.8);
  addCrate( 10.5, 1.5, 24.0, 1.8, 1.7, 1.8);

  const palms = [
    { x: -29.5, y: 1.5, z: -29.5, h: 6.5 },
    { x:  29.5, y: 1.5, z: -29.5, h: 6.2 },
    { x: -29.5, y: 1.5, z:  28.5, h: 6.0 },
    { x:  29.5, y: 1.5, z:  28.5, h: 6.4 },
    { x:  13.0, y: -2.0, z:   0.0, h: 7.4 },
    { x: -13.0, y: -2.0, z:   0.0, h: 7.2 },
  ];

  const sites = {
    A: { name: 'A', x: 20.5, y: 1.5, z: -19.5, radius: 5.5 },
    B: { name: 'B', x: -20.5, y: 1.5, z: -19.5, radius: 5.5 },
  };
  const spawns = {
    CT: [
      { x: -4.0, y: 1.5, z: -28.0, yaw: Math.PI },
      { x:  0.0, y: 1.5, z: -29.0, yaw: Math.PI },
      { x:  4.0, y: 1.5, z: -28.0, yaw: Math.PI },
      { x: -2.0, y: 1.5, z: -26.0, yaw: Math.PI },
      { x:  2.0, y: 1.5, z: -26.0, yaw: Math.PI },
    ],
    T: [
      { x: -4.0, y: 1.5, z: 27.0, yaw: 0 },
      { x:  0.0, y: 1.5, z: 28.5, yaw: 0 },
      { x:  4.0, y: 1.5, z: 27.0, yaw: 0 },
      { x: -2.0, y: 1.5, z: 24.5, yaw: 0 },
      { x:  2.0, y: 1.5, z: 24.5, yaw: 0 },
    ]
  };
  const wpList = [
    { id:0,  x:  0.0, z: 26.0 }, // T Spawn
    { id:1,  x:  0.0, z: 14.0 }, // Bridge South
    { id:2,  x:  0.0, z:  0.0 }, // Bridge Center
    { id:3,  x:  0.0, z:-12.0 }, // Bridge North
    { id:4,  x:  0.0, z:-27.5 }, // CT Spawn
    { id:5,  x:-24.5, z: 16.0 }, // T West
    { id:6,  x:-25.0, z:  0.0 }, // River West
    { id:7,  x:-24.5, z:-11.0 }, // B Ramp Top
    { id:8,  x:-15.0, z:-11.5 }, // B Double Doors
    { id:9,  x:-20.5, z:-19.5 }, // Site B
    { id:10, x:-14.0, z:-27.5 }, // CT -> B
    { id:11, x: 24.5, z: 16.0 }, // T East
    { id:12, x: 25.0, z:  0.0 }, // River East
    { id:13, x: 24.5, z:-11.0 }, // A Ramp Top
    { id:14, x: 20.5, z:-19.5 }, // Site A
    { id:15, x: 14.0, z:-27.5 }, // CT -> A
    { id:16, x:-15.0, z:  0.0 }, // River Mid-W
    { id:17, x: 15.0, z:  0.0 }, // River Mid-E
  ];
  const wpEdges = [
    [0,1],[1,2],[2,3],[3,4],[0,5],[5,6],[6,7],[7,8],[7,9],[8,9],[9,10],[10,4],[3,8],
    [0,11],[11,12],[12,13],[13,14],[14,15],[15,4],[3,13],[6,16],[16,17],[17,12]
  ];
  const map = {
    id: 'de_aztec', name: 'de_aztec',
    boxes, ramps, sites, spawns, wpList, adj: buildGraphAdj(wpList, wpEdges), palms, domes: [],
    bounds: { xMin: -31.4, xMax: 31.4, zMin: -31.4, zMax: 31.4 },
    siteAWP: 14, siteBWP: 9,
    defWPsA: [13, 14, 15], defWPsB: [7, 8, 9, 10],
    ctHoldWPs: [3, 14, 9, 8, 13],
    tAttackA: [14, 13, 3], tAttackB: [9, 8, 7],
    arenaSpawns: [
      { ct: { x: 0.0, y: 1.5, z: -13.0, yaw: Math.PI }, t: { x: 0.0, y: 1.5, z: 13.0, yaw: 0 } },
      { ct: { x: 22.0, y: 1.5, z: -22.0, yaw: Math.PI }, t: { x: 24.5, y: 1.5, z: 12.0, yaw: 0 } },
      { ct: { x: -21.0, y: 1.5, z: -22.0, yaw: Math.PI }, t: { x: -24.5, y: 1.5, z: 12.0, yaw: 0 } },
    ],
    menuCam: { r: 24, cx: 0, cy: 13.0, cz: 0, lx: 0, ly: 1.5, lz: -2 },
    theme: {
      horizon: [0.64, 0.74, 0.68], midSky: [0.42, 0.56, 0.58], zenith: [0.22, 0.34, 0.42],
      fog: [0.58, 0.68, 0.63], fogDensity: 0.00022,
      sunCol: [1.05, 1.08, 0.96], dustCol: [0.80, 0.95, 0.82],
    },
    getCallout(x, y, z) {
      if (y < 0.2) return 'RIVIÈRE (WATER)';
      if (Math.abs(x) <= 5 && Math.abs(z) <= 7) return 'PONT SUSPENDU';
      if (z < -24 && Math.abs(x) < 10) return 'CT SPAWN';
      if (z > 20 && Math.abs(x) < 12) return 'T SPAWN';
      if (x > 10 && z < -8) return 'BOMBSITE A';
      if (x < -10 && z < -8) return z > -13 ? 'DOUBLE PORTES B' : 'BOMBSITE B';
      if (x > 14 && z > 6) return 'COULOIR EST';
      if (x < -14 && z > 6) return 'COULOIR OUEST';
      return 'DE_AZTEC';
    }
  };
  attachMapHelpers(map, (wp) => (wp.id === 6 || wp.id === 12 || wp.id === 16 || wp.id === 17) ? -1.5 : 3.0);
  return map;
}

/* --- MAP 3: FY_ICEWORLD (Cult CS:Source LAN Arena — 4 Ice Pillars & Snow) --- */
function buildIceworldMap() {
  const boxes = [], ramps = [];
  const addBox = (x1, y1, z1, x2, y2, z2, tex, shade = 1.0, tile = 0.25, solid = true) => {
    if (x1 > x2) [x1, x2] = [x2, x1];
    if (y1 > y2) [y1, y2] = [y2, y1];
    if (z1 > z2) [z1, z2] = [z2, z1];
    boxes.push({ x1, y1, z1, x2, y2, z2, tex, shade, tile, solid });
  };

  // Perimeter Ice Arena Walls
  addBox(-24, -2, -24,  24, 9, -22, TEX_IDS.ICE_WALL, 1.0, 0.22);
  addBox(-24, -2,  22,  24, 9,  24, TEX_IDS.ICE_WALL, 0.96, 0.22);
  addBox(-24, -2, -22, -22, 9,  22, TEX_IDS.ICE_WALL, 0.94, 0.22);
  addBox( 22, -2, -22,  24, 9,  22, TEX_IDS.ICE_WALL, 0.98, 0.22);

  // Crisp Snow Base Floor (Y = 0)
  addBox(-22, -2.0, -22, 22, 0.0, 22, TEX_IDS.SNOW_GROUND, 1.0, 0.24);

  // The 4 Iconic fy_iceworld Giant Ice Pillars!
  const pillars = [[-10.5, -10.5], [10.5, -10.5], [-10.5, 10.5], [10.5, 10.5]];
  for (const [px, pz] of pillars) {
    addBox(px - 4.2, 0, pz - 4.2, px + 4.2, 6.2, pz + 4.2, TEX_IDS.ICE_WALL, 1.0, 0.25);
    addBox(px - 4.4, 6.2, pz - 4.4, px + 4.4, 6.7, pz + 4.4, TEX_IDS.SNOW_GROUND, 1.05, 0.25, false);
  }

  // Central Raised Ice Cover & Tactical Mid Crates
  addBox(-2.2, 0, -2.2, 2.2, 1.35, 2.2, TEX_IDS.ICE_WALL, 1.02, 0.35);
  addBox(-1.1, 1.35, -1.1, 1.1, 2.25, 1.1, TEX_IDS.ICE_WALL, 1.05, 0.4);
  // Spawn tactical peek walls (North CT & South T)
  addBox(-4.5, 0, -15.5, 4.5, 1.45, -14.3, TEX_IDS.ICE_WALL, 0.98, 0.35);
  addBox(-4.5, 0,  14.3, 4.5, 1.45,  15.5, TEX_IDS.ICE_WALL, 0.98, 0.35);
  // Side flank ice blocks
  addBox(-19.5, 0, -1.6, -16.8, 1.6, 1.6, TEX_IDS.ICE_WALL, 0.96, 0.35);
  addBox( 16.8, 0, -1.6,  19.5, 1.6, 1.6, TEX_IDS.ICE_WALL, 0.96, 0.35);

  // Site A (East) & Site B (West) decals so 5v5 C4 works smoothly too!
  addBox( 11.0, 0.02, -2.0,  15.0, 0.05, 2.0, TEX_IDS.SITE_A, 1.0, 0.25, false);
  addBox(-15.0, 0.02, -2.0, -11.0, 0.05, 2.0, TEX_IDS.SITE_B, 1.0, 0.25, false);

  const sites = {
    A: { name: 'A', x: 13.0, y: 0.0, z: 0.0, radius: 4.5 },
    B: { name: 'B', x: -13.0, y: 0.0, z: 0.0, radius: 4.5 },
  };
  const spawns = {
    CT: [
      { x: -6.0, y: 0.0, z: -18.5, yaw: Math.PI },
      { x: -3.0, y: 0.0, z: -19.5, yaw: Math.PI },
      { x:  0.0, y: 0.0, z: -18.5, yaw: Math.PI },
      { x:  3.0, y: 0.0, z: -19.5, yaw: Math.PI },
      { x:  6.0, y: 0.0, z: -18.5, yaw: Math.PI },
    ],
    T: [
      { x: -6.0, y: 0.0, z: 18.5, yaw: 0 },
      { x: -3.0, y: 0.0, z: 19.5, yaw: 0 },
      { x:  0.0, y: 0.0, z: 18.5, yaw: 0 },
      { x:  3.0, y: 0.0, z: 19.5, yaw: 0 },
      { x:  6.0, y: 0.0, z: 18.5, yaw: 0 },
    ]
  };
  const wpList = [
    { id:0,  x:  0.0, z:-18.0 }, // CT Center
    { id:1,  x:-18.5, z:-18.0 }, // CT NW
    { id:2,  x: 18.5, z:-18.0 }, // CT NE
    { id:3,  x:  0.0, z:-10.0 }, // Mid North
    { id:4,  x:-18.5, z: -5.0 }, // West N
    { id:5,  x: 18.5, z: -5.0 }, // East N
    { id:6,  x:-12.0, z:  0.0 }, // Site B West Cross
    { id:7,  x: 12.0, z:  0.0 }, // Site A East Cross
    { id:8,  x:  0.0, z:  5.0 }, // Center S
    { id:9,  x:  0.0, z: -5.0 }, // Center N
    { id:10, x:-18.5, z:  5.0 }, // West S
    { id:11, x: 18.5, z:  5.0 }, // East S
    { id:12, x:  0.0, z: 10.0 }, // Mid South
    { id:13, x:-18.5, z: 18.0 }, // T SW
    { id:14, x: 18.5, z: 18.0 }, // T SE
    { id:15, x:  0.0, z: 18.0 }, // T Center
  ];
  const wpEdges = [
    [0,1],[0,2],[0,3],[1,4],[2,5],[3,9],[4,6],[5,7],[6,9],[7,9],[6,8],[7,8],
    [6,10],[7,11],[8,12],[10,13],[11,14],[12,15],[13,15],[14,15],[4,10],[5,11]
  ];
  const map = {
    id: 'fy_iceworld', name: 'fy_iceworld',
    boxes, ramps, sites, spawns, wpList, adj: buildGraphAdj(wpList, wpEdges), palms: [], domes: [],
    bounds: { xMin: -21.4, xMax: 21.4, zMin: -21.4, zMax: 21.4 },
    siteAWP: 7, siteBWP: 6,
    defWPsA: [5, 7, 11], defWPsB: [4, 6, 10],
    ctHoldWPs: [3, 6, 7, 4, 5],
    tAttackA: [7, 11, 8], tAttackB: [6, 10, 8],
    arenaSpawns: [
      { ct: { x: 0.0, y: 0.0, z: -18.0, yaw: Math.PI }, t: { x: 0.0, y: 0.0, z: 18.0, yaw: 0 } },
      { ct: { x: -18.5, y: 0.0, z: -16.0, yaw: Math.PI }, t: { x: -18.5, y: 0.0, z: 16.0, yaw: 0 } },
      { ct: { x:  18.5, y: 0.0, z: -16.0, yaw: Math.PI }, t: { x:  18.5, y: 0.0, z: 16.0, yaw: 0 } },
    ],
    menuCam: { r: 22, cx: 0, cy: 11.5, cz: 0, lx: 0, ly: 1.5, lz: 0 },
    theme: {
      horizon: [0.84, 0.93, 0.98], midSky: [0.48, 0.76, 0.96], zenith: [0.16, 0.44, 0.78],
      fog: [0.80, 0.90, 0.96], fogDensity: 0.00010,
      sunCol: [1.14, 1.18, 1.24], dustCol: [0.95, 0.98, 1.0],
    },
    getCallout(x, y, z) {
      if (z < -15) return 'CT SPAWN (GLACE)';
      if (z > 15) return 'T SPAWN (GLACE)';
      if (Math.abs(x) < 5 && Math.abs(z) < 5) return 'CENTRE GLACE';
      if (x > 8) return 'AILE EST (SITE A)';
      if (x < -8) return 'AILE OUEST (SITE B)';
      return 'FY_ICEWORLD';
    }
  };
  attachMapHelpers(map);
  return map;
}

/* --- MAP 4: AIM_MAP (Classic CS:Source Competitive Aim & 1v1 Arena) --- */
function buildAimMap() {
  const boxes = [], ramps = [];
  const addBox = (x1, y1, z1, x2, y2, z2, tex, shade = 1.0, tile = 0.25, solid = true) => {
    if (x1 > x2) [x1, x2] = [x2, x1];
    if (y1 > y2) [y1, y2] = [y2, y1];
    if (z1 > z2) [z1, z2] = [z2, z1];
    boxes.push({ x1, y1, z1, x2, y2, z2, tex, shade, tile, solid });
  };
  const addRamp = (x1, z1, x2, z2, yLow, yHigh, dir, tex = TEX_IDS.RAMP_STEPS, shade = 0.96) => {
    if (x1 > x2) [x1, x2] = [x2, x1];
    if (z1 > z2) [z1, z2] = [z2, z1];
    ramps.push({ x1, z1, x2, z2, yLow, yHigh, dir, tex, shade });
  };
  const addCrate = (cx, y, cz, sx = 1.8, sy = 1.8, sz = 1.8) =>
    addBox(cx - sx/2, y, cz - sz/2, cx + sx/2, y + sy, cz + sz/2, TEX_IDS.WOOD_CRATE, 0.96, 1 / Math.max(sx, sy), true);

  // Industrial Brick Arena Walls
  addBox(-22, -2, -26,  22, 9, -24, TEX_IDS.BRICK_WALL, 0.98, 0.22);
  addBox(-22, -2,  24,  22, 9,  26, TEX_IDS.BRICK_WALL, 0.94, 0.22);
  addBox(-22, -2, -24, -20, 9,  24, TEX_IDS.BRICK_WALL, 0.92, 0.22);
  addBox( 20, -2, -24,  22, 9,  24, TEX_IDS.BRICK_WALL, 0.96, 0.22);

  // Tactical Concrete Floor
  addBox(-20, -2.0, -24, 20, 0.0, 24, TEX_IDS.CONCRETE_FLOOR, 1.0, 0.24);

  // Iconic Symmetrical Aim Walls (Two tall cover walls on each side + center gap!)
  for (const s of [-1, 1]) {
    addBox(-12.5, 0, s * 10.5 - 0.8, -4.5, 2.8, s * 10.5 + 0.8, TEX_IDS.BRICK_WALL, 0.96, 0.28);
    addBox(  4.5, 0, s * 10.5 - 0.8, 12.5, 2.8, s * 10.5 + 0.8, TEX_IDS.BRICK_WALL, 0.96, 0.28);
    // Headglitch peek boxes
    addCrate(-13.5, 0, s * 15.0, 1.8, 1.35, 1.8);
    addCrate( 13.5, 0, s * 15.0, 1.8, 1.35, 1.8);
    addCrate(  0.0, 0, s * 16.5, 2.0, 1.8, 2.0);
  }

  // Central Crate Complex
  addCrate( 0.0, 0,  0.0, 2.4, 2.2, 2.4);
  addCrate(-3.6, 0, -2.4, 1.7, 1.7, 1.7);
  addCrate( 3.6, 0,  2.4, 1.7, 1.7, 1.7);
  addCrate(-3.6, 0,  2.4, 1.5, 1.2, 1.5);
  addCrate( 3.6, 0, -2.4, 1.5, 1.2, 1.5);

  // Elevated West & East Sniper Walkways (Y = 2.2) with Dual Ramps
  for (const sx of [-1, 1]) {
    const x1 = sx < 0 ? -20 : 16.2, x2 = sx < 0 ? -16.2 : 20;
    addBox(x1, 0, -5, x2, 2.2, 5, TEX_IDS.CONCRETE_FLOOR, 0.96, 0.25);
    addRamp(x1, -11, x2, -5, 0.0, 2.2, 'S', TEX_IDS.RAMP_STEPS, 0.95);
    addRamp(x1,   5, x2, 11, 0.0, 2.2, 'N', TEX_IDS.RAMP_STEPS, 0.95);
    // Low balcony parapet
    const px1 = sx < 0 ? -16.6 : 16.2, px2 = sx < 0 ? -16.2 : 16.6;
    addBox(px1, 2.2, -4.5, px2, 3.2, 4.5, TEX_IDS.METAL_BLUE, 0.95, 0.35);
  }

  // Sites A & B on East/West mid lanes
  addBox( 9.5, 0.02, -2.0,  13.5, 0.05, 2.0, TEX_IDS.SITE_A, 1.0, 0.25, false);
  addBox(-13.5, 0.02, -2.0, -9.5, 0.05, 2.0, TEX_IDS.SITE_B, 1.0, 0.25, false);

  const sites = {
    A: { name: 'A', x: 11.5, y: 0.0, z: 0.0, radius: 4.5 },
    B: { name: 'B', x: -11.5, y: 0.0, z: 0.0, radius: 4.5 },
  };
  const spawns = {
    CT: [
      { x: -8.0, y: 0.0, z: -20.5, yaw: Math.PI },
      { x: -4.0, y: 0.0, z: -21.0, yaw: Math.PI },
      { x:  0.0, y: 0.0, z: -20.5, yaw: Math.PI },
      { x:  4.0, y: 0.0, z: -21.0, yaw: Math.PI },
      { x:  8.0, y: 0.0, z: -20.5, yaw: Math.PI },
    ],
    T: [
      { x: -8.0, y: 0.0, z: 20.5, yaw: 0 },
      { x: -4.0, y: 0.0, z: 21.0, yaw: 0 },
      { x:  0.0, y: 0.0, z: 20.5, yaw: 0 },
      { x:  4.0, y: 0.0, z: 21.0, yaw: 0 },
      { x:  8.0, y: 0.0, z: 20.5, yaw: 0 },
    ]
  };
  const wpList = [
    { id:0,  x:  0.0, z:-20.0 },
    { id:1,  x:-10.0, z:-17.0 },
    { id:2,  x: 10.0, z:-17.0 },
    { id:3,  x:  0.0, z:-10.0 },
    { id:4,  x:-18.0, z:  0.0 }, // West Catwalk
    { id:5,  x: 18.0, z:  0.0 }, // East Catwalk
    { id:6,  x:-10.0, z:  0.0 }, // Site B
    { id:7,  x: 10.0, z:  0.0 }, // Site A
    { id:8,  x:  0.0, z: 10.0 },
    { id:9,  x:-10.0, z: 17.0 },
    { id:10, x: 10.0, z: 17.0 },
    { id:11, x:  0.0, z: 20.0 },
  ];
  const wpEdges = [
    [0,1],[0,2],[0,3],[1,4],[1,6],[2,5],[2,7],[3,6],[3,7],[4,9],[5,10],
    [6,8],[7,8],[6,9],[7,10],[8,11],[9,11],[10,11],[3,8]
  ];
  const map = {
    id: 'aim_map', name: 'aim_map',
    boxes, ramps, sites, spawns, wpList, adj: buildGraphAdj(wpList, wpEdges), palms: [], domes: [],
    bounds: { xMin: -19.4, xMax: 19.4, zMin: -23.4, zMax: 23.4 },
    siteAWP: 7, siteBWP: 6,
    defWPsA: [2, 5, 7], defWPsB: [1, 4, 6],
    ctHoldWPs: [3, 6, 7, 4, 5],
    tAttackA: [7, 5, 8], tAttackB: [6, 4, 8],
    arenaSpawns: [
      { ct: { x: 0.0, y: 0.0, z: -20.0, yaw: Math.PI }, t: { x: 0.0, y: 0.0, z: 20.0, yaw: 0 } },
      { ct: { x: -10.0, y: 0.0, z: -18.0, yaw: Math.PI }, t: { x: 10.0, y: 0.0, z: 18.0, yaw: 0 } },
      { ct: { x:  10.0, y: 0.0, z: -18.0, yaw: Math.PI }, t: { x: -10.0, y: 0.0, z: 18.0, yaw: 0 } },
    ],
    menuCam: { r: 21, cx: 0, cy: 11.0, cz: 0, lx: 0, ly: 1.4, lz: 0 },
    theme: {
      horizon: [0.94, 0.72, 0.54], midSky: [0.58, 0.64, 0.78], zenith: [0.22, 0.30, 0.52],
      fog: [0.86, 0.72, 0.60], fogDensity: 0.00011,
      sunCol: [1.24, 1.02, 0.82], dustCol: [1.0, 0.88, 0.72],
    },
    getCallout(x, y, z) {
      if (z < -15) return 'CAMP CT';
      if (z > 15) return 'CAMP T';
      if (x < -15 && y > 1.5) return 'PASSERELLE OUEST';
      if (x > 15 && y > 1.5) return 'PASSERELLE EST';
      if (Math.abs(x) < 6 && Math.abs(z) < 6) return 'CENTRE CAISSES';
      return x > 0 ? 'COULOIR A' : 'COULOIR B';
    }
  };
  attachMapHelpers(map);
  return map;
}

/* --- MAP 5: AWP_LEGO_2 (Legendary CS:Source Colorful Lego Sniper Arena) --- */
function buildAwpLego2Map() {
  const boxes = [], ramps = [];
  const addBox = (x1, y1, z1, x2, y2, z2, tex, shade = 1.0, tile = 0.28, solid = true) => {
    if (x1 > x2) [x1, x2] = [x2, x1];
    if (y1 > y2) [y1, y2] = [y2, y1];
    if (z1 > z2) [z1, z2] = [z2, z1];
    boxes.push({ x1, y1, z1, x2, y2, z2, tex, shade, tile, solid });
  };
  const addRamp = (x1, z1, x2, z2, yLow, yHigh, dir, tex = TEX_IDS.LEGO_YELLOW, shade = 0.98) => {
    if (x1 > x2) [x1, x2] = [x2, x1];
    if (z1 > z2) [z1, z2] = [z2, z1];
    ramps.push({ x1, z1, x2, z2, yLow, yHigh, dir, tex, shade });
  };

  // Bright Lego Perimeter Walls (Red & Blue)
  addBox(-24, -2, -28,  24, 10, -26, TEX_IDS.LEGO_BLUE, 0.96, 0.25);
  addBox(-24, -2,  26,  24, 10,  28, TEX_IDS.LEGO_RED,  0.96, 0.25);
  addBox(-24, -2, -26, -22, 10,  26, TEX_IDS.LEGO_YELLOW, 0.94, 0.25);
  addBox( 22, -2, -26,  24, 10,  26, TEX_IDS.LEGO_YELLOW, 0.98, 0.25);

  // Classic Lego Green Studded Baseplate Floor (Y = 0)
  addBox(-22, -2.0, -26, 22, 0.0, 26, TEX_IDS.LEGO_GREEN, 1.0, 0.28);

  // Central Iconic Elevated Sniper Tower (Y = 3.2) + 4 Walkable Ramps!
  addBox(-4.2, 0, -4.2, 4.2, 3.2, 4.2, TEX_IDS.LEGO_YELLOW, 1.0, 0.30);
  // Tower corner cover battlements (peek angles!)
  addBox(-4.2, 3.2, -4.2, -2.0, 4.5, -2.0, TEX_IDS.LEGO_RED,  1.0, 0.35);
  addBox( 2.0, 3.2, -4.2,  4.2, 4.5, -2.0, TEX_IDS.LEGO_BLUE, 1.0, 0.35);
  addBox(-4.2, 3.2,  2.0, -2.0, 4.5,  4.2, TEX_IDS.LEGO_BLUE, 1.0, 0.35);
  addBox( 2.0, 3.2,  2.0,  4.2, 4.5,  4.2, TEX_IDS.LEGO_RED,  1.0, 0.35);
  // East & West ramps up to the Central Tower
  addRamp(-11.2, -2.2, -4.2, 2.2, 0.0, 3.2, 'E', TEX_IDS.LEGO_YELLOW, 0.96);
  addRamp(  4.2, -2.2, 11.2, 2.2, 0.0, 3.2, 'W', TEX_IDS.LEGO_YELLOW, 0.96);

  // Symmetrical CT (North) & T (South) Spawn Bunkers, Sniping Walls & Headglitch Bricks
  for (const s of [-1, 1]) {
    const teamTex = s < 0 ? TEX_IDS.LEGO_BLUE : TEX_IDS.LEGO_RED;
    const altTex  = s < 0 ? TEX_IDS.LEGO_YELLOW : TEX_IDS.LEGO_YELLOW;
    // Left & Right tall Lego peek towers near spawns
    addBox(-14.5, 0, s * 13.5 - 1.5, -8.5, 3.4, s * 13.5 + 1.5, teamTex, 0.98, 0.32);
    addBox(  8.5, 0, s * 13.5 - 1.5, 14.5, 3.4, s * 13.5 + 1.5, teamTex, 0.98, 0.32);
    // Mid-lane spawn cover wall (crouch/peek height)
    addBox(-3.5, 0, s * 15.5 - 1.0, 3.5, 1.85, s * 15.5 + 1.0, altTex, 1.0, 0.35);
    // Raised spawn sniper ledges on flanks (Y = 1.8) + quick step ramp
    addBox(-22, 0, s * 18.0 - 2.5, -16.5, 1.8, s * 18.0 + 2.5, teamTex, 0.96, 0.32);
    addBox( 16.5, 0, s * 18.0 - 2.5,  22, 1.8, s * 18.0 + 2.5, teamTex, 0.96, 0.32);
    addRamp(-16.5, s * 18.0 - 2.2, -13.0, s * 18.0 + 2.2, 0.0, 1.8, 'W', altTex, 0.96);
    addRamp( 13.0, s * 18.0 - 2.2,  16.5, s * 18.0 + 2.2, 0.0, 1.8, 'E', altTex, 0.96);
    // Low flank cover bricks
    addBox(-17.5, 0, s * 7.5 - 1.2, -14.5, 1.5, s * 7.5 + 1.2, TEX_IDS.LEGO_RED, 0.96, 0.38);
    addBox( 14.5, 0, s * 7.5 - 1.2,  17.5, 1.5, s * 7.5 + 1.2, TEX_IDS.LEGO_BLUE, 0.96, 0.38);
  }

  // Bombsite A (East) & B (West) decals for 5v5/2v2 C4 compatibility
  addBox( 13.5, 0.02, -2.0,  17.5, 0.05, 2.0, TEX_IDS.SITE_A, 1.0, 0.25, false);
  addBox(-17.5, 0.02, -2.0, -13.5, 0.05, 2.0, TEX_IDS.SITE_B, 1.0, 0.25, false);

  const sites = {
    A: { name: 'A', x: 15.5, y: 0.0, z: 0.0, radius: 4.5 },
    B: { name: 'B', x: -15.5, y: 0.0, z: 0.0, radius: 4.5 },
  };
  const spawns = {
    CT: [
      { x: -8.0, y: 0.0, z: -22.5, yaw: Math.PI },
      { x: -4.0, y: 0.0, z: -23.0, yaw: Math.PI },
      { x:  0.0, y: 0.0, z: -22.5, yaw: Math.PI },
      { x:  4.0, y: 0.0, z: -23.0, yaw: Math.PI },
      { x:  8.0, y: 0.0, z: -22.5, yaw: Math.PI },
    ],
    T: [
      { x: -8.0, y: 0.0, z: 22.5, yaw: 0 },
      { x: -4.0, y: 0.0, z: 23.0, yaw: 0 },
      { x:  0.0, y: 0.0, z: 22.5, yaw: 0 },
      { x:  4.0, y: 0.0, z: 23.0, yaw: 0 },
      { x:  8.0, y: 0.0, z: 22.5, yaw: 0 },
    ]
  };
  const wpList = [
    { id:0,  x:  0.0, z:-22.0 },
    { id:1,  x:-11.5, z:-19.5 },
    { id:2,  x: 11.5, z:-19.5 },
    { id:3,  x:  0.0, z:-10.0 },
    { id:4,  x:-15.5, z:  0.0 }, // Site B West
    { id:5,  x:  0.0, z:  0.0 }, // Central Sniper Tower Top
    { id:6,  x: 15.5, z:  0.0 }, // Site A East
    { id:7,  x:  0.0, z: 10.0 },
    { id:8,  x:-11.5, z: 19.5 },
    { id:9,  x: 11.5, z: 19.5 },
    { id:10, x:  0.0, z: 22.0 },
  ];
  const wpEdges = [
    [0,1],[0,2],[0,3],[1,4],[2,6],[3,4],[3,6],[4,5],[5,6],
    [4,7],[6,7],[4,8],[6,9],[7,10],[8,10],[9,10]
  ];
  const map = {
    id: 'awp_lego_2', name: 'awp_lego_2',
    boxes, ramps, sites, spawns, wpList, adj: buildGraphAdj(wpList, wpEdges), palms: [], domes: [],
    bounds: { xMin: -21.4, xMax: 21.4, zMin: -25.4, zMax: 25.4 },
    siteAWP: 6, siteBWP: 4,
    defWPsA: [2, 5, 6], defWPsB: [1, 4, 5],
    ctHoldWPs: [5, 3, 4, 6, 1],
    tAttackA: [6, 5, 7], tAttackB: [4, 5, 7],
    arenaSpawns: [
      { ct: { x: 0.0, y: 0.0, z: -22.5, yaw: Math.PI }, t: { x: 0.0, y: 0.0, z: 22.5, yaw: 0 } },
      { ct: { x: -18.5, y: 1.8, z: -18.0, yaw: Math.PI }, t: { x: 18.5, y: 1.8, z: 18.0, yaw: 0 } },
      { ct: { x:  18.5, y: 1.8, z: -18.0, yaw: Math.PI }, t: { x: -18.5, y: 1.8, z: 18.0, yaw: 0 } },
    ],
    menuCam: { r: 23, cx: 0, cy: 13.0, cz: 0, lx: 0, ly: 2.2, lz: 0 },
    theme: {
      horizon: [0.80, 0.92, 1.0], midSky: [0.36, 0.68, 0.98], zenith: [0.10, 0.36, 0.82],
      fog: [0.76, 0.88, 0.98], fogDensity: 0.00008,
      sunCol: [1.22, 1.18, 1.08], dustCol: [1.0, 0.98, 0.88],
    },
    getCallout(x, y, z) {
      if (Math.abs(x) < 5 && Math.abs(z) < 5 && y > 2.2) return 'TOUR CENTRALE LEGO';
      if (z < -17) return 'CAMP BLEU (CT)';
      if (z > 17) return 'CAMP ROUGE (T)';
      if (x > 10) return 'FLANC EST (A)';
      if (x < -10) return 'FLANC OUEST (B)';
      return 'AWP_LEGO_2';
    }
  };
  attachMapHelpers(map, (wp) => (wp.id === 5 ? 4.5 : 2.5));
  return map;
}

/* --- MAP 6: DE_INFERNO (Iconic Italian Village — Banana, Fountain B, Balcony A, Mid) --- */
function buildInfernoMap() {
  const boxes = [], ramps = [];
  const addBox = (x1, y1, z1, x2, y2, z2, tex, shade = 1.0, tile = 0.24, solid = true) => {
    if (x1 > x2) [x1, x2] = [x2, x1];
    if (y1 > y2) [y1, y2] = [y2, y1];
    if (z1 > z2) [z1, z2] = [z2, z1];
    boxes.push({ x1, y1, z1, x2, y2, z2, tex, shade, tile, solid });
  };
  const addRamp = (x1, z1, x2, z2, yLow, yHigh, dir, tex = TEX_IDS.RAMP_STEPS, shade = 0.96) => {
    if (x1 > x2) [x1, x2] = [x2, x1];
    if (z1 > z2) [z1, z2] = [z2, z1];
    ramps.push({ x1, z1, x2, z2, yLow, yHigh, dir, tex, shade });
  };
  const addCrate = (cx, y, cz, sx = 1.7, sy = 1.7, sz = 1.7) =>
    addBox(cx - sx/2, y, cz - sz/2, cx + sx/2, y + sy, cz + sz/2, TEX_IDS.WOOD_CRATE, 0.96, 1 / Math.max(sx, sy), true);

  // Outer Village Perimeter Walls + Tuscan Bell Towers in Skyline
  addBox(-34, -2, -34,  34, 11, -32, TEX_IDS.INFERNO_PLASTER, 0.98, 0.20);
  addBox(-34, -2,  32,  34, 11,  34, TEX_IDS.INFERNO_PLASTER, 0.94, 0.20);
  addBox(-34, -2, -32, -32, 11,  32, TEX_IDS.INFERNO_PLASTER, 0.92, 0.20);
  addBox( 32, -2, -32,  34, 11,  32, TEX_IDS.INFERNO_PLASTER, 0.96, 0.20);
  // Decorative Italian Bell Tower & Red-Tile Rooftops outside playable area
  addBox(-42, 0, -40, -34, 20, -30, TEX_IDS.INFERNO_PLASTER, 0.96, 0.16, false);
  addBox(-43, 20, -41, -33, 22, -29, TEX_IDS.BRICK_WALL, 0.98, 0.25, false);
  addBox( 34, 0, -38,  44, 17, -18, TEX_IDS.INFERNO_PLASTER, 0.94, 0.16, false);
  addBox( 33, 17, -39, 45, 19, -17, TEX_IDS.BRICK_WALL, 0.98, 0.25, false);

  // Cobblestone Village Ground (Y = 0)
  addBox(-32, -2.0, -32, 32, 0.0, 32, TEX_IDS.COBBLESTONE, 1.0, 0.24);

  // Iconic Village Buildings dividing Banana (West), Mid (Center), Apartments (East), Sites A/B (North)
  // West Banana Divider Building (separates Banana X=-32..-20 from Mid X=-6..6)
  addBox(-19.5, 0, -13, -6.5, 8.8, 15, TEX_IDS.INFERNO_PLASTER, 0.96, 0.20);
  addBox(-20.0, 8.8, -13.5, -6.0, 9.8, 15.5, TEX_IDS.BRICK_WALL, 0.98, 0.28, false); // Red roof trim
  // East Mid/Apartments Building (separates Mid from Apts/Balcony)
  addBox(  6.5, 0, -10, 17.5, 8.8, 14, TEX_IDS.INFERNO_PLASTER, 0.98, 0.20);
  addBox(  6.0, 8.8, -10.5, 18.0, 9.8, 14.5, TEX_IDS.BRICK_WALL, 0.98, 0.28, false);
  // Central Archway House separating CT Spawn from Mid (with walk-through Arch at X=-3..3!)
  addBox(-11.0, 0, -22, -3.5, 8.2, -16, TEX_IDS.INFERNO_PLASTER, 0.95, 0.22);
  addBox(  3.5, 0, -22, 11.0, 8.2, -16, TEX_IDS.INFERNO_PLASTER, 0.95, 0.22);
  addBox( -3.5, 4.8, -22,  3.5, 8.2, -16, TEX_IDS.INFERNO_PLASTER, 0.92, 0.24); // Arch bridge overhead!

  // BANANA (West Corridor X=-32..-19.5, Z=-13..15) — Half-wall, Sandbags & Car cover!
  addBox(-29.5, 0, -2.5, -24.5, 1.45, -1.2, TEX_IDS.BRICK_WALL, 0.95, 0.32); // Iconic Banana Half-Wall!
  addBox(-23.5, 0,  4.0, -20.2, 1.85,  8.5, TEX_IDS.METAL_BLUE, 0.96, 0.35); // Classic Banana Car!
  addCrate(-30.2, 0, -10.5, 1.8, 1.8, 1.8);
  addCrate(-22.0, 0, -12.5, 1.7, 1.5, 1.7);

  // BOMBSITE B (North-West X=-31..-11, Z=-31..-14) with ICONIC FOUNTAIN!
  addBox(-23.0, 0.02, -24.5, -19.0, 0.05, -20.5, TEX_IDS.SITE_B, 1.0, 0.25, false);
  addBox(-23.0, 4.2, -31.92, -20.0, 7.2, -31.82, TEX_IDS.SITE_B, 1.0, 0.33, false);
  // Stone Fountain Basin + Turquoise Water + Central Pedestal
  addBox(-24.2, 0, -25.8, -17.8, 0.72, -19.2, TEX_IDS.AZTEC_STONE, 1.0, 0.32);
  addBox(-23.5, 0.72, -25.1, -18.5, 0.78, -19.9, TEX_IDS.WATER_SURFACE, 1.0, 0.35, false);
  addBox(-21.8, 0.72, -23.3, -20.2, 2.35, -21.7, TEX_IDS.AZTEC_STONE, 1.02, 0.35);
  // Newbox & Dark Corner cover
  addCrate(-29.5, 0, -28.5, 2.1, 2.2, 2.1);
  addCrate(-14.5, 0, -27.5, 1.8, 1.8, 1.8);

  // APARTMENTS / BALCONY (East Elevated Walkway Y = 2.6, X=25..32, Z=-12..12)
  addBox(25.0, 0, -10, 32.0, 2.6, 10, TEX_IDS.WOOD_BRIDGE, 0.96, 0.30);
  addRamp(25.0, 10, 32.0, 18, 0.0, 2.6, 'N', TEX_IDS.RAMP_STEPS, 0.96); // Stairs up from T-East
  addRamp(25.0, -16, 32.0, -10, 0.0, 2.6, 'S', TEX_IDS.RAMP_STEPS, 0.96); // Stairs down into Pit / A Site
  addBox(24.6, 2.6, -9.5, 25.1, 3.65, 9.5, TEX_IDS.WOOD_DOOR, 0.94, 0.45); // Balcony wooden railing!

  // BOMBSITE A (North-East X=11..31, Z=-31..-15) — Default Crates, Pit & Graveyard!
  addBox(18.5, 0.02, -24.5, 22.5, 0.05, -20.5, TEX_IDS.SITE_A, 1.0, 0.25, false);
  addBox(19.0, 4.2, -31.92, 22.0, 7.2, -31.82, TEX_IDS.SITE_A, 1.0, 0.33, false);
  addCrate(17.2, 0, -21.5, 1.9, 1.9, 1.9);
  addCrate(17.2, 1.9, -21.5, 1.3, 1.3, 1.3);
  addCrate(24.5, 0, -25.0, 1.9, 1.8, 1.9);
  addBox(28.0, 0, -21.5, 31.5, 1.35, -18.5, TEX_IDS.BRICK_WALL, 0.96, 0.35); // Pit cover wall

  // Mid & T Spawn Tuscan Courtyard Cover
  addCrate(-1.5, 0, 10.5, 1.8, 1.6, 1.8);
  addCrate( 4.0, 0, -3.5, 1.7, 1.7, 1.7);
  addCrate(-12.0, 0, 22.5, 1.9, 1.8, 1.9);
  addCrate( 12.0, 0, 22.5, 1.9, 1.8, 1.9);

  const palms = [
    { x: -29.5, y: 0, z: 28.5, h: 5.8 },
    { x:  29.5, y: 0, z: 28.5, h: 6.0 },
    { x:   0.0, y: 0, z: -29.8, h: 5.5 },
  ];
  const sites = {
    A: { name: 'A', x: 20.5, y: 0.0, z: -22.5, radius: 5.8 },
    B: { name: 'B', x: -21.0, y: 0.0, z: -22.5, radius: 6.5 },
  };
  const spawns = {
    CT: [
      { x: -5.0, y: 0.0, z: -27.5, yaw: Math.PI },
      { x: -2.0, y: 0.0, z: -28.5, yaw: Math.PI },
      { x:  1.0, y: 0.0, z: -27.5, yaw: Math.PI },
      { x:  4.0, y: 0.0, z: -28.5, yaw: Math.PI },
      { x:  0.0, y: 0.0, z: -25.5, yaw: Math.PI },
    ],
    T: [
      { x: -6.0, y: 0.0, z: 27.5, yaw: 0 },
      { x: -2.5, y: 0.0, z: 28.5, yaw: 0 },
      { x:  1.0, y: 0.0, z: 27.5, yaw: 0 },
      { x:  4.5, y: 0.0, z: 28.5, yaw: 0 },
      { x:  0.0, y: 0.0, z: 25.0, yaw: 0 },
    ]
  };
  const wpList = [
    { id:0,  x:  0.0, z: 26.0 }, // T Spawn
    { id:1,  x:-24.5, z: 22.0 }, // T Ramp -> Banana
    { id:2,  x:-25.5, z:  4.0 }, // Lower Banana
    { id:3,  x:-25.5, z:-11.0 }, // Top Banana
    { id:4,  x:-26.0, z:-22.5 }, // Site B West
    { id:5,  x:-15.0, z:-25.0 }, // Site B CT Entrance
    { id:6,  x:  0.0, z:-27.0 }, // CT Spawn
    { id:7,  x:  0.0, z:-18.0 }, // Arch / Mid North
    { id:8,  x:  0.0, z:  0.0 }, // Mid
    { id:9,  x:  0.0, z: 16.0 }, // T Mid
    { id:10, x: 21.5, z: 20.0 }, // Second Mid / T East
    { id:11, x: 28.5, z:  0.0 }, // Balcony / Apartments
    { id:12, x: 21.5, z:-12.0 }, // Short A / Boiler
    { id:13, x: 20.5, z:-22.5 }, // Site A
    { id:14, x: 14.0, z:-27.5 }, // Library / CT -> A
    { id:15, x: 28.5, z: 19.5 }, // Bottom South Balcony Ramp
    { id:16, x: 28.5, z:-17.5 }, // Bottom North Balcony Ramp (Pit)
  ];
  const wpEdges = [
    [0,1],[0,9],[0,10],[1,2],[2,3],[3,4],[4,5],[5,6],[6,7],[7,8],[8,9],
    [7,12],[8,12],[10,15],[15,11],[11,16],[16,13],[10,12],[12,13],[13,14],[14,6],[5,7]
  ];
  const map = {
    id: 'de_inferno', name: 'de_inferno',
    boxes, ramps, sites, spawns, wpList, adj: buildGraphAdj(wpList, wpEdges), palms, domes: [],
    bounds: { xMin: -31.4, xMax: 31.4, zMin: -31.4, zMax: 31.4 },
    siteAWP: 13, siteBWP: 4,
    defWPsA: [12, 13, 14], defWPsB: [3, 4, 5],
    ctHoldWPs: [7, 4, 13, 12, 5],
    tAttackA: [13, 11, 12], tAttackB: [4, 3, 2],
    arenaSpawns: [
      { ct: { x: 0.0, y: 0.0, z: -18.0, yaw: Math.PI }, t: { x: 0.0, y: 0.0, z: 15.0, yaw: 0 } },
      { ct: { x: -25.5, y: 0.0, z: -16.0, yaw: Math.PI }, t: { x: -25.5, y: 0.0, z: 14.0, yaw: 0 } },
      { ct: { x: 20.5, y: 0.0, z: -24.0, yaw: Math.PI }, t: { x: 28.5, y: 2.6, z: 6.0, yaw: 0 } },
    ],
    menuCam: { r: 25, cx: 0, cy: 13.5, cz: 0, lx: 0, ly: 2.0, lz: -6 },
    theme: {
      horizon: [0.96, 0.82, 0.66], midSky: [0.52, 0.72, 0.90], zenith: [0.18, 0.42, 0.74],
      fog: [0.92, 0.80, 0.66], fogDensity: 0.00010,
      sunCol: [1.26, 1.10, 0.88], dustCol: [1.0, 0.92, 0.78],
    },
    getCallout(x, y, z) {
      if (z < -23 && Math.abs(x) < 10) return 'CT SPAWN';
      if (z > 21 && Math.abs(x) < 15) return 'T SPAWN';
      if (x < -19 && z > -14 && z < 16) return 'BANANA';
      if (x < -11 && z <= -14) return 'BOMBSITE B (FONTAINE)';
      if (x > 24 && y > 1.8) return 'BALCON / APPARTEMENTS';
      if (x > 11 && z <= -14) return 'BOMBSITE A';
      if (Math.abs(x) <= 7 && z > -16 && z < 15) return 'MID';
      if (Math.abs(x) <= 7 && z <= -16 && z >= -23) return 'ARCHE';
      return 'DE_INFERNO';
    }
  };
  attachMapHelpers(map, (wp) => (wp.id === 11 ? 4.0 : 2.0));
  return map;
}

function buildMirageMap() {
  const boxes = [];
  const ramps = [];
  function addBox(x1, y1, z1, x2, y2, z2, tex, shade = 1.0, tile = 0.25, solid = true) {
    if (x1 > x2) [x1, x2] = [x2, x1];
    if (y1 > y2) [y1, y2] = [y2, y1];
    if (z1 > z2) [z1, z2] = [z2, z1];
    boxes.push({ x1, y1, z1, x2, y2, z2, tex, shade, tile, solid });
  }
  function addRamp(x1, z1, x2, z2, yLow, yHigh, dir, tex = TEX_IDS.RAMP_STEPS, shade = 0.96) {
    if (x1 > x2) [x1, x2] = [x2, x1];
    if (z1 > z2) [z1, z2] = [z2, z1];
    ramps.push({ x1, z1, x2, z2, yLow, yHigh, dir, tex, shade });
  }

  // Main Moroccan sandstone floor & perimeter walls (-32..32)
  addBox(-34, -1.0, -34, 34, 0.0, 34, TEX_IDS.SAND_GROUND, 0.98, 0.22);
  addBox(-34, 0, -34, 34, 7.0, -32, TEX_IDS.SAND_WALL, 0.96, 0.22);
  addBox(-34, 0, 32, 34, 7.0, 34, TEX_IDS.SAND_WALL, 0.96, 0.22);
  addBox(-34, 0, -32, -32, 7.0, 32, TEX_IDS.SAND_WALL, 0.94, 0.22);
  addBox(32, 0, -32, 34, 7.0, 32, TEX_IDS.SAND_WALL, 0.94, 0.22);

  // Bombsite Markers (A East, B West)
  addBox(16.0, 0.0, -24.0, 26.0, 0.04, -14.0, TEX_IDS.SITE_A, 1.0, 0.5, false);
  addBox(-26.0, 0.0, -25.0, -16.0, 0.04, -15.0, TEX_IDS.SITE_B, 1.0, 0.5, false);

  // Divider between Mid & A (Connector / Jungle wall)
  addBox(9.0, 0, -16.0, 11.2, 5.2, 12.0, TEX_IDS.INFERNO_PLASTER, 0.95, 0.22);
  // Gap at z=-10..-4 is Connector (cut via split boxes!)
  boxes.pop();
  addBox(9.0, 0, -16.0, 11.2, 5.2, -10.5, TEX_IDS.INFERNO_PLASTER, 0.95, 0.22);
  addBox(9.0, 0, -4.2, 11.2, 5.2, 12.0, TEX_IDS.INFERNO_PLASTER, 0.95, 0.22);
  // Divider between Mid & B (Short/Market wall with gap at z=-13..-7 for Short -> B)
  addBox(-11.2, 0, -24.0, -9.0, 5.2, -13.5, TEX_IDS.INFERNO_PLASTER, 0.94, 0.22);
  addBox(-11.2, 0, -7.2, -9.0, 5.2, 13.0, TEX_IDS.INFERNO_PLASTER, 0.94, 0.22);

  // Mid Sniper Window (Elevated CT nest overlooking Mid at z=-16..-12, x=-4..4)
  addBox(-5.0, 0, -16.5, 5.0, 1.5, -12.0, TEX_IDS.SAND_ARCH, 0.95, 0.25);
  addBox(-5.0, 1.5, -12.8, -2.0, 4.4, -12.0, TEX_IDS.INFERNO_PLASTER, 0.94, 0.25);
  addBox( 2.0, 1.5, -12.8,  5.0, 4.4, -12.0, TEX_IDS.INFERNO_PLASTER, 0.94, 0.25);
  addBox(-5.0, 1.5, -12.8,  5.0, 2.35, -12.0, TEX_IDS.SAND_WALL, 0.92, 0.25);
  addRamp(-2.5, -20.5, 2.5, -16.5, 0.0, 1.5, 'S', TEX_IDS.RAMP_STEPS, 0.95);
  // Top Mid Boxes (cover for T push)
  addBox(-2.2, 0, 10.5, 1.8, 1.9, 13.5, TEX_IDS.WOOD_CRATE, 0.96, 0.5);
  addBox( 3.2, 0,  2.0, 5.6, 1.6,  4.4, TEX_IDS.CS2_CRATE_OLIVE, 0.94, 0.5);
  addBox(-5.6, 0, -2.5, -3.2, 1.5, 0.2, TEX_IDS.WOOD_CRATE, 0.94, 0.5);

  // Bombsite A: Default Triple Box, Firebox, Tetris, Stairs, CT Ticket Booth
  addBox(19.0, 0, -20.5, 22.0, 2.1, -17.5, TEX_IDS.WOOD_CRATE, 0.98, 0.5); // Triple
  addBox(23.5, 0, -23.5, 26.2, 1.9, -20.8, TEX_IDS.CS2_CRATE_OLIVE, 0.95, 0.5); // Firebox
  addBox(14.5, 0, -9.5, 17.5, 1.4, -6.5, TEX_IDS.SAND_ARCH, 0.96, 0.35); // Tetris
  addBox(14.0, 0, -14.5, 16.5, 1.2, -11.5, TEX_IDS.RAMP_STEPS, 0.95, 0.4); // Stairs block
  addBox(18.0, 0, -30.5, 22.0, 2.5, -27.5, TEX_IDS.METAL_BLUE, 0.95, 0.4); // CT Ticket Booth
  // A Ramp divider wall (separating T Ramp from Site A)
  addBox(24.0, 0, -6.0, 32.0, 4.8, -3.8, TEX_IDS.SAND_WALL, 0.95, 0.22);
  // Palace elevated balcony on far East
  addBox(26.5, 0, -11.0, 32.0, 2.4, 9.0, TEX_IDS.SAND_ARCH, 0.92, 0.25);
  addRamp(26.5, 9.0, 32.0, 15.5, 0.0, 2.4, 'N', TEX_IDS.RAMP_STEPS, 0.94);
  addRamp(26.5, -16.5, 31.8, -11.0, 0.0, 2.4, 'S', TEX_IDS.RAMP_STEPS, 0.94);

  // Bombsite B: Default Pillar/Plant, Van, Bench, Market Window & B Apartments
  addBox(-22.5, 0, -21.5, -19.5, 2.2, -18.5, TEX_IDS.WOOD_CRATE, 0.97, 0.5); // B Default
  addBox(-29.5, 0, -13.0, -25.8, 2.0, -8.5, TEX_IDS.METAL_BLUE, 0.94, 0.35); // B Van!
  addBox(-28.0, 0, -26.5, -25.0, 1.3, -24.5, TEX_IDS.WOOD_CRATE, 0.95, 0.5); // Bench
  // B Apartments elevated gallery on West
  addBox(-32.0, 0, -7.0, -26.5, 2.2, 12.0, TEX_IDS.INFERNO_PLASTER, 0.93, 0.25);
  addRamp(-32.0, 12.0, -26.5, 18.5, 0.0, 2.2, 'N', TEX_IDS.RAMP_STEPS, 0.95);
  addRamp(-32.0, -13.0, -26.5, -7.0, 0.0, 2.2, 'S', TEX_IDS.RAMP_STEPS, 0.95);
  // Market wall on North-West
  addBox(-18.0, 0, -32.0, -15.8, 4.6, -24.5, TEX_IDS.SAND_WALL, 0.94, 0.25);

  const sites = {
    A: { name: 'A', x: 21.0, y: 0.0, z: -19.0, radius: 5.5 },
    B: { name: 'B', x: -21.0, y: 0.0, z: -20.0, radius: 5.5 },
  };
  const spawns = {
    CT: [
      { x: -2.0, y: 0.0, z: -28.0, yaw: Math.PI },
      { x:  2.0, y: 0.0, z: -28.0, yaw: Math.PI },
      { x:  6.0, y: 0.0, z: -27.5, yaw: Math.PI },
      { x: -6.0, y: 0.0, z: -27.5, yaw: Math.PI },
      { x:  0.0, y: 0.0, z: -25.5, yaw: Math.PI },
    ],
    T: [
      { x:  0.0, y: 0.0, z: 27.5, yaw: 0 },
      { x: -4.0, y: 0.0, z: 27.5, yaw: 0 },
      { x:  4.0, y: 0.0, z: 27.5, yaw: 0 },
      { x: -8.0, y: 0.0, z: 26.5, yaw: 0 },
      { x:  8.0, y: 0.0, z: 26.5, yaw: 0 },
    ]
  };
  const wpList = [
    { id:0,  x:  0.0, z: 25.0 }, // T Spawn
    { id:1,  x:  0.0, z: 16.0 }, // Top Mid
    { id:2,  x:  0.0, z:  2.0 }, // Mid
    { id:3,  x:  0.0, z: -8.0 }, // Mid Connector/Short split
    { id:4,  x: 11.5, z: -7.5 }, // Connector
    { id:5,  x: 20.0, z: 19.0 }, // T Ramp approach
    { id:6,  x: 20.0, z:  4.0 }, // A Ramp
    { id:7,  x: 21.0, z:-13.0 }, // A Site Front
    { id:8,  x: 21.0, z:-21.0 }, // Site A
    { id:9,  x: 14.0, z:-26.5 }, // CT Ticket / A
    { id:10, x:  0.0, z:-26.5 }, // CT Spawn
    { id:11, x:-12.0, z:-26.5 }, // Market / CT B
    { id:12, x:-21.0, z:-20.0 }, // Site B
    { id:13, x:-12.0, z:-10.5 }, // Short B
    { id:14, x:-22.0, z: 20.0 }, // B Apps Entrance
    { id:15, x:-29.0, z:  2.0 }, // B Apartments
    { id:16, x: 29.0, z:  0.0 }, // A Palace
  ];
  const wpEdges = [
    [0,1],[0,5],[0,14],[1,2],[2,3],[3,4],[4,7],[5,6],[6,7],[7,8],[8,9],[9,10],
    [10,11],[11,12],[3,13],[13,12],[14,15],[15,12],[5,16],[16,8],[4,9],[2,6]
  ];
  const palms = [
    { x: 14.5, y: 0, z: 24.5, h: 6.2 },
    { x: -14.5, y: 0, z: 24.5, h: 5.8 },
    { x: 28.0, y: 0, z: -28.0, h: 6.4 },
    { x: -28.0, y: 0, z: -29.0, h: 5.9 },
  ];
  const map = {
    id: 'de_mirage', name: 'de_mirage',
    boxes, ramps, sites, spawns, wpList, adj: buildGraphAdj(wpList, wpEdges), palms, domes: [
      { x: 38, y: 8.5, z: -38, r: 4.5, col: [0.88, 0.72, 0.48] },
      { x: -38, y: 9.0, z: -36, r: 4.8, col: [0.85, 0.68, 0.46] },
    ],
    bounds: { xMin: -31.4, xMax: 31.4, zMin: -31.4, zMax: 31.4 },
    siteAWP: 8, siteBWP: 12,
    defWPsA: [7, 8, 9, 4], defWPsB: [11, 12, 13],
    ctHoldWPs: [8, 12, 4, 13, 9],
    tAttackA: [8, 7, 16, 4], tAttackB: [12, 15, 13],
    arenaSpawns: [
      { ct: { x: 0.0, y: 1.5, z: -14.0, yaw: Math.PI }, t: { x: 0.0, y: 0.0, z: 15.0, yaw: 0 } },
      { ct: { x: 21.0, y: 0.0, z: -25.0, yaw: Math.PI }, t: { x: 20.0, y: 0.0, z: 6.0, yaw: 0 } },
      { ct: { x: -21.0, y: 0.0, z: -24.0, yaw: Math.PI }, t: { x: -29.0, y: 2.2, z: 4.0, yaw: 0 } },
    ],
    menuCam: { r: 27, cx: 0, cy: 13.0, cz: 0, lx: 0, ly: 2.0, lz: -8 },
    theme: {
      horizon: [0.98, 0.84, 0.62], midSky: [0.48, 0.70, 0.92], zenith: [0.16, 0.40, 0.76],
      fog: [0.94, 0.82, 0.64], fogDensity: 0.00009,
      sunCol: [1.30, 1.12, 0.86], dustCol: [1.0, 0.92, 0.72],
    },
    getCallout(x, y, z) {
      if (z < -23 && Math.abs(x) < 10) return 'CT SPAWN';
      if (z > 22 && Math.abs(x) < 14) return 'T SPAWN';
      if (x > 25 && y > 1.6) return 'PALACE A';
      if (x > 13 && z < -11) return 'BOMBSITE A';
      if (x > 12 && z >= -11 && z < 12) return 'RAMPE A / TETRIS';
      if (x < -25 && y > 1.6) return 'APPARTEMENTS B';
      if (x < -14 && z < -12) return 'BOMBSITE B';
      if (Math.abs(x) < 6 && z < -11 && z > -18) return 'WINDOW (SNIPER)';
      if (x > 7 && x <= 14 && z > -13 && z < -2) return 'CONNECTOR';
      if (x < -7 && x >= -15 && z > -15 && z < -5) return 'SHORT B';
      if (Math.abs(x) <= 9 && z >= -11 && z <= 18) return 'MID';
      return 'DE_MIRAGE';
    }
  };
  attachMapHelpers(map, (wp) => (wp.id === 15 || wp.id === 16 ? 3.5 : 2.0));
  return map;
}

function buildAimBotzMap() {
  const boxes = [];
  const ramps = [];
  function addBox(x1, y1, z1, x2, y2, z2, tex, shade = 1.0, tile = 0.25, solid = true) {
    if (x1 > x2) [x1, x2] = [x2, x1];
    if (y1 > y2) [y1, y2] = [y2, y1];
    if (z1 > z2) [z1, z2] = [z2, z1];
    boxes.push({ x1, y1, z1, x2, y2, z2, tex, shade, tile, solid });
  }
  function addRamp(x1, z1, x2, z2, yLow, yHigh, dir, tex = TEX_IDS.RAMP_STEPS, shade = 0.98) {
    if (x1 > x2) [x1, x2] = [x2, x1];
    if (z1 > z2) [z1, z2] = [z2, z1];
    ramps.push({ x1, z1, x2, z2, yLow, yHigh, dir, tex, shade });
  }

  // Wide bright training range floor (-28..28)
  addBox(-30, -1.0, -30, 30, 0.0, 30, TEX_IDS.CONCRETE_FLOOR, 0.98, 0.25);
  addBox(-30, 0, -30, 30, 6.0, -28, TEX_IDS.BRICK_WALL, 0.94, 0.25);
  addBox(-30, 0,  28, 30, 6.0,  30, TEX_IDS.BRICK_WALL, 0.94, 0.25);
  addBox(-30, 0, -28, -28, 6.0, 28, TEX_IDS.BRICK_WALL, 0.92, 0.25);
  addBox( 28, 0, -28,  30, 6.0, 28, TEX_IDS.BRICK_WALL, 0.92, 0.25);

  // Central elevated Aim_Botz shooting podium (x:-4..4, z:-4..4, h:0.85) with 4 smooth ramps!
  addBox(-4.0, 0.0, -4.0, 4.0, 0.85, 4.0, TEX_IDS.CS2_TEAL, 0.98, 0.35);
  addRamp(-2.0, -7.2, 2.0, -4.0, 0.0, 0.85, 'S', TEX_IDS.RAMP_STEPS, 0.98);
  addRamp(-2.0,  4.0, 2.0,  7.2, 0.0, 0.85, 'N', TEX_IDS.RAMP_STEPS, 0.98);
  addRamp(-7.2, -2.0, -4.0, 2.0, 0.0, 0.85, 'E', TEX_IDS.RAMP_STEPS, 0.98);
  addRamp( 4.0, -2.0,  7.2, 2.0, 0.0, 0.85, 'W', TEX_IDS.RAMP_STEPS, 0.98);

  // Headshot-height & standing tactical peek blocks around the arena (10m / 18m rings)
  const covers = [
    [-12, -12, -9.8, -9.8, 1.35, TEX_IDS.WOOD_CRATE],
    [  9.8, -12, 12, -9.8, 1.35, TEX_IDS.WOOD_CRATE],
    [-12,  9.8, -9.8, 12,  1.35, TEX_IDS.WOOD_CRATE],
    [  9.8,  9.8, 12, 12,  1.35, TEX_IDS.WOOD_CRATE],
    [-20, -2.2, -18.2, 2.2, 2.1, TEX_IDS.CS2_CRATE_OLIVE],
    [ 18.2, -2.2, 20,  2.2, 2.1, TEX_IDS.CS2_CRATE_OLIVE],
    [-2.2, -20, 2.2, -18.2, 2.1, TEX_IDS.CS2_CRATE_OLIVE],
    [-2.2,  18.2, 2.2, 20,  2.1, TEX_IDS.CS2_CRATE_OLIVE],
  ];
  for (const [x1, z1, x2, z2, h, tex] of covers) addBox(x1, 0, z1, x2, h, z2, tex, 0.96, 0.5);

  const sites = {
    A: { name: 'A', x: 14.0, y: 0.0, z: -14.0, radius: 4.5 },
    B: { name: 'B', x: -14.0, y: 0.0, z: 14.0, radius: 4.5 },
  };
  const spawns = {
    CT: [
      { x:  0.0, y: 0.85, z:  0.0, yaw: 0 },
      { x: -2.0, y: 0.85, z: -2.0, yaw: 0 },
      { x:  2.0, y: 0.85, z: -2.0, yaw: 0 },
      { x: -2.0, y: 0.85, z:  2.0, yaw: Math.PI },
      { x:  2.0, y: 0.85, z:  2.0, yaw: Math.PI },
    ],
    T: [
      { x:  0.0, y: 0.0, z: -24.0, yaw: Math.PI },
      { x:  0.0, y: 0.0, z:  24.0, yaw: 0 },
      { x: -24.0, y: 0.0, z:  0.0, yaw: Math.PI * 0.5 },
      { x:  24.0, y: 0.0, z:  0.0, yaw: -Math.PI * 0.5 },
      { x: -18.0, y: 0.0, z: -18.0, yaw: Math.PI * 0.75 },
    ]
  };
  const wpList = [
    { id:0, x:  0.0, z:  0.0 },
    { id:1, x:  0.0, z:-13.0 }, { id:2, x: 13.0, z:  0.0 }, { id:3, x:  0.0, z: 13.0 }, { id:4, x:-13.0, z:  0.0 },
    { id:5, x:-16.0, z:-16.0 }, { id:6, x: 16.0, z:-16.0 }, { id:7, x: 16.0, z: 16.0 }, { id:8, x:-16.0, z: 16.0 },
    { id:9, x:  0.0, z:-24.0 }, { id:10, x: 24.0, z:  0.0 }, { id:11, x:  0.0, z: 24.0 }, { id:12, x:-24.0, z:  0.0 },
  ];
  const wpEdges = [
    [0,1],[0,2],[0,3],[0,4],[1,5],[1,6],[2,6],[2,7],[3,7],[3,8],[4,8],[4,5],
    [1,9],[2,10],[3,11],[4,12],[5,9],[6,9],[6,10],[7,10],[7,11],[8,11],[8,12],[5,12]
  ];
  const map = {
    id: 'aim_botz', name: 'aim_botz',
    boxes, ramps, sites, spawns, wpList, adj: buildGraphAdj(wpList, wpEdges), palms: [], domes: [],
    bounds: { xMin: -27.4, xMax: 27.4, zMin: -27.4, zMax: 27.4 },
    siteAWP: 6, siteBWP: 8,
    defWPsA: [1, 2, 6], defWPsB: [3, 4, 8],
    ctHoldWPs: [0, 1, 2, 3, 4],
    tAttackA: [0, 1, 6], tAttackB: [0, 3, 8],
    arenaSpawns: [
      { ct: { x: 0.0, y: 0.85, z: 0.0, yaw: 0 }, t: { x: 0.0, y: 0.0, z: -22.0, yaw: Math.PI } },
      { ct: { x: 0.0, y: 0.85, z: 0.0, yaw: Math.PI }, t: { x: 0.0, y: 0.0, z: 22.0, yaw: 0 } },
    ],
    menuCam: { r: 22, cx: 0, cy: 10.5, cz: 0, lx: 0, ly: 1.5, lz: 0 },
    theme: {
      horizon: [0.84, 0.90, 0.98], midSky: [0.46, 0.72, 0.96], zenith: [0.16, 0.42, 0.78],
      fog: [0.82, 0.88, 0.95], fogDensity: 0.00007,
      sunCol: [1.22, 1.18, 1.10], dustCol: [0.95, 0.96, 1.0],
    },
    getCallout(x, y, z) {
      if (Math.abs(x) <= 5 && Math.abs(z) <= 5) return 'PODIUM CENTRAL (AIM_BOTZ)';
      const d = Math.round(Math.hypot(x, z));
      if (d <= 14) return `ZONE PROCHE (${d}m)`;
      return `STAND DE TIR (${d}m)`;
    }
  };
  attachMapHelpers(map, (wp) => (wp.id === 0 ? 2.0 : 1.5));
  return map;
}

/* ============================================================================
   4B. FORGE / HAMMER LITE — 3D MAP EDITOR + AUTO-WAYPOINT COMPILER (v16.0)
============================================================================ */
const FORGE_STORAGE_KEY = 'css_v16_forge_blueprint';
const FORGE_THEMES = {
  dust2: {
    floorTex: TEX_IDS.SAND_GROUND, wallTex: TEX_IDS.SAND_WALL,
    theme: { horizon:[0.96,0.84,0.66], midSky:[0.58,0.74,0.88], zenith:[0.24,0.44,0.72], fog:[0.91,0.82,0.68], fogDensity:0.00010, sunCol:[1.24,1.12,0.92], dustCol:[1.0,0.94,0.76] }
  },
  mirage: {
    floorTex: TEX_IDS.SAND_GROUND, wallTex: TEX_IDS.SAND_ARCH,
    theme: { horizon:[0.97,0.80,0.60], midSky:[0.56,0.72,0.89], zenith:[0.22,0.40,0.70], fog:[0.93,0.80,0.65], fogDensity:0.00009, sunCol:[1.28,1.10,0.86], dustCol:[1.0,0.92,0.72] }
  },
  iceworld: {
    floorTex: TEX_IDS.SNOW_GROUND, wallTex: TEX_IDS.ICE_WALL,
    theme: { horizon:[0.84,0.92,0.98], midSky:[0.54,0.76,0.94], zenith:[0.20,0.44,0.74], fog:[0.82,0.90,0.96], fogDensity:0.00012, sunCol:[1.15,1.18,1.22], dustCol:[0.95,0.98,1.0] }
  },
  aztec: {
    floorTex: TEX_IDS.AZTEC_GROUND, wallTex: TEX_IDS.AZTEC_STONE,
    theme: { horizon:[0.70,0.80,0.74], midSky:[0.44,0.62,0.68], zenith:[0.18,0.34,0.46], fog:[0.62,0.72,0.66], fogDensity:0.00016, sunCol:[1.06,1.10,1.00], dustCol:[0.84,0.92,0.82] }
  },
  lego: {
    floorTex: TEX_IDS.CONCRETE_FLOOR, wallTex: TEX_IDS.LEGO_BLUE,
    theme: { horizon:[0.82,0.91,1.0], midSky:[0.42,0.72,0.98], zenith:[0.14,0.44,0.86], fog:[0.82,0.90,0.98], fogDensity:0.00006, sunCol:[1.24,1.22,1.14], dustCol:[1.0,0.98,0.88] }
  },
  inferno: {
    floorTex: TEX_IDS.COBBLESTONE, wallTex: TEX_IDS.INFERNO_PLASTER,
    theme: { horizon:[0.94,0.82,0.70], midSky:[0.52,0.70,0.88], zenith:[0.22,0.42,0.72], fog:[0.88,0.80,0.72], fogDensity:0.00011, sunCol:[1.22,1.12,0.95], dustCol:[1.0,0.92,0.80] }
  },
};

function createForgeTemplate(kind = 'aim') {
  if (kind === 'empty') {
    return {
      v: 1, name: 'ma_map_forge', theme: 'dust2', size: 26,
      objects: [],
      palms: [],
      spawnsCT: [{ x: -4, y: 0, z: -20, yaw: Math.PI }, { x: 4, y: 0, z: -20, yaw: Math.PI }],
      spawnsT:  [{ x: -4, y: 0, z:  20, yaw: 0 },       { x: 4, y: 0, z:  20, yaw: 0 }],
      siteA: { x: -13, z: -4 },
      siteB: { x:  13, z: -4 },
    };
  }
  if (kind === 'bomb') {
    return {
      v: 1, name: 'de_forge_tactical', theme: 'mirage', size: 28,
      objects: [
        // Central Mid divider with peek window
        { kind: 'wall', x: -7, y: 0, z: 0, w: 8, h: 4.0, d: 1.5, tex: 'SAND_WALL', rot: 0 },
        { kind: 'wall', x:  7, y: 0, z: 0, w: 8, h: 4.0, d: 1.5, tex: 'SAND_WALL', rot: 0 },
        { kind: 'crate', x: 0, y: 0, z: 0, w: 2.0, h: 1.5, d: 2.0, tex: 'CS2_CRATE_OLIVE', rot: 0 },
        // Site A platform + ramp + cover
        { kind: 'plat', x: -15, y: 0, z: -8, w: 8, h: 1.5, d: 8, tex: 'CONCRETE_FLOOR', rot: 0 },
        { kind: 'ramp', x: -15, y: 0, z: -2, w: 4, h: 1.5, d: 4, tex: 'RAMP_STEPS', rot: 0 },
        { kind: 'crate', x: -15, y: 1.5, z: -9, w: 1.8, h: 1.6, d: 1.8, tex: 'WOOD_CRATE', rot: 0 },
        // Site B fortress + crates
        { kind: 'wall', x: 14, y: 0, z: -13, w: 8, h: 3.5, d: 1.2, tex: 'INFERNO_PLASTER', rot: 0 },
        { kind: 'crate', x: 14, y: 0, z: -6, w: 2.0, h: 1.6, d: 2.0, tex: 'WOOD_CRATE', rot: 0 },
        { kind: 'crate', x: 18, y: 0, z: -4, w: 2.0, h: 2.4, d: 2.0, tex: 'CS2_CRATE_OLIVE', rot: 0 },
        // Spawn cover walls
        { kind: 'wall', x: 0, y: 0, z: -16, w: 7, h: 2.6, d: 1.2, tex: 'CS2_TEAL', rot: 0 },
        { kind: 'wall', x: 0, y: 0, z:  16, w: 7, h: 2.6, d: 1.2, tex: 'BRICK_WALL', rot: 0 },
      ],
      palms: [{ x: -21, y: 0, z: 16, h: 5.2 }, { x: 21, y: 0, z: 16, h: 5.5 }],
      spawnsCT: [{ x: -4, y: 0, z: -22, yaw: Math.PI }, { x: 0, y: 0, z: -22, yaw: Math.PI }, { x: 4, y: 0, z: -22, yaw: Math.PI }],
      spawnsT:  [{ x: -4, y: 0, z:  22, yaw: 0 },       { x: 0, y: 0, z:  22, yaw: 0 },       { x: 4, y: 0, z:  22, yaw: 0 }],
      siteA: { x: -15, z: -8 },
      siteB: { x:  14, z: -7 },
    };
  }
  // Default: Symmetric Aim / Arena Forge Map
  return {
    v: 1, name: 'ma_map_forge', theme: 'dust2', size: 24,
    objects: [
      { kind: 'plat',  x: 0, y: 0, z: 0, w: 6, h: 1.5, d: 6, tex: 'CONCRETE_FLOOR', rot: 0 },
      { kind: 'ramp',  x: 0, y: 0, z: 5, w: 3, h: 1.5, d: 4, tex: 'RAMP_STEPS', rot: 0 },
      { kind: 'ramp',  x: 0, y: 0, z: -5, w: 3, h: 1.5, d: 4, tex: 'RAMP_STEPS', rot: 2 },
      { kind: 'crate', x: 0, y: 1.5, z: 0, w: 1.6, h: 1.5, d: 1.6, tex: 'CS2_CRATE_OLIVE', rot: 0 },
      { kind: 'wall',  x: -10, y: 0, z: -5, w: 5, h: 3.5, d: 1.2, tex: 'SAND_WALL', rot: 0 },
      { kind: 'wall',  x:  10, y: 0, z: -5, w: 5, h: 3.5, d: 1.2, tex: 'SAND_WALL', rot: 0 },
      { kind: 'wall',  x: -10, y: 0, z:  5, w: 5, h: 3.5, d: 1.2, tex: 'SAND_WALL', rot: 0 },
      { kind: 'wall',  x:  10, y: 0, z:  5, w: 5, h: 3.5, d: 1.2, tex: 'SAND_WALL', rot: 0 },
      { kind: 'crate', x: -6, y: 0, z: -12, w: 2, h: 1.6, d: 2, tex: 'WOOD_CRATE', rot: 0 },
      { kind: 'crate', x:  6, y: 0, z: -12, w: 2, h: 1.6, d: 2, tex: 'WOOD_CRATE', rot: 0 },
      { kind: 'crate', x: -6, y: 0, z:  12, w: 2, h: 1.6, d: 2, tex: 'WOOD_CRATE', rot: 0 },
      { kind: 'crate', x:  6, y: 0, z:  12, w: 2, h: 1.6, d: 2, tex: 'WOOD_CRATE', rot: 0 },
    ],
    palms: [{ x: -18, y: 0, z: -16, h: 5.0 }, { x: 18, y: 0, z: 16, h: 5.0 }],
    spawnsCT: [{ x: -5, y: 0, z: -19, yaw: Math.PI }, { x: 0, y: 0, z: -19, yaw: Math.PI }, { x: 5, y: 0, z: -19, yaw: Math.PI }],
    spawnsT:  [{ x: -5, y: 0, z:  19, yaw: 0 },       { x: 0, y: 0, z:  19, yaw: 0 },       { x: 5, y: 0, z:  19, yaw: 0 }],
    siteA: { x: -14, z: 0 },
    siteB: { x:  14, z: 0 },
  };
}

function forgeObjDims(o) {
  const swap = (o.rot === 1 || o.rot === 3);
  const w = Math.max(0.5, Number(o.w) || 2);
  const h = Math.max(0.4, Number(o.h) || 2);
  const d = Math.max(0.5, Number(o.d) || 2);
  return { sx: swap ? d : w, sy: h, sz: swap ? w : d };
}

function compileForgeMap(rawBp) {
  const bp = (rawBp && Array.isArray(rawBp.objects)) ? rawBp : createForgeTemplate('aim');
  const thDef = FORGE_THEMES[bp.theme] || FORGE_THEMES.dust2;
  const S = clamp(Number(bp.size) || 24, 16, 40);
  const boxes = [];
  const ramps = [];
  const addBox = (x1, y1, z1, x2, y2, z2, tex, shade = 1.0, tile = 0.25, solid = true) => {
    boxes.push({ x1, y1, z1, x2, y2, z2, tex, tile, shade, solid });
  };

  // Floor & solid perimeter walls
  addBox(-S, -1.5, -S, S, 0, S, thDef.floorTex, 1.0, 0.22, true);
  addBox(-S - 1.5, 0, -S - 1.5, S + 1.5, 6.5, -S, thDef.wallTex, 0.94, 0.22, true);
  addBox(-S - 1.5, 0,  S, S + 1.5, 6.5, S + 1.5, thDef.wallTex, 0.94, 0.22, true);
  addBox(-S - 1.5, 0, -S, -S, 6.5, S, thDef.wallTex, 0.90, 0.22, true);
  addBox( S, 0, -S, S + 1.5, 6.5, S, thDef.wallTex, 0.90, 0.22, true);

  const ROT_DIRS = ['N', 'E', 'S', 'W'];
  for (const o of bp.objects) {
    const { sx, sy, sz } = forgeObjDims(o);
    const x1 = o.x - sx * 0.5, x2 = o.x + sx * 0.5;
    const z1 = o.z - sz * 0.5, z2 = o.z + sz * 0.5;
    const y1 = Number(o.y) || 0;
    const texId = (typeof o.tex === 'number') ? o.tex : (TEX_IDS[o.tex] !== undefined ? TEX_IDS[o.tex] : thDef.wallTex);
    if (o.kind === 'ramp') {
      ramps.push({
        x1, z1, x2, z2,
        yLow: y1, yHigh: y1 + sy,
        dir: ROT_DIRS[(o.rot || 0) % 4],
        tex: TEX_IDS.RAMP_STEPS, shade: 0.98
      });
    } else {
      addBox(x1, y1, z1, x2, y1 + sy, z2, texId, 1.0, 0.26, true);
    }
  }

  // Bombsites A & B decals
  const sA = bp.siteA || { x: -S * 0.5, z: 0 };
  const sB = bp.siteB || { x:  S * 0.5, z: 0 };
  const sampleTopAt = (x, z) => {
    let top = 0;
    for (const b of boxes) {
      if (b.solid && x >= b.x1 && x <= b.x2 && z >= b.z1 && z <= b.z2 && b.y2 > top && b.y2 <= 2.6) top = b.y2;
    }
    return top;
  };
  const yA = sampleTopAt(sA.x, sA.z), yB = sampleTopAt(sB.x, sB.z);
  addBox(sA.x - 1.5, yA + 0.02, sA.z - 1.5, sA.x + 1.5, yA + 0.04, sA.z + 1.5, TEX_IDS.SITE_A, 1.0, 1, false);
  addBox(sB.x - 1.5, yB + 0.02, sB.z - 1.5, sB.x + 1.5, yB + 0.04, sB.z + 1.5, TEX_IDS.SITE_B, 1.0, 1, false);
  const sites = {
    A: { x: sA.x, y: yA, z: sA.z, r: 4.5 },
    B: { x: sB.x, y: yB, z: sB.z, r: 4.5 },
  };

  // Pad CT & T spawns up to 5 each for full 5v5 support
  const padSpawns = (list, defZ, defYaw) => {
    const base = (list && list.length > 0) ? list.map(s => ({ x: clamp(s.x, -S + 2, S - 2), y: sampleTopAt(s.x, s.z), z: clamp(s.z, -S + 2, S - 2), yaw: s.yaw ?? defYaw })) : [{ x: 0, y: 0, z: defZ, yaw: defYaw }];
    const out = [...base];
    const offsets = [[2.2, 0], [-2.2, 0], [0, 2.2], [0, -2.2], [3.6, 1.6]];
    let oi = 0;
    while (out.length < 5) {
      const ref = base[out.length % base.length];
      const off = offsets[oi++ % offsets.length];
      const nx = clamp(ref.x + off[0], -S + 2, S - 2), nz = clamp(ref.z + off[1], -S + 2, S - 2);
      out.push({ x: nx, y: sampleTopAt(nx, nz), z: nz, yaw: ref.yaw });
    }
    return out;
  };
  const spawns = {
    CT: padSpawns(bp.spawnsCT, -S + 4, Math.PI),
    T:  padSpawns(bp.spawnsT,   S - 4, 0),
  };

  // Auto-generate walkable bot navigation waypoint grid!
  const isBlockedTall = (x, z) => {
    for (const b of boxes) {
      if (!b.solid || b.y2 <= 0.1) continue;
      if (b.y1 < 1.6 && b.y2 > 1.8 && x >= b.x1 - 0.55 && x <= b.x2 + 0.55 && z >= b.z1 - 0.55 && z <= b.z2 + 0.55) return true;
    }
    return false;
  };
  const wpList = [];
  const gridN = 7;
  const gridIdx = Array.from({ length: gridN }, () => Array(gridN).fill(-1));
  for (let gx = 0; gx < gridN; gx++) {
    for (let gz = 0; gz < gridN; gz++) {
      const wx = lerp(-S + 3.5, S - 3.5, gx / (gridN - 1));
      const wz = lerp(-S + 3.5, S - 3.5, gz / (gridN - 1));
      if (!isBlockedTall(wx, wz)) {
        gridIdx[gx][gz] = wpList.length;
        wpList.push({ id: wpList.length, x: wx, z: wz });
      }
    }
  }
  if (wpList.length < 4) {
    wpList.push(
      { id: wpList.length, x: spawns.CT[0].x, z: spawns.CT[0].z },
      { id: wpList.length + 1, x: spawns.T[0].x, z: spawns.T[0].z },
      { id: wpList.length + 2, x: sites.A.x, z: sites.A.z },
      { id: wpList.length + 3, x: sites.B.x, z: sites.B.z }
    );
  }
  const wpEdges = [];
  for (let gx = 0; gx < gridN; gx++) {
    for (let gz = 0; gz < gridN; gz++) {
      const a = gridIdx[gx][gz];
      if (a < 0) continue;
      for (const [dx, dz] of [[1,0],[0,1],[1,1],[1,-1]]) {
        const nx = gx + dx, nz = gz + dz;
        if (nx >= 0 && nx < gridN && nz >= 0 && nz < gridN && gridIdx[nx][nz] >= 0) {
          const b = gridIdx[nx][nz];
          const mx = (wpList[a].x + wpList[b].x) * 0.5, mz = (wpList[a].z + wpList[b].z) * 0.5;
          if (!isBlockedTall(mx, mz)) wpEdges.push([a, b]);
        }
      }
    }
  }
  const nearestWP = (x, z) => {
    let best = 0, bestD = 1e9;
    for (const w of wpList) { const d = dist2D(w.x, w.z, x, z); if (d < bestD) { bestD = d; best = w.id; } }
    return best;
  };
  const siteAWP = nearestWP(sites.A.x, sites.A.z);
  const siteBWP = nearestWP(sites.B.x, sites.B.z);
  const midWP   = nearestWP(0, 0);
  const ctWP    = nearestWP(spawns.CT[0].x, spawns.CT[0].z);

  const mapName = (bp.name || 'ma_map_forge').trim() || 'ma_map_forge';
  const map = {
    id: 'custom_forge', name: mapName,
    boxes, ramps, sites, spawns, wpList, adj: buildGraphAdj(wpList, wpEdges),
    palms: (bp.palms || []).map(pl => ({ x: pl.x, y: pl.y || 0, z: pl.z, h: pl.h || 5.2 })),
    domes: [],
    bounds: { xMin: -S + 0.6, xMax: S - 0.6, zMin: -S + 0.6, zMax: S - 0.6 },
    siteAWP, siteBWP,
    defWPsA: [siteAWP, midWP], defWPsB: [siteBWP, midWP],
    ctHoldWPs: [ctWP, midWP, siteAWP, siteBWP],
    tAttackA: [midWP, siteAWP], tAttackB: [midWP, siteBWP],
    arenaSpawns: [
      { ct: spawns.CT[0], t: spawns.T[0] },
      { ct: spawns.CT[1] || spawns.CT[0], t: spawns.T[1] || spawns.T[0] },
    ],
    menuCam: { r: S * 0.92, cx: 0, cy: 11.5, cz: 0, lx: 0, ly: 1.5, lz: 0 },
    theme: thDef.theme,
    getCallout(x, y, z) {
      if (dist2D(x, z, sites.A.x, sites.A.z) < 5.5) return `SITE A (${mapName.toUpperCase()})`;
      if (dist2D(x, z, sites.B.x, sites.B.z) < 5.5) return `SITE B (${mapName.toUpperCase()})`;
      if (Math.hypot(x, z) < 6) return 'MID / CENTRE';
      if (z < -S * 0.45) return 'CT SPAWN';
      if (z >  S * 0.45) return 'T SPAWN';
      return mapName.toUpperCase();
    }
  };
  attachMapHelpers(map, () => 2.5);
  return map;
}

const FORGE = {
  blueprint: createForgeTemplate('aim'),
  undoStack: [],
  tool: 'wall',
  tex: 'SAND_WALL',
  w: 4, h: 3.5, d: 1, rot: 0, grid: 1,
  cam: { x: 0, y: 12, z: 22, yaw: 0, pitch: -0.45 },
  rmbLook: false,
  hover: null, // { x, y, z, hitObjIdx, hitPalmIdx, hitSpawnTeam, hitSpawnIdx }

  loadFromStorage() {
    try {
      const raw = localStorage.getItem(FORGE_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.objects)) this.blueprint = parsed;
      }
    } catch (_) {}
    this.syncMapCardTitle();
  },
  saveToStorage() {
    try { localStorage.setItem(FORGE_STORAGE_KEY, JSON.stringify(this.blueprint)); } catch (_) {}
    this.syncMapCardTitle();
  },
  syncMapCardTitle() {
    const nm = (this.blueprint && this.blueprint.name) || 'ma_map_forge';
    const cat = MAP_CATALOG.find(m => m.id === 'custom_forge');
    if (cat) cat.name = nm;
    const el = document.getElementById('forgeMapCardName');
    if (el) el.textContent = nm;
    const inp = document.getElementById('forgeMapName');
    if (inp && document.activeElement !== inp) inp.value = nm;
  },
  getCompactBlueprint() {
    return JSON.parse(JSON.stringify(this.blueprint));
  },
  applyRemoteBlueprint(remoteBp) {
    if (!remoteBp || !Array.isArray(remoteBp.objects)) return;
    this.blueprint = JSON.parse(JSON.stringify(remoteBp));
    this.syncMapCardTitle();
    if (game.mapId === 'custom_forge') loadMap('custom_forge', false);
  },
  pushUndo() {
    this.undoStack.push(JSON.stringify(this.blueprint));
    if (this.undoStack.length > 40) this.undoStack.shift();
  },
  undo() {
    if (this.undoStack.length === 0) { this.setToast('Rien à annuler.'); return; }
    this.blueprint = JSON.parse(this.undoStack.pop());
    this.rebuildLive('Action annulée ↩');
  },
  setToast(msg) {
    const el = document.getElementById('forgeToast');
    if (el) el.textContent = msg;
  },
  updateStatsUI() {
    const el = document.getElementById('forgeStatsPill');
    if (!el) return;
    const b = this.blueprint;
    el.textContent = `${b.objects.length} blocs • ${(b.palms||[]).length}🌴 • CT:${(b.spawnsCT||[]).length} T:${(b.spawnsT||[]).length}`;
  },
  setTool(t) {
    this.tool = t;
    if (t === 'crate') { this.w = 2; this.h = 1.5; this.d = 2; if (this.tex === 'SAND_WALL') this.tex = 'WOOD_CRATE'; }
    else if (t === 'wall') { this.w = 4; this.h = 3.5; this.d = 1; }
    else if (t === 'ramp') { this.w = 3; this.h = 1.5; this.d = 4; }
    else if (t === 'plat') { this.w = 4; this.h = 1.5; this.d = 4; }
    this.syncControlsUI();
  },
  rotate(step = 1) {
    this.rot = (this.rot + step + 4) % 4;
    this.syncControlsUI();
    SFX.playUIClick();
  },
  syncControlsUI() {
    document.querySelectorAll('#forgeToolGrid .forge-tool-btn').forEach(b => b.classList.toggle('active', b.dataset.tool === this.tool));
    const sw = document.getElementById('forgeWSlider'), sh = document.getElementById('forgeHSlider'), sd = document.getElementById('forgeDSlider');
    if (sw) sw.value = this.w;
    if (sh) sh.value = this.h;
    if (sd) sd.value = this.d;
    const wv = document.getElementById('forgeWVal'), hv = document.getElementById('forgeHVal'), dv = document.getElementById('forgeDVal');
    if (wv) wv.textContent = `${this.w}m`;
    if (hv) hv.textContent = `${this.h}m`;
    if (dv) dv.textContent = `${this.d}m`;
    const rv = document.getElementById('forgeRotVal');
    if (rv) rv.textContent = ['NORD', 'EST', 'SUD', 'OUEST'][this.rot % 4];
    const tx = document.getElementById('forgeTexSelect');
    if (tx) tx.value = this.tex;
    const th = document.getElementById('forgeThemeSelect');
    if (th) th.value = this.blueprint.theme || 'dust2';
    document.querySelectorAll('#forgeGridGroup .seg-btn').forEach(b => b.classList.toggle('active', parseFloat(b.dataset.grid) === this.grid));
    this.updateStatsUI();
  },
  rebuildLive(toastMsg = '') {
    this.saveToStorage();
    loadMap('custom_forge', false);
    this.updateStatsUI();
    if (toastMsg) this.setToast(toastMsg);
  },
  open() {
    SFX.init();
    game.forgeOpen = true;
    game.started = false;
    game.paused = false;
    game.buyOpen = false;
    game.keys = {};
    if (document.pointerLockElement) document.exitPointerLock();
    DOM.startModal.classList.remove('open');
    DOM.pauseModal.classList.remove('open');
    DOM.hud.classList.remove('active');
    DOM.crosshair.style.display = 'none';
    DOM.awpScope.style.display = 'none';
    const ov = document.getElementById('forgeOverlay');
    if (ov) ov.classList.add('open');
    this.cam = { x: 0, y: 13, z: 23, yaw: 0, pitch: -0.46 };
    this.hover = null;
    this.syncControlsUI();
    this.rebuildLive('Éditeur Forge 3D ouvert ! Clic G pour poser, Clic D maintenu pour bouger la caméra.');
  },
  close(targetTab = 'solo') {
    game.forgeOpen = false;
    this.rmbLook = false;
    game.keys = {};
    const ov = document.getElementById('forgeOverlay');
    if (ov) ov.classList.remove('open');
    this.saveToStorage();
    DOM.startModal.classList.add('open');
    if (typeof switchStartTab === 'function') switchStartTab(targetTab);
    if (targetTab === 'host' && NET.role === 'HOST') NET.broadcastLobbyState();
  },
  updateCamera(dt) {
    if (!game.forgeOpen) return;
    const c = this.cam;
    const cp = Math.cos(c.pitch), sp = Math.sin(c.pitch);
    const fx = Math.sin(c.yaw) * cp, fy = sp, fz = -Math.cos(c.yaw) * cp;
    const rx = Math.cos(c.yaw), rz = Math.sin(c.yaw);
    let fwd = 0, side = 0, up = 0;
    if (game.keys['KeyW'] || game.keys['ArrowUp']) fwd += 1;
    if (game.keys['KeyS'] || game.keys['ArrowDown']) fwd -= 1;
    if (game.keys['KeyD'] || game.keys['ArrowRight']) side += 1;
    if (game.keys['KeyA'] || game.keys['ArrowLeft']) side -= 1;
    if (game.keys['Space'] || game.keys['KeyE']) up += 1;
    if (game.keys['ControlLeft'] || game.keys['ControlRight'] || game.keys['KeyQ']) up -= 1;
    const spd = (game.keys['ShiftLeft'] || game.keys['ShiftRight']) ? 26 : 13;
    const mx = fx * fwd + rx * side;
    const my = fy * fwd + up;
    const mz = fz * fwd + rz * side;
    const ml = Math.hypot(mx, my, mz);
    if (ml > 0.001) {
      c.x = clamp(c.x + (mx / ml) * spd * dt, -52, 52);
      c.y = clamp(c.y + (my / ml) * spd * dt, 1.2, 36);
      c.z = clamp(c.z + (mz / ml) * spd * dt, -52, 52);
    }
  },
  raycastCursor(clientX, clientY) {
    const W = window.innerWidth || 1280, H = window.innerHeight || 720;
    const nx = (clientX / W) * 2 - 1;
    const ny = 1 - (clientY / H) * 2;
    const c = this.cam;
    const fovRad = 68 * DEG2RAD;
    const tanH = Math.tan(fovRad * 0.5);
    const asp = W / Math.max(1, H);

    // Camera basis vectors matching WebGLRenderer.beginFrame
    const cp = Math.cos(c.pitch), sp = Math.sin(c.pitch);
    const fx = Math.sin(c.yaw) * cp, fy = sp, fz = -Math.cos(c.yaw) * cp;
    const rx = Math.cos(c.yaw), ry = 0, rz = Math.sin(c.yaw);
    // Up = cross(right, forward) -> ensure +Y up
    const ux = ry * fz - rz * fy;
    const uy = rz * fx - rx * fz;
    const uz = rx * fy - ry * fx;

    let dx = fx + rx * (nx * asp * tanH) + ux * (ny * tanH);
    let dy = fy + ry * (nx * asp * tanH) + uy * (ny * tanH);
    let dz = fz + rz * (nx * asp * tanH) + uz * (ny * tanH);
    const dl = Math.hypot(dx, dy, dz) || 1;
    dx /= dl; dy /= dl; dz /= dl;

    let bestT = 140, hitObjIdx = -1, hitPalmIdx = -1, hitSpawnTeam = null, hitSpawnIdx = -1;
    let hx = 0, hy = 0, hz = 0;

    // Intersect existing placed objects
    const objs = this.blueprint.objects || [];
    for (let i = 0; i < objs.length; i++) {
      const o = objs[i];
      const { sx, sy, sz } = forgeObjDims(o);
      const t = rayAABB(c.x, c.y, c.z, dx, dy, dz, o.x - sx * 0.5, o.y, o.z - sz * 0.5, o.x + sx * 0.5, o.y + sy, o.z + sz * 0.5, bestT);
      if (t >= 0 && t < bestT) {
        bestT = t; hitObjIdx = i;
        hx = c.x + dx * t; hy = c.y + dy * t; hz = c.z + dz * t;
        // Snap stacked placement onto top surface if clicking near top face
        if (Math.abs(hy - (o.y + sy)) < 0.28 && this.tool !== 'erase') hy = o.y + sy;
        else hy = 0;
      }
    }
    // Check palms & spawns for eraser targeting
    if (this.tool === 'erase') {
      (this.blueprint.palms || []).forEach((pl, idx) => {
        const t = rayAABB(c.x, c.y, c.z, dx, dy, dz, pl.x - 0.8, 0, pl.z - 0.8, pl.x + 0.8, pl.h || 5, pl.z + 0.8, bestT);
        if (t >= 0 && t < bestT) { bestT = t; hitObjIdx = -1; hitPalmIdx = idx; hx = pl.x; hy = 0; hz = pl.z; }
      });
      ['CT', 'T'].forEach(tm => {
        const arr = tm === 'CT' ? this.blueprint.spawnsCT : this.blueprint.spawnsT;
        (arr || []).forEach((sp, idx) => {
          const t = rayAABB(c.x, c.y, c.z, dx, dy, dz, sp.x - 0.9, 0, sp.z - 0.9, sp.x + 0.9, 1.8, sp.z + 0.9, bestT);
          if (t >= 0 && t < bestT) { bestT = t; hitObjIdx = -1; hitPalmIdx = -1; hitSpawnTeam = tm; hitSpawnIdx = idx; hx = sp.x; hy = 0; hz = sp.z; }
        });
      });
    }
    // Ground plane y = 0 fallback
    if (hitObjIdx === -1 && hitPalmIdx === -1 && hitSpawnIdx === -1) {
      if (dy < -0.01) {
        const t = -c.y / dy;
        if (t > 0.5 && t < 140) {
          bestT = t;
          hx = c.x + dx * t; hy = 0; hz = c.z + dz * t;
        } else { this.hover = null; return null; }
      } else { this.hover = null; return null; }
    }
    const S = (this.blueprint.size || 24) - 1;
    const g = this.grid || 1;
    const sx = clamp(Math.round(hx / g) * g, -S, S);
    const sz = clamp(Math.round(hz / g) * g, -S, S);
    const sy = Math.max(0, Math.round(hy * 2) / 2);
    this.hover = { x: sx, y: sy, z: sz, hitObjIdx, hitPalmIdx, hitSpawnTeam, hitSpawnIdx };
    return this.hover;
  },
  applyToolAtHover() {
    const h = this.hover;
    if (!h) return;
    if (this.tool === 'erase') {
      if (h.hitObjIdx >= 0) {
        this.pushUndo();
        this.blueprint.objects.splice(h.hitObjIdx, 1);
        SFX.playUIClick();
        this.rebuildLive('Objet supprimé 🗑️');
      } else if (h.hitPalmIdx >= 0) {
        this.pushUndo();
        this.blueprint.palms.splice(h.hitPalmIdx, 1);
        SFX.playUIClick();
        this.rebuildLive('Palmier supprimé 🌴');
      } else if (h.hitSpawnTeam && h.hitSpawnIdx >= 0) {
        const arr = h.hitSpawnTeam === 'CT' ? this.blueprint.spawnsCT : this.blueprint.spawnsT;
        if (arr.length > 1) {
          this.pushUndo();
          arr.splice(h.hitSpawnIdx, 1);
          SFX.playUIClick();
          this.rebuildLive(`Spawn ${h.hitSpawnTeam} supprimé.`);
        } else {
          this.setToast(`Il faut au moins 1 spawn ${h.hitSpawnTeam} !`);
        }
      }
      return;
    }
    this.pushUndo();
    if (this.tool === 'wall' || this.tool === 'crate' || this.tool === 'ramp' || this.tool === 'plat') {
      this.blueprint.objects.push({
        kind: this.tool, x: h.x, y: h.y, z: h.z,
        w: this.w, h: this.h, d: this.d,
        tex: this.tool === 'ramp' ? 'RAMP_STEPS' : this.tex,
        rot: this.rot
      });
      SFX.playUIClick();
      this.rebuildLive(`${this.tool.toUpperCase()} posé (${h.x}, ${h.y}, ${h.z})`);
    } else if (this.tool === 'palm') {
      if (!this.blueprint.palms) this.blueprint.palms = [];
      this.blueprint.palms.push({ x: h.x, y: h.y, z: h.z, h: 5.2 });
      SFX.playUIClick();
      this.rebuildLive(`Palmier 🌴 posé (${h.x}, ${h.z})`);
    } else if (this.tool === 'spawn_ct') {
      this.blueprint.spawnsCT.push({ x: h.x, y: h.y, z: h.z, yaw: Math.PI });
      if (this.blueprint.spawnsCT.length > 8) this.blueprint.spawnsCT.shift();
      SFX.playUIClick();
      this.rebuildLive(`Spawn CT 🔵 posé (${h.x}, ${h.z})`);
    } else if (this.tool === 'spawn_t') {
      this.blueprint.spawnsT.push({ x: h.x, y: h.y, z: h.z, yaw: 0 });
      if (this.blueprint.spawnsT.length > 8) this.blueprint.spawnsT.shift();
      SFX.playUIClick();
      this.rebuildLive(`Spawn T 🟠 posé (${h.x}, ${h.z})`);
    } else if (this.tool === 'site_a') {
      this.blueprint.siteA = { x: h.x, z: h.z };
      SFX.playUIClick();
      this.rebuildLive(`Bombsite A 🅰️ déplacé (${h.x}, ${h.z})`);
    } else if (this.tool === 'site_b') {
      this.blueprint.siteB = { x: h.x, z: h.z };
      SFX.playUIClick();
      this.rebuildLive(`Bombsite B 🅱️ déplacé (${h.x}, ${h.z})`);
    }
  },
  exportJSON() {
    const clean = (this.blueprint.name || 'ma_map_forge').replace(/[^a-zA-Z0-9_-]/g, '_');
    const json = JSON.stringify(this.blueprint, null, 2);
    if (typeof downloadTextFile === 'function') downloadTextFile(`${clean}.forge.json`, json);
    this.setToast(`Exporté : ${clean}.forge.json 💾`);
  },
  importJSON(rawText) {
    try {
      const parsed = JSON.parse(rawText);
      if (!parsed || !Array.isArray(parsed.objects)) throw new Error('Format invalide');
      this.pushUndo();
      this.blueprint = parsed;
      this.syncControlsUI();
      this.rebuildLive(`Map « ${parsed.name || 'custom'} » importée (${parsed.objects.length} blocs) !`);
      return true;
    } catch (err) {
      this.setToast('Erreur : fichier .json de map invalide.');
      return false;
    }
  },
  renderEditorOverlays(R, nowSec) {
    const b = this.blueprint;
    // Draw CT & T Spawn pads + Sites A/B beacons
    for (const sp of (b.spawnsCT || [])) {
      R.drawCyl(sp.x, (sp.y || 0) + 0.08, sp.z, Math.PI * 0.5, 0, 0, 0.85, 0.85, 0.14, 0.22, 0.72, 1.0, 0.85, 1);
      R.drawCyl(sp.x, (sp.y || 0) + 0.9, sp.z, Math.PI * 0.5, 0, 0, 0.22, 0.22, 1.6, 0.22, 0.72, 1.0, 0.42, 1);
    }
    for (const sp of (b.spawnsT || [])) {
      R.drawCyl(sp.x, (sp.y || 0) + 0.08, sp.z, Math.PI * 0.5, 0, 0, 0.85, 0.85, 0.14, 1.0, 0.52, 0.14, 0.85, 1);
      R.drawCyl(sp.x, (sp.y || 0) + 0.9, sp.z, Math.PI * 0.5, 0, 0, 0.22, 0.22, 1.6, 1.0, 0.52, 0.14, 0.42, 1);
    }
    if (b.siteA) {
      R.drawCyl(b.siteA.x, 1.6, b.siteA.z, Math.PI * 0.5, 0, 0, 0.16, 0.16, 3.2, 1.0, 0.25, 0.22, 0.55, 1);
      R.drawSphere(b.siteA.x, 3.3 + Math.sin(nowSec * 4) * 0.15, b.siteA.z, 0, 0, 0, 0.55, 0.55, 0.55, 1.0, 0.30, 0.24, 0.92, 1);
    }
    if (b.siteB) {
      R.drawCyl(b.siteB.x, 1.6, b.siteB.z, Math.PI * 0.5, 0, 0, 0.16, 0.16, 3.2, 1.0, 0.75, 0.18, 0.55, 1);
      R.drawSphere(b.siteB.x, 3.3 + Math.sin(nowSec * 4 + 1.5) * 0.15, b.siteB.z, 0, 0, 0, 0.55, 0.55, 0.55, 1.0, 0.80, 0.22, 0.92, 1);
    }
    // Draw live 3D Ghost Preview (or Red Delete Highlight in Erase mode)
    const h = this.hover;
    if (!h) return;
    if (this.tool === 'erase') {
      if (h.hitObjIdx >= 0 && b.objects[h.hitObjIdx]) {
        const o = b.objects[h.hitObjIdx];
        const { sx, sy, sz } = forgeObjDims(o);
        R.drawCube(o.x, o.y + sy * 0.5, o.z, 0, 0, 0, sx + 0.14, sy + 0.14, sz + 0.14, 1.0, 0.18, 0.16, 0.45, 1);
      } else if (h.hitPalmIdx >= 0 && b.palms[h.hitPalmIdx]) {
        const pl = b.palms[h.hitPalmIdx];
        R.drawCyl(pl.x, 2.5, pl.z, Math.PI * 0.5, 0, 0, 1.2, 1.2, 5.0, 1.0, 0.18, 0.16, 0.42, 1);
      }
      return;
    }
    const pulse = 0.42 + Math.sin(nowSec * 7) * 0.12;
    if (this.tool === 'wall' || this.tool === 'crate' || this.tool === 'ramp' || this.tool === 'plat') {
      const { sx, sy, sz } = forgeObjDims({ w: this.w, h: this.h, d: this.d, rot: this.rot });
      const col = this.tool === 'ramp' ? [0.28, 0.88, 1.0] : [0.35, 1.0, 0.48];
      R.drawCube(h.x, h.y + sy * 0.5, h.z, 0, 0, 0, sx, sy, sz, col[0], col[1], col[2], pulse, 1);
    } else if (this.tool === 'palm') {
      R.drawCyl(h.x, h.y + 2.5, h.z, Math.PI * 0.5, 0, 0, 0.4, 0.5, 5.0, 0.35, 1.0, 0.48, pulse, 1);
    } else {
      const col = this.tool === 'spawn_ct' ? [0.25, 0.78, 1.0] : (this.tool === 'spawn_t' ? [1.0, 0.55, 0.18] : [1.0, 0.25, 0.22]);
      R.drawCyl(h.x, h.y + 0.8, h.z, Math.PI * 0.5, 0, 0, 0.9, 0.9, 1.6, col[0], col[1], col[2], pulse + 0.12, 1);
    }
  }
};

function buildMapById(mapId) {
  if (mapId === 'custom_forge') return compileForgeMap(FORGE.blueprint);
  if (mapId === 'de_mirage') return buildMirageMap();
  if (mapId === 'aim_botz') return buildAimBotzMap();
  if (mapId === 'de_inferno') return buildInfernoMap();
  if (mapId === 'de_aztec') return buildAztecMap();
  if (mapId === 'fy_iceworld') return buildIceworldMap();
  if (mapId === 'aim_map') return buildAimMap();
  if (mapId === 'awp_lego_2') return buildAwpLego2Map();
  return buildDust2Map();
}

function sampleRampY(r, x, z) {
  let t = 0;
  if (r.dir === 'N') t = (r.z2 - z) / (r.z2 - r.z1);
  else if (r.dir === 'S') t = (z - r.z1) / (r.z2 - r.z1);
  else if (r.dir === 'E') t = (x - r.x1) / (r.x2 - r.x1);
  else if (r.dir === 'W') t = (r.x2 - x) / (r.x2 - r.x1);
  return lerp(r.yLow, r.yHigh, clamp(t, 0, 1));
}

function getCallout(x, y, z) {
  return (game.map && game.map.getCallout) ? game.map.getCallout(x, y, z) : 'DE_DUST2';
}

/* ============================================================================
   5. PHYSICS & RAYCASTING (Watertight AABB + Ramp Collision)
============================================================================ */
function moveEntity(ent, dt, map, wishX, wishZ, speed, wantJump, crouching) {
  const radius = 0.38;
  const targetH = crouching ? 1.24 : 1.82;
  ent.height = lerp(ent.height, targetH, clamp(dt * 14, 0, 1));
  const curSpeed = crouching ? speed * 0.52 : speed;

  // Source-style movement acceleration + responsive air-strafing
  if (ent.onGround) {
    const accel = 14.5;
    ent.vx = lerp(ent.vx, wishX * curSpeed, clamp(dt * accel, 0, 1));
    ent.vz = lerp(ent.vz, wishZ * curSpeed, clamp(dt * accel, 0, 1));
  } else if (Math.abs(wishX) > 0.01 || Math.abs(wishZ) > 0.01) {
    // Classic CS:Source air-strafe acceleration
    const airWishSpd = Math.min(curSpeed, 4.4);
    const curDot = ent.vx * wishX + ent.vz * wishZ;
    const addSpd = airWishSpd - curDot;
    if (addSpd > 0) {
      const acc = Math.min(addSpd, 18.0 * curSpeed * dt);
      ent.vx += wishX * acc;
      ent.vz += wishZ * acc;
      const spdNow = Math.hypot(ent.vx, ent.vz);
      const maxAir = curSpeed * 1.24;
      if (spdNow > maxAir) { ent.vx *= maxAir / spdNow; ent.vz *= maxAir / spdNow; }
    }
  }

  const grav = (typeof game !== 'undefined' && game.gravity) ? game.gravity : 22.0;
  if (wantJump && ent.onGround) {
    ent.vy = grav < 12 ? 9.4 : 7.5;
    ent.onGround = false;
  }
  ent.vy -= grav * dt;

  // Horizontal X
  let nx = ent.x + ent.vx * dt;
  if (!collidesHorizontal(nx, ent.y, ent.z, radius, ent.height, map)) {
    ent.x = nx;
  } else {
    ent.vx = 0;
  }
  // Horizontal Z
  let nz = ent.z + ent.vz * dt;
  if (!collidesHorizontal(ent.x, ent.y, nz, radius, ent.height, map)) {
    ent.z = nz;
  } else {
    ent.vz = 0;
  }

  // Vertical Y + floor / ramp snapping
  const ny = ent.y + ent.vy * dt;
  const floorY = map.getFloorY(ent.x, ent.z, ent.y);

  // Check ceiling hit
  if (ent.vy > 0) {
    for (let i = 0; i < map.boxes.length; i++) {
      const b = map.boxes[i];
      if (!b.solid) continue;
      if (ent.x + radius > b.x1 && ent.x - radius < b.x2 &&
          ent.z + radius > b.z1 && ent.z - radius < b.z2) {
        if (ent.y + ent.height <= b.y1 + 0.08 && ny + ent.height > b.y1) {
          ent.vy = 0;
          break;
        }
      }
    }
  }

  const wasAir = !ent.onGround;
  const fallSpd = -ent.vy;
  if (ny <= floorY + 0.02 && ent.vy <= 0) {
    ent.y = floorY;
    ent.vy = 0;
    ent.onGround = true;
    if (wasAir && fallSpd > 3.8) {
      ent.landDip = clamp(fallSpd * 0.016, 0.04, 0.16);
      if (ent.isPlayer) SFX.playFootstep(0, map.getFloorTex ? map.getFloorTex(ent.x, ent.z, ent.y) : 0);
    }
  } else if (ent.onGround && floorY > ent.y - 0.55 && floorY <= ent.y + 0.60) {
    // Smooth downhill/uphill ramp tracking
    ent.y = floorY;
    ent.vy = 0;
    ent.onGround = true;
  } else {
    ent.y = ny;
    ent.onGround = false;
  }

  // Keep inside current map bounds
  const bnd = map.bounds || { xMin: -37.4, xMax: 37.4, zMin: -35.4, zMax: 43.4 };
  ent.x = clamp(ent.x, bnd.xMin, bnd.xMax);
  ent.z = clamp(ent.z, bnd.zMin, bnd.zMax);
}

function collidesHorizontal(x, y, z, r, h, map) {
  const stepMax = y + 0.56;
  const top = y + h - 0.05;
  for (let i = 0; i < map.boxes.length; i++) {
    const b = map.boxes[i];
    if (!b.solid) continue;
    if (b.y2 <= stepMax || b.y1 >= top) continue;
    if (x + r > b.x1 && x - r < b.x2 && z + r > b.z1 && z - r < b.z2) {
      return true;
    }
  }
  return false;
}

function rayAABB(ox, oy, oz, dx, dy, dz, x1, y1, z1, x2, y2, z2, maxT) {
  let tmin = 0, tmax = maxT;
  if (Math.abs(dx) < 1e-8) {
    if (ox < x1 || ox > x2) return -1;
  } else {
    const inv = 1 / dx;
    let t1 = (x1 - ox) * inv, t2 = (x2 - ox) * inv;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
    if (t1 > tmin) tmin = t1;
    if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return -1;
  }
  if (Math.abs(dy) < 1e-8) {
    if (oy < y1 || oy > y2) return -1;
  } else {
    const inv = 1 / dy;
    let t1 = (y1 - oy) * inv, t2 = (y2 - oy) * inv;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
    if (t1 > tmin) tmin = t1;
    if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return -1;
  }
  if (Math.abs(dz) < 1e-8) {
    if (oz < z1 || oz > z2) return -1;
  } else {
    const inv = 1 / dz;
    let t1 = (z1 - oz) * inv, t2 = (z2 - oz) * inv;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
    if (t1 > tmin) tmin = t1;
    if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return -1;
  }
  return tmin >= 0 ? tmin : -1;
}

function raycastWorld(ox, oy, oz, dx, dy, dz, maxT, map) {
  let best = maxT;
  for (let i = 0; i < map.boxes.length; i++) {
    const b = map.boxes[i];
    if (!b.solid) continue;
    const t = rayAABB(ox, oy, oz, dx, dy, dz, b.x1, b.y1, b.z1, b.x2, b.y2, b.z2, best);
    if (t >= 0 && t < best) best = t;
  }
  // Also approximate ramps as low blocks for gunfire occlusion
  for (let i = 0; i < map.ramps.length; i++) {
    const r = map.ramps[i];
    const t = rayAABB(ox, oy, oz, dx, dy, dz, r.x1, r.yLow - 0.4, r.z1, r.x2, (r.yLow + r.yHigh) * 0.5, r.z2, best);
    if (t >= 0 && t < best) best = t;
  }
  return best;
}

function rayBlockedBySmoke(ox, oy, oz, dx, dy, dz, maxT, smokes) {
  for (let i = 0; i < smokes.length; i++) {
    const s = smokes[i];
    if (s.life < 0.8) continue;
    const cx = s.x, cy = s.y + 1.55, cz = s.z;
    const rx = cx - ox, ry = cy - oy, rz = cz - oz;
    const proj = clamp(rx * dx + ry * dy + rz * dz, 0, maxT);
    const px = ox + dx * proj - cx;
    const py = oy + dy * proj - cy;
    const pz = oz + dz * proj - cz;
    const rad = s.radius * 1.04;
    if (px * px + py * py + pz * pz < rad * rad) return true;
  }
  return false;
}

function getSmokeDensityAt(x, y, z, smokes) {
  let maxD = 0;
  for (let i = 0; i < smokes.length; i++) {
    const s = smokes[i];
    const fade = clamp(s.life / 2.2, 0, 1);
    const dx = x - s.x, dy = (y - (s.y + 1.5)) * 0.9, dz = z - s.z;
    const dist = Math.hypot(dx, dy, dz);
    const outerR = s.radius * 1.16;
    const innerR = s.radius * 0.86;
    if (dist < outerR) {
      const dens = clamp((outerR - dist) / Math.max(0.2, outerR - innerR), 0, 1) * fade;
      if (dens > maxD) maxD = dens;
    }
  }
  return maxD;
}

/* ============================================================================
   6. PROCEDURAL HD TEXTURES (512x512 Canvas2D -> Anisotropic WebGL)
============================================================================ */
function createTextureCanvas(id) {
  const S = (id === TEX_IDS.FLAT_WHITE) ? 16 : (id >= TEX_IDS.SPRAY_TARGET ? 256 : 512);
  const c = document.createElement('canvas');
  c.width = S; c.height = S;
  const g = c.getContext('2d');

  // Fast deterministic PRNG per texture for crisp, repeatable Dust2 art
  let seed = (id + 1) * 2654435761 >>> 0;
  function r01() {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  function rR(a, b) { return a + r01() * (b - a); }

  function addGrain(amt, warmBias = 0) {
    const img = g.getImageData(0, 0, S, S);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const n = (r01() - 0.5) * amt;
      d[i]   = clamp(d[i] + n + warmBias, 0, 255);
      d[i+1] = clamp(d[i+1] + n + warmBias * 0.6, 0, 255);
      d[i+2] = clamp(d[i+2] + n - warmBias * 0.4, 0, 255);
    }
    g.putImageData(img, 0, 0);
  }

  function drawCrack(x0, y0, steps, len, alpha = 0.28) {
    g.save();
    g.strokeStyle = `rgba(68, 48, 28, ${alpha})`;
    g.lineWidth = rR(1.0, 2.2);
    g.beginPath();
    let x = x0, y = y0, ang = rR(0, Math.PI * 2);
    g.moveTo(x, y);
    for (let i = 0; i < steps; i++) {
      ang += rR(-0.75, 0.75);
      x += Math.cos(ang) * len;
      y += Math.sin(ang) * len;
      g.lineTo(x, y);
    }
    g.stroke();
    g.restore();
  }

  if (id === TEX_IDS.SAND_GROUND || id === TEX_IDS.SITE_A || id === TEX_IDS.SITE_B) {
    // CS2 Source-2 bright sun-bleached Moroccan sandstone flagstones + wind-blown sand
    g.fillStyle = '#e0cca2';
    g.fillRect(0, 0, S, S);
    const tile = 128;
    for (let row = 0; row < 4; row++) {
      const off = (row % 2) * 64;
      for (let col = -1; col <= 4; col++) {
        const tx = col * tile + off, ty = row * tile;
        const v = Math.floor(rR(-9, 10));
        g.fillStyle = `rgb(${225+v},${204+v},${162+v})`;
        g.fillRect(tx + 3, ty + 3, tile - 6, tile - 6);
        g.fillStyle = 'rgba(255,250,235,0.28)';
        g.fillRect(tx + 3, ty + 3, tile - 6, 4);
        g.fillRect(tx + 3, ty + 3, 4, tile - 6);
        g.fillStyle = 'rgba(128,104,70,0.24)';
        g.fillRect(tx, ty + tile - 4, tile, 4);
        g.fillRect(tx + tile - 4, ty, 4, tile);
      }
    }
    for (let i = 0; i < 18; i++) {
      const rx = rR(0, S), ry = rR(0, S), rw = rR(65, 190), rh = rR(20, 56);
      const gr = g.createRadialGradient(rx, ry, 4, rx, ry, rw * 0.6);
      gr.addColorStop(0, 'rgba(240,224,186,0.44)');
      gr.addColorStop(1, 'rgba(240,224,186,0)');
      g.fillStyle = gr;
      g.fillRect(rx - rw, ry - rh, rw * 2, rh * 2);
    }
    for (let i = 0; i < 360; i++) {
      const dark = r01() > 0.45;
      g.fillStyle = dark ? 'rgba(138,112,76,0.22)' : 'rgba(252,244,220,0.30)';
      const ps = rR(2, 6);
      g.fillRect(rR(0, S), rR(0, S), ps, ps * rR(0.6, 1.4));
    }
    for (let i = 0; i < 5; i++) drawCrack(rR(0, S), rR(0, S), 6, 14, 0.18);
    addGrain(16, 2);

    if (id === TEX_IDS.SITE_A || id === TEX_IDS.SITE_B) {
      g.save();
      g.strokeStyle = 'rgba(198, 32, 24, 0.88)';
      g.lineWidth = 18;
      g.strokeRect(34, 34, S - 68, S - 68);
      g.strokeStyle = 'rgba(255, 232, 192, 0.28)';
      g.lineWidth = 4;
      g.strokeRect(52, 52, S - 104, S - 104);
      g.fillStyle = 'rgba(206, 34, 24, 0.92)';
      g.font = '900 300px Impact, Arial Black, sans-serif';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(id === TEX_IDS.SITE_A ? 'A' : 'B', S / 2, S / 2 + 16);
      for (let i = 0; i < 150; i++) {
        g.fillStyle = r01() > 0.35 ? 'rgba(225,204,162,0.42)' : 'rgba(190,28,20,0.38)';
        g.fillRect(rR(40, S - 40), rR(40, S - 40), rR(3, 12), rR(2, 8));
      }
      g.restore();
    }
  } else if (id === TEX_IDS.SAND_WALL) {
    // CS2 bright sun-washed cream/sandstone Moroccan plaster with clean molding & subtle brick reveals
    const grd = g.createLinearGradient(0, 0, 0, S);
    grd.addColorStop(0.00, '#ece0c4');
    grd.addColorStop(0.55, '#e0cca3');
    grd.addColorStop(0.88, '#d0b685');
    grd.addColorStop(1.00, '#b59868');
    g.fillStyle = grd;
    g.fillRect(0, 0, S, S);
    g.fillStyle = 'rgba(120,96,62,0.22)';
    g.fillRect(0, 18, S, 5);
    g.fillStyle = 'rgba(255,248,228,0.34)';
    g.fillRect(0, 23, S, 4);
    for (let y = 64; y < S; y += 64) {
      g.fillStyle = 'rgba(120,96,62,0.12)'; g.fillRect(0, y, S, 2);
      g.fillStyle = 'rgba(255,248,228,0.18)'; g.fillRect(0, y + 2, S, 2);
    }
    for (let p = 0; p < 2; p++) {
      const px = rR(48, S - 150), py = rR(110, S - 130);
      for (let r = 0; r < 3; r++) {
        for (let b = 0; b < 3; b++) {
          if (r01() < 0.28) continue;
          const bx = px + b * 36 + (r % 2) * 18, by = py + r * 20;
          g.fillStyle = `rgb(${194+Math.floor(rR(-8,8))},${162+Math.floor(rR(-8,8))},${120+Math.floor(rR(-6,6))})`;
          g.fillRect(bx, by, 33, 17);
          g.strokeStyle = 'rgba(108,84,54,0.35)';
          g.lineWidth = 1.5;
          g.strokeRect(bx, by, 33, 17);
        }
      }
    }
    for (let i = 0; i < 55; i++) {
      g.fillStyle = r01() > 0.5 ? 'rgba(176,144,98,0.11)' : 'rgba(252,244,222,0.16)';
      g.fillRect(rR(0, S), rR(0, S), rR(24, 96), rR(12, 42));
    }
    for (let i = 0; i < 6; i++) drawCrack(rR(0, S), rR(40, S - 40), 7, 16, 0.16);
    addGrain(15, 1.5);
  } else if (id === TEX_IDS.SAND_ARCH) {
    // CS2 crisp cream limestone ashlar masonry blocks
    g.fillStyle = '#b4986d';
    g.fillRect(0, 0, S, S);
    for (let row = 0; row < 8; row++) {
      const y = row * 64;
      const off = (row % 2) * 64;
      for (let col = -1; col < 5; col++) {
        const x = col * 128 + off;
        const sh = Math.floor(rR(-12, 12));
        g.fillStyle = `rgb(${222+sh},${198+sh},${154+sh})`;
        g.fillRect(x + 4, y + 4, 120, 56);
        g.fillStyle = 'rgba(255,250,235,0.32)';
        g.fillRect(x + 4, y + 4, 120, 5);
        g.fillRect(x + 4, y + 4, 5, 56);
        g.fillStyle = 'rgba(98,74,46,0.30)';
        g.fillRect(x + 4, y + 55, 120, 5);
        g.fillRect(x + 119, y + 4, 5, 56);
        for (let k = 0; k < 4; k++) {
          g.fillStyle = r01() > 0.5 ? 'rgba(154,126,86,0.13)' : 'rgba(248,236,208,0.16)';
          g.fillRect(x + rR(10, 100), y + rR(10, 44), rR(8, 22), rR(4, 10));
        }
      }
    }
    for (let i = 0; i < 4; i++) drawCrack(rR(0, S), rR(0, S), 5, 14, 0.20);
    addGrain(14, 1);
  } else if (id === TEX_IDS.WOOD_CRATE) {
    // Detailed Dust2 military wooden shipping crate with wood fibers, steel brackets & rivets
    g.fillStyle = '#946b3e';
    g.fillRect(0, 0, S, S);
    for (let y = 0; y < S; y += 64) {
      const v = Math.floor(rR(-10, 10));
      g.fillStyle = `rgb(${154+v},${112+v},${66+Math.floor(v*0.6)})`;
      g.fillRect(0, y + 3, S, 58);
      // Wood grain lines
      for (let f = 0; f < 14; f++) {
        g.fillStyle = r01() > 0.5 ? 'rgba(78,48,22,0.18)' : 'rgba(205,162,108,0.15)';
        g.fillRect(0, y + 5 + rR(0, 52), S, rR(1, 3));
      }
      g.fillStyle = 'rgba(42,26,12,0.65)';
      g.fillRect(0, y, S, 3);
    }
    // Diagonal timber brace with beveled edges
    g.save();
    g.strokeStyle = '#4a3016'; g.lineWidth = 54;
    g.beginPath(); g.moveTo(36, 36); g.lineTo(S - 36, S - 36); g.stroke();
    g.strokeStyle = '#7e5730'; g.lineWidth = 46;
    g.beginPath(); g.moveTo(36, 36); g.lineTo(S - 36, S - 36); g.stroke();
    g.strokeStyle = 'rgba(225,180,120,0.22)'; g.lineWidth = 6;
    g.beginPath(); g.moveTo(46, 26); g.lineTo(S - 26, S - 46); g.stroke();
    g.restore();
    // Heavy outer wooden frame
    g.strokeStyle = '#684623'; g.lineWidth = 52;
    g.strokeRect(26, 26, S - 52, S - 52);
    g.strokeStyle = '#36210e'; g.lineWidth = 5;
    g.strokeRect(3, 3, S - 6, S - 6);
    g.strokeRect(52, 52, S - 104, S - 104);
    // Rusted steel corner brackets & bolt heads
    const corners = [[0,0],[S-64,0],[0,S-64],[S-64,S-64]];
    for (const [cx, cy] of corners) {
      g.fillStyle = '#393c40';
      g.fillRect(cx, cy, 64, 22);
      g.fillRect(cx + (cx > 0 ? 42 : 0), cy, 22, 64);
      g.fillStyle = 'rgba(165,92,44,0.35)';
      g.fillRect(cx + 6, cy + 4, 26, 12);
      // Rivet bolts
      g.fillStyle = '#6a7076';
      g.beginPath(); g.arc(cx + 14, cy + 11, 4, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.arc(cx + 48, cy + 11, 4, 0, Math.PI * 2); g.fill();
    }
    // Crisp military stencil stamp
    g.fillStyle = 'rgba(28, 20, 12, 0.56)';
    g.font = 'bold 48px monospace';
    g.fillText('DUST-II', 148, 268);
    g.font = 'bold 22px monospace';
    g.fillText('MIL-SPEC // 04', 164, 304);
    addGrain(20, 1);
  } else if (id === TEX_IDS.WOOD_DOOR) {
    // Iconic Dust2 heavy double wooden doors with iron straps, rivets & weathering
    g.fillStyle = '#53351d';
    g.fillRect(0, 0, S, S);
    for (let x = 0; x < S; x += 64) {
      const v = Math.floor(rR(-8, 8));
      g.fillStyle = `rgb(${94+v},${60+Math.floor(v*0.7)},${34+Math.floor(v*0.5)})`;
      g.fillRect(x + 3, 0, 58, S);
      // Vertical wood grain
      for (let f = 0; f < 14; f++) {
        g.fillStyle = r01() > 0.5 ? 'rgba(38,22,10,0.22)' : 'rgba(148,100,58,0.15)';
        g.fillRect(x + 4 + rR(0, 52), 0, rR(1, 3), S);
      }
      g.fillStyle = 'rgba(24,14,6,0.75)';
      g.fillRect(x, 0, 4, S);
    }
    // Forged dark iron horizontal straps + highlight + rivets
    const bands = [76, S - 118];
    for (const by of bands) {
      g.fillStyle = '#242629'; g.fillRect(0, by, S, 36);
      g.fillStyle = 'rgba(180,192,205,0.16)'; g.fillRect(0, by + 2, S, 5);
      g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillRect(0, by + 34, S, 5);
      for (let rx = 28; rx < S; rx += 64) {
        g.fillStyle = '#585c64';
        g.beginPath(); g.arc(rx, by + 18, 7, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#9aa0aa';
        g.beginPath(); g.arc(rx - 2, by + 16, 2.5, 0, Math.PI * 2); g.fill();
      }
    }
    // Iron ring handle in center
    g.strokeStyle = '#383a40'; g.lineWidth = 8;
    g.beginPath(); g.arc(S * 0.72, S * 0.52, 22, 0, Math.PI * 2); g.stroke();
    addGrain(18, 0);
  } else if (id === TEX_IDS.TUNNEL_WALL) {
    // Atmospheric dark stone tunnel masonry with damp stains & deep joints
    g.fillStyle = '#7c7260';
    g.fillRect(0, 0, S, S);
    for (let row = 0; row < 8; row++) {
      const y = row * 64, off = (row % 2) * 64;
      for (let col = -1; col < 5; col++) {
        const x = col * 128 + off;
        const sh = Math.floor(rR(-14, 14));
        g.fillStyle = `rgb(${132+sh},${122+sh},${104+sh})`;
        g.fillRect(x + 3, y + 3, 122, 58);
        g.fillStyle = 'rgba(30,26,22,0.48)';
        g.fillRect(x, y, 128, 4);
        g.fillRect(x, y, 4, 64);
        g.fillStyle = 'rgba(210,198,175,0.12)';
        g.fillRect(x + 4, y + 4, 120, 3);
      }
    }
    // Vertical damp/soot streaks near ceiling & floor
    const dg = g.createLinearGradient(0, 0, 0, S);
    dg.addColorStop(0, 'rgba(20,18,14,0.34)');
    dg.addColorStop(0.25, 'rgba(0,0,0,0)');
    dg.addColorStop(0.78, 'rgba(0,0,0,0)');
    dg.addColorStop(1, 'rgba(24,20,15,0.42)');
    g.fillStyle = dg; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 6; i++) drawCrack(rR(0, S), rR(0, S), 6, 15, 0.3);
    addGrain(24, 0);
  } else if (id === TEX_IDS.TUNNEL_FLOOR) {
    // Worn stone cobble slabs with dusty joints
    g.fillStyle = '#6c6253';
    g.fillRect(0, 0, S, S);
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 4; col++) {
        const x = col * 128, y = row * 128;
        const sh = Math.floor(rR(-10, 10));
        g.fillStyle = `rgb(${112+sh},${103+sh},${87+sh})`;
        g.fillRect(x + 4, y + 4, 120, 120);
        g.strokeStyle = 'rgba(34,30,24,0.55)';
        g.lineWidth = 4;
        g.strokeRect(x + 2, y + 2, 124, 124);
      }
    }
    for (let i = 0; i < 200; i++) {
      g.fillStyle = r01() > 0.5 ? 'rgba(182,162,126,0.2)' : 'rgba(38,34,28,0.22)';
      g.fillRect(rR(0, S), rR(0, S), rR(3, 11), rR(3, 11));
    }
    addGrain(26, 0);
  } else if (id === TEX_IDS.METAL_BLUE) {
    // Corrugated Dust2 industrial blue steel with bright specular ridges & rust drips
    g.fillStyle = '#38556b';
    g.fillRect(0, 0, S, S);
    for (let x = 0; x < S; x += 32) {
      const mg = g.createLinearGradient(x, 0, x + 32, 0);
      mg.addColorStop(0.0, '#2a4153');
      mg.addColorStop(0.32, '#537894');
      mg.addColorStop(0.55, '#3b5a72');
      mg.addColorStop(0.85, '#203242');
      mg.addColorStop(1.0, '#2a4153');
      g.fillStyle = mg;
      g.fillRect(x, 0, 32, S);
    }
    // Horizontal panel seam + rivets
    g.fillStyle = 'rgba(12,18,24,0.55)'; g.fillRect(0, S/2 - 2, S, 4);
    for (let x = 16; x < S; x += 32) {
      g.fillStyle = '#8aa8be';
      g.beginPath(); g.arc(x, S/2 - 12, 3, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.arc(x, S/2 + 12, 3, 0, Math.PI * 2); g.fill();
    }
    // Organic rust streaks
    for (let i = 0; i < 34; i++) {
      const rx = rR(0, S), ry = rR(0, S);
      g.fillStyle = `rgba(148, 72, 30, ${rR(0.18, 0.42)})`;
      g.fillRect(rx, ry, rR(12, 44), rR(18, 68));
    }
    addGrain(16, 0);
  } else if (id === TEX_IDS.RAMP_STEPS) {
    // Chiseled Dust2 sandstone steps with shadow risers & worn sunlit treads
    g.fillStyle = '#c9ae80';
    g.fillRect(0, 0, S, S);
    for (let y = 0; y < S; y += 48) {
      g.fillStyle = 'rgba(72,52,28,0.42)'; g.fillRect(0, y, S, 8);
      g.fillStyle = 'rgba(255,244,210,0.34)'; g.fillRect(0, y + 8, S, 6);
      g.fillStyle = 'rgba(165,134,88,0.22)'; g.fillRect(0, y + 14, S, 34);
    }
    for (let i = 0; i < 240; i++) {
      g.fillStyle = r01() > 0.5 ? 'rgba(98,74,44,0.22)' : 'rgba(244,228,188,0.24)';
      g.fillRect(rR(0, S), rR(0, S), rR(3, 9), rR(2, 6));
    }
    addGrain(20, 1.5);
  } else if (id === TEX_IDS.ICE_WALL) {
    // Crystalline CS:Source fy_iceworld arctic ice blocks with frost fractures & specular sheen
    const gr = g.createLinearGradient(0, 0, S, S);
    gr.addColorStop(0.0, '#b5e3f8');
    gr.addColorStop(0.5, '#86cbe8');
    gr.addColorStop(1.0, '#6bb8de');
    g.fillStyle = gr; g.fillRect(0, 0, S, S);
    for (let row = 0; row < 4; row++) {
      const y = row * 128, off = (row % 2) * 64;
      for (let col = -1; col <= 4; col++) {
        const x = col * 128 + off;
        const v = Math.floor(rR(-12, 14));
        g.fillStyle = `rgba(${162+v},${218+v},${244+Math.min(11,v)},0.55)`;
        g.fillRect(x + 4, y + 4, 120, 120);
        g.fillStyle = 'rgba(255,255,255,0.42)';
        g.fillRect(x + 4, y + 4, 120, 6);
        g.fillRect(x + 4, y + 4, 6, 120);
        g.fillStyle = 'rgba(35,98,136,0.34)';
        g.fillRect(x, y + 123, 128, 5);
        g.fillRect(x + 123, y, 5, 128);
      }
    }
    // Internal crystalline fractures
    for (let i = 0; i < 18; i++) {
      g.strokeStyle = i % 2 === 0 ? 'rgba(240,252,255,0.48)' : 'rgba(42,115,156,0.30)';
      g.lineWidth = rR(1.2, 2.8);
      g.beginPath();
      let x = rR(0, S), y = rR(0, S);
      g.moveTo(x, y);
      for (let k = 0; k < 4; k++) { x += rR(-55, 55); y += rR(-55, 55); g.lineTo(x, y); }
      g.stroke();
    }
    addGrain(12, -2);
  } else if (id === TEX_IDS.SNOW_GROUND) {
    // Packed Arctic Snow flagstones with ice-blue wind drifts
    g.fillStyle = '#ddebf4'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 24; i++) {
      const rx = rR(0, S), ry = rR(0, S), rw = rR(65, 190);
      const rg = g.createRadialGradient(rx, ry, 4, rx, ry, rw * 0.65);
      rg.addColorStop(0, i % 2 === 0 ? 'rgba(255,255,255,0.55)' : 'rgba(154,200,228,0.30)');
      rg.addColorStop(1, 'rgba(220,238,248,0)');
      g.fillStyle = rg; g.fillRect(rx - rw, ry - rw, rw * 2, rw * 2);
    }
    for (let y = 0; y < S; y += 128) {
      g.fillStyle = 'rgba(116,162,196,0.22)'; g.fillRect(0, y, S, 3);
      g.fillRect(y, 0, 3, S);
    }
    for (let i = 0; i < 360; i++) {
      g.fillStyle = r01() > 0.4 ? 'rgba(255,255,255,0.55)' : 'rgba(130,175,208,0.28)';
      g.fillRect(rR(0, S), rR(0, S), rR(2, 6), rR(2, 6));
    }
    addGrain(14, -2);
  } else if (id === TEX_IDS.AZTEC_STONE) {
    // Carved Maya Temple Ashlar Stonework with moss crevices & ancient geometric frieze
    g.fillStyle = '#565d50'; g.fillRect(0, 0, S, S);
    for (let row = 0; row < 8; row++) {
      const y = row * 64, off = (row % 2) * 64;
      for (let col = -1; col < 5; col++) {
        const x = col * 128 + off;
        const v = Math.floor(rR(-15, 15));
        g.fillStyle = `rgb(${118+v},${122+v},${106+v})`;
        g.fillRect(x + 4, y + 4, 120, 56);
        g.fillStyle = 'rgba(218,224,202,0.18)'; g.fillRect(x + 4, y + 4, 120, 4);
        g.fillStyle = 'rgba(24,30,22,0.48)'; g.fillRect(x + 4, y + 56, 120, 4);
        // Carved Maya step-fret motif on alternating rows
        if (row === 1 || row === 5) {
          g.strokeStyle = 'rgba(42,48,36,0.42)'; g.lineWidth = 3;
          g.strokeRect(x + 18, y + 14, 92, 36);
          g.strokeRect(x + 34, y + 22, 60, 20);
        }
      }
    }
    // Lush jungle moss blotches growing in crevices
    for (let i = 0; i < 42; i++) {
      const mx = rR(0, S), my = rR(0, S), mr = rR(14, 48);
      const mg = g.createRadialGradient(mx, my, 2, mx, my, mr);
      mg.addColorStop(0, 'rgba(62, 108, 46, 0.42)');
      mg.addColorStop(1, 'rgba(62, 108, 46, 0)');
      g.fillStyle = mg; g.fillRect(mx - mr, my - mr, mr * 2, mr * 2);
    }
    for (let i = 0; i < 8; i++) drawCrack(rR(0, S), rR(0, S), 6, 14, 0.34);
    addGrain(22, -1);
  } else if (id === TEX_IDS.AZTEC_GROUND) {
    // Rain-damp mossy Maya temple paving slabs
    g.fillStyle = '#4e5645'; g.fillRect(0, 0, S, S);
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 4; col++) {
        const x = col * 128, y = row * 128;
        const v = Math.floor(rR(-12, 12));
        g.fillStyle = `rgb(${106+v},${110+v},${92+v})`;
        g.fillRect(x + 5, y + 5, 118, 118);
        g.strokeStyle = 'rgba(54,88,38,0.58)'; g.lineWidth = 6;
        g.strokeRect(x + 3, y + 3, 122, 122);
      }
    }
    for (let i = 0; i < 28; i++) {
      g.fillStyle = r01() > 0.4 ? 'rgba(64,106,44,0.28)' : 'rgba(145,148,125,0.22)';
      g.fillRect(rR(0, S), rR(0, S), rR(14, 44), rR(10, 36));
    }
    addGrain(24, 0);
  } else if (id === TEX_IDS.BRICK_WALL) {
    // Classic CS:Source aim_map warm terracotta/ochre industrial brickwork
    g.fillStyle = '#9c9284'; g.fillRect(0, 0, S, S);
    for (let row = 0; row < 16; row++) {
      const y = row * 32, off = (row % 2) * 42;
      for (let col = -1; col <= 6; col++) {
        const x = col * 85 + off;
        const v = Math.floor(rR(-18, 18));
        g.fillStyle = `rgb(${168+v},${92+Math.floor(v*0.6)},${62+Math.floor(v*0.5)})`;
        g.fillRect(x + 3, y + 3, 79, 26);
        g.fillStyle = 'rgba(255,220,185,0.16)'; g.fillRect(x + 3, y + 3, 79, 3);
        g.fillStyle = 'rgba(42,20,12,0.34)'; g.fillRect(x + 3, y + 26, 79, 3);
      }
    }
    addGrain(20, 2);
  } else if (id === TEX_IDS.CONCRETE_FLOOR) {
    // Tactical industrial concrete slabs with expansion joints & subtle wear
    g.fillStyle = '#8b8d8a'; g.fillRect(0, 0, S, S);
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 4; col++) {
        const x = col * 128, y = row * 128;
        const v = Math.floor(rR(-9, 9));
        g.fillStyle = `rgb(${144+v},${146+v},${142+v})`;
        g.fillRect(x + 3, y + 3, 122, 122);
        g.strokeStyle = 'rgba(44,48,46,0.45)'; g.lineWidth = 3;
        g.strokeRect(x + 1.5, y + 1.5, 125, 125);
      }
    }
    for (let i = 0; i < 36; i++) {
      g.fillStyle = r01() > 0.5 ? 'rgba(65,68,66,0.16)' : 'rgba(210,214,208,0.16)';
      g.fillRect(rR(0, S), rR(0, S), rR(20, 80), rR(14, 54));
    }
    addGrain(20, 0);
  } else if (id === TEX_IDS.WOOD_BRIDGE) {
    // Heavy weathered Maya suspension bridge timber planks + rope lashings
    g.fillStyle = '#382516'; g.fillRect(0, 0, S, S);
    for (let y = 0; y < S; y += 64) {
      const v = Math.floor(rR(-12, 12));
      g.fillStyle = `rgb(${118+v},${80+Math.floor(v*0.7)},${48+Math.floor(v*0.5)})`;
      g.fillRect(0, y + 4, S, 56);
      for (let f = 0; f < 10; f++) {
        g.fillStyle = 'rgba(40,24,12,0.22)';
        g.fillRect(0, y + 6 + rR(0, 48), S, rR(1, 3));
      }
      // Rope side lashings
      g.fillStyle = '#c4a668';
      g.fillRect(14, y + 10, 18, 44);
      g.fillRect(S - 32, y + 10, 18, 44);
    }
    addGrain(20, 1);
  } else if (id === TEX_IDS.WATER_SURFACE) {
    // Shimmering turquoise jungle river water with caustic ripples
    const wg = g.createLinearGradient(0, 0, S, S);
    wg.addColorStop(0.0, '#1e666e');
    wg.addColorStop(0.5, '#2b8288');
    wg.addColorStop(1.0, '#1a5a64');
    g.fillStyle = wg; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 48; i++) {
      const rx = rR(0, S), ry = rR(0, S);
      g.strokeStyle = 'rgba(175, 240, 238, 0.28)';
      g.lineWidth = rR(2, 5);
      g.beginPath();
      g.ellipse(rx, ry, rR(26, 75), rR(8, 22), rR(-0.3, 0.3), 0, Math.PI * 2);
      g.stroke();
    }
    addGrain(12, -2);
  } else if (id >= TEX_IDS.LEGO_YELLOW && id <= TEX_IDS.LEGO_GREEN) {
    // Glossy Studded ABS Lego Bricks (awp_lego_2)
    const palette = {
      [TEX_IDS.LEGO_YELLOW]: { base: '#f0c428', hi: '#ffe46b', lo: '#b58812' },
      [TEX_IDS.LEGO_RED]:    { base: '#d6362c', hi: '#ff6e63', lo: '#8c1c16' },
      [TEX_IDS.LEGO_BLUE]:   { base: '#276cd4', hi: '#64a3ff', lo: '#16428a' },
      [TEX_IDS.LEGO_GREEN]:  { base: '#349948', hi: '#65cc78', lo: '#1f632d' },
    }[id];
    g.fillStyle = palette.base;
    g.fillRect(0, 0, S, S);
    // Subtle brick seam grid (4x4 studs per tile)
    const cell = S / 4;
    g.strokeStyle = 'rgba(0,0,0,0.16)';
    g.lineWidth = 3;
    g.strokeRect(1.5, 1.5, S - 3, S - 3);
    g.strokeStyle = 'rgba(255,255,255,0.18)';
    g.lineWidth = 2;
    g.beginPath(); g.moveTo(3, S - 3); g.lineTo(3, 3); g.lineTo(S - 3, 3); g.stroke();
    // 16 embossed 3D Lego cylindrical studs with specular crescent
    for (let r = 0; r < 4; r++) {
      for (let c2 = 0; c2 < 4; c2++) {
        const cx = (c2 + 0.5) * cell, cy = (r + 0.5) * cell, rad = cell * 0.30;
        // Cast drop shadow
        g.fillStyle = palette.lo;
        g.beginPath(); g.arc(cx + 5, cy + 6, rad, 0, Math.PI * 2); g.fill();
        // Stud body
        g.fillStyle = palette.base;
        g.beginPath(); g.arc(cx, cy, rad, 0, Math.PI * 2); g.fill();
        // Top bevel ring
        g.strokeStyle = palette.hi; g.lineWidth = 4;
        g.beginPath(); g.arc(cx - 1, cy - 1, rad - 2, Math.PI * 0.85, Math.PI * 1.95); g.stroke();
        g.strokeStyle = palette.lo; g.lineWidth = 3;
        g.beginPath(); g.arc(cx + 1, cy + 1, rad - 2, -Math.PI * 0.05, Math.PI * 0.85); g.stroke();
      }
    }
    addGrain(6, 0);
  } else if (id === TEX_IDS.INFERNO_PLASTER) {
    // Warm Tuscan Mediterranean terracotta/cream villa plaster (de_inferno)
    const grd = g.createLinearGradient(0, 0, 0, S);
    grd.addColorStop(0.0, '#e8c4a0');
    grd.addColorStop(0.55, '#dca882');
    grd.addColorStop(1.0, '#b8825e');
    g.fillStyle = grd; g.fillRect(0, 0, S, S);
    // Decorative Italian stone cornice & lower wainscot trim
    g.fillStyle = 'rgba(255,244,228,0.34)'; g.fillRect(0, 22, S, 10);
    g.fillStyle = 'rgba(110,64,38,0.28)'; g.fillRect(0, 32, S, 5);
    g.fillStyle = 'rgba(128,98,74,0.36)'; g.fillRect(0, S - 76, S, 76);
    for (let i = 0; i < 55; i++) {
      g.fillStyle = r01() > 0.5 ? 'rgba(252,232,208,0.16)' : 'rgba(148,88,54,0.14)';
      g.fillRect(rR(0, S), rR(0, S), rR(28, 96), rR(14, 48));
    }
    for (let i = 0; i < 6; i++) drawCrack(rR(0, S), rR(40, S - 40), 6, 15, 0.22);
    addGrain(18, 2);
  } else if (id === TEX_IDS.COBBLESTONE) {
    // Hand-laid Italian piazza cobblestones (de_inferno)
    g.fillStyle = '#6c6258'; g.fillRect(0, 0, S, S);
    for (let row = 0; row < 8; row++) {
      const y = row * 64, off = (row % 2) * 32;
      for (let col = -1; col <= 8; col++) {
        const x = col * 64 + off;
        const v = Math.floor(rR(-18, 18));
        g.fillStyle = `rgb(${156+v},${144+v},${128+v})`;
        g.fillRect(x + 4, y + 4, 56, 56);
        g.fillStyle = 'rgba(255,248,234,0.22)'; g.fillRect(x + 4, y + 4, 56, 4);
        g.fillStyle = 'rgba(44,36,30,0.36)'; g.fillRect(x + 4, y + 56, 56, 4);
      }
    }
    addGrain(20, 1);
  } else if (id === TEX_IDS.CS2_TEAL) {
    // CS2 Dust2 signature weathered Moroccan turquoise-blue wooden doors & window shutters
    g.fillStyle = '#2d6870';
    g.fillRect(0, 0, S, S);
    for (let x = 0; x < S; x += 64) {
      const v = Math.floor(rR(-10, 10));
      g.fillStyle = `rgb(${44+v},${106+v},${116+v})`;
      g.fillRect(x + 2, 0, 60, S);
      g.fillStyle = 'rgba(18,44,48,0.45)';
      g.fillRect(x, 0, 3, S);
      g.fillStyle = 'rgba(180,228,232,0.16)';
      for (let i = 0; i < 16; i++) g.fillRect(x + rR(8, 52), rR(0, S), 2, rR(24, 90));
    }
    // Louvered shutter slats & weathered paint chips
    for (let y = 24; y < S; y += 32) {
      g.fillStyle = 'rgba(18,46,52,0.34)'; g.fillRect(10, y, S - 20, 5);
      g.fillStyle = 'rgba(140,208,214,0.20)'; g.fillRect(10, y + 5, S - 20, 3);
    }
    g.strokeStyle = 'rgba(20,42,46,0.75)'; g.lineWidth = 14;
    g.strokeRect(7, 7, S - 14, S - 14);
    for (let i = 0; i < 36; i++) {
      g.fillStyle = 'rgba(148,118,82,0.38)';
      g.fillRect(rR(14, S - 36), rR(14, S - 24), rR(6, 26), rR(4, 14));
    }
    addGrain(16, 0);
  } else if (id === TEX_IDS.CS2_CRATE_OLIVE) {
    // CS2 olive-drab military shipping crate (A Site / B Site / CT Box)
    g.fillStyle = '#4e593e';
    g.fillRect(0, 0, S, S);
    g.strokeStyle = '#2d3324'; g.lineWidth = 22;
    g.strokeRect(11, 11, S - 22, S - 22);
    // Horizontal & diagonal reinforcement ribs
    g.fillStyle = '#3f4832';
    g.fillRect(22, S/2 - 14, S - 44, 28);
    g.fillRect(S/2 - 14, 22, 28, S - 44);
    g.strokeStyle = '#363e2a'; g.lineWidth = 16;
    g.strokeRect(56, 56, S - 112, S - 112);
    // Corner metal brackets + stencil markings
    g.fillStyle = '#252920';
    for (const [cx, cy] of [[0,0],[S-54,0],[0,S-54],[S-54,S-54]]) g.fillRect(cx, cy, 54, 54);
    g.fillStyle = 'rgba(232,216,162,0.52)';
    g.font = 'bold 26px monospace';
    g.fillText('SUPPLY // D2', 78, 134);
    g.fillText('NATO-7.62', 78, 396);
    addGrain(16, 0);
  } else if (id >= TEX_IDS.SPRAY_TARGET) {
    // Classic CS:Source translucent wall spray graffiti logos
    g.clearRect(0, 0, S, S);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    if (id === TEX_IDS.SPRAY_TARGET) {
      g.strokeStyle = '#e53935'; g.lineWidth = 18;
      g.beginPath(); g.arc(S/2, S/2, 102, 0, Math.PI*2); g.stroke();
      g.strokeStyle = '#fff3d1'; g.lineWidth = 14;
      g.beginPath(); g.arc(S/2, S/2, 66, 0, Math.PI*2); g.stroke();
      g.fillStyle = '#e53935';
      g.beginPath(); g.arc(S/2, S/2, 26, 0, Math.PI*2); g.fill();
      g.strokeStyle = '#111'; g.lineWidth = 6;
      g.beginPath(); g.moveTo(S/2, 10); g.lineTo(S/2, S-10); g.moveTo(10, S/2); g.lineTo(S-10, S/2); g.stroke();
    } else if (id === TEX_IDS.SPRAY_SKULL) {
      g.fillStyle = 'rgba(20,22,20,0.88)';
      g.beginPath(); g.arc(S/2, S/2, 114, 0, Math.PI*2); g.fill();
      g.strokeStyle = '#f5b93b'; g.lineWidth = 10; g.stroke();
      g.fillStyle = '#f5eedc';
      g.font = '900 130px sans-serif';
      g.fillText('☠', S/2, S/2 + 8);
    } else if (id === TEX_IDS.SPRAY_LAMBDA) {
      g.fillStyle = 'rgba(235, 132, 22, 0.92)';
      g.beginPath(); g.arc(S/2, S/2, 112, 0, Math.PI*2); g.fill();
      g.strokeStyle = '#1a1510'; g.lineWidth = 14; g.stroke();
      g.fillStyle = '#1a1510';
      g.font = '900 156px Georgia, serif';
      g.fillText('λ', S/2, S/2 + 8);
    } else if (id === TEX_IDS.SPRAY_GG) {
      g.fillStyle = 'rgba(22, 34, 24, 0.88)';
      g.fillRect(16, 46, S - 32, S - 92);
      g.strokeStyle = '#ffd54f'; g.lineWidth = 10;
      g.strokeRect(16, 46, S - 32, S - 92);
      g.fillStyle = '#ffd54f';
      g.font = '900 112px Impact, sans-serif';
      g.fillText('GG!', S/2, S/2 + 6);
    } else if (id === TEX_IDS.SPRAY_CROWN) {
      g.fillStyle = 'rgba(22, 18, 12, 0.85)';
      g.beginPath(); g.arc(S/2, S/2, 114, 0, Math.PI*2); g.fill();
      g.strokeStyle = '#f5c542'; g.lineWidth = 10; g.stroke();
      g.fillStyle = '#ffd84d';
      g.beginPath();
      g.moveTo(58, 174); g.lineTo(48, 92); g.lineTo(94, 126); g.lineTo(128, 68);
      g.lineTo(162, 126); g.lineTo(208, 92); g.lineTo(198, 174); g.closePath(); g.fill();
      g.fillStyle = '#ff4b3e';
      g.beginPath(); g.arc(128, 152, 11, 0, Math.PI*2); g.fill();
    } else if (id === TEX_IDS.SPRAY_FLAME) {
      g.fillStyle = 'rgba(28, 12, 8, 0.84)';
      g.beginPath(); g.arc(S/2, S/2, 114, 0, Math.PI*2); g.fill();
      const fg = g.createLinearGradient(0, 40, 0, 220);
      fg.addColorStop(0, '#fff380'); fg.addColorStop(0.45, '#ff7b1c'); fg.addColorStop(1, '#d91e18');
      g.fillStyle = fg;
      g.beginPath();
      g.moveTo(128, 34); g.quadraticCurveTo(204, 110, 176, 186); g.quadraticCurveTo(128, 224, 80, 186);
      g.quadraticCurveTo(52, 110, 128, 34); g.fill();
      g.fillStyle = '#fff5b8';
      g.beginPath();
      g.moveTo(128, 102); g.quadraticCurveTo(162, 148, 148, 182); g.quadraticCurveTo(128, 198, 108, 182);
      g.quadraticCurveTo(94, 148, 128, 102); g.fill();
    } else if (id === TEX_IDS.SPRAY_BOLT) {
      g.fillStyle = 'rgba(10, 22, 36, 0.88)';
      g.beginPath(); g.arc(S/2, S/2, 114, 0, Math.PI*2); g.fill();
      g.strokeStyle = '#38e8ff'; g.lineWidth = 10; g.stroke();
      g.fillStyle = '#52f0ff';
      g.beginPath();
      g.moveTo(148, 36); g.lineTo(74, 136); g.lineTo(124, 136); g.lineTo(106, 220);
      g.lineTo(186, 114); g.lineTo(136, 114); g.closePath(); g.fill();
    } else {
      // Custom Graffiti Stencil Tag with Player's Pseudo & Rank!
      const tag = ((typeof game !== 'undefined' && game.playerName) ? game.playerName : 'CS:S PRO').slice(0, 14).toUpperCase();
      g.fillStyle = 'rgba(16, 20, 18, 0.88)';
      g.fillRect(10, 56, S - 20, S - 112);
      g.strokeStyle = '#e8c252'; g.lineWidth = 8;
      g.strokeRect(10, 56, S - 20, S - 112);
      g.fillStyle = '#ffcf4d';
      g.font = `900 ${tag.length > 9 ? 34 : 44}px Impact, Arial Black, sans-serif`;
      g.fillText(tag, S/2, S/2 - 6);
      g.fillStyle = '#6fb2ff';
      g.font = '800 22px monospace';
      g.fillText('★ CS:SOURCE ★', S/2, S/2 + 42);
    }
  } else {
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, S, S);
  }
  return c;
}

/* ============================================================================
   7. WEBGL 3D ENGINE v5.0 ULTRA HD
   (Real-Time 2048x2048 Soft Shadow Map + Anisotropic HD Textures +
    ACES Filmic Tone Mapping + Volumetric Desert Sky + 3D Primitives)
============================================================================ */
const AGENT_SKINS = {
  kofi_green: {
    id: 'kofi_green', name: 'Kofi (Locs • Vert • Sac Rouge)',
    headC: [0.25, 0.15, 0.09], skinC: [0.27, 0.16, 0.10],
    torsoC: [0.12, 0.50, 0.20], vestC: [0.08, 0.30, 0.13], legC: [0.10, 0.33, 0.14],
    sleeveC: [0.12, 0.48, 0.19], gloveC: [0.11, 0.13, 0.12], bootC: [0.12, 0.11, 0.10],
    hasLocs: true, locsCol: [0.07, 0.05, 0.04],
    backpackCol: [0.86, 0.10, 0.11], backpackAccent: [0.62, 0.06, 0.07],
    visorCol: [0.08, 0.09, 0.10], noHelmet: true,
  },
  gign_blue: {
    id: 'gign_blue', name: 'GIGN Bleu',
    headC: [0.76, 0.62, 0.52], skinC: [0.80, 0.62, 0.49],
    torsoC: [0.18, 0.29, 0.47], vestC: [0.11, 0.14, 0.19], legC: [0.14, 0.22, 0.36],
    sleeveC: [0.14, 0.22, 0.35], gloveC: [0.10, 0.12, 0.16], bootC: [0.11, 0.10, 0.09],
    helmC: [0.13, 0.18, 0.27], visorCol: [0.16, 0.42, 0.56], backpackCol: [0.14, 0.17, 0.22],
  },
  phoenix_sand: {
    id: 'phoenix_sand', name: 'Phoenix Désert',
    headC: [0.74, 0.58, 0.46], skinC: [0.78, 0.60, 0.47],
    torsoC: [0.62, 0.52, 0.34], vestC: [0.33, 0.36, 0.23], legC: [0.46, 0.38, 0.25],
    sleeveC: [0.44, 0.35, 0.23], gloveC: [0.22, 0.17, 0.13], bootC: [0.14, 0.11, 0.09],
    helmC: [0.22, 0.19, 0.15], visorCol: [0.12, 0.13, 0.15],
  },
  sas_stealth: {
    id: 'sas_stealth', name: 'SAS Noir',
    headC: [0.22, 0.23, 0.25], skinC: [0.72, 0.56, 0.45],
    torsoC: [0.14, 0.15, 0.18], vestC: [0.09, 0.10, 0.12], legC: [0.11, 0.12, 0.15],
    sleeveC: [0.13, 0.14, 0.17], gloveC: [0.08, 0.09, 0.10], bootC: [0.08, 0.08, 0.09],
    helmC: [0.10, 0.11, 0.14], visorCol: [0.14, 0.65, 0.38], backpackCol: [0.12, 0.13, 0.15],
  },
  guerrilla_olive: {
    id: 'guerrilla_olive', name: 'Guérilla',
    headC: [0.64, 0.46, 0.34], skinC: [0.66, 0.48, 0.36],
    torsoC: [0.36, 0.42, 0.22], vestC: [0.24, 0.26, 0.16], legC: [0.28, 0.30, 0.19],
    sleeveC: [0.34, 0.40, 0.21], gloveC: [0.18, 0.16, 0.13], bootC: [0.13, 0.11, 0.09],
    helmC: [0.18, 0.14, 0.11], bandanaCol: [0.84, 0.13, 0.13], visorCol: [0.12, 0.12, 0.12],
  },
  arctic_snow: {
    id: 'arctic_snow', name: 'Arctique',
    headC: [0.80, 0.66, 0.56], skinC: [0.82, 0.68, 0.58],
    torsoC: [0.82, 0.85, 0.88], vestC: [0.52, 0.56, 0.60], legC: [0.72, 0.76, 0.80],
    sleeveC: [0.80, 0.83, 0.86], gloveC: [0.22, 0.24, 0.27], bootC: [0.18, 0.19, 0.21],
    helmC: [0.76, 0.80, 0.84], visorCol: [0.10, 0.14, 0.20], backpackCol: [0.46, 0.50, 0.55],
  },
};
const DEFAULT_BOT_AGENT_POOL = {
  CT: ['kofi_green', 'gign_blue', 'sas_stealth', 'arctic_snow', 'gign_blue'],
  T:  ['kofi_green', 'phoenix_sand', 'guerrilla_olive', 'phoenix_sand', 'arctic_snow'],
};
const AGENT_SKIN_KEYS = Object.keys(AGENT_SKINS);
function pickRandomAgentSkin(excludeKey = null) {
  const pool = (excludeKey && AGENT_SKIN_KEYS.length > 1)
    ? AGENT_SKIN_KEYS.filter(k => k !== excludeKey)
    : AGENT_SKIN_KEYS;
  return pool[Math.floor(Math.random() * pool.length)] || 'kofi_green';
}
function getActivePlayerAgentSkinKey() {
  if (game.agentSkin && AGENT_SKINS[game.agentSkin]) return game.agentSkin;
  if (!game.resolvedAgentSkin || !AGENT_SKINS[game.resolvedAgentSkin]) {
    game.resolvedAgentSkin = pickRandomAgentSkin();
  }
  return game.resolvedAgentSkin;
}
function getAgentSkin(c) {
  if (c && c.agentSkin && AGENT_SKINS[c.agentSkin]) return AGENT_SKINS[c.agentSkin];
  if (c && c.isPlayer) return AGENT_SKINS[getActivePlayerAgentSkinKey()] || AGENT_SKINS.kofi_green;
  return (c && c.team === 'CT') ? AGENT_SKINS.gign_blue : AGENT_SKINS.phoenix_sand;
}
function isEnemyPlayer(c) {
  if (!c || !c.alive || c.isPlayer || !game.started) return false;
  if (game.gameMode === 'zombie' && game.me) return !!c.isZombie !== !!game.me.isZombie;
  if (typeof isFFA === 'function' && isFFA()) return true;
  return c.team !== game.playerTeam;
}
function isLouisName(name) {
  return typeof name === 'string' && name.trim().toLowerCase() === 'louis';
}
function hasPlayerCrown(name) {
  if (isLouisName(name)) return true;
  if (typeof ACCOUNTS !== 'undefined' && ACCOUNTS.isAdminName && ACCOUNTS.isAdminName(name)) return true;
  return false;
}
function fmtPlayerName(name) {
  return hasPlayerCrown(name) ? `👑 ${(name || '').trim()}` : (name || 'Joueur');
}

class WebGLRenderer {
  constructor(canvas, map) {
    this.canvas = canvas;
    // v13: prefer WebGL2 (true MSAA render targets + native depth textures), graceful WebGL1 fallback
    const ctxOpts = { antialias: (typeof game !== 'undefined' && game.gfxQuality === 'perf'), alpha: false, powerPreference: 'high-performance' };
    const forceGL1 = /[?&]webgl1=1/.test(location.search);
    let gl = null;
    if (!forceGL1) { try { gl = canvas.getContext('webgl2', ctxOpts); } catch (_) { gl = null; } }
    this.isGL2 = !!gl;
    if (!gl) gl = canvas.getContext('webgl', ctxOpts) || canvas.getContext('experimental-webgl', ctxOpts);
    if (!gl) throw new Error('WebGL non supporté par ce navigateur');
    this.gl = gl;
    this.dynLights = [];
    this.ptPosArr = new Float32Array(16);
    this.ptColArr = new Float32Array(12);
    this.curBuf = null;
    this.shadowSize = 2048;
    this.shadowReady = false;

    this.initShaders();
    this.initShadowMap();
    this.initTextures();
    this.buildStaticMapBuffers(map);
    this.buildUnitCube();
    this.buildUnitSphere(10, 14);
    this.buildUnitCyl(12);
    this.buildSkyQuad();
    this.initPostFX();

    this.proj = mat4Create();
    this.view = mat4Create();
    this.vp = mat4Create();
    this.model = mat4Create();
    this.mvp = mat4Create();
    this.lightProj = mat4Create();
    this.lightView = mat4Create();
    this.lightVP = mat4Create();
    this.flashPos = [0, -100, 0];
    this.flashInt = 0;

    // Precompute sun direction & static orthographic shadow frustum covering all of de_dust2
    const sunLen = Math.hypot(0.56, 0.74, 0.37);
    this.sunDir = [0.56 / sunLen, 0.74 / sunLen, 0.37 / sunLen];
    mat4Ortho(this.lightProj, -54, 54, -54, 54, 4, 165);
    mat4LookAt(
      this.lightView,
      this.sunDir[0] * 72, this.sunDir[1] * 72, 2 + this.sunDir[2] * 72,
      0, 2, 2,
      0, 1, 0
    );
    mat4Mul(this.lightVP, this.lightProj, this.lightView);
  }

  compileShader(type, src) {
    const gl = this.gl;
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      throw new Error(gl.getShaderInfoLog(s));
    }
    return s;
  }

  createProgram(vsSrc, fsSrc) {
    const gl = this.gl;
    const p = gl.createProgram();
    gl.attachShader(p, this.compileShader(gl.VERTEX_SHADER, vsSrc));
    gl.attachShader(p, this.compileShader(gl.FRAGMENT_SHADER, fsSrc));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(p));
    }
    return p;
  }

  initShaders() {
    const prec = `#ifdef GL_FRAGMENT_PRECISION_HIGH\nprecision highp float;\n#else\nprecision mediump float;\n#endif\n`;

    // 1. Real-Time Depth Shadow Pass Shader (16-bit RG depth packing -> works on 100% of WebGL1 GPUs)
    const vsShadow = `
      attribute vec3 aPos;
      uniform mat4 uLightMVP;
      void main() {
        gl_Position = uLightMVP * vec4(aPos, 1.0);
      }
    `;
    const fsShadow = prec + `
      void main() {
        float d = clamp(gl_FragCoord.z, 0.0, 0.99998);
        float hi = floor(d * 255.0) / 255.0;
        float lo = fract(d * 255.0);
        gl_FragColor = vec4(hi, lo, 0.0, 1.0);
      }
    `;
    this.shadowProg = this.createProgram(vsShadow, fsShadow);
    const gl = this.gl;
    this.shadowLoc = {
      aPos: gl.getAttribLocation(this.shadowProg, 'aPos'),
      uLightMVP: gl.getUniformLocation(this.shadowProg, 'uLightMVP'),
    };

    // 2. Main PBR-Inspired World Shader (Soft 3x3 PCF Shadows + Rim + Specular + ACES Filmic)
    const vsWorld = `
      attribute vec3 aPos;
      attribute vec3 aNorm;
      attribute vec2 aUV;
      attribute float aShade;
      uniform mat4 uMVP;
      uniform mat4 uModel;
      uniform mat4 uLightVP;
      varying vec3 vWorldPos;
      varying vec3 vNorm;
      varying vec2 vUV;
      varying float vShade;
      varying vec4 vLightPos;
      void main() {
        vec4 wp = uModel * vec4(aPos, 1.0);
        vWorldPos = wp.xyz;
        vNorm = normalize((uModel * vec4(aNorm, 0.0)).xyz);
        vUV = aUV;
        vShade = aShade;
        vLightPos = uLightVP * wp;
        gl_Position = uMVP * vec4(aPos, 1.0);
      }
    `;
    const fsWorld = prec + `
      uniform sampler2D uTex;
      uniform sampler2D uShadowMap;
      uniform vec4 uTint;
      uniform vec3 uCamPos;
      uniform vec3 uSunDir;
      uniform vec3 uSunCol;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform vec3 uFlashPos;
      uniform float uFlashInt;
      uniform float uUnlit;
      uniform float uSpecBoost;
      uniform float uShadowMode;
      uniform float uTexelSize;
      uniform vec4 uPtPos[4];
      uniform vec3 uPtCol[4];
      uniform vec4 uRimCol;
      varying vec3 vWorldPos;
      varying vec3 vNorm;
      varying vec2 vUV;
      varying float vShade;
      varying vec4 vLightPos;

      float unpackDepth(vec4 c) {
        return c.r + c.g / 255.0;
      }

      float sampleShadow(vec4 lp, float ndl) {
        if (uShadowMode < 0.5) return 1.0;
        vec3 sc = lp.xyz / lp.w;
        sc = sc * 0.5 + 0.5;
        if (sc.x < 0.002 || sc.x > 0.998 || sc.y < 0.002 || sc.y > 0.998 || sc.z > 0.999) return 1.0;
        float bias = max(0.0024 * (1.0 - ndl), 0.00075);
        float cur = sc.z - bias;
        if (uShadowMode < 1.5) {
          float d = unpackDepth(texture2D(uShadowMap, sc.xy));
          return cur <= d ? 1.0 : 0.0;
        }
        // Smooth 3x3 PCF soft shadow filtering
        float lit = 0.0;
        float ts = uTexelSize * 1.25;
        for (int ox = -1; ox <= 1; ox++) {
          for (int oy = -1; oy <= 1; oy++) {
            float d = unpackDepth(texture2D(uShadowMap, sc.xy + vec2(float(ox), float(oy)) * ts));
            lit += (cur <= d) ? 1.0 : 0.0;
          }
        }
        return lit / 9.0;
      }

      vec3 acesFilm(vec3 x) {
        return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
      }

      void main() {
        vec4 texCol = texture2D(uTex, vUV) * uTint;
        if (texCol.a < 0.04) discard;
        vec3 col;
        if (uUnlit > 0.5) {
          col = texCol.rgb;
        } else {
          vec3 n = normalize(vNorm);
          vec3 viewDir = normalize(uCamPos - vWorldPos);
          float ndl = max(dot(n, uSunDir), 0.0);
          float sh = (ndl > 0.01) ? sampleShadow(vLightPos, ndl) : 0.0;

          // Subtle world-space micro-detail relief so surfaces never look flat
          float micro = sin(vWorldPos.x * 13.0 + vWorldPos.z * 11.0) * sin(vWorldPos.y * 15.0 - vWorldPos.x * 7.0);
          float detail = 1.0 + micro * 0.025;

          // Per-map directional sunlight vs sky & bounce light
          vec3 sunCol = uSunCol * (ndl * 0.92 * sh);
          vec3 skyBounce = mix(vec3(0.46, 0.39, 0.31), vec3(0.50, 0.60, 0.75), n.y * 0.5 + 0.5) * 0.52;
          // Subtle back-fill light so shadowed faces retain crisp 3D form
          float backFill = max(dot(n, normalize(vec3(-uSunDir.x, 0.35, -uSunDir.z))), 0.0) * 0.16;
          vec3 fillCol = vec3(0.62, 0.70, 0.84) * backFill;

          // Blinn-Phong specular highlight + Fresnel rim sheen
          vec3 halfV = normalize(uSunDir + viewDir);
          float shininess = mix(26.0, 56.0, clamp(uSpecBoost * 0.6, 0.0, 1.0));
          float specStr = (0.14 + uSpecBoost * 0.32) * (0.25 + 0.75 * sh);
          float spec = pow(max(dot(n, halfV), 0.0), shininess) * specStr * (0.35 + 0.65 * ndl);
          float fresnel = pow(1.0 - max(dot(n, viewDir), 0.0), 3.2) * (0.06 + uSpecBoost * 0.14);

          // Dynamic muzzle flash / explosion warm point light
          vec3 toLight = uFlashPos - vWorldPos;
          float d2 = dot(toLight, toLight) + 0.8;
          float fl = uFlashInt / (1.0 + d2 * 0.12);

          vec3 light = (sunCol + skyBounce + fillCol) * vShade + vec3(1.0, 0.68, 0.28) * fl;
          // v13+: up to 4 extra dynamic point lights (enemy muzzle flashes, C4 blink, explosions)
          for (int i = 0; i < 4; i++) {
            vec4 pl = uPtPos[i];
            if (pl.w > 0.001) {
              vec3 tl = pl.xyz - vWorldPos;
              float pd2 = dot(tl, tl) + 0.6;
              float lam = 0.35 + 0.65 * max(dot(n, tl * inversesqrt(pd2)), 0.0);
              light += uPtCol[i] * (pl.w * lam / (1.0 + pd2 * 0.16));
            }
          }
          col = texCol.rgb * detail * light + vec3(1.0, 0.93, 0.80) * spec + vec3(0.76, 0.84, 0.96) * fresnel;
          // ACES Filmic tone mapping for rich sunlit contrast & deep shadows
          col = acesFilm(col * 1.08);

          // Crisp Valorant/CS2-style Red Fresnel Rim Highlight on enemy players
          if (uRimCol.a > 0.01) {
            float eRim = pow(1.0 - max(dot(n, viewDir), 0.0), 1.85);
            col = mix(col, uRimCol.rgb, clamp(eRim * 0.90 + 0.15, 0.0, 0.94) * uRimCol.a);
            col += uRimCol.rgb * (eRim * 0.58 * uRimCol.a);
          }
        }

        // Directional sun-scattering desert aerial perspective
        vec3 camToFrag = vWorldPos - uCamPos;
        float dist = length(camToFrag);
        float sunScatter = pow(max(dot(camToFrag / max(dist, 0.001), uSunDir), 0.0), 6.0);
        vec3 fogCol = mix(uFogColor, vec3(0.98, 0.87, 0.68), sunScatter * 0.55);
        float fogF = clamp(1.0 - exp(-dist * dist * uFogDensity), 0.0, 0.82);
        col = mix(col, fogCol, fogF * (1.0 - uUnlit * 0.82) * (1.0 - uRimCol.a * 0.55));
        gl_FragColor = vec4(col, texCol.a);
      }
    `;
    this.prog = this.createProgram(vsWorld, fsWorld);
    this.loc = {
      aPos: gl.getAttribLocation(this.prog, 'aPos'),
      aNorm: gl.getAttribLocation(this.prog, 'aNorm'),
      aUV: gl.getAttribLocation(this.prog, 'aUV'),
      aShade: gl.getAttribLocation(this.prog, 'aShade'),
      uMVP: gl.getUniformLocation(this.prog, 'uMVP'),
      uModel: gl.getUniformLocation(this.prog, 'uModel'),
      uLightVP: gl.getUniformLocation(this.prog, 'uLightVP'),
      uTex: gl.getUniformLocation(this.prog, 'uTex'),
      uShadowMap: gl.getUniformLocation(this.prog, 'uShadowMap'),
      uTint: gl.getUniformLocation(this.prog, 'uTint'),
      uCamPos: gl.getUniformLocation(this.prog, 'uCamPos'),
      uSunDir: gl.getUniformLocation(this.prog, 'uSunDir'),
      uSunCol: gl.getUniformLocation(this.prog, 'uSunCol'),
      uFogColor: gl.getUniformLocation(this.prog, 'uFogColor'),
      uFogDensity: gl.getUniformLocation(this.prog, 'uFogDensity'),
      uFlashPos: gl.getUniformLocation(this.prog, 'uFlashPos'),
      uFlashInt: gl.getUniformLocation(this.prog, 'uFlashInt'),
      uUnlit: gl.getUniformLocation(this.prog, 'uUnlit'),
      uSpecBoost: gl.getUniformLocation(this.prog, 'uSpecBoost'),
      uShadowMode: gl.getUniformLocation(this.prog, 'uShadowMode'),
      uTexelSize: gl.getUniformLocation(this.prog, 'uTexelSize'),
      uPtPos: gl.getUniformLocation(this.prog, 'uPtPos'),
      uPtCol: gl.getUniformLocation(this.prog, 'uPtCol'),
      uRimCol: gl.getUniformLocation(this.prog, 'uRimCol'),
    };

    // 3. Volumetric Desert Skybox Shader (Animated Drifting Clouds + Distant Dunes + Sun Corona)
    const vsSky = `
      attribute vec2 aPos;
      varying vec2 vNDC;
      void main() { vNDC = aPos; gl_Position = vec4(aPos, 0.999, 1.0); }
    `;
    const fsSky = prec + `
      uniform float uPitch;
      uniform float uYaw;
      uniform float uAspect;
      uniform float uTanHalfFov;
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uSkyHorizon;
      uniform vec3 uSkyMid;
      uniform vec3 uSkyZenith;
      varying vec2 vNDC;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }
      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }
      float fbm(vec2 p) {
        float v = 0.0, amp = 0.52;
        for (int i = 0; i < 4; i++) {
          v += amp * vnoise(p);
          p = p * 2.07 + vec2(13.1, 7.7);
          amp *= 0.48;
        }
        return v;
      }

      void main() {
        float cp = cos(uPitch), sp = sin(uPitch);
        float cy = cos(uYaw), sy = sin(uYaw);
        vec3 fwd = vec3(sy * cp, sp, -cy * cp);
        vec3 right = vec3(cy, 0.0, sy);
        vec3 up = cross(right, fwd);
        vec3 dir = normalize(fwd + right * (vNDC.x * uAspect * uTanHalfFov) + up * (vNDC.y * uTanHalfFov));

        float h = clamp(dir.y, -0.25, 1.0);
        vec3 col = mix(uSkyHorizon, uSkyMid, smoothstep(0.0, 0.30, h));
        col = mix(col, uSkyZenith, smoothstep(0.24, 0.82, h));

        // Atmospheric sun Mie glow & crisp solar disc
        float sunDot = max(dot(dir, uSunDir), 0.0);
        col += vec3(1.0, 0.86, 0.62) * pow(sunDot, 7.0) * 0.28;
        col += vec3(1.0, 0.92, 0.74) * pow(sunDot, 52.0) * 0.72;
        col += vec3(1.0, 0.98, 0.90) * smoothstep(0.9972, 0.9993, sunDot) * 1.25;

        // Animated wispy desert clouds projected onto sky dome
        if (dir.y > 0.02) {
          vec2 cuv = dir.xz / (dir.y + 0.24) * 1.15 + vec2(uTime * 0.012, uTime * 0.006);
          float cl = fbm(cuv);
          float clMask = smoothstep(0.48, 0.78, cl) * smoothstep(0.02, 0.22, dir.y) * smoothstep(0.92, 0.35, dir.y);
          vec3 cloudBase = mix(vec3(0.96, 0.91, 0.82), vec3(1.0, 0.96, 0.88), pow(sunDot, 3.0));
          vec3 cloudShadow = vec3(0.74, 0.72, 0.70);
          float clLit = smoothstep(0.46, 0.76, fbm(cuv + uSunDir.xz * 0.14));
          vec3 cloudCol = mix(cloudShadow, cloudBase, 0.45 + 0.55 * clLit);
          col = mix(col, cloudCol, clMask * 0.68);
        }

        // Distant Moroccan desert mountain & dune silhouettes along the horizon
        float az = atan(dir.z, dir.x);
        float ridge1 = 0.032 + 0.026 * sin(az * 3.0 + 0.6) + 0.015 * sin(az * 7.0 - 1.2) + 0.008 * cos(az * 13.0);
        float ridge2 = 0.014 + 0.016 * cos(az * 5.0 + 2.1) + 0.009 * sin(az * 11.0);
        float m1 = smoothstep(ridge1 + 0.006, ridge1 - 0.004, dir.y);
        float m2 = smoothstep(ridge2 + 0.005, ridge2 - 0.003, dir.y);
        col = mix(col, uSkyHorizon * 0.84, m1 * 0.65);
        col = mix(col, uSkyHorizon * 0.72, m2 * 0.80);

        gl_FragColor = vec4(col, 1.0);
      }
    `;
    this.skyProg = this.createProgram(vsSky, fsSky);
    this.skyLoc = {
      aPos: gl.getAttribLocation(this.skyProg, 'aPos'),
      uPitch: gl.getUniformLocation(this.skyProg, 'uPitch'),
      uYaw: gl.getUniformLocation(this.skyProg, 'uYaw'),
      uAspect: gl.getUniformLocation(this.skyProg, 'uAspect'),
      uTanHalfFov: gl.getUniformLocation(this.skyProg, 'uTanHalfFov'),
      uTime: gl.getUniformLocation(this.skyProg, 'uTime'),
      uSunDir: gl.getUniformLocation(this.skyProg, 'uSunDir'),
      uSkyHorizon: gl.getUniformLocation(this.skyProg, 'uSkyHorizon'),
      uSkyMid: gl.getUniformLocation(this.skyProg, 'uSkyMid'),
      uSkyZenith: gl.getUniformLocation(this.skyProg, 'uSkyZenith'),
    };
  }

  initShadowMap() {
    const gl = this.gl;
    const maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE) || 1024;
    this.shadowSize = Math.min(2048, maxTex);

    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, this.shadowSize, this.shadowSize, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.shadowTex = tex;

    const rb = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, rb);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, this.shadowSize, this.shadowSize);

    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb);
    this.shadowReady = (gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.shadowFBO = fbo;
  }

  initTextures() {
    const gl = this.gl;
    const anisoExt = gl.getExtension('EXT_texture_filter_anisotropic')
      || gl.getExtension('MOZ_EXT_texture_filter_anisotropic')
      || gl.getExtension('WEBKIT_EXT_texture_filter_anisotropic');
    const maxAniso = anisoExt ? Math.min(gl.getParameter(anisoExt.MAX_TEXTURE_MAX_ANISOTROPY_EXT) || 4, 16) : 0;

    this.textures = [];
    for (let id = 0; id <= TEX_IDS.SPRAY_CUSTOM; id++) {
      const c = createTextureCanvas(id);
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      const wrap = id >= TEX_IDS.SPRAY_TARGET ? gl.CLAMP_TO_EDGE : gl.REPEAT;
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
      if (anisoExt && maxAniso > 1) {
        gl.texParameterf(gl.TEXTURE_2D, anisoExt.TEXTURE_MAX_ANISOTROPY_EXT, maxAniso);
      }
      this.textures.push(tex);
    }
  }

  buildStaticMapBuffers(map) {
    const gl = this.gl;
    if (this.staticBatches) {
      for (const b of this.staticBatches) { try { gl.deleteBuffer(b.buf); } catch (_) {} }
    }
    const buckets = [];
    for (let i = 0; i <= TEX_IDS.CS2_CRATE_OLIVE; i++) buckets.push([]);

    function pushQuad(arr, p0, p1, p2, p3, nx, ny, nz, u1, v1, u2, v2, s0, s1) {
      arr.push(
        p0[0],p0[1],p0[2], nx,ny,nz, u1,v2, s0,
        p1[0],p1[1],p1[2], nx,ny,nz, u2,v2, s0,
        p2[0],p2[1],p2[2], nx,ny,nz, u2,v1, s1,
        p0[0],p0[1],p0[2], nx,ny,nz, u1,v2, s0,
        p2[0],p2[1],p2[2], nx,ny,nz, u2,v1, s1,
        p3[0],p3[1],p3[2], nx,ny,nz, u1,v1, s1
      );
    }

    for (const b of map.boxes) {
      const arr = buckets[b.tex];
      const { x1, y1, z1, x2, y2, z2, tile, shade } = b;
      const sx = x2 - x1, sy = y2 - y1, sz = z2 - z1;
      const isDecal = (b.tex === TEX_IDS.SITE_A || b.tex === TEX_IDS.SITE_B);
      const tx = isDecal ? 1 : sx * tile;
      const ty = isDecal ? 1 : sy * tile;
      const tz = isDecal ? 1 : sz * tile;
      // Richer contact AO darkening near wall bases
      const botS = shade * 0.78;
      const topS = shade * 1.03;

      if (isDecal && sy > sz) {
        pushQuad(arr, [x1,y1,z2],[x2,y1,z2],[x2,y2,z2],[x1,y2,z2], 0,0,1, 0,0, 1,1, shade,shade);
      } else {
        pushQuad(arr, [x1,y2,z2],[x2,y2,z2],[x2,y2,z1],[x1,y2,z1], 0,1,0, 0,0, tx,tz, topS,topS);
      }
      if (!isDecal) {
        pushQuad(arr, [x1,y1,z1],[x2,y1,z1],[x2,y1,z2],[x1,y1,z2], 0,-1,0, 0,0, tx,tz, botS,botS);
        pushQuad(arr, [x1,y1,z2],[x2,y1,z2],[x2,y2,z2],[x1,y2,z2], 0,0,1, 0,0, tx,ty, botS,shade);
        pushQuad(arr, [x2,y1,z1],[x1,y1,z1],[x1,y2,z1],[x2,y2,z1], 0,0,-1, 0,0, tx,ty, botS,shade);
        pushQuad(arr, [x2,y1,z2],[x2,y1,z1],[x2,y2,z1],[x2,y2,z2], 1,0,0, 0,0, tz,ty, botS,shade);
        pushQuad(arr, [x1,y1,z1],[x1,y1,z2],[x1,y2,z2],[x1,y2,z1], -1,0,0, 0,0, tz,ty, botS,shade);
      }
    }

    for (const r of map.ramps) {
      const arr = buckets[r.tex];
      const { x1, z1, x2, z2, yLow, yHigh, dir, shade } = r;
      let y00, y10, y11, y01;
      let nx = 0, ny = 1, nz = 0;
      if (dir === 'N') {
        y00 = y10 = yLow; y11 = y01 = yHigh;
        const dy = yHigh - yLow, dz = z2 - z1, l = Math.hypot(dy, dz);
        ny = dz / l; nz = dy / l;
      } else if (dir === 'S') {
        y00 = y10 = yHigh; y11 = y01 = yLow;
        const dy = yHigh - yLow, dz = z2 - z1, l = Math.hypot(dy, dz);
        ny = dz / l; nz = -dy / l;
      } else if (dir === 'E') {
        y00 = y01 = yLow; y10 = y11 = yHigh;
        const dy = yHigh - yLow, dx = x2 - x1, l = Math.hypot(dy, dx);
        ny = dx / l; nx = -dy / l;
      } else {
        y00 = y01 = yHigh; y10 = y11 = yLow;
        const dy = yHigh - yLow, dx = x2 - x1, l = Math.hypot(dy, dx);
        ny = dx / l; nx = dy / l;
      }
      const u = (x2 - x1) * 0.25, v = (z2 - z1) * 0.25;
      pushQuad(arr, [x1,y00,z2],[x2,y10,z2],[x2,y11,z1],[x1,y01,z1], nx,ny,nz, 0,0, u,v, shade,shade);
      const yb = Math.min(0, yLow - 0.5);
      pushQuad(arr, [x1,yb,z2],[x2,yb,z2],[x2,y10,z2],[x1,y00,z2], 0,0,1, 0,0, u,1, shade*0.8,shade);
      pushQuad(arr, [x2,yb,z1],[x1,yb,z1],[x1,y01,z1],[x2,y11,z1], 0,0,-1, 0,0, u,1, shade*0.8,shade);
      pushQuad(arr, [x2,yb,z2],[x2,yb,z1],[x2,y11,z1],[x2,y10,z2], 1,0,0, 0,0, v,1, shade*0.8,shade);
      pushQuad(arr, [x1,yb,z1],[x1,yb,z2],[x1,y00,z2],[x1,y01,z1], -1,0,0, 0,0, v,1, shade*0.8,shade);
    }

    this.staticBatches = [];
    for (let id = 0; id < buckets.length; id++) {
      if (buckets[id].length === 0) continue;
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(buckets[id]), gl.STATIC_DRAW);
      const isDecal = (id === TEX_IDS.SITE_A || id === TEX_IDS.SITE_B);
      this.staticBatches.push({ tex: id, buf, count: buckets[id].length / 9, castShadow: !isDecal });
    }
  }

  buildUnitCube() {
    const d = [];
    function q(p0, p1, p2, p3, nx, ny, nz) {
      d.push(
        p0[0],p0[1],p0[2], nx,ny,nz, 0,1, 1,
        p1[0],p1[1],p1[2], nx,ny,nz, 1,1, 1,
        p2[0],p2[1],p2[2], nx,ny,nz, 1,0, 1,
        p0[0],p0[1],p0[2], nx,ny,nz, 0,1, 1,
        p2[0],p2[1],p2[2], nx,ny,nz, 1,0, 1,
        p3[0],p3[1],p3[2], nx,ny,nz, 0,0, 1
      );
    }
    const h = 0.5;
    q([-h,-h, h],[ h,-h, h],[ h, h, h],[-h, h, h],  0, 0, 1);
    q([ h,-h,-h],[-h,-h,-h],[-h, h,-h],[ h, h,-h],  0, 0,-1);
    q([-h, h, h],[ h, h, h],[ h, h,-h],[-h, h,-h],  0, 1, 0);
    q([-h,-h,-h],[ h,-h,-h],[ h,-h, h],[-h,-h, h],  0,-1, 0);
    q([ h,-h, h],[ h,-h,-h],[ h, h,-h],[ h, h, h],  1, 0, 0);
    q([-h,-h,-h],[-h,-h, h],[-h, h, h],[-h, h,-h], -1, 0, 0);

    const gl = this.gl;
    this.cubeBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.cubeBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(d), gl.STATIC_DRAW);
    this.cubeCount = 36;
  }

  buildUnitSphere(latBands = 10, lonBands = 14) {
    const d = [];
    function vtx(lat, lon) {
      const th = (lat / latBands) * Math.PI;
      const ph = (lon / lonBands) * Math.PI * 2;
      const nx = Math.sin(th) * Math.cos(ph);
      const ny = Math.cos(th);
      const nz = Math.sin(th) * Math.sin(ph);
      return [nx * 0.5, ny * 0.5, nz * 0.5, nx, ny, nz, lon / lonBands, lat / latBands, 1];
    }
    for (let lat = 0; lat < latBands; lat++) {
      for (let lon = 0; lon < lonBands; lon++) {
        const a = vtx(lat, lon), b = vtx(lat + 1, lon);
        const c = vtx(lat + 1, lon + 1), e = vtx(lat, lon + 1);
        d.push(...a, ...e, ...b, ...b, ...e, ...c);
      }
    }
    const gl = this.gl;
    this.sphereBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.sphereBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(d), gl.STATIC_DRAW);
    this.sphereCount = d.length / 9;
  }

  buildUnitCyl(segs = 12) {
    // Cylinder aligned along Z axis (-0.5..+0.5), diameter 1.0 (radius 0.5)
    const d = [];
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2;
      const a1 = ((i + 1) / segs) * Math.PI * 2;
      const c0 = Math.cos(a0), s0 = Math.sin(a0);
      const c1 = Math.cos(a1), s1 = Math.sin(a1);
      const x0 = c0 * 0.5, y0 = s0 * 0.5, x1 = c1 * 0.5, y1 = s1 * 0.5;
      // Side quad
      d.push(
        x0, y0,  0.5, c0, s0, 0, 0, 1, 1,
        x1, y1,  0.5, c1, s1, 0, 1, 1, 1,
        x1, y1, -0.5, c1, s1, 0, 1, 0, 1,
        x0, y0,  0.5, c0, s0, 0, 0, 1, 1,
        x1, y1, -0.5, c1, s1, 0, 1, 0, 1,
        x0, y0, -0.5, c0, s0, 0, 0, 0, 1
      );
      // Front cap (+Z)
      d.push(
        0,  0,  0.5, 0, 0, 1, 0.5, 0.5, 1,
        x0, y0, 0.5, 0, 0, 1, 0.5, 0.5, 1,
        x1, y1, 0.5, 0, 0, 1, 0.5, 0.5, 1
      );
      // Back cap (-Z)
      d.push(
        0,  0,  -0.5, 0, 0, -1, 0.5, 0.5, 1,
        x1, y1, -0.5, 0, 0, -1, 0.5, 0.5, 1,
        x0, y0, -0.5, 0, 0, -1, 0.5, 0.5, 1
      );
    }
    const gl = this.gl;
    this.cylBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.cylBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(d), gl.STATIC_DRAW);
    this.cylCount = d.length / 9;
  }

  buildSkyQuad() {
    const gl = this.gl;
    this.skyBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.skyBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, 1,1, -1,-1, 1,1, -1,1]), gl.STATIC_DRAW);
  }

  /* ==========================================================================
     v13 ULTRA HD POST-PROCESSING PIPELINE
     Scene -> offscreen target (MSAA x4 on WebGL2 / FXAA on WebGL1)
           -> Bloom (1/4 res, dual gaussian) -> Sun God-Rays (depth-masked radial scattering)
           -> Composite: AA, sharpen, per-map color grading, vignette, film grain,
              damage chromatic aberration, low-HP desaturation, flashbang after-image.
     Dynamic resolution keeps 60 FPS on weak school PCs.
  ========================================================================== */
  initPostFX() {
    const gl = this.gl;
    const P = this.pfx = {
      supported: false, active: false, w: 0, h: 0, qw: 0, qh: 0,
      msaa: 0, depthTex: false, scale: 1.0, minScale: 0.55,
      slowT: 0, fastT: 0, lastT: 0, msBeforeDrop: 0, dropCheckT: 0, prevScale: 1.0, noDropUntil: 0,
      lastFlash: 0, afterValid: false, sunUV: [0.5, 0.5], sunVis: 0, frameNo: 0,
    };
    if (this.isGL2) {
      P.depthTex = true;
      P.maxSamples = gl.getParameter(gl.MAX_SAMPLES) || 0;
    } else {
      P.depthTex = !!gl.getExtension('WEBGL_depth_texture');
      P.maxSamples = 0;
    }
    try {
      this.initPostShaders();
      P.supported = true;
    } catch (e) {
      console.warn('[PostFX] désactivé :', e);
      P.supported = false;
    }
  }

  initPostShaders() {
    const gl = this.gl;
    const prec = `#ifdef GL_FRAGMENT_PRECISION_HIGH\nprecision highp float;\n#else\nprecision mediump float;\n#endif\n`;
    const vsQuad = `
      attribute vec2 aPos;
      varying vec2 vUV;
      void main() { vUV = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.0, 1.0); }
    `;
    const mk = (fs, uniforms) => {
      const prog = this.createProgram(vsQuad, prec + fs);
      const loc = { aPos: gl.getAttribLocation(prog, 'aPos') };
      for (const u of uniforms) loc[u] = gl.getUniformLocation(prog, u);
      return { prog, loc };
    };

    // Copy (flashbang after-image capture)
    this.ppCopy = mk(`
      uniform sampler2D uSrc;
      varying vec2 vUV;
      void main() { gl_FragColor = vec4(texture2D(uSrc, vUV).rgb, 1.0); }
    `, ['uSrc']);

    // Bright-pass + 4-tap downsample with soft knee
    this.ppBright = mk(`
      uniform sampler2D uSrc;
      uniform vec2 uTexel;
      uniform float uThreshold;
      varying vec2 vUV;
      vec3 pick(vec2 uv) {
        vec3 c = texture2D(uSrc, uv).rgb;
        float l = max(c.r, max(c.g, c.b));
        float k = clamp((l - uThreshold) / max(1.0 - uThreshold, 0.001), 0.0, 1.0);
        return c * k * k;
      }
      void main() {
        vec2 o = uTexel;
        vec3 c = pick(vUV + vec2(-o.x, -o.y)) + pick(vUV + vec2(o.x, -o.y))
               + pick(vUV + vec2(-o.x, o.y)) + pick(vUV + vec2(o.x, o.y));
        gl_FragColor = vec4(c * 0.25, 1.0);
      }
    `, ['uSrc', 'uTexel', 'uThreshold']);

    // Separable 9-tap gaussian (5 bilinear fetches)
    this.ppBlur = mk(`
      uniform sampler2D uSrc;
      uniform vec2 uDir;
      varying vec2 vUV;
      void main() {
        vec3 c = texture2D(uSrc, vUV).rgb * 0.2270270270;
        c += texture2D(uSrc, vUV + uDir * 1.3846153846).rgb * 0.3162162162;
        c += texture2D(uSrc, vUV - uDir * 1.3846153846).rgb * 0.3162162162;
        c += texture2D(uSrc, vUV + uDir * 3.2307692308).rgb * 0.0702702703;
        c += texture2D(uSrc, vUV - uDir * 3.2307692308).rgb * 0.0702702703;
        gl_FragColor = vec4(c, 1.0);
      }
    `, ['uSrc', 'uDir']);

    // Volumetric light scattering (sun god-rays) masked by the depth buffer (sky = depth 1.0)
    this.ppRays = mk(`
      uniform sampler2D uScene;
      uniform sampler2D uDepth;
      uniform vec2 uSunUV;
      uniform float uAspect;
      varying vec2 vUV;
      void main() {
        const int N = 30;
        vec2 delta = (uSunUV - vUV) * (0.92 / float(N));
        float dither = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
        vec2 uv = vUV + delta * dither;
        vec3 acc = vec3(0.0);
        float decay = 1.0;
        for (int i = 0; i < N; i++) {
          uv += delta;
          vec2 cuv = clamp(uv, vec2(0.001), vec2(0.999));
          float sky = step(0.99985, texture2D(uDepth, cuv).r);
          vec2 dd = (cuv - uSunUV) * vec2(uAspect, 1.0);
          float sunW = 0.18 + 1.6 * exp(-dot(dd, dd) * 14.0);
          acc += texture2D(uScene, cuv).rgb * (sky * sunW * decay);
          decay *= 0.958;
        }
        gl_FragColor = vec4(acc / float(N), 1.0);
      }
    `, ['uScene', 'uDepth', 'uSunUV', 'uAspect']);

    // Final composite
    this.ppComp = mk(`
      uniform sampler2D uScene;
      uniform sampler2D uBloom;
      uniform sampler2D uRays;
      uniform sampler2D uAfter;
      uniform vec2 uTexel;
      uniform vec2 uRes;
      uniform float uFxaa;
      uniform float uSharpen;
      uniform float uBloomStr;
      uniform float uRaysStr;
      uniform vec3 uRaysCol;
      uniform vec3 uGain;
      uniform vec3 uLift;
      uniform float uSat;
      uniform float uContrast;
      uniform float uExposure;
      uniform float uVignette;
      uniform float uGrain;
      uniform float uTime;
      uniform float uDamage;
      uniform float uLowHp;
      uniform float uFlash;
      uniform float uAfterAmt;
      varying vec2 vUV;

      const vec3 LUMA = vec3(0.299, 0.587, 0.114);

      vec3 fxaa(vec2 uv) {
        vec3 rgbNW = texture2D(uScene, uv + vec2(-1.0, -1.0) * uTexel).rgb;
        vec3 rgbNE = texture2D(uScene, uv + vec2( 1.0, -1.0) * uTexel).rgb;
        vec3 rgbSW = texture2D(uScene, uv + vec2(-1.0,  1.0) * uTexel).rgb;
        vec3 rgbSE = texture2D(uScene, uv + vec2( 1.0,  1.0) * uTexel).rgb;
        vec3 rgbM  = texture2D(uScene, uv).rgb;
        float lNW = dot(rgbNW, LUMA), lNE = dot(rgbNE, LUMA), lSW = dot(rgbSW, LUMA), lSE = dot(rgbSE, LUMA), lM = dot(rgbM, LUMA);
        float lMin = min(lM, min(min(lNW, lNE), min(lSW, lSE)));
        float lMax = max(lM, max(max(lNW, lNE), max(lSW, lSE)));
        if (lMax - lMin < max(0.0312, lMax * 0.125)) return rgbM;
        vec2 dir = vec2(-((lNW + lNE) - (lSW + lSE)), ((lNW + lSW) - (lNE + lSE)));
        float dirReduce = max((lNW + lNE + lSW + lSE) * (0.25 / 8.0), 1.0 / 128.0);
        float rcpDirMin = 1.0 / (min(abs(dir.x), abs(dir.y)) + dirReduce);
        dir = clamp(dir * rcpDirMin, vec2(-8.0), vec2(8.0)) * uTexel;
        vec3 rgbA = 0.5 * (texture2D(uScene, uv + dir * (1.0 / 3.0 - 0.5)).rgb + texture2D(uScene, uv + dir * (2.0 / 3.0 - 0.5)).rgb);
        vec3 rgbB = rgbA * 0.5 + 0.25 * (texture2D(uScene, uv - dir * 0.5).rgb + texture2D(uScene, uv + dir * 0.5).rgb);
        float lB = dot(rgbB, LUMA);
        return (lB < lMin || lB > lMax) ? rgbA : rgbB;
      }

      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

      void main() {
        vec2 uv = vUV;
        vec3 col = (uFxaa > 0.5) ? fxaa(uv) : texture2D(uScene, uv).rgb;

        // Contrast-adaptive sharpening (crisp textures, compensates dynamic-res upscale)
        if (uSharpen > 0.001) {
          vec3 n = texture2D(uScene, uv + vec2(0.0, uTexel.y)).rgb + texture2D(uScene, uv - vec2(0.0, uTexel.y)).rgb
                 + texture2D(uScene, uv + vec2(uTexel.x, 0.0)).rgb + texture2D(uScene, uv - vec2(uTexel.x, 0.0)).rgb;
          vec3 edge = col - n * 0.25;
          col = clamp(col + edge * uSharpen * 1.6, 0.0, 1.0);
        }

        // Damage chromatic aberration (radial RGB split)
        if (uDamage > 0.01) {
          vec2 off = (uv - 0.5) * (uDamage * 0.016);
          col.r = mix(col.r, texture2D(uScene, uv + off).r, 0.85);
          col.b = mix(col.b, texture2D(uScene, uv - off).b, 0.85);
        }

        // Bloom & sun shafts (additive, screen-blended so highlights never clip harshly)
        vec3 bloom = texture2D(uBloom, uv).rgb * uBloomStr;
        vec3 rays = texture2D(uRays, uv).rgb * uRaysCol * uRaysStr;
        col = 1.0 - (1.0 - col) * (1.0 - clamp(bloom + rays, 0.0, 1.0));

        // Per-map cinematic color grading (lift / gain / saturation / contrast)
        col *= uExposure;
        col = col * uGain + uLift * (1.0 - col);
        float l = dot(col, LUMA);
        col = mix(vec3(l), col, uSat * (1.0 - uLowHp * 0.55));
        col = clamp((col - 0.5) * uContrast + 0.5, 0.0, 1.0);

        // Vignette + low-HP pulsing red edges
        vec2 vc = (uv - 0.5) * vec2(uRes.x / uRes.y, 1.0);
        float r2 = dot(vc, vc);
        col *= 1.0 - uVignette * smoothstep(0.12, 0.95, r2);
        col = mix(col, vec3(0.55, 0.02, 0.02), uLowHp * smoothstep(0.18, 0.9, r2) * 0.55);

        // Flashbang: frozen after-image + white-out (authentic CS:Source behaviour)
        if (uFlash > 0.001) {
          float ghost = clamp(uFlash * 1.8, 0.0, 1.0) * uAfterAmt;
          vec3 aft = texture2D(uAfter, uv).rgb;
          col = mix(col, max(col * 0.5, aft * 1.15), ghost * 0.8);
          col = mix(col, vec3(1.0), clamp(uFlash * 1.35 - 0.25, 0.0, 1.0));
        }

        // Film grain + anti-banding dither
        float g = hash(uv * uRes + fract(uTime * 7.31) * 113.0) - 0.5;
        col += g * (uGrain + 1.5 / 255.0);
        gl_FragColor = vec4(col, 1.0);
      }
    `, ['uScene', 'uBloom', 'uRays', 'uAfter', 'uTexel', 'uRes', 'uFxaa', 'uSharpen', 'uBloomStr', 'uRaysStr', 'uRaysCol',
        'uGain', 'uLift', 'uSat', 'uContrast', 'uExposure', 'uVignette', 'uGrain', 'uTime', 'uDamage', 'uLowHp', 'uFlash', 'uAfterAmt']);

    // 1x1 black texture used when bloom / rays are disabled
    this.blackTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.blackTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  }

  makeColorTarget(w, h, linear = true) {
    const gl = this.gl;
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, this.isGL2 ? gl.RGBA8 : gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, linear ? gl.LINEAR : gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, linear ? gl.LINEAR : gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    return { tex, fbo, w, h };
  }

  destroyPostTargets() {
    const gl = this.gl;
    const P = this.pfx;
    const delT = (t) => { if (t) { try { gl.deleteTexture(t); } catch (_) {} } };
    const delF = (f) => { if (f) { try { gl.deleteFramebuffer(f); } catch (_) {} } };
    const delR = (r) => { if (r) { try { gl.deleteRenderbuffer(r); } catch (_) {} } };
    for (const k of ['scene', 'after', 'bloomA', 'bloomB', 'raysA', 'raysB']) {
      if (P[k]) { delT(P[k].tex); delF(P[k].fbo); P[k] = null; }
    }
    delT(P.sceneDepthTex); delR(P.sceneDepthRB); delF(P.msFBO); delR(P.msColorRB); delR(P.msDepthRB);
    P.sceneDepthTex = P.sceneDepthRB = P.msFBO = P.msColorRB = P.msDepthRB = null;
    P.w = P.h = 0;
  }

  ensurePostTargets(w, h) {
    const gl = this.gl;
    const P = this.pfx;
    const wantMsaa = (this.isGL2 && P.maxSamples >= 2 && game.gfxQuality === 'ultra') ? Math.min(4, P.maxSamples) : 0;
    if (P.w === w && P.h === h && P.msaa === wantMsaa && P.scene) return true;
    this.destroyPostTargets();
    P.w = w; P.h = h;
    P.qw = Math.max(1, w >> 2); P.qh = Math.max(1, h >> 2);
    P.msaa = wantMsaa;

    // Resolved scene color + depth (sampled by post shaders)
    P.scene = this.makeColorTarget(w, h, true);
    let depthOk = false;
    if (P.depthTex) {
      const dt = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, dt);
      if (this.isGL2) gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, w, h, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
      else gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT, w, h, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.bindFramebuffer(gl.FRAMEBUFFER, P.scene.fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, dt, 0);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE) {
        P.sceneDepthTex = dt; depthOk = true;
      } else {
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, null, 0);
        gl.deleteTexture(dt);
      }
    }
    if (!depthOk) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, P.scene.fbo);
      const rb = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, rb);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb);
      P.sceneDepthRB = rb;
    }
    P.hasDepthTex = depthOk;
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      this.destroyPostTargets();
      P.supported = false;
      console.warn('[PostFX] framebuffer incomplet -> rendu direct');
      return false;
    }

    // WebGL2: multisampled render target, resolved by blit each frame
    if (P.msaa > 0) {
      try {
        P.msFBO = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, P.msFBO);
        P.msColorRB = gl.createRenderbuffer();
        gl.bindRenderbuffer(gl.RENDERBUFFER, P.msColorRB);
        gl.renderbufferStorageMultisample(gl.RENDERBUFFER, P.msaa, gl.RGBA8, w, h);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, P.msColorRB);
        P.msDepthRB = gl.createRenderbuffer();
        gl.bindRenderbuffer(gl.RENDERBUFFER, P.msDepthRB);
        gl.renderbufferStorageMultisample(gl.RENDERBUFFER, P.msaa, depthOk ? gl.DEPTH_COMPONENT24 : gl.DEPTH_COMPONENT16, w, h);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, P.msDepthRB);
        if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('MSAA FBO incomplete');
      } catch (e) {
        console.warn('[PostFX] MSAA indisponible, FXAA utilisé :', e);
        if (P.msFBO) gl.deleteFramebuffer(P.msFBO);
        if (P.msColorRB) gl.deleteRenderbuffer(P.msColorRB);
        if (P.msDepthRB) gl.deleteRenderbuffer(P.msDepthRB);
        P.msFBO = P.msColorRB = P.msDepthRB = null;
        P.msaa = 0;
      }
    }

    // Half-res after-image, quarter-res bloom & god-ray chains
    P.after = this.makeColorTarget(Math.max(1, w >> 1), Math.max(1, h >> 1), true);
    P.bloomA = this.makeColorTarget(P.qw, P.qh, true);
    P.bloomB = this.makeColorTarget(P.qw, P.qh, true);
    P.raysA = this.makeColorTarget(P.qw, P.qh, true);
    P.raysB = this.makeColorTarget(P.qw, P.qh, true);
    P.afterValid = false;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindRenderbuffer(gl.RENDERBUFFER, null);
    return true;
  }

  postPass(pp, target, setup) {
    const gl = this.gl;
    if (target) { gl.bindFramebuffer(gl.FRAMEBUFFER, target.fbo); gl.viewport(0, 0, target.w, target.h); }
    gl.useProgram(pp.prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.skyBuf);
    gl.enableVertexAttribArray(pp.loc.aPos);
    gl.vertexAttribPointer(pp.loc.aPos, 2, gl.FLOAT, false, 0, 0);
    setup(pp.loc);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }

  bindTexUnit(unit, tex) {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, tex);
  }

  updateDynamicResolution() {
    const P = this.pfx;
    const now = performance.now();
    const dt = P.lastT ? Math.min(0.1, (now - P.lastT) / 1000) : 0;
    P.lastT = now;
    if (game.renderScaleFixed) { P.scale = clamp(game.renderScaleFixed, 0.4, 1.0); return; }
    if (game.dynRes === false || !game.started || game.paused || document.hidden) {
      P.slowT = P.fastT = 0;
      if (game.dynRes === false || !game.started) P.scale = 1.0;
      return;
    }
    const ms = game.frameMs;
    // Validate the last downscale actually helped (avoids sinking to low-res on 50 Hz / vsync-bound screens)
    if (P.dropCheckT > 0) {
      P.dropCheckT -= dt;
      if (P.dropCheckT <= 0 && ms > P.msBeforeDrop * 0.94) {
        P.scale = P.prevScale;
        P.noDropUntil = now + 25000;
      }
    }
    if (ms > 19.2) { P.slowT += dt; P.fastT = 0; }
    else if (ms < 17.4) { P.fastT += dt; P.slowT = Math.max(0, P.slowT - dt); }
    else { P.slowT = Math.max(0, P.slowT - dt * 0.5); P.fastT = Math.max(0, P.fastT - dt * 0.5); }
    if (P.slowT > 0.8 && P.scale > P.minScale + 0.001 && now > P.noDropUntil && P.dropCheckT <= 0) {
      P.prevScale = P.scale;
      P.msBeforeDrop = ms;
      P.scale = Math.max(P.minScale, Math.round((P.scale - 0.1) * 100) / 100);
      P.dropCheckT = 1.6;
      P.slowT = 0;
    } else if (P.fastT > 4.0 && P.scale < 0.999) {
      P.scale = Math.min(1.0, Math.round((P.scale + 0.05) * 100) / 100);
      P.fastT = 0;
    }
  }

  getGradeForMap() {
    const G = {
      de_dust2:    { gain: [1.035, 1.00, 0.945], lift: [0.014, 0.009, 0.0],   sat: 1.10, con: 1.07, exp: 1.00, rays: [1.00, 0.84, 0.58], th: 0.80 },
      de_inferno:  { gain: [1.045, 0.99, 0.925], lift: [0.016, 0.006, 0.0],   sat: 1.12, con: 1.08, exp: 1.00, rays: [1.00, 0.78, 0.52], th: 0.80 },
      de_aztec:    { gain: [0.975, 1.02, 0.985], lift: [0.0,   0.010, 0.012], sat: 1.08, con: 1.06, exp: 1.02, rays: [0.92, 1.00, 0.82], th: 0.78 },
      fy_iceworld: { gain: [0.955, 1.00, 1.055], lift: [0.0,   0.006, 0.018], sat: 1.05, con: 1.06, exp: 1.00, rays: [0.84, 0.92, 1.00], th: 0.86 },
      aim_map:     { gain: [1.02,  1.00, 0.97],  lift: [0.008, 0.006, 0.004], sat: 1.07, con: 1.07, exp: 1.00, rays: [1.00, 0.92, 0.78], th: 0.80 },
      awp_lego_2:  { gain: [1.00,  1.00, 1.00],  lift: [0.004, 0.004, 0.010], sat: 1.16, con: 1.05, exp: 1.00, rays: [1.00, 0.95, 0.85], th: 0.82 },
    };
    return G[game.mapId] || G.de_dust2;
  }

  endFrame() {
    const P = this.pfx;
    if (!P || !P.active) return;
    const gl = this.gl;
    const w = P.w, h = P.h;
    P.frameNo++;

    // 1. Resolve MSAA -> sampled textures
    if (P.msaa > 0 && P.msFBO) {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, P.msFBO);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, P.scene.fbo);
      gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT | (P.hasDepthTex ? gl.DEPTH_BUFFER_BIT : 0), gl.NEAREST);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
    }

    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.disable(gl.CULL_FACE);
    gl.disableVertexAttribArray(this.loc.aNorm);
    gl.disableVertexAttribArray(this.loc.aUV);
    gl.disableVertexAttribArray(this.loc.aShade);
    this.curBuf = null;

    const fx = game.postFx || {};
    const grade = this.getGradeForMap();

    // 2. Flashbang after-image capture (on the exact frame the flash pops)
    const flash = game.started ? (game.flashAlpha || 0) : 0;
    if (flash > P.lastFlash + 0.12 && flash > 0.25) {
      this.bindTexUnit(0, P.scene.tex);
      this.postPass(this.ppCopy, P.after, (L) => gl.uniform1i(L.uSrc, 0));
      P.afterValid = true;
    }
    P.lastFlash = flash;

    // 3. Bloom
    let bloomTex = this.blackTex;
    if (fx.bloom !== false) {
      this.bindTexUnit(0, P.scene.tex);
      this.postPass(this.ppBright, P.bloomA, (L) => {
        gl.uniform1i(L.uSrc, 0);
        gl.uniform2f(L.uTexel, 1 / w, 1 / h);
        gl.uniform1f(L.uThreshold, grade.th);
      });
      const blur = (src, dst, dx, dy) => {
        this.bindTexUnit(0, src.tex);
        this.postPass(this.ppBlur, dst, (L) => { gl.uniform1i(L.uSrc, 0); gl.uniform2f(L.uDir, dx / P.qw, dy / P.qh); });
      };
      blur(P.bloomA, P.bloomB, 1, 0); blur(P.bloomB, P.bloomA, 0, 1);
      if (game.gfxQuality === 'ultra') { blur(P.bloomA, P.bloomB, 2.2, 0); blur(P.bloomB, P.bloomA, 0, 2.2); }
      bloomTex = P.bloomA.tex;
    }

    // 4. Sun god-rays (only when the sun is near the view)
    let raysTex = this.blackTex;
    let raysStr = 0;
    if (fx.rays !== false && game.gfxQuality === 'ultra' && P.hasDepthTex && P.sunVis > 0.01) {
      this.bindTexUnit(0, P.scene.tex);
      this.bindTexUnit(1, P.sceneDepthTex);
      this.postPass(this.ppRays, P.raysA, (L) => {
        gl.uniform1i(L.uScene, 0);
        gl.uniform1i(L.uDepth, 1);
        gl.uniform2f(L.uSunUV, P.sunUV[0], P.sunUV[1]);
        gl.uniform1f(L.uAspect, w / Math.max(1, h));
      });
      this.bindTexUnit(1, null);
      this.bindTexUnit(0, P.raysA.tex);
      this.postPass(this.ppBlur, P.raysB, (L) => { gl.uniform1i(L.uSrc, 0); gl.uniform2f(L.uDir, 1 / P.qw, 0); });
      this.bindTexUnit(0, P.raysB.tex);
      this.postPass(this.ppBlur, P.raysA, (L) => { gl.uniform1i(L.uSrc, 0); gl.uniform2f(L.uDir, 0, 1 / P.qh); });
      raysTex = P.raysA.tex;
      raysStr = 0.95 * P.sunVis;
    }

    // 5. Composite to screen
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    this.bindTexUnit(0, P.scene.tex);
    this.bindTexUnit(1, bloomTex);
    this.bindTexUnit(2, raysTex);
    this.bindTexUnit(3, P.afterValid ? P.after.tex : this.blackTex);

    const me = game.started ? game.me : null;
    let lowHp = 0;
    if (me && me.alive && me.hp > 0 && me.hp <= 30 && !me.isZombie) {
      const pulse = 0.72 + 0.28 * Math.sin(performance.now() * 0.0072);
      lowHp = clamp((32 - me.hp) / 30, 0.15, 1) * pulse;
    }
    const cinematic = fx.cinematic !== false;
    const ultra = game.gfxQuality === 'ultra';
    const sharpen = (P.msaa > 0 ? (ultra ? 0.22 : 0.16) : 0.0) + (P.scale < 0.999 ? (1 - P.scale) * 0.9 : 0);

    this.postPass(this.ppComp, null, (L) => {
      gl.uniform1i(L.uScene, 0);
      gl.uniform1i(L.uBloom, 1);
      gl.uniform1i(L.uRays, 2);
      gl.uniform1i(L.uAfter, 3);
      gl.uniform2f(L.uTexel, 1 / w, 1 / h);
      gl.uniform2f(L.uRes, this.canvas.width, this.canvas.height);
      gl.uniform1f(L.uFxaa, P.msaa > 0 ? 0 : 1);
      gl.uniform1f(L.uSharpen, Math.min(0.5, sharpen));
      gl.uniform1f(L.uBloomStr, ultra ? 0.62 : 0.5);
      gl.uniform1f(L.uRaysStr, raysStr);
      gl.uniform3fv(L.uRaysCol, grade.rays);
      gl.uniform3fv(L.uGain, grade.gain);
      gl.uniform3fv(L.uLift, grade.lift);
      gl.uniform1f(L.uSat, grade.sat);
      gl.uniform1f(L.uContrast, grade.con);
      gl.uniform1f(L.uExposure, grade.exp);
      gl.uniform1f(L.uVignette, cinematic ? 0.34 : 0.0);
      gl.uniform1f(L.uGrain, (cinematic && ultra) ? 0.02 : 0.0);
      gl.uniform1f(L.uTime, performance.now() * 0.001);
      gl.uniform1f(L.uDamage, game.started ? clamp(game.damageAlpha || 0, 0, 1) : 0);
      gl.uniform1f(L.uLowHp, lowHp);
      gl.uniform1f(L.uFlash, flash);
      gl.uniform1f(L.uAfterAmt, P.afterValid ? 1 : 0);
    });

    // Restore default texture-unit state expected by the world renderer
    this.bindTexUnit(3, null);
    this.bindTexUnit(2, null);
    this.bindTexUnit(1, null);
    gl.activeTexture(gl.TEXTURE0);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);

    this.updateDynamicResolution();
  }

  bindVertexAttribs(buf) {
    if (this.curBuf === buf) return;
    this.curBuf = buf;
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    const stride = 9 * 4;
    gl.enableVertexAttribArray(this.loc.aPos);
    gl.vertexAttribPointer(this.loc.aPos, 3, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(this.loc.aNorm);
    gl.vertexAttribPointer(this.loc.aNorm, 3, gl.FLOAT, false, stride, 3 * 4);
    gl.enableVertexAttribArray(this.loc.aUV);
    gl.vertexAttribPointer(this.loc.aUV, 2, gl.FLOAT, false, stride, 6 * 4);
    gl.enableVertexAttribArray(this.loc.aShade);
    gl.vertexAttribPointer(this.loc.aShade, 1, gl.FLOAT, false, stride, 8 * 4);
  }

  renderShadowPass(players, palms, time) {
    if (!this.shadowReady || game.gfxQuality === 'perf') return;
    // Smart school-PC optimization: in 'high' mode, refresh shadow map every 2nd frame (2x faster!)
    this.shadowFrame = (this.shadowFrame || 0) + 1;
    if (game.gfxQuality === 'high' && this.shadowFrame > 2 && (this.shadowFrame % 2 === 1)) return;
    const gl = this.gl;
    this.curBuf = null;

    // Disable extra attribs from world shader before switching to shadow pass
    gl.disableVertexAttribArray(this.loc.aNorm);
    gl.disableVertexAttribArray(this.loc.aUV);
    gl.disableVertexAttribArray(this.loc.aShade);

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFBO);
    gl.viewport(0, 0, this.shadowSize, this.shadowSize);
    gl.clearColor(1, 1, 1, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LESS);
    gl.depthRange(0.0, 1.0);
    gl.disable(gl.BLEND);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);

    gl.useProgram(this.shadowProg);
    gl.enableVertexAttribArray(this.shadowLoc.aPos);
    gl.uniformMatrix4fv(this.shadowLoc.uLightMVP, false, this.lightVP);

    // 1. Static Dust2 map geometry into shadow map
    for (const batch of this.staticBatches) {
      if (!batch.castShadow) continue;
      gl.bindBuffer(gl.ARRAY_BUFFER, batch.buf);
      gl.vertexAttribPointer(this.shadowLoc.aPos, 3, gl.FLOAT, false, 9 * 4, 0);
      gl.drawArrays(gl.TRIANGLES, 0, batch.count);
    }

    // 2. Dynamic shadow casters: Players & Swaying Palm Trees
    gl.bindBuffer(gl.ARRAY_BUFFER, this.cubeBuf);
    gl.vertexAttribPointer(this.shadowLoc.aPos, 3, gl.FLOAT, false, 9 * 4, 0);
    const castBox = (tx, ty, tz, rx, ry, rz, sx, sy, sz) => {
      mat4TRS(this.model, tx, ty, tz, rx, ry, rz, sx, sy, sz);
      mat4Mul(this.mvp, this.lightVP, this.model);
      gl.uniformMatrix4fv(this.shadowLoc.uLightMVP, false, this.mvp);
      gl.drawArrays(gl.TRIANGLES, 0, this.cubeCount);
    };

    if (players) {
      for (const c of players) {
        if (!c.alive) continue;
        const h = c.crouching ? 1.25 : 1.72;
        castBox(c.x, c.y + h * 0.5, c.z, 0, -c.yaw, 0, 0.56, h, 0.40);
      }
    }
    if (palms) {
      for (const palm of palms) {
        const sway = Math.sin(time * 1.4 + palm.x * 0.3) * 0.05;
        castBox(palm.x + 0.35, palm.y + palm.h * 0.5, palm.z, 0, 0, -0.1, 0.38, palm.h, 0.38);
        for (let f = 0; f < 6; f++) {
          const ang = (f / 6) * Math.PI * 2 + sway * 1.2;
          castBox(palm.x + 0.55 + Math.sin(ang) * 1.15, palm.y + palm.h - 0.1, palm.z - Math.cos(ang) * 1.15, 0.4, -ang, 0, 0.60, 0.12, 2.3);
        }
      }
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  beginFrame(camX, camY, camZ, yaw, pitch, fovDeg, time = 0) {
    const gl = this.gl;
    this.curBuf = null;
    const maxDpr = game.gfxQuality === 'perf' ? 1.0 : (game.gfxQuality === 'high' ? 1.5 : 2.0);
    const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
    const w = Math.floor(this.canvas.clientWidth * dpr);
    const h = Math.floor(this.canvas.clientHeight * dpr);
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w; this.canvas.height = h;
    }
    // v13 post-processing: render the 3D scene into an offscreen target (scaled by dynamic resolution)
    const P = this.pfx;
    P.active = false;
    if (P.supported && game.gfxQuality !== 'perf' && !(game.postFx && game.postFx.enabled === false)) {
      const sw = Math.max(16, Math.round(w * P.scale)), sh = Math.max(16, Math.round(h * P.scale));
      if (this.ensurePostTargets(sw, sh)) {
        P.active = true;
        gl.bindFramebuffer(gl.FRAMEBUFFER, P.msaa > 0 ? P.msFBO : P.scene.fbo);
        gl.viewport(0, 0, sw, sh);
      }
    }
    if (!P.active) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, w, h);
    }
    gl.clearColor(0.86, 0.77, 0.62, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    const aspect = w / Math.max(1, h);
    const fovRad = fovDeg * DEG2RAD;
    const sun = this.sunDir;
    const th = (game.map && game.map.theme) || {
      horizon: [0.91, 0.80, 0.63], midSky: [0.46, 0.68, 0.86], zenith: [0.18, 0.39, 0.68],
      fog: [0.87, 0.78, 0.64], fogDensity: 0.00012, sunCol: [1.22, 1.08, 0.88]
    };

    // 1. Draw Volumetric Dynamic Map Skybox
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.disableVertexAttribArray(this.loc.aNorm);
    gl.disableVertexAttribArray(this.loc.aUV);
    gl.disableVertexAttribArray(this.loc.aShade);
    gl.useProgram(this.skyProg);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.skyBuf);
    gl.enableVertexAttribArray(this.skyLoc.aPos);
    gl.vertexAttribPointer(this.skyLoc.aPos, 2, gl.FLOAT, false, 0, 0);
    gl.uniform1f(this.skyLoc.uPitch, pitch);
    gl.uniform1f(this.skyLoc.uYaw, yaw);
    gl.uniform1f(this.skyLoc.uAspect, aspect);
    gl.uniform1f(this.skyLoc.uTanHalfFov, Math.tan(fovRad * 0.5));
    gl.uniform1f(this.skyLoc.uTime, time);
    gl.uniform3fv(this.skyLoc.uSunDir, sun);
    gl.uniform3fv(this.skyLoc.uSkyHorizon, th.horizon);
    gl.uniform3fv(this.skyLoc.uSkyMid, th.midSky);
    gl.uniform3fv(this.skyLoc.uSkyZenith, th.zenith);
    gl.drawArrays(gl.TRIANGLES, 0, 6);

    // 2. Setup World 3D Camera
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LESS);
    gl.depthRange(0.05, 1.0);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

    mat4Perspective(this.proj, fovRad, aspect, 0.10, 175);
    const cp = Math.cos(pitch), sp = Math.sin(pitch);
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    mat4LookAt(this.view, camX, camY, camZ, camX + sy * cp, camY + sp, camZ - cy * cp, 0, 1, 0);
    mat4Mul(this.vp, this.proj, this.view);

    // Sun screen position for god-rays (direction projected at infinity)
    {
      const m = this.vp, s = sun;
      const cx = m[0] * s[0] + m[4] * s[1] + m[8] * s[2];
      const cyy = m[1] * s[0] + m[5] * s[1] + m[9] * s[2];
      const cw = m[3] * s[0] + m[7] * s[1] + m[11] * s[2];
      if (cw > 0.0001) {
        const u = cx / cw * 0.5 + 0.5, v = cyy / cw * 0.5 + 0.5;
        P.sunUV[0] = u; P.sunUV[1] = v;
        const off = Math.max(Math.abs(u - 0.5), Math.abs(v - 0.5));
        P.sunVis = clamp(1.0 - (off - 0.45) / 0.55, 0, 1) * clamp(cw * 4, 0, 1);
      } else {
        P.sunVis = 0;
      }
    }

    gl.useProgram(this.prog);
    gl.uniform3f(this.loc.uCamPos, camX, camY, camZ);
    gl.uniform3fv(this.loc.uSunDir, sun);
    gl.uniform3fv(this.loc.uSunCol, th.sunCol);
    gl.uniform3fv(this.loc.uFogColor, th.fog);
    gl.uniform1f(this.loc.uFogDensity, th.fogDensity);
    gl.uniform3fv(this.loc.uFlashPos, this.flashPos);
    gl.uniform1f(this.loc.uFlashInt, this.flashInt);
    gl.uniformMatrix4fv(this.loc.uLightVP, false, this.lightVP);
    gl.uniform1i(this.loc.uTex, 0);
    gl.uniform1i(this.loc.uShadowMap, 1);
    gl.uniform4f(this.loc.uRimCol, 0, 0, 0, 0);
    gl.uniform1f(this.loc.uTexelSize, 1.0 / this.shadowSize);
    const shMode = (!this.shadowReady || game.gfxQuality === 'perf') ? 0.0 : (game.gfxQuality === 'high' ? 1.0 : 2.0);
    gl.uniform1f(this.loc.uShadowMode, shMode);
    this.uploadPointLights(this.dynLights);

    // Bind shadow map on texture unit 1
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.shadowTex);
    gl.activeTexture(gl.TEXTURE0);

    // 3. Draw Static Batched Map
    mat4Identity(this.model);
    gl.uniformMatrix4fv(this.loc.uModel, false, this.model);
    gl.uniformMatrix4fv(this.loc.uMVP, false, this.vp);
    gl.uniform4f(this.loc.uTint, 1, 1, 1, 1);
    gl.uniform1f(this.loc.uUnlit, 0);

    for (const batch of this.staticBatches) {
      gl.bindTexture(gl.TEXTURE_2D, this.textures[batch.tex]);
      const glossy = (batch.tex === TEX_IDS.METAL_BLUE || batch.tex === TEX_IDS.ICE_WALL || batch.tex === TEX_IDS.WATER_SURFACE || (batch.tex >= TEX_IDS.LEGO_YELLOW && batch.tex <= TEX_IDS.LEGO_GREEN));
      gl.uniform1f(this.loc.uSpecBoost, glossy ? 0.95 : 0.06);
      this.bindVertexAttribs(batch.buf);
      gl.drawArrays(gl.TRIANGLES, 0, batch.count);
    }

    // Bind flat white texture for tinted dynamic 3D meshes
    gl.bindTexture(gl.TEXTURE_2D, this.textures[TEX_IDS.FLAT_WHITE]);
    this.bindVertexAttribs(this.cubeBuf);
  }

  drawMesh(buf, count, tx, ty, tz, rx, ry, rz, sx, sy, sz, r, g, b, a = 1.0, unlit = 0, specBoost = 0.2) {
    mat4TRS(this.model, tx, ty, tz, rx, ry, rz, sx, sy, sz);
    this.drawMeshMat(buf, count, this.model, r, g, b, a, unlit, specBoost);
  }

  drawMeshMat(buf, count, modelMat, r, g, b, a = 1.0, unlit = 0, specBoost = 0.2) {
    const gl = this.gl;
    this.bindVertexAttribs(buf);
    mat4Mul(this.mvp, this.vp, modelMat);
    gl.uniformMatrix4fv(this.loc.uModel, false, modelMat);
    gl.uniformMatrix4fv(this.loc.uMVP, false, this.mvp);
    gl.uniform4f(this.loc.uTint, r, g, b, a);
    gl.uniform1f(this.loc.uUnlit, unlit);
    gl.uniform1f(this.loc.uSpecBoost, specBoost);
    gl.drawArrays(gl.TRIANGLES, 0, count);
  }

  drawCube(tx, ty, tz, rx, ry, rz, sx, sy, sz, r, g, b, a = 1.0, unlit = 0, specBoost = 0.15) {
    this.drawMesh(this.cubeBuf, this.cubeCount, tx, ty, tz, rx, ry, rz, sx, sy, sz, r, g, b, a, unlit, specBoost);
  }

  drawSphere(tx, ty, tz, rx, ry, rz, sx, sy, sz, r, g, b, a = 1.0, unlit = 0, specBoost = 0.25) {
    this.drawMesh(this.sphereBuf, this.sphereCount, tx, ty, tz, rx, ry, rz, sx, sy, sz, r, g, b, a, unlit, specBoost);
  }

  drawCyl(tx, ty, tz, rx, ry, rz, sx, sy, sz, r, g, b, a = 1.0, unlit = 0, specBoost = 0.35) {
    this.drawMesh(this.cylBuf, this.cylCount, tx, ty, tz, rx, ry, rz, sx, sy, sz, r, g, b, a, unlit, specBoost);
  }

  uploadPointLights(list) {
    const gl = this.gl;
    const pp = this.ptPosArr, pc = this.ptColArr;
    pp.fill(0); pc.fill(0);
    if (list && game.gfxQuality !== 'perf') {
      const n = Math.min(4, list.length);
      for (let i = 0; i < n; i++) {
        const L = list[i];
        pp[i * 4] = L.x; pp[i * 4 + 1] = L.y; pp[i * 4 + 2] = L.z; pp[i * 4 + 3] = L.i;
        pc[i * 3] = L.r; pc[i * 3 + 1] = L.g; pc[i * 3 + 2] = L.b;
      }
    }
    if (this.loc.uPtPos) gl.uniform4fv(this.loc.uPtPos, pp);
    if (this.loc.uPtCol) gl.uniform3fv(this.loc.uPtCol, pc);
  }

  refreshCustomSpray(label) {
    const gl = this.gl;
    if (!this.textures || !this.textures[TEX_IDS.SPRAY_CUSTOM]) return;
    const S = 256;
    const c = document.createElement('canvas'); c.width = S; c.height = S;
    const g = c.getContext('2d');
    const tag = (label || game.playerName || 'CS:S PRO').slice(0, 14).toUpperCase();
    const act = (typeof ACCOUNTS !== 'undefined') ? ACCOUNTS.getActive() : null;
    const rTag = act ? getRankInfo(act.elo).tag : 'PRO';
    g.clearRect(0, 0, S, S);
    g.fillStyle = 'rgba(16, 20, 18, 0.90)';
    g.fillRect(10, 52, S - 20, S - 104);
    g.strokeStyle = '#e8c252'; g.lineWidth = 8;
    g.strokeRect(10, 52, S - 20, S - 104);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#ffd84d';
    g.font = `900 ${tag.length > 9 ? 34 : 44}px Impact, Arial Black, sans-serif`;
    g.fillText(tag, S/2, S/2 - 8);
    g.fillStyle = '#6fb2ff';
    g.font = '900 22px monospace';
    g.fillText(`[${rTag}] CS:SOURCE`, S/2, S/2 + 40);
    gl.bindTexture(gl.TEXTURE_2D, this.textures[TEX_IDS.SPRAY_CUSTOM]);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
    gl.generateMipmap(gl.TEXTURE_2D);
  }

  drawSprayDecal(sp) {
    const gl = this.gl;
    const texMap = {
      target: TEX_IDS.SPRAY_TARGET, skull: TEX_IDS.SPRAY_SKULL, lambda: TEX_IDS.SPRAY_LAMBDA, gg: TEX_IDS.SPRAY_GG,
      crown: TEX_IDS.SPRAY_CROWN, flame: TEX_IDS.SPRAY_FLAME, bolt: TEX_IDS.SPRAY_BOLT, custom: TEX_IDS.SPRAY_CUSTOM,
    };
    const tId = texMap[sp.type] || TEX_IDS.SPRAY_TARGET;
    gl.bindTexture(gl.TEXTURE_2D, this.textures[tId]);
    let sx = 1.15, sy = 1.15, sz = 0.025;
    if (Math.abs(sp.nx) > 0.5) { sx = 0.025; sy = 1.15; sz = 1.15; }
    else if (Math.abs(sp.ny) > 0.5) { sx = 1.15; sy = 0.025; sz = 1.15; }
    this.drawCube(sp.x, sp.y, sp.z, 0, 0, 0, sx, sy, sz, 1, 1, 1, 0.96, 1, 0);
    gl.bindTexture(gl.TEXTURE_2D, this.textures[TEX_IDS.FLAT_WHITE]);
  }

  drawDroppedWeapon(dw, time) {
    const wId = dw.wId;
    const col = wId === 'awp' ? [0.22, 0.38, 0.20]
      : (wId === 'ak47' || wId === 'galil' ? [0.50, 0.29, 0.14]
      : (wId === 'aug' ? [0.28, 0.36, 0.24]
      : (wId === 'm249' ? [0.26, 0.28, 0.30] : [0.18, 0.19, 0.22])));
    const hover = Math.sin(time * 2.4 + dw.id) * 0.02;
    this.drawCube(dw.x, dw.y + 0.06 + hover, dw.z, 0, -dw.yaw, Math.PI * 0.5, 0.10, 0.12, 0.72, col[0], col[1], col[2], 1, 0, 1.0);
    this.drawCyl(dw.x + Math.sin(dw.yaw) * 0.28, dw.y + 0.06 + hover, dw.z - Math.cos(dw.yaw) * 0.28, 0, -dw.yaw, 0, 0.04, 0.04, 0.45, 0.14, 0.15, 0.18, 1, 0, 1.5);
  }

  drawCharacter(c, time) {
    const isCT = c.team === 'CT';
    const ag = getAgentSkin(c);
    const hitFlash = c.hitFlash > 0 ? 0.55 : 0;
    const speed = Math.hypot(c.vx, c.vz);
    const swing = speed > 0.3 && c.alive ? Math.sin(time * 11 + c.id) * 0.44 : 0;

    // Ragdoll Death Pose + Blood Pool
    if (!c.alive) {
      const t = clamp((time - c.deathTime) * 4.2, 0, 1);
      const bodyY = lerp(c.y + 0.9, c.y + 0.18, t);
      const bodyCol = c.isZombie ? [0.22, 0.36, 0.18] : ag.torsoC;
      const headCol = c.isZombie ? [0.38, 0.72, 0.26] : ag.headC;
      const cosY = Math.cos(c.yaw), sinY = Math.sin(c.yaw);
      if (t > 0.4) {
        this.drawSphere(c.x, c.y + 0.015, c.z, 0, 0, 0, 0.95 * t, 0.02, 0.85 * t, 0.38, 0.04, 0.04, 0.72, 1);
      }
      this.drawCube(c.x, bodyY, c.z, Math.PI * 0.5 * t, -c.yaw, 0.12 * t, 0.48, 0.88, 0.26, bodyCol[0], bodyCol[1], bodyCol[2], 0.95, 0, 0.2);
      this.drawSphere(c.x - sinY * 0.55 * t, bodyY + 0.02, c.z + cosY * 0.55 * t, 0, -c.yaw, 0, 0.28, 0.26, 0.28, headCol[0], headCol[1], headCol[2], 0.95, 0, 0.35);
      return;
    }

    // Soft rounded ground contact AO shadow
    this.drawSphere(c.x, c.y + 0.015, c.z, 0, 0, 0, 0.80, 0.02, 0.80, 0.06, 0.05, 0.04, 0.36, 1);

    // 📦 PROP HUNT DISGUISE (T team disguised as 3D map props, no enemy red rim!)
    if (game.gameMode === 'prophunt' && c.team === 'T') {
      const pt = (c.propType || 0) % 4;
      const pyaw = c.propLocked ? (c.propLockYaw || 0) : -c.yaw;
      const f = hitFlash;
      if (pt === 0) {
        // Wooden Supply Crate
        this.drawCube(c.x, c.y + 0.56, c.z, 0, pyaw, 0, 1.12, 1.12, 1.12, clamp(0.62 + f, 0, 1), clamp(0.46 + f * 0.4, 0, 1), clamp(0.28 + f * 0.2, 0, 1), 1, 0, 0.25);
        this.drawCube(c.x, c.y + 0.56, c.z, 0, pyaw, 0, 1.15, 0.14, 1.15, 0.42, 0.30, 0.16, 1, 0, 0.2);
      } else if (pt === 1) {
        // Industrial Metal Barrel (Blue/Red)
        this.drawCyl(c.x, c.y + 0.58, c.z, Math.PI * 0.5, pyaw, 0, 0.72, 0.72, 1.16, clamp(0.18 + f, 0, 1), clamp(0.38 + f * 0.3, 0, 1), clamp(0.56 + f * 0.2, 0, 1), 1, 0, 0.9);
        this.drawCyl(c.x, c.y + 0.35, c.z, Math.PI * 0.5, pyaw, 0, 0.75, 0.75, 0.07, 0.78, 0.80, 0.84, 1, 0, 1.3);
        this.drawCyl(c.x, c.y + 0.82, c.z, Math.PI * 0.5, pyaw, 0, 0.75, 0.75, 0.07, 0.78, 0.80, 0.84, 1, 0, 1.3);
      } else if (pt === 2) {
        // Military Olive Ammo Box
        this.drawCube(c.x, c.y + 0.42, c.z, 0, pyaw, 0, 1.32, 0.84, 0.82, clamp(0.30 + f, 0, 1), clamp(0.38 + f * 0.3, 0, 1), clamp(0.24 + f * 0.2, 0, 1), 1, 0, 0.35);
        this.drawCube(c.x, c.y + 0.85, c.z, 0, pyaw, 0, 1.36, 0.08, 0.86, 0.22, 0.28, 0.18, 1, 0, 0.4);
      } else {
        // Orange Construction Cone
        this.drawCube(c.x, c.y + 0.05, c.z, 0, pyaw, 0, 0.62, 0.10, 0.62, 0.18, 0.18, 0.20, 1, 0, 0.3);
        this.drawCyl(c.x, c.y + 0.42, c.z, Math.PI * 0.5, pyaw, 0, 0.42, 0.42, 0.70, clamp(0.95 + f, 0, 1), clamp(0.38 + f * 0.2, 0, 1), 0.08, 1, 0, 0.45);
        this.drawCyl(c.x, c.y + 0.52, c.z, Math.PI * 0.5, pyaw, 0, 0.32, 0.32, 0.14, 0.96, 0.96, 0.98, 1, 0, 0.8);
      }
      return;
    }

    // Crisp Red Enemy Team Highlight (Valorant/CS2-style Fresnel rim-glow, depth-tested behind walls & smokes!)
    const isEnemy = isEnemyPlayer(c);
    if (isEnemy) this.gl.uniform4f(this.loc.uRimCol, 1.0, 0.11, 0.09, 1.0);

    const ry = -c.yaw;
    const cosY = Math.cos(c.yaw), sinY = Math.sin(c.yaw);
    const rightX = cosY, rightZ = sinY;
    const fwdX = sinY, fwdZ = -cosY;

    const legC   = c.isZombie ? [0.16, 0.28, 0.14] : ag.legC;
    const bootC  = ag.bootC || [0.11, 0.10, 0.09];
    const torsoC = c.isZombie ? [0.22, 0.36, 0.18] : ag.torsoC;
    const vestC  = c.isZombie ? [0.14, 0.20, 0.12] : ag.vestC;
    const headC  = c.isZombie ? [0.38, 0.72, 0.26] : ag.headC;
    const helmC  = c.isZombie ? [0.20, 0.42, 0.16] : (ag.helmC || [0.14, 0.16, 0.18]);

    const fl = (col) => [clamp(col[0]+hitFlash,0,1), clamp(col[1]-hitFlash*0.3,0,1), clamp(col[2]-hitFlash*0.3,0,1)];
    const lc = fl(legC), tc = fl(torsoC), vc = fl(vestC), hc = fl(headC), hmc = fl(helmC);

    // Legs + Kneepads + Combat Boots
    const legH = c.crouching ? 0.52 : 0.78;
    const lx = c.x - rightX * 0.14, lz = c.z - rightZ * 0.14;
    const rx = c.x + rightX * 0.14, rz = c.z + rightZ * 0.14;
    this.drawCyl(lx, c.y + legH * 0.52, lz, Math.PI * 0.5 + swing, ry, 0, 0.20, 0.21, legH, lc[0], lc[1], lc[2], 1, 0, 0.15);
    this.drawCyl(rx, c.y + legH * 0.52, rz, Math.PI * 0.5 - swing, ry, 0, 0.20, 0.21, legH, lc[0], lc[1], lc[2], 1, 0, 0.15);
    this.drawCube(lx + fwdX * 0.04, c.y + 0.09, lz + fwdZ * 0.04, 0, ry, 0, 0.19, 0.16, 0.28, bootC[0], bootC[1], bootC[2], 1, 0, 0.35);
    this.drawCube(rx + fwdX * 0.04, c.y + 0.09, rz + fwdZ * 0.04, 0, ry, 0, 0.19, 0.16, 0.28, bootC[0], bootC[1], bootC[2], 1, 0, 0.35);

    // Torso, Jacket/Vest, Shoulder Pads & Tactical Pouches
    const torsoY = c.y + legH + 0.33;
    this.drawCube(c.x, torsoY, c.z, 0, ry, 0, 0.48, 0.65, 0.27, tc[0], tc[1], tc[2], 1, 0, 0.2);
    this.drawCube(c.x, torsoY + 0.02, c.z, 0, ry, 0, 0.52, 0.44, 0.31, vc[0], vc[1], vc[2], 1, 0, 0.35);
    // Chest magazine pouches
    this.drawCube(c.x + fwdX * 0.17 - rightX * 0.11, torsoY - 0.04, c.z + fwdZ * 0.17 - rightZ * 0.11, 0, ry, 0, 0.12, 0.16, 0.07, vc[0]*0.8, vc[1]*0.8, vc[2]*0.8, 1, 0, 0.25);
    this.drawCube(c.x + fwdX * 0.17 + rightX * 0.11, torsoY - 0.04, c.z + fwdZ * 0.17 + rightZ * 0.11, 0, ry, 0, 0.12, 0.16, 0.07, vc[0]*0.8, vc[1]*0.8, vc[2]*0.8, 1, 0, 0.25);
    // Rounded shoulder pads
    this.drawSphere(c.x + rightX * 0.28, torsoY + 0.21, c.z + rightZ * 0.28, 0, ry, 0, 0.21, 0.20, 0.22, tc[0], tc[1], tc[2], 1, 0, 0.25);
    this.drawSphere(c.x - rightX * 0.28, torsoY + 0.21, c.z - rightZ * 0.28, 0, ry, 0, 0.21, 0.20, 0.22, tc[0], tc[1], tc[2], 1, 0, 0.25);

    // Backpack (Sculpted Red Backpack on Kofi / Tactical Pack on Agents / C4 on carrier)
    if (!c.isZombie && ag.backpackCol) {
      const bp = fl(ag.backpackCol);
      const ba = fl(ag.backpackAccent || [bp[0]*0.72, bp[1]*0.72, bp[2]*0.72]);
      // Main rounded backpack body + top curve + front zip pocket + shoulder straps
      this.drawCube(c.x - fwdX * 0.23, torsoY + 0.02, c.z - fwdZ * 0.23, 0, ry, 0, 0.34, 0.44, 0.18, bp[0], bp[1], bp[2], 1, 0, 0.45);
      this.drawSphere(c.x - fwdX * 0.23, torsoY + 0.22, c.z - fwdZ * 0.23, 0, ry, 0, 0.34, 0.14, 0.18, bp[0], bp[1], bp[2], 1, 0, 0.45);
      this.drawCube(c.x - fwdX * 0.32, torsoY - 0.07, c.z - fwdZ * 0.32, 0, ry, 0, 0.26, 0.20, 0.07, ba[0], ba[1], ba[2], 1, 0, 0.4);
      // Zipper accent strip
      this.drawCube(c.x - fwdX * 0.355, torsoY + 0.01, c.z - fwdZ * 0.355, 0, ry, 0, 0.22, 0.02, 0.02, 0.85, 0.85, 0.88, 1, 0, 1.5);
      // Backpack shoulder straps wrapping onto chest
      this.drawCube(c.x + fwdX * 0.155 - rightX * 0.15, torsoY + 0.14, c.z + fwdZ * 0.155 - rightZ * 0.15, 0, ry, 0, 0.055, 0.34, 0.04, bp[0]*0.85, bp[1]*0.85, bp[2]*0.85, 1, 0, 0.35);
      this.drawCube(c.x + fwdX * 0.155 + rightX * 0.15, torsoY + 0.14, c.z + fwdZ * 0.155 + rightZ * 0.15, 0, ry, 0, 0.055, 0.34, 0.04, bp[0]*0.85, bp[1]*0.85, bp[2]*0.85, 1, 0, 0.35);
    }
    if (c.hasC4) {
      const c4Off = (!c.isZombie && ag.backpackCol) ? 0.36 : 0.21;
      this.drawCube(c.x - fwdX * c4Off, torsoY, c.z - fwdZ * c4Off, 0, ry, 0, 0.24, 0.30, 0.12, 0.72, 0.58, 0.22, 1, 0, 0.35);
      const blink = Math.floor(time * 4) % 2 === 0;
      this.drawSphere(c.x - fwdX * (c4Off + 0.07), torsoY + 0.08, c.z - fwdZ * (c4Off + 0.07), 0, 0, 0, 0.05, 0.05, 0.05, blink ? 1.0 : 0.3, 0.08, 0.08, 1, 1);
    }

    // Rounded Head + 3D Locs (Dreadlocks) OR Tactical Helmet / Bandana + Visor
    const headY = torsoY + 0.52;
    this.drawSphere(c.x, headY, c.z, 0, ry, 0, 0.30, 0.33, 0.30, hc[0], hc[1], hc[2], 1, 0, 0.22);

    if (!c.isZombie && ag.hasLocs) {
      // Sculpted 3D Locs / Dreadlocks crown + flowing swaying strands around head & back!
      const lCol = fl(ag.locsCol || [0.07, 0.05, 0.04]);
      const locSway = Math.sin(time * 9 + c.id) * (speed > 0.3 ? 0.16 : 0.02);
      // Crown hair base
      this.drawSphere(c.x, headY + 0.11, c.z, 0, ry, 0, 0.33, 0.20, 0.33, lCol[0], lCol[1], lCol[2], 1, 0, 0.3);
      // 11 individual cylindrical locs hanging around sides, temples & back
      const locAngles = [
        -2.7, -2.25, -1.8, -1.35, -0.95, 0.95, 1.35, 1.8, 2.25, 2.7, Math.PI
      ];
      for (let li = 0; li < locAngles.length; li++) {
        const a = locAngles[li];
        const isBack = Math.abs(a) > 1.9;
        const len = isBack ? 0.34 : 0.26;
        const lxOff = Math.sin(a) * 0.155;
        const lzOff = Math.cos(a) * 0.155;
        const wxL = c.x + rightX * lxOff + fwdX * lzOff;
        const wzL = c.z + rightZ * lxOff + fwdZ * lzOff;
        const wyL = headY + 0.05 - len * 0.32;
        const tilt = (isBack ? 0.22 : 0.14) + locSway * ((li % 2) ? 1 : -0.7);
        this.drawCyl(wxL, wyL, wzL, Math.PI * 0.5 + tilt, ry + a * 0.15, 0, 0.052, 0.052, len, lCol[0], lCol[1], lCol[2], 1, 0, 0.25);
        // Rounded loc tip
        this.drawSphere(wxL - fwdX * (isBack ? 0.03 : 0), wyL - len * 0.46, wzL - fwdZ * (isBack ? 0.03 : 0), 0, 0, 0, 0.054, 0.054, 0.054, lCol[0]*1.2, lCol[1]*1.2, lCol[2]*1.2, 1, 0, 0.3);
      }
      // Stylish dark sunglasses / shades
      this.drawCube(c.x + fwdX * 0.14, headY + 0.02, c.z + fwdZ * 0.14, 0, ry, 0, 0.22, 0.07, 0.05, 0.07, 0.08, 0.09, 1, 0, 1.6);
    } else {
      if (!ag.noHelmet) {
        this.drawSphere(c.x, headY + 0.08, c.z, 0, ry, 0, 0.35, 0.24, 0.35, hmc[0], hmc[1], hmc[2], 1, 0, 0.75);
      }
      if (!c.isZombie && ag.bandanaCol) {
        const bc = fl(ag.bandanaCol);
        this.drawCube(c.x, headY + 0.09, c.z, 0, ry, 0, 0.34, 0.075, 0.34, bc[0], bc[1], bc[2], 1, 0, 0.3);
      }
      if (c.isZombie) {
        this.drawSphere(c.x + fwdX * 0.15 - rightX * 0.06, headY + 0.03, c.z + fwdZ * 0.15 - rightZ * 0.06, 0, 0, 0, 0.055, 0.045, 0.055, 1.0, 0.12, 0.10, 1, 1);
        this.drawSphere(c.x + fwdX * 0.15 + rightX * 0.06, headY + 0.03, c.z + fwdZ * 0.15 + rightZ * 0.06, 0, 0, 0, 0.055, 0.045, 0.055, 1.0, 0.12, 0.10, 1, 1);
      } else {
        const vc2 = ag.visorCol || (isCT ? [0.16, 0.42, 0.56] : [0.12, 0.13, 0.15]);
        this.drawCube(c.x + fwdX * 0.14, headY + 0.02, c.z + fwdZ * 0.14, 0, ry, 0, 0.24, 0.085, 0.07, vc2[0], vc2[1], vc2[2], 1, 0, 1.3);
      }
    }

    // 👑 Royal 3D Golden Crown for anyone named "Louis"!
    if (hasPlayerCrown(c.name)) {
      const crY = headY + 0.24;
      const crR = 0.155;
      const gold = [1.0, 0.82, 0.18];
      const goldDark = [0.85, 0.62, 0.08];
      // Royal velvet inner cushion + golden headband ring
      this.drawCyl(c.x, crY, c.z, Math.PI * 0.5, ry, 0, crR * 2.05, crR * 2.05, 0.095, gold[0], gold[1], gold[2], 1, 0, 2.4);
      this.drawSphere(c.x, crY + 0.04, c.z, 0, ry, 0, crR * 1.65, 0.10, crR * 1.65, 0.72, 0.07, 0.12, 1, 0, 0.4);
      // 5 royal golden spikes around the crown + shimmering ruby/emerald/sapphire jewel tips!
      const jewels = [[1.0, 0.14, 0.18], [0.14, 0.92, 0.42], [0.18, 0.56, 1.0], [1.0, 0.14, 0.18], [0.14, 0.92, 0.42]];
      for (let ci = 0; ci < 5; ci++) {
        const a = (ci / 5) * Math.PI * 2;
        const sx = c.x + rightX * Math.sin(a) * crR + fwdX * Math.cos(a) * crR;
        const sz = c.z + rightZ * Math.sin(a) * crR + fwdZ * Math.cos(a) * crR;
        const spH = (ci === 0) ? 0.155 : 0.125;
        this.drawCube(sx, crY + 0.04 + spH * 0.5, sz, 0, ry - a, 0, 0.065, spH, 0.036, gold[0], gold[1], gold[2], 1, 0, 2.6);
        const jw = jewels[ci];
        this.drawSphere(sx, crY + 0.05 + spH, sz, 0, 0, 0, 0.048, 0.048, 0.048, jw[0], jw[1], jw[2], 1, 1);
      }
      // Front golden emblem jewel + smooth lower golden rim
      this.drawSphere(c.x + fwdX * (crR + 0.012), crY + 0.005, c.z + fwdZ * (crR + 0.012), 0, 0, 0, 0.052, 0.052, 0.035, 1.0, 0.15, 0.22, 1, 1);
      this.drawCyl(c.x, crY - 0.042, c.z, Math.PI * 0.5, ry, 0, crR * 2.18, crR * 2.18, 0.028, goldDark[0], goldDark[1], goldDark[2], 1, 0, 2.2);
    }

    // Cylindrical Arms & Multi-Part 3D Held Weapon (with firing recoil kick!)
    const armY = torsoY + 0.12;
    const wKick = c.muzzleTimer > 0 ? 0.09 : 0;
    const pitchAnim = c.pitch * 0.5 + wKick * 1.4;
    this.drawCyl(c.x + rightX * 0.30 + fwdX * (0.18 - wKick * 0.5), armY, c.z + rightZ * 0.30 + fwdZ * (0.18 - wKick * 0.5), 0.18 + wKick, ry, 0, 0.14, 0.14, 0.46, tc[0], tc[1], tc[2], 1, 0, 0.2);
    this.drawCyl(c.x - rightX * 0.26 + fwdX * (0.20 - wKick * 0.4), armY - 0.02, c.z - rightZ * 0.26 + fwdZ * (0.20 - wKick * 0.4), 0.18 + wKick, ry + 0.26, 0, 0.14, 0.14, 0.44, tc[0], tc[1], tc[2], 1, 0, 0.2);

    const wId = c.weapon;
    const isLong = (wId === 'ak47' || wId === 'm4a1' || wId === 'awp' || wId === 'scout' || wId === 'famas' || wId === 'galil' || wId === 'aug' || wId === 'sg552' || wId === 'm3' || wId === 'xm1014' || wId === 'm249' || wId === 'mp5' || wId === 'ump45' || wId === 'p90');
    const wLen = (wId === 'awp' || wId === 'scout' || wId === 'm249') ? 1.12 : (isLong ? 0.84 : 0.34);
    const isGoldKnife = (wId === 'knife' && game.gameMode === 'gungame' && c.ggLevel >= GUN_GAME_LADDER.length - 1);
    const wCol = isGoldKnife ? [0.96, 0.78, 0.20] : (wId === 'awp' || wId === 'aug' ? [0.22, 0.35, 0.21] : (wId === 'scout' ? [0.44, 0.46, 0.50] : (wId === 'ak47' || wId === 'galil' ? [0.46, 0.27, 0.13] : [0.16, 0.17, 0.20])));
    const wx = c.x + rightX * 0.22 + fwdX * (0.36 + wLen * 0.20 - wKick);
    const wz = c.z + rightZ * 0.22 + fwdZ * (0.36 + wLen * 0.20 - wKick);
    const mWepRoot = this._mWepRoot || (this._mWepRoot = mat4Create());
    const mWepLoc = this._mWepLoc || (this._mWepLoc = mat4Create());
    const mWepOut = this._mWepOut || (this._mWepOut = mat4Create());
    mat4TRS(mWepRoot, wx, armY + 0.02, wz, pitchAnim, ry, 0, 1, 1, 1);
    const w3p = (buf, cnt, ox, oy, oz, rx, ry2, rz, sx, sy, sz, r, g, b, a = 1, unlit = 0, sp = 0.85) => {
      mat4TRS(mWepLoc, ox, oy, oz, rx, ry2, rz, sx, sy, sz);
      mat4Mul(mWepOut, mWepRoot, mWepLoc);
      this.drawMeshMat(buf, cnt, mWepOut, r, g, b, a, unlit, sp);
    };
    w3p(this.cubeBuf, this.cubeCount, 0, 0, 0, 0, 0, 0, 0.085, 0.11, wLen * 0.62, wCol[0], wCol[1], wCol[2], 1, 0, isGoldKnife ? 2.2 : 0.85);
    w3p(this.cylBuf, this.cylCount, 0, 0.02, -(0.06 + wLen * 0.22), 0, 0, 0, 0.042, 0.042, wLen * 0.55, 0.15, 0.16, 0.18, 1, 0, 1.3);
    if (wId === 'awp' || wId === 'scout' || wId === 'aug' || wId === 'sg552') {
      w3p(this.cylBuf, this.cylCount, 0, 0.09, 0, 0, 0, 0, 0.055, 0.055, 0.36, 0.10, 0.11, 0.13, 1, 0, 1.4);
      // Sniper Scope Glint when enemy is scoped in with AWP / Scout!
      if ((wId === 'awp' || wId === 'scout') && c.scopeLevel > 0) {
        const pulse = 0.14 + Math.sin(time * 22) * 0.04;
        w3p(this.sphereBuf, this.sphereCount, 0, 0.09, -(0.22 + wLen * 0.02), 0, 0, 0, pulse, pulse, pulse, 0.85, 0.96, 1.0, 0.92, 1, 0.25);
      }
    }

    // Starburst Muzzle Flash on firing character
    if (c.muzzleTimer > 0) {
      const mzOff = -(0.20 + wLen * 0.36);
      w3p(this.sphereBuf, this.sphereCount, 0, 0.02, mzOff, 0, 0, 0, 0.24, 0.24, 0.24, 1.0, 0.88, 0.42, 0.92, 1, 0.25);
      w3p(this.cubeBuf, this.cubeCount, 0, 0.02, mzOff, 0, 0, time * 24, 0.34, 0.09, 0.09, 1.0, 0.72, 0.22, 0.85, 1, 0.15);
    }

    // Crisp Allied Diamond Marker above teammates (hidden in Free-For-All!)
    if (isEnemy) this.gl.uniform4f(this.loc.uRimCol, 0, 0, 0, 0);
    if (!isFFA() && c.team === game.playerTeam && !c.isPlayer) {
      this.drawCube(c.x, headY + 0.44, c.z, 0.78, time * 2.2, 0.78, 0.13, 0.13, 0.13, isCT ? 0.32 : 0.98, isCT ? 0.76 : 0.72, isCT ? 1.0 : 0.22, 0.9, 1);
    }
  }

  // 🎥 Spectator Pro X-Ray Silhouette Pass (drawn behind walls via gl.GREATER depth test!)
  drawCharacterXray(c, time) {
    if (!c.alive) return;
    const isCT = c.team === 'CT';
    const col = c.isZombie ? [0.28, 0.96, 0.36] : (isCT ? [0.22, 0.78, 1.0] : [1.0, 0.54, 0.14]);
    const ry = -c.yaw;
    const cosY = Math.cos(c.yaw), sinY = Math.sin(c.yaw);
    const rightX = cosY, rightZ = sinY;
    const legH = c.crouching ? 0.52 : 0.78;
    const torsoY = c.y + legH + 0.33;
    const headY = torsoY + 0.47;
    const a = 0.44;
    this.drawCyl(c.x - rightX * 0.14, c.y + legH * 0.52, c.z - rightZ * 0.14, Math.PI * 0.5, ry, 0, 0.21, 0.21, legH, col[0], col[1], col[2], a, 1);
    this.drawCyl(c.x + rightX * 0.14, c.y + legH * 0.52, c.z + rightZ * 0.14, Math.PI * 0.5, ry, 0, 0.21, 0.21, legH, col[0], col[1], col[2], a, 1);
    this.drawCube(c.x, torsoY, c.z, 0, ry, 0, 0.54, 0.68, 0.32, col[0], col[1], col[2], a, 1);
    this.drawSphere(c.x, headY, c.z, 0, ry, 0, 0.32, 0.32, 0.32, col[0], col[1], col[2], a + 0.10, 1);
  }

  drawPalmTree(palm, time) {
    const { x, y, z, h } = palm;
    const sway = Math.sin(time * 1.4 + x * 0.3) * 0.045;
    // Smooth tapered cylindrical palm trunk segments
    const segs = 5;
    let cx = x, cy = y, cz = z;
    const segH = h / segs;
    for (let i = 0; i < segs; i++) {
      const lean = (i + 1) * 0.075 + sway * (i + 1);
      const w = 0.44 - i * 0.055;
      const shade = 0.88 + (i % 2) * 0.12;
      this.drawCyl(cx + lean * 0.38, cy + segH * 0.5, cz, Math.PI * 0.5 + 0.05, 0, -lean * 0.24, w, w, segH + 0.12, 0.46 * shade, 0.34 * shade, 0.21 * shade, 1, 0, 0.1);
      cy += segH;
      cx += lean * 0.16;
    }
    // Coconut cluster beneath the crown
    this.drawSphere(cx + 0.15, cy - 0.22, cz + 0.12, 0, 0, 0, 0.28, 0.28, 0.28, 0.34, 0.22, 0.11, 1, 0, 0.2);
    this.drawSphere(cx - 0.14, cy - 0.26, cz - 0.10, 0, 0, 0, 0.26, 0.26, 0.26, 0.30, 0.19, 0.10, 1, 0, 0.2);
    // Two lush tiers of 8 swaying arching green palm fronds
    for (let f = 0; f < 8; f++) {
      const ang = (f / 8) * Math.PI * 2 + sway * 1.2;
      const tier = f % 2;
      const reach = tier === 0 ? 1.25 : 1.05;
      const fx = cx + Math.sin(ang) * reach;
      const fz = cz - Math.cos(ang) * reach;
      const fy = cy + (tier === 0 ? -0.15 : 0.18);
      const pitch = (tier === 0 ? 0.46 : 0.22) + sway * 0.45;
      const gCol = tier === 0 ? [0.19, 0.44, 0.16] : [0.26, 0.54, 0.20];
      this.drawCube(fx, fy, fz, pitch, -ang, 0, 0.56, 0.07, 2.55, gCol[0], gCol[1], gCol[2], 1, 0, 0.18);
      // Drooping frond tip
      const tx = cx + Math.sin(ang) * (reach + 1.08);
      const tz = cz - Math.cos(ang) * (reach + 1.08);
      this.drawCube(tx, fy - (tier === 0 ? 0.52 : 0.25), tz, pitch + 0.42, -ang, 0, 0.36, 0.05, 0.95, gCol[0]*0.9, gCol[1]*0.95, gCol[2]*0.9, 1, 0, 0.15);
    }
  }

  drawViewmodel(p, time) {
    const wDef = WEAPONS[p.weapon];
    if (!p.alive || (p.scopeLevel > 0 && wDef && wDef.scope)) return;
    const gl = this.gl;
    // Render viewmodel in the near 0..0.045 depth slice so it never clips walls
    // while keeping the world depth buffer intact for sun god-rays.
    gl.depthRange(0.0, 0.045);

    const w = this.canvas.width, h = this.canvas.height;
    mat4Perspective(this.proj, 58 * DEG2RAD, w / Math.max(1, h), 0.02, 10);
    mat4Identity(this.view);
    mat4Mul(this.vp, this.proj, this.view);
    gl.uniform3f(this.loc.uCamPos, 0, 0, 0);
    gl.uniform1f(this.loc.uFogDensity, 0);
    gl.uniform1f(this.loc.uShadowMode, 0);
    this.uploadPointLights(null);

    const speed = Math.hypot(p.vx, p.vz);
    const bob = p.onGround ? Math.min(speed / 6, 1) : 0;
    const breathX = Math.sin(time * 1.85) * 0.0026;
    const breathY = Math.cos(time * 2.35) * 0.0030;
    // Authentic Source-engine smooth Figure-8 (Lissajous) weapon bobbing!
    const bx = Math.sin(time * 8.6) * 0.015 * bob + breathX;
    const by = (Math.sin(time * 17.2) * 0.5 + 0.5) * 0.017 * bob + breathY;
    const landDip = p.landDip || 0;
    const kick = p.recoilKick;

    // Multi-stage CS:Source reload animation (tilt -> mag drop -> mag insert -> bolt snap!)
    const rp = p.reloading ? clamp(p.reloadProgress, 0, 1) : 0;
    let relRotX = 0, relRotZ = 0, relY = 0, magDropY = 0, magDropZ = 0, boltPull = 0;
    if (p.reloading) {
      if (rp < 0.35) {
        const t = rp / 0.35;
        relRotX = -0.35 * t; relRotZ = 0.48 * t; relY = -0.04 * t;
        magDropY = -0.22 * Math.max(0, (t - 0.3) / 0.7);
      } else if (rp < 0.72) {
        const t = (rp - 0.35) / 0.37;
        relRotX = -0.35; relRotZ = 0.48; relY = -0.04;
        magDropY = -0.22 * (1 - t);
        magDropZ = 0.04 * (1 - t);
      } else {
        const t = (rp - 0.72) / 0.28;
        const ease = 1 - t;
        relRotX = -0.35 * ease + Math.sin(t * Math.PI) * 0.14;
        relRotZ = 0.48 * ease;
        relY = -0.04 * ease;
        boltPull = Math.sin(t * Math.PI) * 0.055;
      }
    }

    // Mechanical weapon action animations (AWP/Scout bolt cycle, M3 pump, pistol blowback, knife thrust/slash)
    const wId = p.weapon;
    const isSil = !!p.silenced && !!(wDef && wDef.canSilence);
    const cdFrac = (wDef && wDef.rpm > 0) ? clamp(p.fireCooldown / (60 / wDef.rpm), 0, 1) : 0;
    const boltCycle = (wId === 'awp' || wId === 'scout') && cdFrac > 0.15 && cdFrac < 0.85 ? Math.sin(((cdFrac - 0.15) / 0.70) * Math.PI) : 0;
    const pumpCycle = (wId === 'm3') && cdFrac > 0.15 && cdFrac < 0.80 ? Math.sin(((cdFrac - 0.15) / 0.65) * Math.PI) : 0;
    const slideKick = clamp(kick * 0.068 + boltPull, 0, 0.078);

    const isKnifeHeavy = !!p.knifeHeavy;
    const swing = p.knifeSwing > 0 ? Math.sin((p.knifeSwing / (isKnifeHeavy ? 0.30 : 0.20)) * Math.PI) : 0;
    const equipRaw = p.equipTimer > 0 ? clamp(p.equipTimer / 0.28, 0, 1) : 0;
    const equipDip = Math.pow(equipRaw, 2) * 0.23;
    const inspRaw = p.inspectTimer > 0 ? clamp(1 - p.inspectTimer / 1.5, 0, 1) : 0;
    const inspT = p.inspectTimer > 0 ? Math.sin(inspRaw * Math.PI) : 0;

    // Tactile AUG/SG552 zoom center-pull & CS Grenade Pin-Pull Pose (Long / Medium / Short)
    const augAim = (wDef && wDef.augZoom && p.scopeLevel > 0) ? 1 : 0;
    const kStyle = game.knifeStyle || 'classic';
    const karaSpin = (wId === 'knife' && kStyle === 'karambit') ? (inspRaw * Math.PI * 4 + equipRaw * Math.PI * 2) : 0;
    const pin = (wDef && wDef.grenade && p.nadePin) ? p.nadePin : null;
    const pinT = pin ? clamp(pin.holdTime / 0.18, 0, 1) : 0;
    const pinOffY = pin ? (pin.mode === 'short' ? -0.10 * pinT : (pin.mode === 'medium' ? -0.02 * pinT : 0.08 * pinT)) : 0;
    const pinOffZ = pin ? (pin.mode === 'short' ? 0.05 * pinT : 0.12 * pinT) : 0;
    const pinRotX = pin ? (pin.mode === 'short' ? -0.45 * pinT : (pin.mode === 'medium' ? 0.12 * pinT : 0.42 * pinT)) : 0;

    const baseX = lerp(0.22, 0.05, augAim) + bx + (p.swayX || 0) - (isKnifeHeavy ? 0.07 : 0.25) * swing - inspT * 0.07;
    const baseY = lerp(-0.22, -0.15, augAim) - by - landDip * 0.55 + (p.swayY || 0) + relY - equipDip + kick * 0.045 + inspT * 0.055 - boltCycle * 0.03 + pinOffY;
    const baseZ = lerp(-0.42, -0.34, augAim) + kick * 0.10 - (isKnifeHeavy ? swing * 0.20 : 0) + pinOffZ;
    const rotX = kick * 0.34 + relRotX - equipDip * 1.4 + inspT * 0.18 + boltCycle * 0.18 + (isKnifeHeavy ? -swing * 0.26 : 0) + pinRotX;
    const rotY = -0.06 + (isKnifeHeavy ? 0.08 * swing : 0.56 * swing) + inspT * 0.68 - boltCycle * 0.22;
    const knifeInspectRoll = (kStyle === 'karambit') ? 0 : (kStyle === 'butterfly' ? Math.sin(inspRaw * Math.PI * 4) * 0.38 : Math.sin(inspRaw * Math.PI * 2) * 0.45);
    const rotZ = (p.strafeRoll || 0) + relRotZ + equipDip * 0.52 + (wId === 'knife' ? knifeInspectRoll : inspT * 0.36) - boltCycle * 0.32;

    // First-person dynamic warm orange muzzle glow on gun & hands!
    if (p.muzzleTimer > 0 && !isSil) {
      gl.uniform3f(this.loc.uFlashPos, baseX, baseY + 0.05, baseZ - 0.54);
      gl.uniform1f(this.loc.uFlashInt, 2.4);
    } else {
      gl.uniform1f(this.loc.uFlashInt, 0.0);
    }

    const skinMap = {
      default: null,
      asiimov: { body: [0.95, 0.95, 0.96], accent: [0.97, 0.43, 0.05], dark: [0.11, 0.12, 0.14], spec: 1.65 },
      redline: { body: [0.10, 0.10, 0.12], accent: [0.94, 0.12, 0.12], dark: [0.07, 0.07, 0.09], spec: 1.95 },
      gold:    { body: [0.96, 0.78, 0.22], accent: [0.14, 0.14, 0.16], dark: [0.74, 0.54, 0.12], spec: 2.45 },
      hyper:   { body: [0.10, 0.78, 0.96], accent: [0.96, 0.18, 0.70], dark: [0.12, 0.16, 0.30], spec: 2.00 },
      fade:    { body: [0.95, 0.35, 0.56], accent: [0.99, 0.80, 0.22], dark: [0.46, 0.22, 0.84], spec: 2.35 },
      doppler: { body: [0.10, 0.22, 0.76], accent: [0.22, 0.62, 1.00], dark: [0.34, 0.08, 0.52], spec: 2.55 },
    };
    const sk = skinMap[game.weaponSkin] || null;
    const scBody = (def) => sk ? sk.body : def;
    const scAcc  = (def) => sk ? sk.accent : def;
    const scDark = (def) => sk ? sk.dark : def;
    const scSpec = (def) => sk ? sk.spec : def;

    const ag = getAgentSkin(p);
    const isCT = (p.team === 'CT') && !ag.hasLocs;
    const sleeveC = p.isZombie ? [0.18, 0.34, 0.14] : ag.sleeveC;
    const gloveC  = p.isZombie ? [0.28, 0.58, 0.20] : ag.gloveC;
    const skinC   = p.isZombie ? [0.36, 0.68, 0.24] : ag.skinC;

    // Hierarchical 4x4 Viewmodel Rigging — every weapon part, sight, mag, bolt, blade, LED & hand
    // inherits the parent weapon transform matrix so parts NEVER dislocate during animations!
    const mRoot  = this._vmRoot  || (this._vmRoot  = mat4Create());
    const mHand  = this._vmHand  || (this._vmHand  = mat4Create());
    const mSub   = this._vmSub   || (this._vmSub   = mat4Create());
    const mSub2  = this._vmSub2  || (this._vmSub2  = mat4Create());
    const mLoc   = this._vmLoc   || (this._vmLoc   = mat4Create());
    const mWorld = this._vmWorld || (this._vmWorld = mat4Create());
    const mTmpA  = this._vmTmpA  || (this._vmTmpA  = mat4Create());
    const mTmpB  = this._vmTmpB  || (this._vmTmpB  = mat4Create());

    mat4TRS(mRoot, baseX, baseY, baseZ, rotX, rotY, rotZ, 1, 1, 1);
    const handRotZ = (wId === 'knife' && kStyle === 'karambit') ? (p.strafeRoll || 0) : rotZ;
    mat4TRS(mHand, baseX, baseY, baseZ, rotX, rotY, handRotZ, 1, 1, 1);

    // Helper: build a hinged/pivoted child matrix around local point (px, py, pz)
    const makePivotMat = (out, parent, px, py, pz, rx, ry, rz) => {
      mat4TRS(mTmpA, px, py, pz, rx, ry, rz, 1, 1, 1);
      mat4TRS(mTmpB, -px, -py, -pz, 0, 0, 0, 1, 1, 1);
      mat4Mul(mTmpA, mTmpA, mTmpB);
      return mat4Mul(out, parent, mTmpA);
    };

    // Active parent matrix (Karambit spins cleanly around its finger ring while the right hand stays steady!)
    let curMat = mRoot;
    if (wId === 'knife' && kStyle === 'karambit' && Math.abs(karaSpin) > 0.0001) {
      curMat = makePivotMat(mSub, mHand, -0.020, -0.026, 0.017, karaSpin, 0, 0);
    }

    const drawLocal = (buf, cnt, ox, oy, oz, drx, dry, drz, sx, sy, sz, r, g, b, a = 1, unlit = 0, spec = 0.85, parent = curMat) => {
      mat4TRS(mLoc, ox, oy, oz, drx, dry, drz, sx, sy, sz);
      mat4Mul(mWorld, parent, mLoc);
      this.drawMeshMat(buf, cnt, mWorld, r, g, b, a, unlit, spec);
    };
    const part = (ox, oy, oz, sx, sy, sz, r, g, b, unlit = 0, spec = 0.85, parent = curMat) => {
      drawLocal(this.cubeBuf, this.cubeCount, ox, oy, oz, 0, 0, 0, sx, sy, sz, r, g, b, 1, unlit, spec, parent);
    };
    const partRot = (ox, oy, oz, drx, dry, drz, sx, sy, sz, r, g, b, unlit = 0, spec = 1.2, parent = curMat) => {
      drawLocal(this.cubeBuf, this.cubeCount, ox, oy, oz, drx, dry, drz, sx, sy, sz, r, g, b, 1, unlit, spec, parent);
    };
    const cyl = (ox, oy, oz, sx, sy, sz, r, g, b, unlit = 0, spec = 1.45, parent = curMat) => {
      drawLocal(this.cylBuf, this.cylCount, ox, oy, oz, 0, 0, 0, sx, sy, sz, r, g, b, 1, unlit, spec, parent);
    };
    const sph = (ox, oy, oz, drx, dry, drz, sx, sy, sz, r, g, b, a = 1, unlit = 0, spec = 0.85, parent = curMat) => {
      drawLocal(this.sphereBuf, this.sphereCount, ox, oy, oz, drx, dry, drz, sx, sy, sz, r, g, b, a, unlit, spec, parent);
    };

    // Dual Elites independent left/right recoil matrices (used for hands, pistols & muzzle flash!)
    let mElL = mRoot, mElR = mHand;
    if (wId === 'elites') {
      const alt = (p.ammo.elites || 0) % 2;
      const rk = alt === 0 ? kick : kick * 0.2;
      const lk = alt === 1 ? kick : kick * 0.2;
      mElL = this._vmElL || (this._vmElL = mat4Create());
      mElR = this._vmElR || (this._vmElR = mat4Create());
      mat4TRS(mTmpA, -0.42, lk * 0.03, lk * 0.07, lk * 0.28, 0, 0, 1, 1, 1);
      mat4TRS(mTmpB,  0.42, 0, 0, 0, 0, 0, 1, 1, 1);
      mat4Mul(mTmpA, mTmpA, mTmpB);
      mat4Mul(mElL, mRoot, mTmpA);
      mat4TRS(mTmpA,  0.02, rk * 0.03, rk * 0.07, rk * 0.28, 0, 0, 1, 1, 1);
      mat4TRS(mTmpB, -0.02, 0, 0, 0, 0, 0, 1, 1, 1);
      mat4Mul(mTmpA, mTmpA, mTmpB);
      mat4Mul(mElR, mHand, mTmpA);
    }

    // Rich 1st-Person Forearms, Sleeves, Tactical Watch, Knuckle Gloves & Gripping Fingers!
    const lhY = magDropY * 0.78;
    const lhZ = magDropZ + pumpCycle * 0.11;
    const rhBoltX = boltCycle * 0.04;
    const rhBoltY = boltCycle * 0.05;
    const rhBoltZ = boltCycle * 0.06;
    const rhParent = (wId === 'elites') ? mElR : mHand;
    // Right forearm + tactical cuff + glove + knuckles + fingers (locked to weapon grip!)
    cyl(0.064 + rhBoltX, -0.095 + rhBoltY, 0.24 + rhBoltZ, 0.096, 0.088, 0.25, sleeveC[0], sleeveC[1], sleeveC[2], 0, 0.22, rhParent);
    part(0.048 + rhBoltX, -0.080 + rhBoltY, 0.125 + rhBoltZ, 0.086, 0.076, 0.032, 0.07, 0.08, 0.10, 0, 0.6, rhParent);
    part(0.034 + rhBoltX, -0.074 + rhBoltY, 0.055 + rhBoltZ, 0.080, 0.072, 0.11, gloveC[0], gloveC[1], gloveC[2], 0, 0.42, rhParent);
    part(0.032 + rhBoltX, -0.042 + rhBoltY, 0.025 + rhBoltZ, 0.076, 0.018, 0.038, 0.20, 0.22, 0.26, 0, 0.95, rhParent);
    const fCol = isCT ? gloveC : skinC;
    part(0.008 + rhBoltX, -0.062 + rhBoltY, -0.005 + rhBoltZ, 0.058, 0.050, 0.044, fCol[0], fCol[1], fCol[2], 0, 0.35, rhParent);
    part(-0.014 + rhBoltX, -0.038 + rhBoltY, 0.012 + rhBoltZ, 0.024, 0.024, 0.055, fCol[0], fCol[1], fCol[2], 0, 0.35, rhParent);

    if (wId !== 'elites' && wId !== 'knife') {
      cyl(-0.155, -0.105 + lhY, 0.10 + lhZ, 0.088, 0.082, 0.24, sleeveC[0], sleeveC[1], sleeveC[2], 0, 0.22, mRoot);
      part(-0.122, -0.088 + lhY, -0.01 + lhZ, 0.080, 0.074, 0.028, 0.07, 0.08, 0.10, 0, 0.8, mRoot);
      part(-0.122, -0.052 + lhY, -0.01 + lhZ, 0.030, 0.012, 0.026, 0.14, 0.56, 0.38, 1, 0.85, mRoot);
      part(-0.085, -0.074 + lhY, -0.095 + lhZ, 0.076, 0.066, 0.105, gloveC[0], gloveC[1], gloveC[2], 0, 0.42, mRoot);
      part(-0.042, -0.052 + lhY, -0.145 + lhZ, 0.062, 0.044, 0.056, fCol[0], fCol[1], fCol[2], 0, 0.35, mRoot);
    }

    if (wId === 'ak47' || wId === 'galil') {
      const isAk = wId === 'ak47';
      const cB = scBody([0.16, 0.17, 0.20]), cA = scAcc(isAk ? [0.58, 0.31, 0.12] : [0.28, 0.27, 0.23]), cD = scDark([0.13, 0.14, 0.17]);
      // Receiver + ribbed stamped dust cover + rear sight block + red/skin racing pinstripe
      part(0, 0.018, -0.05, 0.054, 0.072, 0.34, cB[0], cB[1], cB[2], 0, scSpec(1.45));
      part(0, 0.057, -0.04, 0.042, 0.022, 0.24, cB[0]*0.86, cB[1]*0.86, cB[2]*0.86, 0, scSpec(1.65));
      part(0, 0.064, -0.17, 0.038, 0.018, 0.055, cD[0], cD[1], cD[2], 0, 1.5); // Rear sight leaf
      if (sk) part(0, 0.028, -0.06, 0.057, 0.012, 0.29, cA[0], cA[1], cA[2], 0, scSpec(1.8)); // Skin stripe!
      // Reciprocating steel charging handle
      part(0.032, 0.040, -0.05 + slideKick, 0.020, 0.013, 0.052, 0.72, 0.74, 0.78, 0, 2.2);
      // Lower & upper wooden/skinned handguard + gas block
      part(0, 0.012, -0.27, 0.055, 0.052, 0.19, cA[0], cA[1], cA[2], 0, 0.75);
      part(0, 0.046, -0.26, 0.044, 0.028, 0.16, cA[0]*0.84, cA[1]*0.84, cA[2]*0.84, 0, 0.65);
      part(0, 0.032, -0.37, 0.030, 0.046, 0.024, cD[0], cD[1], cD[2], 0, 1.5); // Gas block
      // Barrel + gas tube + cleaning rod + slanted AK muzzle brake + hooded front sight
      cyl(0, 0.030, -0.49, 0.023, 0.023, 0.30, cD[0], cD[1], cD[2], 0, 1.75);
      cyl(0, 0.052, -0.35, 0.018, 0.018, 0.16, cD[0], cD[1], cD[2], 0, 1.5);
      cyl(0, 0.014, -0.46, 0.008, 0.008, 0.20, 0.22, 0.23, 0.26, 0, 1.4); // Cleaning rod
      cyl(0, 0.030, -0.64, 0.028, 0.028, 0.042, 0.18, 0.19, 0.22, 0, 1.9); // Slanted muzzle brake
      part(0, 0.062, -0.59, 0.016, 0.046, 0.018, 0.15, 0.16, 0.18, 0, 1.4);
      part(0, 0.074, -0.15, 0.008, 0.008, 0.008, 0.2, 1.0, 0.35, 1);
      // Iconic curved banana magazine (both segments parented to one rigid mag matrix!)
      mat4TRS(mTmpA, 0, magDropY, magDropZ, magDropY * 0.9, 0, 0, 1, 1, 1);
      mat4Mul(mSub, curMat, mTmpA);
      partRot(0, -0.055, -0.14,  0.10, 0, 0, 0.038, 0.085, 0.068, cA[0]*0.88, cA[1]*0.84, cA[2]*0.84, 0, 0.9, mSub);
      partRot(0, -0.125, -0.165, 0.38, 0, 0, 0.036, 0.085, 0.064, cA[0]*0.80, cA[1]*0.76, cA[2]*0.76, 0, 0.85, mSub);
      // Trigger guard + pistol grip + angled stock
      part(0, -0.026, -0.02, 0.022, 0.026, 0.065, 0.12, 0.13, 0.15, 0, 1.2);
      partRot(0, -0.055, 0.03, -0.25, 0, 0, 0.036, 0.095, 0.048, cA[0]*0.78, cA[1]*0.75, cA[2]*0.72, 0, 0.65);
      partRot(0, -0.012, 0.17, 0.12, 0, 0, 0.048, 0.086, 0.20, cA[0]*0.9, cA[1]*0.9, cA[2]*0.9, 0, 0.6);
    } else if (wId === 'm4a1' || wId === 'famas') {
      const isFamas = wId === 'famas';
      const cB = scBody([0.15, 0.16, 0.19]), cA = scAcc([0.24, 0.25, 0.29]), cD = scDark([0.12, 0.13, 0.16]);
      // Upper/lower receiver + brass deflector + forward assist + charging handle
      part(0, 0.020, -0.04, 0.058, 0.075, 0.34, cB[0], cB[1], cB[2], 0, scSpec(1.45));
      part(0.033, 0.030, -0.01 + slideKick, 0.014, 0.018, 0.072, 0.42, 0.44, 0.48, 0, 1.9);
      part(0.033, 0.020,  0.06, 0.016, 0.016, 0.035, cD[0], cD[1], cD[2], 0, 1.6); // Forward assist
      part(0, 0.082, isFamas ? -0.08 : -0.04, 0.034, 0.040, isFamas ? 0.31 : 0.18, cD[0], cD[1], cD[2], 0, 1.4);
      // Picatinny quad-rail handguard + left/right rail covers
      part(0, 0.062, -0.26, 0.032, 0.015, 0.22, cA[0], cA[1], cA[2], 0, scSpec(1.7));
      cyl(0, 0.022, -0.28, 0.058, 0.058, 0.22, cB[0]*0.92, cB[1]*0.92, cB[2]*0.92, 0, 1.3);
      part( 0.032, 0.022, -0.28, 0.012, 0.024, 0.18, cA[0], cA[1], cA[2], 0, 1.1);
      part(-0.032, 0.022, -0.28, 0.012, 0.024, 0.18, cA[0], cA[1], cA[2], 0, 1.1);
      // Barrel + A2 triangle front sight + birdcage flash hider or ribbed M4A1-S suppressor!
      cyl(0, 0.026, -0.49, 0.023, 0.023, 0.24, cD[0], cD[1], cD[2], 0, 1.7);
      part(0, 0.058, -0.43, 0.016, 0.048, 0.028, cD[0], cD[1], cD[2], 0, 1.5);
      if (isSil) {
        cyl(0, 0.026, -0.67, 0.044, 0.044, 0.25, cA[0]*0.65, cA[1]*0.65, cA[2]*0.65, 0, 1.6);
        cyl(0, 0.026, -0.58, 0.048, 0.048, 0.022, cD[0], cD[1], cD[2], 0, 1.8);
      } else {
        cyl(0, 0.026, -0.61, 0.030, 0.030, 0.048, 0.16, 0.17, 0.20, 0, 1.9);
      }
      part(0, 0.088, 0.02, 0.008, 0.008, 0.008, 0.2, 1.0, 0.35, 1);
      partRot(0, -0.072 + magDropY, (isFamas ? 0.06 : -0.12) + magDropZ, 0.14, 0, 0, 0.038, 0.145, 0.064, cA[0], cA[1], cA[2], 0, 1.3);
      cyl(0, 0.014, 0.19, 0.044, 0.044, 0.18, cD[0], cD[1], cD[2], 0, 1.2); // Buffer tube stock
    } else if (wId === 'aug' || wId === 'sg552') {
      const isAug = wId === 'aug';
      const cB = scBody(isAug ? [0.25, 0.36, 0.21] : [0.22, 0.26, 0.22]), cA = scAcc([0.14, 0.15, 0.18]), cD = scDark([0.10, 0.11, 0.14]);
      part(0, 0.02, -0.05, 0.062, 0.084, 0.40, cB[0], cB[1], cB[2], 0, scSpec(1.05));
      part(0, 0.044, -0.14, 0.066, 0.016, 0.24, cA[0], cA[1], cA[2], 0, scSpec(1.5));
      part(0.034, 0.036, -0.06 + slideKick, 0.014, 0.015, 0.055, 0.62, 0.65, 0.70, 0, 1.9);
      cyl(0, 0.032, -0.45, 0.024, 0.024, 0.30, cD[0], cD[1], cD[2], 0, 1.7);
      cyl(0, 0.032, -0.60, 0.032, 0.032, 0.045, 0.16, 0.17, 0.20, 0, 1.9);
      // Integrated scope + mount bridge + green optic glass
      part(0, 0.072, -0.06, 0.024, 0.030, 0.14, cD[0], cD[1], cD[2], 0, 1.4);
      cyl(0, 0.100, -0.06, 0.044, 0.044, 0.25, cA[0], cA[1], cA[2], 0, 1.7);
      cyl(0, 0.100,  0.065, 0.034, 0.034, 0.012, 0.22, 0.85, 0.52, 1);
      part(0, -0.07 + magDropY, (isAug ? 0.05 : -0.14) + magDropZ, 0.038, 0.135, 0.066, cA[0], cA[1], cA[2], 0, 1.2);
    } else if (wId === 'm249') {
      const cB = scBody([0.20, 0.21, 0.24]), cA = scAcc([0.21, 0.34, 0.19]);
      part(0, 0.02, -0.06, 0.092, 0.10, 0.44, cB[0], cB[1], cB[2], 0, scSpec(1.4));
      part(0, -0.085 + magDropY, -0.10 + magDropZ, 0.105, 0.128, 0.155, cA[0], cA[1], cA[2], 0, 0.85);
      // Visible brass ammo belt links feeding into receiver!
      for (let b2 = 0; b2 < 4; b2++) {
        cyl(0.056, 0.010 + b2 * 0.008, -0.14 + b2 * 0.025, 0.014, 0.014, 0.045, 0.96, 0.78, 0.24, 0, 2.2);
      }
      cyl(0, 0.044, -0.46, 0.038, 0.038, 0.48, 0.14, 0.15, 0.18, 0, 1.75);
      part(0, 0.084, -0.25, 0.050, 0.026, 0.25, cB[0]*0.85, cB[1]*0.85, cB[2]*0.85, 0, 1.35);
    } else if (wId === 'awp' || wId === 'scout') {
      const isAwp = wId === 'awp';
      const cB = scBody(isAwp ? [0.23, 0.39, 0.21] : [0.43, 0.45, 0.50]), cA = scAcc([0.12, 0.13, 0.16]), cD = scDark([0.10, 0.11, 0.14]);
      // Sculpted AWP chassis + cheek riser + skin accent panel
      part(0, 0.010, -0.05, 0.064, 0.084, 0.44, cB[0], cB[1], cB[2], 0, scSpec(1.0));
      part(0, 0.048,  0.14, 0.052, 0.032, 0.14, cD[0], cD[1], cD[2], 0, 0.8); // Cheek riser
      part(0, 0.034, -0.20, 0.068, 0.028, 0.16, cA[0], cA[1], cA[2], 0, scSpec(1.55));
      // Animated 3D bolt handle + knob rigidly welded to one rotating bolt pivot!
      mat4TRS(mTmpA, 0.032, 0.042, 0.03 + boltCycle * 0.078, 0, 0, -boltCycle * 0.9, 1, 1, 1);
      mat4Mul(mSub, curMat, mTmpA);
      part(0.014, 0, 0, 0.036, 0.015, 0.020, 0.70, 0.73, 0.78, 0, 2.2, mSub);
      sph(0.030, 0, 0, 0, 0, 0, 0.022, 0.022, 0.022, 0.22, 0.24, 0.28, 1, 0, 2.0, mSub);
      part(0, -0.062 + magDropY, -0.10 + magDropZ, 0.038, 0.105, 0.082, cD[0], cD[1], cD[2], 0, 1.2);
      // Heavy free-floating barrel + chunky rectangular AWP muzzle brake + folded bipod!
      cyl(0, 0.036, -0.52, 0.028, 0.028, 0.56, cD[0], cD[1], cD[2], 0, 1.8);
      if (isAwp) {
        part(0, 0.036, -0.80, 0.044, 0.034, 0.068, 0.16, 0.17, 0.20, 0, 2.0); // Iconic AWP muzzle brake!
        cyl(-0.024, -0.016, -0.44, 0.014, 0.014, 0.24, 0.14, 0.15, 0.17, 0, 1.4); // Bipod L
        cyl( 0.024, -0.016, -0.44, 0.014, 0.014, 0.24, 0.14, 0.15, 0.17, 0, 1.4); // Bipod R
      }
      // Twin scope mount rings + elevation turret + telescopic optic + sapphire lens glint
      part(0, 0.068, -0.02, 0.030, 0.036, 0.024, cD[0], cD[1], cD[2], 0, 1.6);
      part(0, 0.068, -0.16, 0.030, 0.036, 0.024, cD[0], cD[1], cD[2], 0, 1.6);
      cyl(0, 0.100, -0.09, 0.044, 0.044, 0.31, cA[0], cA[1], cA[2], 0, 1.75);
      cyl(0, 0.100, -0.24, 0.062, 0.062, 0.055, cD[0], cD[1], cD[2], 0, 1.85);
      part(0, 0.128, -0.09, 0.018, 0.018, 0.020, 0.24, 0.26, 0.30, 0, 1.9); // Top turret
      cyl(0, 0.100,  0.07, 0.038, 0.038, 0.012, 0.18, 0.76, 0.94, 1);
    } else if (wId === 'm3' || wId === 'xm1014') {
      const isAuto = wId === 'xm1014';
      const cB = scBody([0.16, 0.17, 0.20]), cA = scAcc(isAuto ? [0.19, 0.20, 0.22] : [0.48, 0.27, 0.13]);
      part(0, 0.02, -0.06, 0.064, 0.076, 0.37, cB[0], cB[1], cB[2], 0, scSpec(1.45));
      // 4 bright red 12-gauge shells on receiver side-saddle!
      for (let sh = 0; sh < 4; sh++) {
        cyl(-0.036, 0.020, -0.14 + sh * 0.026, 0.014, 0.014, 0.046, 0.84, 0.16, 0.14, 0, 1.1);
      }
      cyl(0, 0.042, -0.40, 0.030, 0.030, 0.48, 0.14, 0.15, 0.18, 0, 1.75);
      part(0, 0.062, -0.62, 0.010, 0.010, 0.010, 1.0, 0.28, 0.16, 1); // Fiber-optic bead sight
      cyl(0, 0.012, -0.37, 0.026, 0.026, 0.38, 0.12, 0.13, 0.15, 0, 1.45);
      cyl(0, 0.002, -0.33 + pumpCycle * 0.11, 0.056, 0.054, 0.22, cA[0], cA[1], cA[2], 0, 0.78);
      part(0, 0.00, 0.16, 0.054, 0.076, 0.19, cA[0]*0.9, cA[1]*0.9, cA[2]*0.9, 0, 0.65);
    } else if (wId === 'mp5' || wId === 'p90' || wId === 'ump45') {
      const isP90 = wId === 'p90', isUmp = wId === 'ump45';
      const cB = scBody(isP90 ? [0.23, 0.24, 0.26] : [0.16, 0.17, 0.20]), cA = scAcc([0.48, 0.40, 0.22]);
      part(0, 0.02, -0.10, 0.064, isUmp ? 0.092 : 0.084, isP90 ? 0.36 : 0.34, cB[0], cB[1], cB[2], 0, scSpec(1.35));
      if (!isP90) {
        partRot(0, -0.075 + magDropY, -0.17 + magDropZ, isUmp ? 0.04 : 0.18, 0, 0, 0.035, isUmp ? 0.158 : 0.14, 0.048, cA[0]*0.75, cA[1]*0.75, cA[2]*0.75, 0, 1.25);
        cyl(0, 0.032, -0.36, 0.026, 0.026, isUmp ? 0.16 : 0.22, 0.12, 0.13, 0.16, 0, 1.65);
        cyl(0, 0.060, -0.43, 0.022, 0.022, 0.018, 0.14, 0.15, 0.18, 0, 1.5); // Hooded HK front sight
      } else {
        part(0, 0.072 - magDropY * 0.4, -0.14 + magDropZ, 0.052, 0.028, 0.26, cA[0], cA[1], cA[2], 0, 1.2);
        part(0, 0.074 - magDropY * 0.4, -0.14 + magDropZ, 0.036, 0.014, 0.20, 0.88, 0.72, 0.26, 0, 1.8); // Visible brass rounds!
        part(0, 0.098, -0.22, 0.034, 0.030, 0.052, 0.12, 0.13, 0.16, 0, 1.55);
        part(0, 0.098, -0.20, 0.009, 0.009, 0.009, 1.0, 0.18, 0.18, 1);
      }
    } else if (wId === 'knife') {
      const isGold = (game.gameMode === 'gungame' && p.ggLevel >= GUN_GAME_LADDER.length - 1);
      const bladeC = isGold ? [0.98, 0.80, 0.20] : (sk ? sk.body : [0.82, 0.86, 0.92]);
      const edgeC  = isGold ? [1.0, 0.94, 0.48] : (sk ? sk.accent : [0.96, 0.98, 1.0]);
      const tipC   = isGold ? [1.0, 0.88, 0.30] : (sk ? sk.dark : [0.70, 0.76, 0.84]);
      if (kStyle === 'karambit') {
        // Authentic 3-segment curved Karambit Talon + Finger Ring + Ergonomic Handle (all orbiting finger ring!)
        part(-0.020, -0.026, 0.036, 0.012, 0.044, 0.010, 0.22, 0.24, 0.28, 0, 2.0);
        part(-0.020, -0.026, -0.002, 0.012, 0.044, 0.010, 0.22, 0.24, 0.28, 0, 2.0);
        part(-0.020, -0.004, 0.017, 0.012, 0.010, 0.044, 0.22, 0.24, 0.28, 0, 2.0);
        part(-0.020, -0.048, 0.017, 0.012, 0.010, 0.044, 0.22, 0.24, 0.28, 0, 2.0);
        // Curved finger-grooved handle
        partRot(-0.024, -0.002, -0.055, 0.16, 0, 0, 0.028, 0.040, 0.115, 0.13, 0.14, 0.16, 0, 0.7);
        part(-0.024, 0.016, -0.105, 0.034, 0.018, 0.018, 0.24, 0.26, 0.30, 0, 1.8);
        // 3-segment sweeping curved talon blade (with Fade/Doppler color transition!)
        partRot(-0.026, 0.026, -0.160, -0.28, 0, 0, 0.010, 0.044, 0.115, bladeC[0], bladeC[1], bladeC[2], 0, 2.5);
        partRot(-0.026, 0.008, -0.242, -0.78, 0, 0, 0.009, 0.036, 0.105, edgeC[0], edgeC[1], edgeC[2], 0, 2.6);
        partRot(-0.026, -0.036, -0.295, -1.25, 0, 0, 0.008, 0.022, 0.082, tipC[0], tipC[1], tipC[2], 0, 2.8);
      } else if (kStyle === 'butterfly') {
        // Authentic Balisong (Butterfly Knife) with true hinged handles pivoting on the tang screw!
        const flipPhase = Math.sin((inspRaw * 2.0 + equipRaw * 1.5) * Math.PI);
        const hAng = Math.abs(flipPhase) * 1.65;
        // Pivot screws & tang block
        cyl(-0.040, 0.008, -0.125, 0.026, 0.026, 0.024, 0.65, 0.68, 0.74, 0, 2.2);
        // Safe handle hinged cleanly at (-0.040, 0.008, -0.125)
        makePivotMat(mSub, curMat, -0.040, 0.008, -0.125, 0, hAng, 0);
        part(-0.056, 0.016, -0.045, 0.017, 0.022, 0.165, 0.14, 0.15, 0.18, 0, 1.55, mSub);
        part(-0.056, 0.016, -0.045, 0.020, 0.008, 0.11,  edgeC[0]*0.7, edgeC[1]*0.7, edgeC[2]*0.7, 0, 1.8, mSub);
        // Bite handle hinged symmetrically at (-0.040, 0.008, -0.125)
        makePivotMat(mSub2, curMat, -0.040, 0.008, -0.125, 0, -hAng, 0);
        part(-0.024, -0.004, -0.045, 0.017, 0.022, 0.165, 0.18, 0.19, 0.22, 0, 1.55, mSub2);
        part(-0.024, -0.004, -0.045, 0.020, 0.008, 0.11,  bladeC[0]*0.7, bladeC[1]*0.7, bladeC[2]*0.7, 0, 1.8, mSub2);
        // Tapered Spear-Point Balisong Blade + fuller + bright edge
        part(-0.040, 0.012, -0.225, 0.010, 0.036, 0.20, bladeC[0], bladeC[1], bladeC[2], 0, 2.5);
        part(-0.040, 0.012, -0.340, 0.008, 0.020, 0.065, tipC[0], tipC[1], tipC[2], 0, 2.6);
        part(-0.040, 0.030, -0.235, 0.006, 0.009, 0.21, edgeC[0], edgeC[1], edgeC[2], 0, 2.8);
      } else if (kStyle === 'bayonet') {
        // Heavy M9 Bayonet with ribbed handle, crossguard, fuller & 5 dorsal saw-teeth!
        cyl(-0.04, 0.00, -0.04, 0.042, 0.046, 0.15, 0.18, 0.24, 0.16, 0, 0.6);
        part(-0.04, 0.006, -0.12, 0.076, 0.022, 0.020, 0.18, 0.19, 0.22, 0, 1.9);
        part(-0.04, 0.022, -0.26, 0.012, 0.056, 0.29, bladeC[0], bladeC[1], bladeC[2], 0, 2.45);
        part(-0.04, 0.020, -0.24, 0.015, 0.012, 0.18, tipC[0]*0.7, tipC[1]*0.7, tipC[2]*0.7, 0, 2.0); // Blood groove
        for (let st = 0; st < 5; st++) {
          part(-0.04, 0.054, -0.17 - st * 0.032, 0.009, 0.014, 0.016, edgeC[0], edgeC[1], edgeC[2], 0, 2.7);
        }
      } else {
        cyl(-0.04, 0.00, -0.05, 0.038, 0.044, 0.14, 0.14, 0.13, 0.12, 0, 0.55);
        part(-0.04, 0.006, -0.12, 0.058, 0.020, 0.018, isGold ? 0.88 : 0.22, isGold ? 0.72 : 0.23, isGold ? 0.22 : 0.26, 0, 1.8);
        part(-0.04, 0.020, -0.23, 0.011, 0.048, 0.24, bladeC[0], bladeC[1], bladeC[2], 0, 2.35);
        part(-0.04, 0.044, -0.24, 0.006, 0.011, 0.22, edgeC[0], edgeC[1], edgeC[2], 0, 2.6);
      }
    } else if (wId === 'elites') {
      const alt = (p.ammo.elites || 0) % 2;
      const rk = alt === 0 ? kick : kick * 0.2;
      const lk = alt === 1 ? kick : kick * 0.2;
      const cS = scBody([0.21, 0.22, 0.26]), cA = scAcc([0.68, 0.70, 0.74]);
      cyl(-0.44, -0.095, 0.24, 0.092, 0.084, 0.24, sleeveC[0], sleeveC[1], sleeveC[2], 0, 0.22, mElL);
      part(-0.42, -0.075, 0.065, 0.078, 0.070, 0.105, gloveC[0], gloveC[1], gloveC[2], 0, 0.42, mElL);
      part(-0.42, 0.032, -0.13 + lk * 0.045, 0.036, 0.048, 0.22, cS[0], cS[1], cS[2], 0, scSpec(1.8), mElL);
      cyl(-0.42, 0.044, -0.22, 0.022, 0.022, 0.08, cA[0], cA[1], cA[2], 0, 2.0, mElL);
      part(-0.42,-0.040, -0.05, 0.034, 0.095, 0.052, 0.13, 0.14, 0.16, 0, 0.6, mElL);
      part( 0.02, 0.032, -0.13 + rk * 0.045, 0.036, 0.048, 0.22, cS[0], cS[1], cS[2], 0, scSpec(1.8), mElR);
      cyl( 0.02, 0.044, -0.22, 0.022, 0.022, 0.08, cA[0], cA[1], cA[2], 0, 2.0, mElR);
      part( 0.02,-0.040, -0.05, 0.034, 0.095, 0.052, 0.13, 0.14, 0.16, 0, 0.6, mElR);
    } else if (wId === 'c4') {
      part(-0.08, 0.00, -0.10, 0.16, 0.09, 0.12, 0.68, 0.56, 0.24, 0, 0.35);
      part(-0.08, 0.05, -0.10, 0.08, 0.02, 0.07, 0.15, 0.18, 0.16, 0, 0.8);
      const blink = Math.floor(time * 3) % 2 === 0;
      sph(-0.05, 0.058, -0.12, 0, 0, 0, 0.024, 0.024, 0.024, blink ? 1 : 0.25, 0.08, 0.08, 1, 1, 0.25);
    } else if (wId === 'he' || wId === 'flash' || wId === 'smoke' || wId === 'molotov') {
      if (wId === 'molotov') {
        // Glass amber Molotov bottle + burning cloth wick + flickering 3D flame!
        cyl(-0.03, -0.01, -0.10, 0.064, 0.064, 0.13, 0.62, 0.28, 0.08, 0, 1.8);
        cyl(-0.03,  0.07, -0.10, 0.026, 0.026, 0.055, 0.72, 0.36, 0.10, 0, 2.0);
        part(-0.03, 0.105, -0.10, 0.022, 0.042, 0.022, 0.88, 0.84, 0.76, 0, 0.2);
        const fPop = 0.038 + Math.sin(time * 24) * 0.008;
        sph(-0.03, 0.135, -0.10, 0, time * 5, 0, fPop, fPop * 1.45, fPop, 1.0, 0.48, 0.08, 0.94, 1, 0.25);
        sph(-0.03, 0.145, -0.10, 0, -time * 6, 0, fPop * 0.55, fPop * 0.9, fPop * 0.55, 1.0, 0.92, 0.32, 0.96, 1, 0.25);
      } else {
        const gc = wId === 'he' ? [0.22, 0.36, 0.20] : (wId === 'flash' ? [0.78, 0.80, 0.84] : [0.42, 0.49, 0.44]);
        if (wId === 'he') {
          sph(-0.03, 0.00, -0.10, 0, 0, 0, 0.088, 0.115, 0.088, gc[0], gc[1], gc[2], 1, 0, 0.75);
        } else {
          cyl(-0.03, 0.00, -0.10, 0.068, 0.068, 0.12, gc[0], gc[1], gc[2], 0, 1.1);
        }
        part(-0.03, 0.072, -0.10, 0.034, 0.028, 0.034, 0.78, 0.68, 0.26, 0, 1.4);
      }
    } else {
      const isDeagle = wId === 'deagle';
      const sc = scBody(isDeagle ? [0.80, 0.83, 0.88] : [0.16, 0.17, 0.20]);
      const cF = scDark([0.13, 0.14, 0.17]);
      const cA = scAcc([0.28, 0.30, 0.34]);
      part(0, 0.012, -0.11, isDeagle ? 0.044 : 0.036, 0.026, isDeagle ? 0.26 : 0.20, cF[0], cF[1], cF[2], 0, 1.05);
      part(0, 0.038, -0.11 + slideKick, isDeagle ? 0.048 : 0.038, isDeagle ? 0.042 : 0.032, isDeagle ? 0.27 : 0.21, sc[0], sc[1], sc[2], 0, scSpec(isDeagle ? 2.45 : 1.65));
      if (isDeagle) part(0, 0.061, -0.14 + slideKick * 0.2, 0.030, 0.010, 0.18, cA[0], cA[1], cA[2], 0, 2.2); // Deagle vented top rib!
      // 3-dot luminous tritium night sights!
      part(-0.012, 0.062, -0.02 + slideKick, 0.007, 0.007, 0.007, 0.2, 1.0, 0.38, 1);
      part( 0.012, 0.062, -0.02 + slideKick, 0.007, 0.007, 0.007, 0.2, 1.0, 0.38, 1);
      part( 0.000, 0.062, -0.21 + slideKick, 0.008, 0.008, 0.008, 0.2, 1.0, 0.38, 1);
      if (isSil) cyl(0, 0.032, -0.31, 0.032, 0.032, 0.19, 0.11, 0.12, 0.15, 0, 1.6);
      part(0, -0.014, -0.09, 0.016, 0.022, 0.052, 0.12, 0.13, 0.15, 0, 1.2); // Trigger guard
      partRot(0, -0.045, -0.035, -0.16, 0, 0, 0.036, 0.102, 0.054, 0.12, 0.13, 0.15, 0, 0.65);
      if (p.reloading) part(0, -0.06 + magDropY, -0.04 + magDropZ, 0.028, 0.09, 0.042, 0.26, 0.27, 0.30, 0, 1.3);
    }

    // 🔢 Engraved 3D StatTrak™ Orange LED Module mounted on the side of firearms!
    if (wDef && !wDef.melee && !wDef.grenade && wId !== 'c4') {
      const stParent = (wId === 'elites') ? mElR : curMat;
      const stCount = (typeof META_PROG !== 'undefined') ? META_PROG.getWeaponKills(wId) : 0;
      part(-0.032, 0.044, -0.15, 0.012, 0.024, 0.056, 0.08, 0.09, 0.11, 0, 1.6, stParent);
      const stGlow = 0.85 + Math.sin(time * 4.5) * 0.12;
      const litDigits = Math.min(4, Math.max(1, String(stCount).length));
      for (let di = 0; di < 4; di++) {
        const active = di >= (4 - litDigits);
        part(-0.039, 0.044, -0.134 - di * 0.011, 0.003, 0.012, 0.007, active ? 1.0 * stGlow : 0.25, active ? 0.46 * stGlow : 0.10, 0.04, 1, 0.85, stParent);
      }
    }

    // Multi-layered Starburst First-Person Muzzle Flash (parented cleanly to muzzle!)
    if (p.muzzleTimer > 0 && !isSil) {
      const isLeftEl = (wId === 'elites' && ((p.ammo.elites || 0) % 2 === 1));
      const mfParent = (wId === 'elites') ? (isLeftEl ? mElL : mElR) : curMat;
      const fz = (wId === 'ak47' || wId === 'm4a1' || wId === 'awp' || wId === 'scout' || wId === 'galil' || wId === 'famas' || wId === 'aug' || wId === 'sg552' || wId === 'm3' || wId === 'xm1014' || wId === 'm249') ? -0.63 : -0.33;
      const fx = (wId === 'elites') ? (isLeftEl ? -0.42 : 0.02) : 0;
      sph(fx, 0.03, fz, 0, 0, 0, 0.13, 0.13, 0.13, 1.0, 0.96, 0.78, 0.95, 1, 0.25, mfParent);
      drawLocal(this.cubeBuf, this.cubeCount, fx, 0.03, fz, 0, 0, time * 35,        0.22, 0.05, 0.04, 1.0, 0.86, 0.34, 0.9,  1, 0.15, mfParent);
      drawLocal(this.cubeBuf, this.cubeCount, fx, 0.03, fz, 0, 0, time * 35 + 1.57, 0.22, 0.05, 0.04, 1.0, 0.72, 0.22, 0.88, 1, 0.15, mfParent);
      drawLocal(this.cubeBuf, this.cubeCount, fx, 0.03, fz, 0, 0, time * 35 + 0.78, 0.18, 0.05, 0.04, 1.0, 0.58, 0.16, 0.75, 1, 0.15, mfParent);
    }
    gl.depthRange(0.0, 1.0);
  }
}

/* ============================================================================
   8. PATHFINDING (Dijkstra over Dust2 Waypoint Graph)
============================================================================ */
function findNearestWP(x, y, z, map) {
  let best = 0, bestD = 1e9;
  for (let i = 0; i < map.wpList.length; i++) {
    const w = map.wpList[i];
    const d = Math.hypot(w.x - x, (w.y - y) * 2.2, w.z - z);
    if (d < bestD) { bestD = d; best = i; }
  }
  return best;
}

function findPath(startId, goalId, map) {
  if (startId === goalId) return [goalId];
  const n = map.wpList.length;
  const dist = new Float32Array(n).fill(1e9);
  const prev = new Int16Array(n).fill(-1);
  const vis = new Uint8Array(n);
  dist[startId] = 0;

  for (let iter = 0; iter < n; iter++) {
    let u = -1, bd = 1e9;
    for (let i = 0; i < n; i++) {
      if (!vis[i] && dist[i] < bd) { bd = dist[i]; u = i; }
    }
    if (u === -1 || u === goalId) break;
    vis[u] = 1;
    const edges = map.adj[u];
    for (let i = 0; i < edges.length; i++) {
      const e = edges[i];
      const nd = dist[u] + e.cost;
      if (nd < dist[e.to]) { dist[e.to] = nd; prev[e.to] = u; }
    }
  }
  if (prev[goalId] === -1) return [goalId];
  const path = [];
  for (let cur = goalId; cur !== -1; cur = prev[cur]) path.push(cur);
  path.reverse();
  if (path.length > 1) path.shift();
  return path;
}

/* ============================================================================
   9. GAME STATE & ENTITIES (6 CS:Source Game Modes Controller)
============================================================================ */
const BOT_NAMES_CT = ['Bot Reed', 'Bot Stone', 'Bot Maverick', 'Bot Viper', 'Bot Hawk'];
const BOT_NAMES_T  = ['Bot Ivan', 'Bot Boris', 'Bot Viktor', 'Bot Dimitri', 'Bot Yuri'];

const DIFF_CFG = {
  easy:   { reaction: 0.62, accuracy: 0.090, aimSpeed: 3.2, burst: 0.42 },
  normal: { reaction: 0.35, accuracy: 0.048, aimSpeed: 5.8, burst: 0.72 },
  hard:   { reaction: 0.19, accuracy: 0.024, aimSpeed: 9.2, burst: 0.90 },
  expert: { reaction: 0.11, accuracy: 0.013, aimSpeed: 13.5, burst: 0.96 },
};

const MODE_LABELS = {
  '5v5':      '5v5 Classique',
  '2v2':      '2v2 Wingman',
  '1v1_inf':  '1v1 Duel Aim',
  'dm':       'Deathmatch FFA (30 Kills)',
  'gungame':  'Gun Game FFA (15 Niv.)',
  'zombie':   'Zombie Infection (ZM)',
  // Legacy aliases kept for console compatibility
  '5v5_inf':  '5v5 Casual $∞',
  'awp_only': 'AWP Duel',
  'pistol':   'Pistols Only',
  'scoutz':   'ScoutzKnivez',
  'prophunt': 'Cache-Cache (Prop Hunt)',
};

const ARENA_1V1_SPAWNS = [
  // Mid Duel
  { ct: { x: -0.6, y: 0.0, z: -18.5, yaw: Math.PI }, t: { x: 0.0, y: 1.5, z: 14.5, yaw: 0 } },
  // Long A Duel
  { ct: { x: 28.0, y: 0.0, z: -14.0, yaw: Math.PI }, t: { x: 28.5, y: 0.0, z: 9.0, yaw: 0 } },
  // B Site vs Tunnels Duel
  { ct: { x: -24.0, y: 0.5, z: -32.0, yaw: Math.PI }, t: { x: -29.0, y: 1.5, z: -7.5, yaw: 0 } },
  // Catwalk vs A Site Duel
  { ct: { x: 26.5, y: 3.0, z: -31.5, yaw: -Math.PI * 0.55 }, t: { x: 11.0, y: 3.0, z: -13.0, yaw: 0.25 } },
];

const game = {
  map: null,
  renderer: null,
  started: false,
  paused: false,
  buyOpen: false,
  consoleOpen: false,
  radioMenuKey: null, // null | 'Z' | 'X' | 'C'
  scoreboardOpen: false,
  pointerLocked: false,
  softAimMode: false,

  playerTeam: 'CT',
  playerName: 'Vous',
  mapId: 'de_dust2',
  gameMode: '5v5', // '5v5' | '5v5_inf' | '2v2' | '1v1_inf' | 'awp_only' | 'dm' | 'gungame' | 'scoutz'
  muted: false,
  savedVol: 0.7,
  bossMode: false,
  weaponSkin: 'default',
  agentSkin: 'random',
  resolvedAgentSkin: pickRandomAgentSkin(),
  knifeStyle: 'classic',
  showcaseWeapon: 'agent',
  voiceAnnouncer: true,
  soundVis: true,
  thirdPerson: false,
  forgeOpen: false,
  specFreeCam: false,
  specCasterMode: false,
  freeCamDrag: false,
  freeCam: { x: 0, y: 7, z: 0, yaw: 0, pitch: -0.25 },
  specXray: true,
  specTrails: true,
  svGrenadeTraj: false,
  mutators: { infMoney: false, awpOnly: false, pistolOnly: false, hsOnly: false, lowGrav: false, vampire: false, turbo: false, noBots: false },
  zombieOutbreakTimer: 0,
  zombieOutbreakDone: false,
  halftimeDone: false,
  halftimePending: false,
  mapVoteOpen: false,
  mapVotes: {},
  myMapVote: null,
  killerCardTimer: 0,
  eloToastTimer: 0,
  killFlashAlpha: 0,
  fovKick: 0,
  matchStats: { kills: 0, deaths: 0, hs: 0, wb: 0, mvps: 0, plants: 0, defuses: 0 },
  arsenalRule: 'classic', // 'classic' (CT/T authentic) | 'all'
  unlimitedMoney: false,
  joinTeamPref: 'AUTO',
  difficulty: 'normal',
  winRounds: 8,
  sensitivity: 1.0,
  fov: 78,
  gravity: 22.0,
  godMode: false,
  timeScale: 1.0,

  round: 1,
  scoreCT: 0,
  scoreT: 0,
  lossStreakCT: 0,
  lossStreakT: 0,
  phase: 'MENU', // MENU, FREEZE, LIVE, ROUND_END, MATCH_END
  phaseTimer: 0,
  buyTimer: 20,

  players: [],
  me: null,
  spectateIdx: 0,
  lastBuySet: [], // for F2 Rebuy
  buyCat: 4,      // active CS:S buy category (1-6)

  // C4 Bomb state
  bomb: {
    state: 'CARRIED', // CARRIED, DROPPED, PLANTED, DEFUSED, EXPLODED
    x: 0, y: 0, z: 0,
    site: '',
    timer: 35,
    beepAcc: 0,
    defuser: null,
    planterId: -1,
  },

  // World Dynamic Objects & Effects
  droppedWeapons: [], // { id, wId, ammo, reserve, x, y, z, vx, vy, vz, yaw }
  nextDropId: 1,
  sprays: [],         // { x, y, z, nx, ny, nz, type, owner }
  sprayType: 'target',
  sprayCooldown: 0,

  tracers: [],
  particles: [],
  decals: [],
  shells: [],
  dustMotes: [],
  grenades: [],
  nadeTrails: [],
  smokes: [],
  fires: [],
  pings: [],
  replayBuf: [],
  killcam: null,
  lastKillMeta: null,
  achToastTimer: 0,
  soundPings: [],
  tStrat: 'SPLIT_A',
  ctCalledSite: null,

  // Input & UI Polish state
  keys: {},
  mouseDown: false,
  mouseRightDown: false,
  jumpThrowToast: 0,
  chatOpen: false,
  chColor: '#3cff4a',
  chSize: 8,
  chGap: 4,
  chThick: 2,
  chDot: false,
  chDynamic: true,
  showNetGraph: true,
  gfxQuality: 'high', // 'ultra' | 'high' | 'perf' (high = optimal for school PCs!)
  postFx: { enabled: true, bloom: true, rays: true, cinematic: true },
  dynRes: true,
  renderScaleFixed: 0,
  fpsSmooth: 60,
  frameMs: 16.6,
  lastTime: 0,
  simTime: 0,
  hitmarkerTimer: 0,
  hitmarkerHS: false,
  flashAlpha: 0,
  damageAlpha: 0,
  dmgDirTimer: 0,
  dmgFromX: 0,
  dmgFromZ: 0,
  streakTimer: 0,
  bannerTimer: 0,
};

function loadMap(mapId, reuseExisting = false) {
  const valid = MAP_CATALOG.some(m => m.id === mapId) ? mapId : 'de_dust2';
  game.mapId = valid;
  if (!reuseExisting || !game.map) {
    game.map = buildMapById(valid);
    if (game.renderer) {
      game.renderer.buildStaticMapBuffers(game.map);
      game.renderer.shadowFrame = 0;
    }
  }
  const dispName = (valid === 'custom_forge' && game.map && game.map.name) ? game.map.name : valid;
  game.dustMotes = [];
  const b = game.map.bounds;
  for (let i = 0; i < 32; i++) {
    game.dustMotes.push({ x: rand(b.xMin + 2, b.xMax - 2), y: rand(1.4, 7.2), z: rand(b.zMin + 2, b.zMax - 2), ph: rand(0, 6.28) });
  }
  buildRadarBackground(game.map);
  document.querySelectorAll('#mapSelectGroup .map-card').forEach(c => c.classList.toggle('active', c.dataset.map === valid));
  const mb = document.getElementById('menuMapBadge');
  if (mb) mb.textContent = `MAP : ${dispName.toUpperCase()}`;
  const pl = document.getElementById('pauseMapLabel');
  if (pl) pl.textContent = `${dispName} • ${GAME_VERSION} Ultimate HD`;
  const ps = document.getElementById('pauseMapSelect');
  if (ps) ps.value = valid;
  const sbBtn = document.getElementById('startMatchBtn');
  if (sbBtn) sbBtn.textContent = `Lancer ${MODE_LABELS[game.gameMode] || game.gameMode} sur ${dispName}`;
  const sbTitle = document.querySelector('#scoreboardModal .vgui-title');
  if (sbTitle) sbTitle.textContent = `${dispName} — Tableau des Scores`;
  if (typeof currentTab !== 'undefined' && currentTab === 'solo') {
    const pt = document.getElementById('menuPanelTitle');
    if (pt) pt.textContent = `Nouvelle Partie — ${dispName}`;
  }
}

function toggleMute(force) {
  const next = (force !== undefined) ? force : !game.muted;
  game.muted = next;
  if (next) {
    if (SFX.volume > 0) game.savedVol = SFX.volume;
    SFX.setVolume(0);
  } else {
    SFX.setVolume(game.savedVol || 0.7);
  }
  const mb = document.getElementById('muteBadge');
  if (mb) mb.style.display = next ? 'block' : 'none';
  const btnM = document.getElementById('menuMuteBtn');
  if (btnM) btnM.textContent = next ? '🔇 Son : MUET [M]' : '🔊 Son : ON [M]';
  const btnP = document.getElementById('pauseMuteBtn');
  if (btnP) btnP.textContent = next ? '🔊 Réactiver [M]' : '🔇 Muet [M]';
}

const ORIG_DOC_TITLE = `BilIbA — CS:Source, Fall Guys 3D, Turbo Tacot 3D & Bouée Prout 3D (${GAME_VERSION})`;
function lockFullscreenKeyboard() {
  try {
    if (navigator.keyboard && typeof navigator.keyboard.lock === 'function') {
      navigator.keyboard.lock(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyZ', 'KeyQ', 'KeyR', 'KeyT', 'KeyN', 'ControlLeft', 'ControlRight', 'Escape']).catch(() => {});
    }
  } catch (_) {}
}
function unlockFullscreenKeyboard() {
  try {
    if (navigator.keyboard && typeof navigator.keyboard.unlock === 'function') {
      navigator.keyboard.unlock();
    }
  } catch (_) {}
}
document.addEventListener('fullscreenchange', () => {
  if (document.fullscreenElement) {
    lockFullscreenKeyboard();
    if (game.started && !game.paused && !game.buyOpen && !game.chatOpen && !game.consoleOpen && !game.mapVoteOpen && !game.bossMode) {
      setTimeout(() => requestLock(), 60);
    }
  } else {
    unlockFullscreenKeyboard();
  }
});
function toggleFullscreen() {
  try {
    if (!document.fullscreenElement) {
      const p = document.documentElement.requestFullscreen();
      if (p && typeof p.then === 'function') p.then(() => lockFullscreenKeyboard()).catch(() => {});
    } else {
      unlockFullscreenKeyboard();
      document.exitFullscreen();
    }
  } catch (_) {}
}

const TAUNTS = ['🔥 EZ CLAP !', '🎯 NICE SHOT !', '⚡ CLUTCH OR KICK !', '👑 TOP FRAGGER !', '🤝 GG WP !', '😎 TOO FAST !'];
let tauntIdx = 0, lastTauntTime = 0;
function sendQuickTaunt() {
  if (!game.started || !game.me) return;
  const now = performance.now();
  if (now - lastTauntTime < 2200) return;
  lastTauntTime = now;
  const msg = TAUNTS[tauntIdx++ % TAUNTS.length];
  SFX.playRadioChime();
  if (NET.role === 'CLIENT') NET.sendEvent({ type: 'CHAT', text: msg });
  else addRadio(`💬 ${game.me.name}: ${msg}`);
}

function toggleBossMode(force) {
  const next = (force !== undefined) ? force : !game.bossMode;
  if (next === game.bossMode) return;
  game.bossMode = next;
  const ov = document.getElementById('bossOverlay');
  if (ov) ov.classList.toggle('open', next);
  if (next) {
    game._wasMutedBeforeBoss = game.muted;
    toggleMute(true);
    if (document.pointerLockElement) document.exitPointerLock();
    if (game.started && NET.role === 'SOLO' && !game.paused) togglePause(true);
    document.title = 'ENT Lycée — Fiche de révision Maths & NSI';
  } else {
    document.title = (window.HUB_LOCK && window.HUB_LOCK.isUnlocked()) ? ORIG_DOC_TITLE : 'Portail Sécurisé — Authentification';
    if (!game._wasMutedBeforeBoss) toggleMute(false);
  }
}

function isRespawnMode() {
  return game.gameMode === 'dm' || game.gameMode === 'gungame';
}
function isFFA() {
  return game.gameMode === 'dm' || game.gameMode === 'gungame';
}
function isAwpRule() {
  return game.gameMode === 'awp_only' || !!(game.mutators && game.mutators.awpOnly && game.gameMode !== 'gungame' && game.gameMode !== 'zombie');
}
function isPistolRule() {
  return game.gameMode === 'pistol' || !!(game.mutators && game.mutators.pistolOnly && game.gameMode !== 'gungame' && game.gameMode !== 'zombie');
}
function isBombMode() {
  return game.gameMode === '5v5' || game.gameMode === '5v5_inf' || game.gameMode === '2v2' || game.gameMode === '1v1_inf' || game.gameMode === 'pistol';
}

/* --- End-of-Match CS:Source Map Vote (1..6) + Match Podium & Awards --- */
function showMatchPodium() {
  const el = document.getElementById('matchPodium');
  if (!el || !game.players || game.players.length === 0) return;
  const byKills = [...game.players].sort((a, b) => b.kills - a.kills || a.deaths - b.deaths);
  const byMvp   = [...game.players].sort((a, b) => b.mvps - a.mvps || b.kills - a.kills);
  const byKd    = [...game.players].sort((a, b) => (b.kills / Math.max(1, b.deaths)) - (a.kills / Math.max(1, a.deaths)));
  const top1 = byKills[0], mvp1 = byMvp[0], kd1 = byKd[0];
  el.innerHTML = `
    <div style="font-size:11px;font-weight:900;color:#e8c252;letter-spacing:0.08em;text-transform:uppercase;margin-bottom:5px;">🏆 Podium &amp; Trophées du Match</div>
    <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;font-size:11px;">
      <div class="stat-tile"><div style="color:#ffd95a;font-weight:900;">🥇 TOP FRAGGER</div><div style="color:#fff;font-weight:800;margin-top:2px;">${top1.name}</div><div style="color:#9ecbff;">${top1.kills} K / ${top1.deaths} D</div></div>
      <div class="stat-tile"><div style="color:#84e67e;font-weight:900;">★ MVP MATCH</div><div style="color:#fff;font-weight:800;margin-top:2px;">${mvp1.name}</div><div style="color:#ffd95a;">★${mvp1.mvps} MVP</div></div>
      <div class="stat-tile"><div style="color:#ff9e70;font-weight:900;">🎯 MEILLEUR K/D</div><div style="color:#fff;font-weight:800;margin-top:2px;">${kd1.name}</div><div style="color:#b8d8ff;">${(kd1.kills / Math.max(1, kd1.deaths)).toFixed(2)}</div></div>
    </div>
  `;
  el.style.display = 'block';
}
function closeMatchPodium() {
  const el = document.getElementById('matchPodium');
  if (el) el.style.display = 'none';
}
function openMapVote(fromNet = false) {
  game.mapVoteOpen = true;
  game.mapVotes = {};
  game.myMapVote = null;
  if (NET.role === 'HOST' && !fromNet) {
    NET.broadcastEvent({ type: 'OPEN_VOTE' });
  }
  showMatchPodium();
  renderMapVote();
  const el = document.getElementById('mapVoteOverlay');
  if (el) el.classList.add('open');
}
function closeMapVote() {
  game.mapVoteOpen = false;
  const el = document.getElementById('mapVoteOverlay');
  if (el) el.classList.remove('open');
}
function castMapVote(voterKey, mapId) {
  if (!game.mapVoteOpen || !MAP_CATALOG.some(m => m.id === mapId)) return;
  if (voterKey === 'ME') {
    game.myMapVote = mapId;
    SFX.playUIClick();
    if (NET.role === 'CLIENT') {
      NET.sendEvent({ type: 'MAP_VOTE', mapId });
      renderMapVote();
      return;
    }
    game.mapVotes['HOST'] = mapId;
  } else {
    game.mapVotes[voterKey] = mapId;
  }
  if (NET.role === 'HOST') NET.broadcastEvent({ type: 'VOTE_STATE', votes: game.mapVotes });
  renderMapVote();
}
function renderMapVote() {
  const list = document.getElementById('mapVoteList');
  if (!list) return;
  const counts = {};
  for (const mId of Object.values(game.mapVotes)) counts[mId] = (counts[mId] || 0) + 1;
  list.innerHTML = MAP_CATALOG.map((m, idx) => {
    const cnt = counts[m.id] || 0;
    const isMine = (game.myMapVote === m.id);
    return `<button class="mv-btn ${isMine ? 'voted' : ''}" data-map="${m.id}">
      <span><strong style="color:#e8c252;">[${idx + 1}]</strong> ${m.name} <small style="color:#9aa896;">(${m.tag})</small></span>
      <span class="mv-cnt">${cnt} vote${cnt > 1 ? 's' : ''}</span>
    </button>`;
  }).join('');
  list.querySelectorAll('.mv-btn').forEach(b => {
    b.onclick = () => castMapVote('ME', b.dataset.map);
  });
}
function pickWinningVoteMap() {
  const counts = {};
  for (const mId of Object.values(game.mapVotes)) counts[mId] = (counts[mId] || 0) + 1;
  let best = game.mapId, bestC = 0;
  for (const [mId, c] of Object.entries(counts)) {
    if (c > bestC) { bestC = c; best = mId; }
  }
  return best;
}

function createPlayerEntity(id, name, team, isPlayer, isRemote = false, peerCid = null) {
  let assignedSkin;
  if (isPlayer) {
    assignedSkin = (game.agentSkin && game.agentSkin !== 'random' && AGENT_SKINS[game.agentSkin])
      ? game.agentSkin
      : pickRandomAgentSkin();
    game.resolvedAgentSkin = assignedSkin;
  } else {
    assignedSkin = pickRandomAgentSkin();
  }
  return {
    id, name, team, isPlayer, isRemote, peerCid,
    agentSkin: assignedSkin,
    alive: true, hp: 100, armor: 0, helmet: false, defuseKit: false, isZombie: false,
    money: game.unlimitedMoney ? 99999 : 800, kills: 0, deaths: 0, mvps: 0,
    ggLevel: 0, respawnTimer: 0, spawnProt: 0,
    roundKills: 0, dmgDealt: {}, dmgHits: {},
    ping: isPlayer ? 1 : (isRemote ? 2 : randInt(16, 48)),

    x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0,
    yaw: 0, pitch: 0, height: 1.82, onGround: true, crouching: false,
    stepAcc: 0,
    netTx: 0, netTy: 0, netTz: 0, netYaw: 0, netPitch: 0,
    remoteUsingE: false,

    // Inventory
    primary: null,
    secondary: team === 'CT' ? 'usp' : 'glock',
    grenades: [],
    hasC4: false,
    weapon: team === 'CT' ? 'usp' : 'glock',
    prevWeapon: 'knife',
    silenced: false,
    burstMode: false, // Glock 3-round burst
    ammo: {},
    reserve: {},

    fireCooldown: 0,
    reloading: false,
    reloadTimer: 0,
    reloadProgress: 0,
    recoilKick: 0,
    spreadAcc: 0,
    sprayShot: 0,
    sprayResetTimer: 0,
    punchPitch: 0,
    punchYaw: 0,
    eyeH: 1.62,
    scopeLevel: 0,
    muzzleTimer: 0,
    knifeSwing: 0,
    knifeHeavy: false,
    landDip: 0,
    equipTimer: 0,
    inspectTimer: 0,
    swayX: 0,
    swayY: 0,
    strafeRoll: 0,
    hitFlash: 0,
    deathTime: 0,
    blindTimer: 0,
    nadePin: null,
    lastJumpTime: 0,

    // Plant / Defuse action
    actionProgress: 0,
    actionType: null,

    // Bot AI state
    ai: {
      path: [],
      goalWP: -1,
      role: 'HOLD',
      targetId: -1,
      seenTimer: 0,
      strafeDir: 1,
      strafeTimer: 0,
      repathTimer: 0,
      lastSpottedEnemy: 0,
      orderTimer: 0,
    }
  };
}

function giveWeapon(p, wId, switchNow = false) {
  const w = WEAPONS[wId];
  if (!w) return;
  if (w.slot === 1) p.primary = wId;
  else if (w.slot === 2) p.secondary = wId;
  else if (w.slot === 4) {
    if (p.grenades.length < 3 && !p.grenades.includes(wId)) p.grenades.push(wId);
  }
  p.ammo[wId] = w.mag;
  p.reserve[wId] = w.res;
  if (switchNow) switchWeapon(p, wId);
}

function equipGunGameWeapon(p) {
  const lvl = clamp(p.ggLevel, 0, GUN_GAME_LADDER.length - 1);
  const wId = GUN_GAME_LADDER[lvl];
  p.primary = null;
  p.secondary = null;
  p.grenades = [];
  if (wId === 'knife') {
    p.weapon = 'knife';
    p.scopeLevel = 0;
  } else {
    giveWeapon(p, wId, true);
  }
}

function switchWeapon(p, wId) {
  if (!wId || !WEAPONS[wId]) return;
  if (wId === 'c4' && !p.hasC4) return;
  if (WEAPONS[wId].slot === 1 && p.primary !== wId) return;
  if (WEAPONS[wId].slot === 2 && p.secondary !== wId) return;
  if (WEAPONS[wId].slot === 4 && !p.grenades.includes(wId)) return;
  if (p.weapon !== wId) p.prevWeapon = p.weapon;
  p.weapon = wId;
  p.reloading = false;
  p.reloadTimer = 0;
  p.scopeLevel = 0;
  p.nadePin = null;
  p.equipTimer = 0.28;
  p.inspectTimer = 0;
  p.sprayShot = 0;
  p.fireCooldown = Math.max(p.fireCooldown, wId === 'knife' ? 0.16 : 0.20);
  if (p.isPlayer && wId === 'knife') SFX.playKnifeDraw(game.knifeStyle || 'classic');
  if (NET.role === 'CLIENT' && p.isPlayer) {
    NET.sendEvent({ type: 'SWITCH_WPN', weapon: wId });
  }
}

function pickRandomRespawnPoint(p) {
  // Choose a map waypoint furthest from living enemies for fair FFA / Zombie spawns
  let bestWp = game.map.wpList[randInt(0, game.map.wpList.length - 1)];
  let bestScore = -1;
  for (let tries = 0; tries < 10; tries++) {
    const wp = game.map.wpList[randInt(0, game.map.wpList.length - 1)];
    let minEnemyD = 999;
    for (const o of game.players) {
      if (!o.alive || o.id === p.id) continue;
      if (!isFFA() && o.team === p.team) continue;
      const d = dist2D(wp.x, wp.z, o.x, o.z);
      if (d < minEnemyD) minEnemyD = d;
    }
    if (minEnemyD > bestScore) { bestScore = minEnemyD; bestWp = wp; }
  }
  return { x: bestWp.x, y: bestWp.y, z: bestWp.z, yaw: rand(0, Math.PI * 2) };
}

function respawnPlayer(p) {
  const sp = pickRandomRespawnPoint(p);
  p.alive = true;
  p.hp = 100;
  p.armor = 100;
  p.helmet = !isPistolRule();
  p.spawnProt = 1.8;
  p.x = sp.x; p.y = sp.y; p.z = sp.z;
  p.netTx = sp.x; p.netTy = sp.y; p.netTz = sp.z;
  p.vx = p.vy = p.vz = 0;
  p.yaw = sp.yaw; p.pitch = 0; p.netYaw = sp.yaw; p.netPitch = 0;
  p.crouching = false; p.height = 1.82; p.onGround = true;
  p.reloading = false; p.reloadTimer = 0; p.scopeLevel = 0;
  p.fireCooldown = 0.25; p.hitFlash = 0; p.blindTimer = 0;
  p.respawnTimer = 0;
  if (game.gameMode === 'gungame') {
    equipGunGameWeapon(p);
  } else if (isAwpRule()) {
    p.primary = null; p.secondary = null; p.grenades = [];
    giveWeapon(p, 'awp', true);
  } else if (isPistolRule()) {
    p.primary = null; p.grenades = [];
    const pWpn = p.secondary || (p.isPlayer || p.isRemote ? 'deagle' : (Math.random() < 0.55 ? 'deagle' : (p.team === 'CT' ? 'usp' : 'glock')));
    giveWeapon(p, pWpn, true);
  } else {
    if (!p.primary) {
      const defaults = p.team === 'CT' ? ['m4a1', 'famas', 'aug', 'awp', 'mp5'] : ['ak47', 'galil', 'sg552', 'awp', 'p90'];
      giveWeapon(p, p.isPlayer || p.isRemote ? (p.team === 'CT' ? 'm4a1' : 'ak47') : defaults[randInt(0, defaults.length - 1)], true);
    } else {
      giveWeapon(p, p.primary, true);
    }
    if (!p.secondary) giveWeapon(p, p.team === 'CT' ? 'usp' : 'glock', false);
  }
  if (!p.isPlayer && !p.isRemote) {
    setBotGoal(p, randInt(0, game.map.wpList.length - 1));
  }
}

function computeLobbyTeams() {
  const is1v1 = (game.gameMode === '1v1_inf');
  const is2v2 = (game.gameMode === '2v2');
  const myName = (game.playerName || 'Vous').trim() || 'Vous';
  const myAct = (typeof ACCOUNTS !== 'undefined') ? ACCOUNTS.getActive() : null;
  const hostEntry = { cid: 'HOST', name: myName, team: game.playerTeam, isHost: true, elo: myAct ? myAct.elo : null };
  const list = [hostEntry];
  let ctCount = hostEntry.team === 'CT' ? 1 : 0;
  let tCount  = hostEntry.team === 'T'  ? 1 : 0;

  if (NET.role === 'HOST') {
    for (const peer of NET.peers.values()) {
      if (!peer.connected) continue;
      let team = peer.teamPref;
      if (is1v1 && list.length === 1) {
        team = hostEntry.team === 'CT' ? 'T' : 'CT';
      } else if (is2v2 && list.length === 1 && team !== 'CT' && team !== 'T') {
        // Wingman 2v2: put your friend on YOUR team automatically so you play co-op vs 2 bots!
        team = hostEntry.team;
      } else if (team !== 'CT' && team !== 'T') {
        team = ctCount <= tCount ? 'CT' : 'T';
      }
      const cap = is2v2 ? 2 : 5;
      if (team === 'CT' && ctCount >= cap) team = 'T';
      if (team === 'T'  && tCount  >= cap) team = 'CT';
      if (team === 'CT') ctCount++; else tCount++;
      peer.assignedTeam = team;
      list.push({ cid: peer.cid, name: peer.name, team, isHost: false, peer, elo: (peer.profile && !peer.profile.isGuest) ? peer.profile.elo : null });
    }
  }
  return list;
}

function resetMatchStats() {
  game.matchStats = { kills: 0, deaths: 0, hs: 0, wb: 0, mvps: 0, plants: 0, defuses: 0 };
}

function finalizeMatchRanked(winnerTeam, winnerId, scoreLabel) {
  let myWon = false;
  if (winnerId != null && game.me) myWon = (game.me.id === winnerId);
  else if (winnerTeam && game.me) myWon = (game.me.team === winnerTeam);
  ACCOUNTS.recordMatch(myWon, scoreLabel);
  if (NET.role === 'HOST') {
    NET.broadcastEvent({ type: 'MATCH_RESULT', winnerTeam, winnerId, scoreLabel });
  }
}

function initMatch() {
  closeMapVote();
  closeMatchPodium();
  resetMatchStats();
  game.unlimitedMoney = (game.gameMode === '5v5_inf' || game.gameMode === '1v1_inf' || game.gameMode === 'dm' || !!(game.mutators && game.mutators.infMoney));
  game.gravity = (game.gameMode === 'scoutz' || (game.mutators && game.mutators.lowGrav)) ? 8.4 : 22.0;
  const is1v1 = (game.gameMode === '1v1_inf');
  const is2v2 = (game.gameMode === '2v2');
  const isHost = (NET.role === 'HOST');
  const humans = computeLobbyTeams();
  const ctHumans = humans.filter(h => h.team === 'CT');
  const tHumans  = humans.filter(h => h.team === 'T');

  game.players = [];
  let id = 0;

  // Smart "Sans Bots": works in FFA / Zombie with any 2+ friends, and in team modes whenever both sides have >= 1 human!
  const noBots = !!(game.mutators && game.mutators.noBots && humans.length >= 2 && (isFFA() || game.gameMode === 'zombie' || (ctHumans.length > 0 && tHumans.length > 0)));
  const targetCT = noBots ? ctHumans.length : (is1v1 ? Math.max(1, ctHumans.length) : (is2v2 ? Math.max(2, ctHumans.length) : Math.max(5, ctHumans.length)));
  const targetT  = noBots ? tHumans.length  : (is1v1 ? Math.max(1, tHumans.length)  : (is2v2 ? Math.max(2, tHumans.length)  : Math.max(5, tHumans.length)));

  for (let i = 0; i < targetCT; i++) {
    const h = ctHumans[i];
    if (h) {
      const p = createPlayerEntity(id++, h.name, 'CT', h.isHost, !h.isHost, h.isHost ? null : h.cid);
      game.players.push(p);
      if (h.isHost) game.me = p;
      else if (h.peer) h.peer.playerId = p.id;
    } else {
      game.players.push(createPlayerEntity(id++, BOT_NAMES_CT[i % 5], 'CT', false, false, null));
    }
  }
  for (let i = 0; i < targetT; i++) {
    const h = tHumans[i];
    if (h) {
      const p = createPlayerEntity(id++, h.name, 'T', h.isHost, !h.isHost, h.isHost ? null : h.cid);
      game.players.push(p);
      if (h.isHost) game.me = p;
      else if (h.peer) h.peer.playerId = p.id;
    } else {
      game.players.push(createPlayerEntity(id++, BOT_NAMES_T[i % 5], 'T', false, false, null));
    }
  }

  game.round = 1;
  game.scoreCT = 0;
  game.scoreT = 0;
  game.lossStreakCT = 0;
  game.lossStreakT = 0;
  game.halftimeDone = false;
  game.halftimePending = false;
  game.sprays = [];
  game.started = true;

  if (isHost) {
    const roster = game.players.map(p => ({ id: p.id, name: p.name, team: p.team }));
    for (const peer of NET.peers.values()) {
      if (!peer.connected || peer.playerId == null) continue;
      const rp = game.players[peer.playerId];
      NET.sendEventTo(peer.cid, {
        type: 'MATCH_INIT',
        clientId: rp.id,
        clientTeam: rp.team,
        winRounds: game.winRounds,
        difficulty: game.difficulty,
        gameMode: game.gameMode,
        mapId: game.mapId,
        customMapData: game.mapId === 'custom_forge' ? FORGE.getCompactBlueprint() : null,
        arsenalRule: game.arsenalRule,
        unlimitedMoney: game.unlimitedMoney,
        gravity: game.gravity,
        mutators: { ...game.mutators },
        roster
      });
    }
  }
  startRound();
}

function infectPlayer(victim, attacker = null, isAlpha = false) {
  if (!victim || !victim.alive || victim.isZombie) return;
  victim.team = 'T';
  victim.isZombie = true;
  victim.hp = isAlpha ? 550 : 320;
  victim.armor = 0; victim.helmet = false; victim.hasC4 = false;
  victim.primary = null; victim.secondary = null; victim.grenades = [];
  victim.weapon = 'knife';
  victim.scopeLevel = 0; victim.reloading = false;
  if (victim.isPlayer) game.playerTeam = 'T';
  SFX.playZombieRoar();
  if (NET.role === 'HOST') NET.broadcastEvent({ type: 'SFX', kind: 'zombie' });
  if (attacker && attacker.id !== victim.id) {
    attacker.kills++; attacker.roundKills++;
    if (attacker.isPlayer) { game.matchStats.kills++; SFX.playKillConfirm(false); }
    addKillfeed(attacker, victim, 'zombie', false, false, false);
    addRadio(`☣ ${victim.name} a été INFECTÉ par ${attacker.name} !`);
  } else if (isAlpha) {
    addRadio(`☣ ${victim.name} est le ZOMBIE ALPHA (550 HP) ! Fuyez !`);
  }
  if (victim.isPlayer) {
    showBanner('☣ VOUS ÊTES UN ZOMBIE !', 'Infectez tous les Humains au couteau !', 3.4, true);
  }
  checkRoundWinConditions();
}

function startRound() {
  const is1v1 = (game.gameMode === '1v1_inf');
  const isDM = (game.gameMode === 'dm');
  const isGG = (game.gameMode === 'gungame');
  const isScoutz = (game.gameMode === 'scoutz');
  const isAwpOnly = isAwpRule();
  const isZombie = (game.gameMode === 'zombie');
  const isPropHunt = (game.gameMode === 'prophunt');
  const isPistol = isPistolRule();
  game.zombieOutbreakTimer = isZombie ? 6.0 : 0;
  game.zombieOutbreakDone = false;

  let didHalftime = false;
  if (game.halftimePending) {
    game.halftimePending = false;
    game.halftimeDone = true;
    didHalftime = true;
    const tmpS = game.scoreCT; game.scoreCT = game.scoreT; game.scoreT = tmpS;
    game.lossStreakCT = 0; game.lossStreakT = 0;
    game.playerTeam = game.playerTeam === 'CT' ? 'T' : 'CT';
    for (const pl of game.players) {
      pl.team = pl.team === 'CT' ? 'T' : 'CT';
      pl.money = game.unlimitedMoney ? 99999 : 800;
      pl.primary = null;
      pl.grenades = [];
      pl.armor = 0; pl.helmet = false; pl.defuseKit = false;
    }
    if (NET.role === 'HOST') {
      NET.broadcastEvent({ type: 'TEAM_SWAP', teams: game.players.map(pl => pl.team) });
    }
  }

  game.phase = (isDM || isGG) ? 'LIVE' : 'FREEZE';
  game.phaseTimer = (isDM || isGG) ? 300.0 : ((is1v1 || isAwpOnly) ? 2.4 : 4.0);
  game.buyTimer = (isDM || game.unlimitedMoney) ? 999.0 : 25.0;
  game.timeScale = 1.0;
  game.specFreeCam = false;
  game.specCasterMode = false;
  game.freeCamDrag = false;
  for (const pl of game.players) pl.specCaster = false;
  game.tracers = [];
  game.particles = [];
  game.decals = [];
  game.shells = [];
  game.grenades = [];
  game.nadeTrails = [];
  game.smokes = [];
  game.fires = [];
  game.pings = [];
  game.replayBuf = [];
  game.lastKillMeta = null;
  stopKillcamReplay();
  game.droppedWeapons = [];
  game.soundPings = [];
  game.ctCalledSite = null;
  game.flashAlpha = 0;
  game.damageAlpha = 0;
  game.dmgDirTimer = 0;

  const strats = ['RUSH_B', 'SPLIT_A', 'LONG_A', 'MID_TO_B'];
  game.tStrat = strats[randInt(0, strats.length - 1)];

  game.bomb = { state: isBombMode() ? 'CARRIED' : 'NONE', x: 0, y: 0, z: 0, site: '', timer: 35, beepAcc: 0, defuser: null, planterId: -1 };

  const tPlayers = game.players.filter(p => p.team === 'T');
  const humanTs = tPlayers.filter(p => p.isPlayer || p.isRemote);
  const carrier = isBombMode() && tPlayers.length > 0
    ? ((humanTs.length > 0 && (is1v1 || Math.random() < 0.72))
      ? humanTs[randInt(0, humanTs.length - 1)]
      : tPlayers[randInt(0, tPlayers.length - 1)])
    : null;

  const arenas = (game.map && game.map.arenaSpawns) || ARENA_1V1_SPAWNS;
  const arena = arenas[(game.round - 1) % arenas.length];
  let ctIdx = 0, tIdx = 0;

  if (isZombie) {
    // Everyone begins as a Human (CT) until the Zombie Alpha outbreak!
    game.playerTeam = 'CT';
    for (const pl of game.players) { pl.team = 'CT'; pl.isZombie = false; }
  }
  for (const p of game.players) {
    let sp;
    if (isDM || isGG || isZombie) {
      sp = pickRandomRespawnPoint(p);
    } else if (is1v1 && game.players.length <= 2) {
      sp = p.team === 'CT' ? arena.ct : arena.t;
    } else {
      sp = p.team === 'CT' ? game.map.spawns.CT[ctIdx++ % 5] : game.map.spawns.T[tIdx++ % 5];
    }

    const wasAlive = p.alive && game.round > 1 && !didHalftime;
    p.alive = true;
    p.isZombie = false;
    p.hp = 100;
    p.roundKills = 0;
    p.roundHS = 0;
    p.propType = (p.id + game.round) % 4;
    p.propLocked = false;
    p.propLockYaw = 0;
    p.dmgDealt = {};
    p.dmgHits = {};
    p.respawnTimer = 0;
    p.spawnProt = (isDM || isGG) ? 2.0 : 0;
    if (game.unlimitedMoney) p.money = 99999;
    p.x = sp.x; p.y = sp.y; p.z = sp.z;
    p.netTx = sp.x; p.netTy = sp.y; p.netTz = sp.z;
    p.vx = p.vy = p.vz = 0;
    p.yaw = sp.yaw; p.pitch = 0; p.netYaw = sp.yaw; p.netPitch = 0;
    p.crouching = false; p.height = 1.82; p.onGround = true;
    p.reloading = false; p.reloadTimer = 0; p.scopeLevel = 0;
    p.fireCooldown = 0; p.muzzleTimer = 0; p.hitFlash = 0; p.blindTimer = 0;
    p.actionProgress = 0; p.actionType = null; p.remoteUsingE = false;
    p.hasC4 = (p === carrier);

    if (isGG) {
      p.armor = 100; p.helmet = true; p.defuseKit = false;
      equipGunGameWeapon(p);
    } else if (isPropHunt) {
      p.primary = null; p.secondary = null; p.grenades = [];
      p.defuseKit = false;
      if (p.team === 'T') {
        p.hp = 90; p.armor = 0; p.helmet = false;
        giveWeapon(p, 'knife', true);
      } else {
        p.hp = 100; p.armor = 100; p.helmet = true;
        p.secondary = 'usp'; giveWeapon(p, 'usp', false);
        giveWeapon(p, 'mp5', true);
      }
    } else if (isZombie) {
      p.armor = 100; p.helmet = true; p.defuseKit = false;
      p.secondary = 'deagle'; giveWeapon(p, 'deagle', false);
      const zmW = ['p90', 'xm1014', 'm4a1', 'm249', 'ak47'][p.id % 5];
      giveWeapon(p, zmW, true);
      p.reserve[zmW] = Math.max(240, (p.reserve[zmW] || 120) * 2);
    } else if (isAwpOnly || isScoutz) {
      p.primary = null; p.secondary = null; p.grenades = [];
      p.armor = 100; p.helmet = true; p.defuseKit = (isBombMode() && p.team === 'CT');
      giveWeapon(p, isAwpOnly ? 'awp' : 'scout', true);
    } else if (isPistol) {
      p.primary = null;
      p.secondary = p.team === 'CT' ? 'usp' : 'glock';
      p.grenades = [];
      p.money = game.unlimitedMoney ? 99999 : Math.max(p.money, 1000);
      p.armor = 100; p.helmet = false; p.defuseKit = (isBombMode() && p.team === 'CT');
      giveWeapon(p, isDM ? 'deagle' : p.secondary, true);
    } else if (isDM) {
      p.armor = 100; p.helmet = true; p.defuseKit = false;
      p.secondary = p.team === 'CT' ? 'usp' : 'glock';
      giveWeapon(p, p.secondary, false);
      const dmDefaults = p.team === 'CT' ? ['m4a1', 'famas', 'aug', 'awp', 'mp5'] : ['ak47', 'galil', 'sg552', 'awp', 'p90'];
      const startW = (p.isPlayer || p.isRemote) ? (p.team === 'CT' ? 'm4a1' : 'ak47') : dmDefaults[randInt(0, dmDefaults.length - 1)];
      giveWeapon(p, startW, true);
    } else if (!wasAlive || game.round === 1) {
      p.primary = null;
      p.secondary = p.team === 'CT' ? 'usp' : 'glock';
      p.grenades = [];
      p.armor = game.unlimitedMoney ? 100 : 0;
      p.helmet = game.unlimitedMoney;
      p.defuseKit = game.unlimitedMoney && p.team === 'CT';
      giveWeapon(p, p.secondary, true);
    } else {
      if (p.primary) giveWeapon(p, p.primary, true);
      else giveWeapon(p, p.secondary, true);
      if (game.unlimitedMoney) { p.armor = 100; p.helmet = true; }
    }
    if (p.hasC4) { p.ammo.c4 = 1; p.reserve.c4 = 0; }

    if (!p.isPlayer && !p.isRemote && !isGG && !isScoutz && !isAwpOnly && !isDM && !isZombie && !isPropHunt) botBuy(p);
  }

  assignBotRoundPlans();
  game.spectateIdx = game.me.id;
  if (NET.role === 'HOST') {
    NET.broadcastEvent({
      type: 'ROUND_START',
      round: game.round,
      scoreCT: game.scoreCT,
      scoreT: game.scoreT,
      phase: game.phase,
      freezeTime: game.phaseTimer,
      buyTimer: game.buyTimer,
      gravity: game.gravity,
      zombieOutbreakTimer: game.zombieOutbreakTimer || 0,
      players: game.players.map(p => ({
        id: p.id, team: p.team, x: p.x, y: p.y, z: p.z, yaw: p.yaw,
        money: p.money, armor: p.armor, helmet: p.helmet, defuseKit: p.defuseKit,
        hasC4: p.hasC4, primary: p.primary, secondary: p.secondary, weapon: p.weapon,
        ggLevel: p.ggLevel, propType: p.propType || 0, propLocked: !!p.propLocked,
        grenades: p.grenades.slice(), ammo: { ...p.ammo }, reserve: { ...p.reserve }
      }))
    });
  }

  const modeTag = MODE_LABELS[game.gameMode] || game.gameMode;
  const ruleTag = isAwpOnly ? ' • AWP ONLY' : (isPistol ? ' • PISTOLS ONLY' : '');
  if (isGG) {
    addRadio(`GUN GAME FFA — Chacun pour soi ! 15 paliers d'armes jusqu'au Couteau d'Or !`);
    showBanner('GUN GAME FFA', 'Chacun pour soi • 1 kill = arme suivante !', 3.4);
  } else if (isDM) {
    addRadio(`DEATHMATCH FFA (${game.mapId}${ruleTag}) — Chacun pour soi ! Premier à 30 kills gagne !`);
    showBanner(`DEATHMATCH FFA — ${game.mapId.toUpperCase()}`, `Chacun pour soi • Premier à 30 kills${ruleTag}${!isAwpOnly ? ' • [B] Armes' : ''}`, 3.4);
  } else if (isScoutz) {
    addRadio(`SCOUTZKNIVEZ — Faible gravité activée ! Sautez et snipez en plein vol !`);
    showBanner(`SCOUTZKNIVEZ — ROUND ${game.round}`, 'Faible gravité • Scout + Couteau uniquement', 3.0);
  } else if (isPropHunt) {
    addRadio(`📦 CACHE-CACHE (PROP HUNT) — Les T sont déguisés en objets ([F] changer, [E] figer). Les CT traquent !`);
    showBanner(`📦 CACHE-CACHE — ROUND ${game.round}`, game.playerTeam === 'T' ? 'Tu es un OBJET ! [F] Changer d\'objet • [E] Figer • Cache-toi !' : 'Traque les objets cachés ! Attention : tirer dans le vide coûte 4 HP !', 4.0);
  } else if (isZombie) {
    addRadio(`☣ ZOMBIE INFECTION — Dispersez-vous ! Le Zombie Alpha apparaît dans 6 secondes !`);
    showBanner(`☣ ZOMBIE INFECTION — ROUND ${game.round}`, 'Trouvez une cachette ! Infection dans 6s...', 3.6);
  } else if (isAwpOnly) {
    addRadio(`${modeTag} [AWP ONLY] — One-shot AWP + Couteau uniquement !`);
    showBanner(`${modeTag.toUpperCase()} — ROUND ${game.round}`, 'AWP + Couteau uniquement !', 2.8);
  } else if (isPistol) {
    addRadio(`${modeTag} [PISTOLS] — Round ${game.round} ! [B] Deagle / Elites / USP / Glock`);
    showBanner(`${modeTag.toUpperCase()} — ROUND ${game.round}`, 'Pistolets & Grenades uniquement !', 2.8);
  } else if (didHalftime) {
    addRadio(`🔄 MI-TEMPS ! Changement de camp — Vous jouez maintenant ${game.playerTeam} ($800) !`);
    showBanner('MI-TEMPS — CHANGEMENT DE CAMP', `Vous passez du côté ${game.playerTeam === 'CT' ? 'ANTI-TERRORISTES' : 'TERRORISTES'} !`, 3.6);
  } else {
    addRadio(`Round ${game.round} (${modeTag}) — [B] Menu • [F1] Autobuy • [F2] Rebuy`);
    showBanner(`ROUND ${game.round}`, game.unlimitedMoney ? `${modeTag} — [B] Menu d'achat • [F1] Autobuy` : `Freeze Time — [B] Acheter • [F1] Autobuy • [F2] Rebuy`, 3.0);
  }
  updateHUD(true);
}

function botBuy(p) {
  if (isAwpRule()) return;
  if (isPistolRule()) {
    if (p.money >= 650 && Math.random() < 0.55) {
      if (!game.unlimitedMoney) p.money -= 650;
      giveWeapon(p, 'deagle', true);
    } else if (p.team === 'T' && p.money >= 800 && Math.random() < 0.35) {
      if (!game.unlimitedMoney) p.money -= 800;
      giveWeapon(p, 'elites', true);
    }
    return;
  }
  if (p.money >= 1000 && !p.helmet && game.round > 1) {
    if (!game.unlimitedMoney) p.money -= 1000;
    p.armor = 100; p.helmet = true;
  } else if (p.money >= 650 && p.armor < 50 && game.round === 1) {
    if (!game.unlimitedMoney) p.money -= 650;
    p.armor = 100;
  }
  if (p.team === 'CT' && !p.defuseKit && p.money >= 2200 && Math.random() < 0.55) {
    if (!game.unlimitedMoney) p.money -= 200;
    p.defuseKit = true;
  }
  if (!p.primary) {
    const spend = (c, wId) => { if (!game.unlimitedMoney) p.money -= c; giveWeapon(p, wId, true); };
    if (p.money >= 4750 && Math.random() < 0.22) spend(4750, 'awp');
    else if (p.money >= 3500 && Math.random() < 0.25) spend(3500, p.team === 'CT' ? 'aug' : 'sg552');
    else if (p.team === 'T' && p.money >= 2500) spend(2500, 'ak47');
    else if (p.team === 'CT' && p.money >= 3100) spend(3100, 'm4a1');
    else if (p.money >= 3000 && Math.random() < 0.18) spend(3000, 'xm1014');
    else if (p.money >= 2350 && Math.random() < 0.32) spend(2350, 'p90');
    else if (p.team === 'CT' && p.money >= 2250) spend(2250, 'famas');
    else if (p.team === 'T' && p.money >= 2000) spend(2000, Math.random() < 0.22 ? 'scout' : 'galil');
    else if (p.money >= 1700 && Math.random() < 0.35) spend(1700, Math.random() < 0.5 ? 'ump45' : 'm3');
    else if (p.money >= 1500) spend(1500, 'mp5');
    else if (p.money >= 800 && p.team === 'T' && Math.random() < 0.25) spend(800, 'elites');
    else if (p.money >= 650 && Math.random() < 0.45) spend(650, 'deagle');
  } else {
    switchWeapon(p, p.primary);
  }
  if (p.money >= 900 && p.grenades.length === 0 && Math.random() < 0.55) {
    const g = ['he', 'flash', 'smoke'][randInt(0, 2)];
    if (!game.unlimitedMoney) p.money -= WEAPONS[g].cost;
    giveWeapon(p, g, false);
  }
}

function assignBotRoundPlans() {
  if (isRespawnMode() || game.gameMode === 'scoutz' || game.gameMode === 'awp_only' || game.gameMode === 'zombie') {
    for (const p of game.players) {
      if (p.isPlayer || p.isRemote) continue;
      p.ai.targetId = -1; p.ai.seenTimer = 0; p.ai.path = [];
      p.ai.role = 'ROAM';
      setBotGoal(p, randInt(0, game.map.wpList.length - 1));
    }
    return;
  }
  const m = game.map;
  const ctWPs = m.ctHoldWPs || [0];
  const atkA = m.tAttackA || [m.siteAWP];
  const atkB = m.tAttackB || [m.siteBWP];
  let ci = 0, ti = 0;
  for (const p of game.players) {
    if (p.isPlayer || p.isRemote) continue;
    p.ai.targetId = -1;
    p.ai.seenTimer = 0;
    p.ai.path = [];
    if (p.team === 'CT') {
      p.ai.role = 'HOLD';
      setBotGoal(p, ctWPs[ci++ % ctWPs.length]);
    } else {
      const goB = (game.tStrat === 'RUSH_B' || game.tStrat === 'MID_TO_B');
      let goal = goB ? atkB[ti % atkB.length] : atkA[ti % atkA.length];
      if (p.hasC4) goal = goB ? m.siteBWP : m.siteAWP;
      p.ai.role = 'ATTACK';
      setBotGoal(p, goal);
      ti++;
    }
  }
}

function setBotGoal(p, goalWP) {
  const cur = findNearestWP(p.x, p.y, p.z, game.map);
  p.ai.goalWP = goalWP;
  p.ai.path = findPath(cur, goalWP, game.map);
}

function issueRadioCommand(sender, item) {
  if (!sender || !item) return;
  const zone = getCallout(sender.x, sender.y, sender.z);
  addRadio(`📻 ${sender.name} (${zone}): "${item.text}" — ${item.fr}`);
  SFX.playRadioChime();
  if (NET.role === 'CLIENT') {
    NET.sendEvent({ type: 'RADIO_CMD', text: item.text, fr: item.fr, cmd: item.cmd, x: sender.x, y: sender.y, z: sender.z });
    return;
  }
  applyBotRadioOrder(sender, item.cmd);
}

function applyBotRadioOrder(sender, cmd) {
  if (!cmd) return;
  const m = game.map;
  const senderWP = findNearestWP(sender.x, sender.y, sender.z, m);
  for (const bot of game.players) {
    if (bot.isPlayer || bot.isRemote || !bot.alive || bot.team !== sender.team) continue;
    if (cmd === 'FOLLOW' || cmd === 'BACKUP') {
      setBotGoal(bot, senderWP);
      bot.ai.orderTimer = 10;
    } else if (cmd === 'GO_A') {
      setBotGoal(bot, m.siteAWP);
      bot.ai.orderTimer = 14;
    } else if (cmd === 'GO_B') {
      setBotGoal(bot, m.siteBWP);
      bot.ai.orderTimer = 14;
    } else if (cmd === 'HOLD') {
      bot.ai.path = [];
      bot.ai.orderTimer = 12;
    } else if (cmd === 'PUSH') {
      setBotGoal(bot, Math.random() < 0.5 ? m.siteAWP : m.siteBWP);
      bot.ai.orderTimer = 10;
    } else if (cmd === 'FALLBACK') {
      setBotGoal(bot, sender.team === 'CT' ? m.ctHoldWPs[0] : 0);
      bot.ai.orderTimer = 10;
    }
  }
}

/* ============================================================================
   10. COMBAT, SHOOTING, GRENADES & C4 OBJECTIVES
============================================================================ */
function getEyePos(p) {
  const h = (p.eyeH != null) ? p.eyeH : (p.crouching ? 1.05 : 1.62);
  return { x: p.x, y: p.y + h - (p.landDip || 0) * 0.45, z: p.z };
}

function spawnShellCasing(p) {
  const eye = getEyePos(p);
  const rx = Math.cos(p.yaw), rz = Math.sin(p.yaw);
  const fx = Math.sin(p.yaw), fz = -Math.cos(p.yaw);
  game.shells.push({
    x: eye.x + rx * 0.25 + fx * 0.35,
    y: eye.y - 0.14,
    z: eye.z + rz * 0.25 + fz * 0.35,
    vx: rx * rand(1.6, 2.8) + p.vx * 0.4,
    vy: rand(1.4, 2.6),
    vz: rz * rand(1.6, 2.8) + p.vz * 0.4,
    rot: Math.random() * 6,
    life: 1.4
  });
  if (game.shells.length > 56) game.shells.shift();
}

function showStreakToast(count) {
  const names = { 2: 'DOUBLE KILL!', 3: 'TRIPLE KILL!', 4: 'QUADRA KILL!', 5: 'ACE!!' };
  const label = names[Math.min(count, 5)];
  if (!label) return;
  const el = document.getElementById('streakToast');
  el.textContent = label;
  el.style.opacity = '1';
  game.streakTimer = 2.0;
  SFX.playStreak(count);
}

function dropCurrentWeapon(p, forcePrimary = false) {
  if (!p || !p.alive || isRespawnMode() || game.gameMode === 'scoutz' || game.gameMode === 'awp_only') return;
  const eye = getEyePos(p);
  const fx = Math.sin(p.yaw), fz = -Math.cos(p.yaw);

  // Drop C4 if holding C4 (and not forcePrimary)
  if (!forcePrimary && p.weapon === 'c4' && p.hasC4 && game.bomb.state === 'CARRIED') {
    p.hasC4 = false;
    game.bomb.state = 'DROPPED';
    game.bomb.x = p.x + fx * 1.1;
    game.bomb.y = p.y + 0.08;
    game.bomb.z = p.z + fz * 1.1;
    switchWeapon(p, p.primary || p.secondary || 'knife');
    addRadio(`${p.name} a lâché la bombe C4.`);
    return;
  }

  const wId = forcePrimary ? p.primary : (WEAPONS[p.weapon] && WEAPONS[p.weapon].slot === 1 ? p.weapon : null);
  if (!wId) return;

  if (NET.role === 'CLIENT' && p.isPlayer) {
    NET.sendEvent({ type: 'DROP_WPN' });
    return;
  }

  const drop = {
    id: game.nextDropId++,
    wId,
    ammo: p.ammo[wId] ?? WEAPONS[wId].mag,
    reserve: p.reserve[wId] ?? WEAPONS[wId].res,
    x: p.x + fx * 0.7,
    y: eye.y - 0.35,
    z: p.z + fz * 0.7,
    vx: fx * 5.2 + p.vx * 0.3,
    vy: 2.2,
    vz: fz * 5.2 + p.vz * 0.3,
    yaw: p.yaw,
  };
  game.droppedWeapons.push(drop);
  if (game.droppedWeapons.length > 18) game.droppedWeapons.shift();
  p.primary = null;
  if (p.weapon === wId) switchWeapon(p, p.secondary || 'knife');
  if (p.isPlayer) SFX.playPickup();
}

function tryPickupDroppedWeapon(p, manualSwap = false) {
  if (!p || !p.alive || isRespawnMode() || game.gameMode === 'scoutz' || game.gameMode === 'awp_only') return false;
  let bestIdx = -1, bestD = manualSwap ? 2.6 : 1.35;
  for (let i = 0; i < game.droppedWeapons.length; i++) {
    const dw = game.droppedWeapons[i];
    const wDef = WEAPONS[dw.wId];
    if (!wDef) continue;
    if (!manualSwap && wDef.slot === 2 && p.secondary) continue;
    if (!manualSwap && wDef.slot === 1 && p.primary) continue;
    const d = dist3D(p.x, p.y + 0.5, p.z, dw.x, dw.y, dw.z);
    if (d < bestD) { bestD = d; bestIdx = i; }
  }
  if (bestIdx === -1) return false;

  const dw = game.droppedWeapons[bestIdx];
  const wDef = WEAPONS[dw.wId];
  const isSec = !!(wDef && wDef.slot === 2);
  if (!isSec && manualSwap && p.primary) {
    dropCurrentWeapon(p, true);
  }
  game.droppedWeapons.splice(bestIdx, 1);
  if (isSec) p.secondary = dw.wId;
  else p.primary = dw.wId;
  p.ammo[dw.wId] = dw.ammo;
  p.reserve[dw.wId] = dw.reserve;
  switchWeapon(p, dw.wId);
  if (p.isPlayer) {
    SFX.playPickup();
    addRadio(`Arme ramassée : ${wDef.short || wDef.name}`, true);
  }
  return true;
}

function updateDroppedWeapons(dt) {
  for (let i = 0; i < game.droppedWeapons.length; i++) {
    const dw = game.droppedWeapons[i];
    dw.vy -= 18 * dt;
    const nx = dw.x + dw.vx * dt;
    const nz = dw.z + dw.vz * dt;
    if (collidesHorizontal(nx, dw.y, dw.z, 0.22, 0.22, game.map)) dw.vx *= -0.4;
    else dw.x = nx;
    if (collidesHorizontal(dw.x, dw.y, nz, 0.22, 0.22, game.map)) dw.vz *= -0.4;
    else dw.z = nz;
    dw.y += dw.vy * dt;
    const fy = game.map.getFloorY(dw.x, dw.z, dw.y + 0.3);
    if (dw.y < fy + 0.09) {
      dw.y = fy + 0.09;
      dw.vy = 0;
      dw.vx *= 0.72;
      dw.vz *= 0.72;
    }
  }
  // Auto-pickup when walking over a dropped primary with empty primary slot
  for (const p of game.players) {
    if (p.alive && !p.primary) tryPickupDroppedWeapon(p, false);
  }
}

function raycastWorldWithNormal(ox, oy, oz, dx, dy, dz, maxT, map) {
  let best = maxT, norm = [0, 1, 0];
  for (let i = 0; i < map.boxes.length; i++) {
    const b = map.boxes[i];
    if (!b.solid) continue;
    const t = rayAABB(ox, oy, oz, dx, dy, dz, b.x1, b.y1, b.z1, b.x2, b.y2, b.z2, best);
    if (t >= 0 && t < best) {
      best = t;
      const hx = ox + dx * t, hy = oy + dy * t, hz = oz + dz * t;
      const eps = 0.03;
      if (Math.abs(hx - b.x1) < eps) norm = [-1, 0, 0];
      else if (Math.abs(hx - b.x2) < eps) norm = [1, 0, 0];
      else if (Math.abs(hz - b.z1) < eps) norm = [0, 0, -1];
      else if (Math.abs(hz - b.z2) < eps) norm = [0, 0, 1];
      else if (Math.abs(hy - b.y2) < eps) norm = [0, 1, 0];
      else norm = [0, -1, 0];
    }
  }
  return { dist: best, norm };
}

function applySprayLogo(p) {
  if (!p || !p.alive || game.sprayCooldown > 0) return;
  const eye = getEyePos(p);
  const cp = Math.cos(p.pitch), sp = Math.sin(p.pitch);
  const dx = Math.sin(p.yaw) * cp, dy = sp, dz = -Math.cos(p.yaw) * cp;
  const hit = raycastWorldWithNormal(eye.x, eye.y, eye.z, dx, dy, dz, 4.6, game.map);
  if (hit.dist >= 4.55) {
    addRadio('Approchez-vous d\'un mur ou du sol pour appliquer votre Tag [V] !', true);
    return;
  }
  const sx = eye.x + dx * hit.dist + hit.norm[0] * 0.025;
  const sy = eye.y + dy * hit.dist + hit.norm[1] * 0.025;
  const sz = eye.z + dz * hit.dist + hit.norm[2] * 0.025;
  const sprayObj = { x: sx, y: sy, z: sz, nx: hit.norm[0], ny: hit.norm[1], nz: hit.norm[2], type: game.sprayType, owner: p.name };
  if (game.sprayType === 'custom' && game.renderer) game.renderer.refreshCustomSpray(p.name);
  game.sprayCooldown = 2.0;
  SFX.playSpray();
  if (NET.role === 'CLIENT') {
    NET.sendEvent({ type: 'SPRAY', spray: sprayObj });
  } else {
    game.sprays.push(sprayObj);
    if (game.sprays.length > 16) game.sprays.shift();
    if (NET.role === 'HOST') NET.broadcastEvent({ type: 'SPRAY', spray: sprayObj });
  }
}

// Authentic Learnable CS:Source Spray Patterns [yawKick, pitchKick] per consecutive shot!
const SPRAY_PATTERNS = {
  ak47:   [[0.000,0.011],[0.002,0.015],[-0.002,0.018],[0.003,0.020],[0.005,0.017],[0.011,0.011],[0.014,0.006],[0.012,0.003],[-0.012,0.004],[-0.018,0.003],[-0.019,0.002],[-0.015,0.002],[-0.008,0.003],[0.011,0.004],[0.016,0.003],[0.014,0.002]],
  m4a1:   [[0.000,0.008],[0.001,0.011],[-0.001,0.013],[0.002,0.014],[0.004,0.012],[0.008,0.008],[0.009,0.005],[-0.008,0.004],[-0.012,0.003],[-0.011,0.002],[0.008,0.003],[0.011,0.002]],
  famas:  [[0.000,0.008],[-0.002,0.011],[0.002,0.013],[0.006,0.010],[0.008,0.006],[-0.009,0.004],[-0.010,0.003],[0.008,0.003]],
  galil:  [[0.000,0.009],[0.002,0.013],[0.003,0.015],[0.007,0.012],[0.010,0.007],[-0.011,0.005],[-0.014,0.003],[0.010,0.003]],
  mp5:    [[0.000,0.005],[0.001,0.007],[-0.002,0.008],[0.004,0.006],[-0.005,0.004],[0.005,0.003],[-0.004,0.003]],
  p90:    [[0.000,0.005],[0.002,0.007],[0.003,0.007],[-0.004,0.006],[-0.006,0.004],[0.006,0.003],[0.007,0.002],[-0.007,0.002]],
  ump45:  [[0.000,0.007],[0.002,0.010],[-0.003,0.011],[0.006,0.008],[-0.007,0.005],[0.006,0.003]],
  aug:    [[0.000,0.008],[0.001,0.011],[0.002,0.012],[0.005,0.009],[-0.007,0.006],[-0.009,0.003],[0.008,0.003]],
  sg552:  [[0.000,0.009],[0.003,0.013],[0.005,0.014],[0.007,0.012],[-0.010,0.007],[-0.012,0.004],[0.009,0.003]],
  m249:   [[0.000,0.010],[0.004,0.014],[-0.005,0.015],[0.008,0.010],[-0.010,0.007],[0.011,0.005],[-0.011,0.004]],
};

function fireWeapon(p, heavyMelee = false) {
  const w = WEAPONS[p.weapon];
  if (!w || p.fireCooldown > 0 || p.reloading) return;

  if (w.grenade) {
    throwGrenade(p, p.weapon);
    return;
  }
  if (p.weapon === 'c4') return;

  p.inspectTimer = 0;

  // Melee Knife (Left-Click fast slash OR Right-Click heavy stab / backstab!)
  if (w.melee) {
    p.fireCooldown = heavyMelee ? 0.85 : (60 / w.rpm);
    p.knifeSwing = heavyMelee ? 0.30 : 0.20;
    p.knifeHeavy = heavyMelee;
    if (p.isPlayer) SFX.playKnife(heavyMelee);
    const eye = getEyePos(p);
    const cp = Math.cos(p.pitch), sp = Math.sin(p.pitch);
    const dx = Math.sin(p.yaw) * cp, dy = sp, dz = -Math.cos(p.yaw) * cp;
    if (NET.role === 'CLIENT' && p.isPlayer) {
      NET.sendEvent({ type: 'SHOOT', ox: eye.x, oy: eye.y, oz: eye.z, dx, dy, dz, weapon: 'knife', melee: true, heavy: heavyMelee });
      return;
    }
    checkBulletHit(p, eye.x, eye.y, eye.z, dx, dy, dz, heavyMelee ? 2.45 : 2.30, w, heavyMelee);
    return;
  }

  if ((p.ammo[p.weapon] || 0) <= 0) {
    if (p.isPlayer) SFX.playEmptyClick();
    startReload(p);
    return;
  }

  const isSil = !!p.silenced && !!w.canSilence;
  const isBurst = !!(p.burstMode && w.canBurst);
  const burstShots = isBurst ? Math.min(3, p.ammo[p.weapon]) : 1;

  p.ammo[p.weapon] -= burstShots;
  p.fireCooldown = isBurst ? 0.42 : (60 / w.rpm);
  p.muzzleTimer = isSil ? 0.025 : 0.06;
  const recMult = isSil ? 0.78 : (isBurst ? 1.45 : 1.0);
  p.recoilKick = clamp(p.recoilKick + w.recoil * 3.8 * recMult, 0, 1.0);
  p.spreadAcc = clamp(p.spreadAcc + w.recoil * 0.9 * recMult, 0, 0.14);

  const eye = getEyePos(p);
  const camEnt = getCameraEntity();
  const soundDist = dist3D(eye.x, eye.y, eye.z, camEnt.x, camEnt.y + 1.5, camEnt.z);
  SFX.playGunshot(p.weapon, p.isPlayer ? 0 : soundDist, isSil);
  emitSoundPing('gun', eye.x, eye.z, isSil ? 18 : 58, p.id);
  if (isBurst && burstShots > 1) {
    setTimeout(() => SFX.playGunshot(p.weapon, p.isPlayer ? 0 : soundDist, isSil), 65);
    if (burstShots > 2) setTimeout(() => SFX.playGunshot(p.weapon, p.isPlayer ? 0 : soundDist, isSil), 130);
  }
  if (p.isPlayer) {
    spawnShellCasing(p);
    // Subtle barrel smoke puff drifting from muzzle
    const fxS = Math.sin(p.yaw), fzS = -Math.cos(p.yaw);
    const rxS = Math.cos(p.yaw), rzS = Math.sin(p.yaw);
    spawnParticles(eye.x + fxS * 0.65 + rxS * 0.14, eye.y - 0.11, eye.z + fzS * 0.65 + rzS * 0.14, isSil ? 1 : 2, 0.84, 0.85, 0.88, 0.75, 0.085);
    if (w.id === 'awp' || w.id === 'scout') SFX.playBoltAction();
    else if (w.id === 'm3') SFX.playPumpAction();
  }
  if (NET.role === 'HOST') {
    NET.broadcastEvent({ type: 'SFX', kind: 'gun', wId: p.weapon, sil: isSil, x: eye.x, y: eye.y, z: eye.z, shooterId: p.id }, p.peerCid);
  }

  if (!isSil) {
    game.renderer.flashPos = [eye.x, eye.y, eye.z];
    game.renderer.flashInt = w.pellets ? 3.8 : 2.6;
  }

  const moveSpd = Math.hypot(p.vx, p.vz);
  let spread = w.spread + p.spreadAcc * 0.45 + (moveSpd > 0.6 ? moveSpd * 0.0085 : 0);
  if (w.scope && p.scopeLevel > 0) {
    // Authentic CS AWP/Scout: dead-center laser accurate when stopped/counter-strafed!
    spread = (moveSpd < 0.95 && p.onGround) ? 0.00015 : (0.004 + moveSpd * 0.011);
  }
  if (!p.onGround) {
    // Classic CS:Source air accuracy on Low-Grav / ScoutzKnivez!
    const lowG = game.gravity < 12;
    spread += (w.id === 'scout' || lowG) ? (lowG ? 0.006 : 0.014) : 0.075;
  }
  if (p.crouching) spread *= 0.65;
  if (isSil) spread *= 0.85;
  if (w.augZoom && p.scopeLevel > 0) spread *= 0.55;
  if (w.scope && p.scopeLevel === 0) spread += (w.id === 'scout' && game.gravity < 12) ? 0.018 : 0.065;
  if (isBurst) spread += 0.014;
  if (!p.isPlayer && !p.isRemote) {
    const dCfg = DIFF_CFG[game.difficulty] || DIFF_CFG.normal;
    spread += dCfg.accuracy + (p.blindTimer > 0 ? 0.35 : 0);
  }

  const pellets = (w.pellets || 1) * burstShots;
  const pelletRays = [];
  for (let k = 0; k < pellets; k++) {
    const sy = (Math.random() - 0.5) * 2 * spread;
    const spOff = (Math.random() - 0.5) * 2 * spread + (isBurst ? k * 0.012 : 0);
    const yaw = p.yaw + sy;
    const pitch = clamp(p.pitch + spOff, -1.48, 1.48);
    const cp = Math.cos(pitch), sp = Math.sin(pitch);
    const dx = Math.sin(yaw) * cp, dy = sp, dz = -Math.cos(yaw) * cp;
    pelletRays.push([dx, dy, dz]);
  }

  if (p.isPlayer) {
    const pat = SPRAY_PATTERNS[w.id];
    const sIdx = p.sprayShot || 0;
    if (pat) {
      const step = pat[Math.min(sIdx, pat.length - 1)];
      const yKick = step[0] * recMult * (p.crouching ? 0.78 : 1.0);
      const pKick = step[1] * recMult * (p.crouching ? 0.80 : 1.0);
      p.pitch = clamp(p.pitch + pKick, -1.48, 1.48);
      p.yaw += yKick;
      p.punchPitch = clamp((p.punchPitch || 0) + pKick * 0.65, -0.09, 0.09);
      p.punchYaw   = clamp((p.punchYaw || 0) + yKick * 0.55, -0.07, 0.07);
    } else {
      const pKick = w.recoil * 0.42 * recMult;
      const yKick = (Math.random() - 0.5) * w.recoil * 0.25 * recMult;
      p.pitch = clamp(p.pitch + pKick, -1.48, 1.48);
      p.yaw += yKick;
      p.punchPitch = clamp((p.punchPitch || 0) + pKick * 0.8, -0.11, 0.11);
    }
    p.sprayShot = Math.min((p.sprayShot || 0) + 1, 24);
    p.sprayResetTimer = 0.34;
    game.fovKick = clamp((game.fovKick || 0) + (w.id === 'awp' ? 3.2 : (w.pellets ? 2.4 : 0.75)), 0, 4.2);
  }

  if (NET.role === 'CLIENT' && p.isPlayer) {
    for (const [dx, dy, dz] of pelletRays) {
      const wallD = raycastWorld(eye.x, eye.y, eye.z, dx, dy, dz, 110, game.map);
      game.tracers.push({
        x1: eye.x + dx * 0.6, y1: eye.y - 0.06 + dy * 0.6, z1: eye.z + dz * 0.6,
        x2: eye.x + dx * wallD, y2: eye.y + dy * wallD, z2: eye.z + dz * wallD,
        life: 0.07, maxLife: 0.07,
        col: p.team === 'CT' ? [0.95, 0.92, 0.65] : [1.0, 0.82, 0.42]
      });
    }
    NET.sendEvent({ type: 'SHOOT', ox: eye.x, oy: eye.y, oz: eye.z, rays: pelletRays, weapon: p.weapon, sil: isSil, melee: false, burst: burstShots });
  } else {
    for (const [dx, dy, dz] of pelletRays) {
      checkBulletHit(p, eye.x, eye.y, eye.z, dx, dy, dz, w.pellets ? 36 : 110, w, false);
    }
  }

  if (w.scope && p.scopeLevel > 0) p.scopeLevel = 0;

  if (p.ammo[p.weapon] === 0 && (p.reserve[p.weapon] || 0) > 0) {
    startReload(p);
  }
}

function addBulletDecal(x, y, z) {
  game.decals.push({ x, y, z });
  if (game.decals.length > 95) game.decals.shift();
}

const PENETRABLE_TEX = new Set([
  TEX_IDS.WOOD_DOOR, TEX_IDS.WOOD_CRATE, TEX_IDS.WOOD_BRIDGE,
  TEX_IDS.ICE_WALL, TEX_IDS.LEGO_YELLOW, TEX_IDS.LEGO_RED, TEX_IDS.LEGO_BLUE
]);

function raycastWorldTex(ox, oy, oz, dx, dy, dz, maxT, map) {
  let best = maxT, hitBox = null, tex = TEX_IDS.SAND_WALL;
  for (let i = 0; i < map.boxes.length; i++) {
    const b = map.boxes[i];
    if (!b.solid) continue;
    const t = rayAABB(ox, oy, oz, dx, dy, dz, b.x1, b.y1, b.z1, b.x2, b.y2, b.z2, best);
    if (t >= 0 && t < best) { best = t; hitBox = b; tex = b.tex; }
  }
  for (let i = 0; i < map.ramps.length; i++) {
    const r = map.ramps[i];
    const t = rayAABB(ox, oy, oz, dx, dy, dz, r.x1, r.yLow - 0.4, r.z1, r.x2, (r.yLow + r.yHigh) * 0.5, r.z2, best);
    if (t >= 0 && t < best) { best = t; hitBox = null; tex = r.tex; }
  }
  return { dist: best, box: hitBox, tex };
}

function spawnSurfaceImpact(x, y, z, tex) {
  if (tex === TEX_IDS.ICE_WALL || tex === TEX_IDS.SNOW_GROUND) {
    spawnParticles(x, y, z, 7, 0.78, 0.94, 1.0, 3.0, 0.085);
  } else if (tex === TEX_IDS.METAL_BLUE) {
    spawnParticles(x, y, z, 8, 1.0, 0.84, 0.34, 4.2, 0.065);
  } else if (tex === TEX_IDS.WATER_SURFACE) {
    spawnParticles(x, y, z, 8, 0.62, 0.92, 0.96, 3.2, 0.10);
  } else if (tex === TEX_IDS.WOOD_DOOR || tex === TEX_IDS.WOOD_CRATE || tex === TEX_IDS.WOOD_BRIDGE) {
    spawnParticles(x, y, z, 6, 0.62, 0.42, 0.22, 2.6, 0.085);
  } else if (tex === TEX_IDS.BRICK_WALL) {
    spawnParticles(x, y, z, 6, 0.78, 0.44, 0.30, 2.4, 0.085);
  } else if (tex >= TEX_IDS.LEGO_YELLOW && tex <= TEX_IDS.LEGO_GREEN) {
    const lc = tex === TEX_IDS.LEGO_RED ? [0.95,0.28,0.22] : (tex === TEX_IDS.LEGO_BLUE ? [0.25,0.58,0.98] : (tex === TEX_IDS.LEGO_GREEN ? [0.3,0.8,0.38] : [0.98,0.84,0.22]));
    spawnParticles(x, y, z, 7, lc[0], lc[1], lc[2], 3.1, 0.08);
  } else {
    spawnParticles(x, y, z, 5, 0.88, 0.78, 0.58, 2.2, 0.09);
  }
}

function showKillerCard(killerName, killerTeam, weaponId, killerHp, isHS, isWB, dmgDealt, hitsDealt) {
  const card = document.getElementById('killerCard');
  if (!card) return;
  const wName = (WEAPONS[weaponId] && (WEAPONS[weaponId].short || WEAPONS[weaponId].name)) || weaponId.toUpperCase();
  const col = killerTeam === 'CT' ? '#6eb8ff' : '#ffb84d';
  const tags = (isHS ? '<span class="kc-tag hs">HEADSHOT</span>' : '') + (isWB ? '<span class="kc-tag wb">WALLBANG</span>' : '');
  const dmgLine = dmgDealt > 0
    ? `Dégâts infligés à ${killerName} : <strong style="color:#84e67e;">${dmgDealt} HP</strong> en ${hitsDealt} coup${hitsDealt > 1 ? 's' : ''}`
    : `Aucun dégât infligé à ${killerName}`;
  card.innerHTML = `
    <div class="kc-top">TUÉ PAR <strong style="color:${col};">${killerName}</strong> ${tags}</div>
    <div class="kc-mid">Arme : <strong>${wName}</strong> • HP restants : <strong style="color:#ff7e7e;">${Math.max(0, Math.round(killerHp))} HP</strong></div>
    <div class="kc-bot">${dmgLine}</div>
  `;
  card.classList.add('open');
  game.killerCardTimer = 4.6;
}

function checkBulletHit(shooter, ox, oy, oz, dx, dy, dz, maxRange, w, heavyMelee = false) {
  const firstHit = raycastWorldTex(ox, oy, oz, dx, dy, dz, maxRange, game.map);
  let hitDist = firstHit.dist;
  let hitVictim = null;
  let isHeadshot = false;
  let isWallbang = false;

  const tracePlayers = (rx, ry, rz, maxD) => {
    let bestD = maxD, victim = null, hs = false;
    for (let i = 0; i < game.players.length; i++) {
      const t = game.players[i];
      if (!t.alive || t.id === shooter.id || (!isFFA() && t.team === shooter.team)) continue;
      const legH = t.crouching ? 0.52 : 0.78;
      const headY = t.y + legH + 0.85;
      const th = rayAABB(rx, ry, rz, dx, dy, dz,
        t.x - 0.21, headY - 0.20, t.z - 0.21,
        t.x + 0.21, headY + 0.22, t.z + 0.21, bestD);
      if (th >= 0 && th < bestD) { bestD = th; victim = t; hs = true; continue; }
      const bodyTop = headY - 0.20;
      const tb = rayAABB(rx, ry, rz, dx, dy, dz,
        t.x - 0.36, t.y + 0.05, t.z - 0.36,
        t.x + 0.36, bodyTop, t.z + 0.36, bestD);
      if (tb >= 0 && tb < bestD) { bestD = tb; victim = t; hs = false; }
    }
    return { dist: bestD, victim, hs };
  };

  const direct = tracePlayers(ox, oy, oz, hitDist);
  if (direct.victim) {
    hitDist = direct.dist; hitVictim = direct.victim; isHeadshot = direct.hs;
  }

  let hx = ox + dx * hitDist, hy = oy + dy * hitDist, hz = oz + dz * hitDist;

  // Authentic CS:Source Wallbang (Bullet Penetration through wood doors, crates, ice & Lego bricks!)
  if (!hitVictim && !w.melee && w.pen >= 0.68 && firstHit.box && PENETRABLE_TEX.has(firstHit.tex) && firstHit.dist < maxRange - 2) {
    const b = firstHit.box;
    let exitStep = 0;
    for (let st = 0.12; st <= 1.85; st += 0.14) {
      const px = hx + dx * st, py = hy + dy * st, pz = hz + dz * st;
      if (px < b.x1 - 0.02 || px > b.x2 + 0.02 || py < b.y1 - 0.02 || py > b.y2 + 0.02 || pz < b.z1 - 0.02 || pz > b.z2 + 0.02) {
        exitStep = st; break;
      }
    }
    if (exitStep > 0) {
      // Spawn entry impact + exit splinters and continue bullet ray!
      spawnSurfaceImpact(hx, hy, hz, firstHit.tex);
      addBulletDecal(hx - dx * 0.03, hy - dy * 0.03, hz - dz * 0.03);
      const ex = hx + dx * exitStep, ey = hy + dy * exitStep, ez = hz + dz * exitStep;
      spawnSurfaceImpact(ex, ey, ez, firstHit.tex);
      const remRange = Math.max(2, maxRange - hitDist - exitStep);
      const secondWorld = raycastWorldTex(ex, ey, ez, dx, dy, dz, remRange, game.map);
      const secondP = tracePlayers(ex, ey, ez, secondWorld.dist);
      if (secondP.victim) {
        hitVictim = secondP.victim;
        isHeadshot = secondP.hs;
        isWallbang = true;
        hitDist = hitDist + exitStep + secondP.dist;
        hx = ex + dx * secondP.dist; hy = ey + dy * secondP.dist; hz = ez + dz * secondP.dist;
      }
    }
  }

  if (!w.melee) {
    const x1 = ox + dx * 0.6, y1 = oy - 0.06 + dy * 0.6, z1 = oz + dz * 0.6;
    game.tracers.push({
      x1, y1, z1, x2: hx, y2: hy, z2: hz,
      life: 0.075, maxLife: 0.075,
      col: isWallbang ? [1.0, 0.55, 0.25] : (shooter.team === 'CT' ? [0.95, 0.92, 0.65] : [1.0, 0.82, 0.42])
    });
    if (NET.role === 'HOST') {
      NET.broadcastEvent({ type: 'TRACER', x1, y1, z1, x2: hx, y2: hy, z2: hz, team: shooter.team, hitWall: !hitVictim && hitDist < maxRange - 0.5 }, shooter.peerCid);
    }
  }

  if (hitVictim) {
    let dmg;
    if (w.melee) {
      // Classic CS:Source Knife Backstab detection!
      const vFwdX = Math.sin(hitVictim.yaw), vFwdZ = -Math.cos(hitVictim.yaw);
      const backDot = dx * vFwdX + dz * vFwdZ;
      if (heavyMelee) {
        dmg = backDot > 0.35 ? 185 : 68;
      } else {
        dmg = backDot > 0.35 ? 90 : 42;
      }
      isHeadshot = false;
    } else {
      dmg = w.dmg * (isHeadshot ? w.hs : 1.0);
      if (isWallbang) dmg *= clamp(w.pen * 0.74, 0.40, 0.74);
      if (w.pellets && hitDist > 8) dmg *= clamp(1 - (hitDist - 8) / 28, 0.28, 1);
      if (hitVictim.armor > 0 && (!isHeadshot || hitVictim.helmet)) {
        const reduced = dmg * w.pen;
        const armorDmg = Math.max(1, (dmg - reduced) * 0.5);
        hitVictim.armor = Math.max(0, Math.round(hitVictim.armor - armorDmg));
        dmg = reduced;
      }
    }
    dmg = Math.max(1, Math.round(dmg));
    const isNoScope = !!((w.id === 'awp' || w.id === 'scout') && shooter.scopeLevel === 0);
    applyDamage(hitVictim, shooter, dmg, w.id, isHeadshot, hx, hy, hz, isWallbang, isNoScope);
  } else if (hitDist < maxRange - 0.5) {
    spawnSurfaceImpact(hx, hy, hz, firstHit.tex);
    addBulletDecal(hx - dx * 0.03, hy - dy * 0.03, hz - dz * 0.03);
    // Prop Hunt anti-spray rule: CT missing into a wall loses 4 HP (down to min 5 HP)
    if (game.gameMode === 'prophunt' && shooter.team === 'CT' && !w.melee && shooter.hp > 5) {
      shooter.hp = Math.max(5, shooter.hp - 4);
      if (shooter.isPlayer) game.damageAlpha = Math.max(game.damageAlpha, 0.22);
    }
  }
}

function applyDamage(victim, attacker, dmg, weaponId, isHeadshot, hx, hy, hz, isWallbang = false, isNoScope = false) {
  if (!victim.alive) return;
  if (victim.spawnProt > 0) return;
  if (victim.isPlayer && game.godMode && NET.role === 'SOLO') return;
  // Mutator: Headshot Only (bullets must hit head; knife/C4/HE still work!)
  if (game.mutators && game.mutators.hsOnly && !isHeadshot && weaponId !== 'knife' && weaponId !== 'he' && weaponId !== 'c4' && !(attacker && attacker.isZombie)) {
    if (attacker && attacker.isPlayer) SFX.playEmptyClick();
    return;
  }
  // Zombie Infection: a Zombie slashing a Human infects them immediately!
  if (game.gameMode === 'zombie' && attacker && attacker.isZombie && !victim.isZombie) {
    infectPlayer(victim, attacker, false);
    return;
  }

  const hadHelmet = victim.helmet && victim.armor > 0;
  victim.hp -= dmg;
  victim.hitFlash = 0.14;
  spawnParticles(hx, hy, hz, isHeadshot ? 12 : 6, 0.78, 0.09, 0.09, 3.2, 0.11);
  if (isHeadshot) spawnParticles(hx, hy, hz, 8, 1.0, 0.86, 0.34, 4.4, 0.075);

  if (attacker && attacker.id !== victim.id) {
    attacker.dmgDealt[victim.id] = (attacker.dmgDealt[victim.id] || 0) + dmg;
    attacker.dmgHits[victim.id] = (attacker.dmgHits[victim.id] || 0) + 1;
  }

  if (attacker && attacker.isPlayer) {
    SFX.playHit(isHeadshot, hadHelmet);
    game.hitmarkerTimer = 0.18;
    game.hitmarkerHS = isHeadshot;
  } else if (NET.role === 'HOST' && attacker && attacker.peerCid) {
    NET.sendEventTo(attacker.peerCid, { type: 'HITMARKER', hs: isHeadshot, helm: hadHelmet });
  }

  if (victim.isPlayer) {
    game.damageAlpha = clamp(game.damageAlpha + 0.55, 0, 0.85);
    if (attacker) {
      game.dmgFromX = attacker.x; game.dmgFromZ = attacker.z;
      game.dmgDirTimer = 1.15;
    }
    SFX.playHit(false, false);
  } else if (NET.role === 'HOST' && victim.peerCid) {
    NET.sendEventTo(victim.peerCid, { type: 'HIT_CLIENT', dmg, hs: isHeadshot, ax: attacker ? attacker.x : victim.x, az: attacker ? attacker.z : victim.z });
  } else if (attacker && !victim.isPlayer && !victim.isRemote) {
    const ang = Math.atan2(attacker.x - victim.x, -(attacker.z - victim.z));
    victim.ai.targetId = attacker.id;
    victim.ai.seenTimer = Math.max(victim.ai.seenTimer, 0.25);
    if (Math.abs(normAngle(ang - victim.yaw)) > 1.2) {
      victim.yaw = ang;
    }
  }

  if (victim.hp <= 0) {
    // Drop primary weapon in tactical Bomb modes
    if (isBombMode() && victim.primary) {
      dropCurrentWeapon(victim, true);
    }

    victim.hp = 0;
    victim.alive = false;
    victim.deathTime = game.simTime;
    victim.deaths++;
    victim.scopeLevel = 0;
    victim.actionType = null;
    victim.actionProgress = 0;

    if (victim.hasC4 && game.bomb.state === 'CARRIED') {
      victim.hasC4 = false;
      game.bomb.state = 'DROPPED';
      game.bomb.x = victim.x;
      game.bomb.y = victim.y + 0.08;
      game.bomb.z = victim.z;
      addRadio(`La bombe C4 est tombée à ${getCallout(victim.x, victim.y, victim.z)} !`);
    }

    if (attacker && attacker.id !== victim.id) {
      attacker.kills++;
      attacker.roundKills++;
      if (isHeadshot) attacker.roundHS = (attacker.roundHS || 0) + 1;
      if (game.mutators && game.mutators.vampire && attacker.alive) {
        attacker.hp = Math.min(attacker.isZombie ? 550 : 125, attacker.hp + 25);
      }
      if (attacker.isPlayer) {
        game.matchStats.kills++;
        if (isHeadshot) {
          game.matchStats.hs++;
          if (window.ARCADE_HUB && window.ARCADE_HUB.bumpChallenge) window.ARCADE_HUB.bumpChallenge('cs_hs', 1);
        }
        if (isWallbang) game.matchStats.wb++;
        SFX.playKillConfirm(isHeadshot || isNoScope);
        game.killFlashAlpha = (isHeadshot || isNoScope) ? 0.65 : 0.35;
        if (isNoScope) {
          const stEl = document.getElementById('streakToast');
          if (stEl) { stEl.textContent = '⚡ NO-SCOPE !!'; stEl.style.opacity = '1'; setTimeout(() => { stEl.style.opacity = '0'; }, 1400); }
        }
        if (typeof META_PROG !== 'undefined') META_PROG.recordPlayerKill(weaponId, isHeadshot, isWallbang, attacker.roundKills);
      }
      if (victim.isPlayer) game.matchStats.deaths++;
      game.lastKillMeta = { killerId: attacker.id, victimId: victim.id, killerName: attacker.name, victimName: victim.name, wId: weaponId, hs: isHeadshot, wb: isWallbang, ns: isNoScope, at: game.simTime };
      const reward = (WEAPONS[weaponId] && WEAPONS[weaponId].killReward) || 300;
      attacker.money = game.unlimitedMoney ? 99999 : Math.min(16000, attacker.money + reward);
      addKillfeed(attacker, victim, weaponId, isHeadshot, false, isWallbang, isNoScope);
      if (attacker.roundKills >= 2) {
        if (attacker.isPlayer) showStreakToast(attacker.roundKills);
        else if (NET.role === 'HOST' && attacker.peerCid) NET.sendEventTo(attacker.peerCid, { type: 'STREAK', count: attacker.roundKills });
      }

      // Deathmatch special rules: refill mag + heal +25 HP + check 30-kill victory
      if (game.gameMode === 'dm') {
        attacker.hp = Math.min(100, attacker.hp + 25);
        const aw = WEAPONS[attacker.weapon];
        if (aw && aw.mag > 0) attacker.ammo[attacker.weapon] = aw.mag;
        if (attacker.team === 'CT') game.scoreCT++; else game.scoreT++;
        if (attacker.kills >= 30 && game.phase === 'LIVE') {
          game.phase = 'MATCH_END';
          game.phaseTimer = 8.0;
          showBanner(`🏆 ${attacker.name} GAGNE LE DEATHMATCH !`, `30 Kills atteints ! Votez la prochaine map [1-6]`, 8.0);
          SFX.playRoundStinger(attacker.isPlayer);
          finalizeMatchRanked(null, attacker.id, `${attacker.kills} kills`);
          openMapVote();
        }
      }

      // Gun Game special rules: level up on kill, knife humiliation, Golden Knife win!
      if (game.gameMode === 'gungame' && game.phase === 'LIVE') {
        attacker.hp = Math.min(100, attacker.hp + 30);
        if (weaponId === 'knife' && victim.ggLevel > 0 && attacker.ggLevel < GUN_GAME_LADDER.length - 1) {
          victim.ggLevel--;
          addRadio(`🔪 HUMILIATION ! ${attacker.name} rétrograde ${victim.name} au niveau ${victim.ggLevel + 1} !`);
        }
        attacker.ggLevel++;
        if (attacker.ggLevel >= GUN_GAME_LADDER.length) {
          game.phase = 'MATCH_END';
          game.phaseTimer = 8.0;
          showBanner(`🏆 ${attacker.name} REMPORTE LE GUN GAME !`, `Couteau d'Or validé ! Votez la prochaine map [1-6]`, 8.0);
          SFX.playRoundStinger(attacker.isPlayer);
          finalizeMatchRanked(null, attacker.id, `Niv. ${GUN_GAME_LADDER.length}`);
          openMapVote();
        } else {
          equipGunGameWeapon(attacker);
          const nextW = WEAPONS[GUN_GAME_LADDER[attacker.ggLevel]];
          if (attacker.isPlayer) {
            SFX.playLevelUp();
            addRadio(`⬆ Niveau ${attacker.ggLevel + 1}/${GUN_GAME_LADDER.length} : ${nextW.short || nextW.name} !`, true);
          } else if (NET.role === 'HOST' && attacker.peerCid) {
            NET.sendEventTo(attacker.peerCid, { type: 'GG_LEVEL', level: attacker.ggLevel, wId: GUN_GAME_LADDER[attacker.ggLevel] });
          }
          if (attacker.ggLevel === GUN_GAME_LADDER.length - 1) {
            addRadio(`⚠ ${attacker.name} est au NIVEAU FINAL (Couteau d'Or) !`);
          }
        }
      }
    } else {
      addKillfeed(null, victim, weaponId, false);
    }

    if (victim.isPlayer) {
      if (attacker && attacker.id !== victim.id) {
        const dealt = victim.dmgDealt[attacker.id] || 0;
        const hits  = (victim.dmgHits && victim.dmgHits[attacker.id]) || 0;
        const wName = (WEAPONS[weaponId] && WEAPONS[weaponId].short) || weaponId.toUpperCase();
        showKillerCard(attacker.name, attacker.team, weaponId, attacker.hp, isHeadshot, isWallbang, dealt, hits);
        addRadio(`☠ Tué par ${attacker.name} (${wName}${isHeadshot ? ' • HS' : ''}${isWallbang ? ' • WB' : ''}) — ${dealt} HP en ${hits} coup(s)`, true);
      }
      const mate = game.players.find(pl => pl.alive && pl.team === game.playerTeam);
      if (mate) game.spectateIdx = mate.id;
    } else if (NET.role === 'HOST' && victim.peerCid && attacker && attacker.id !== victim.id) {
      NET.sendEventTo(victim.peerCid, {
        type: 'KILLER_CARD',
        kName: attacker.name, kTeam: attacker.team, wId: weaponId, kHp: attacker.hp,
        hs: isHeadshot, wb: isWallbang,
        dealt: victim.dmgDealt[attacker.id] || 0,
        hits: (victim.dmgHits && victim.dmgHits[attacker.id]) || 0
      });
    }

    if (isRespawnMode()) {
      victim.respawnTimer = 2.2;
    } else {
      if (victim.team === 'CT' && isBombMode()) {
        const zone = getCallout(victim.x, victim.y, victim.z);
        if (zone.includes('A') || zone.includes('LONG') || zone.includes('CATWALK')) {
          game.ctCalledSite = 'A';
          addRadio(`${victim.name}: "Ennemis sur A ! Besoin de renforts !"`);
        } else if (zone.includes('B') || zone.includes('TUNNEL')) {
          game.ctCalledSite = 'B';
          addRadio(`${victim.name}: "Rush B ! Besoin de renforts !"`);
        }
      }
      checkRoundWinConditions();
    }
  }
}

function startReload(p) {
  const w = WEAPONS[p.weapon];
  if (!w || w.mag <= 0 || p.reloading) return;
  if ((p.ammo[p.weapon] || 0) >= w.mag || (p.reserve[p.weapon] || 0) <= 0) return;
  p.reloading = true;
  p.reloadTimer = w.reload;
  p.reloadProgress = 0;
  p.scopeLevel = 0;
  if (p.isPlayer) {
    SFX.playReload();
    if (NET.role === 'CLIENT') NET.sendEvent({ type: 'RELOAD', weapon: p.weapon });
  }
}

function throwGrenade(p, type, mode = 'long', forceJumpThrow = false) {
  const idx = p.grenades.indexOf(type);
  if (idx === -1) return;
  p.grenades.splice(idx, 1);
  p.nadePin = null;

  const eye = getEyePos(p);
  const cp = Math.cos(p.pitch), sp = Math.sin(p.pitch);
  const pitchAdd = (mode === 'short') ? 0.20 : (mode === 'medium' ? 0.18 : 0.15);
  const dx = Math.sin(p.yaw) * cp;
  const dy = sp + pitchAdd;
  const dz = -Math.cos(p.yaw) * cp;
  const dirLen = Math.hypot(dx, dy, dz) || 1;
  const ndx = dx / dirLen, ndy = dy / dirLen, ndz = dz / dirLen;

  // Authentic CS throw speeds: Left-Click (100% Long) | LMB+RMB (66% Medium) | Right-Click (36% Short Underhand)
  const spd = (mode === 'short') ? 8.2 : (mode === 'medium' ? 14.6 : 21.8);
  const recentJump = (!p.onGround && p.vy > 1.2) || (game.simTime - (p.lastJumpTime || 0) < 0.24);
  const isJumpThrow = !!(forceJumpThrow || recentJump);

  const gx = eye.x + ndx * 0.45;
  const gy = eye.y - (mode === 'short' ? 0.16 : 0.04) + ndy * 0.28;
  const gz = eye.z + ndz * 0.45;

  // Full CS velocity inheritance + repeatable Jump-Throw upward/forward boost!
  const jtMult = isJumpThrow ? 1.12 : 1.0;
  const vx = ndx * spd * jtMult + p.vx * 0.78;
  const vz = ndz * spd * jtMult + p.vz * 0.78;
  const vy = ndy * spd * jtMult + (isJumpThrow ? Math.max(5.6, Math.max(0, p.vy) * 0.88 + 2.2) : Math.max(-1.5, p.vy * 0.45));

  if (p.isPlayer) {
    SFX.playThrow(mode === 'short');
    SFX.playRadioChime();
    const modeTxt = isJumpThrow ? '⚡ JUMP-THROW' : (mode === 'short' ? 'Lancer court' : (mode === 'medium' ? 'Lancer moyen' : 'Lancer fort'));
    addRadio(`📻 ${p.name}: "Fire in the hole!" (${modeTxt})`);
    if (isJumpThrow) game.jumpThrowToast = 1.1;
  }

  if (NET.role === 'CLIENT' && p.isPlayer) {
    NET.sendEvent({ type: 'GRENADE', gType: type, x: gx, y: gy, z: gz, vx, vy, vz });
  } else {
    game.grenades.push({
      type, owner: p,
      x: gx, y: gy, z: gz, vx, vy, vz,
      age: 0, onFloor: false, bounces: 0,
      trail: [{ x: gx, y: gy, z: gz, b: false }],
      _trailAcc: 0,
      fuse: type === 'flash' ? 1.45 : (type === 'he' ? 1.68 : (type === 'molotov' ? 2.0 : 3.8))
    });
  }
  if (p.primary) switchWeapon(p, p.primary);
  else if (p.secondary) switchWeapon(p, p.secondary);
  else switchWeapon(p, 'knife');
}

function collidesCeiling(x, y, z, r, map) {
  for (let i = 0; i < map.boxes.length; i++) {
    const b = map.boxes[i];
    if (!b.solid) continue;
    if (x + r > b.x1 && x - r < b.x2 && z + r > b.z1 && z - r < b.z2 && y + r > b.y1 && y - r < b.y2) {
      return b;
    }
  }
  return null;
}

function updateGrenades(dt) {
  const camEnt = getCameraEntity();
  for (let i = game.grenades.length - 1; i >= 0; i--) {
    const g = game.grenades[i];
    g.age = (g.age || 0) + dt;
    g.fuse -= dt;
    g.vy -= 18.5 * dt;

    let bounced = false;
    const nx = g.x + g.vx * dt;
    const nz = g.z + g.vz * dt;
    if (collidesHorizontal(nx, g.y, g.z, 0.14, 0.25, game.map)) {
      g.vx *= -0.52;
      g.vz *= 0.84;
      bounced = true;
    } else {
      g.x = nx;
    }
    if (collidesHorizontal(g.x, g.y, nz, 0.14, 0.25, game.map)) {
      g.vz *= -0.52;
      g.vx *= 0.84;
      bounced = true;
    } else {
      g.z = nz;
    }

    const ny = g.y + g.vy * dt;
    if (g.vy > 0 && collidesCeiling(g.x, ny + 0.12, g.z, 0.14, game.map)) {
      g.vy *= -0.45;
      g.vx *= 0.78; g.vz *= 0.78;
      bounced = true;
    } else {
      g.y = ny;
    }

    const fy = game.map.getFloorY(g.x, g.z, g.y + 0.35);
    if (g.y <= fy + 0.12) {
      g.y = fy + 0.12;
      g.onFloor = true;
      if (Math.abs(g.vy) > 1.35) {
        g.vy = -g.vy * 0.42;
        bounced = true;
      } else {
        g.vy = 0;
      }
      g.vx *= 0.68; g.vz *= 0.68;
    } else {
      g.onFloor = false;
    }

    if (bounced) {
      g.bounces = (g.bounces || 0) + 1;
      const spdNow = Math.hypot(g.vx, g.vy, g.vz);
      if (spdNow > 1.2) {
        const bDist = dist3D(g.x, g.y, g.z, camEnt.x, camEnt.y + 1.5, camEnt.z);
        SFX.playGrenadeBounce(bDist);
        emitSoundPing('nade', g.x, g.z, 22);
      }
    }

    // Record 3D flight trajectory & bounce points for Spectator Pro / Practice mode
    if (!g.trail) g.trail = [{ x: g.x, y: g.y, z: g.z, b: false }];
    g._trailAcc = (g._trailAcc || 0) + dt;
    if (bounced || g._trailAcc >= 0.045) {
      g._trailAcc = 0;
      const lastPt = g.trail[g.trail.length - 1];
      if (!lastPt || dist3D(lastPt.x, lastPt.y, lastPt.z, g.x, g.y, g.z) > 0.22 || bounced) {
        g.trail.push({ x: g.x, y: g.y, z: g.z, b: !!bounced });
        if (g.trail.length > 72) g.trail.shift();
      }
    }

    // Authentic CS Smoke (pops once settled on floor) & Molotov (shatters on floor impact!)
    const horizSpd = Math.hypot(g.vx, g.vz);
    const smokePopReady = (g.type === 'smoke' && g.onFloor && g.age > 0.55 && horizSpd < 2.2);
    const molotovPopReady = (g.type === 'molotov' && g.onFloor && g.age > 0.08);

    if (g.fuse <= 0 || smokePopReady || molotovPopReady) {
      const camD = dist3D(g.x, g.y, g.z, camEnt.x, camEnt.y + 1.5, camEnt.z);
      if (g.type === 'he') {
        SFX.playExplosion(camD);
        emitSoundPing('boom', g.x, g.z, 48);
        if (NET.role === 'HOST') NET.broadcastEvent({ type: 'SFX', kind: 'he', x: g.x, y: g.y, z: g.z });
        game.renderer.flashPos = [g.x, g.y + 0.6, g.z];
        game.renderer.flashInt = 6.5;
        spawnParticles(g.x, g.y + 0.4, g.z, 26, 1.0, 0.55, 0.15, 7.5, 0.28);
        spawnParticles(g.x, g.y + 0.5, g.z, 18, 0.25, 0.24, 0.22, 4.5, 0.45);
        for (const t of game.players) {
          if (!t.alive) continue;
          const d = dist3D(g.x, g.y + 0.25, g.z, t.x, t.y + 1.0, t.z);
          if (d < 8.5) {
            const bdx = (t.x - g.x) / Math.max(0.01, d);
            const bdy = (t.y + 1.0 - (g.y + 0.25)) / Math.max(0.01, d);
            const bdz = (t.z - g.z) / Math.max(0.01, d);
            const wallD = raycastWorld(g.x, g.y + 0.25, g.z, bdx, bdy, bdz, d, game.map);
            const coverMult = (wallD < d - 0.35) ? 0.36 : 1.0;
            const falloff = 1 - d / 8.5;
            const dmg = Math.round(92 * falloff * coverMult);
            if (dmg > 4 && (isFFA() || t.team !== g.owner.team || t === g.owner)) {
              applyDamage(t, g.owner, dmg, 'he', false, t.x, t.y + 1.0, t.z);
            }
          }
        }
      } else if (g.type === 'molotov') {
        // Check if thrown directly into an active smoke cloud -> immediately fizzles out!
        const inSmoke = game.smokes.some(s => dist2D(s.x, s.z, g.x, g.z) < s.radius + 1.4 && Math.abs(s.y - g.y) < 3.0);
        if (inSmoke) {
          SFX.playSteamExtinguish(camD);
          if (NET.role === 'HOST') NET.broadcastEvent({ type: 'SFX', kind: 'extinguish', x: g.x, y: g.y, z: g.z });
          spawnParticles(g.x, g.y + 0.4, g.z, 18, 0.92, 0.95, 0.98, 4.2, 0.30);
        } else {
          const fyPop = game.map.getFloorY(g.x, g.z, g.y + 0.6);
          SFX.playFireCrackle(camD);
          emitSoundPing('boom', g.x, g.z, 36);
          if (NET.role === 'HOST') NET.broadcastEvent({ type: 'SFX', kind: 'molotov', x: g.x, y: fyPop, z: g.z });
          game.renderer.flashPos = [g.x, fyPop + 0.6, g.z];
          game.renderer.flashInt = 5.0;
          spawnParticles(g.x, fyPop + 0.35, g.z, 24, 1.0, 0.45, 0.08, 6.2, 0.28);
          game.fires.push({ x: g.x, y: fyPop, z: g.z, radius: 3.4, life: 7.0, maxLife: 7.0, owner: g.owner, tickAcc: 0 });
        }
      } else if (g.type === 'flash') {
        SFX.playExplosion(camD + 12);
        emitSoundPing('boom', g.x, g.z, 36);
        if (NET.role === 'HOST') NET.broadcastEvent({ type: 'SFX', kind: 'flash', x: g.x, y: g.y, z: g.z });
        spawnParticles(g.x, g.y + 0.3, g.z, 16, 1.0, 1.0, 1.0, 5.5, 0.24);
        for (const t of game.players) {
          if (!t.alive) continue;
          const eye = getEyePos(t);
          const d = dist3D(g.x, g.y + 0.2, g.z, eye.x, eye.y, eye.z);
          if (d > 28) continue;
          const dx = (g.x - eye.x) / d, dy = (g.y + 0.2 - eye.y) / d, dz = (g.z - eye.z) / d;
          const wallD = raycastWorld(eye.x, eye.y, eye.z, dx, dy, dz, d, game.map);
          if (wallD < d - 0.5) continue;
          const fx = Math.sin(t.yaw), fz = -Math.cos(t.yaw);
          const facing = fx * dx + fz * dz;
          if (facing > 0.10 || d < 5.0) {
            const lookMult = facing > 0.35 ? 1.0 : (facing > 0.10 ? 0.65 : 0.28);
            const strength = clamp((1 - d / 28) * lookMult, 0.18, 1.0);
            t.blindTimer = Math.max(t.blindTimer, 3.6 * strength);
            if (t.isPlayer) {
              game.flashAlpha = Math.max(game.flashAlpha, strength);
              SFX.playFlashRing();
            } else if (NET.role === 'HOST' && t.peerCid) {
              NET.sendEventTo(t.peerCid, { type: 'FLASH', strength });
            }
          }
        }
      } else if (g.type === 'smoke') {
        SFX.playSmokeHiss(camD);
        emitSoundPing('nade', g.x, g.z, 26);
        if (NET.role === 'HOST') NET.broadcastEvent({ type: 'SFX', kind: 'smoke', x: g.x, y: g.y, z: g.z });
        // Massive CS-grade opaque smoke cloud (4.6m radius, 18 seconds duration!)
        game.smokes.push({ x: g.x, y: g.y, z: g.z, radius: 0.7, maxRadius: 4.6, life: 18.0, maxLife: 18.0 });
      }
      if (g.trail && g.trail.length >= 2) {
        g.trail.push({ x: g.x, y: g.y, z: g.z, b: true });
        const trObj = { type: g.type, pts: g.trail.map(pt => ({ x: +pt.x.toFixed(2), y: +pt.y.toFixed(2), z: +pt.z.toFixed(2), b: !!pt.b })), life: 11.0, maxLife: 11.0 };
        game.nadeTrails.push(trObj);
        if (game.nadeTrails.length > 14) game.nadeTrails.shift();
        if (NET.role === 'HOST') NET.broadcastEvent({ type: 'NADE_TRAIL', trail: trObj });
      }
      game.grenades.splice(i, 1);
    }
  }

  for (let i = game.smokes.length - 1; i >= 0; i--) {
    const s = game.smokes[i];
    s.life -= dt;
    s.radius = lerp(s.radius, s.maxRadius, clamp(dt * 4.8, 0, 1));
    if (s.life <= 0) game.smokes.splice(i, 1);
  }

  // 🔥 Update Active Molotov / Incendiary Fire Zones (DPS + Instant Smoke Extinguish!)
  for (let i = game.fires.length - 1; i >= 0; i--) {
    const f = game.fires[i];
    f.life -= dt;
    // Check CS2 Smoke Extinguish!
    let extinguished = false;
    for (const s of game.smokes) {
      if (dist2D(s.x, s.z, f.x, f.z) < s.radius + f.radius * 0.65 && Math.abs(s.y - f.y) < 3.2) {
        extinguished = true;
        break;
      }
    }
    if (extinguished) {
      const d = dist3D(f.x, f.y, f.z, camEnt.x, camEnt.y + 1.5, camEnt.z);
      SFX.playSteamExtinguish(d);
      if (NET.role === 'HOST') NET.broadcastEvent({ type: 'SFX', kind: 'extinguish', x: f.x, y: f.y, z: f.z });
      spawnParticles(f.x, f.y + 0.6, f.z, 22, 0.92, 0.96, 1.0, 4.5, 0.36);
      addRadio('💨 Fumigène : feu du Molotov éteint !');
      game.fires.splice(i, 1);
      continue;
    }
    if (Math.random() < dt * 9) {
      spawnParticles(f.x + rand(-f.radius * 0.6, f.radius * 0.6), f.y + 0.35, f.z + rand(-f.radius * 0.6, f.radius * 0.6), 1, 1.0, 0.55, 0.12, 2.2, 0.18);
    }
    f.tickAcc = (f.tickAcc || 0) + dt;
    if (f.tickAcc >= 0.25) {
      f.tickAcc = 0;
      for (const t of game.players) {
        if (!t.alive) continue;
        if (dist2D(t.x, t.z, f.x, f.z) < f.radius && Math.abs(t.y - f.y) < 1.8) {
          if (isFFA() || !f.owner || t.team !== f.owner.team || t === f.owner) {
            applyDamage(t, f.owner || t, 10, 'molotov', false, t.x, t.y + 0.6, t.z);
          }
        }
      }
    }
    if (f.life <= 0) game.fires.splice(i, 1);
  }
}

function spawnParticles(x, y, z, count, r, g, b, speed, size) {
  for (let i = 0; i < count; i++) {
    game.particles.push({
      x, y, z,
      vx: (Math.random() - 0.5) * speed * 2,
      vy: Math.random() * speed * 1.1 + 0.5,
      vz: (Math.random() - 0.5) * speed * 2,
      size: size * rand(0.6, 1.3),
      life: rand(0.22, 0.52), maxLife: 0.52,
      r, g, b
    });
  }
}

function getBombsiteAt(x, y, z) {
  for (const key of ['A', 'B']) {
    const s = game.map.sites[key];
    if (dist2D(x, z, s.x, s.z) <= s.radius && Math.abs(y - s.y) < 2.0) return s;
  }
  return null;
}

function updateBombAndObjectives(dt) {
  // Dropped C4 pickup by T players
  if (game.bomb.state === 'DROPPED') {
    for (const p of game.players) {
      if (p.alive && p.team === 'T' && dist3D(p.x, p.y, p.z, game.bomb.x, game.bomb.y, game.bomb.z) < 1.5) {
        p.hasC4 = true;
        p.ammo.c4 = 1;
        game.bomb.state = 'CARRIED';
        addRadio(`${p.name} a récupéré la bombe C4 !`);
        break;
      }
    }
  }

  // Planted C4 countdown & accelerating beeps
  if (game.bomb.state === 'PLANTED' && game.phase === 'LIVE') {
    game.bomb.timer -= dt;
    const interval = clamp(game.bomb.timer / 35, 0.14, 1.0);
    game.bomb.beepAcc += dt;
    if (game.bomb.beepAcc >= interval) {
      game.bomb.beepAcc = 0;
      const camEnt = getCameraEntity();
      const d = dist3D(game.bomb.x, game.bomb.y, game.bomb.z, camEnt.x, camEnt.y + 1.5, camEnt.z);
      SFX.playBeep(2650, 0.08, d * 0.7);
      emitSoundPing('c4', game.bomb.x, game.bomb.z, 45);
    }
    if (game.bomb.timer <= 0) {
      game.bomb.state = 'EXPLODED';
      const camEnt = getCameraEntity();
      SFX.playExplosion(dist3D(game.bomb.x, game.bomb.y, game.bomb.z, camEnt.x, camEnt.y, camEnt.z) * 0.25);
      emitSoundPing('boom', game.bomb.x, game.bomb.z, 65);
      if (NET.role === 'HOST') NET.broadcastEvent({ type: 'SFX', kind: 'c4boom', x: game.bomb.x, y: game.bomb.y, z: game.bomb.z });
      spawnParticles(game.bomb.x, game.bomb.y + 1.0, game.bomb.z, 45, 1.0, 0.5, 0.12, 14, 0.7);
      // Kill nearby players
      for (const p of game.players) {
        if (p.alive && dist3D(p.x, p.y, p.z, game.bomb.x, game.bomb.y, game.bomb.z) < 18) {
          applyDamage(p, null, 200, 'c4', false, p.x, p.y + 1, p.z);
        }
      }
      endRound('T', 'La cible a été détruite !');
    }
  }
}

function handlePlantOrDefuse(p, dt, holdingUse) {
  if (!p.alive || game.phase !== 'LIVE') { p.actionType = null; p.actionProgress = 0; return; }

  // Terrorist planting C4
  if (p.team === 'T' && p.hasC4 && game.bomb.state === 'CARRIED') {
    const site = getBombsiteAt(p.x, p.y, p.z);
    if (site && holdingUse) {
      p.actionType = 'PLANT';
      p.vx *= 0.2; p.vz *= 0.2;
      p.actionProgress += dt / 3.2;
      if (Math.floor(p.actionProgress * 8) !== Math.floor((p.actionProgress - dt/3.2) * 8)) {
        SFX.playBeep(1900, 0.04, p.isPlayer ? 0 : 10);
      }
      if (p.actionProgress >= 1.0) {
        p.hasC4 = false;
        if (p.weapon === 'c4') switchWeapon(p, p.primary || p.secondary || 'knife');
        p.actionType = null; p.actionProgress = 0;
        p.money = Math.min(16000, p.money + 300);
        if (p.isPlayer) { game.matchStats.plants++; if (typeof META_PROG !== 'undefined') META_PROG.unlock('bomb_expert'); }
        else if (NET.role === 'HOST' && p.peerCid) NET.sendEventTo(p.peerCid, { type: 'STAT_INC', field: 'plants' });
        game.bomb.state = 'PLANTED';
        game.bomb.site = site.name;
        game.bomb.planterId = p.id;
        game.bomb.x = p.x; game.bomb.y = p.y + 0.06; game.bomb.z = p.z;
        game.bomb.timer = 35.0;
        game.bomb.beepAcc = 0;
        SFX.playBeep(2400, 0.18, 0);
        SFX.speakAnnounce('Bomb has been planted');
        addRadio(`BOMBE PLANTÉE SUR LE SITE ${site.name} !`);
        showBanner(`BOMBE PLANTÉE (${site.name})`, '35 secondes avant détonation', 3.0);
        // Trigger immediate CT bot rotation
        for (const bot of game.players) {
          if (!bot.isPlayer && !bot.isRemote && bot.alive && bot.team === 'CT') {
            setBotGoal(bot, site.name === 'A' ? game.map.siteAWP : game.map.siteBWP);
          }
        }
      }
      return;
    }
  }

  // CT defusing C4
  if (p.team === 'CT' && game.bomb.state === 'PLANTED') {
    const d = dist3D(p.x, p.y, p.z, game.bomb.x, game.bomb.y, game.bomb.z);
    if (d < 2.2 && holdingUse) {
      if (p.actionType !== 'DEFUSE') SFX.playPickup();
      p.actionType = 'DEFUSE';
      p.vx *= 0.2; p.vz *= 0.2;
      const defTime = p.defuseKit ? 4.5 : 8.5;
      p.actionProgress += dt / defTime;
      if (p.actionProgress >= 1.0) {
        game.bomb.state = 'DEFUSED';
        game.bomb.defuser = p.id;
        p.actionType = null; p.actionProgress = 0;
        p.money = Math.min(16000, p.money + 300);
        if (p.isPlayer) { game.matchStats.defuses++; if (typeof META_PROG !== 'undefined') META_PROG.unlock('bomb_expert'); }
        else if (NET.role === 'HOST' && p.peerCid) NET.sendEventTo(p.peerCid, { type: 'STAT_INC', field: 'defuses' });
        SFX.playBeep(1600, 0.14, 0);
        endRound('CT', `Bombe désamorcée par ${p.name} !`);
      }
      return;
    }
  }

  p.actionType = null;
  p.actionProgress = 0;
}

function checkRoundWinConditions() {
  if (game.phase !== 'LIVE' || isRespawnMode()) return;
  if (game.gameMode === 'zombie') {
    if (!game.zombieOutbreakDone) return;
    const humansAlive  = game.players.filter(p => !p.isZombie && p.alive).length;
    const zombiesAlive = game.players.filter(p =>  p.isZombie && p.alive).length;
    if (humansAlive === 0) endRound('T', '☣ Tous les Humains ont été infectés !');
    else if (zombiesAlive === 0) endRound('CT', '🛡 Tous les Zombies ont été neutralisés !');
    return;
  }
  const ctAlive = game.players.filter(p => p.team === 'CT' && p.alive).length;
  const tAlive  = game.players.filter(p => p.team === 'T' && p.alive).length;

  if (tAlive === 0 && game.bomb.state !== 'PLANTED') {
    endRound('CT', 'Tous les Terroristes ont été éliminés');
  } else if (ctAlive === 0) {
    endRound('T', 'Tous les Anti-Terroristes ont été éliminés');
  }
}

function endRound(winner, reason) {
  if (game.phase !== 'LIVE') return;
  game.phase = 'ROUND_END';
  game.phaseTimer = 4.5;
  game.timeScale = 1.0;

  if (winner === 'CT') {
    game.scoreCT++;
    game.lossStreakCT = 0;
    game.lossStreakT = Math.min(4, game.lossStreakT + 1);
  } else {
    game.scoreT++;
    game.lossStreakT = 0;
    game.lossStreakCT = Math.min(4, game.lossStreakCT + 1);
  }

  // Award Round MVP Star (★) with rich v28.0-lab reason (Ninja Defuse, Clutch, Headshot Machine, ACE, Prop Hunt!)
  let mvp = null, mvpReason = '';
  const winAlive = game.players.filter(p => p.team === winner && p.alive);
  const tStillAlive = game.players.filter(p => p.team === 'T' && p.alive).length;
  if (winner === 'CT' && game.bomb.state === 'DEFUSED' && game.bomb.defuser != null) {
    mvp = game.players[game.bomb.defuser];
    mvpReason = tStillAlive > 0 ? '✂️ DÉSAMORÇAGE NINJA !' : '✂️ Désamorçage C4';
  } else if (winner === 'T' && game.bomb.state === 'EXPLODED' && game.bomb.planterId >= 0) {
    mvp = game.players[game.bomb.planterId];
    mvpReason = '💣 Pose C4 décisive';
  } else {
    const winners = game.players.filter(p => p.team === winner).sort((a, b) => b.roundKills - a.roundKills || (b.roundHS || 0) - (a.roundHS || 0) || b.hp - a.hp);
    if (winners[0] && winners[0].roundKills > 0) {
      mvp = winners[0];
      if (winAlive.length === 1 && winAlive[0] === mvp && mvp.roundKills >= 2) {
        mvpReason = `🔥 CLUTCH (${mvp.roundKills} kills)`;
      } else if (mvp.roundKills >= 4) {
        mvpReason = `🔥 ${mvp.roundKills} KILLS — MONSTRUEUX !`;
      } else if ((mvp.roundHS || 0) >= 2) {
        mvpReason = `🎯 ${mvp.roundHS} HEADSHOTS (${mvp.roundKills} kills)`;
      } else {
        mvpReason = `⭐ ${mvp.roundKills} élimination${mvp.roundKills > 1 ? 's' : ''}`;
      }
    } else if (game.gameMode === 'prophunt' && winner === 'T' && winAlive[0]) {
      mvp = winAlive[0];
      mvpReason = '📦 Maître du Cache-Cache (indétectable !)';
    }
  }
  if (mvp) {
    mvp.mvps++;
    if (mvp.isPlayer) game.matchStats.mvps++;
    else if (NET.role === 'HOST' && mvp.peerCid) NET.sendEventTo(mvp.peerCid, { type: 'STAT_INC', field: 'mvps' });
  }

  // CS:Source Economy Rewards
  const winBonus = (winner === 'T' && game.bomb.state === 'EXPLODED') || (winner === 'CT' && game.bomb.state === 'DEFUSED') ? 3500 : 3250;
  for (const p of game.players) {
    if (game.unlimitedMoney) {
      p.money = 99999;
    } else if (p.team === winner) {
      p.money = Math.min(16000, p.money + winBonus);
    } else {
      const streak = p.team === 'CT' ? game.lossStreakCT : game.lossStreakT;
      const lossCash = 1400 + (streak - 1) * 500;
      p.money = Math.min(16000, p.money + lossCash);
    }
  }

  const playerWon = (winner === game.playerTeam);
  SFX.playRoundStinger(playerWon);
  SFX.speakAnnounce(winner === 'CT' ? (game.gameMode === 'zombie' ? 'Humans survive' : 'Counter-Terrorists win') : (game.gameMode === 'zombie' ? 'Zombies win' : 'Terrorists win'));
  if (NET.role === 'HOST') {
    for (const peer of NET.peers.values()) {
      if (!peer.connected || peer.playerId == null) continue;
      const rp = game.players[peer.playerId];
      if (rp) NET.sendEventTo(peer.cid, { type: 'SFX', kind: 'stinger', win: winner === rp.team });
    }
  }
  const title = game.gameMode === 'zombie'
    ? (winner === 'CT' ? '🛡 HUMAINS SURVIVENT !' : '☣ ZOMBIES GAGNENT !')
    : (game.gameMode === 'prophunt'
      ? (winner === 'CT' ? '🔍 CHASSEURS CT GAGNENT !' : '📦 OBJETS T SURVIVENT !')
      : (winner === 'CT' ? 'ANTI-TERRORISTES GAGNENT' : 'TERRORISTES GAGNENT'));
  const subText = mvp ? `★ MVP : ${mvp.name} — ${mvpReason} • ${reason}` : reason;
  showBanner(title, subText, 4.2);
  addRadio(`${title} — ${subText}`);
  if (playerWon && game.me && game.me.alive && game.me.hp <= 25 && typeof META_PROG !== 'undefined') {
    META_PROG.unlock('survivor');
  }
  startKillcamReplay();

  if (game.scoreCT >= game.winRounds || game.scoreT >= game.winRounds) {
    game.phase = 'MATCH_END';
    game.phaseTimer = 8.0;
    const winSide = game.scoreCT > game.scoreT ? 'CT' : 'T';
    const matchWinner = game.gameMode === 'zombie'
      ? (winSide === 'CT' ? '🏆 VICTOIRE DES HUMAINS !' : '☣ VICTOIRE DES ZOMBIES !')
      : (winSide === 'CT' ? 'VICTOIRE ANTI-TERRORISTES !' : 'VICTOIRE TERRORISTES !');
    showBanner(matchWinner, `Score final : CT ${game.scoreCT} — ${game.scoreT} T • Votez la prochaine map [1-6] !`, 8.0);
    finalizeMatchRanked(winSide, null, `${game.scoreCT} - ${game.scoreT}`);
    openMapVote();
  } else if (!game.halftimeDone && isBombMode() && game.winRounds >= 4 && (game.scoreCT + game.scoreT) === (game.winRounds - 1)) {
    game.halftimePending = true;
    addRadio(`🔄 Mi-temps au prochain round ! Les équipes vont changer de camp !`);
  }
}

/* ============================================================================
   11. BOT AI UPDATE (5v5 Tactical Pathing, Combat & Objectives)
============================================================================ */
function canSeeEntity(viewer, target) {
  const ve = getEyePos(viewer);
  const te = getEyePos(target);
  const dx = te.x - ve.x, dy = te.y - ve.y, dz = te.z - ve.z;
  const dist = Math.hypot(dx, dy, dz);
  if (dist > 62) return false;
  const ndx = dx / dist, ndy = dy / dist, ndz = dz / dist;
  // FOV check (~120 deg cone) unless very close
  if (dist > 4.5) {
    const fx = Math.sin(viewer.yaw), fz = -Math.cos(viewer.yaw);
    if (fx * ndx + fz * ndz < 0.22) return false;
  }
  const wallD = raycastWorld(ve.x, ve.y, ve.z, ndx, ndy, ndz, dist, game.map);
  if (wallD < dist - 0.45) return false;
  if (rayBlockedBySmoke(ve.x, ve.y, ve.z, ndx, ndy, ndz, dist, game.smokes)) return false;
  return true;
}

function updateBot(p, dt) {
  if (!p.alive) return;
  if (game.phase === 'FREEZE') {
    moveEntity(p, dt, game.map, 0, 0, 0, false, false);
    return;
  }

  const ai = p.ai;
  const dCfg = DIFF_CFG[game.difficulty] || DIFF_CFG.normal;
  const w = WEAPONS[p.weapon] || WEAPONS.usp;
  if (ai.orderTimer > 0) ai.orderTimer -= dt;

  // Pick best weapon (primary > secondary) unless in Gun Game
  if (game.gameMode !== 'gungame') {
    if (p.primary && p.weapon !== p.primary && (p.ammo[p.primary] > 0 || p.reserve[p.primary] > 0)) {
      switchWeapon(p, p.primary);
    } else if (p.weapon === p.primary && p.ammo[p.primary] === 0 && p.reserve[p.primary] === 0) {
      switchWeapon(p, p.secondary || 'knife');
    }
    // Smart bots pick up upgraded dropped primary weapons nearby (AWP / AK / M4)!
    if (isBombMode() && game.droppedWeapons.length > 0 && (!p.primary || (WEAPONS[p.primary] && WEAPONS[p.primary].cost < 2500))) {
      for (const dw of game.droppedWeapons) {
        const wD = WEAPONS[dw.wId];
        if (wD && wD.cost >= 2500 && dist3D(p.x, p.y + 0.5, p.z, dw.x, dw.y, dw.z) < 2.2) {
          tryPickupDroppedWeapon(p, true);
          break;
        }
      }
    }
  }

  // Check if blind from flashbang
  if (p.blindTimer > 0) {
    p.blindTimer = Math.max(0, p.blindTimer - dt);
    p.yaw += dt * 1.8;
    moveEntity(p, dt, game.map, Math.sin(p.yaw) * 0.4, -Math.cos(p.yaw) * 0.4, w.speed, false, false);
    return;
  }

  // 1. Scan for visible enemies (Everyone in FFA!)
  let bestEnemy = null, bestDist = 1e9;
  for (const other of game.players) {
    if (!other.alive || other.id === p.id || (!isFFA() && other.team === p.team)) continue;
    if (canSeeEntity(p, other)) {
      const d = dist3D(p.x, p.y, p.z, other.x, other.y, other.z);
      if (d < bestDist) { bestDist = d; bestEnemy = other; }
    }
  }

  // 2. Objective Priorities (Plant / Defuse / Pick up dropped C4 / Rotate)
  let doingObjective = false;
  if (isBombMode()) {
    if (p.team === 'T' && p.hasC4 && game.bomb.state === 'CARRIED' && !bestEnemy) {
      const site = getBombsiteAt(p.x, p.y, p.z);
      if (site) {
        handlePlantOrDefuse(p, dt, true);
        moveEntity(p, dt, game.map, 0, 0, 0, false, true);
        doingObjective = true;
      }
    } else if (p.team === 'CT' && game.bomb.state === 'PLANTED' && !bestEnemy) {
      const bd = dist3D(p.x, p.y, p.z, game.bomb.x, game.bomb.y, game.bomb.z);
      if (bd < 2.0) {
        handlePlantOrDefuse(p, dt, true);
        moveEntity(p, dt, game.map, 0, 0, 0, false, true);
        doingObjective = true;
      }
    }
    if (doingObjective) return;
    handlePlantOrDefuse(p, dt, false);
  }

  // Dynamic Repathing
  ai.repathTimer -= dt;
  if (ai.repathTimer <= 0 && ai.orderTimer <= 0) {
    ai.repathTimer = rand(1.4, 2.6);
    if (isRespawnMode() || game.gameMode === 'scoutz' || game.gameMode === 'awp_only' || game.gameMode === 'zombie') {
      if (p.isZombie) {
        // Zombies hunt the nearest living Human relentlessly!
        let nearH = null, nearD = 1e9;
        for (const pl of game.players) {
          if (pl.alive && !pl.isZombie) {
            const d = dist2D(p.x, p.z, pl.x, pl.z);
            if (d < nearD) { nearD = d; nearH = pl; }
          }
        }
        if (nearH) setBotGoal(p, findNearestWP(nearH.x, nearH.y, nearH.z, game.map));
      } else if (ai.path.length === 0) {
        setBotGoal(p, randInt(0, game.map.wpList.length - 1));
      }
    } else if (p.team === 'CT') {
      if (game.bomb.state === 'PLANTED') {
        const bWP = game.bomb.site === 'A' ? game.map.siteAWP : game.map.siteBWP;
        if (ai.goalWP !== bWP) setBotGoal(p, bWP);
      } else if (game.ctCalledSite) {
        const rWP = game.ctCalledSite === 'A' ? game.map.siteAWP : game.map.siteBWP;
        if (Math.random() < 0.65) setBotGoal(p, rWP);
      }
    } else {
      if (game.bomb.state === 'DROPPED') {
        const dropWP = findNearestWP(game.bomb.x, game.bomb.y, game.bomb.z, game.map);
        setBotGoal(p, dropWP);
      } else if (game.bomb.state === 'PLANTED') {
        const defWPs = game.bomb.site === 'A' ? game.map.defWPsA : game.map.defWPsB;
        if (!defWPs.includes(ai.goalWP)) setBotGoal(p, defWPs[randInt(0, defWPs.length - 1)]);
      } else if (ai.path.length === 0 && !p.hasC4) {
        const targets = [game.map.siteAWP, game.map.siteBWP, ...game.map.ctHoldWPs];
        setBotGoal(p, targets[randInt(0, targets.length - 1)]);
      }
    }
  }

  // 3. Combat vs Navigation
  let wishX = 0, wishZ = 0, wantCrouch = false, wantJump = false;

  if (bestEnemy) {
    ai.targetId = bestEnemy.id;
    ai.seenTimer += dt;
    // Allied tactical callout when bot spots an enemy (rate-limited, disabled in FFA)
    if (!isFFA() && p.team === game.playerTeam && game.simTime - (ai.lastSpottedEnemy || 0) > 10.5 && Math.random() < 0.35) {
      ai.lastSpottedEnemy = game.simTime;
      addRadio(`📻 ${p.name} (${getCallout(bestEnemy.x, bestEnemy.y, bestEnemy.z)}): "Ennemi repéré !"`);
    }
    const ve = getEyePos(p);
    const te = getEyePos(bestEnemy);
    const aimY = te.y - ((game.difficulty === 'hard' || game.difficulty === 'expert') ? 0.04 : 0.25);
    const tYaw = Math.atan2(te.x - ve.x, -(te.z - ve.z));
    const horizD = Math.hypot(te.x - ve.x, te.z - ve.z) || 1;
    const tPitch = Math.atan2(aimY - ve.y, horizD);

    p.yaw = normAngle(p.yaw + normAngle(tYaw - p.yaw) * clamp(dt * dCfg.aimSpeed, 0, 1));
    p.pitch = lerp(p.pitch, clamp(tPitch, -1.2, 1.2), clamp(dt * dCfg.aimSpeed, 0, 1));

    if (w.melee) {
      // Rush enemy in knife-only Gun Game final level!
      wishX = (te.x - ve.x) / horizD;
      wishZ = (te.z - ve.z) / horizD;
      if (bestDist < 2.2) fireWeapon(p, true);
    } else {
      ai.strafeTimer -= dt;
      if (ai.strafeTimer <= 0) {
        ai.strafeTimer = rand(0.45, 1.15);
        ai.strafeDir = Math.random() < 0.32 ? 0 : (Math.random() < 0.5 ? -1 : 1);
      }
      if (game.gravity < 12 && Math.random() < dt * 1.1) wantJump = true;
      if (ai.strafeDir === 0 && bestDist < 24 && game.gravity >= 12) {
        wantCrouch = true;
      } else {
        wishX = Math.cos(p.yaw) * ai.strafeDir * 0.65;
        wishZ = Math.sin(p.yaw) * ai.strafeDir * 0.65;
      }

      if (p.grenades.length > 0 && bestDist > 10 && bestDist < 26 && Math.random() < dt * 0.35) {
        throwGrenade(p, p.grenades[0]);
      }

      const yawErr = Math.abs(normAngle(tYaw - p.yaw));
      if (ai.seenTimer >= dCfg.reaction && yawErr < 0.26) {
        if (Math.random() < dCfg.burst || bestDist < 12) {
          if (w.scope) p.scopeLevel = 1;
          fireWeapon(p);
        }
      }
    }
  } else {
    ai.seenTimer = Math.max(0, ai.seenTimer - dt * 2.0);
    p.scopeLevel = 0;

    let targetPos = null;
    if (isBombMode() && p.team === 'CT' && game.bomb.state === 'PLANTED' && dist2D(p.x, p.z, game.bomb.x, game.bomb.z) < 8) {
      targetPos = { x: game.bomb.x, z: game.bomb.z };
    } else if (isBombMode() && p.team === 'T' && game.bomb.state === 'DROPPED' && dist2D(p.x, p.z, game.bomb.x, game.bomb.z) < 8) {
      targetPos = { x: game.bomb.x, z: game.bomb.z };
    } else if (ai.path.length > 0) {
      const wp = game.map.wpList[ai.path[0]];
      if (dist2D(p.x, p.z, wp.x, wp.z) < 1.35) {
        ai.path.shift();
      }
      if (ai.path.length > 0) targetPos = game.map.wpList[ai.path[0]];
    }

    if (targetPos) {
      const dx = targetPos.x - p.x, dz = targetPos.z - p.z;
      const d = Math.hypot(dx, dz) || 1;
      wishX = dx / d; wishZ = dz / d;
      const moveYaw = Math.atan2(dx, -dz);
      p.yaw = normAngle(p.yaw + normAngle(moveYaw - p.yaw) * clamp(dt * 6.5, 0, 1));
      p.pitch = lerp(p.pitch, 0, clamp(dt * 5, 0, 1));
      if (game.gameMode === 'scoutz' && Math.random() < dt * 0.4) wantJump = true;
    } else {
      const scan = Math.sin(game.simTime * 0.9 + p.id * 2.1) * 0.45;
      p.yaw = normAngle(p.yaw + scan * dt * 0.6);
      p.pitch = lerp(p.pitch, 0, dt * 4);
    }

    if (w.mag > 0 && (p.ammo[p.weapon] || 0) < w.mag * 0.45 && (p.reserve[p.weapon] || 0) > 0) {
      startReload(p);
    }
  }

  for (const other of game.players) {
    if (other.id === p.id || !other.alive) continue;
    const dx = p.x - other.x, dz = p.z - other.z;
    const d = Math.hypot(dx, dz);
    if (d > 0.01 && d < 1.15) {
      wishX += (dx / d) * 0.65;
      wishZ += (dz / d) * 0.65;
    }
  }
  const wLen = Math.hypot(wishX, wishZ);
  if (wLen > 1) { wishX /= wLen; wishZ /= wLen; }

  p.crouching = wantCrouch;
  const botSpdMult = (p.isZombie ? 1.24 : 0.92) * ((game.mutators && game.mutators.turbo) ? 1.32 : 1.0);
  moveEntity(p, dt, game.map, wishX, wishZ, w.speed * botSpdMult, wantJump, wantCrouch);

  const bSpd = Math.hypot(p.vx, p.vz);
  if (p.onGround && bSpd > 3.2 && !wantCrouch) {
    p.stepAcc += bSpd * dt;
    if (p.stepAcc >= 2.35) {
      p.stepAcc = 0;
      const camEnt = getCameraEntity();
      const d = dist3D(p.x, p.y, p.z, camEnt.x, camEnt.y, camEnt.z);
      if (d < 22) SFX.playFootstep(d * 1.15, game.map.getFloorTex ? game.map.getFloorTex(p.x, p.z, p.y) : 0);
      emitSoundPing('step', p.x, p.z, 24, p.id);
    }
  }
}

/* ============================================================================
   12. PLAYER UPDATE, INPUT & BUY SYSTEM
============================================================================ */
function isInBuyZone(p) {
  if (!p || !p.alive) return false;
  if (game.gameMode === 'gungame' || game.gameMode === 'scoutz' || game.gameMode === 'prophunt' || isAwpRule() || game.gameMode === 'zombie') return false;
  if (game.gameMode === 'dm') return true;
  if (game.phase === 'FREEZE') return true;
  if (game.buyTimer <= 0) return false;
  if (game.gameMode === '1v1_inf') return true;
  const sp = p.team === 'CT' ? game.map.spawns.CT[0] : game.map.spawns.T[0];
  return dist2D(p.x, p.z, sp.x, sp.z) < 13;
}

function updatePlayer(p, dt) {
  if (!p.alive) return;

  if (game.keys['ArrowLeft'])  p.yaw -= 2.1 * dt;
  if (game.keys['ArrowRight']) p.yaw += 2.1 * dt;
  if (game.keys['ArrowUp'])    p.pitch = clamp(p.pitch + 1.5 * dt, -1.48, 1.48);
  if (game.keys['ArrowDown'])  p.pitch = clamp(p.pitch - 1.5 * dt, -1.48, 1.48);

  if (game.phase === 'FREEZE' || (game.gameMode === 'prophunt' && p.team === 'T' && p.propLocked)) {
    moveEntity(p, dt, game.map, 0, 0, 0, false, false);
    return;
  }

  let fwd = 0, right = 0;
  if (game.keys['KeyW']) fwd += 1;
  if (game.keys['KeyS']) fwd -= 1;
  if (game.keys['KeyD']) right += 1;
  if (game.keys['KeyA']) right -= 1;

  const sy = Math.sin(p.yaw), cy = Math.cos(p.yaw);
  let wishX = sy * fwd + cy * right;
  let wishZ = -cy * fwd + sy * right;
  const len = Math.hypot(wishX, wishZ);
  if (len > 0.01) { wishX /= len; wishZ /= len; }

  const walking = !!(game.keys['ShiftLeft'] || game.keys['ShiftRight']);
  const crouching = !!(game.keys['ControlLeft'] || game.keys['ControlRight']);
  const wantJump = !!game.keys['Space'];
  const w = WEAPONS[p.weapon] || WEAPONS.knife;
  let spd = w.speed;
  if (p.isZombie) spd *= 1.28;
  if (game.mutators && game.mutators.turbo) spd *= 1.32;
  if (walking) spd *= 0.54;
  if (p.scopeLevel > 0) spd *= (w.augZoom ? 0.72 : 0.58);

  const wasOnGround = p.onGround;
  p.crouching = crouching;
  p.strafeRoll = lerp(p.strafeRoll || 0, -right * 0.045, clamp(dt * 10, 0, 1));
  moveEntity(p, dt, game.map, wishX, wishZ, spd, wantJump, crouching);
  if (wantJump && wasOnGround && !p.onGround) {
    p.lastJumpTime = game.simTime;
  }

  const hSpd = Math.hypot(p.vx, p.vz);
  if (p.onGround && hSpd > 3.6 && !walking && !crouching) {
    p.stepAcc += hSpd * dt;
    if (p.stepAcc >= 2.2) {
      p.stepAcc = 0;
      SFX.playFootstep(0, game.map.getFloorTex ? game.map.getFloorTex(p.x, p.z, p.y) : 0);
    }
  }

  const holdingPlantUse = !!game.keys['KeyE'] || (game.mouseDown && p.weapon === 'c4' && !game.buyOpen && !game.paused && !game.consoleOpen);
  if (NET.role !== 'CLIENT' && isBombMode()) {
    handlePlantOrDefuse(p, dt, holdingPlantUse);
  }

  // Authentic Counter-Strike Utility Mechanics: Hold LMB (Long) / RMB (Short) / LMB+RMB (Medium), Throw on Release!
  if (w.grenade) {
    const canUse = !game.buyOpen && !game.paused && !game.chatOpen && !game.consoleOpen && !p.actionType;
    const lmb = canUse && !!game.mouseDown;
    const rmb = canUse && !!game.mouseRightDown;
    if (lmb || rmb) {
      const mode = (lmb && rmb) ? 'medium' : (lmb ? 'long' : 'short');
      if (!p.nadePin) {
        p.nadePin = { mode, holdTime: 0 };
        SFX.playPinPull();
      } else {
        p.nadePin.mode = mode;
        p.nadePin.holdTime += dt;
      }
    } else if (p.nadePin) {
      const mode = p.nadePin.mode;
      p.nadePin = null;
      throwGrenade(p, p.weapon, mode, false);
    }
    p._shotHeld = false;
    return;
  } else if (p.nadePin) {
    p.nadePin = null;
  }

  if (game.mouseDown && !game.buyOpen && !game.paused && !game.chatOpen && !game.consoleOpen && !p.actionType && p.weapon !== 'c4') {
    if (w.auto || !p._shotHeld) {
      fireWeapon(p, false);
      p._shotHeld = true;
    }
  } else {
    p._shotHeld = false;
  }
}

function updateCommonEntityTimers(p, dt) {
  p.fireCooldown = Math.max(0, p.fireCooldown - dt);
  p.muzzleTimer = Math.max(0, p.muzzleTimer - dt);
  p.knifeSwing = Math.max(0, p.knifeSwing - dt);
  p.equipTimer = Math.max(0, (p.equipTimer || 0) - dt);
  p.inspectTimer = Math.max(0, (p.inspectTimer || 0) - dt);
  p.spawnProt = Math.max(0, (p.spawnProt || 0) - dt);
  p.swayX = lerp(p.swayX || 0, 0, clamp(dt * 12, 0, 1));
  p.swayY = lerp(p.swayY || 0, 0, clamp(dt * 12, 0, 1));
  p.landDip = lerp(p.landDip || 0, 0, clamp(dt * 10, 0, 1));
  p.eyeH = lerp(p.eyeH != null ? p.eyeH : 1.62, p.crouching ? 1.05 : 1.62, clamp(dt * 14, 0, 1));
  p.punchPitch = lerp(p.punchPitch || 0, 0, clamp(dt * 11, 0, 1));
  p.punchYaw = lerp(p.punchYaw || 0, 0, clamp(dt * 11, 0, 1));
  if (p.sprayResetTimer > 0) {
    p.sprayResetTimer -= dt;
    if (p.sprayResetTimer <= 0) p.sprayShot = 0;
  }
  p.hitFlash = Math.max(0, p.hitFlash - dt);
  p.recoilKick = lerp(p.recoilKick, 0, clamp(dt * 11, 0, 1));
  p.spreadAcc = Math.max(0, p.spreadAcc - dt * 0.24);

  if (p.reloading) {
    const w = WEAPONS[p.weapon];
    p.reloadTimer -= dt;
    p.reloadProgress = 1 - p.reloadTimer / (w ? w.reload : 2);
    if (p.reloadTimer <= 0) {
      p.reloading = false;
      p.reloadProgress = 0;
      if (w) {
        const need = w.mag - (p.ammo[p.weapon] || 0);
        const take = Math.min(need, p.reserve[p.weapon] || 0);
        p.ammo[p.weapon] = (p.ammo[p.weapon] || 0) + take;
        p.reserve[p.weapon] = (p.reserve[p.weapon] || 0) - take;
      }
    }
  }
}

/* ============================================================================
   13. 2D RADAR MINIMAP RENDERER (Auto-drawn from Dust2 Map Geometry)
============================================================================ */
const radarCanvas = document.getElementById('radarCanvas');
const radarCtx = radarCanvas.getContext('2d');
let radarBgCanvas = null;

let radarBounds = { x0: -42, w: 84, z0: -40, h: 88 };
function toRadarX(x) { return ((x - radarBounds.x0) / radarBounds.w) * 160; }
function toRadarY(z) { return ((z - radarBounds.z0) / radarBounds.h) * 160; }

function buildRadarBackground(map) {
  radarBgCanvas = document.createElement('canvas');
  radarBgCanvas.width = 160; radarBgCanvas.height = 160;
  const g = radarBgCanvas.getContext('2d');
  g.fillStyle = '#181c20';
  g.fillRect(0, 0, 160, 160);

  const bnd = map.bounds || { xMin: -38, xMax: 38, zMin: -36, zMax: 44 };
  const pad = 4;
  radarBounds = {
    x0: bnd.xMin - pad, w: (bnd.xMax - bnd.xMin) + pad * 2,
    z0: bnd.zMin - pad, h: (bnd.zMax - bnd.zMin) + pad * 2
  };
  const toRX = toRadarX, toRY = toRadarY;

  g.fillStyle = map.id === 'fy_iceworld' ? '#5e7e94' : (map.id === 'de_aztec' ? '#2c423b' : (map.id === 'aim_map' ? '#4a4c4a' : (map.id === 'awp_lego_2' ? '#2e7d3c' : (map.id === 'de_inferno' ? '#544a42' : '#3c3a32'))));
  g.fillRect(toRX(bnd.xMin), toRY(bnd.zMin), toRX(bnd.xMax) - toRX(bnd.xMin), toRY(bnd.zMax) - toRY(bnd.zMin));

  for (const b of map.boxes) {
    if (!b.solid) continue;
    if (b.tex === TEX_IDS.WATER_SURFACE) {
      g.fillStyle = '#1f646e';
    } else if (b.tex === TEX_IDS.WOOD_BRIDGE) {
      g.fillStyle = '#825a34';
    } else if (b.y2 <= -0.2 && b.y2 >= -2.5) {
      g.fillStyle = '#27251f';
    } else if (b.y2 <= 0.1) {
      continue;
    } else if (b.tex === TEX_IDS.LEGO_YELLOW) {
      g.fillStyle = '#e3b829';
    } else if (b.tex === TEX_IDS.LEGO_RED) {
      g.fillStyle = '#c9382e';
    } else if (b.tex === TEX_IDS.LEGO_BLUE) {
      g.fillStyle = '#2b6dd1';
    } else if (b.y2 > 4.2 && b.y1 < 1.8) {
      g.fillStyle = b.tex === TEX_IDS.ICE_WALL ? '#9fd9f4' : (b.tex === TEX_IDS.BRICK_WALL ? '#7d4430' : '#15191d');
    } else if (b.tex === TEX_IDS.CS2_CRATE_OLIVE) {
      g.fillStyle = '#4e593e';
    } else if (b.tex === TEX_IDS.WOOD_CRATE || b.tex === TEX_IDS.METAL_BLUE) {
      g.fillStyle = '#7c6442';
    } else if (b.tex === TEX_IDS.ICE_WALL) {
      g.fillStyle = '#82c5e6';
    } else if (b.y2 >= 1.4 && b.y2 <= 3.1) {
      g.fillStyle = b.tex === TEX_IDS.AZTEC_GROUND ? '#4b5744' : '#5c5440';
    } else {
      continue;
    }
    g.fillRect(toRX(b.x1), toRY(b.z1), Math.max(1.5, toRX(b.x2) - toRX(b.x1)), Math.max(1.5, toRY(b.z2) - toRY(b.z1)));
  }

  g.strokeStyle = 'rgba(235, 70, 55, 0.45)';
  g.lineWidth = 1.5;
  for (const k of ['A', 'B']) {
    const s = map.sites[k];
    if (!s) continue;
    g.beginPath(); g.arc(toRX(s.x), toRY(s.z), 9, 0, Math.PI * 2); g.stroke();
  }
  g.font = 'bold 12px sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = 'rgba(245, 82, 66, 0.95)';
  if (map.sites.A) g.fillText('A', toRX(map.sites.A.x), toRY(map.sites.A.z));
  if (map.sites.B) g.fillText('B', toRX(map.sites.B.x), toRY(map.sites.B.z));
}

function drawRadar() {
  if (!radarBgCanvas) return;
  const g = radarCtx;
  g.drawImage(radarBgCanvas, 0, 0);
  const toRX = toRadarX, toRY = toRadarY;

  // Active Smoke Clouds on Radar
  for (const sm of game.smokes) {
    g.fillStyle = 'rgba(210, 215, 218, 0.52)';
    g.beginPath(); g.arc(toRX(sm.x), toRY(sm.z), sm.radius * 2.1, 0, Math.PI * 2); g.fill();
  }

  const camEnt = getCameraEntity();
  const cx = toRX(camEnt.x), cy = toRY(camEnt.z);
  g.save();
  g.translate(cx, cy);
  g.rotate(camEnt.yaw);
  g.fillStyle = 'rgba(245, 220, 130, 0.20)';
  g.beginPath(); g.moveTo(0, 0); g.lineTo(-15, -30); g.lineTo(15, -30); g.closePath(); g.fill();
  g.restore();

  if (game.bomb.state === 'PLANTED' || game.bomb.state === 'DROPPED') {
    const bx = toRX(game.bomb.x), by = toRY(game.bomb.z);
    const pulse = 3.2 + Math.sin(game.simTime * 11) * 1.6;
    if (game.bomb.state === 'PLANTED') {
      g.strokeStyle = 'rgba(255, 58, 58, 0.85)';
      g.lineWidth = 1.6;
      g.beginPath(); g.arc(bx, by, pulse + 4.5, 0, Math.PI * 2); g.stroke();
    }
    g.fillStyle = game.bomb.state === 'PLANTED' ? '#ff3b3b' : '#f5c542';
    g.beginPath(); g.arc(bx, by, pulse, 0, Math.PI * 2); g.fill();
  }

  for (const p of game.players) {
    if (!p.alive) continue;
    const isAlly = !isFFA() && (p.team === game.playerTeam);
    let visible = p.isPlayer || isAlly;
    if (!visible) {
      if (p.muzzleTimer > 0) visible = true;
      else if (isFFA()) {
        if (game.me && game.me.alive && canSeeEntity(game.me, p)) visible = true;
      } else {
        for (const a of game.players) {
          if (a.alive && a.team === game.playerTeam && canSeeEntity(a, p)) { visible = true; break; }
        }
      }
    }
    if (!visible) continue;
    const px = toRX(p.x), py = toRY(p.z);
    if (p.isPlayer) {
      g.save();
      g.translate(px, py);
      g.rotate(p.yaw);
      g.fillStyle = '#62ff7a';
      g.beginPath(); g.moveTo(0, -5); g.lineTo(4, 4); g.lineTo(-4, 4); g.closePath(); g.fill();
      g.strokeStyle = '#000'; g.lineWidth = 1; g.stroke();
      g.restore();
    } else {
      g.fillStyle = isAlly ? (p.team === 'CT' ? '#5aa4ff' : '#f4b442') : '#ff4040';
      g.beginPath(); g.arc(px, py, 3.1, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#000'; g.lineWidth = 1; g.stroke();
    }
  }
}

/* --- Fortnite-Style 360° Directional Sound Visualizer --- */
const SOUND_VIS_STYLES = {
  step: { col: '#ffffff', glow: 'rgba(255,255,255,0.65)', life: 0.92, span: 0.21 },
  gun:  { col: '#ff5e2b', glow: 'rgba(255,94,43,0.75)',   life: 1.05, span: 0.25 },
  boom: { col: '#ffd233', glow: 'rgba(255,210,51,0.82)',  life: 1.35, span: 0.34 },
  c4:   { col: '#ff2b44', glow: 'rgba(255,43,68,0.85)',   life: 0.72, span: 0.23 },
  nade: { col: '#57e3ff', glow: 'rgba(87,227,255,0.75)',  life: 1.00, span: 0.22 },
};

function emitSoundPing(kind, x, z, maxDist = 28, ownerId = -1) {
  if (!game.started || game.soundVis === false) return;
  const camEnt = getCameraEntity();
  if (!camEnt) return;
  if (ownerId >= 0 && ownerId === camEnt.id) return;
  const d = dist2D(x, z, camEnt.x, camEnt.z);
  if (d > maxDist || d < 0.35) return;

  const st = SOUND_VIS_STYLES[kind] || SOUND_VIS_STYLES.step;
  const intensity = clamp(1 - (d / maxDist) * 0.72, 0.28, 1.0);

  // Merge/refresh active ping from same owner or nearby same-kind source for smooth live tracking
  for (let i = 0; i < game.soundPings.length; i++) {
    const p = game.soundPings[i];
    if (p.kind !== kind) continue;
    const sameOwner = (ownerId >= 0 && p.ownerId === ownerId);
    const nearSame = (dist2D(p.x, p.z, x, z) < 2.8);
    if (sameOwner || nearSame) {
      p.x = x; p.z = z;
      p.life = st.life; p.maxLife = st.life;
      p.intensity = Math.max(p.intensity * 0.8, intensity);
      return;
    }
  }
  game.soundPings.push({ kind, x, z, ownerId, life: st.life, maxLife: st.life, intensity });
  if (game.soundPings.length > 16) game.soundPings.shift();
}

let _soundVisCanvas = null, _soundVisCtx = null;
function drawSoundVisIcon(ctx, kind, col) {
  ctx.save();
  ctx.fillStyle = col;
  ctx.strokeStyle = 'rgba(0,0,0,0.82)';
  ctx.lineWidth = 1.6;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  if (kind === 'step') {
    // Twin Fortnite-style footprints
    const drawFoot = (ox, oy) => {
      ctx.beginPath();
      ctx.ellipse(ox, oy - 2.3, 2.2, 3.4, 0, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(ox, oy + 2.8, 1.7, 1.8, 0, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
    };
    drawFoot(-3.1, -1.2);
    drawFoot( 3.1,  1.6);
  } else if (kind === 'gun') {
    // Muzzle flash star + bullet silhouette
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 - Math.PI * 0.5;
      const r = (i % 2 === 0) ? 7.4 : 2.9;
      const px = Math.cos(a) * r, py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff5cc';
    ctx.beginPath(); ctx.arc(0, 0, 2.1, 0, Math.PI * 2); ctx.fill();
  } else if (kind === 'boom') {
    // 10-point explosion starburst
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 - Math.PI * 0.5;
      const r = (i % 2 === 0) ? 8.2 : 3.4;
      const px = Math.cos(a) * r, py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(0, 0, 2.5, 0, Math.PI * 2); ctx.fill();
  } else if (kind === 'c4') {
    // C4 pack + pulsing red LED
    ctx.beginPath();
    ctx.rect(-5.6, -4.0, 11.2, 8.0);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(0, 0, 2.2, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = col;
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(-2.5, -4.4); ctx.lineTo(0, -7.2); ctx.lineTo(2.8, -5.8); ctx.stroke();
  } else {
    // Grenade canister + pin ring
    ctx.beginPath();
    ctx.ellipse(0, 1.4, 4.1, 5.2, 0, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
    ctx.beginPath();
    ctx.rect(-2.0, -5.4, 4.0, 2.4);
    ctx.fill(); ctx.stroke();
    ctx.beginPath();
    ctx.arc(3.4, -4.6, 1.8, 0, Math.PI * 2);
    ctx.strokeStyle = col;
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }
  ctx.restore();
}

function drawSoundVisualizer() {
  if (!_soundVisCanvas) {
    _soundVisCanvas = document.getElementById('soundVisCanvas');
    if (_soundVisCanvas) _soundVisCtx = _soundVisCanvas.getContext('2d');
  }
  if (!_soundVisCtx) return;
  const ctx = _soundVisCtx;
  const W = _soundVisCanvas.width, H = _soundVisCanvas.height;
  ctx.clearRect(0, 0, W, H);
  if (!game.started || game.soundVis === false || game.paused || !game.soundPings || game.soundPings.length === 0) return;

  const camEnt = getCameraEntity();
  if (!camEnt) return;

  const cx = W * 0.5, cy = H * 0.5;
  const R = 100;
  const Ri = 123;
  const scopeDim = (camEnt.scopeLevel > 0) ? 0.68 : 1.0;

  for (let i = 0; i < game.soundPings.length; i++) {
    const p = game.soundPings[i];
    const st = SOUND_VIS_STYLES[p.kind] || SOUND_VIS_STYLES.step;
    const t = clamp(p.life / Math.max(0.01, p.maxLife), 0, 1);
    const alpha = clamp(Math.min(1, t * 1.55) * (0.45 + 0.55 * p.intensity) * scopeDim, 0, 1);
    if (alpha <= 0.02) continue;

    const ang = Math.atan2(p.x - camEnt.x, -(p.z - camEnt.z));
    const rel = normAngle(ang - camEnt.yaw);
    const ca = rel - Math.PI * 0.5;
    const halfSpan = st.span * (0.72 + 0.45 * p.intensity);
    const arcW = 3.4 + 3.2 * p.intensity;

    ctx.save();
    ctx.globalAlpha = alpha;

    // Dark outline arc for crisp readability over bright sunlit surfaces
    ctx.strokeStyle = 'rgba(0,0,0,0.62)';
    ctx.lineWidth = arcW + 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(cx, cy, R, ca - halfSpan, ca + halfSpan);
    ctx.stroke();

    // Glowing colored Fortnite directional arc
    ctx.shadowColor = st.glow;
    ctx.shadowBlur = 10;
    ctx.strokeStyle = st.col;
    ctx.lineWidth = arcW;
    ctx.beginPath();
    ctx.arc(cx, cy, R, ca - halfSpan, ca + halfSpan);
    ctx.stroke();

    // Bright center highlight core
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = Math.max(1.2, arcW * 0.34);
    ctx.beginPath();
    ctx.arc(cx, cy, R, ca - halfSpan * 0.58, ca + halfSpan * 0.58);
    ctx.stroke();

    // Custom vector icon positioned outside the arc peak
    const ix = cx + Math.cos(ca) * Ri;
    const iy = cy + Math.sin(ca) * Ri;
    ctx.translate(ix, iy);
    const sc = 0.85 + 0.25 * p.intensity;
    ctx.scale(sc, sc);
    drawSoundVisIcon(ctx, p.kind, st.col);
    ctx.restore();
  }
}

/* ============================================================================
   14. HUD, AUTHENTIC CS:SOURCE BUY MENU, RADIO, CONSOLE & SCOREBOARD UI
============================================================================ */
const DOM = {
  canvas: document.getElementById('gameCanvas'),
  hud: document.getElementById('hudLayer'),
  crosshair: document.getElementById('crosshair'),
  chTop: document.getElementById('chTop'),
  chBot: document.getElementById('chBot'),
  chLeft: document.getElementById('chLeft'),
  chRight: document.getElementById('chRight'),
  hitmarker: document.getElementById('hitmarker'),
  awpScope: document.getElementById('awpScope'),
  flashOverlay: document.getElementById('flashOverlay'),
  damageVignette: document.getElementById('damageVignette'),
  callout: document.getElementById('calloutLabel'),
  modeWidget: document.getElementById('modeWidget'),
  modeWidgetTitle: document.getElementById('modeWidgetTitle'),
  modeWidgetBody: document.getElementById('modeWidgetBody'),
  scoreCT: document.getElementById('scoreCT'),
  scoreT: document.getElementById('scoreT'),
  pipsCT: document.getElementById('pipsCT'),
  pipsT: document.getElementById('pipsT'),
  roundPhase: document.getElementById('roundPhase'),
  timerText: document.getElementById('timerText'),
  buyHint: document.getElementById('buyZoneHint'),
  pointerHint: document.getElementById('pointerHint'),
  killfeed: document.getElementById('killfeed'),
  radioMenu: document.getElementById('radioMenu'),
  radioMenuTitle: document.getElementById('radioMenuTitle'),
  radioMenuItems: document.getElementById('radioMenuItems'),
  radioLog: document.getElementById('radioLog'),
  bannerMain: document.getElementById('bannerMain'),
  bannerSub: document.getElementById('bannerSub'),
  hoverTag: document.getElementById('hoverTag'),
  actionPrompt: document.getElementById('actionPrompt'),
  progressWrap: document.getElementById('progressWrap'),
  progressLabel: document.getElementById('progressLabel'),
  progressFill: document.getElementById('progressFill'),
  hpBox: document.getElementById('hpBox'),
  hpVal: document.getElementById('hpVal'),
  armorIcon: document.getElementById('armorIcon'),
  armorVal: document.getElementById('armorVal'),
  defuseHudBadge: document.getElementById('defuseHudBadge'),
  netGraph: document.getElementById('netGraph'),
  moneyBox: document.getElementById('moneyBox'),
  weaponNameHud: document.getElementById('weaponNameHud'),
  ammoClip: document.getElementById('ammoClip'),
  ammoRes: document.getElementById('ammoRes'),
  slots: [null, document.getElementById('slot1'), document.getElementById('slot2'), document.getElementById('slot3'), document.getElementById('slot4'), document.getElementById('slot5')],
  specBar: document.getElementById('specBar'),
  specName: document.getElementById('specName'),
  startModal: document.getElementById('startModal'),
  buyModal: document.getElementById('buyModal'),
  buyMoney: document.getElementById('buyMoney'),
  buyCats: document.getElementById('buyCats'),
  buyGrid: document.getElementById('buyGrid'),
  buyPreview: document.getElementById('buyPreview'),
  scoreboardModal: document.getElementById('scoreboardModal'),
  sbRoundInfo: document.getElementById('sbRoundInfo'),
  sbCTScore: document.getElementById('sbCTScore'),
  sbTScore: document.getElementById('sbTScore'),
  sbCTBody: document.getElementById('sbCTBody'),
  sbTBody: document.getElementById('sbTBody'),
  pauseModal: document.getElementById('pauseModal'),
  consoleModal: document.getElementById('consoleModal'),
  consoleOutput: document.getElementById('consoleOutput'),
  consoleInput: document.getElementById('consoleInput'),
  netBadge: document.getElementById('netBadge'),
};

function addKillfeed(killer, victim, wId, hs, fromNet = false, wb = false, ns = false) {
  if (NET.role === 'HOST' && !fromNet) {
    NET.broadcastEvent({ type: 'KILLFEED', killerId: killer ? killer.id : -1, victimId: victim.id, wId, hs, wb, ns });
  }
  const el = document.createElement('div');
  const isMine = (killer && killer.isPlayer) || (victim && victim.isPlayer);
  el.className = 'kf-item' + (isMine ? ' mine' : '');
  const kHtml = killer ? `<span class="${killer.team === 'CT' ? 'kf-ct' : 'kf-t'}">${fmtPlayerName(killer.name)}</span>` : '';
  const wName = (WEAPONS[wId] && (WEAPONS[wId].short || WEAPONS[wId].name)) || wId.toUpperCase();
  const wbHtml = wb ? `<span class="kf-wb">🧱WB</span>` : '';
  const nsHtml = ns ? `<span class="kf-ns">⚡NS</span>` : '';
  const hsHtml = hs ? `<span class="kf-hs">⌖HS</span>` : '';
  const vHtml = `<span class="${victim.team === 'CT' ? 'kf-ct' : 'kf-t'}">${fmtPlayerName(victim.name)}</span>`;
  el.innerHTML = `${kHtml}<span class="kf-wpn">${wName}</span>${nsHtml}${wbHtml}${hsHtml}${vHtml}`;
  DOM.killfeed.appendChild(el);
  while (DOM.killfeed.children.length > 6) DOM.killfeed.firstChild.remove();
  setTimeout(() => el.remove(), 5500);
}

function addRadio(msg, fromNet = false) {
  if (NET.role === 'HOST' && !fromNet) {
    NET.broadcastEvent({ type: 'RADIO', msg });
  }
  const el = document.createElement('div');
  el.className = 'radio-msg';
  el.textContent = msg;
  DOM.radioLog.appendChild(el);
  while (DOM.radioLog.children.length > 5) DOM.radioLog.firstChild.remove();
  setTimeout(() => el.remove(), 7000);
}

function showBanner(main, sub = '', dur = 3.0, fromNet = false) {
  if (NET.role === 'HOST' && !fromNet) {
    NET.broadcastEvent({ type: 'BANNER', main, sub, dur });
  }
  DOM.bannerMain.textContent = main;
  DOM.bannerMain.style.display = 'block';
  DOM.bannerSub.textContent = sub;
  DOM.bannerSub.style.display = sub ? 'block' : 'none';
  game.bannerTimer = dur;
}

const BUY_CATEGORIES = [
  { id: 1, name: 'Pistolets',     items: ['glock', 'usp', 'deagle', 'elites'] },
  { id: 2, name: 'Fusils Pompe',  items: ['m3', 'xm1014'] },
  { id: 3, name: 'Mitraillettes', items: ['mp5', 'ump45', 'p90'] },
  { id: 4, name: 'Fusils',        items: ['galil', 'famas', 'ak47', 'm4a1', 'scout', 'sg552', 'aug', 'awp'] },
  { id: 5, name: 'Mitrailleuses', items: ['m249'] },
  { id: 6, name: 'Équipement',    items: ['kevlar', 'kevlar_helm', 'he', 'flash', 'smoke', 'molotov', 'defuse'] },
];

function getBuyItemsForCategory(catId, team) {
  if (isPistolRule() && catId !== 1 && catId !== 6) return [];
  const cat = BUY_CATEGORIES.find(c => c.id === catId) || BUY_CATEGORIES[3];
  return cat.items.filter(key => {
    if (key === 'defuse') return team === 'CT';
    if (key === 'kevlar' || key === 'kevlar_helm') return true;
    const w = WEAPONS[key];
    if (!w) return false;
    if (game.arsenalRule === 'classic' && w.team !== 'BOTH' && w.team !== team) return false;
    return true;
  });
}

function applyBuyItem(p, key) {
  if (!p || !p.alive || !isInBuyZone(p)) return false;
  let cost = 0, owned = false;
  if (key === 'kevlar') {
    cost = 650;
    owned = (p.armor >= 100);
  } else if (key === 'kevlar_helm') {
    cost = p.armor >= 100 && p.helmet ? 0 : (p.armor >= 50 && !p.helmet ? 350 : 1000);
    owned = (p.armor >= 100 && p.helmet);
  } else if (key === 'defuse') {
    if (p.team !== 'CT') return false;
    cost = 200; owned = p.defuseKit;
  } else if (WEAPONS[key]) {
    const w = WEAPONS[key];
    if (isPistolRule() && w.slot === 1) return false;
    if (game.arsenalRule === 'classic' && w.team !== 'BOTH' && w.team !== p.team) return false;
    cost = w.cost;
    owned = (p.primary === key || p.secondary === key || p.grenades.includes(key));
  } else return false;

  if (owned || (!game.unlimitedMoney && p.money < cost)) return false;
  if (!game.unlimitedMoney) p.money -= cost;
  else p.money = 99999;

  if (key === 'kevlar') { p.armor = 100; }
  else if (key === 'kevlar_helm') { p.armor = 100; p.helmet = true; }
  else if (key === 'defuse') { p.defuseKit = true; }
  else { giveWeapon(p, key, WEAPONS[key].slot <= 2); }

  if (p.isPlayer) {
    // Remember for F2 Rebuy
    if (!game.lastBuySet.includes(key)) {
      if (WEAPONS[key] && WEAPONS[key].slot === 1) {
        game.lastBuySet = game.lastBuySet.filter(k => !(WEAPONS[k] && WEAPONS[k].slot === 1));
      }
      if (WEAPONS[key] && WEAPONS[key].slot === 2) {
        game.lastBuySet = game.lastBuySet.filter(k => !(WEAPONS[k] && WEAPONS[k].slot === 2));
      }
      game.lastBuySet.push(key);
    }
  }
  return true;
}

function executeBuyItem(key) {
  const p = game.me;
  if (!p || !isInBuyZone(p)) {
    addRadio('Vous n\'êtes plus dans la zone d\'achat !', true);
    toggleBuyMenu(false);
    return false;
  }
  if (NET.role === 'CLIENT') {
    if (applyBuyItem(p, key)) {
      NET.sendEvent({ type: 'BUY', item: key });
      SFX.playBuy();
      if (game.buyOpen) renderBuyMenu();
      updateHUD(true);
      return true;
    }
  } else if (applyBuyItem(p, key)) {
    SFX.playBuy();
    if (game.buyOpen) renderBuyMenu();
    updateHUD(true);
    return true;
  }
  return false;
}

function applySellItem(p, key) {
  if (!p || !p.alive || !isInBuyZone(p)) return 0;
  let refund = 0;
  const defaultPistol = (p.team === 'CT') ? 'usp' : 'glock';

  if (key === 'kevlar') {
    if (p.armor <= 0) return 0;
    refund = p.helmet ? Math.round(650 * clamp(p.armor / 100, 0, 1) + 350) : Math.round(650 * clamp(p.armor / 100, 0, 1));
    p.armor = 0;
    p.helmet = false;
  } else if (key === 'kevlar_helm') {
    if (p.armor <= 0 && !p.helmet) return 0;
    refund = Math.round(650 * clamp(p.armor / 100, 0, 1) + (p.helmet ? 350 : 0));
    p.armor = 0;
    p.helmet = false;
  } else if (key === 'defuse') {
    if (!p.defuseKit) return 0;
    refund = 200;
    p.defuseKit = false;
  } else if (WEAPONS[key]) {
    const w = WEAPONS[key];
    if (p.primary === key) {
      refund = w.cost || 0;
      p.primary = null;
      delete p.ammo[key];
      delete p.reserve[key];
      if (p.weapon === key) {
        p.scopeLevel = 0;
        p.reloading = false;
        switchWeapon(p, p.secondary || 'knife');
      }
    } else if (p.secondary === key) {
      if (key === defaultPistol) return 0; // Pistolet gratuit de base non vendable
      refund = w.cost || 0;
      const wasActive = (p.weapon === key);
      delete p.ammo[key];
      delete p.reserve[key];
      p.secondary = null;
      giveWeapon(p, defaultPistol, wasActive);
    } else if (p.grenades.includes(key)) {
      const idx = p.grenades.indexOf(key);
      if (idx === -1) return 0;
      p.grenades.splice(idx, 1);
      refund = w.cost || 0;
      if (p.weapon === key) {
        p.nadePin = null;
        switchWeapon(p, p.primary || p.secondary || 'knife');
      }
    } else return 0;
  } else return 0;

  if (!game.unlimitedMoney) p.money = Math.min(16000, p.money + refund);
  else p.money = 99999;

  if (p.isPlayer && Array.isArray(game.lastBuySet)) {
    game.lastBuySet = game.lastBuySet.filter(k => k !== key);
  }
  return refund;
}

function executeSellItem(key) {
  const p = game.me;
  if (!p || !isInBuyZone(p)) {
    addRadio('Impossible de vendre hors de la zone d\'achat !', true);
    toggleBuyMenu(false);
    return false;
  }
  const refund = applySellItem(p, key);
  if (refund > 0) {
    if (NET.role === 'CLIENT') NET.sendEvent({ type: 'SELL', item: key });
    SFX.playUIClick();
    SFX.playBuy();
    const label = (key === 'kevlar' ? 'Gilet Kevlar' : (key === 'kevlar_helm' ? 'Kevlar + Casque' : (key === 'defuse' ? 'Kit Désamorçage' : ((WEAPONS[key] && WEAPONS[key].name) || key))));
    addRadio(`💸 Vendu : ${label}${game.unlimitedMoney ? '' : ` (+$${refund})`}`, true);
    if (game.buyOpen) renderBuyMenu();
    updateHUD(true);
    return true;
  }
  return false;
}

function applyBuyDropItem(p, key) {
  if (!p || !p.alive || !isInBuyZone(p)) return false;
  const w = WEAPONS[key];
  if (!w || w.slot > 2 || w.grenade || w.melee) return false;
  if (isPistolRule() && w.slot === 1) return false;
  if (game.arsenalRule === 'classic' && w.team !== 'BOTH' && w.team !== p.team) return false;
  const cost = w.cost || 0;
  if (!game.unlimitedMoney && p.money < cost) return false;
  if (!game.unlimitedMoney) p.money -= cost;
  else p.money = 99999;

  if (NET.role !== 'CLIENT') {
    const eye = getEyePos(p);
    const fx = Math.sin(p.yaw), fz = -Math.cos(p.yaw);
    game.droppedWeapons.push({
      id: game.nextDropId++,
      wId: key,
      ammo: w.mag,
      reserve: w.res,
      x: p.x + fx * 0.85,
      y: eye.y - 0.30,
      z: p.z + fz * 0.85,
      vx: fx * 5.6 + p.vx * 0.25,
      vy: 2.3,
      vz: fz * 5.6 + p.vz * 0.25,
      yaw: p.yaw,
    });
    if (game.droppedWeapons.length > 22) game.droppedWeapons.shift();
  }
  return true;
}

function executeBuyDropItem(key) {
  const p = game.me;
  if (!p || !isInBuyZone(p)) {
    addRadio('Vous n\'êtes plus dans la zone d\'achat !', true);
    toggleBuyMenu(false);
    return false;
  }
  if (applyBuyDropItem(p, key)) {
    if (NET.role === 'CLIENT') NET.sendEvent({ type: 'BUY_DROP', item: key });
    SFX.playBuy();
    SFX.playPickup();
    const w = WEAPONS[key];
    addRadio(`🎁 ${p.name} a acheté & donné : ${w ? (w.short || w.name) : key} (au sol pour un allié !)`, false);
    if (game.buyOpen) renderBuyMenu();
    updateHUD(true);
    return true;
  }
  return false;
}

function quickFullBuy() {
  const p = game.me;
  if (!p || !p.alive || !isInBuyZone(p)) {
    addRadio('Achat rapide disponible uniquement dans la zone de spawn !', true);
    return;
  }
  const order = [
    'kevlar_helm',
    ...(p.team === 'CT' ? ['defuse', 'm4a1', 'famas', 'ump45', 'mp5'] : ['ak47', 'galil', 'ump45', 'mp5']),
    'deagle', 'he', 'flash', 'smoke', 'molotov'
  ];
  let bought = 0;
  for (const item of order) {
    if (WEAPONS[item] && WEAPONS[item].slot === 1 && p.primary) continue;
    if (executeBuyItem(item)) bought++;
  }
  if (bought > 0) addRadio(`⚡ Autobuy [F1] : ${bought} équipement(s) acheté(s) !`, true);
}

function rebuyLastLoadout() {
  const p = game.me;
  if (!p || !p.alive || !isInBuyZone(p)) return;
  if (!game.lastBuySet || game.lastBuySet.length === 0) {
    quickFullBuy();
    return;
  }
  let bought = 0;
  for (const item of game.lastBuySet.slice()) {
    if (executeBuyItem(item)) bought++;
  }
  if (bought > 0) addRadio(`↺ Rebuy [F2] : ${bought} objet(s) racheté(s) !`, true);
}

function renderBuyPreview(key) {
  const box = DOM.buyPreview;
  if (!key) return;
  if (key === 'kevlar' || key === 'kevlar_helm' || key === 'defuse') {
    const info = {
      kevlar:      { t: 'Gilet Kevlar', d: 'Réduit fortement les dégâts au torse et élimine le flinch de visée.', m: 'Armure : 100 • Prix : $650' },
      kevlar_helm: { t: 'Kevlar + Casque', d: 'Protection intégrale torse + tête contre les pistolets, SMG et M4A1.', m: 'Armure : 100 + Casque • Prix : $1000' },
      defuse:      { t: 'Kit de Désamorçage', d: 'Indispensable en CT : réduit le temps de désamorçage C4 de 8.5s à 4.5s !', m: 'Réservé CT • Prix : $200' },
    }[key];
    box.innerHTML = `<div class="buy-prev-title">${info.t}</div><div class="buy-prev-sub">${info.d}</div><div class="buy-prev-meta"><div>${info.m}</div><div style="color:#ff9e7a;margin-top:4px;">Clic droit sur un objet équipé : Vendre &amp; rembourser</div></div>`;
    return;
  }
  const w = WEAPONS[key];
  if (!w) return;
  const dmgPct = clamp((w.pellets ? w.dmg * 4.2 : w.dmg) / 115 * 100, 12, 100);
  const rpmPct = clamp(w.rpm / 850 * 100, 10, 100);
  const accPct = clamp((1 - w.spread / 0.08) * 100, 15, 100);
  const penPct = clamp(w.pen * 100, 15, 100);
  const bar = (lbl, pct) => `<div class="stat-row"><span>${lbl}</span><div class="stat-bar-bg"><div class="stat-bar-fill" style="width:${pct.toFixed(0)}%"></div></div></div>`;
  box.innerHTML = `
    <div class="buy-prev-title">${w.name}</div>
    <div class="buy-prev-sub">${w.desc || ''}</div>
    ${w.grenade ? '' : bar('Puissance / Dégâts', dmgPct) + bar('Cadence de tir', rpmPct) + bar('Précision', accPct) + bar('Pénétration Armure', penPct)}
    <div class="buy-prev-meta">
      <div>Prix : <strong style="color:#84e67e;">${game.unlimitedMoney ? 'GRATUIT ($∞)' : '$' + w.cost}</strong></div>
      ${w.mag > 0 ? `<div>Chargeur : <strong>${w.mag} / ${w.res}</strong></div>` : ''}
      ${w.killReward ? `<div>Prime d'élimination : <strong style="color:#f5cc62;">$${w.killReward}</strong></div>` : ''}
      ${!w.grenade && w.slot <= 2 ? `<div style="color:#7dd3fc;margin-top:4px;">🎁 Ctrl + Clic : Acheter &amp; Drop à un pote</div>` : ''}
      <div style="color:#ff9e7a;margin-top:2px;">💸 Clic droit si équipé : Vendre &amp; rembourser</div>
    </div>
  `;
}

function renderBuyMenu() {
  const p = game.me;
  if (!p) return;
  if (DOM.buyModal && !DOM.buyModal._ctxBound) {
    DOM.buyModal._ctxBound = true;
    DOM.buyModal.oncontextmenu = (e) => e.preventDefault();
  }
  if (isPistolRule() && game.buyCat !== 1 && game.buyCat !== 6) game.buyCat = 1;
  DOM.buyMoney.textContent = game.unlimitedMoney ? '$∞ (ILLIMITÉ)' : `$${p.money}`;

  // Column 1: Numbered Categories
  DOM.buyCats.innerHTML = '';
  for (const cat of BUY_CATEGORIES) {
    const restricted = isPistolRule() && cat.id !== 1 && cat.id !== 6;
    const b = document.createElement('button');
    b.className = 'buy-cat-btn' + (game.buyCat === cat.id ? ' active' : '');
    if (restricted) { b.style.opacity = '0.35'; b.disabled = true; }
    b.innerHTML = `<span class="bnum">${cat.id}</span><span>${cat.name}</span>`;
    b.onclick = () => { if (restricted) return; SFX.playUIClick(); game.buyCat = cat.id; renderBuyMenu(); };
    DOM.buyCats.appendChild(b);
  }

  // Column 2: Items in Active Category
  const items = getBuyItemsForCategory(game.buyCat, p.team);
  const defaultPistol = (p.team === 'CT') ? 'usp' : 'glock';
  DOM.buyGrid.innerHTML = '';
  if (items.length > 0) renderBuyPreview(items[0]);

  items.forEach((key, idx) => {
    let name, cost, desc, owned = false;
    if (key === 'kevlar') {
      name = 'Gilet Kevlar'; cost = 650; desc = 'Armure 100 (torse)'; owned = (p.armor >= 100);
    } else if (key === 'kevlar_helm') {
      name = 'Kevlar + Casque'; cost = p.armor >= 100 && p.helmet ? 0 : (p.armor >= 50 && !p.helmet ? 350 : 1000);
      desc = 'Armure 100 + protection tête'; owned = (p.armor >= 100 && p.helmet);
    } else if (key === 'defuse') {
      name = 'Kit de Désamorçage'; cost = 200; desc = 'Désamorce la C4 en 4.5s'; owned = p.defuseKit;
    } else {
      const w = WEAPONS[key];
      name = (key === 'molotov' && p.team === 'CT') ? 'Grenade Incendiaire' : w.name;
      cost = w.cost; desc = w.desc || '';
      owned = (p.primary === key || p.secondary === key || p.grenades.includes(key));
    }

    const canSell = owned && key !== defaultPistol;
    const canDropBuy = !!(WEAPONS[key] && WEAPONS[key].slot <= 2 && !WEAPONS[key].grenade && (game.unlimitedMoney || p.money >= cost));
    const btn = document.createElement('button');
    const canAfford = (game.unlimitedMoney || p.money >= cost) && !owned;
    btn.className = 'buy-item' + (owned ? ' owned' : (!canAfford ? ' disabled' : ''));
    const priceLabel = owned ? (canSell ? '✓ Équipé (Clic D: Vendre)' : '✓ De base') : (game.unlimitedMoney ? 'GRATUIT' : '$' + cost);
    btn.innerHTML = `<div class="buy-top"><span><span class="buy-key">[${idx + 1}]</span>${name}</span><span class="buy-price">${priceLabel}</span></div><div class="buy-desc">${desc}</div>`;
    btn.title = [canDropBuy ? 'Ctrl + Clic : Acheter & Drop à un pote' : '', canSell ? 'Clic droit : Vendre & rembourser' : ''].filter(Boolean).join(' • ');
    btn.onmouseenter = () => renderBuyPreview(key);
    btn.onclick = (e) => {
      if ((e.ctrlKey || e.metaKey) && canDropBuy) { executeBuyDropItem(key); return; }
      if (canAfford) executeBuyItem(key);
    };
    btn.oncontextmenu = (e) => { e.preventDefault(); if (canSell) executeSellItem(key); };
    DOM.buyGrid.appendChild(btn);
  });
}

function toggleBuyMenu(force) {
  if (!game.started || !game.me || !game.me.alive) return;
  const next = (force !== undefined) ? force : !game.buyOpen;
  if (next && !isInBuyZone(game.me)) {
    const msg = (game.gameMode === 'gungame' || game.gameMode === 'scoutz' || isAwpRule() || game.gameMode === 'zombie')
      ? 'Menu d\'achat désactivé dans ce mode / règle.'
      : 'Zone d\'achat expirée ou hors du spawn.';
    addRadio(msg, true);
    return;
  }
  game.buyOpen = next;
  game.buyAwaitSubKey = false;
  DOM.buyModal.classList.toggle('open', next);
  if (next) {
    SFX.playUIClick();
    closeRadioMenu();
    renderBuyMenu();
    if (document.pointerLockElement) document.exitPointerLock();
  } else {
    requestLock();
  }
}

function togglePause(force) {
  if (!game.started) return;
  const next = (force !== undefined) ? force : !game.paused;
  game.paused = next;
  DOM.pauseModal.classList.toggle('open', next);
  if (next) {
    SFX.playUIClick();
    closeRadioMenu();
    if (game.buyOpen) { game.buyOpen = false; DOM.buyModal.classList.remove('open'); }
    const pqc = document.getElementById('pauseQuickChange');
    if (pqc) pqc.style.display = (NET.role === 'CLIENT') ? 'none' : 'flex';
    const rlb = document.getElementById('returnLobbyBtn');
    if (rlb) rlb.style.display = (NET.role === 'HOST') ? 'block' : 'none';
    const pms = document.getElementById('pauseMapSelect');
    if (pms) pms.value = game.mapId;
    const pmd = document.getElementById('pauseModeSelect');
    if (pmd) pmd.value = game.gameMode;
    if (document.pointerLockElement) document.exitPointerLock();
  } else {
    requestLock();
  }
}

function openRadioMenu(groupKey) {
  const m = RADIO_MENUS[groupKey];
  if (!m) return;
  game.radioMenuKey = groupKey;
  DOM.radioMenuTitle.textContent = m.title;
  DOM.radioMenuItems.innerHTML = m.items.map(it =>
    `<div class="radio-opt"><span>${it.key}.</span>${it.text} <small style="color:#a8b29a;">(${it.fr})</small></div>`
  ).join('') + `<div class="radio-opt exit"><span>0.</span>Fermer</div>`;
  DOM.radioMenu.style.display = 'block';
  SFX.playUIClick();
}
function closeRadioMenu() {
  game.radioMenuKey = null;
  DOM.radioMenu.style.display = 'none';
}

/* --- CS:Source Developer Console --- */
function conLog(text, cls = '') {
  const div = document.createElement('div');
  div.className = 'con-line' + (cls ? ' ' + cls : '');
  div.textContent = text;
  DOM.consoleOutput.appendChild(div);
  DOM.consoleOutput.scrollTop = DOM.consoleOutput.scrollHeight;
}
function toggleConsole(force) {
  const next = (force !== undefined) ? force : !game.consoleOpen;
  game.consoleOpen = next;
  DOM.consoleModal.classList.toggle('open', next);
  if (next) {
    game.keys = {};
    if (document.pointerLockElement) document.exitPointerLock();
    setTimeout(() => DOM.consoleInput.focus(), 10);
  } else {
    DOM.consoleInput.blur();
    if (game.started && !game.paused && !game.buyOpen) requestLock();
  }
}
function execConsoleCommand(raw) {
  const line = (raw || '').trim();
  if (!line) return;
  conLog('] ' + line, 'cmd');
  const parts = line.split(/\s+/);
  const cmd = parts[0].toLowerCase();
  const arg = parts[1];

  if (cmd === 'help') {
    conLog('Commandes CS:Source disponibles :', 'ok');
    conLog('  map <de_dust2|de_mirage|de_inferno|de_aztec|fy_iceworld|aim_map|aim_botz|awp_lego_2|custom_forge> - Changer de carte !');
    conLog('  mode <5v5|2v2|1v1_inf|dm|gungame|zombie> - Changer de mode de jeu !');
    conLog('  net_graph 0|1         - Affiche FPS, frame ms, ping & tickrate');
    conLog('  sv_gravity <val>      - Gravité (défaut: 22, low-grav: 8.4)');
    conLog('  fov <65..105>         - Champ de vision caméra');
    conLog('  thirdperson / firstperson - Caméra 3e / 1re personne (raccourci F5)');
    conLog('  spectate / spec_freecam / spec_xray 0|1 / spec_trails 0|1 - Spectateur Pro v16');
    conLog('  sv_grenade_trajectory 0|1 - Affiche trajectoires de grenades même en vie (Solo)');
    conLog('  forge                 - Ouvre l\'Éditeur de Map 3D Forge (Hammer Lite)');
    conLog('  sensitivity <0.2..4>  - Sensibilité souris');
    conLog('  mp_restartgame 1      - Relance immédiatement le match');
    conLog('  bot_difficulty <0..3> - 0:Facile 1:Normal 2:Difficile 3:Expert');
    conLog('  bot_kick              - Retire tous les bots (Solo/Hôte)');
    conLog('  cl_dynamiccrosshair 0|1 - Viseur statique ou dynamique');
    conLog('  impulse 101           - $16000 instantané (Solo uniquement)');
    conLog('  god                   - Invincibilité (Solo uniquement)');
    conLog('  status / clear        - Infos serveur / efface la console');
    conLog('  --- Vidéo v13 ---', 'ok');
    conLog('  mat_quality ultra|high|perf - Qualité graphique');
    conLog('  mat_postprocess 0|1   - Active/désactive tout le post-processing');
    conLog('  r_bloom 0|1 / r_godrays 0|1 / r_cinematic 0|1 - Effets individuels');
    conLog('  r_dynres 0|1          - Résolution dynamique (garde 60 FPS)');
    conLog('  r_renderscale 0.4..1  - Échelle de rendu fixe (0 = auto)');
    conLog('  r_autoquality 0|1     - Baisse auto de qualité si le PC rame');
    conLog('  r_info                - Infos moteur de rendu (WebGL, MSAA, résolution)');
  } else if (cmd === 'clear') {
    DOM.consoleOutput.innerHTML = '';
  } else if (cmd === 'forge' || cmd === 'editor') {
    toggleConsole(false);
    FORGE.open();
    conLog('Éditeur 3D Forge ouvert !', 'ok');
  } else if (cmd === 'spectate' || cmd === 'spec') {
    enterSpectatorCasterMode();
    conLog('Mode Spectateur Caster activé (Free-Cam + X-Ray + Trajectoires) !', 'ok');
  } else if (cmd === 'spec_freecam') {
    toggleFreeCam(arg !== undefined ? arg !== '0' : undefined);
    conLog(`spec_freecam = ${game.specFreeCam ? 1 : 0}`, 'ok');
  } else if (cmd === 'spec_xray') {
    toggleSpecXray(arg !== undefined ? arg !== '0' : undefined);
    conLog(`spec_xray = ${game.specXray ? 1 : 0}`, 'ok');
  } else if (cmd === 'spec_trails') {
    toggleSpecTrails(arg !== undefined ? arg !== '0' : undefined);
    conLog(`spec_trails = ${game.specTrails ? 1 : 0}`, 'ok');
  } else if (cmd === 'sv_grenade_trajectory') {
    game.svGrenadeTraj = arg !== '0';
    conLog(`sv_grenade_trajectory = ${game.svGrenadeTraj ? 1 : 0} (aperçu & arcs en vie)`, 'ok');
  } else if (cmd === 'thirdperson' || cmd === 'tps') {
    toggleThirdPerson(true);
    conLog('Caméra : 3e personne (TPS) activée ! ([F5] pour basculer)', 'ok');
  } else if (cmd === 'firstperson' || cmd === 'fps') {
    toggleThirdPerson(false);
    conLog('Caméra : 1re personne (FPS) activée !', 'ok');
  } else if (cmd === 'net_graph' || cmd === 'cl_showfps') {
    game.showNetGraph = arg !== '0';
    syncSettingsUI(); saveSettings();
    conLog(`net_graph = ${game.showNetGraph ? 1 : 0}`, 'ok');
  } else if (cmd === 'sv_gravity') {
    const v = parseFloat(arg);
    if (!isNaN(v)) {
      game.gravity = v > 60 ? clamp(v / 36.36, 3, 45) : clamp(v, 3, 45);
      conLog(`sv_gravity réglée à ${game.gravity.toFixed(1)} (équiv. Source ${Math.round(game.gravity * 36.36)})`, 'ok');
    } else conLog(`sv_gravity actuelle : ${game.gravity.toFixed(1)}`);
  } else if (cmd === 'fov') {
    const v = parseInt(arg, 10);
    if (!isNaN(v)) { game.fov = clamp(v, 65, 105); syncSettingsUI(); saveSettings(); conLog(`fov = ${game.fov}°`, 'ok'); }
    else conLog(`fov = ${game.fov}°`);
  } else if (cmd === 'sensitivity') {
    const v = parseFloat(arg);
    if (!isNaN(v)) { game.sensitivity = clamp(v, 0.2, 4.0); syncSettingsUI(); saveSettings(); conLog(`sensitivity = ${game.sensitivity.toFixed(2)}`, 'ok'); }
    else conLog(`sensitivity = ${game.sensitivity.toFixed(2)}`);
  } else if (cmd === 'cl_dynamiccrosshair') {
    game.chDynamic = arg !== '0';
    syncSettingsUI(); saveSettings();
    conLog(`cl_dynamiccrosshair = ${game.chDynamic ? 1 : 0}`, 'ok');
  } else if (cmd === 'mp_restartgame') {
    if (NET.role === 'CLIENT') conLog('Seul l\'hôte peut relancer la partie.', 'err');
    else { initMatch(); conLog('Match relancé !', 'ok'); }
  } else if (cmd === 'bot_difficulty') {
    const mapD = ['easy', 'normal', 'hard', 'expert'];
    const idx = parseInt(arg, 10);
    if (mapD[idx]) { game.difficulty = mapD[idx]; conLog(`bot_difficulty = ${game.difficulty}`, 'ok'); }
    else conLog('Usage: bot_difficulty 0 (facile) | 1 (normal) | 2 (difficile) | 3 (expert)', 'err');
  } else if (cmd === 'bot_kick') {
    if (NET.role === 'CLIENT') conLog('Seul l\'hôte peut expulser les bots.', 'err');
    else {
      game.players = game.players.filter(pl => pl.isPlayer || pl.isRemote);
      game.players.forEach((pl, i) => pl.id = i);
      conLog('Tous les bots ont été expulsés.', 'ok');
    }
  } else if (cmd === 'impulse' && arg === '101') {
    if (NET.role !== 'SOLO' || !game.me) conLog('Cheat autorisé en mode Solo uniquement.', 'err');
    else { game.me.money = 16000; updateHUD(true); conLog('impulse 101 : +$16000 !', 'ok'); }
  } else if (cmd === 'god') {
    if (NET.role !== 'SOLO') conLog('Cheat autorisé en mode Solo uniquement.', 'err');
    else { game.godMode = !game.godMode; conLog(`godmode = ${game.godMode ? 'ON' : 'OFF'}`, 'ok'); }
  } else if (cmd === 'map' || cmd === 'changelevel') {
    if (NET.role === 'CLIENT') conLog('Seul l\'hôte peut changer la carte.', 'err');
    else if (!arg || !MAP_CATALOG.some(m => m.id === arg)) conLog('Maps disponibles : ' + MAP_CATALOG.map(m => m.id).join(', '), 'err');
    else { loadMap(arg); if (game.started) initMatch(); conLog(`Carte changée : ${arg}`, 'ok'); }
  } else if (cmd === 'mode') {
    if (NET.role === 'CLIENT') conLog('Seul l\'hôte peut changer le mode.', 'err');
    else if (!arg || !MODE_LABELS[arg]) conLog('Modes : 5v5, 2v2, 1v1_inf, dm, gungame, zombie', 'err');
    else { selectGameModeUI(arg); if (game.started) initMatch(); conLog(`Mode changé : ${MODE_LABELS[arg]}`, 'ok'); }
  } else if (cmd === 'mat_quality' || cmd === 'gfx') {
    if (['ultra', 'high', 'perf'].includes(arg)) { game.gfxQuality = arg; syncSettingsUI(); saveSettings(); conLog(`mat_quality = ${arg}`, 'ok'); }
    else conLog(`mat_quality = ${game.gfxQuality} (ultra | high | perf)`);
  } else if (cmd === 'mat_postprocess' || cmd === 'r_bloom' || cmd === 'r_godrays' || cmd === 'r_cinematic') {
    const key = { mat_postprocess: 'enabled', r_bloom: 'bloom', r_godrays: 'rays', r_cinematic: 'cinematic' }[cmd];
    if (arg !== undefined) { game.postFx[key] = arg !== '0'; syncSettingsUI(); saveSettings(); }
    conLog(`${cmd} = ${game.postFx[key] !== false ? 1 : 0}`, 'ok');
  } else if (cmd === 'r_dynres') {
    if (arg !== undefined) { game.dynRes = arg !== '0'; syncSettingsUI(); saveSettings(); }
    conLog(`r_dynres = ${game.dynRes ? 1 : 0}`, 'ok');
  } else if (cmd === 'r_autoquality') {
    if (arg !== undefined) { game.autoQuality = arg !== '0'; saveSettings(); }
    conLog(`r_autoquality = ${game.autoQuality !== false ? 1 : 0}`, 'ok');
  } else if (cmd === 'r_renderscale') {
    const v = parseFloat(arg);
    if (!isNaN(v)) { game.renderScaleFixed = v <= 0 ? 0 : clamp(v, 0.4, 1.0); if (!game.renderScaleFixed) game.renderer.pfx.scale = 1.0; }
    conLog(`r_renderscale = ${game.renderScaleFixed || 'auto'}`, 'ok');
  } else if (cmd === 'r_info') {
    const R = game.renderer, P = R.pfx;
    conLog(`API: ${R.isGL2 ? 'WebGL 2' : 'WebGL 1'} | PostFX: ${P.active ? 'ON' : 'OFF'} | AA: ${P.msaa ? 'MSAA ' + P.msaa + 'x' : (P.active ? 'FXAA' : 'navigateur')} | Profondeur: ${P.hasDepthTex ? 'texture' : 'renderbuffer'}`, 'ok');
    conLog(`Rendu: ${P.w}x${P.h} (${Math.round(P.scale * 100)}%) -> écran ${R.canvas.width}x${R.canvas.height} | Ombres: ${R.shadowSize}px | Lumières dyn.: ${R.dynLights.length}`, 'ok');
  } else if (cmd === 'status') {
    conLog(`Version: ${GAME_VERSION} | Map: ${game.mapId} | Mode: ${MODE_LABELS[game.gameMode]} | Joueurs: ${game.players.length} | Rôle: ${NET.role} | Qualité: ${game.gfxQuality}`, 'ok');
  } else {
    conLog(`Commande inconnue "${cmd}". Tapez "help" pour la liste.`, 'err');
  }
}

function renderScoreboard() {
  const modeStr = MODE_LABELS[game.gameMode] || game.gameMode;
  DOM.sbRoundInfo.textContent = isRespawnMode()
    ? `${modeStr} • ${game.mapId}`
    : `Round ${game.round} • ${modeStr} • ${game.mapId} • Premier à ${game.winRounds}`;

  const teamView = document.getElementById('sbTeamView');
  const ffaView = document.getElementById('sbFfaView');
  const ffaBody = document.getElementById('sbFfaBody');

  const getRankBadge = (p) => {
    if (!p.isPlayer && !p.isRemote) return '';
    const lk = ACCOUNTS.normKey(p.name);
    const lbEntry = p.isPlayer ? ACCOUNTS.getActive() : (ACCOUNTS.db.leaderboard[lk] || null);
    if (!lbEntry || !lbEntry.elo) return '';
    const r = getRankInfo(lbEntry.elo);
    return `<span class="rank-badge" style="background:${r.bg};color:${r.fg};margin-right:5px;font-size:9px;padding:1px 4px;">${r.tag}</span>`;
  };

  if (isFFA() && teamView && ffaView && ffaBody) {
    teamView.style.display = 'none';
    ffaView.style.display = 'block';
    const sorted = [...game.players].sort((a, b) => (game.gameMode === 'gungame' ? (b.ggLevel - a.ggLevel || b.kills - a.kills) : (b.kills - a.kills || a.deaths - b.deaths)));
    ffaBody.innerHTML = sorted.map((p, idx) => {
      const cls = (p.isPlayer ? 'sb-row-me ' : '') + (!p.alive ? 'sb-dead' : '');
      const status = game.gameMode === 'gungame' ? `Niv.${p.ggLevel + 1}/${GUN_GAME_LADDER.length}` : (p.alive ? `${p.hp} HP` : 'Respawn...');
      const wObj = WEAPONS[p.weapon] || WEAPONS[p.primary || p.secondary || 'knife'];
      const wName = (wObj && (wObj.short || wObj.name)) || '—';
      const medal = idx === 0 ? '🥇' : (idx === 1 ? '🥈' : (idx === 2 ? '🥉' : `${idx + 1}.`));
      return `<tr class="${cls}"><td>${medal}</td><td>${getRankBadge(p)}${fmtPlayerName(p.name)}</td><td>${status}</td><td>${wName}</td><td style="color:#ffe066;font-weight:800;">${p.kills}</td><td>${p.deaths}</td><td>${p.ping}ms</td></tr>`;
    }).join('');
    return;
  }

  if (teamView && ffaView) {
    teamView.style.display = 'block';
    ffaView.style.display = 'none';
  }
  DOM.sbCTScore.textContent = game.scoreCT;
  DOM.sbTScore.textContent = game.scoreT;

  const renderRows = (team, tbody) => {
    const list = game.players.filter(p => p.team === team).sort((a, b) => b.kills - a.kills || a.deaths - b.deaths);
    tbody.innerHTML = list.map(p => {
      const cls = (p.isPlayer ? 'sb-row-me ' : '') + (!p.alive ? 'sb-dead' : '');
      const status = p.isZombie ? `☣ ${p.hp} HP` : (p.alive ? (p.hasC4 ? '💣 C4' : `${p.hp} HP`) : '☠ Mort');
      const wObj = WEAPONS[p.weapon] || WEAPONS[p.primary || p.secondary || 'knife'];
      const wName = (wObj && (wObj.short || wObj.name)) || '—';
      const cashStr = game.unlimitedMoney ? '$∞' : `$${p.money}`;
      const mvpStr = p.mvps > 0 ? `<span class="sb-mvp">★${p.mvps}</span>` : '—';
      return `<tr class="${cls}"><td>${getRankBadge(p)}${fmtPlayerName(p.name)}</td><td>${status}</td><td>${wName}</td><td style="color:#84e67e;">${cashStr}</td><td>${p.kills}</td><td>${p.deaths}</td><td>${mvpStr}</td><td>${p.ping}ms</td></tr>`;
    }).join('');
  };
  renderRows('CT', DOM.sbCTBody);
  renderRows('T', DOM.sbTBody);
}

function getCameraEntity() {
  if (game.me && game.me.alive) return game.me;
  const spec = game.players[game.spectateIdx];
  if (spec && spec.alive) return spec;
  const anyAlive = game.players.find(p => p.alive && p.team === game.playerTeam) || game.players.find(p => p.alive);
  if (anyAlive) { game.spectateIdx = anyAlive.id; return anyAlive; }
  return game.me || game.players[0];
}

function updateHUD(force = false) {
  if (!game.started || !game.me) return;
  const p = getCameraEntity();
  const me = game.me;

  const tagCT = document.getElementById('tagCT');
  const tagT  = document.getElementById('tagT');
  if (isFFA()) {
    const isGG = (game.gameMode === 'gungame');
    const leader = [...game.players].sort((a, b) => isGG ? (b.ggLevel - a.ggLevel) : (b.kills - a.kills))[0];
    if (tagCT) tagCT.textContent = isGG ? 'NIV' : 'VOUS';
    if (tagT)  tagT.textContent  = 'TOP';
    DOM.scoreCT.textContent = isGG ? (me.ggLevel + 1) : me.kills;
    DOM.scoreT.textContent  = leader ? (isGG ? (leader.ggLevel + 1) : leader.kills) : 0;
    DOM.pipsCT.innerHTML = '';
    DOM.pipsT.innerHTML  = '';
  } else {
    if (tagCT) tagCT.textContent = game.gameMode === 'zombie' ? 'HUM' : 'CT';
    if (tagT)  tagT.textContent  = game.gameMode === 'zombie' ? 'ZM'  : 'T';
    DOM.scoreCT.textContent = game.scoreCT;
    DOM.scoreT.textContent = game.scoreT;
    const ctList = game.players.filter(pl => game.gameMode === 'zombie' ? !pl.isZombie : pl.team === 'CT');
    const tList  = game.players.filter(pl => game.gameMode === 'zombie' ?  pl.isZombie : pl.team === 'T');
    DOM.pipsCT.innerHTML = ctList.map(pl => `<div class="pip ct ${pl.alive ? 'alive' : ''}"></div>`).join('');
    DOM.pipsT.innerHTML  = tList.map(pl => `<div class="pip t ${pl.alive ? 'alive' : ''}"></div>`).join('');
  }

  if (game.bomb.state === 'PLANTED' && game.phase === 'LIVE') {
    DOM.roundPhase.textContent = `BOMBE SITE ${game.bomb.site}`;
    DOM.timerText.textContent = game.bomb.timer.toFixed(1) + 's';
    DOM.timerText.classList.add('bomb');
  } else {
    DOM.timerText.classList.remove('bomb');
    DOM.roundPhase.textContent = game.phase === 'FREEZE'
      ? 'FREEZE TIME'
      : (game.gameMode === 'dm' ? 'DEATHMATCH FFA' : (game.gameMode === 'gungame' ? 'GUN GAME FFA' : (game.gameMode === 'zombie' ? '☣ ZOMBIE ZM' : `ROUND ${game.round}`)));
    const t = Math.max(0, Math.ceil(game.phaseTimer));
    const mm = Math.floor(t / 60), ss = t % 60;
    DOM.timerText.textContent = `${mm}:${ss < 10 ? '0' : ''}${ss}`;
  }

  // Mode Widget (Gun Game / Deathmatch / Zombie / Active Rules)
  const MUT_NAMES = { infMoney:'💰 $∞', awpOnly:'🎯 AWP Only', pistolOnly:'🔫 Pistols', hsOnly:'💀 HS Only', lowGrav:'🌙 Low Grav', vampire:'🩸 Vampire', turbo:'⚡ Turbo', noBots:'👥 Sans Bots' };
  const activeMutList = game.mutators ? Object.entries(game.mutators).filter(([,v]) => v).map(([k]) => MUT_NAMES[k]).filter(Boolean) : [];
  const mutFooter = activeMutList.length > 0 ? `<div style="margin-top:3px;font-size:10px;color:#ffd95a;">${activeMutList.join(' • ')}</div>` : '';
  if (game.gameMode === 'gungame') {
    DOM.modeWidget.style.display = 'block';
    DOM.modeWidgetTitle.textContent = 'GUN GAME — PROGRESSION';
    const curW = WEAPONS[GUN_GAME_LADDER[clamp(me.ggLevel, 0, GUN_GAME_LADDER.length - 1)]];
    const nextW = GUN_GAME_LADDER[me.ggLevel + 1] ? WEAPONS[GUN_GAME_LADDER[me.ggLevel + 1]] : null;
    const leader = [...game.players].sort((a, b) => b.ggLevel - a.ggLevel)[0];
    DOM.modeWidgetBody.innerHTML = `Niveau : <strong style="color:#ffe066;">${me.ggLevel + 1} / ${GUN_GAME_LADDER.length}</strong> (${curW.short})<br>`
      + (nextW ? `Suivant : ${nextW.short}<br>` : `<span style="color:#ff8466;">COUTEAU D'OR FINAL !</span><br>`)
      + `Leader : ${leader ? `${leader.name} (Niv.${leader.ggLevel + 1})` : '—'}` + mutFooter;
  } else if (game.gameMode === 'dm') {
    DOM.modeWidget.style.display = 'block';
    DOM.modeWidgetTitle.textContent = 'DEATHMATCH — TOP 3 (30 KILLS)';
    const top3 = [...game.players].sort((a, b) => b.kills - a.kills).slice(0, 3);
    DOM.modeWidgetBody.innerHTML = top3.map((pl, i) =>
      `${i + 1}. <span style="color:${pl.isPlayer ? '#ffe066' : '#ddd'};">${pl.name}</span> : <strong>${pl.kills}</strong>`
    ).join('<br>') + mutFooter;
  } else if (game.gameMode === 'zombie') {
    DOM.modeWidget.style.display = 'block';
    DOM.modeWidgetTitle.textContent = '☣ ZOMBIE INFECTION';
    if (!game.zombieOutbreakDone && game.phase === 'LIVE') {
      DOM.modeWidgetBody.innerHTML = `<span style="color:#ff8070;">Infection Alpha dans <strong>${Math.max(0.1, game.zombieOutbreakTimer || 0).toFixed(1)}s</strong> !</span><br>Trouvez une cachette !` + mutFooter;
    } else {
      const hum = game.players.filter(pl => pl.alive && !pl.isZombie).length;
      const zom = game.players.filter(pl => pl.alive && pl.isZombie).length;
      DOM.modeWidgetBody.innerHTML = `<span style="color:#8cc2ff;">Humains : <strong>${hum}</strong></span> • <span style="color:#84e67e;">Zombies : <strong>${zom}</strong></span><br>${me.isZombie ? '<span style="color:#84e67e;">Infectez au couteau !</span>' : 'Survivez jusqu\'à 0:00 !'}` + mutFooter;
    }
  } else if (game.gameMode === 'scoutz') {
    DOM.modeWidget.style.display = 'block';
    DOM.modeWidgetTitle.textContent = 'SCOUTZKNIVEZ';
    DOM.modeWidgetBody.innerHTML = `Gravité lunaire active<br>Scout précis en plein saut !` + mutFooter;
  } else if (activeMutList.length > 0) {
    DOM.modeWidget.style.display = 'block';
    DOM.modeWidgetTitle.textContent = 'MUTATEURS ACTIFS';
    DOM.modeWidgetBody.innerHTML = activeMutList.join('<br>');
  } else {
    DOM.modeWidget.style.display = 'none';
  }

  DOM.callout.textContent = getCallout(p.x, p.y, p.z);
  DOM.hpVal.textContent = Math.max(0, Math.round(p.hp));
  DOM.hpBox.classList.toggle('low', p.hp <= 25);
  DOM.armorVal.textContent = Math.round(p.armor);
  DOM.armorIcon.textContent = p.helmet ? '⛑' : '🛡';
  DOM.defuseHudBadge.style.display = (p.team === 'CT' && p.defuseKit) ? 'flex' : 'none';
  DOM.moneyBox.textContent = game.unlimitedMoney ? '$∞' : `$${me.money}`;

  const w = WEAPONS[p.weapon] || WEAPONS.knife;
  const silTag = (p.silenced && w.canSilence) ? '-S' : ((p.burstMode && w.canBurst) ? ' [RAFALE]' : '');
  DOM.weaponNameHud.textContent = (w.short || w.name) + silTag + (p.reloading ? ' (Rechargement...)' : '');
  const stEl = document.getElementById('statTrakBadge');
  if (stEl) {
    if (!w.grenade && w.id !== 'c4' && typeof META_PROG !== 'undefined') {
      const stKills = META_PROG.getWeaponKills(w.id);
      stEl.style.display = 'inline-block';
      stEl.textContent = `ST™ ${String(stKills).padStart(4, '0')}`;
    } else {
      stEl.style.display = 'none';
    }
  }
  DOM.ammoClip.textContent = w.mag > 0 ? (p.ammo[p.weapon] ?? 0) : '∞';
  DOM.ammoRes.textContent  = w.mag > 0 ? (p.reserve[p.weapon] ?? 0) : '—';

  // CS:Source net_graph
  if (game.showNetGraph) {
    DOM.netGraph.style.display = 'block';
    const pingVal = NET.role === 'CLIENT' ? NET.rttMs : (NET.role === 'HOST' ? 1 : 1);
    DOM.netGraph.textContent = `fps: ${Math.round(game.fpsSmooth)}  ms: ${game.frameMs.toFixed(1)}  ping: ${pingVal}ms  tick: 60  gfx: ${game.gfxQuality.toUpperCase()}${(game.renderer && game.renderer.pfx && game.renderer.pfx.active) ? `  res: ${Math.round(game.renderer.pfx.scale * 100)}%${game.renderer.pfx.msaa ? '  msaa: ' + game.renderer.pfx.msaa + 'x' : '  fxaa'}` : ''}`;
  } else {
    DOM.netGraph.style.display = 'none';
  }

  const relMini = document.getElementById('reloadMini');
  if (p.alive && p.reloading) {
    relMini.style.display = 'block';
    document.getElementById('reloadMiniFill').style.width = `${clamp(p.reloadProgress * 100, 0, 100)}%`;
  } else {
    relMini.style.display = 'none';
  }

  document.getElementById('c4Badge').style.display = (me.alive && me.hasC4 && game.bomb.state === 'CARRIED') ? 'block' : 'none';

  const sLabels = [
    null,
    p.primary ? `1: ${WEAPONS[p.primary].short || WEAPONS[p.primary].name}` : '1: —',
    p.secondary ? `2: ${WEAPONS[p.secondary].short || WEAPONS[p.secondary].name}` : '2: —',
    '3: Couteau',
    p.grenades.length ? `4: ${WEAPONS[p.grenades[0]].short} (${p.grenades.length})` : '4: —',
    p.hasC4 ? '5: C4' : '5: —'
  ];
  for (let s = 1; s <= 5; s++) {
    const el = DOM.slots[s];
    el.textContent = sLabels[s];
    el.classList.toggle('active', w.slot === s);
    el.classList.toggle('empty', sLabels[s].endsWith('—'));
  }

  DOM.buyHint.style.display = (me.alive && isInBuyZone(me) && !game.buyOpen && !game.paused && !game.consoleOpen) ? 'block' : 'none';
  DOM.pointerHint.style.display = (game.started && !game.pointerLocked && !game.buyOpen && !game.paused && !game.chatOpen && !game.consoleOpen && !game.mapVoteOpen && !game.bossMode) ? 'block' : 'none';

  const isSpecMode = isSpectatingNow() && (game.phase === 'LIVE' || game.phase === 'FREEZE' || game.phase === 'ROUND_END');
  DOM.specBar.style.display = isSpecMode ? 'flex' : 'none';
  if (!me.alive || game.specCasterMode) {
    DOM.specName.textContent = (isRespawnMode() && !game.specCasterMode)
      ? `Réapparition dans ${Math.max(0.1, me.respawnTimer).toFixed(1)}s...`
      : (game.specFreeCam
        ? '🎥 FREE-CAM (ZQSD + Souris • Espace/E Haut • Ctrl/C Bas • Shift Rapide • Clic Droit/V = Vue Joueur)'
        : `Spectateur : ${p.name} (${p.hp} HP)`);
    const bFree = document.getElementById('specFreeBtn');
    const bXray = document.getElementById('specXrayBtn');
    const bTrl  = document.getElementById('specTrailsBtn');
    if (bFree) bFree.classList.toggle('spec-btn-on', !!game.specFreeCam);
    if (bXray) bXray.classList.toggle('spec-btn-on', !!game.specXray);
    if (bTrl)  bTrl.classList.toggle('spec-btn-on', !!game.specTrails);
  }

  // Action prompts (Plant / Defuse / Pickup Dropped Weapon / Respawn countdown)
  let prompt = '';
  if (!me.alive && isRespawnMode() && !game.specCasterMode && game.phase === 'LIVE') {
    prompt = `Réapparition automatique dans ${Math.max(0.1, me.respawnTimer).toFixed(1)}s...`;
  } else if (me.alive && !game.specCasterMode && game.phase === 'LIVE') {
    if (isBombMode() && me.team === 'T' && me.hasC4 && game.bomb.state === 'CARRIED' && getBombsiteAt(me.x, me.y, me.z)) {
      prompt = 'Maintenez [E] (ou Clic G avec C4) pour PLANTER LA C4';
    } else if (isBombMode() && me.team === 'CT' && game.bomb.state === 'PLANTED' && dist3D(me.x, me.y, me.z, game.bomb.x, game.bomb.y, game.bomb.z) < 2.4) {
      prompt = me.defuseKit ? 'Maintenez [E] pour DÉSAMORCER (Kit: 4.5s)' : 'Maintenez [E] pour DÉSAMORCER (8.5s)';
    } else if (isBombMode() && game.droppedWeapons.length > 0) {
      for (const dw of game.droppedWeapons) {
        if (dist3D(me.x, me.y + 0.5, me.z, dw.x, dw.y, dw.z) < 2.4) {
          const dwName = (WEAPONS[dw.wId] && WEAPONS[dw.wId].short) || dw.wId;
          prompt = `Appuyez sur [E] pour échanger avec : ${dwName} (${dw.ammo}/${dw.reserve})`;
          break;
        }
      }
    }
  }
  DOM.actionPrompt.textContent = prompt;
  DOM.actionPrompt.style.display = prompt ? 'block' : 'none';

  if (p.actionType) {
    DOM.progressWrap.style.display = 'block';
    DOM.progressLabel.textContent = p.actionType === 'PLANT' ? 'PLANTATION C4...' : 'DÉSAMORÇAGE C4...';
    DOM.progressFill.style.width = `${clamp(p.actionProgress * 100, 0, 100)}%`;
  } else {
    DOM.progressWrap.style.display = 'none';
  }

  const dmgArc = document.getElementById('dmgIndicator');
  if (game.dmgDirTimer > 0 && me.alive && !game.specCasterMode) {
    const angToAttacker = Math.atan2(game.dmgFromX - me.x, -(game.dmgFromZ - me.z));
    const relDeg = normAngle(angToAttacker - me.yaw) * (180 / Math.PI);
    dmgArc.style.opacity = clamp(game.dmgDirTimer, 0, 1).toFixed(2);
    dmgArc.style.transform = `translate(-50%, -50%) rotate(${relDeg.toFixed(1)}deg)`;
  } else {
    dmgArc.style.opacity = '0';
  }

  // Customizable Crosshair & Authentic CS Sniper Scope (with dynamic movement blur!)
  const inFreeCam = !!(isSpectatingNow() && game.specFreeCam);
  const showFullScope = (!inFreeCam && p.alive && p.scopeLevel > 0 && w.scope);
  DOM.awpScope.style.display = showFullScope ? 'block' : 'none';
  if (showFullScope) {
    const mSpd = Math.hypot(p.vx, p.vz);
    const blurAmt = (!p.onGround ? 3.2 : (mSpd > 0.95 ? clamp((mSpd - 0.8) * 0.65, 0, 2.8) : 0));
    const bn = document.getElementById('scopeBlurNode');
    if (bn) bn.setAttribute('stdDeviation', blurAmt.toFixed(2));
    const zb = document.getElementById('awpZoomBadge');
    if (zb) zb.textContent = p.scopeLevel === 2 ? 'ZOOM ×2' : 'ZOOM ×1';
  }
  DOM.crosshair.style.display = (game.started && !inFreeCam && p.alive && !showFullScope && !game.buyOpen && !game.paused && !game.consoleOpen) ? 'block' : 'none';

  // Grenade Throw Indicator (LMB Long / LMB+RMB Medium / RMB Short / Jump-Throw!)
  const nadeHintEl = document.getElementById('nadeHint');
  if (nadeHintEl) {
    if (game.jumpThrowToast > 0) {
      nadeHintEl.style.display = 'block';
      nadeHintEl.style.borderColor = '#5dff8a';
      nadeHintEl.style.color = '#b8ffca';
      nadeHintEl.textContent = '⚡ JUMP-THROW EXÉCUTÉ !';
    } else if (game.started && p.alive && w.grenade && !game.buyOpen && !game.paused && !game.chatOpen && !game.consoleOpen) {
      nadeHintEl.style.display = 'block';
      if (p.nadePin) {
        nadeHintEl.style.borderColor = '#ffcf54';
        nadeHintEl.style.color = '#fff2c2';
        const lbl = p.nadePin.mode === 'short' ? 'LANCER COURT (Clic D)' : (p.nadePin.mode === 'medium' ? 'LANCER MOYEN (G + D)' : 'LANCER FORT (Clic G)');
        nadeHintEl.textContent = `💣 GOUPILLE TIRÉE • ${lbl} — Relâchez ou [Espace / N] Jump-Throw`;
      } else {
        nadeHintEl.style.borderColor = 'rgba(232,194,82,0.45)';
        nadeHintEl.style.color = '#e6dcc6';
        nadeHintEl.textContent = '[Clic G] Fort • [G+D] Moyen • [Clic D] Court • [Espace / N] Jump-Throw';
      }
    } else {
      nadeHintEl.style.display = 'none';
    }
  }

  if (DOM.crosshair.style.display === 'block') {
    const spd = Math.hypot(p.vx, p.vz);
    const dynAdd = game.chDynamic ? (spd * 1.4 + p.spreadAcc * 140 + (p.onGround ? 0 : 12)) : 0;
    const gap = Math.round(game.chGap + dynAdd * (w.augZoom && p.scopeLevel > 0 ? 0.4 : 1.0));
    const len = game.chSize, thick = game.chThick, col = game.chColor;
    DOM.chTop.style.cssText   = `width:${thick}px;height:${len}px;left:${-thick/2}px;top:${-gap-len}px;background:${col};`;
    DOM.chBot.style.cssText   = `width:${thick}px;height:${len}px;left:${-thick/2}px;top:${gap}px;background:${col};`;
    DOM.chLeft.style.cssText  = `width:${len}px;height:${thick}px;left:${-gap-len}px;top:${-thick/2}px;background:${col};`;
    DOM.chRight.style.cssText = `width:${len}px;height:${thick}px;left:${gap}px;top:${-thick/2}px;background:${col};`;
    const dot = document.getElementById('chDot');
    dot.style.display = game.chDot ? 'block' : 'none';
    dot.style.background = col;
  }

  if (me.alive && !game.buyOpen && !game.paused && !game.consoleOpen) {
    const eye = getEyePos(me);
    const cp = Math.cos(me.pitch), sp = Math.sin(me.pitch);
    const dx = Math.sin(me.yaw) * cp, dy = sp, dz = -Math.cos(me.yaw) * cp;
    let bestD = raycastWorld(eye.x, eye.y, eye.z, dx, dy, dz, 45, game.map);
    let hovered = null;
    for (const o of game.players) {
      if (!o.alive || o.id === me.id) continue;
      const t = rayAABB(eye.x, eye.y, eye.z, dx, dy, dz, o.x - 0.4, o.y, o.z - 0.4, o.x + 0.4, o.y + 1.85, o.z + 0.4, bestD);
      if (t >= 0 && t < bestD) { bestD = t; hovered = o; }
    }
    // Never reveal enemies behind opaque smoke clouds!
    if (hovered && rayBlockedBySmoke(eye.x, eye.y, eye.z, dx, dy, dz, bestD, game.smokes)) {
      hovered = null;
    }
    if (hovered) {
      const isAlly = !isFFA() && hovered.team === me.team;
      DOM.hoverTag.style.display = 'block';
      DOM.hoverTag.style.color = isAlly ? '#74e08a' : '#ff6b6b';
      DOM.hoverTag.textContent = isAlly ? `${fmtPlayerName(hovered.name)} (${hovered.hp} HP)` : fmtPlayerName(hovered.name);
    } else {
      DOM.hoverTag.style.display = 'none';
    }
  } else {
    DOM.hoverTag.style.display = 'none';
  }
}

/* ============================================================================
   15. POINTER LOCK & INPUT HANDLERS (Bulletproof Lock + Ctrl+D / Shortcut Shield)
============================================================================ */
function canLockPointerNow() {
  if (window.ACTIVE_GAME && window.ACTIVE_GAME !== 'cs') return false;
  return !!(game.started && !game.forgeOpen && !game.paused && !game.buyOpen && !game.chatOpen && !game.consoleOpen && !game.mapVoteOpen && !game.bossMode);
}

function requestLock() {
  if (!DOM.canvas) return;
  try {
    if (document.activeElement && document.activeElement !== document.body && typeof document.activeElement.blur === 'function') {
      document.activeElement.blur();
    }
  } catch (_) {}

  if (typeof DOM.canvas.requestPointerLock !== 'function') {
    game.softAimMode = true;
    return;
  }
  if (document.pointerLockElement === DOM.canvas) {
    game.pointerLocked = true;
    game.softAimMode = false;
    game._wantLock = false;
    return;
  }

  game._wantLock = true;
  const fallbackLock = () => {
    try {
      const r2 = DOM.canvas.requestPointerLock();
      if (r2 && typeof r2.catch === 'function') {
        r2.catch(() => { game._lockRetryAt = performance.now() + 1300; });
      }
    } catch (_) {
      game._lockRetryAt = performance.now() + 1300;
    }
  };

  try {
    const res = DOM.canvas.requestPointerLock({ unadjustedMovement: true });
    if (res && typeof res.catch === 'function') {
      res.catch((err) => {
        if (err && err.name === 'NotSupportedError') fallbackLock();
        else game._lockRetryAt = performance.now() + 1300;
      });
    }
  } catch (_) {
    fallbackLock();
  }
}

document.addEventListener('pointerlockchange', () => {
  const locked = (document.pointerLockElement === DOM.canvas);
  game.pointerLocked = locked;
  lastSoftX = null;
  lastSoftY = null;
  if (locked) {
    game.softAimMode = false;
    game._wantLock = false;
  } else {
    game.mouseDown = false;
    game.mouseRightDown = false;
    if (canLockPointerNow()) {
      game._wantLock = true;
      game._lockRetryAt = performance.now() + 1300;
    }
  }
});

document.addEventListener('pointerlockerror', () => {
  // Never permanently drop into unlocked softAimMode on transient Chrome 1.25s cooldowns!
  game._wantLock = true;
  game._lockRetryAt = performance.now() + 1300;
});

// Clear stuck keys / firing whenever browser tab loses focus or an OS dialog pops up
function resetHeldInputs() {
  game.keys = {};
  game.mouseDown = false;
  game.mouseRightDown = false;
  game.freeCamDrag = false;
  FORGE.rmbLook = false;
  if (game.me) game.me.nadePin = null;
  lastSoftX = null;
  lastSoftY = null;
}
window.addEventListener('blur', resetHeldInputs);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) resetHeldInputs();
});

// Make #pointerHint directly clickable to re-capture cursor immediately
if (DOM.pointerHint) {
  DOM.pointerHint.addEventListener('mousedown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    SFX.init();
    if (canLockPointerNow()) requestLock();
  });
}

let lastSoftX = null, lastSoftY = null;
window.addEventListener('mousemove', (e) => {
  // 🛠️ Forge 3D Map Editor mouse look (RMB drag) & live 3D ghost raycast preview
  if (game.forgeOpen) {
    if (FORGE.rmbLook) {
      const dx = (e.movementX !== undefined && Math.abs(e.movementX) < 300) ? e.movementX : (lastSoftX !== null ? e.clientX - lastSoftX : 0);
      const dy = (e.movementY !== undefined && Math.abs(e.movementY) < 300) ? e.movementY : (lastSoftY !== null ? e.clientY - lastSoftY : 0);
      FORGE.cam.yaw = normAngle(FORGE.cam.yaw + dx * 0.0042);
      FORGE.cam.pitch = clamp(FORGE.cam.pitch - dy * 0.0042, -1.45, 1.45);
    } else if (!(e.target && e.target.closest && e.target.closest('.forge-bar'))) {
      FORGE.raycastCursor(e.clientX, e.clientY);
    }
    lastSoftX = e.clientX; lastSoftY = e.clientY;
    return;
  }

  if (!canLockPointerNow() || !game.me) return;
  const inFreeCam = !!(isSpectatingNow() && game.specFreeCam && !(game.killcam && game.killcam.active));
  if ((!game.me.alive || game.specCasterMode) && !inFreeCam) return;
  let dx = 0, dy = 0;
  if (game.pointerLocked) {
    dx = e.movementX || 0;
    dy = e.movementY || 0;
    // Filter rare browser pointer-lock warp spike frames
    if (Math.abs(dx) > 320 || Math.abs(dy) > 320) return;
  } else if (game.softAimMode || (inFreeCam && game.freeCamDrag)) {
    if (lastSoftX !== null) { dx = e.clientX - lastSoftX; dy = e.clientY - lastSoftY; }
    lastSoftX = e.clientX; lastSoftY = e.clientY;
  } else {
    lastSoftX = e.clientX; lastSoftY = e.clientY;
    return;
  }
  if (inFreeCam) {
    const sens = 0.0026 * game.sensitivity;
    game.freeCam.yaw = normAngle(game.freeCam.yaw + dx * sens);
    game.freeCam.pitch = clamp(game.freeCam.pitch - dy * sens, -1.48, 1.48);
    return;
  }
  const zoomScale = game.me.scopeLevel === 2 ? 0.25 : (game.me.scopeLevel === 1 ? 0.48 : 1.0);
  const sens = 0.0022 * game.sensitivity * zoomScale;
  game.me.yaw = normAngle(game.me.yaw + dx * sens);
  game.me.pitch = clamp(game.me.pitch - dy * sens, -1.48, 1.48);
  game.me.swayX = clamp((game.me.swayX || 0) - dx * 0.00035, -0.032, 0.032);
  game.me.swayY = clamp((game.me.swayY || 0) + dy * 0.00035, -0.028, 0.028);
});

// Re-capture pointer lock reliably on ANY click inside the game viewport if unlocked
window.addEventListener('mousedown', (e) => {
  if (!canLockPointerNow()) return;
  if (e.target && e.target.closest && e.target.closest('button,input,textarea,select,.modal-backdrop.open,#chatWrap,#specBar')) return;
  SFX.init();
  const inFreeCam = !!(isSpectatingNow() && game.specFreeCam);
  if (inFreeCam && e.button === 0) {
    game.freeCamDrag = true;
    lastSoftX = e.clientX; lastSoftY = e.clientY;
  }
  if (!game.pointerLocked && !game.softAimMode) {
    e.preventDefault();
    e.stopPropagation();
    requestLock();
  }
}, { capture: true });

DOM.canvas.addEventListener('mousedown', (e) => {
  SFX.init();
  if (game.forgeOpen) {
    e.preventDefault();
    if (e.button === 2) {
      FORGE.rmbLook = true;
      lastSoftX = e.clientX; lastSoftY = e.clientY;
    } else if (e.button === 0) {
      FORGE.raycastCursor(e.clientX, e.clientY);
      FORGE.applyToolAtHover();
    }
    return;
  }
  if (!canLockPointerNow()) return;
  const inFreeCam = !!(isSpectatingNow() && game.specFreeCam);
  if (!game.pointerLocked && !game.softAimMode) {
    if (inFreeCam && e.button === 0) {
      game.freeCamDrag = true;
      lastSoftX = e.clientX; lastSoftY = e.clientY;
    }
    requestLock();
    return;
  }

  if (!game.me.alive || game.specCasterMode) {
    if (game.specFreeCam) {
      // In Free-Cam: Right-click returns to Player POV; Left-click NEVER accidentally kicks you out of Free-Cam!
      if (e.button === 2) toggleFreeCam(false);
      else if (e.button === 0) {
        game.freeCamDrag = true;
        lastSoftX = e.clientX; lastSoftY = e.clientY;
      }
    } else {
      if (e.button === 2) toggleFreeCam(true);
      else if (e.button === 0) cycleSpectator();
    }
    return;
  }
  if (e.button === 0) {
    game.mouseDown = true;
  } else if (e.button === 1) {
    e.preventDefault();
    placeTacticalPing();
  } else if (e.button === 2) {
    game.mouseRightDown = true;
    const w = WEAPONS[game.me.weapon];
    if (w && w.grenade) {
      // Grenade Right-Click (Short Lob) & LMB+RMB (Medium Throw) handled smoothly in updatePlayer
      return;
    } else if (w && w.scope) {
      game.me.scopeLevel = (game.me.scopeLevel + 1) % 3;
      SFX.playBeep(820 + game.me.scopeLevel * 200, 0.04, 0);
    } else if (w && w.augZoom) {
      game.me.scopeLevel = game.me.scopeLevel ? 0 : 1;
      SFX.playBeep(920, 0.04, 0);
    } else if (w && w.canSilence) {
      game.me.silenced = !game.me.silenced;
      game.me.equipTimer = 0.22;
      SFX.playSilencerToggle();
      addRadio(`${w.short} : Silencieux ${game.me.silenced ? 'ACTIVÉ' : 'DÉSACTIVÉ'}`, true);
    } else if (w && w.canBurst) {
      game.me.burstMode = !game.me.burstMode;
      SFX.playUIClick();
      addRadio(`Glock-18 : Mode ${game.me.burstMode ? 'RAFALE (3 balles)' : 'SEMI-AUTO'}`, true);
    } else if (w && w.melee) {
      fireWeapon(game.me, true);
    }
  }
});
window.addEventListener('mouseup', (e) => {
  if (e.button === 0) { game.mouseDown = false; game.freeCamDrag = false; }
  if (e.button === 2) { game.mouseRightDown = false; FORGE.rmbLook = false; }
});
window.addEventListener('contextmenu', (e) => {
  if ((game.started && !game.paused && !game.chatOpen && !game.consoleOpen) || game.forgeOpen) e.preventDefault();
});
DOM.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

// Prevent Ctrl + Mouse Wheel from zooming the browser page while crouching + rotate Forge block on wheel!
window.addEventListener('wheel', (e) => {
  if (game.forgeOpen && !(e.target && e.target.closest && e.target.closest('.forge-bar'))) {
    e.preventDefault();
    FORGE.rotate(e.deltaY > 0 ? 1 : -1);
    return;
  }
  if (e.ctrlKey || canLockPointerNow()) {
    if (e.ctrlKey) e.preventDefault();
  }
}, { passive: false });

function openChatBox() {
  if (!game.started || game.paused || game.buyOpen || game.consoleOpen) return;
  game.chatOpen = true;
  game.keys = {};
  const wrap = document.getElementById('chatWrap');
  const inp = document.getElementById('chatInput');
  wrap.style.display = 'block';
  inp.value = '';
  if (document.pointerLockElement) document.exitPointerLock();
  setTimeout(() => inp.focus(), 10);
}
function closeChatBox(send) {
  const wrap = document.getElementById('chatWrap');
  const inp = document.getElementById('chatInput');
  const txt = inp.value.trim();
  game.chatOpen = false;
  wrap.style.display = 'none';
  inp.blur();
  if (send && txt && game.me) {
    const line = `💬 ${game.me.name}: ${txt}`;
    if (NET.role === 'CLIENT') {
      NET.sendEvent({ type: 'CHAT', text: txt });
    } else {
      addRadio(line);
    }
  }
  requestLock();
}
document.getElementById('chatInput').addEventListener('keydown', (e) => {
  e.stopPropagation();
  if (e.key === 'Enter') { e.preventDefault(); closeChatBox(true); }
  else if (e.key === 'Escape') { e.preventDefault(); closeChatBox(false); }
});

DOM.consoleInput.addEventListener('keydown', (e) => {
  e.stopPropagation();
  if (e.key === 'Enter') {
    e.preventDefault();
    execConsoleCommand(DOM.consoleInput.value);
    DOM.consoleInput.value = '';
  } else if (e.key === 'Escape' || e.code === 'Backquote' || e.code === 'F10') {
    e.preventDefault();
    toggleConsole(false);
  }
});
document.getElementById('consoleSubmitBtn').onclick = () => {
  execConsoleCommand(DOM.consoleInput.value);
  DOM.consoleInput.value = '';
  DOM.consoleInput.focus();
};
document.getElementById('closeConsoleBtn').onclick = () => toggleConsole(false);

// Capture-phase Browser Shortcut Shield: blocks Ctrl+D (Bookmark), Ctrl+S (Save), Ctrl+R (Reload),
// Ctrl+F (Find), Ctrl+A, Ctrl+E, Ctrl+G, Ctrl+P, Ctrl+U, Ctrl+B, Ctrl+1..9, Alt menu, etc. while playing!
const BLOCKED_CTRL_KEYS = new Set([
  'd','s','a','w','z','q','e','r','f','g','b','p','u','y','t','c','x','v','m','h','j','k','l','i','o','n',
  '1','2','3','4','5','6','7','8','9','0','+','-','=',' '
]);
const BLOCKED_CTRL_CODES = new Set([
  'KeyD','KeyS','KeyA','KeyW','KeyZ','KeyQ','KeyE','KeyR','KeyF','KeyG','KeyB','KeyP','KeyU','KeyY','KeyT',
  'KeyC','KeyX','KeyV','KeyM','KeyH','KeyJ','KeyK','KeyL','KeyI','KeyO','KeyN',
  'Digit0','Digit1','Digit2','Digit3','Digit4','Digit5','Digit6','Digit7','Digit8','Digit9',
  'Space','Tab','Minus','Equal','BracketLeft','BracketRight'
]);

window.addEventListener('keydown', (e) => {
  const isTyping = !!(e.target && e.target.matches && e.target.matches('input,textarea,select'));
  if (isTyping || game.chatOpen || game.consoleOpen || game.bossMode) return;

  // Always block Ctrl/Cmd + gameplay shortcuts (e.g. Ctrl+D crouch+strafe right!) so browser dialogs NEVER pop up
  if (e.ctrlKey || e.metaKey) {
    const k = (e.key || '').toLowerCase();
    if (e.code !== 'F12' && (BLOCKED_CTRL_CODES.has(e.code) || BLOCKED_CTRL_KEYS.has(k))) {
      e.preventDefault();
    }
  }
  // Prevent Alt from stealing focus to browser menu bar, and Space/Tab/F1-F7 from triggering browser actions in-game
  if (game.started && e.code === 'F5') {
    e.preventDefault();
  }
  if (game.started && !game.paused) {
    if (e.altKey || e.code === 'AltLeft' || e.code === 'AltRight' || e.code === 'Space' || e.code === 'Tab' || /^F[1-7]$/.test(e.code)) {
      e.preventDefault();
    }
  }
}, { capture: true });

function toggleThirdPerson(force) {
  game.thirdPerson = (force !== undefined) ? !!force : !game.thirdPerson;
  SFX.playUIClick();
  addRadio(game.thirdPerson ? '🎥 Vue : 3e personne (TPS) — [F5] pour revenir en 1re personne' : '🎥 Vue : 1re personne (FPS) [F5]', true);
}

function placeTacticalPing() {
  if (!game.started || game.paused || !game.me) return;
  const p = getCameraEntity();
  if (!p) return;
  if (game.simTime - (game._lastPingT ?? -10) < 0.7) return;
  game._lastPingT = game.simTime;

  const eye = getEyePos(p);
  const cp = Math.cos(p.pitch), sp = Math.sin(p.pitch);
  const dx = Math.sin(p.yaw) * cp, dy = sp, dz = -Math.cos(p.yaw) * cp;
  let maxD = raycastWorld(eye.x, eye.y, eye.z, dx, dy, dz, 85, game.map);
  if (maxD > 85) maxD = 85;
  let px = eye.x + dx * Math.max(1.2, maxD - 0.12);
  let py = eye.y + dy * Math.max(1.2, maxD - 0.12);
  let pz = eye.z + dz * Math.max(1.2, maxD - 0.12);
  let kind = 'spot';
  let label = getCallout(px, py, pz);

  // Check if aiming directly at an enemy (auto-marks "ENNEMI")
  for (const pl of game.players) {
    if (!pl.alive || pl.id === p.id || (!isFFA() && pl.team === game.playerTeam)) continue;
    const tx = pl.x - eye.x, ty = (pl.y + (pl.height || 1.8) * 0.52) - eye.y, tz = pl.z - eye.z;
    const proj = tx * dx + ty * dy + tz * dz;
    if (proj <= 0.5 || proj >= maxD) continue;
    const cx = eye.x + dx * proj, cy = eye.y + dy * proj, cz = eye.z + dz * proj;
    if (Math.hypot(cx - pl.x, cz - pl.z) < 0.72 && cy >= pl.y - 0.1 && cy <= pl.y + (pl.height || 1.8) + 0.2) {
      px = pl.x; py = pl.y + 0.1; pz = pl.z;
      kind = 'enemy';
      label = `ENNEMI (${getCallout(pl.x, pl.y, pl.z)})`;
      break;
    }
  }
  // Check if aiming near dropped or planted C4
  if (kind === 'spot' && (game.bomb.state === 'PLANTED' || game.bomb.state === 'DROPPED')) {
    if (dist3D(px, py, pz, game.bomb.x, game.bomb.y, game.bomb.z) < 2.6) {
      px = game.bomb.x; py = game.bomb.y; pz = game.bomb.z;
      kind = 'bomb';
      label = game.bomb.state === 'PLANTED' ? `BOMBE SITE ${game.bomb.site}` : 'BOMBE AU SOL';
    }
  }

  const pg = { x: px, y: py, z: pz, kind, label, author: game.me.name, team: game.playerTeam, life: 5.5, maxLife: 5.5 };
  game.pings.push(pg);
  if (game.pings.length > 6) game.pings.shift();
  SFX.playPing3D(kind === 'enemy');
  addRadio(`${kind === 'enemy' ? '⚠️' : (kind === 'bomb' ? '💣' : '📍')} ${game.me.name} a pingé : ${label}`, true);
  if (NET.role === 'CLIENT') NET.sendEvent({ type: 'PING3D', ping: pg });
  else if (NET.role === 'HOST') NET.broadcastEvent({ type: 'PING3D', ping: pg });
}

window.addEventListener('keydown', (e) => {
  if (window.HUB_LOCK && !window.HUB_LOCK.isUnlocked()) return;
  if (window.ACTIVE_GAME && window.ACTIVE_GAME !== 'cs') return;
  if (game.bossMode) return;
  if (game.chatOpen || game.consoleOpen) return;

  // Opportunistically retry pointer lock on gameplay key press if Chrome's 1.25s cooldown has elapsed
  if (game._wantLock && !game.pointerLocked && canLockPointerNow() && performance.now() >= (game._lockRetryAt || 0)) {
    requestLock();
  }

  // End-of-Match Map Vote Hotkeys [1..9]
  if (game.mapVoteOpen) {
    const vm = /^Digit([1-9])$/.exec(e.code) || /^Numpad([1-9])$/.exec(e.code);
    if (vm) {
      e.preventDefault();
      const idx = parseInt(vm[1], 10) - 1;
      if (MAP_CATALOG[idx]) castMapVote('ME', MAP_CATALOG[idx].id);
      return;
    }
  }

  // Developer console toggle (² on AZERTY = Backquote, or F10)
  if (e.code === 'Backquote' || e.code === 'F10') {
    e.preventDefault();
    toggleConsole();
    return;
  }
  // Quick Mute toggle [M] (works on both AZERTY & QWERTY, even on menu!)
  if ((e.key === 'm' || e.key === 'M') && !(e.target && e.target.matches && e.target.matches('input,textarea,select'))) {
    e.preventDefault();
    toggleMute();
    return;
  }

  // 🛠️ Forge 3D Map Editor Keyboard Controls
  if (game.forgeOpen) {
    const typingForge = !!(e.target && e.target.matches && e.target.matches('input,textarea,select'));
    if (typingForge) return;
    game.keys[e.code] = true;
    if ((e.ctrlKey || e.metaKey) && (e.key === 'z' || e.key === 'Z')) {
      e.preventDefault(); FORGE.undo(); return;
    }
    if (e.code === 'Escape') { e.preventDefault(); FORGE.close('solo'); return; }
    if (e.code === 'KeyR') { e.preventDefault(); FORGE.rotate(1); return; }
    if (e.code === 'Delete' || e.code === 'Backspace') { e.preventDefault(); FORGE.setTool('erase'); return; }
    const toolMap = {
      Digit1:'wall', Digit2:'crate', Digit3:'ramp', Digit4:'plat', Digit5:'palm',
      Digit6:'spawn_ct', Digit7:'spawn_t', Digit8:'site_a', Digit9:'site_b', Digit0:'erase'
    };
    if (toolMap[e.code]) { e.preventDefault(); FORGE.setTool(toolMap[e.code]); return; }
    return;
  }

  game.keys[e.code] = true;
  if (!game.started) return;

  if (e.code === 'Space' && game.killcam && game.killcam.active) {
    e.preventDefault();
    stopKillcamReplay();
    return;
  }
  if (e.code === 'KeyH' && !game.paused && !game.buyOpen) {
    e.preventDefault();
    placeTacticalPing();
    return;
  }

  if (e.code === 'Tab') {
    e.preventDefault();
    game.scoreboardOpen = true;
    renderScoreboard();
    DOM.scoreboardModal.classList.add('open');
    return;
  }
  if (e.code === 'F1') {
    e.preventDefault();
    if (!game.paused) quickFullBuy();
    return;
  }
  if (e.code === 'F2') {
    e.preventDefault();
    if (!game.paused) rebuyLastLoadout();
    return;
  }
  if (e.code === 'F5') {
    e.preventDefault();
    if (!game.paused) toggleThirdPerson();
    return;
  }
  if (e.code === 'KeyB') {
    e.preventDefault();
    if (!game.paused) toggleBuyMenu();
    return;
  }
  if (e.code === 'Escape' || e.code === 'KeyP') {
    if (game.radioMenuKey) { closeRadioMenu(); return; }
    if (game.buyOpen) toggleBuyMenu(false);
    else togglePause();
    return;
  }

  // Authentic CS:Source Buy Menu Number Shortcuts (1-6 category, then 1-8 item!)
  if (game.buyOpen && !game.paused) {
    const numMatch = /^Digit([1-9])$/.exec(e.code) || /^Numpad([1-9])$/.exec(e.code);
    if (numMatch) {
      e.preventDefault();
      const num = parseInt(numMatch[1], 10);
      if (!game.buyAwaitSubKey && num <= 6) {
        game.buyCat = num;
        game.buyAwaitSubKey = true;
        SFX.playUIClick();
        renderBuyMenu();
      } else {
        const items = getBuyItemsForCategory(game.buyCat, game.me.team);
        if (items[num - 1]) {
          executeBuyItem(items[num - 1]);
          game.buyAwaitSubKey = false;
        }
      }
    }
    return;
  }

  if (game.paused) return;

  // Radio menu number selection
  if (game.radioMenuKey) {
    if (e.code === 'Digit0') { closeRadioMenu(); return; }
    const numMatch = /^Digit([1-5])$/.exec(e.code);
    if (numMatch) {
      e.preventDefault();
      const idx = parseInt(numMatch[1], 10) - 1;
      const item = RADIO_MENUS[game.radioMenuKey].items[idx];
      closeRadioMenu();
      if (item && game.me && game.me.alive) issueRadioCommand(game.me, item);
      return;
    }
  }

  if ((e.code === 'KeyY' || e.code === 'KeyU') && !game.buyOpen) {
    e.preventDefault();
    openChatBox();
    return;
  }

  // 🎥 Spectator Pro Controls (Free-Cam [Space/V], X-Ray [X], Grenade Trajectories [G], Fast x3 [F])
  if (!game.me.alive || game.specCasterMode) {
    if (e.code === 'KeyF' && NET.role === 'SOLO') game.timeScale = game.timeScale > 1 ? 1.0 : 3.0;
    if (e.code === 'Space' && isSpectatingNow()) {
      e.preventDefault();
      // Pressing Space in POV enters Free-Cam; while IN Free-Cam, Space flies UP! (Exit with Right-Click, V, or button)
      if (!game.specFreeCam) toggleFreeCam(true);
    }
    if (e.code === 'KeyV' && isSpectatingNow()) { e.preventDefault(); toggleFreeCam(); }
    if (e.code === 'KeyX' && isSpectatingNow()) { e.preventDefault(); toggleSpecXray(); }
    if (e.code === 'KeyG' && isSpectatingNow()) { e.preventDefault(); toggleSpecTrails(); }
    return;
  }

  // Pro 1-Button CS Jump-Throw [N] or [Alt] while holding a grenade pin (Space + Release also works!)
  if ((e.code === 'KeyN' || e.code === 'AltLeft') && game.me.nadePin && WEAPONS[game.me.weapon] && WEAPONS[game.me.weapon].grenade) {
    e.preventDefault();
    const mode = game.me.nadePin.mode;
    if (game.me.onGround) {
      game.me.vy = Math.sqrt(2 * game.gravity * 1.18);
      game.me.onGround = false;
      game.me.lastJumpTime = game.simTime;
    }
    game.mouseDown = false;
    game.mouseRightDown = false;
    throwGrenade(game.me, game.me.weapon, mode, true);
    return;
  }

  // Radio menus (Physical Z/X/C keys = W/X/C on AZERTY, zero conflict with ZQSD!)
  if (e.code === 'KeyZ') { openRadioMenu('Z'); return; }
  if (e.code === 'KeyX') { openRadioMenu('X'); return; }
  if (e.code === 'KeyC') { openRadioMenu('C'); return; }

  // Drop weapon / C4 [G], Spray Logo [V], Manual Weapon Pickup [E]
  if (e.code === 'KeyG') { dropCurrentWeapon(game.me, false); return; }
  if (e.code === 'KeyV') { applySprayLogo(game.me); return; }
  if (e.code === 'KeyE') {
    if (game.gameMode === 'prophunt' && game.me && game.me.team === 'T' && game.me.alive) {
      game.me.propLocked = !game.me.propLocked;
      if (game.me.propLocked) game.me.propLockYaw = -game.me.yaw;
      addRadio(game.me.propLocked ? '🔒 Position verrouillée ! Tu es immobile comme un vrai objet.' : '🔓 Position déverrouillée ! Tu peux te déplacer.');
      return;
    }
    if (isBombMode()) {
      if (NET.role === 'CLIENT') NET.sendEvent({ type: 'PICKUP_WPN' });
      else tryPickupDroppedWeapon(game.me, true);
    }
  }

  if (game.started && !game.paused && !game.buyOpen && !game.chatOpen && !game.consoleOpen && e.code === 'KeyT') {
    sendQuickTaunt();
    return;
  }
  if (e.code === 'KeyF') {
    if (game.gameMode === 'prophunt' && game.me && game.me.team === 'T' && game.me.alive) {
      const pNames = ['📦 Caisse en Bois', '🛢️ Tonneau Métal', '🪖 Caisse Militaire', '🚧 Cône Orange'];
      game.me.propType = ((game.me.propType || 0) + 1) % 4;
      addRadio(`🎭 Déguisement changé : ${pNames[game.me.propType]} !`);
      return;
    }
    game.me.inspectTimer = 1.5;
    if (game.me.weapon === 'knife') SFX.playKnifeDraw(game.knifeStyle || 'classic');
  }
  if (e.code === 'KeyR') startReload(game.me);
  if (e.code === 'Digit1' && game.me.primary) switchWeapon(game.me, game.me.primary);
  if (e.code === 'Digit2' && game.me.secondary) switchWeapon(game.me, game.me.secondary);
  if (e.code === 'Digit3') switchWeapon(game.me, 'knife');
  if (e.code === 'Digit4' && game.me.grenades.length > 0) {
    const curIdx = game.me.grenades.indexOf(game.me.weapon);
    const nextG = game.me.grenades[(curIdx + 1) % game.me.grenades.length];
    switchWeapon(game.me, nextG);
  }
  if (e.code === 'Digit5' && game.me.hasC4) switchWeapon(game.me, 'c4');
  if (e.code === 'KeyQ') {
    const prev = game.me.prevWeapon;
    const target = (prev && prev !== game.me.weapon && (prev === 'knife' || prev === game.me.primary || prev === game.me.secondary))
      ? prev
      : ((game.me.weapon === game.me.primary) ? (game.me.secondary || 'knife') : (game.me.primary || 'knife'));
    switchWeapon(game.me, target);
  }
});

window.addEventListener('keyup', (e) => {
  game.keys[e.code] = false;
  if (e.code === 'Tab') {
    game.scoreboardOpen = false;
    DOM.scoreboardModal.classList.remove('open');
  }
});

function isSpectatingNow() {
  return !!(game.started && game.me && ((!game.me.alive && !isRespawnMode()) || game.specCasterMode));
}

function cycleSpectator() {
  game.specFreeCam = false;
  const alive = game.players.filter(p => p.alive);
  if (alive.length === 0) return;
  const idx = alive.findIndex(p => p.id === game.spectateIdx);
  game.spectateIdx = alive[(idx + 1) % alive.length].id;
}

function toggleFreeCam(force) {
  if (!isSpectatingNow()) return;
  const next = (force !== undefined) ? !!force : !game.specFreeCam;
  if (next && game.killcam && game.killcam.active) stopKillcamReplay();
  if (next && !game.specFreeCam) {
    const ref = getCameraEntity();
    if (ref) {
      const eye = getEyePos(ref);
      game.freeCam.x = eye.x;
      game.freeCam.y = Math.max(eye.y + 0.7, 2.2);
      game.freeCam.z = eye.z;
      game.freeCam.yaw = ref.yaw || 0;
      game.freeCam.pitch = clamp((ref.pitch || 0) - 0.12, -1.4, 1.4);
    } else {
      game.freeCam = { x: 0, y: 10, z: 0, yaw: 0, pitch: -0.4 };
    }
  }
  game.specFreeCam = next;
  if (next && canLockPointerNow() && !game.pointerLocked) requestLock();
  SFX.playUIClick();
  addRadio(next ? '🎥 Spectateur : FREE-CAM activée (ZQSD + Souris • Espace/E Haut • Ctrl/C Bas • Clic Droit/V = Vue Joueur)' : '🎥 Spectateur : Vue joueur (POV)', true);
  updateHUD(true);
}

function toggleSpecXray(force) {
  game.specXray = (force !== undefined) ? !!force : !game.specXray;
  SFX.playUIClick();
  addRadio(`👁 Rayons X (X-Ray) + Lignes de visée : ${game.specXray ? 'ON' : 'OFF'}`, true);
}

function toggleSpecTrails(force) {
  game.specTrails = (force !== undefined) ? !!force : !game.specTrails;
  SFX.playUIClick();
  addRadio(`☄ Trajectoires de grenades : ${game.specTrails ? 'ON' : 'OFF'}`, true);
}

function enterSpectatorCasterMode() {
  if (!game.started || !game.me) return;
  if (game.paused) togglePause(false);
  game.specCasterMode = true;
  if (game.killcam && game.killcam.active) stopKillcamReplay();
  if (game.me.alive) {
    game.me.alive = false;
    game.me.hp = 0;
    game.me.deathTime = game.simTime;
    game.me.scopeLevel = 0;
    game.me.specCaster = true;
    if (game.me.hasC4) {
      game.me.hasC4 = false;
      game.bomb.state = 'DROPPED';
      game.bomb.x = game.me.x; game.bomb.y = game.me.y; game.bomb.z = game.me.z;
    }
  }
  if (NET.role === 'CLIENT') NET.sendEvent({ type: 'SPEC_CASTER', active: true });
  game.specXray = true;
  game.specTrails = true;
  toggleFreeCam(true);
  if (NET.role !== 'CLIENT') checkRoundWinConditions();
  updateHUD(true);
}

function updateFreeCam(dt) {
  if (!isSpectatingNow() || !game.specFreeCam || game.paused || game.chatOpen || game.consoleOpen) return;
  if (game.killcam && game.killcam.active) return;
  const fc = game.freeCam;
  const cp = Math.cos(fc.pitch), sp = Math.sin(fc.pitch);
  const fx = Math.sin(fc.yaw) * cp, fy = sp, fz = -Math.cos(fc.yaw) * cp;
  const rx = Math.cos(fc.yaw), rz = Math.sin(fc.yaw);
  let fwd = 0, side = 0, up = 0;
  if (game.keys['KeyW'] || game.keys['ArrowUp']) fwd += 1;
  if (game.keys['KeyS'] || game.keys['ArrowDown']) fwd -= 1;
  if (game.keys['KeyD'] || game.keys['ArrowRight']) side += 1;
  if (game.keys['KeyA'] || game.keys['ArrowLeft']) side -= 1;
  if (game.keys['Space'] || game.keys['KeyE']) up += 1;
  if (game.keys['ControlLeft'] || game.keys['ControlRight'] || game.keys['KeyQ'] || game.keys['KeyC']) up -= 1;
  const spd = (game.keys['ShiftLeft'] || game.keys['ShiftRight']) ? 24 : 11.5;
  const mx = fx * fwd + rx * side;
  const my = fy * fwd + up;
  const mz = fz * fwd + rz * side;
  const ml = Math.hypot(mx, my, mz);
  if (ml > 0.001) {
    const b = (game.map && game.map.bounds) || { xMin: -45, xMax: 45, zMin: -45, zMax: 45 };
    fc.x = clamp(fc.x + (mx / ml) * spd * dt, b.xMin - 8, b.xMax + 8);
    fc.y = clamp(fc.y + (my / ml) * spd * dt, 0.7, 30);
    fc.z = clamp(fc.z + (mz / ml) * spd * dt, b.zMin - 8, b.zMax + 8);
  }
}

/* ============================================================================
   16A. MULTIPLAYER DIRECT P2P WEBRTC ENGINE (4-Digit Short Code + Up to 5 Players)
============================================================================ */
const MAX_HUMAN_PLAYERS = 8;
const SIGNAL_BASE = 'https://ntfy.sh';
const PUB_ROOM_SEEN = {};

/* ---- v28.17 : coordination entre onglets & détection des connexions bloquées ----
   La base n'accepte que HTTP/1.1 : un navigateur n'ouvre que 6 connexions vers elle, partagées par
   tous les onglets. Plusieurs onglets BilIbA ouverts (surtout un ancien resté en salon) peuvent tout
   bloquer : salon invisible, « aucune réponse »… On prévient clairement le joueur. */
const NET_TAB_ID = 't' + Math.random().toString(36).slice(2, 9);
const NET_TABS = {};
let _netTabsBC = null;
try { if (typeof BroadcastChannel !== 'undefined') _netTabsBC = new BroadcastChannel('biliba_net_tabs_v1'); } catch (_) { _netTabsBC = null; }
function netTabsAnnounce() {
  if (!_netTabsBC) return;
  try { _netTabsBC.postMessage({ id: NET_TAB_ID, role: (typeof NET !== 'undefined' ? NET.role : 'SOLO'), code: (typeof NET !== 'undefined' ? NET.roomCode : ''), at: Date.now() }); } catch (_) {}
}
if (_netTabsBC) {
  _netTabsBC.onmessage = (e) => {
    const d = e && e.data; if (!d || !d.id || d.id === NET_TAB_ID) return;
    if (d.bye) { delete NET_TABS[d.id]; return; }
    const isNew = !NET_TABS[d.id];
    NET_TABS[d.id] = { role: d.role || 'SOLO', code: d.code || '', seen: Date.now() };
    if (isNew) netTabsAnnounce();
  };
  setInterval(netTabsAnnounce, 3000);
  setTimeout(netTabsAnnounce, 200);
  window.addEventListener('pagehide', () => { try { _netTabsBC.postMessage({ id: NET_TAB_ID, bye: 1 }); } catch (_) {} });
}
function netOtherTabs() {
  const now = Date.now(), out = [];
  for (const [id, t] of Object.entries(NET_TABS)) { if (now - t.seen < 9000) out.push(t); else delete NET_TABS[id]; }
  return out;
}
function netWarnOtherTabs() {
  const others = netOtherTabs();
  const inRoom = others.filter(t => t.role && t.role !== 'SOLO');
  if (inRoom.length) {
    showGlobalNetToast(`⚠️ Un autre onglet BilIbA est déjà dans un salon${inRoom[0].code ? ' (#' + inRoom[0].code + ')' : ''}. Ferme-le, sinon la connexion risque de bloquer.`, 'err');
  } else if (others.length >= 2) {
    showGlobalNetToast(`⚠️ ${others.length + 1} onglets BilIbA sont ouverts : ferme ceux en trop pour que le salon fonctionne bien.`, 'warn');
  }
}
let _netStallShownAt = 0;
function netStallWarn() {
  const now = Date.now();
  if (now - _netStallShownAt < 15000) return;
  _netStallShownAt = now;
  const txt = '⚠️ Connexion bloquée : trop d\'onglets BilIbA ouverts (le navigateur limite les connexions). Ferme TOUS les autres onglets BilIbA, même anciens, puis réessaie.';
  showGlobalNetToast(txt, 'err');
  const hs = document.getElementById('hubPartyStatus');
  if (hs) { hs.textContent = txt; hs.className = 'hub-status-msg err'; }
}

async function encodeSDP(desc) {
  const json = JSON.stringify({ t: desc.type, s: desc.sdp });
  const bytes = new TextEncoder().encode(json);
  try {
    if (typeof CompressionStream !== 'undefined') {
      const cs = new CompressionStream('deflate-raw');
      const w = cs.writable.getWriter();
      w.write(bytes); w.close();
      const buf = await new Response(cs.readable).arrayBuffer();
      const u8 = new Uint8Array(buf);
      let bin = '';
      for (let i = 0; i < u8.length; i++) bin += String.fromCharCode(u8[i]);
      return 'CS2Z:' + btoa(bin);
    }
  } catch (_) {}
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return 'CS2R:' + btoa(bin);
}

async function decodeSDP(str) {
  const clean = (str || '').trim().replace(/\s+/g, '');
  if (!clean.startsWith('CS2Z:') && !clean.startsWith('CS2R:')) {
    throw new Error('Code invalide (doit commencer par CS2Z: ou CS2R:)');
  }
  const isZip = clean.startsWith('CS2Z:');
  const bin = atob(clean.slice(5));
  const u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  let text;
  if (isZip) {
    const ds = new DecompressionStream('deflate-raw');
    const w = ds.writable.getWriter();
    w.write(u8); w.close();
    const buf = await new Response(ds.readable).arrayBuffer();
    text = new TextDecoder().decode(buf);
  } else {
    text = new TextDecoder().decode(u8);
  }
  const obj = JSON.parse(text);
  return { type: obj.t, sdp: obj.s };
}

function waitIceGather(pc, timeoutMs = 900) {
  return new Promise(resolve => {
    if (!pc || pc.iceGatheringState === 'complete') { resolve(); return; }
    let done = false;
    let timer = null;
    const onState = () => {
      if (pc.iceGatheringState === 'complete') finish();
    };
    const onCand = (e) => {
      if (!e.candidate) finish();
    };
    const finish = () => {
      if (done) return;
      done = true;
      if (timer) { clearTimeout(timer); timer = null; }
      try { pc.removeEventListener('icegatheringstatechange', onState); } catch (_) {}
      try { pc.removeEventListener('icecandidate', onCand); } catch (_) {}
      resolve();
    };
    timer = setTimeout(finish, timeoutMs);
    pc.addEventListener('icegatheringstatechange', onState);
    pc.addEventListener('icecandidate', onCand);
  });
}

function getSignalCloudUrl(topic) {
  const base = (typeof ACCOUNTS !== 'undefined' && ACCOUNTS.getCloudUrl) ? ACCOUNTS.getCloudUrl() : '';
  if (!base || !topic) return '';
  return base + '/arcade_hub_v26/sig/' + encodeURIComponent(String(topic)) + '.json';
}

function sigClear(topic) {
  const url = getSignalCloudUrl(topic);
  if (!url) return Promise.resolve();
  try { return fetch(url, { method: 'DELETE', keepalive: true }).catch(() => {}); } catch (_) { return Promise.resolve(); }
}

async function sigPost(topic, obj) {
  const cloudUrl = getSignalCloudUrl(topic);
  if (cloudUrl) {
    const body = JSON.stringify({ _t: { '.sv': 'timestamp' }, p: obj });
    let lastErr = null;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await fetch(cloudUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body
        });
        if (res.ok) return;
        lastErr = new Error('Relais BilIbA indisponible (' + res.status + ')');
      } catch (err) {
        lastErr = err;
      }
      if (attempt === 0) await new Promise(r => setTimeout(r, 250));
    }
    throw lastErr || new Error('Relais BilIbA indisponible');
  }
  const res = await fetch(`${SIGNAL_BASE}/${topic}`, {
    method: 'POST',
    body: JSON.stringify(obj)
  });
  if (!res.ok) throw new Error('Relais de signalisation indisponible (' + res.status + ')');
}

function sigSubscribe(topic, onMsg, onOpen, onErr) {
  const cloudUrl = getSignalCloudUrl(topic);
  if (cloudUrl) {
    let closed = false;
    let opened = false;
    let sseAlive = false;
    let failCount = 0;
    let pollBusy = false;
    const seen = new Set();
    let es = null;

    const markOpen = () => {
      if (!opened && !closed) {
        opened = true;
        if (onOpen) { try { onOpen(); } catch (_) {} }
      }
    };

    const deliverEntry = (key, val) => {
      if (closed || !key || seen.has(key) || !val || typeof val !== 'object' || !val.p) return;
      seen.add(key);
      try { onMsg(val.p); } catch (_) {}
    };

    const deliverMap = (obj) => {
      if (!obj || typeof obj !== 'object') return;
      const entries = Object.entries(obj).sort((a, b) => ((a[1] && a[1]._t) || 0) - ((b[1] && b[1]._t) || 0));
      for (const [k, v] of entries) deliverEntry(k, v);
    };

    // v28.17 : plus de flux SSE permanent pour la signalisation. La base Firebase ne parle que
    // HTTP/1.1 et le navigateur limite à 6 connexions par serveur, TOUS ONGLETS CONFONDUS : chaque
    // flux permanent en moins laisse de la place aux autres onglets / au relais. Des requêtes courtes
    // toutes les 600 ms suffisent largement pour l'échange JOIN / OFFER / ANSWER.
    const stallTimer = setTimeout(() => { if (!opened && !closed) netStallWarn(); }, 7000);
    // Channel 2: Lightweight polling backup (700 ms) — guarantees delivery even if firewall kills SSE
    const pollOnce = async () => {
      if (closed || pollBusy) return;
      pollBusy = true;
      try {
        const res = await fetch(cloudUrl + '?t=' + Date.now(), { cache: 'no-store' });
        if (res.ok) {
          failCount = 0;
          markOpen();
          const data = await res.json();
          if (data && typeof data === 'object') deliverMap(data);
        } else {
          failCount++;
          if (failCount >= 6 && !sseAlive && onErr) onErr();
        }
      } catch (_) {
        failCount++;
        if (failCount >= 6 && !sseAlive && onErr) onErr();
      } finally {
        pollBusy = false;
      }
    };
    pollOnce();
    const pollTimer = setInterval(pollOnce, 600);

    return {
      close() {
        closed = true;
        clearInterval(pollTimer);
        clearTimeout(stallTimer);
        if (es) { try { es.close(); } catch (_) {} es = null; }
      }
    };
  }

  // Fallback if no cloud URL is configured
  const es = new EventSource(`${SIGNAL_BASE}/${topic}/sse`);
  es.addEventListener('open', () => { if (onOpen) onOpen(); });
  es.onmessage = (e) => {
    try {
      const env = JSON.parse(e.data);
      if (env.event !== 'message' || !env.message) return;
      const payload = JSON.parse(env.message);
      onMsg(payload);
    } catch (_) {}
  };
  es.onerror = () => { if (onErr) onErr(); };
  return es;
}

/* --- FIREBASE CLOUD RELAY TRANSPORT (HTTPS/443 FALLBACK WHEN DIRECT WEBRTC IS BLOCKED) --- */
function getRelayCloudBase(code) {
  const base = (typeof ACCOUNTS !== 'undefined' && ACCOUNTS.getCloudUrl) ? ACCOUNTS.getCloudUrl() : '';
  if (!base || !code) return '';
  return base + '/arcade_hub_v26/relay/' + encodeURIComponent(String(code));
}

function makeRelayEventSender(url) {
  let closed = false;
  let queue = [];
  let sending = false;
  const flush = async () => {
    if (closed || sending || queue.length === 0) return;
    sending = true;
    try {
      while (!closed && queue.length > 0) {
        const batch = queue.splice(0, 12);
        const body = JSON.stringify({ _t: { '.sv': 'timestamp' }, b: batch });
        try {
          await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            keepalive: body.length < 60000,
            body
          });
        } catch (_) {}
      }
    } finally {
      sending = false;
      if (!closed && queue.length > 0) flush();
    }
  };
  return {
    get readyState() { return closed ? 'closed' : 'open'; },
    send(raw) {
      if (closed || raw == null) return;
      queue.push(String(raw));
      if (queue.length > 120) queue.splice(0, queue.length - 120);
      flush();
    },
    close() { closed = true; queue.length = 0; }
  };
}

function makeRelayStateSender(url, minIntervalMs = 65) {
  let closed = false;
  let busy = false;
  let pending = null;
  let lastSentAt = 0;
  let seq = 0;
  let timer = null;
  const pump = async () => {
    if (closed || busy || pending == null) return;
    const wait = minIntervalMs - (Date.now() - lastSentAt);
    if (wait > 0) {
      if (!timer) timer = setTimeout(() => { timer = null; pump(); }, wait);
      return;
    }
    busy = true;
    const raw = pending;
    pending = null;
    lastSentAt = Date.now();
    seq++;
    try {
      await fetch(url, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ s: seq, d: raw })
      });
    } catch (_) {}
    busy = false;
    if (!closed && pending != null) pump();
  };
  return {
    get readyState() { return closed ? 'closed' : 'open'; },
    send(raw) {
      if (closed || raw == null) return;
      pending = String(raw);
      pump();
    },
    close() {
      closed = true;
      pending = null;
      if (timer) { clearTimeout(timer); timer = null; }
    }
  };
}

function relaySubscribeEvents(url, onRaw) {
  let closed = false;
  let sseAlive = false;
  let pollBusy = false;
  const seen = new Set();
  let es = null;

  const deliverEntry = (key, val) => {
    if (closed || !key || seen.has(key) || !val || typeof val !== 'object') return;
    seen.add(key);
    if (seen.size > 400) {
      const it = seen.values();
      for (let i = 0; i < 150; i++) { const n = it.next(); if (n.done) break; seen.delete(n.value); }
    }
    if (Array.isArray(val.b)) {
      for (const item of val.b) { try { onRaw(item); } catch (_) {} }
    } else if (typeof val.d === 'string') {
      try { onRaw(val.d); } catch (_) {}
    }
  };
  const deliverMap = (obj) => {
    if (!obj || typeof obj !== 'object') return;
    const entries = Object.entries(obj).sort((a, b) => ((a[1] && a[1]._t) || 0) - ((b[1] && b[1]._t) || 0));
    for (const [k, v] of entries) deliverEntry(k, v);
  };

  if (typeof EventSource !== 'undefined') {
    try {
      es = new EventSource(url);
      es.onopen = () => { sseAlive = true; };
      es.addEventListener('put', (e) => {
        if (closed) return;
        sseAlive = true;
        try {
          const d = JSON.parse(e.data);
          if (!d || d.data == null) return;
          if (d.path === '/') deliverMap(d.data);
          else if (typeof d.path === 'string' && d.path.startsWith('/')) {
            const k = d.path.slice(1).split('/')[0];
            deliverEntry(k, d.data);
          }
        } catch (_) {}
      });
      es.addEventListener('patch', (e) => {
        if (closed) return;
        sseAlive = true;
        try {
          const d = JSON.parse(e.data);
          if (d && d.path === '/' && d.data) deliverMap(d.data);
        } catch (_) {}
      });
      es.onerror = () => { sseAlive = false; };
    } catch (_) { es = null; }
  }

  const pollOnce = async () => {
    if (closed || pollBusy || sseAlive) return;
    pollBusy = true;
    try {
      const res = await fetch(url + '?t=' + Date.now(), { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        if (data && typeof data === 'object') deliverMap(data);
      }
    } catch (_) {}
    finally { pollBusy = false; }
  };
  const pollTimer = setInterval(pollOnce, 600);

  return {
    close() {
      closed = true;
      clearInterval(pollTimer);
      if (es) { try { es.close(); } catch (_) {} es = null; }
    }
  };
}

function relaySubscribeState(url, onRaw) {
  let closed = false;
  let sseAlive = false;
  let pollBusy = false;
  let lastSeq = -1;
  let es = null;

  const deliverVal = (val) => {
    if (closed || !val || typeof val !== 'object' || typeof val.d !== 'string') return;
    const s = Number(val.s || 0);
    if (s <= lastSeq) return;
    lastSeq = s;
    try { onRaw(val.d); } catch (_) {}
  };

  if (typeof EventSource !== 'undefined') {
    try {
      es = new EventSource(url);
      es.onopen = () => { sseAlive = true; };
      es.addEventListener('put', (e) => {
        if (closed) return;
        sseAlive = true;
        try {
          const d = JSON.parse(e.data);
          if (d && (d.path === '/' || d.path === '') && d.data) deliverVal(d.data);
        } catch (_) {}
      });
      es.addEventListener('patch', (e) => {
        if (closed) return;
        sseAlive = true;
        try {
          const d = JSON.parse(e.data);
          if (d && d.data) deliverVal(d.data);
        } catch (_) {}
      });
      es.onerror = () => { sseAlive = false; };
    } catch (_) { es = null; }
  }

  const pollOnce = async () => {
    if (closed || pollBusy || sseAlive) return;
    pollBusy = true;
    try {
      const res = await fetch(url + '?t=' + Date.now(), { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        if (data) deliverVal(data);
      }
    } catch (_) {}
    finally { pollBusy = false; }
  };
  const pollTimer = setInterval(pollOnce, 250);

  return {
    close() {
      closed = true;
      clearInterval(pollTimer);
      if (es) { try { es.close(); } catch (_) {} es = null; }
    }
  };
}

let _globalNetToastTimer = null;
function showGlobalNetToast(text, kind = 'warn') {
  const el = document.getElementById('globalNetToast');
  if (!el) return;
  el.textContent = text;
  el.className = kind === 'err' ? 'err show' : (kind === 'ok' ? 'ok show' : 'show');
  if (_globalNetToastTimer) clearTimeout(_globalNetToastTimer);
  _globalNetToastTimer = setTimeout(() => { el.classList.remove('show'); }, 4500);
}
window.showGlobalNetToast = showGlobalNetToast;

const NET = {
  role: 'SOLO', // 'SOLO' | 'HOST' | 'CLIENT'
  transport: 'P2P', // 'P2P' | 'RELAY'
  roomCode: '',
  roomName: 'Salon BilIbA CS:S',
  roomPass: '',
  isPublic: true,
  _pubHeartbeat: null,
  _publishedCode: '',
  clientReady: false,
  roomES: null,
  _hostRelayEventsES: null,
  _hostRelayStateES: null,
  _hostRelayStateSender: null,
  _keepaliveTimer: null,
  peers: new Map(), // Host: cid -> { cid, name, teamPref, assignedTeam, playerId, pc, dcState, dcEvents, connected, transport, pendingCands, remoteDescSet, lastSeenAt, leftNotified, rttMs }
  offlinePeerCid: null,
  // Client side:
  clientCid: '',
  pc: null,
  dcState: null,
  dcEvents: null,
  pendingCands: [],
  remoteDescSet: false,
  _relayFallbackTimer: null,
  _relaySafetyTimer: null,
  _relayTriggered: false,
  _clientRelayEventsES: null,
  _clientRelayStateES: null,
  lastHostSeenAt: 0,
  connected: false,
  _hostLeftNotified: false,
  rttMs: 2,
  snapAcc: 0,
  pingAcc: 0,
  clientLobbyPlayers: [],

  notifyLeaveEverywhere(name, reason = 'left') {
    const cleanName = String(name || 'Un joueur').slice(0, 20);
    const isHostLeft = (reason === 'host_left');
    const msg = isHostLeft
      ? `⚠️ L'Hôte (${cleanName}) a quitté / fermé le salon !`
      : (reason === 'kicked'
        ? `👢 ${cleanName} a été expulsé du salon.`
        : `🚪 ${cleanName} a quitté la partie !`);
    showGlobalNetToast(msg, isHostLeft ? 'err' : 'warn');
    try { appendLobbyChat('Système', msg); } catch (_) {}
    const hs = document.getElementById('hubPartyStatus');
    if (hs) { hs.textContent = msg; hs.className = isHostLeft ? 'hub-status-msg err' : 'hub-status-msg'; }
    if (game.started || window.ACTIVE_GAME === 'cs') {
      addRadio(msg, true);
      conLog(msg, 'warn');
    }
    if (window.FG_BRIDGE && window.FG_BRIDGE.onPeerLeft) {
      window.FG_BRIDGE.onPeerLeft(null, cleanName, reason, msg);
    }
    if (window.TT_BRIDGE && window.TT_BRIDGE.onPeerLeft) {
      window.TT_BRIDGE.onPeerLeft(null, cleanName, reason, msg);
    }
    if (window.BP_BRIDGE && window.BP_BRIDGE.onPeerLeft) {
      window.BP_BRIDGE.onPeerLeft(null, cleanName, reason, msg);
    }
    if (window.RB_BRIDGE && window.RB_BRIDGE.onPeerLeft) {
      window.RB_BRIDGE.onPeerLeft(null, cleanName, reason, msg);
    }
    if (window.GM_BRIDGE && window.GM_BRIDGE.onPeerLeft) {
      window.GM_BRIDGE.onPeerLeft(null, cleanName, reason, msg);
    }
    if (window.PC_BRIDGE && window.PC_BRIDGE.onPeerLeft) {
      window.PC_BRIDGE.onPeerLeft(null, cleanName, reason, msg);
    }
    if (window.KR_BRIDGE && window.KR_BRIDGE.onPeerLeft) {
      window.KR_BRIDGE.onPeerLeft(null, cleanName, reason, msg);
    }
    if (window.BILIBA_PLUGINS) window.BILIBA_PLUGINS.onPeerLeft(null, cleanName, reason, msg);
  },

  forgetPublicRoom(code) {
    const c = String(code || '');
    if (!c) return;
    const ep = this.getPublicRoomEndpoint(c);
    if (ep) { try { fetch(ep, { method: 'DELETE' }).catch(() => {}); } catch (_) {} }
    if (typeof ACCOUNTS !== 'undefined' && ACCOUNTS.publicRooms && ACCOUNTS.publicRooms[c]) delete ACCOUNTS.publicRooms[c];
    if (window.ARCADE_HUB && window.ARCADE_HUB.refreshPublicRoomsUI) window.ARCADE_HUB.refreshPublicRoomsUI();
  },

  markOutdated(remoteVer) {
    if (this._outdated) return;
    this._outdated = String(remoteVer || 'nouvelle version');
    if (this.role === 'HOST' && this._publishedCode) this.unpublishPublicRoom(this._publishedCode, false);
  },

  getPublicRoomEndpoint(code) {
    const base = (typeof ACCOUNTS !== 'undefined' && ACCOUNTS.getCloudUrl) ? ACCOUNTS.getCloudUrl() : '';
    if (!base || !code) return '';
    return base + '/arcade_hub_v26/publicRooms/' + encodeURIComponent(String(code)) + '.json';
  },

  publishPublicRoom() {
    if (this.role !== 'HOST' || !this.isPublic || !this.roomCode) return;
    // Onglet resté ouvert sur une ancienne version : personne d'à jour ne peut le rejoindre,
    // on arrête donc d'afficher ce salon dans la liste publique.
    if (this._outdated) { if (this._publishedCode) this.unpublishPublicRoom(this._publishedCode, false); return; }
    const ep = this.getPublicRoomEndpoint(this.roomCode);
    if (!ep) return;
    const acc = (typeof ACCOUNTS !== 'undefined' && ACCOUNTS.getActive) ? ACCOUNTS.getActive() : null;
    const hostName = ((acc && acc.name) || game.playerName || 'Hôte').trim().slice(0, 18);
    const isAdmin = !!(acc && (acc.id === 1 || acc.role === 'admin'));
    const now = Date.now();
    const payload = {
      code: this.roomCode,
      hostName,
      hostAdmin: isAdmin || /louis/i.test(hostName),
      players: this.getHumanCount(),
      maxPlayers: MAX_HUMAN_PLAYERS,
      game: window.ACTIVE_GAME || 'hub',
      ver: GAME_VERSION,
      createdAt: this._pubCreatedAt || now,
      updatedAt: now
    };
    this._pubCreatedAt = payload.createdAt;
    this._publishedCode = this.roomCode;
    fetch(ep, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    }).catch(() => {});
  },

  unpublishPublicRoom(codeOverride = '', keepalive = false) {
    if (this._pubHeartbeat) { clearInterval(this._pubHeartbeat); this._pubHeartbeat = null; }
    const code = codeOverride || this._publishedCode || (this.role === 'HOST' ? this.roomCode : '');
    this._publishedCode = '';
    this._pubCreatedAt = 0;
    if (!code) return;
    const ep = this.getPublicRoomEndpoint(code);
    if (!ep) return;
    try {
      fetch(ep, { method: 'DELETE', keepalive: !!keepalive }).catch(() => {});
    } catch (_) {}
  },

  setRoomPublic(pub) {
    const next = !!pub;
    this.isPublic = next;
    if (this.role === 'HOST' && this.roomCode) {
      if (next) {
        this.publishPublicRoom();
        if (!this._pubHeartbeat) {
          this._pubHeartbeat = setInterval(() => {
            if (this.role === 'HOST' && this.isPublic && this.roomCode) this.publishPublicRoom();
          }, 10000);
        }
      } else {
        this.unpublishPublicRoom(this.roomCode, false);
      }
      if (window.ARCADE_HUB) window.ARCADE_HUB.refreshPartyUI();
    }
  },

  leaveGracefully() {
    const myName = (game.playerName || 'Joueur').slice(0, 16);
    if (this.role === 'CLIENT' && this.connected) {
      this._hostLeftNotified = true;
      this.sendEvent({ type: 'LEAVE', name: myName });
    } else if (this.role === 'HOST') {
      this.unpublishPublicRoom(this.roomCode, true);
      if (this.peers.size > 0) this.broadcastEvent({ type: 'HOST_LEFT', name: myName });
    }
  },

  showVersionMismatchError(otherVer, roleLabel = "l'hôte du salon") {
    const other = otherVer ? String(otherVer) : 'une ancienne version';
    const msg = `❌ Version incompatible ! Impossible de jouer ensemble : tu es en ${GAME_VERSION} et ${roleLabel} est en ${other}. Mets BilIbA à jour (recharge la page) pour avoir la même version.`;
    setStatus('joinStatus', msg, 'err');
    const hs = document.getElementById('hubPartyStatus');
    if (hs) { hs.textContent = msg; hs.className = 'hub-status-msg err'; }
    showGlobalNetToast(msg, 'err');
    if (window.HUB_UPDATER && window.HUB_UPDATER.check) window.HUB_UPDATER.check(false);
  },

  _ensureKeepalive() {
    if (this._keepaliveTimer) return;
    this._keepaliveTimer = setInterval(() => {
      if (this.role === 'HOST') {
        const now = Date.now();
        const nowT = performance.now();
        for (const peer of [...this.peers.values()]) {
          if (!peer.connected) continue;
          if (peer.transport === 'RELAY' && (now - (peer.lastSeenAt || now)) > 20000) {
            this.handlePeerDisconnected(peer, 'left');
            continue;
          }
          this.sendEventTo(peer.cid, { type: 'PING', t: nowT, rtt: peer.rttMs });
        }
      } else if (this.role === 'CLIENT' && this.connected && this.transport === 'RELAY') {
        if ((Date.now() - (this.lastHostSeenAt || Date.now())) > 22000 && !this._hostLeftNotified) {
          this.handleHostDisconnected();
        }
      }
    }, 3000);
  },

  _ensureHostRelay() {
    const base = getRelayCloudBase(this.roomCode);
    if (!base) return false;
    if (!this._hostRelayStateSender) {
      this._hostRelayStateSender = makeRelayStateSender(base + '/st_h.json', 65);
    }
    if (!this._hostRelayEventsES) {
      const url = base + '/c2h.json';
      let closed = false;
      let sseAlive = false;
      let pollBusy = false;
      const seen = new Set();
      let es = null;

      const deliverPeerMsg = (cid, msgKey, val) => {
        if (closed || !cid || !msgKey || !val || typeof val !== 'object') return;
        const sk = cid + ':' + msgKey;
        if (seen.has(sk)) return;
        seen.add(sk);
        if (seen.size > 600) {
          const it = seen.values();
          for (let i = 0; i < 200; i++) { const n = it.next(); if (n.done) break; seen.delete(n.value); }
        }
        const peer = this.peers.get(cid);
        if (!peer) return;
        peer.lastSeenAt = Date.now();
        if (Array.isArray(val.b)) {
          for (const item of val.b) { try { this.onHostEventMsg(peer, item); } catch (_) {} }
        } else if (typeof val.d === 'string') {
          try { this.onHostEventMsg(peer, val.d); } catch (_) {}
        }
      };
      const deliverPeerMap = (cid, obj) => {
        if (!obj || typeof obj !== 'object') return;
        const entries = Object.entries(obj).sort((a, b) => ((a[1] && a[1]._t) || 0) - ((b[1] && b[1]._t) || 0));
        for (const [k, v] of entries) deliverPeerMsg(cid, k, v);
      };
      const deliverRootMap = (obj) => {
        if (!obj || typeof obj !== 'object') return;
        for (const [cid, msgs] of Object.entries(obj)) deliverPeerMap(cid, msgs);
      };

      if (typeof EventSource !== 'undefined') {
        try {
          es = new EventSource(url);
          es.onopen = () => { sseAlive = true; };
          es.addEventListener('put', (e) => {
            if (closed) return;
            sseAlive = true;
            try {
              const d = JSON.parse(e.data);
              if (!d || d.data == null) return;
              if (d.path === '/' || d.path === '') deliverRootMap(d.data);
              else if (typeof d.path === 'string' && d.path.startsWith('/')) {
                const parts = d.path.split('/').filter(Boolean);
                if (parts.length === 1) deliverPeerMap(parts[0], d.data);
                else if (parts.length >= 2) deliverPeerMsg(parts[0], parts[1], d.data);
              }
            } catch (_) {}
          });
          es.addEventListener('patch', (e) => {
            if (closed) return;
            sseAlive = true;
            try {
              const d = JSON.parse(e.data);
              if (d && d.path === '/' && d.data) deliverRootMap(d.data);
              else if (d && typeof d.path === 'string' && d.path.startsWith('/')) {
                const parts = d.path.split('/').filter(Boolean);
                if (parts.length === 1) deliverPeerMap(parts[0], d.data);
              }
            } catch (_) {}
          });
          es.onerror = () => { sseAlive = false; };
        } catch (_) { es = null; }
      }

      const pollOnce = async () => {
        if (closed || pollBusy || sseAlive) return;
        pollBusy = true;
        try {
          const res = await fetch(url + '?t=' + Date.now(), { cache: 'no-store' });
          if (res.ok) {
            const data = await res.json();
            if (data && typeof data === 'object') deliverRootMap(data);
          }
        } catch (_) {}
        finally { pollBusy = false; }
      };
      const pollTimer = setInterval(pollOnce, 600);
      this._hostRelayEventsES = {
        close() {
          closed = true;
          clearInterval(pollTimer);
          if (es) { try { es.close(); } catch (_) {} es = null; }
        }
      };
    }

    if (!this._hostRelayStateES) {
      const url = base + '/st_c.json';
      let closed = false;
      let sseAlive = false;
      let pollBusy = false;
      let es = null;

      const deliverPeerState = (cid, val) => {
        if (closed || !cid || !val || typeof val !== 'object' || typeof val.d !== 'string') return;
        const peer = this.peers.get(cid);
        if (!peer) return;
        const s = Number(val.s || 0);
        if (s <= (peer._lastRelaySeq || 0)) return;
        peer._lastRelaySeq = s;
        peer.lastSeenAt = Date.now();
        try { this.onHostStateMsg(peer, val.d); } catch (_) {}
      };
      const deliverRootStates = (obj) => {
        if (!obj || typeof obj !== 'object') return;
        for (const [cid, val] of Object.entries(obj)) deliverPeerState(cid, val);
      };

      if (typeof EventSource !== 'undefined') {
        try {
          es = new EventSource(url);
          es.onopen = () => { sseAlive = true; };
          es.addEventListener('put', (e) => {
            if (closed) return;
            sseAlive = true;
            try {
              const d = JSON.parse(e.data);
              if (!d || d.data == null) return;
              if (d.path === '/' || d.path === '') deliverRootStates(d.data);
              else if (typeof d.path === 'string' && d.path.startsWith('/')) {
                const cid = d.path.slice(1).split('/')[0];
                if (cid) deliverPeerState(cid, d.data);
              }
            } catch (_) {}
          });
          es.addEventListener('patch', (e) => {
            if (closed) return;
            sseAlive = true;
            try {
              const d = JSON.parse(e.data);
              if (d && d.data && typeof d.data === 'object') deliverRootStates(d.data);
            } catch (_) {}
          });
          es.onerror = () => { sseAlive = false; };
        } catch (_) { es = null; }
      }

      const pollOnce = async () => {
        if (closed || pollBusy || sseAlive) return;
        pollBusy = true;
        try {
          const res = await fetch(url + '?t=' + Date.now(), { cache: 'no-store' });
          if (res.ok) {
            const data = await res.json();
            if (data && typeof data === 'object') deliverRootStates(data);
          }
        } catch (_) {}
        finally { pollBusy = false; }
      };
      const pollTimer = setInterval(pollOnce, 250);
      this._hostRelayStateES = {
        close() {
          closed = true;
          clearInterval(pollTimer);
          if (es) { try { es.close(); } catch (_) {} es = null; }
        }
      };
    }
    return true;
  },

  reset() {
    this.unpublishPublicRoom('', false);
    if (this._relayFallbackTimer) { clearTimeout(this._relayFallbackTimer); this._relayFallbackTimer = null; }
    if (this._relaySafetyTimer) { clearTimeout(this._relaySafetyTimer); this._relaySafetyTimer = null; }
    if (this._keepaliveTimer) { clearInterval(this._keepaliveTimer); this._keepaliveTimer = null; }
    this._relayTriggered = false;
    if (this.roomCode) {
      if (this.role === 'HOST') {
        sigClear(`cs2d2_rm_${this.roomCode}`);
        const rb = getRelayCloudBase(this.roomCode);
        if (rb) { try { fetch(rb + '.json', { method: 'DELETE', keepalive: true }).catch(() => {}); } catch (_) {} }
      } else if (this.role === 'CLIENT' && this.clientCid) {
        sigClear(`cs2d2_rm_${this.roomCode}_${this.clientCid}`);
        const rb = getRelayCloudBase(this.roomCode);
        if (rb) {
          ['c2h', 'h2c', 'st_c'].forEach(ch => {
            try { fetch(`${rb}/${ch}/${encodeURIComponent(this.clientCid)}.json`, { method: 'DELETE', keepalive: true }).catch(() => {}); } catch (_) {}
          });
        }
      }
    }
    if (this.roomES) { try { this.roomES.close(); } catch (_) {} this.roomES = null; }
    if (this._hostRelayEventsES) { try { this._hostRelayEventsES.close(); } catch (_) {} this._hostRelayEventsES = null; }
    if (this._hostRelayStateES) { try { this._hostRelayStateES.close(); } catch (_) {} this._hostRelayStateES = null; }
    if (this._hostRelayStateSender) { try { this._hostRelayStateSender.close(); } catch (_) {} this._hostRelayStateSender = null; }
    if (this._clientRelayEventsES) { try { this._clientRelayEventsES.close(); } catch (_) {} this._clientRelayEventsES = null; }
    if (this._clientRelayStateES) { try { this._clientRelayStateES.close(); } catch (_) {} this._clientRelayStateES = null; }

    for (const peer of this.peers.values()) {
      peer.leftNotified = true;
      try { if (peer.pc) { peer.pc.onconnectionstatechange = null; peer.pc.oniceconnectionstatechange = null; } } catch (_) {}
      try { if (peer.dcEvents) { peer.dcEvents.onopen = null; peer.dcEvents.onclose = null; peer.dcEvents.close(); } } catch (_) {}
      try { if (peer.dcState) { peer.dcState.onclose = null; peer.dcState.close(); } } catch (_) {}
      try { if (peer.pc) peer.pc.close(); } catch (_) {}
    }
    this.peers.clear();
    this.offlinePeerCid = null;
    try { if (this.pc) { this.pc.onconnectionstatechange = null; this.pc.oniceconnectionstatechange = null; this.pc.ondatachannel = null; } } catch (_) {}
    try { if (this.dcEvents) { this.dcEvents.onopen = null; this.dcEvents.onclose = null; this.dcEvents.close(); } } catch (_) {}
    try { if (this.dcState) { this.dcState.onclose = null; this.dcState.close(); } } catch (_) {}
    try { if (this.pc) this.pc.close(); } catch (_) {}
    this.pc = null; this.dcState = null; this.dcEvents = null;
    this.pendingCands = [];
    this.remoteDescSet = false;
    this.connected = false;
    this._hostLeftNotified = false;
    this.roomCode = '';
    this.role = 'SOLO';
    this.transport = 'P2P';
    this.clientLobbyPlayers = [];
    DOM.netBadge.style.display = 'none';
    if (window.ARCADE_HUB) window.ARCADE_HUB.refreshPartyUI();
  },

  makePC(withStun = true) {
    const cfg = withStun
      ? {
          iceCandidatePoolSize: 6,
          iceServers: [
            { urls: 'stun:stun.l.google.com:19302' },
            { urls: 'stun:stun1.l.google.com:19302' },
            { urls: 'stun:stun2.l.google.com:19302' },
            { urls: 'stun:stun3.l.google.com:19302' },
            { urls: 'stun:stun4.l.google.com:19302' },
            { urls: 'stun:stun.cloudflare.com:3478' }
          ]
        }
      : { iceServers: [] };
    return new RTCPeerConnection(cfg);
  },

  getHumanCount() {
    let n = 1;
    for (const p of this.peers.values()) if (p.connected) n++;
    return n;
  },

  sendEvent(obj) {
    // Client -> Host
    if (!this.dcEvents || this.dcEvents.readyState !== 'open') return;
    try { this.dcEvents.send(JSON.stringify(obj)); } catch (_) {}
  },

  sendEventTo(cid, obj) {
    const peer = this.peers.get(cid);
    if (!peer || !peer.dcEvents || peer.dcEvents.readyState !== 'open') return;
    try { peer.dcEvents.send(JSON.stringify(obj)); } catch (_) {}
  },

  sendToPeerEvent(cid, obj) {
    return this.sendEventTo(cid, obj);
  },

  broadcastEvent(obj, excludeCid = null) {
    const raw = JSON.stringify(obj);
    for (const peer of this.peers.values()) {
      if (peer.cid === excludeCid) continue;
      if (peer.dcEvents && peer.dcEvents.readyState === 'open') {
        try { peer.dcEvents.send(raw); } catch (_) {}
      }
    }
  },

  sendState(obj) {
    if (!this.dcState || this.dcState.readyState !== 'open') return;
    try { this.dcState.send(JSON.stringify(obj)); } catch (_) {}
  },

  broadcastState(obj, excludeCid = null) {
    const raw = JSON.stringify(obj);
    let hasRelay = false;
    for (const peer of this.peers.values()) {
      if (peer.cid === excludeCid) continue;
      if (peer.transport === 'RELAY') {
        if (peer.connected) hasRelay = true;
        continue;
      }
      if (peer.dcState && peer.dcState.readyState === 'open') {
        try { peer.dcState.send(raw); } catch (_) {}
      }
    }
    if (hasRelay && this._hostRelayStateSender) {
      this._hostRelayStateSender.send(raw);
    }
  },

  // --- HOST: 4-DIGIT SHORT ROOM CODE (PUBLIC OR PRIVATE, NO PASSWORD) ---
  hostCreateShortRoom(isPublic = true) {
    this.reset();
    this.role = 'HOST';
    this.transport = 'P2P';
    this.roomPass = '';
    this.isPublic = !!isPublic;
    const code = String(randInt(1000, 9999));
    this.roomCode = code;
    const topic = `cs2d2_rm_${code}`;
    document.getElementById('hostRoomCode').textContent = code;
    document.getElementById('hostCopyCodeBtn').disabled = false;
    document.getElementById('hostLaunchBtn').disabled = false;
    setStatus('hostStatus', `Connexion au salon #${code}...`);
    renderHostLobby();
    if (window.ARCADE_HUB) window.ARCADE_HUB.refreshPartyUI();

    const rb = getRelayCloudBase(code);
    const clearRelayP = rb ? fetch(rb + '.json', { method: 'DELETE', keepalive: true }).catch(() => {}) : Promise.resolve();

    netWarnOtherTabs();
    let clearDone = false;
    const clearTimeoutP = new Promise(res => setTimeout(() => { if (!clearDone) netStallWarn(); res(); }, 5000));
    Promise.race([Promise.all([sigClear(topic), clearRelayP]).then(() => { clearDone = true; }), clearTimeoutP]).finally(() => {
      if (this.role !== 'HOST' || this.roomCode !== code) return;
      if (this.roomES) return;
      this.roomES = sigSubscribe(
        topic,
        (msg) => this.onHostSignal(msg),
        () => {
          if (this.isPublic) {
            this.publishPublicRoom();
            if (!this._pubHeartbeat) {
              this._pubHeartbeat = setInterval(() => {
                if (this.role === 'HOST' && this.isPublic && this.roomCode) this.publishPublicRoom();
              }, 10000);
            }
          }
          const visTxt = this.isPublic ? ' 🌐 Public (visible dans le menu)' : ' 🔒 Privé (code requis)';
          setStatus('hostStatus', `Salon #${code}${visTxt} ouvert ! Jusqu'à ${MAX_HUMAN_PLAYERS} joueurs.`, 'ok');
          const hs = document.getElementById('hubPartyStatus');
          if (hs) {
            hs.textContent = this.isPublic
              ? `🌐 Salon public #${code} ouvert ! Tout le monde peut le rejoindre depuis le menu.`
              : `🔒 Salon privé #${code} ouvert ! Partage ce code à 4 chiffres à tes potes.`;
            hs.className = 'hub-status-msg ok';
          }
        },
        () => {
          const errTxt = `Relais Internet lent ou bloqué — utilisez le mode hors-ligne ci-dessous si vous êtes sans Internet.`;
          setStatus('hostStatus', errTxt, 'err');
          const hs = document.getElementById('hubPartyStatus');
          if (hs) { hs.textContent = errTxt; hs.className = 'hub-status-msg err'; }
        }
      );
    });
  },

  async onHostSignal(msg) {
    if (!msg || !msg.type) return;
    if (msg.type === 'JOIN' && msg.cid) {
      const clientVer = String(msg.ver || '').trim();
      if (!clientVer || clientVer !== GAME_VERSION) {
        const cLabel = clientVer || 'ancienne version';
        sigPost(`cs2d2_rm_${this.roomCode}_${msg.cid}`, {
          type: 'VERSION_MISMATCH',
          hostVer: GAME_VERSION,
          clientVer: cLabel
        }).catch(() => {});
        const pName = (msg.name || 'Un joueur').slice(0, 16);
        const warnMsg = `⚠️ ${pName} bloqué : version différente (${cLabel} ≠ ${GAME_VERSION}).`;
        showGlobalNetToast(warnMsg, 'err');
        const hs = document.getElementById('hubPartyStatus');
        if (hs) { hs.textContent = warnMsg; hs.className = 'hub-status-msg err'; }
        return;
      }
      if (this.getHumanCount() >= MAX_HUMAN_PLAYERS) {
        sigPost(`cs2d2_rm_${this.roomCode}_${msg.cid}`, { type: 'FULL' }).catch(() => {});
        return;
      }
      if (this.peers.has(msg.cid)) return;
      const peer = this.createHostPeer(msg.cid, (msg.name || 'Joueur').slice(0, 16), msg.team || 'AUTO', true);
      try {
        const offer = await peer.pc.createOffer();
        await peer.pc.setLocalDescription(offer);
        await waitIceGather(peer.pc, 900);
        const sdpCode = await encodeSDP(peer.pc.localDescription);
        await sigPost(`cs2d2_rm_${this.roomCode}_${msg.cid}`, { type: 'OFFER', sdp: sdpCode, ver: GAME_VERSION });
      } catch (err) {
        this.peers.delete(msg.cid);
      }
    } else if (msg.type === 'ANSWER' && msg.cid && msg.sdp) {
      const peer = this.peers.get(msg.cid);
      if (!peer || !peer.pc || peer.transport === 'RELAY') return;
      try {
        const ans = await decodeSDP(msg.sdp);
        await peer.pc.setRemoteDescription(ans);
        peer.remoteDescSet = true;
        if (Array.isArray(peer.pendingCands) && peer.pendingCands.length) {
          const list = peer.pendingCands.splice(0);
          for (const c of list) {
            try { await peer.pc.addIceCandidate(new RTCIceCandidate(c)); } catch (_) {}
          }
        }
      } catch (_) {}
    } else if (msg.type === 'CAND' && msg.cid && msg.c) {
      const peer = this.peers.get(msg.cid);
      if (!peer || !peer.pc || peer.transport === 'RELAY') return;
      if (peer.remoteDescSet) {
        try { await peer.pc.addIceCandidate(new RTCIceCandidate(msg.c)); } catch (_) {}
      } else {
        if (!peer.pendingCands) peer.pendingCands = [];
        peer.pendingCands.push(msg.c);
      }
    } else if (msg.type === 'RELAY_REQ' && msg.cid) {
      const clientVer = String(msg.ver || '').trim();
      if (!clientVer || clientVer !== GAME_VERSION) {
        sigPost(`cs2d2_rm_${this.roomCode}_${msg.cid}`, {
          type: 'VERSION_MISMATCH',
          hostVer: GAME_VERSION,
          clientVer: clientVer || 'ancienne version'
        }).catch(() => {});
        return;
      }
      let peer = this.peers.get(msg.cid);
      if (!peer && this.getHumanCount() >= MAX_HUMAN_PLAYERS) {
        sigPost(`cs2d2_rm_${this.roomCode}_${msg.cid}`, { type: 'FULL' }).catch(() => {});
        return;
      }
      const rb = getRelayCloudBase(this.roomCode);
      if (!rb) return;
      if (!peer) {
        peer = {
          cid: msg.cid,
          name: (msg.name || 'Joueur').slice(0, 16),
          teamPref: msg.team || 'AUTO',
          assignedTeam: 'CT',
          playerId: null,
          ready: false,
          pc: null,
          dcState: null,
          dcEvents: null,
          connected: false,
          leftNotified: false,
          rttMs: 45,
          pendingCands: [],
          remoteDescSet: false,
          transport: 'RELAY',
          lastSeenAt: Date.now(),
          _lastRelaySeq: 0
        };
        this.peers.set(msg.cid, peer);
      } else {
        if (msg.name) peer.name = String(msg.name).slice(0, 16);
        if (msg.team) peer.teamPref = msg.team;
        try { if (peer.pc) { peer.pc.onconnectionstatechange = null; peer.pc.oniceconnectionstatechange = null; } } catch (_) {}
        try { if (peer.dcEvents) { peer.dcEvents.onopen = null; peer.dcEvents.onclose = null; peer.dcEvents.close(); } } catch (_) {}
        try { if (peer.dcState) { peer.dcState.onclose = null; peer.dcState.close(); } } catch (_) {}
        try { if (peer.pc) peer.pc.close(); } catch (_) {}
        peer.pc = null; peer.dcState = null; peer.dcEvents = null;
      }
      const wasConnected = !!peer.connected;
      peer.transport = 'RELAY';
      peer.dcEvents = makeRelayEventSender(rb + '/h2c/' + encodeURIComponent(msg.cid) + '.json');
      peer.connected = true;
      peer.leftNotified = false;
      peer.lastSeenAt = Date.now();
      peer._lastRelaySeq = 0;
      this._ensureHostRelay();
      this._ensureKeepalive();
      this.connected = true;
      DOM.netBadge.style.display = 'block';
      DOM.netBadge.style.color = '#8ff0a4';
      this.updateHostNetBadge();
      renderHostLobby();
      this.broadcastLobbyState();
      if (!wasConnected) {
        setStatus('hostStatus', `${peer.name} a rejoint le salon via Relais Cloud (${this.getHumanCount()}/${MAX_HUMAN_PLAYERS}) ! Cliquez sur « Lancer le Match » quand tout le monde est prêt.`, 'ok');
        showGlobalNetToast(`☁️ ${peer.name} a rejoint le salon (Relais Cloud) !`, 'ok');
      }
      if (window.ARCADE_HUB) window.ARCADE_HUB.refreshPartyUI();
      sigPost(`cs2d2_rm_${this.roomCode}_${msg.cid}`, { type: 'RELAY_OK', cid: msg.cid, ver: GAME_VERSION }).catch(() => {});
    }
  },

  hostSwapPeerTeam(cid) {
    if (cid === 'HOST') {
      game.playerTeam = (game.playerTeam === 'CT') ? 'T' : 'CT';
      syncCampButtons();
      renderHostLobby();
      this.broadcastLobbyState();
      return;
    }
    const peer = this.peers.get(cid);
    if (!peer) return;
    peer.teamPref = (peer.assignedTeam === 'CT') ? 'T' : 'CT';
    renderHostLobby();
    this.broadcastLobbyState();
  },

  hostShuffleTeams() {
    if (this.role !== 'HOST') return;
    const all = [{ isHost: true }, ...[...this.peers.values()].filter(p => p.connected).map(p => ({ isHost: false, peer: p }))];
    for (let i = all.length - 1; i > 0; i--) {
      const j = randInt(0, i);
      [all[i], all[j]] = [all[j], all[i]];
    }
    all.forEach((item, idx) => {
      const tm = (idx % 2 === 0) ? 'CT' : 'T';
      if (item.isHost) { game.playerTeam = tm; syncCampButtons(); }
      else { item.peer.teamPref = tm; }
    });
    SFX.playUIClick();
    renderHostLobby();
    this.broadcastLobbyState();
  },

  hostReopenSignaling() {
    if (this.role !== 'HOST' || !this.roomCode || this.roomES) return;
    const topic = `cs2d2_rm_${this.roomCode}`;
    this.roomES = sigSubscribe(
      topic,
      (msg) => this.onHostSignal(msg),
      () => {
        const visTxt = this.isPublic ? ' 🌐 Public' : ' 🔒 Privé';
        setStatus('hostStatus', `Retour au salon #${this.roomCode}${visTxt} — tous tes potes sont toujours connectés !`, 'ok');
      },
      () => {}
    );
  },

  hostReturnToLobby() {
    if (this.role !== 'HOST') return;
    togglePause(false);
    closeMapVote();
    closeMatchPodium();
    const kc = document.getElementById('killerCard'); if (kc) kc.classList.remove('open');
    const et = document.getElementById('eloToast'); if (et) et.classList.remove('open');
    game.started = false;
    DOM.hud.classList.remove('active');
    DOM.crosshair.style.display = 'none';
    DOM.awpScope.style.display = 'none';
    DOM.startModal.classList.add('open');
    for (const peer of this.peers.values()) peer.ready = false;
    this.broadcastEvent({ type: 'RETURN_LOBBY' });
    this.hostReopenSignaling();
    switchStartTab('host');
    renderHostLobby();
    this.broadcastLobbyState();
    ACCOUNTS.renderAll();
  },

  handlePeerDisconnected(peer, reason = 'left') {
    if (!peer || peer.leftNotified) return;
    peer.leftNotified = true;
    const wasConnected = !!peer.connected;
    peer.connected = false;
    const pName = (peer.name || 'Joueur').slice(0, 16);
    const cid = peer.cid;
    if (peer.playerId != null && game.players[peer.playerId]) {
      const rp = game.players[peer.playerId];
      rp.isRemote = false; rp.peerCid = null; rp.specCaster = false;
    }
    this.peers.delete(cid);
    try { if (peer.pc) { peer.pc.onconnectionstatechange = null; peer.pc.oniceconnectionstatechange = null; } } catch (_) {}
    try { if (peer.dcEvents) { peer.dcEvents.onopen = null; peer.dcEvents.onclose = null; peer.dcEvents.close(); } } catch (_) {}
    try { if (peer.dcState) { peer.dcState.onclose = null; peer.dcState.close(); } } catch (_) {}
    try { if (peer.pc) peer.pc.close(); } catch (_) {}

    if (wasConnected) {
      const msg = reason === 'kicked' ? `👢 ${pName} a été expulsé du salon.` : `🚪 ${pName} a quitté la partie !`;
      this.broadcastEvent({ type: 'PEER_LEFT', cid, name: pName, reason });
      if (window.FG_BRIDGE && window.FG_BRIDGE.onPeerLeft) window.FG_BRIDGE.onPeerLeft(cid, pName, reason, msg);
      if (window.TT_BRIDGE && window.TT_BRIDGE.onPeerLeft) window.TT_BRIDGE.onPeerLeft(cid, pName, reason, msg);
      if (window.BP_BRIDGE && window.BP_BRIDGE.onPeerLeft) window.BP_BRIDGE.onPeerLeft(cid, pName, reason, msg);
      if (window.RB_BRIDGE && window.RB_BRIDGE.onPeerLeft) window.RB_BRIDGE.onPeerLeft(cid, pName, reason, msg);
      if (window.GM_BRIDGE && window.GM_BRIDGE.onPeerLeft) window.GM_BRIDGE.onPeerLeft(cid, pName, reason, msg);
      if (window.PC_BRIDGE && window.PC_BRIDGE.onPeerLeft) window.PC_BRIDGE.onPeerLeft(cid, pName, reason, msg);
      if (window.KR_BRIDGE && window.KR_BRIDGE.onPeerLeft) window.KR_BRIDGE.onPeerLeft(cid, pName, reason, msg);
      if (window.BILIBA_PLUGINS) window.BILIBA_PLUGINS.onPeerLeft(cid, pName, reason, msg);
      showGlobalNetToast(msg, 'warn');
      try { appendLobbyChat('Système', msg); } catch (_) {}
      const hs = document.getElementById('hubPartyStatus');
      if (hs) { hs.textContent = msg; hs.className = 'hub-status-msg'; }
      setStatus('hostStatus', msg);
      if (game.started || window.ACTIVE_GAME === 'cs') {
        addRadio(msg + (peer.playerId != null ? ' (remplacé par un bot)' : ''), true);
        conLog(msg, 'warn');
      }
    }
    renderHostLobby();
    this.broadcastLobbyState();
    this.updateHostNetBadge();
    if (window.ARCADE_HUB) window.ARCADE_HUB.refreshPartyUI();
  },

  hostKickPeer(cid) {
    const peer = this.peers.get(cid);
    if (!peer) return;
    this.sendEventTo(cid, { type: 'KICKED' });
    setTimeout(() => this.handlePeerDisconnected(peer, 'kicked'), 120);
  },

  sendLobbyChat(text) {
    const clean = (text || '').trim().slice(0, 90);
    if (!clean) return;
    const sender = (game.playerName || 'Joueur').slice(0, 16);
    appendLobbyChat(sender, clean);
    if (this.role === 'HOST') {
      this.broadcastEvent({ type: 'LOBBY_CHAT', sender, text: clean });
    } else if (this.role === 'CLIENT') {
      this.sendEvent({ type: 'LOBBY_CHAT', sender, text: clean });
    }
  },

  createHostPeer(cid, name, teamPref, withStun) {
    const pc = this.makePC(withStun);
    const dcState = pc.createDataChannel('cs_state', { ordered: false, maxRetransmits: 0 });
    const dcEvents = pc.createDataChannel('cs_events', { ordered: true });
    const peer = {
      cid, name, teamPref, assignedTeam: 'CT', playerId: null, ready: false,
      pc, dcState, dcEvents, connected: false, leftNotified: false, rttMs: 2,
      transport: 'P2P', pendingCands: [], remoteDescSet: false, lastSeenAt: Date.now()
    };
    this.peers.set(cid, peer);

    pc.addEventListener('icecandidate', (e) => {
      if (e.candidate && this.role === 'HOST' && this.roomCode && peer.transport === 'P2P' && !peer.connected) {
        sigPost(`cs2d2_rm_${this.roomCode}_${cid}`, { type: 'CAND', c: e.candidate.toJSON() }).catch(() => {});
      }
    });

    dcState.onmessage = (m) => this.onHostStateMsg(peer, m.data);
    dcEvents.onmessage = (m) => this.onHostEventMsg(peer, m.data);
    dcEvents.onopen = () => {
      if (peer.transport === 'RELAY') return;
      peer.connected = true;
      peer.lastSeenAt = Date.now();
      this.connected = true;
      this._ensureKeepalive();
      DOM.netBadge.style.display = 'block';
      DOM.netBadge.style.color = '#8ff0a4';
      this.updateHostNetBadge();
      renderHostLobby();
      this.broadcastLobbyState();
      setStatus('hostStatus', `${peer.name} a rejoint le salon (${this.getHumanCount()}/${MAX_HUMAN_PLAYERS}) ! Cliquez sur « Lancer le Match » quand tout le monde est prêt.`, 'ok');
      showGlobalNetToast(`✅ ${peer.name} a rejoint le salon !`, 'ok');
      if (window.ARCADE_HUB) window.ARCADE_HUB.refreshPartyUI();
    };
    dcEvents.onclose = () => {
      if (peer.connected && peer.transport === 'P2P') this.handlePeerDisconnected(peer, 'left');
    };
    pc.onconnectionstatechange = () => {
      if (peer.connected && peer.transport === 'P2P' && (pc.connectionState === 'disconnected' || pc.connectionState === 'failed' || pc.connectionState === 'closed')) {
        this.handlePeerDisconnected(peer, 'left');
      }
    };
    return peer;
  },

  updateHostNetBadge() {
    const cnt = this.getHumanCount();
    let maxRtt = 1;
    let anyRelay = false;
    for (const p of this.peers.values()) {
      if (p.connected) {
        if (p.rttMs > maxRtt) maxRtt = p.rttMs;
        if (p.transport === 'RELAY') anyRelay = true;
      }
    }
    DOM.netBadge.textContent = `${anyRelay ? '☁️ ' : ''}P2P HÔTE (${cnt}/${MAX_HUMAN_PLAYERS}) • ${maxRtt} ms`;
  },

  broadcastLobbyState() {
    if (this.role !== 'HOST') return;
    const humans = computeLobbyTeams();
    this.broadcastEvent({
      type: 'LOBBY_UPDATE',
      ver: GAME_VERSION,
      roomName: this.roomName || 'Salon BilIbA CS:S',
      locked: !this.isPublic,
      isPublic: !!this.isPublic,
      gameMode: game.gameMode,
      mapId: game.mapId,
      customMapData: game.mapId === 'custom_forge' ? FORGE.getCompactBlueprint() : null,
      winRounds: game.winRounds,
      mutators: { ...game.mutators },
      players: humans.map(h => ({ name: h.name, team: h.team, isHost: h.isHost, elo: h.elo, ready: h.isHost ? true : !!(h.peer && h.peer.ready) }))
    });
    if (this.isPublic) this.publishPublicRoom();
  },

  syncMyProfile() {
    if (typeof ACCOUNTS === 'undefined') return;
    const myPub = ACCOUNTS.getPublicProfile();
    if (this.role === 'CLIENT') {
      this.sendEvent({ type: 'PROFILE_SYNC', profile: myPub });
    } else if (this.role === 'HOST') {
      if (myPub && !myPub.isGuest) this.broadcastEvent({ type: 'PROFILE_SYNC', profile: myPub });
      for (const peer of this.peers.values()) {
        if (peer.connected && peer.profile && !peer.profile.isGuest) {
          this.broadcastEvent({ type: 'PROFILE_SYNC', profile: peer.profile }, peer.cid);
        }
      }
    }
  },

  // --- HOST: OFFLINE MANUAL FALLBACK (2 players, 0 internet) ---
  async hostCreateOfflineOffer() {
    this.reset();
    this.role = 'HOST';
    const cid = 'offline_p2';
    this.offlinePeerCid = cid;
    const peer = this.createHostPeer(cid, 'Pote', 'AUTO', false);
    const offer = await peer.pc.createOffer();
    await peer.pc.setLocalDescription(offer);
    await waitIceGather(peer.pc, 2000);
    return encodeSDP(peer.pc.localDescription);
  },

  async hostAcceptOfflineAnswer(code) {
    const peer = this.peers.get(this.offlinePeerCid);
    if (!peer) throw new Error('Générez d\'abord l\'offre hors-ligne.');
    const ans = await decodeSDP(code);
    await peer.pc.setRemoteDescription(ans);
  },

  _onClientConnected(isRelay = false) {
    if (this._relayFallbackTimer) { clearTimeout(this._relayFallbackTimer); this._relayFallbackTimer = null; }
    if (this._relaySafetyTimer) { clearTimeout(this._relaySafetyTimer); this._relaySafetyTimer = null; }
    this.connected = true;
    this.transport = isRelay ? 'RELAY' : 'P2P';
    this._hostLeftNotified = false;
    this.lastHostSeenAt = Date.now();
    if (this.roomCode && this.clientCid) sigClear(`cs2d2_rm_${this.roomCode}_${this.clientCid}`);
    if (this.roomES) { try { this.roomES.close(); } catch (_) {} this.roomES = null; }
    DOM.netBadge.style.display = 'block';
    DOM.netBadge.style.color = '#8ff0a4';
    DOM.netBadge.textContent = isRelay ? '☁️ RELAIS CLIENT • Connecté' : 'P2P CLIENT • Connecté';
    setStatus('joinStatus', `Connecté au salon${isRelay ? ' (Relais Cloud)' : ''} ! En attente que l'hôte lance le match...`, 'ok');
    const hs = document.getElementById('hubPartyStatus');
    if (hs) {
      hs.textContent = `✅ Connecté au salon #${this.roomCode}${isRelay ? ' (Relais Cloud)' : ''} !`;
      hs.className = 'hub-status-msg ok';
    }
    this._ensureKeepalive();
    this.sendEvent({ type: 'HELLO', ver: GAME_VERSION, name: game.playerName || 'Invité', team: game.joinTeamPref || 'AUTO', profile: ACCOUNTS.getPublicProfile() });
    if (window.ARCADE_HUB) window.ARCADE_HUB.refreshPartyUI();
  },

  triggerRelayFallback() {
    if (this._relayTriggered || this.connected || this.role !== 'CLIENT' || !this.roomCode) return;
    this._relayTriggered = true;
    if (this._relayFallbackTimer) { clearTimeout(this._relayFallbackTimer); this._relayFallbackTimer = null; }
    try {
      if (this.dcEvents) { this.dcEvents.onopen = null; this.dcEvents.onclose = null; this.dcEvents.close(); }
    } catch (_) {}
    try { if (this.dcState) { this.dcState.onclose = null; this.dcState.close(); } } catch (_) {}
    try {
      if (this.pc) {
        this.pc.ondatachannel = null;
        this.pc.onconnectionstatechange = null;
        this.pc.oniceconnectionstatechange = null;
        this.pc.close();
      }
    } catch (_) {}
    this.pc = null; this.dcState = null; this.dcEvents = null;

    const code = this.roomCode;
    const rb = getRelayCloudBase(code);
    if (!rb) {
      const errTxt = `Connexion directe impossible entre vos deux réseaux (aucun Relais Cloud configuré).`;
      this.reset();
      setStatus('joinStatus', errTxt, 'err');
      const hs = document.getElementById('hubPartyStatus');
      if (hs) { hs.textContent = errTxt; hs.className = 'hub-status-msg err'; }
      return;
    }

    const msgTxt = `☁️ P2P direct bloqué par le réseau — passage en Relais Cloud…`;
    setStatus('joinStatus', msgTxt);
    const hs = document.getElementById('hubPartyStatus');
    if (hs) { hs.textContent = msgTxt; hs.className = 'hub-status-msg'; }

    const hostTopic = `cs2d2_rm_${code}`;
    sigPost(hostTopic, {
      type: 'RELAY_REQ',
      cid: this.clientCid,
      name: (game.playerName || 'Invité').slice(0, 16),
      team: game.joinTeamPref || 'AUTO',
      ver: GAME_VERSION
    }).catch(() => {});

    this._relaySafetyTimer = setTimeout(() => {
      if (!this.connected && this.role === 'CLIENT') {
        const failMsg = `❌ Impossible de se connecter au salon #${code} (vérifie le code et réessaie).`;
        this.reset();
        setStatus('joinStatus', failMsg, 'err');
        const hs2 = document.getElementById('hubPartyStatus');
        if (hs2) { hs2.textContent = failMsg; hs2.className = 'hub-status-msg err'; }
      }
    }, 7000);
  },

  // --- CLIENT: JOIN BY 4-DIGIT SHORT CODE (+ OPTIONAL PRIVATE PASSWORD) ---
  joinShortRoom(rawCode, rawPass = '') {
    const code = (rawCode || '').trim().replace(/[^0-9A-Za-z]/g, '');
    if (code.length < 3) {
      setStatus('joinStatus', 'Entrez un code de salle valide (4 chiffres).', 'err');
      return;
    }
    this.reset();
    this.role = 'CLIENT';
    this.transport = 'P2P';
    this.roomCode = code;
    this.clientReady = false;
    this.clientCid = 'c' + Math.random().toString(36).slice(2, 8);
    const hostTopic = `cs2d2_rm_${code}`;
    const myTopic = `${hostTopic}_${this.clientCid}`;
    const setJoinMsg = (txt, kind = '') => {
      setStatus('joinStatus', txt, kind);
      const hs = document.getElementById('hubPartyStatus');
      if (hs) { hs.textContent = txt; hs.className = kind ? ('hub-status-msg ' + kind) : 'hub-status-msg'; }
    };
    setJoinMsg(`Recherche du salon #${code}...`);
    if (window.ARCADE_HUB) window.ARCADE_HUB.refreshPartyUI();
    netWarnOtherTabs();

    let answered = false;
    const timeout = setTimeout(() => {
      if (!this.connected && !answered && this.role === 'CLIENT') {
        this.reset();
        const wasListed = typeof ACCOUNTS !== 'undefined' && ACCOUNTS.publicRooms && ACCOUNTS.publicRooms[code];
        if (wasListed) {
          // Salon public fantôme : l'hôte ne répond plus → on le retire de la liste pour tout le monde.
          this.forgetPublicRoom(code);
          setJoinMsg(`Le salon #${code} ne répond plus (l'hôte est parti) : il a été retiré de la liste. Crée ton propre salon !`, 'err');
        } else {
          setJoinMsg(`Aucune réponse du salon #${code}. Vérifiez le code ou que votre ami a bien ouvert le salon.`, 'err');
        }
      }
    }, 10000);

    sigClear(myTopic).catch(() => {}).finally(() => {
      if (this.role !== 'CLIENT' || this.roomCode !== code) return;
      this.roomES = sigSubscribe(
        myTopic,
        async (msg) => {
          if (msg.type === 'WRONG_PASS') {
            clearTimeout(timeout);
            this.reset();
            setJoinMsg('🔒 Mot de passe incorrect pour ce salon privé !', 'err');
            return;
          }
          if (msg.type === 'VERSION_MISMATCH') {
            clearTimeout(timeout);
            this.reset();
            this.showVersionMismatchError(msg.hostVer, "l'hôte du salon");
            return;
          }
          if (msg.type === 'FULL') {
            clearTimeout(timeout);
            this.reset();
            setJoinMsg(`Le salon est plein (${MAX_HUMAN_PLAYERS}/${MAX_HUMAN_PLAYERS} joueurs max) !`, 'err');
            return;
          }
          if (msg.type === 'OFFER' && msg.sdp && !answered && !this._relayTriggered) {
            const hostVer = String(msg.ver || '').trim();
            if (!hostVer || hostVer !== GAME_VERSION) {
              answered = true;
              clearTimeout(timeout);
              this.reset();
              this.showVersionMismatchError(hostVer || 'une ancienne version', "l'hôte du salon");
              return;
            }
            answered = true;
            clearTimeout(timeout);
            setJoinMsg(`Salon #${code} trouvé ! Établissement de la connexion...`);
            this._relayFallbackTimer = setTimeout(() => this.triggerRelayFallback(), 5000);
            try {
              const ansCode = await this.clientSetupFromOffer(msg.sdp, true, hostTopic);
              await sigPost(hostTopic, { type: 'ANSWER', cid: this.clientCid, sdp: ansCode });
            } catch (err) {
              this.triggerRelayFallback();
            }
          } else if (msg.type === 'CAND' && msg.c && !this._relayTriggered) {
            if (this.pc && this.remoteDescSet) {
              try { await this.pc.addIceCandidate(new RTCIceCandidate(msg.c)); } catch (_) {}
            } else {
              this.pendingCands.push(msg.c);
            }
          } else if (msg.type === 'RELAY_OK' && !this.connected) {
            clearTimeout(timeout);
            const rb = getRelayCloudBase(code);
            if (!rb) return;
            const eCid = encodeURIComponent(this.clientCid);
            this.dcEvents = makeRelayEventSender(`${rb}/c2h/${eCid}.json`);
            this.dcState = makeRelayStateSender(`${rb}/st_c/${eCid}.json`, 65);
            this._clientRelayEventsES = relaySubscribeEvents(`${rb}/h2c/${eCid}.json`, (raw) => {
              this.lastHostSeenAt = Date.now();
              this.onClientEventMsg(raw);
            });
            this._clientRelayStateES = relaySubscribeState(`${rb}/st_h.json`, (raw) => {
              this.lastHostSeenAt = Date.now();
              this.onClientStateMsg(raw);
            });
            this._onClientConnected(true);
          }
        },
        () => {
          // Subscription open -> send JOIN request (+ version check) to host!
          sigPost(hostTopic, {
            type: 'JOIN',
            cid: this.clientCid,
            name: (game.playerName || 'Invité').slice(0, 16),
            team: game.joinTeamPref || 'AUTO',
            pass: (rawPass || '').trim(),
            ver: GAME_VERSION
          }).catch(() => {
            clearTimeout(timeout);
            this.reset();
            setJoinMsg('Impossible de joindre le relais BilIbA (vérifiez votre connexion Internet).', 'err');
          });
        },
        () => {
          if (!this.connected) {
            setJoinMsg('Connexion au relais BilIbA interrompue — vérifiez votre connexion Internet.', 'err');
          }
        }
      );
    });
  },

  async clientSetupFromOffer(code, withStun, hostTopic = '') {
    this.remoteDescSet = false;
    this.pc = this.makePC(withStun);
    if (hostTopic) {
      this.pc.addEventListener('icecandidate', (e) => {
        if (e.candidate && this.role === 'CLIENT' && this.transport === 'P2P' && !this.connected && !this._relayTriggered) {
          sigPost(hostTopic, { type: 'CAND', cid: this.clientCid, c: e.candidate.toJSON() }).catch(() => {});
        }
      });
    }
    this.pc.ondatachannel = (ev) => {
      const ch = ev.channel;
      if (ch.label === 'cs_state') {
        this.dcState = ch;
        ch.onmessage = (m) => this.onClientStateMsg(m.data);
      } else if (ch.label === 'cs_events') {
        this.dcEvents = ch;
        ch.onopen = () => {
          if (this._relayTriggered || this.transport === 'RELAY') return;
          this._onClientConnected(false);
        };
        ch.onclose = () => {
          if (this.connected && this.transport === 'P2P' && !this._hostLeftNotified) this.handleHostDisconnected();
        };
        ch.onmessage = (m) => this.onClientEventMsg(m.data);
      }
    };
    this.pc.oniceconnectionstatechange = () => {
      if (!this.pc || this.transport === 'RELAY') return;
      if (this.pc.iceConnectionState === 'failed' && !this.connected && !this._relayTriggered && this.role === 'CLIENT') {
        this.triggerRelayFallback();
      }
    };
    this.pc.onconnectionstatechange = () => {
      if (!this.pc || this.transport === 'RELAY') return;
      const st = this.pc.connectionState;
      if (st === 'failed' && !this.connected && !this._relayTriggered && this.role === 'CLIENT') {
        this.triggerRelayFallback();
      } else if (this.connected && (st === 'disconnected' || st === 'failed' || st === 'closed')) {
        if (!this._hostLeftNotified) this.handleHostDisconnected();
      }
    };
    const offer = await decodeSDP(code);
    await this.pc.setRemoteDescription(offer);
    this.remoteDescSet = true;
    if (this.pendingCands.length) {
      const list = this.pendingCands.splice(0);
      for (const c of list) {
        try { await this.pc.addIceCandidate(new RTCIceCandidate(c)); } catch (_) {}
      }
    }
    const ans = await this.pc.createAnswer();
    await this.pc.setLocalDescription(ans);
    await waitIceGather(this.pc, withStun ? 900 : 2000);
    return encodeSDP(this.pc.localDescription);
  },

  handleHostDisconnected(hostName = '') {
    if (this._hostLeftNotified) return;
    this._hostLeftNotified = true;
    const hObj = (this.clientLobbyPlayers || []).find(p => p.isHost);
    const hName = hostName || (hObj && hObj.name) || 'Hôte';
    this.notifyLeaveEverywhere(hName, 'host_left');
    DOM.netBadge.textContent = 'P2P DÉCONNECTÉ';
    DOM.netBadge.style.color = '#ff8080';
    this.reset();
    setStatus('joinStatus', `L'hôte (${hName}) a fermé le salon ou perdu la connexion.`, 'err');
    const jlw = document.getElementById('joinLobbyWrap');
    if (jlw) jlw.style.display = 'none';
  },

  // --- HOST MESSAGE HANDLERS ---
  onHostStateMsg(peer, raw) {
    let d; try { d = JSON.parse(raw); } catch (_) { return; }
    if (d && d._fg) {
      if (window.FG_BRIDGE && window.FG_BRIDGE.onHostInput) window.FG_BRIDGE.onHostInput(peer.cid, d);
      return;
    }
    if (d && d._tt) {
      if (window.TT_BRIDGE && window.TT_BRIDGE.onHostInput) window.TT_BRIDGE.onHostInput(peer.cid, d);
      return;
    }
    if (d && d._bp) {
      if (window.BP_BRIDGE && window.BP_BRIDGE.onHostInput) window.BP_BRIDGE.onHostInput(peer.cid, d);
      return;
    }
    if (d && d._rb) {
      if (window.RB_BRIDGE && window.RB_BRIDGE.onHostInput) window.RB_BRIDGE.onHostInput(peer.cid, d);
      return;
    }
    if (d && d._gm) {
      if (window.GM_BRIDGE && window.GM_BRIDGE.onHostInput) window.GM_BRIDGE.onHostInput(peer.cid, d);
      return;
    }
    if (d && d._pc) {
      if (window.PC_BRIDGE && window.PC_BRIDGE.onHostInput) window.PC_BRIDGE.onHostInput(peer.cid, d);
      return;
    }
    if (d && d._kr) {
      if (window.KR_BRIDGE && window.KR_BRIDGE.onHostInput) window.KR_BRIDGE.onHostInput(peer.cid, d);
      return;
    }
    if (d && d._bg) { // jeux plugins games/<id>/
      if (window.BILIBA_PLUGINS) window.BILIBA_PLUGINS.onHostInput(peer.cid, d);
      return;
    }
    if (peer.playerId == null) return;
    const rp = game.players[peer.playerId];
    if (!rp || !rp.alive || game.phase === 'FREEZE') return;
    const bnd = (game.map && game.map.bounds) || { xMin: -37.4, xMax: 37.4, zMin: -35.4, zMax: 43.4 };
    rp.x = clamp(d.x, bnd.xMin + 0.5, bnd.xMax - 0.5);
    rp.y = clamp(d.y, -2.5, 14.0);
    rp.z = clamp(d.z, bnd.zMin + 0.5, bnd.zMax - 0.5);
    rp.vx = d.vx || 0; rp.vz = d.vz || 0;
    rp.yaw = d.yaw || 0; rp.pitch = clamp(d.pitch || 0, -1.48, 1.48);
    rp.crouching = !!d.c;
    rp.height = rp.crouching ? 1.24 : 1.82;
    rp.remoteUsingE = !!d.e;
    if (d.sl !== undefined) rp.scopeLevel = d.sl || 0;
    if (d.ag && AGENT_SKINS[d.ag]) rp.agentSkin = d.ag;
  },

  onHostEventMsg(peer, raw) {
    let ev; try { ev = JSON.parse(raw); } catch (_) { return; }
    if (ev.type === 'LEAVE') {
      if (ev.name) peer.name = String(ev.name).slice(0, 16);
      this.handlePeerDisconnected(peer, 'left');
      return;
    }
    if (ev.type === 'FG_EVENT') {
      if (window.FG_BRIDGE && window.FG_BRIDGE.onHostEvent) window.FG_BRIDGE.onHostEvent(peer.cid, ev);
      return;
    }
    if (ev.type === 'TT_EVENT') {
      if (window.TT_BRIDGE && window.TT_BRIDGE.onHostEvent) window.TT_BRIDGE.onHostEvent(peer.cid, ev);
      return;
    }
    if (ev.type === 'BP_EVENT') {
      if (window.BP_BRIDGE && window.BP_BRIDGE.onHostEvent) window.BP_BRIDGE.onHostEvent(peer.cid, ev);
      return;
    }
    if (ev.type === 'RB_EVENT') {
      if (window.RB_BRIDGE && window.RB_BRIDGE.onHostEvent) window.RB_BRIDGE.onHostEvent(peer.cid, ev);
      return;
    }
    if (ev.type === 'GM_EVENT') {
      if (window.GM_BRIDGE && window.GM_BRIDGE.onHostEvent) window.GM_BRIDGE.onHostEvent(peer.cid, ev);
      return;
    }
    if (ev.type === 'PC_EVENT') {
      if (window.PC_BRIDGE && window.PC_BRIDGE.onHostEvent) window.PC_BRIDGE.onHostEvent(peer.cid, ev);
      return;
    }
    if (ev.type === 'KR_EVENT') {
      if (window.KR_BRIDGE && window.KR_BRIDGE.onHostEvent) window.KR_BRIDGE.onHostEvent(peer.cid, ev);
      return;
    }
    if (ev.type === 'BG_EVENT') {
      if (window.BILIBA_PLUGINS) window.BILIBA_PLUGINS.onHostEvent(peer.cid, ev);
      return;
    }
    if (ev.type === 'HELLO') {
      const clientVer = String(ev.ver || '').trim();
      if (!clientVer || clientVer !== GAME_VERSION) {
        const cLabel = clientVer || 'ancienne version';
        const pName = (ev.name || 'Un joueur').slice(0, 16);
        this.sendToPeerEvent(peer.cid, { type: 'VERSION_MISMATCH', hostVer: GAME_VERSION, clientVer: cLabel });
        const warnMsg = `⚠️ ${pName} bloqué : version différente (${cLabel} ≠ ${GAME_VERSION}).`;
        showGlobalNetToast(warnMsg, 'err');
        const hs = document.getElementById('hubPartyStatus');
        if (hs) { hs.textContent = warnMsg; hs.className = 'hub-status-msg err'; }
        peer.leftNotified = true;
        peer.connected = false;
        setTimeout(() => {
          try { if (peer.dcEvents) peer.dcEvents.close(); } catch (_) {}
          try { if (peer.dcState) peer.dcState.close(); } catch (_) {}
          try { if (peer.pc) peer.pc.close(); } catch (_) {}
          this.peers.delete(peer.cid);
          renderHostLobby();
          this.updateHostNetBadge();
          if (window.ARCADE_HUB) window.ARCADE_HUB.refreshPartyUI();
        }, 150);
        return;
      }
      peer.name = (ev.name || 'Joueur').slice(0, 16);
      peer.teamPref = ev.team || 'AUTO';
      if (ev.profile) {
        peer.profile = ev.profile;
        ACCOUNTS.upsertLeaderboard(ev.profile, 'P2P');
        const banInfo = ACCOUNTS.upsertRemoteAccount(ev.profile, peer.cid);
        if (banInfo && banInfo.banned) {
          this.sendToPeerEvent(peer.cid, { type: 'ADMIN_ACTION', action: 'BAN', targetKey: ev.profile.key, reason: banInfo.banReason || 'Compte banni', by: banInfo.bannedBy || 'Admin', fromRole: 'admin', fromId: 1 });
          setTimeout(() => { try { peer.dc && peer.dc.close(); peer.pc && peer.pc.close(); } catch (_) {} }, 250);
          return;
        }
      }
      renderHostLobby();
      this.broadcastLobbyState();
      this.syncMyProfile();
      if (ACCOUNTS.isSessionAdmin()) {
        this.sendToPeerEvent(peer.cid, { type: 'ADMIN_ACTION', action: 'POLICY_SYNC', policy: ACCOUNTS.getPolicy(), fromRole: 'admin', fromId: 1 });
      }
      if (window.ARCADE_HUB) window.ARCADE_HUB.refreshPartyUI();
      // If match already started, hot-restart round or auto-start if offline 2P
      if (peer.cid === this.offlinePeerCid && !game.started) {
        launchHostMatch();
      }
      return;
    }
    if (ev.type === 'PROFILE_SYNC' && ev.profile) {
      peer.profile = ev.profile;
      ACCOUNTS.upsertLeaderboard(ev.profile, 'P2P');
      const banInfo = ACCOUNTS.upsertRemoteAccount(ev.profile, peer.cid);
      if (banInfo && banInfo.banned) {
        this.sendToPeerEvent(peer.cid, { type: 'ADMIN_ACTION', action: 'BAN', targetKey: ev.profile.key, reason: banInfo.banReason || 'Compte banni', by: banInfo.bannedBy || 'Admin', fromRole: 'admin', fromId: 1 });
        setTimeout(() => { try { peer.dc && peer.dc.close(); peer.pc && peer.pc.close(); } catch (_) {} }, 250);
        return;
      }
      this.broadcastEvent({ type: 'PROFILE_SYNC', profile: ev.profile }, peer.cid);
      renderHostLobby();
      this.broadcastLobbyState();
      if (window.ARCADE_HUB) window.ARCADE_HUB.refreshPartyUI();
      return;
    }
    if (ev.type === 'ADMIN_ACTION') {
      const senderIsAdmin = !!(peer.profile && (peer.profile.id === 1 || peer.profile.role === 'admin'));
      if (senderIsAdmin) {
        ACCOUNTS.applyRemoteAdminAction(ev, true);
        this.broadcastEvent(ev, peer.cid);
      }
      return;
    }
    if (ev.type === 'READY') {
      peer.ready = !!ev.ready;
      renderHostLobby();
      this.broadcastLobbyState();
      if (window.ARCADE_HUB) window.ARCADE_HUB.refreshPartyUI();
      return;
    }
    if (ev.type === 'SET_TEAM' && (ev.team === 'CT' || ev.team === 'T' || ev.team === 'AUTO')) {
      peer.teamPref = ev.team;
      renderHostLobby();
      this.broadcastLobbyState();
      return;
    }
    if (ev.type === 'LOBBY_CHAT' && ev.text) {
      const txt = String(ev.text).slice(0, 90);
      appendLobbyChat(peer.name, txt);
      this.broadcastEvent({ type: 'LOBBY_CHAT', sender: peer.name, text: txt }, peer.cid);
      return;
    }
    if (ev.type === 'PONG') {
      peer.rttMs = Math.max(1, Math.round(performance.now() - ev.t));
      if (peer.playerId != null && game.players[peer.playerId]) {
        game.players[peer.playerId].ping = peer.rttMs;
      }
      this.updateHostNetBadge();
      if (window.ARCADE_HUB && window.ACTIVE_GAME === 'hub') window.ARCADE_HUB.refreshPartyUI();
      return;
    }
    if (peer.playerId == null) return;
    const rp = game.players[peer.playerId];
    if (!rp) return;

    if (ev.type === 'SHOOT' && rp.alive && game.phase === 'LIVE') {
      const w = WEAPONS[ev.weapon];
      if (!w) return;
      if (ev.melee) {
        rp.knifeSwing = ev.heavy ? 0.30 : 0.20;
        checkBulletHit(rp, ev.ox, ev.oy, ev.oz, ev.dx, ev.dy, ev.dz, ev.heavy ? 2.45 : 2.30, w, !!ev.heavy);
      } else {
        if ((rp.ammo[w.id] || 0) <= 0) return;
        const isSil = !!ev.sil && !!w.canSilence;
        const shots = clamp(ev.burst || 1, 1, 3);
        rp.ammo[w.id] = Math.max(0, rp.ammo[w.id] - shots);
        rp.muzzleTimer = isSil ? 0.025 : 0.06;
        const camEnt = getCameraEntity();
        SFX.playGunshot(w.id, dist3D(ev.ox, ev.oy, ev.oz, camEnt.x, camEnt.y + 1.5, camEnt.z), isSil);
        emitSoundPing('gun', ev.ox, ev.oz, isSil ? 18 : 58, rp.id);
        this.broadcastEvent({ type: 'SFX', kind: 'gun', wId: w.id, sil: isSil, x: ev.ox, y: ev.oy, z: ev.oz, shooterId: rp.id }, peer.cid);
        if (!isSil) {
          game.renderer.flashPos = [ev.ox, ev.oy, ev.oz];
          game.renderer.flashInt = w.pellets ? 3.8 : 2.6;
        }
        const rays = Array.isArray(ev.rays) ? ev.rays : [[ev.dx, ev.dy, ev.dz]];
        for (const [dx, dy, dz] of rays) {
          checkBulletHit(rp, ev.ox, ev.oy, ev.oz, dx, dy, dz, w.pellets ? 36 : 110, w, false);
        }
      }
    } else if (ev.type === 'CHAT' && ev.text) {
      addRadio(`💬 ${rp.name}: ${String(ev.text).slice(0, 90)}`);
    } else if (ev.type === 'RADIO_CMD' && ev.text) {
      const zone = getCallout(rp.x, rp.y, rp.z);
      addRadio(`📻 ${rp.name} (${zone}): "${ev.text}" — ${ev.fr || ''}`);
      SFX.playRadioChime();
      applyBotRadioOrder(rp, ev.cmd);
    } else if (ev.type === 'BUY') {
      applyBuyItem(rp, ev.item);
    } else if (ev.type === 'SELL') {
      applySellItem(rp, ev.item);
    } else if (ev.type === 'BUY_DROP') {
      applyBuyDropItem(rp, ev.item);
    } else if (ev.type === 'PING3D' && ev.ping) {
      const pg = { ...ev.ping, team: rp.team, life: 5.5, maxLife: 5.5 };
      game.pings.push(pg);
      if (game.pings.length > 6) game.pings.shift();
      if (isFFA() || rp.team === game.playerTeam) SFX.playPing3D(pg.kind === 'enemy');
      this.broadcastEvent({ type: 'PING3D', ping: pg }, peer.cid);
    } else if (ev.type === 'DROP_WPN') {
      dropCurrentWeapon(rp, false);
    } else if (ev.type === 'PICKUP_WPN') {
      tryPickupDroppedWeapon(rp, true);
    } else if (ev.type === 'MAP_VOTE' && ev.mapId) {
      castMapVote(peer.cid, ev.mapId);
    } else if (ev.type === 'SPRAY' && ev.spray) {
      if (ev.spray.type === 'custom' && game.renderer) game.renderer.refreshCustomSpray(ev.spray.owner);
      game.sprays.push(ev.spray);
      if (game.sprays.length > 16) game.sprays.shift();
      this.broadcastEvent({ type: 'SPRAY', spray: ev.spray }, peer.cid);
    } else if (ev.type === 'SWITCH_WPN') {
      switchWeapon(rp, ev.weapon);
    } else if (ev.type === 'RELOAD') {
      startReload(rp);
    } else if (ev.type === 'SPEC_CASTER') {
      rp.specCaster = !!ev.active;
      if (rp.specCaster && rp.alive) {
        rp.alive = false; rp.hp = 0; rp.deathTime = game.simTime; rp.scopeLevel = 0;
        if (rp.hasC4) {
          rp.hasC4 = false;
          game.bomb.state = 'DROPPED';
          game.bomb.x = rp.x; game.bomb.y = rp.y; game.bomb.z = rp.z;
        }
        checkRoundWinConditions();
      }
    } else if (ev.type === 'GRENADE' && rp.alive && game.phase === 'LIVE') {
      const idx = rp.grenades.indexOf(ev.gType);
      if (idx !== -1) {
        rp.grenades.splice(idx, 1);
        game.grenades.push({
          type: ev.gType, owner: rp,
          x: ev.x, y: ev.y, z: ev.z, vx: ev.vx, vy: ev.vy, vz: ev.vz,
          age: 0, onFloor: false, bounces: 0,
          fuse: ev.gType === 'flash' ? 1.45 : (ev.gType === 'he' ? 1.68 : (ev.gType === 'molotov' ? 2.0 : 3.8))
        });
      }
    }
  },

  // --- CLIENT MESSAGE HANDLERS ---
  onClientEventMsg(raw) {
    let ev; try { ev = JSON.parse(raw); } catch (_) { return; }
    if (ev.type === 'PEER_LEFT') {
      this.notifyLeaveEverywhere(ev.name || 'Joueur', ev.reason || 'left');
      return;
    }
    if (ev.type === 'HOST_LEFT') {
      this.handleHostDisconnected(ev.name || '');
      return;
    }
    if (ev.type === 'HUB_LAUNCH') {
      if (window.ARCADE_HUB && window.ARCADE_HUB.onHostLaunchedGame) window.ARCADE_HUB.onHostLaunchedGame(ev);
      return;
    }
    if (ev.type === 'HUB_RETURN') {
      if (window.ARCADE_HUB && window.ARCADE_HUB.onHostReturnedHub) window.ARCADE_HUB.onHostReturnedHub();
      return;
    }
    if (ev.type === 'FG_EVENT') {
      if (window.FG_BRIDGE && window.FG_BRIDGE.onClientEvent) window.FG_BRIDGE.onClientEvent(ev);
      return;
    }
    if (ev.type === 'TT_EVENT') {
      if (window.TT_BRIDGE && window.TT_BRIDGE.onClientEvent) window.TT_BRIDGE.onClientEvent(ev);
      return;
    }
    if (ev.type === 'BP_EVENT') {
      if (window.BP_BRIDGE && window.BP_BRIDGE.onClientEvent) window.BP_BRIDGE.onClientEvent(ev);
      return;
    }
    if (ev.type === 'RB_EVENT') {
      if (window.RB_BRIDGE && window.RB_BRIDGE.onClientEvent) window.RB_BRIDGE.onClientEvent(ev);
      return;
    }
    if (ev.type === 'GM_EVENT') {
      if (window.GM_BRIDGE && window.GM_BRIDGE.onClientEvent) window.GM_BRIDGE.onClientEvent(ev);
      return;
    }
    if (ev.type === 'PC_EVENT') {
      if (window.PC_BRIDGE && window.PC_BRIDGE.onClientEvent) window.PC_BRIDGE.onClientEvent(ev);
      return;
    }
    if (ev.type === 'KR_EVENT') {
      if (window.KR_BRIDGE && window.KR_BRIDGE.onClientEvent) window.KR_BRIDGE.onClientEvent(ev);
      return;
    }
    if (ev.type === 'BG_EVENT') {
      if (window.BILIBA_PLUGINS) window.BILIBA_PLUGINS.onClientEvent(ev);
      return;
    }
    if (ev.type === 'PING') {
      this.lastHostSeenAt = Date.now();
      this.sendEvent({ type: 'PONG', t: ev.t });
      if (ev.rtt) {
        this.rttMs = ev.rtt;
        DOM.netBadge.textContent = `${this.transport === 'RELAY' ? '☁️ RELAIS CLIENT' : 'P2P CLIENT'} • ${ev.rtt} ms`;
      }
      return;
    }
    if (ev.type === 'VERSION_MISMATCH') {
      this._hostLeftNotified = true;
      this.reset();
      const jlw = document.getElementById('joinLobbyWrap');
      if (jlw) jlw.style.display = 'none';
      if (window.ARCADE_HUB && window.ACTIVE_GAME !== 'hub') window.ARCADE_HUB.openHub(false);
      this.showVersionMismatchError(ev.hostVer, "l'hôte du salon");
      return;
    }
    if (ev.type === 'KICKED') {
      this._hostLeftNotified = true;
      showGlobalNetToast('👢 Vous avez été expulsé du salon par l\'hôte.', 'err');
      this.reset();
      document.getElementById('joinLobbyWrap').style.display = 'none';
      setStatus('joinStatus', 'Vous avez été expulsé du salon par l\'hôte.', 'err');
      if (window.ARCADE_HUB && window.ACTIVE_GAME !== 'hub') window.ARCADE_HUB.openHub(false);
      return;
    }
    if (ev.type === 'RETURN_LOBBY') {
      togglePause(false);
      closeMapVote();
      closeMatchPodium();
      const kc = document.getElementById('killerCard'); if (kc) kc.classList.remove('open');
      const et = document.getElementById('eloToast'); if (et) et.classList.remove('open');
      game.started = false;
      this.clientReady = false;
      const rb = document.getElementById('joinReadyBtn');
      if (rb) { rb.classList.remove('active'); rb.textContent = '○ Cliquer quand Prêt'; }
      DOM.hud.classList.remove('active');
      DOM.crosshair.style.display = 'none';
      DOM.awpScope.style.display = 'none';
      DOM.startModal.classList.add('open');
      switchStartTab('join');
      setStatus('joinStatus', 'L\'hôte est revenu au salon — prépare-toi pour la prochaine partie !', 'ok');
      ACCOUNTS.renderAll();
      return;
    }
    if (ev.type === 'LOBBY_CHAT' && ev.text) {
      appendLobbyChat(ev.sender || 'Joueur', ev.text);
      return;
    }
    if (ev.type === 'LOBBY_UPDATE') {
      const hostVer = String(ev.ver || '').trim();
      if (!hostVer || hostVer !== GAME_VERSION) {
        this._hostLeftNotified = true;
        this.reset();
        const jlw = document.getElementById('joinLobbyWrap');
        if (jlw) jlw.style.display = 'none';
        this.showVersionMismatchError(hostVer || 'une ancienne version', "l'hôte du salon");
        return;
      }
      this.clientLobbyPlayers = Array.isArray(ev.players) ? ev.players : [];
      const wrap = document.getElementById('joinLobbyWrap');
      wrap.style.display = 'flex';
      if (ev.customMapData) FORGE.applyRemoteBlueprint(ev.customMapData);
      if (ev.mapId && (ev.mapId !== game.mapId || ev.customMapData)) loadMap(ev.mapId);
      if (ev.gameMode) game.gameMode = ev.gameMode;
      const lobbyIsFfa = (ev.gameMode === 'dm' || ev.gameMode === 'gungame');
      const mutLbl = { infMoney:'$∞', awpOnly:'AWP ONLY', pistolOnly:'PISTOLS', hsOnly:'HS ONLY', lowGrav:'LOW GRAV', vampire:'VAMPIRE', turbo:'TURBO', noBots:'SANS BOTS' };
      const mutTags = ev.mutators ? Object.entries(ev.mutators).filter(([,v]) => v).map(([k]) => mutLbl[k]).filter(Boolean).join(' • ') : '';
      const rTitle = document.getElementById('joinLobbyTitle');
      if (rTitle) rTitle.textContent = `${ev.locked ? '🔒 ' : ''}${ev.roomName || 'SALON CONNECTÉ'}`;
      const lobbyMapDisp = (ev.mapId === 'custom_forge' && ev.customMapData && ev.customMapData.name) ? `🛠️ ${ev.customMapData.name}` : (ev.mapId || 'de_dust2');
      document.getElementById('joinLobbyMode').textContent = `${lobbyMapDisp} • ${MODE_LABELS[ev.gameMode] || ev.gameMode} • ${ev.players.length}/${MAX_HUMAN_PLAYERS}${mutTags ? ' • ' + mutTags : ''}`;
      document.getElementById('joinLobbyRows').innerHTML = ev.players.map(pl => {
        const rb = pl.elo ? (() => { const r = getRankInfo(pl.elo); return `<span class="rank-badge" style="background:${r.bg};color:${r.fg};margin-right:6px;">${r.tag}</span>`; })() : '';
        const rdy = pl.ready ? `<span style="color:#84e67e;font-size:10px;font-weight:900;margin-left:6px;">✓ PRÊT</span>` : `<span style="color:#999;font-size:10px;margin-left:6px;">...</span>`;
        const tBadge = lobbyIsFfa ? `<span class="lobby-badge">FFA</span>` : `<span class="lobby-badge ${pl.team === 'CT' ? 'ct' : 't'}">${pl.team}</span>`;
        return `<div class="lobby-row"><span>${rb}${fmtPlayerName(pl.name)}${pl.isHost ? ' (Hôte)' : ''}${rdy}</span>${tBadge}</div>`;
      }).join('');
      if (window.ARCADE_HUB) window.ARCADE_HUB.refreshPartyUI();
      return;
    }
    if (ev.type === 'NADE_TRAIL' && ev.trail) {
      game.nadeTrails.push(ev.trail);
      if (game.nadeTrails.length > 14) game.nadeTrails.shift();
      return;
    }
    if (ev.type === 'PROFILE_SYNC' && ev.profile) {
      ACCOUNTS.upsertLeaderboard(ev.profile, 'P2P');
      ACCOUNTS.upsertRemoteAccount(ev.profile, ev.profile.key);
      return;
    }
    if (ev.type === 'ADMIN_ACTION') {
      ACCOUNTS.applyRemoteAdminAction(ev, false);
      return;
    }
    if (ev.type === 'STAT_INC' && ev.field && game.matchStats && typeof game.matchStats[ev.field] === 'number') {
      game.matchStats[ev.field]++;
      return;
    }
    if (ev.type === 'MATCH_RESULT') {
      let myWon = false;
      if (ev.winnerId != null && game.me) myWon = (game.me.id === ev.winnerId);
      else if (ev.winnerTeam && game.me) myWon = (game.me.team === ev.winnerTeam);
      ACCOUNTS.recordMatch(myWon, ev.scoreLabel || '');
      return;
    }
    if (ev.type === 'MATCH_INIT') {
      if (window.ACTIVE_GAME !== 'cs') {
        if (window.FG_BRIDGE && window.FG_BRIDGE.FG) window.FG_BRIDGE.FG.leave();
        if (window.TT_BRIDGE && window.TT_BRIDGE.TURBO_TACOT) window.TT_BRIDGE.TURBO_TACOT.leave();
        if (window.BP_BRIDGE && window.BP_BRIDGE.BOUEE_PROUT) window.BP_BRIDGE.BOUEE_PROUT.leave();
        if (window.RB_BRIDGE && window.RB_BRIDGE.ROULE_BOULE) window.RB_BRIDGE.ROULE_BOULE.leave();
        if (window.GM_BRIDGE && window.GM_BRIDGE.GUIMAUVES) window.GM_BRIDGE.GUIMAUVES.leave();
        if (window.PC_BRIDGE && window.PC_BRIDGE.PANIQUE_CUISINE) window.PC_BRIDGE.PANIQUE_CUISINE.leave();
        if (window.KR_BRIDGE && window.KR_BRIDGE.KOFI_RYTHMIQUE) window.KR_BRIDGE.KOFI_RYTHMIQUE.leave();
        if (window.BILIBA_PLUGINS) window.BILIBA_PLUGINS.leave();
        const gh = document.getElementById('gameHub'); if (gh) gh.classList.remove('open');
        window.ACTIVE_GAME = 'cs';
      }
      SFX.init();
      closeMapVote();
      closeMatchPodium();
      resetMatchStats();
      if (ev.customMapData) FORGE.applyRemoteBlueprint(ev.customMapData);
      if (ev.mapId && (ev.mapId !== game.mapId || ev.customMapData)) loadMap(ev.mapId);
      if (ev.mutators) game.mutators = { ...ev.mutators };
      game.playerTeam = ev.clientTeam;
      game.winRounds = ev.winRounds;
      game.difficulty = ev.difficulty;
      game.gameMode = ev.gameMode || '5v5';
      game.arsenalRule = ev.arsenalRule || 'classic';
      game.unlimitedMoney = !!ev.unlimitedMoney;
      game.gravity = ev.gravity || 22.0;
      game.sprays = [];
      game.players = [];
      for (const r of ev.roster) {
        const isMe = (r.id === ev.clientId);
        const p = createPlayerEntity(r.id, r.name, r.team, isMe, !isMe, null);
        game.players.push(p);
        if (isMe) game.me = p;
      }
      game.started = true;
      game.specFreeCam = false;
      game.specCasterMode = false;
      game.freeCamDrag = false;
      DOM.startModal.classList.remove('open');
      DOM.hud.classList.add('active');
      requestLock();
      return;
    }
    if (ev.type === 'ROUND_START') {
      game.round = ev.round;
      game.scoreCT = ev.scoreCT;
      game.scoreT = ev.scoreT;
      game.phase = ev.phase || 'FREEZE';
      game.phaseTimer = ev.freezeTime || 4.0;
      game.buyTimer = ev.buyTimer || 22.0;
      if (ev.gravity) game.gravity = ev.gravity;
      game.zombieOutbreakTimer = ev.zombieOutbreakTimer || 0;
      game.zombieOutbreakDone = false;
      game.specFreeCam = false;
      game.specCasterMode = false;
      game.freeCamDrag = false;
      game.tracers = []; game.particles = []; game.decals = []; game.shells = []; game.grenades = []; game.nadeTrails = []; game.smokes = []; game.fires = []; game.pings = []; game.droppedWeapons = []; game.soundPings = []; game.replayBuf = [];
      stopKillcamReplay();
      game.flashAlpha = 0; game.damageAlpha = 0; game.dmgDirTimer = 0;
      for (const sp of ev.players) {
        const p = game.players[sp.id];
        if (!p) continue;
        p.alive = true; p.isZombie = false; p.hp = 100; p.roundKills = 0; p.dmgDealt = {}; p.ggLevel = sp.ggLevel || 0;
        if (sp.team) { p.team = sp.team; if (p.isPlayer) game.playerTeam = sp.team; }
        p.x = sp.x; p.y = sp.y; p.z = sp.z;
        p.netTx = sp.x; p.netTy = sp.y; p.netTz = sp.z;
        p.vx = p.vy = p.vz = 0;
        p.yaw = sp.yaw; p.pitch = 0; p.netYaw = sp.yaw; p.netPitch = 0;
        p.crouching = false; p.height = 1.82; p.onGround = true;
        p.money = sp.money; p.armor = sp.armor; p.helmet = sp.helmet; p.defuseKit = sp.defuseKit;
        p.hasC4 = sp.hasC4; p.primary = sp.primary; p.secondary = sp.secondary; p.weapon = sp.weapon;
        p.grenades = sp.grenades || []; p.ammo = sp.ammo || {}; p.reserve = sp.reserve || {};
        p.reloading = false; p.scopeLevel = 0; p.actionType = null; p.actionProgress = 0;
      }
      if (game.me) game.spectateIdx = game.me.id;
      updateHUD(true);
      return;
    }
    if (ev.type === 'KILLFEED') {
      const k = ev.killerId >= 0 ? game.players[ev.killerId] : null;
      const v = game.players[ev.victimId];
      if (k && k.isPlayer) {
        game.matchStats.kills++;
        if (ev.hs) game.matchStats.hs++;
        if (ev.wb) game.matchStats.wb++;
        SFX.playKillConfirm(!!ev.hs);
        game.killFlashAlpha = ev.hs ? 0.65 : 0.35;
        k.roundKills = (k.roundKills || 0) + 1;
        if (typeof META_PROG !== 'undefined') META_PROG.recordPlayerKill(ev.wId, !!ev.hs, !!ev.wb, k.roundKills);
      }
      if (v && v.isPlayer) game.matchStats.deaths++;
      if (k && v) game.lastKillMeta = { killerId: k.id, victimId: v.id, killerName: k.name, victimName: v.name, wId: ev.wId, hs: !!ev.hs, wb: !!ev.wb, at: game.simTime };
      if (v) addKillfeed(k, v, ev.wId, ev.hs, true, !!ev.wb);
    } else if (ev.type === 'PING3D' && ev.ping) {
      if (isFFA() || !ev.ping.team || ev.ping.team === game.playerTeam) {
        game.pings.push({ ...ev.ping, life: 5.5, maxLife: 5.5 });
        if (game.pings.length > 6) game.pings.shift();
        SFX.playPing3D(ev.ping.kind === 'enemy');
      }
    } else if (ev.type === 'KILLER_CARD') {
      showKillerCard(ev.kName, ev.kTeam, ev.wId, ev.kHp, !!ev.hs, !!ev.wb, ev.dealt || 0, ev.hits || 0);
    } else if (ev.type === 'OPEN_VOTE') {
      openMapVote(true);
    } else if (ev.type === 'VOTE_STATE' && ev.votes) {
      game.mapVotes = ev.votes;
      renderMapVote();
    } else if (ev.type === 'TEAM_SWAP' && Array.isArray(ev.teams)) {
      game.playerTeam = game.playerTeam === 'CT' ? 'T' : 'CT';
      ev.teams.forEach((tm, idx) => { if (game.players[idx]) game.players[idx].team = tm; });
    } else if (ev.type === 'RADIO') {
      addRadio(ev.msg, true);
    } else if (ev.type === 'BANNER') {
      showBanner(ev.main, ev.sub, ev.dur, true);
    } else if (ev.type === 'STREAK') {
      showStreakToast(ev.count);
    } else if (ev.type === 'SPRAY' && ev.spray) {
      if (ev.spray.type === 'custom' && game.renderer) game.renderer.refreshCustomSpray(ev.spray.owner);
      game.sprays.push(ev.spray);
      if (game.sprays.length > 16) game.sprays.shift();
    } else if (ev.type === 'GG_LEVEL' && game.me) {
      game.me.ggLevel = ev.level;
      equipGunGameWeapon(game.me);
      SFX.playLevelUp();
      const nw = WEAPONS[ev.wId];
      addRadio(`⬆ Niveau ${ev.level + 1}/${GUN_GAME_LADDER.length} : ${nw ? nw.short : ev.wId} !`, true);
    } else if (ev.type === 'TRACER') {
      game.tracers.push({
        x1: ev.x1, y1: ev.y1, z1: ev.z1, x2: ev.x2, y2: ev.y2, z2: ev.z2,
        life: 0.075, maxLife: 0.075,
        col: ev.team === 'CT' ? [0.95, 0.92, 0.65] : [1.0, 0.82, 0.42]
      });
      if (ev.hitWall) {
        spawnParticles(ev.x2, ev.y2, ev.z2, 5, 0.88, 0.78, 0.58, 2.2, 0.09);
        addBulletDecal(ev.x2, ev.y2, ev.z2);
      }
    } else if (ev.type === 'HITMARKER') {
      SFX.playHit(ev.hs, !!ev.helm);
      game.hitmarkerTimer = 0.18;
      game.hitmarkerHS = ev.hs;
    } else if (ev.type === 'HIT_CLIENT') {
      game.damageAlpha = clamp(game.damageAlpha + 0.55, 0, 0.85);
      if (ev.ax !== undefined) { game.dmgFromX = ev.ax; game.dmgFromZ = ev.az; game.dmgDirTimer = 1.15; }
      SFX.playHit(false, false);
    } else if (ev.type === 'FLASH') {
      game.flashAlpha = Math.max(game.flashAlpha, ev.strength);
      SFX.playFlashRing();
    } else if (ev.type === 'SFX') {
      const camEnt = getCameraEntity();
      const d = (ev.x !== undefined && camEnt) ? dist3D(ev.x, ev.y, ev.z, camEnt.x, camEnt.y + 1.5, camEnt.z) : 0;
      if (ev.kind === 'gun') {
        if (!game.me || ev.shooterId !== game.me.id) {
          SFX.playGunshot(ev.wId, d, !!ev.sil);
          if (ev.x !== undefined) emitSoundPing('gun', ev.x, ev.z, ev.sil ? 18 : 58, ev.shooterId);
        }
      } else if (ev.kind === 'he') {
        SFX.playExplosion(d);
        if (ev.x !== undefined) emitSoundPing('boom', ev.x, ev.z, 48);
        spawnParticles(ev.x, ev.y + 0.4, ev.z, 22, 1.0, 0.55, 0.15, 7.5, 0.28);
      } else if (ev.kind === 'molotov') {
        SFX.playFireCrackle(d);
        if (ev.x !== undefined) emitSoundPing('boom', ev.x, ev.z, 36);
        spawnParticles(ev.x, ev.y + 0.4, ev.z, 24, 1.0, 0.45, 0.08, 6.0, 0.28);
      } else if (ev.kind === 'extinguish') {
        SFX.playSteamExtinguish(d);
        if (ev.x !== undefined) emitSoundPing('nade', ev.x, ev.z, 26);
        spawnParticles(ev.x, ev.y + 0.6, ev.z, 20, 0.92, 0.95, 0.98, 4.5, 0.34);
      } else if (ev.kind === 'flash') {
        SFX.playExplosion(d + 12);
        if (ev.x !== undefined) emitSoundPing('boom', ev.x, ev.z, 36);
        spawnParticles(ev.x, ev.y + 0.3, ev.z, 12, 1.0, 1.0, 1.0, 5.0, 0.22);
      } else if (ev.kind === 'smoke') {
        SFX.playSmokeHiss(d);
        if (ev.x !== undefined) emitSoundPing('nade', ev.x, ev.z, 26);
      } else if (ev.kind === 'c4boom') {
        SFX.playExplosion(d * 0.25);
        if (ev.x !== undefined) emitSoundPing('boom', ev.x, ev.z, 65);
        spawnParticles(ev.x, ev.y + 1.0, ev.z, 40, 1.0, 0.5, 0.12, 14, 0.7);
      } else if (ev.kind === 'stinger') {
        SFX.playRoundStinger(ev.win);
        startKillcamReplay();
      } else if (ev.kind === 'zombie') {
        SFX.playZombieRoar();
      }
    }
  },

  onClientStateMsg(raw) {
    let s; try { s = JSON.parse(raw); } catch (_) { return; }
    if (s && s._fg) {
      if (window.FG_BRIDGE && window.FG_BRIDGE.onClientState) window.FG_BRIDGE.onClientState(s);
      return;
    }
    if (s && s._tt) {
      if (window.TT_BRIDGE && window.TT_BRIDGE.onClientState) window.TT_BRIDGE.onClientState(s);
      return;
    }
    if (s && s._bp) {
      if (window.BP_BRIDGE && window.BP_BRIDGE.onClientState) window.BP_BRIDGE.onClientState(s);
      return;
    }
    if (s && s._rb) {
      if (window.RB_BRIDGE && window.RB_BRIDGE.onClientState) window.RB_BRIDGE.onClientState(s);
      return;
    }
    if (s && s._gm) {
      if (window.GM_BRIDGE && window.GM_BRIDGE.onClientState) window.GM_BRIDGE.onClientState(s);
      return;
    }
    if (s && s._pc) {
      if (window.PC_BRIDGE && window.PC_BRIDGE.onClientState) window.PC_BRIDGE.onClientState(s);
      return;
    }
    if (s && s._kr) {
      if (window.KR_BRIDGE && window.KR_BRIDGE.onClientState) window.KR_BRIDGE.onClientState(s);
      return;
    }
    if (s && s._bg) {
      if (window.BILIBA_PLUGINS) window.BILIBA_PLUGINS.onClientState(s);
      return;
    }
    game.phase = s.ph;
    game.phaseTimer = s.pt;
    game.buyTimer = s.bt;
    game.round = s.rd;
    game.scoreCT = s.sCT;
    game.scoreT = s.sT;
    if (s.zt !== undefined) game.zombieOutbreakTimer = s.zt;
    if (s.zd !== undefined) game.zombieOutbreakDone = !!s.zd;
    game.bomb.state = s.b.st;
    game.bomb.site = s.b.si;
    game.bomb.x = s.b.x; game.bomb.y = s.b.y; game.bomb.z = s.b.z;
    game.bomb.timer = s.b.t;

    for (const ps of s.p) {
      const p = game.players[ps.id];
      if (!p) continue;
      const wasAlive = p.alive;
      const wasZombie = p.isZombie;
      p.alive = !!ps.al;
      p.isZombie = !!ps.zb;
      if (!wasZombie && p.isZombie && p.isPlayer) {
        p.primary = null; p.secondary = null; p.grenades = [];
        p.weapon = 'knife'; p.scopeLevel = 0; p.reloading = false;
        SFX.playZombieRoar();
        showBanner('☣ VOUS ÊTES UN ZOMBIE !', 'Infectez tous les Humains au couteau !', 3.4, true);
      }
      if (ps.tm) {
        p.team = ps.tm;
        if (p.isPlayer) game.playerTeam = ps.tm;
      }
      p.hp = ps.hp; p.armor = ps.ar; p.helmet = !!ps.hl; p.defuseKit = !!ps.dk;
      p.money = ps.m; p.kills = ps.k; p.deaths = ps.d; p.mvps = ps.mv || 0; p.ggLevel = ps.gg || 0;
      p.respawnTimer = ps.rt || 0; p.ping = ps.pg;
      p.hasC4 = !!ps.c4; p.actionType = ps.at; p.actionProgress = ps.ap;
      if (wasAlive && !p.alive) {
        p.deathTime = game.simTime;
        if (p.isPlayer) {
          const mate = game.players.find(pl => pl.alive && pl.team === game.playerTeam);
          if (mate) game.spectateIdx = mate.id;
        }
      }
      if (!wasAlive && p.alive && p.isPlayer) {
        // Respawned in Deathmatch / Gun Game! Snap client position to host spawn
        p.x = ps.x; p.y = ps.y; p.z = ps.z; p.yaw = ps.yw; p.pitch = 0; p.vx = p.vy = p.vz = 0;
        p.weapon = ps.w; p.primary = ps.pr; p.secondary = ps.sc; p.scopeLevel = ps.sl || 0;
        if (ps.am) { p.ammo[p.weapon] = ps.am[0]; p.reserve[p.weapon] = ps.am[1]; }
        game.spectateIdx = p.id;
      }
      if (ps.ag && AGENT_SKINS[ps.ag]) p.agentSkin = ps.ag;
      if (p.isPlayer) {
        p.primary = ps.pr; p.secondary = ps.sc; p.grenades = ps.gr || [];
        if (p.weapon === 'c4' && !p.hasC4) switchWeapon(p, p.primary || p.secondary || 'knife');
        if (game.gameMode === 'gungame' && ps.w && p.weapon !== ps.w) { p.weapon = ps.w; }
        if (ps.am && !p.reloading) { p.ammo[p.weapon] = ps.am[0]; p.reserve[p.weapon] = ps.am[1]; }
      } else {
        p.netTx = ps.x; p.netTy = ps.y; p.netTz = ps.z;
        p.vx = ps.vx; p.vz = ps.vz;
        p.netYaw = ps.yw; p.netPitch = ps.pi;
        p.crouching = !!ps.cr;
        p.weapon = ps.w; p.primary = ps.pr; p.secondary = ps.sc; p.scopeLevel = ps.sl || 0;
        p.muzzleTimer = ps.mz ? 0.06 : 0;
        p.hitFlash = ps.hf ? 0.12 : 0;
      }
    }

    game.grenades = s.g.map(g => ({ type: g.t, x: g.x, y: g.y, z: g.z }));
    game.smokes = s.sm.map(sm => ({ x: sm.x, y: sm.y, z: sm.z, radius: sm.r, life: sm.l, maxLife: 18 }));
    game.fires = (s.fr || []).map(f => ({ x: f.x, y: f.y, z: f.z, radius: f.r, life: f.l, maxLife: 7.0 }));
    game.droppedWeapons = (s.dw || []).map(d => ({ id: d.i, wId: d.w, x: d.x, y: d.y, z: d.z, yaw: d.y2, ammo: d.a, reserve: d.r }));
  },

  broadcastHostSnapshot() {
    if (this.peers.size === 0) return;
    const payload = JSON.stringify({
      ph: game.phase, pt: +game.phaseTimer.toFixed(2), bt: +game.buyTimer.toFixed(1),
      rd: game.round, sCT: game.scoreCT, sT: game.scoreT,
      zt: +(game.zombieOutbreakTimer || 0).toFixed(1), zd: game.zombieOutbreakDone ? 1 : 0,
      b: { st: game.bomb.state, si: game.bomb.site, x: +game.bomb.x.toFixed(2), y: +game.bomb.y.toFixed(2), z: +game.bomb.z.toFixed(2), t: +game.bomb.timer.toFixed(2) },
      p: game.players.map(p => ({
        id: p.id, al: p.alive ? 1 : 0, zb: p.isZombie ? 1 : 0, tm: p.team, ag: p.agentSkin, hp: p.hp, ar: p.armor, hl: p.helmet ? 1 : 0, dk: p.defuseKit ? 1 : 0,
        m: p.money, k: p.kills, d: p.deaths, mv: p.mvps, gg: p.ggLevel, rt: +p.respawnTimer.toFixed(1),
        pg: p.ping, c4: p.hasC4 ? 1 : 0,
        x: +p.x.toFixed(2), y: +p.y.toFixed(2), z: +p.z.toFixed(2),
        vx: +p.vx.toFixed(2), vz: +p.vz.toFixed(2),
        yw: +p.yaw.toFixed(3), pi: +p.pitch.toFixed(3),
        cr: p.crouching ? 1 : 0, w: p.weapon, pr: p.primary, sc: p.secondary, sl: p.scopeLevel || 0,
        gr: p.isRemote ? p.grenades : undefined,
        am: p.isRemote ? [p.ammo[p.weapon] || 0, p.reserve[p.weapon] || 0] : undefined,
        mz: p.muzzleTimer > 0 ? 1 : 0, hf: p.hitFlash > 0 ? 1 : 0,
        at: p.actionType, ap: +p.actionProgress.toFixed(2)
      })),
      g: game.grenades.map(g => ({ t: g.type, x: +g.x.toFixed(2), y: +g.y.toFixed(2), z: +g.z.toFixed(2) })),
      sm: game.smokes.map(sm => ({ x: +sm.x.toFixed(2), y: +sm.y.toFixed(2), z: +sm.z.toFixed(2), r: +sm.radius.toFixed(2), l: +sm.life.toFixed(1) })),
      fr: (game.fires || []).map(f => ({ x: +f.x.toFixed(2), y: +f.y.toFixed(2), z: +f.z.toFixed(2), r: +f.radius.toFixed(2), l: +f.life.toFixed(1) })),
      dw: game.droppedWeapons.map(d => ({ i: d.id, w: d.wId, x: +d.x.toFixed(2), y: +d.y.toFixed(2), z: +d.z.toFixed(2), y2: +d.yaw.toFixed(2), a: d.ammo, r: d.reserve }))
    });
    let hasRelay = false;
    for (const peer of this.peers.values()) {
      if (peer.transport === 'RELAY') {
        if (peer.connected) hasRelay = true;
        continue;
      }
      if (peer.dcState && peer.dcState.readyState === 'open') {
        try { peer.dcState.send(payload); } catch (_) {}
      }
    }
    if (hasRelay && this._hostRelayStateSender) {
      this._hostRelayStateSender.send(payload);
    }
  },

  sendClientState() {
    if (!this.connected || !game.me) return;
    const p = game.me;
    const usingE = !!(game.keys['KeyE'] || (game.mouseDown && p.weapon === 'c4' && !game.buyOpen && !game.paused && !game.consoleOpen));
    this.sendState({
      x: +p.x.toFixed(3), y: +p.y.toFixed(3), z: +p.z.toFixed(3),
      vx: +p.vx.toFixed(2), vz: +p.vz.toFixed(2),
      yaw: +p.yaw.toFixed(4), pitch: +p.pitch.toFixed(4),
      c: p.crouching ? 1 : 0, e: usingE ? 1 : 0, sl: p.scopeLevel || 0,
      ag: (p.agentSkin && AGENT_SKINS[p.agentSkin]) ? p.agentSkin : getActivePlayerAgentSkinKey()
    });
  }
};

function setStatus(id, text, cls = '') {
  const el = document.getElementById(id);
  if (el) {
    el.textContent = text;
    el.className = 'p2p-status' + (cls ? ' ' + cls : '');
  }
  if (id === 'hostStatus' || id === 'joinStatus') {
    const hs = document.getElementById('hubPartyStatus');
    if (hs) {
      hs.textContent = text;
      hs.className = 'hub-status-msg' + (cls ? ' ' + cls : '');
    }
    if (window.ARCADE_HUB) window.ARCADE_HUB.refreshPartyUI();
  }
}
function downloadTextFile(filename, content) {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
}
async function copyText(str, statusId) {
  try {
    await navigator.clipboard.writeText(str);
    setStatus(statusId, 'Code copié dans le presse-papiers !', 'ok');
  } catch (_) {
    setStatus(statusId, 'Sélectionnez le code et faites Ctrl+C.', '');
  }
}

function appendLobbyChat(sender, text) {
  ['hostLobbyChatLog', 'joinLobbyChatLog', 'hubPartyChatLog'].forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    const row = document.createElement('div');
    row.style.cssText = 'font-size:11.5px;color:#e4e0d0;padding:1px 0;';
    row.innerHTML = `<strong style="color:#e8c252;">${sender} :</strong> ${text.replace(/</g, '&lt;')}`;
    el.appendChild(row);
    while (el.children.length > 24) el.firstChild.remove();
    el.scrollTop = el.scrollHeight;
  });
}

function syncCampButtons() {
  const bCT = document.getElementById('pickCT');
  const bT  = document.getElementById('pickT');
  if (bCT) bCT.classList.toggle('active', game.playerTeam === 'CT');
  if (bT)  bT.classList.toggle('active', game.playerTeam === 'T');
}

function syncMutatorUI() {
  document.querySelectorAll('#mutatorGroup .seg-btn').forEach(btn => {
    const k = btn.dataset.mut;
    if (k) btn.classList.toggle('active', !!(game.mutators && game.mutators[k]));
  });
  const nb = document.getElementById('hostNoBotsQuickBtn');
  if (nb) {
    const on = !!(game.mutators && game.mutators.noBots);
    nb.classList.toggle('active', on);
    nb.textContent = on ? '👥 Sans Bots : ON' : '👥 Sans Bots';
  }
}

function renderHostLobby() {
  const humans = computeLobbyTeams();
  document.getElementById('hostLobbyCount').textContent = `${humans.length} / ${MAX_HUMAN_PLAYERS}`;
  const rowsEl = document.getElementById('hostLobbyRows');
  rowsEl.innerHTML = humans.map(h => {
    const rb = h.elo ? (() => { const r = getRankInfo(h.elo); return `<span class="rank-badge" style="background:${r.bg};color:${r.fg};margin-right:6px;">${r.tag}</span>`; })() : '';
    const rdy = h.isHost ? '' : (h.peer && h.peer.ready ? `<span style="color:#84e67e;font-size:10px;font-weight:900;margin-left:5px;">✓ PRÊT</span>` : `<span style="color:#9aa;font-size:10px;margin-left:5px;">en attente</span>`);
    const swapBtn = `<button class="seg-btn" data-swap="${h.cid}" title="Changer d'équipe (CT ⇄ T)" style="padding:1px 6px;font-size:10px;margin-right:3px;">⇄</button>`;
    const kickBtn = h.isHost ? '' : `<button class="seg-btn" data-kick="${h.cid}" title="Expulser du salon" style="padding:1px 6px;font-size:10px;border-color:#c55;color:#ff9e9e;margin-right:4px;">✕</button>`;
    const teamLbl = isFFA() ? 'FFA' : h.team;
    const teamCls = isFFA() ? '' : (h.team === 'CT' ? 'ct' : 't');
    return `<div class="lobby-row"><span>${rb}${fmtPlayerName(h.name)}${h.isHost ? ' (Hôte)' : ''}${rdy}</span><span style="display:flex;align-items:center;">${isFFA() ? '' : swapBtn}${kickBtn}<span class="lobby-badge ${teamCls}">${teamLbl}</span></span></div>`;
  }).join('');
  rowsEl.querySelectorAll('[data-swap]').forEach(b => { b.onclick = () => NET.hostSwapPeerTeam(b.dataset.swap); });
  rowsEl.querySelectorAll('[data-kick]').forEach(b => { b.onclick = () => NET.hostKickPeer(b.dataset.kick); });
  syncMutatorUI();
  const btn = document.getElementById('hostLaunchBtn');
  if (NET.roomCode) {
    btn.disabled = false;
    btn.textContent = `Lancer ${MODE_LABELS[game.gameMode] || game.gameMode} (${humans.length} joueur${humans.length > 1 ? 's' : ''})`;
  }
}

function launchHostMatch() {
  SFX.init();
  game.playerName = document.getElementById('nickInput').value || 'Joueur 1';
  if (NET.roomES) { try { NET.roomES.close(); } catch (_) {} NET.roomES = null; }
  DOM.startModal.classList.remove('open');
  DOM.hud.classList.add('active');
  initMatch();
  requestLock();
}

/* ============================================================================
   16B. ACCOUNTS, RANKS (ELO), CAREER STATS, LEADERBOARD & SETTINGS ENGINE
============================================================================ */
const SETTINGS_KEY = 'css_dust2_v6_settings';
const ACCOUNTS_DB_KEY = 'css_v9_accounts_db';

const CS_RANKS = [
  { min: 0,    tag: 'S1',   name: 'Silver I',           bg: '#4b5563', fg: '#e5e7eb' },
  { min: 820,  tag: 'SE',   name: 'Silver Elite',       bg: '#64748b', fg: '#f8fafc' },
  { min: 980,  tag: 'GN1',  name: 'Gold Nova I',        bg: '#a16207', fg: '#fef08a' },
  { min: 1120, tag: 'GNM',  name: 'Gold Nova Master',   bg: '#ca8a04', fg: '#fffbeb' },
  { min: 1260, tag: 'MG1',  name: 'Master Guardian I',  bg: '#1d4ed8', fg: '#dbeafe' },
  { min: 1420, tag: 'MGE',  name: 'Master Guardian E.', bg: '#0369a1', fg: '#e0f2fe' },
  { min: 1580, tag: 'DMG',  name: 'Distinguished MG',   bg: '#0f766e', fg: '#ccfbf1' },
  { min: 1750, tag: 'LE',   name: 'Legendary Eagle',    bg: '#6d28d9', fg: '#ede9fe' },
  { min: 1920, tag: 'LEM',  name: 'Legendary Eagle M.', bg: '#7e22ce', fg: '#f3e8ff' },
  { min: 2100, tag: 'SMFC', name: 'Supreme Master',     bg: '#b91c1c', fg: '#fee2e2' },
  { min: 2300, tag: 'GE',   name: 'Global Elite',       bg: '#b45309', fg: '#fde047' },
  { min: 2600, tag: 'CSS★', name: 'Légende CS:Source',  bg: '#854d0e', fg: '#fef08a' },
];

function getRankInfo(elo = 920) {
  let idx = 0;
  for (let i = 0; i < CS_RANKS.length; i++) {
    if (elo >= CS_RANKS[i].min) idx = i;
  }
  const cur = CS_RANKS[idx];
  const nxt = CS_RANKS[idx + 1] || null;
  const pct = nxt ? clamp((elo - cur.min) / (nxt.min - cur.min) * 100, 0, 100) : 100;
  return { ...cur, idx, nextMin: nxt ? nxt.min : null, nextName: nxt ? nxt.name : 'Rang Max', pct };
}

function hashAccountSecret(userKey, secret) {
  // Deterministic salted 64-bit FNV-1a multi-pass hash (100% file:// & offline safe!)
  const str = `css_v9::${userKey}::${secret}::salt42`;
  let h1 = 0x811c9dc5 >>> 0, h2 = 0x01000193 >>> 0;
  for (let pass = 0; pass < 4; pass++) {
    for (let i = 0; i < str.length; i++) {
      const ch = str.charCodeAt(i) ^ (pass * 31);
      h1 = Math.imul(h1 ^ ch, 0x01000193) >>> 0;
      h2 = Math.imul(h2 ^ (ch + i), 0x85ebca6b) >>> 0;
    }
  }
  return h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0');
}

function collectCurrentSettings() {
  return {
    name: game.playerName,
    sens: game.sensitivity,
    vol: Math.round(SFX.volume * 100),
    fov: game.fov,
    gfx: game.gfxQuality,
    gfxPinned: !!game.gfxUserPinned,
    postFx: game.postFx,
    dynRes: game.dynRes,
    autoQuality: game.autoQuality !== false,
    chColor: game.chColor,
    chSize: game.chSize,
    chGap: game.chGap,
    chThick: game.chThick,
    chDot: game.chDot,
    chDynamic: game.chDynamic,
    netGraph: game.showNetGraph,
    spray: game.sprayType,
    arsenalRule: game.arsenalRule,
    mapId: game.mapId,
    weaponSkin: game.weaponSkin,
    agentSkin: game.agentSkin,
    knifeStyle: game.knifeStyle,
    voiceAnnouncer: game.voiceAnnouncer,
    soundVis: game.soundVis !== false,
  };
}

function applySettingsObj(s, loadMapToo = false) {
  if (!s) return;
  if (s.name) { game.playerName = s.name; const ni = document.getElementById('nickInput'); if (ni) ni.value = s.name; }
  if (s.sens) game.sensitivity = clamp(s.sens, 0.2, 3.5);
  if (typeof s.vol === 'number') SFX.setVolume(clamp(s.vol / 100, 0, 1));
  if (s.fov) game.fov = clamp(s.fov, 65, 105);
  if (s.gfx) game.gfxQuality = s.gfx;
  if (typeof s.gfxPinned === 'boolean') game.gfxUserPinned = s.gfxPinned;
  if (s.postFx && typeof s.postFx === 'object') game.postFx = Object.assign({ enabled: true, bloom: true, rays: true, cinematic: true }, s.postFx);
  if (typeof s.dynRes === 'boolean') game.dynRes = s.dynRes;
  if (typeof s.autoQuality === 'boolean') game.autoQuality = s.autoQuality;
  if (s.chColor) game.chColor = s.chColor;
  if (s.chSize) game.chSize = clamp(s.chSize, 4, 14);
  if (s.chGap !== undefined) game.chGap = clamp(s.chGap, 1, 10);
  if (s.chThick) game.chThick = clamp(s.chThick, 1, 4);
  if (typeof s.chDot === 'boolean') game.chDot = s.chDot;
  if (typeof s.chDynamic === 'boolean') game.chDynamic = s.chDynamic;
  if (typeof s.netGraph === 'boolean') game.showNetGraph = s.netGraph;
  if (s.spray) game.sprayType = s.spray;
  if (s.arsenalRule) game.arsenalRule = s.arsenalRule;
  if (s.mapId && MAP_CATALOG.some(m => m.id === s.mapId)) {
    game.mapId = s.mapId;
    if (loadMapToo && game.renderer) loadMap(s.mapId);
  }
  if (s.weaponSkin) game.weaponSkin = s.weaponSkin;
  if (s.agentSkin && (s.agentSkin === 'random' || AGENT_SKINS[s.agentSkin])) {
    game.agentSkin = s.agentSkin;
    game.resolvedAgentSkin = (s.agentSkin === 'random') ? pickRandomAgentSkin() : s.agentSkin;
  }
  if (s.knifeStyle) game.knifeStyle = s.knifeStyle;
  if (typeof s.voiceAnnouncer === 'boolean') game.voiceAnnouncer = s.voiceAnnouncer;
  if (typeof s.soundVis === 'boolean') game.soundVis = s.soundVis;
}

/* --- Auto-Export Profil vers le dossier de index.html (File System Access API + IndexedDB + Fallback) --- */
const PROFILE_AUTO_SYNC = {
  handle: null,
  fileName: '',
  fallbackAutoDl: false,
  timer: null,
  lastSavedAt: null,
  IDB_NAME: 'css_profile_autosync_v1',
  IDB_STORE: 'handles',
  IDB_KEY: 'profile_file',

  hasFSA() {
    return typeof window !== 'undefined' && typeof window.showSaveFilePicker === 'function';
  },

  openIDB() {
    return new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined') return reject(new Error('No IDB'));
      const req = indexedDB.open(this.IDB_NAME, 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains(this.IDB_STORE)) {
          req.result.createObjectStore(this.IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  },

  async saveHandleToIDB(handle) {
    try {
      const db = await this.openIDB();
      const tx = db.transaction(this.IDB_STORE, 'readwrite');
      tx.objectStore(this.IDB_STORE).put(handle, this.IDB_KEY);
    } catch (_) {}
  },

  async loadHandleFromIDB() {
    try {
      const db = await this.openIDB();
      return await new Promise((resolve) => {
        const tx = db.transaction(this.IDB_STORE, 'readonly');
        const req = tx.objectStore(this.IDB_STORE).get(this.IDB_KEY);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => resolve(null);
      });
    } catch (_) { return null; }
  },

  async clearHandleIDB() {
    try {
      const db = await this.openIDB();
      const tx = db.transaction(this.IDB_STORE, 'readwrite');
      tx.objectStore(this.IDB_STORE).delete(this.IDB_KEY);
    } catch (_) {}
  },

  buildPayload() {
    const act = (typeof ACCOUNTS !== 'undefined') ? ACCOUNTS.getActive() : null;
    if (act) act.settings = collectCurrentSettings();
    return JSON.stringify({
      v: 14,
      gameVersion: GAME_VERSION,
      exportedAt: new Date().toISOString(),
      account: act || null,
      settings: collectCurrentSettings(),
    }, null, 2);
  },

  updateUI(extraMsg = '') {
    const stEl = document.getElementById('profAutoStatus');
    const linkBtn = document.getElementById('profAutoLinkBtn');
    const unlinkBtn = document.getElementById('profAutoUnlinkBtn');
    if (!stEl || !linkBtn) return;
    if (this.handle) {
      const tStr = this.lastSavedAt ? ` (sauvé à ${this.lastSavedAt})` : '';
      stEl.textContent = extraMsg || `✅ Auto-export actif → ${this.fileName || 'cs_profil_auto.json'}${tStr}`;
      stEl.style.color = '#84e67e';
      linkBtn.textContent = '🔄 Changer fichier';
      if (unlinkBtn) unlinkBtn.style.display = 'inline-block';
    } else if (this.fallbackAutoDl) {
      stEl.textContent = extraMsg || '✅ Auto-téléchargement actif à chaque fin de match';
      stEl.style.color = '#84e67e';
      linkBtn.textContent = '💾 Auto-Export (Fin Match)';
      if (unlinkBtn) unlinkBtn.style.display = 'inline-block';
    } else {
      stEl.textContent = extraMsg || (this.hasFSA()
        ? 'Choisis 1 fois un dossier local pour sauvegarder automatiquement ton profil (.json).'
        : 'Navigateur sans écriture directe : clique pour activer l\'auto-téléchargement en fin de match.');
      stEl.style.color = '#a8b29a';
      linkBtn.textContent = this.hasFSA() ? '📁 Lier dossier (Auto-Export)' : '💾 Activer Auto-Téléchargement';
      if (unlinkBtn) unlinkBtn.style.display = 'none';
    }
  },

  async init() {
    try {
      this.fallbackAutoDl = localStorage.getItem('css_auto_dl_fallback') === '1';
    } catch (_) {}
    if (this.hasFSA()) {
      const h = await this.loadHandleFromIDB();
      if (h) {
        this.handle = h;
        this.fileName = h.name || 'cs_profil_auto.json';
        try {
          const perm = await h.queryPermission({ mode: 'readwrite' });
          if (perm === 'granted') {
            this.updateUI(`✅ Auto-export prêt → ${this.fileName}`);
          } else {
            this.updateUI(`🔒 Fichier mémorisé (${this.fileName}) — clique « Changer/Réactiver » pour réautoriser`);
          }
        } catch (_) {
          this.updateUI();
        }
        return;
      }
    }
    this.updateUI();
  },

  async linkFile() {
    if (!this.hasFSA()) {
      this.fallbackAutoDl = !this.fallbackAutoDl;
      try { localStorage.setItem('css_auto_dl_fallback', this.fallbackAutoDl ? '1' : '0'); } catch (_) {}
      this.updateUI();
      if (this.fallbackAutoDl) this.triggerFallbackDownload();
      return;
    }
    try {
      // If we already have a stored handle needing permission re-grant, try requesting it first!
      if (this.handle) {
        try {
          const cur = await this.handle.queryPermission({ mode: 'readwrite' });
          if (cur !== 'granted') {
            const req = await this.handle.requestPermission({ mode: 'readwrite' });
            if (req === 'granted') {
              await this.writeNow();
              return;
            }
          }
        } catch (_) {}
      }
      const act = ACCOUNTS.getActive();
      const suggested = act ? `profil_css_${act.key}.json` : 'cs_profil_auto.json';
      const handle = await window.showSaveFilePicker({
        suggestedName: suggested,
        types: [{ description: 'Profil Counter-Strike: Source (.json)', accept: { 'application/json': ['.json'] } }]
      });
      this.handle = handle;
      this.fileName = handle.name || suggested;
      await this.saveHandleToIDB(handle);
      await this.writeNow();
    } catch (err) {
      if (err && err.name === 'AbortError') return;
      // If blocked (e.g. file:// policy on some browsers), gracefully fall back to auto-download
      this.fallbackAutoDl = true;
      try { localStorage.setItem('css_auto_dl_fallback', '1'); } catch (_) {}
      this.updateUI('ℹ️ Écriture directe bloquée par le navigateur : mode auto-téléchargement activé !');
      this.triggerFallbackDownload();
    }
  },

  async unlink() {
    this.handle = null;
    this.fileName = '';
    this.fallbackAutoDl = false;
    try { localStorage.removeItem('css_auto_dl_fallback'); } catch (_) {}
    await this.clearHandleIDB();
    this.updateUI();
  },

  triggerFallbackDownload() {
    const act = ACCOUNTS.getActive();
    const fname = act ? `profil_css_${act.key}.json` : 'cs_profil_auto.json';
    downloadTextFile(fname, this.buildPayload());
    const now = new Date();
    this.lastSavedAt = now.toTimeString().slice(0, 8);
    this.updateUI();
  },

  async writeNow() {
    if (!this.handle) return false;
    try {
      const perm = await this.handle.queryPermission({ mode: 'readwrite' });
      if (perm !== 'granted') return false;
      const writable = await this.handle.createWritable();
      await writable.write(this.buildPayload());
      await writable.close();
      const now = new Date();
      this.lastSavedAt = now.toTimeString().slice(0, 8);
      this.updateUI();
      return true;
    } catch (_) {
      return false;
    }
  },

  scheduleWrite(isMatchEnd = false) {
    if (this.handle) {
      clearTimeout(this.timer);
      this.timer = setTimeout(() => { this.writeNow(); }, 450);
    } else if (isMatchEnd && this.fallbackAutoDl) {
      this.triggerFallbackDownload();
    }
  }
};

/*__HUB_CLOUD_CFG_START__*/const HUB_CLOUD_DEFAULT_URL = "https://biliba-default-rtdb.europe-west1.firebasedatabase.app";/*__HUB_CLOUD_CFG_END__*/
/*__HUB_POLICY_CFG_START__*/const HUB_POLICY_DEFAULT = { hubPasswordEnabled: false, requireAccountToPlay: false, allowRegistration: true };/*__HUB_POLICY_CFG_END__*/
const ACCOUNTS_CLOUD_LS_KEY = 'arcade_hub_cloud_url_v26';
const ACCOUNTS_POLICY_LS_KEY = 'arcade_hub_policy_v26';

const ACCOUNTS = {
  db: { nextId: 1, resetEpoch: 0, activeKey: null, accounts: {}, leaderboard: {}, deletedKeys: {}, cloudUrl: '' },
  lbSort: 'elo',
  impersonatorKey: null,
  onlinePeers: new Map(),
  onlineUsers: {},
  _presenceId: 'p_' + Math.random().toString(36).slice(2, 10) + '_' + Date.now().toString(36),
  _presenceTimer: null,
  _presenceDebounce: null,
  _cloudSyncing: false,
  _cloudLastAt: 0,

  _randHex(bytes = 16) {
    if (window.HUB_LOCK && window.HUB_LOCK._randomHex) return window.HUB_LOCK._randomHex(bytes);
    const arr = new Uint8Array(bytes);
    if (window.crypto && window.crypto.getRandomValues) window.crypto.getRandomValues(arr);
    else for (let i = 0; i < bytes; i++) arr[i] = Math.floor(Math.random() * 256);
    return Array.from(arr, b => b.toString(16).padStart(2, '0')).join('');
  },
  _hashPwd(pwd, salt) {
    if (window.HUB_LOCK && window.HUB_LOCK._pbkdf2Hex) return window.HUB_LOCK._pbkdf2Hex(String(pwd || ''), String(salt || ''), 10000);
    return hashAccountSecret(salt, pwd);
  },
  _ctEq(a, b) {
    if (window.HUB_LOCK && window.HUB_LOCK._ctEqual) return window.HUB_LOCK._ctEqual(a, b);
    return typeof a === 'string' && a === b;
  },
  verifyAccPwd(acc, rawPwd) {
    if (!acc) return false;
    const p = String(rawPwd || '');
    if (acc.pwdHash && acc.pwdSalt) {
      return this._ctEq(this._hashPwd(p, acc.pwdSalt), acc.pwdHash);
    }
    if (acc.pinHash) {
      const ok = hashAccountSecret(acc.key, p.trim()) === acc.pinHash;
      if (ok && window.HUB_LOCK && window.HUB_LOCK._pbkdf2Hex) {
        acc.pwdSalt = this._randHex(16);
        acc.pwdHash = this._hashPwd(p, acc.pwdSalt);
        delete acc.pinHash;
      }
      return ok;
    }
    return false;
  },

  ensureSchema() {
    if (!this.db || typeof this.db !== 'object') this.db = { nextId: 1, activeKey: null, accounts: {}, leaderboard: {}, cloudUrl: '' };
    if (!this.db.accounts || typeof this.db.accounts !== 'object') this.db.accounts = {};
    if (!this.db.leaderboard || typeof this.db.leaderboard !== 'object') this.db.leaderboard = {};
    if (!this.db.deletedKeys || typeof this.db.deletedKeys !== 'object') this.db.deletedKeys = {};
    const list = Object.values(this.db.accounts);
    // Assign deterministic numeric IDs (1, 2, 3...) to any legacy accounts missing an ID
    let maxId = 0;
    for (const a of list) {
      if (typeof a.id === 'number' && Number.isInteger(a.id) && a.id >= 1) {
        if (a.id > maxId) maxId = a.id;
      }
    }
    const needId = list.filter(a => !(typeof a.id === 'number' && Number.isInteger(a.id) && a.id >= 1))
      .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
    for (const a of needId) {
      maxId++;
      a.id = maxId;
    }
    this.db.nextId = Math.max(Number(this.db.nextId) || 1, maxId + 1);

    // Normalize fields & ALWAYS enforce ID #1 = Founder Admin (cannot be banned or demoted!)
    for (const a of list) {
      if (!a.stats) a.stats = { kills: 0, deaths: 0, hs: 0, wb: 0, mvps: 0, wins: 0, matches: 0, plants: 0, defuses: 0 };
      if (!Array.isArray(a.history)) a.history = [];
      if (typeof a.elo !== 'number') a.elo = 920;
      if (typeof a.fgCrowns !== 'number') a.fgCrowns = 0;
      if (typeof a.fgQuals !== 'number') a.fgQuals = 0;
      if (!a.ttRecords || typeof a.ttRecords !== 'object') a.ttRecords = {};
      if (!a.bpBest || typeof a.bpBest !== 'object') a.bpBest = null;
      if (!a.pcRecords || typeof a.pcRecords !== 'object') a.pcRecords = {};
      if (!a.createdAt) a.createdAt = Date.now();
      if (!a.source) a.source = 'LOCAL';
      if (a.id === 1) {
        a.role = 'admin';
        a.banned = false;
        a.banReason = '';
      } else {
        a.role = (a.role === 'admin') ? 'admin' : 'player';
        a.banned = !!a.banned;
        a.banReason = a.banReason || '';
      }
    }
    if (this.db.activeKey) {
      const act = this.db.accounts[this.db.activeKey];
      if (!act || (act.banned && !this.impersonatorKey)) this.db.activeKey = null;
    }
  },

  isFounder(acc) { return !!(acc && acc.id === 1); },
  isAdmin(acc) { return !!(acc && !acc.banned && (acc.id === 1 || acc.role === 'admin')); },
  isSessionAdmin() {
    if (this.impersonatorKey) {
      const imp = this.db.accounts[this.impersonatorKey];
      if (this.isAdmin(imp)) return true;
    }
    return this.isAdmin(this.getActive());
  },
  isAdminName(name) {
    const k = this.normKey(name);
    if (!k) return false;
    const acc = this.db.accounts[k];
    if (acc && !acc.banned && (acc.id === 1 || acc.role === 'admin')) return true;
    const lb = this.db.leaderboard[k];
    if (lb && !lb.banned && (lb.id === 1 || lb.role === 'admin')) return true;
    return false;
  },
  getImpersonator() {
    if (!this.impersonatorKey) return null;
    return this.db.accounts[this.impersonatorKey] || null;
  },


  getPolicy() {
    const base = {
      hubPasswordEnabled: HUB_POLICY_DEFAULT.hubPasswordEnabled !== false,
      requireAccountToPlay: !!HUB_POLICY_DEFAULT.requireAccountToPlay,
      allowRegistration: HUB_POLICY_DEFAULT.allowRegistration !== false,
      updatedAt: 0
    };
    try {
      const raw = localStorage.getItem(ACCOUNTS_POLICY_LS_KEY);
      if (raw) {
        const p = JSON.parse(raw);
        if (p && typeof p === 'object') {
          if (typeof p.hubPasswordEnabled === 'boolean') base.hubPasswordEnabled = p.hubPasswordEnabled;
          if (typeof p.requireAccountToPlay === 'boolean') base.requireAccountToPlay = p.requireAccountToPlay;
          if (typeof p.allowRegistration === 'boolean') base.allowRegistration = p.allowRegistration;
          if (typeof p.updatedAt === 'number') base.updatedAt = p.updatedAt;
        }
      }
    } catch (_) {}
    return base;
  },
  _savePolicy(pol) {
    try { localStorage.setItem(ACCOUNTS_POLICY_LS_KEY, JSON.stringify(pol)); } catch (_) {}
  },
  adminSetPolicy(patch = {}) {
    if (!this.isSessionAdmin()) return { ok: false, msg: '⛔ Réservé aux Administrateurs.' };
    const cur = this.getPolicy();
    const next = {
      hubPasswordEnabled: typeof patch.hubPasswordEnabled === 'boolean' ? patch.hubPasswordEnabled : cur.hubPasswordEnabled,
      requireAccountToPlay: typeof patch.requireAccountToPlay === 'boolean' ? patch.requireAccountToPlay : cur.requireAccountToPlay,
      allowRegistration: typeof patch.allowRegistration === 'boolean' ? patch.allowRegistration : cur.allowRegistration,
      updatedAt: Date.now()
    };
    this._savePolicy(next);
    this._broadcastAdminAction({ action: 'POLICY_SYNC', policy: next });
    if (this.getCloudUrl()) this.syncCloud(true);
    if (window.ARCADE_HUB) window.ARCADE_HUB.refreshAll();
    return { ok: true, policy: next, msg: '✅ Paramètres BilIbA mis à jour !' };
  },
  applyRemotePolicy(pol) {
    if (!pol || typeof pol !== 'object') return;
    const cur = this.getPolicy();
    if ((pol.updatedAt || 0) < (cur.updatedAt || 0)) return;
    const next = {
      hubPasswordEnabled: typeof pol.hubPasswordEnabled === 'boolean' ? pol.hubPasswordEnabled : cur.hubPasswordEnabled,
      requireAccountToPlay: typeof pol.requireAccountToPlay === 'boolean' ? pol.requireAccountToPlay : cur.requireAccountToPlay,
      allowRegistration: typeof pol.allowRegistration === 'boolean' ? pol.allowRegistration : cur.allowRegistration,
      updatedAt: pol.updatedAt || Date.now()
    };
    this._savePolicy(next);
    if (window.HUB_LOCK && window.HUB_LOCK.onPolicyUpdated) window.HUB_LOCK.onPolicyUpdated(next);
    if (window.ARCADE_HUB) window.ARCADE_HUB.refreshAll();
  },
  adminCreateAccount(rawName, rawPwd, role = 'player') {
    if (!this.isSessionAdmin()) return { ok: false, msg: '⛔ Réservé aux Administrateurs.' };
    this.ensureSchema();
    const name = (rawName || '').trim().slice(0, 16);
    const key = this.normKey(name);
    const pwd = String(rawPwd || '');
    if (key.length < 2) return { ok: false, msg: '❌ Pseudo invalide (min. 2 caractères).' };
    if (pwd.length < 4) return { ok: false, msg: '❌ Mot de passe trop court (min. 4 caractères).' };
    if (this.db.accounts[key]) return { ok: false, msg: `❌ Le compte "${name}" existe déjà.` };
    const assignedId = this.db.nextId++;
    const salt = this._randHex(16);
    const pwdHash = this._hashPwd(pwd, salt);
    const acc = {
      id: assignedId, key, name,
      role: (assignedId === 1 || role === 'admin') ? 'admin' : 'player',
      pwdSalt: salt, pwdHash,
      banned: false, banReason: '', bannedAt: 0, bannedBy: '',
      elo: 920, fgCrowns: 0, fgQuals: 0,
      createdAt: Date.now(), lastLoginAt: 0, updatedAt: Date.now(),
      source: 'LOCAL',
      stats: { kills: 0, deaths: 0, hs: 0, wb: 0, mvps: 0, wins: 0, matches: 0, plants: 0, defuses: 0 },
      history: [],
      settings: { name }
    };
    this.db.accounts[key] = acc;
    this.upsertLeaderboard(this.makePublicCard(acc), 'LOCAL');
    this.saveDB();
    if (this.getCloudUrl()) this.syncCloud(true);
    this.renderAll();
    return { ok: true, msg: `✅ Compte "${name}" créé (${acc.role === 'admin' ? 'Admin 👑' : 'Joueur'}) !` };
  },

  getCloudUrl() {
    let saved = '';
    try { saved = localStorage.getItem(ACCOUNTS_CLOUD_LS_KEY) || ''; } catch (_) {}
    const raw = (saved || this.db.cloudUrl || HUB_CLOUD_DEFAULT_URL || '').trim();
    return raw.replace(/\/+$/, '');
  },
  setCloudUrl(rawUrl) {
    if (!this.isSessionAdmin()) return { ok: false, msg: '⛔ Réservé aux Administrateurs.' };
    const clean = String(rawUrl || '').trim().replace(/\/+$/, '');
    if (clean && !/^https:\/\//i.test(clean)) return { ok: false, msg: '❌ L\'URL Cloud doit commencer par https://' };
    this.db.cloudUrl = clean;
    try {
      if (clean) localStorage.setItem(ACCOUNTS_CLOUD_LS_KEY, clean);
      else localStorage.removeItem(ACCOUNTS_CLOUD_LS_KEY);
    } catch (_) {}
    this.saveDB();
    if (clean) this.startCloudStream(); else this.stopCloudStream();
    return { ok: true, url: clean };
  },
  async syncCloud(pushAfter = true) {
    const base = this.getCloudUrl();
    if (!base) return { ok: false, reason: 'no_cloud' };
    if (this._cloudSyncPromise) {
      try { await this._cloudSyncPromise; } catch (_) {}
    }
    const run = (async () => {
      const endpoint = base + '/arcade_hub_v26.json';
      try {
        const r = await fetch(endpoint, { cache: 'no-store' });
        if (r.status === 401 || r.status === 403) {
          return { ok: false, status: r.status, msg: '❌ Accès refusé par Firebase (HTTP ' + r.status + ') : active les règles .read/.write sur arcade_hub_v26 dans Firebase Console.' };
        }
        if (r.ok) {
          const remote = await r.json();
          if (remote && typeof remote === 'object') {
            this.mergeCloudPayload(remote);
          }
        }
        if (pushAfter) {
          this.ensureSchema();
          const payload = {
            v: 26,
            resetEpoch: Number(this.db.resetEpoch) || 0,
            updatedAt: Date.now(),
            nextId: this.db.nextId,
            policy: this.getPolicy(),
            deletedKeys: this.db.deletedKeys || {},
            accounts: this.db.accounts
          };
          const pr = await fetch(endpoint, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
          });
          if (pr.status === 401 || pr.status === 403) {
            return { ok: false, status: pr.status, msg: '❌ Écriture refusée par Firebase (HTTP ' + pr.status + ') : active les règles .write sur arcade_hub_v26.' };
          }
          if (!pr.ok) return { ok: false, msg: 'Erreur écriture Cloud (HTTP ' + pr.status + ')' };
        }
        this._cloudLastAt = Date.now();
        this.saveDB();
        this.renderAll();
        if (window.ARCADE_HUB) window.ARCADE_HUB.refreshAll();
        return { ok: true, count: Object.keys(this.db.accounts).length };
      } catch (err) {
        return { ok: false, msg: 'Erreur Cloud : ' + (err && err.message ? err.message : 'Hors ligne') };
      }
    })();
    this._cloudSyncPromise = run;
    try { return await run; } finally { if (this._cloudSyncPromise === run) this._cloudSyncPromise = null; }
  },
  showBanAlert(kind, title, desc, reasonText = '') {
    try { if (document.pointerLockElement) document.exitPointerLock(); } catch (_) {}
    const ov = document.getElementById('hubBannedOverlay');
    if (ov) {
      const ico = document.getElementById('hubBanIco');
      const ttl = document.getElementById('hubBanTitle');
      const dsc = document.getElementById('hubBanDesc');
      const rsn = document.getElementById('hubBanReasonBox');
      if (ico) ico.textContent = kind === 'delete' ? '🗑️' : '🚫';
      if (ttl) ttl.textContent = title || 'Compte banni';
      if (dsc) dsc.textContent = desc || '';
      if (rsn) {
        rsn.style.display = reasonText ? 'block' : 'none';
        rsn.textContent = reasonText;
      }
      ov.classList.add('open');
    }
    this.setAuthMsg(title + (reasonText ? (' — ' + reasonText) : ''), 'err');
    if (typeof NET !== 'undefined' && NET.showGlobalToast) {
      NET.showGlobalToast((kind === 'delete' ? '🗑️ ' : '🚫 ') + title + (reasonText ? (' : ' + reasonText) : ''), 'err');
    }
  },
  getPresenceEndpoint(sid = this._presenceId) {
    const base = this.getCloudUrl();
    if (!base || !sid) return '';
    return base + '/arcade_hub_v26/onlineUsers/' + encodeURIComponent(String(sid)) + '.json';
  },
  publishPresence(force = false) {
    if (!window.HUB_LOCK || !window.HUB_LOCK.isUnlocked()) return;
    if (!this.onlineUsers || typeof this.onlineUsers !== 'object') this.onlineUsers = {};
    const act = this.getActive();
    const name = (act && act.name) ? String(act.name).trim().slice(0, 18) : 'Invité';
    const isAdmin = !!(act && this.isAdmin(act)) || /louis/i.test(name);
    let badge = '';
    try { badge = String(localStorage.getItem('biliba_active_badge_v28') || '').slice(0, 24); } catch (_) {}
    const now = Date.now();
    const payload = {
      sid: this._presenceId,
      name,
      key: act ? act.key : null,
      isGuest: !act,
      isAdmin,
      badge,
      elo: act ? Math.round(act.elo || 920) : null,
      game: window.ACTIVE_GAME || 'hub',
      ver: GAME_VERSION,
      inRoom: (typeof NET !== 'undefined' && NET.role !== 'SOLO'),
      updatedAt: now
    };
    this.onlineUsers[this._presenceId] = payload;
    if (window.ARCADE_HUB && window.ARCADE_HUB.refreshOnlineUsersUI) window.ARCADE_HUB.refreshOnlineUsersUI();
    const ep = this.getPresenceEndpoint();
    if (ep && (force || !document.hidden)) {
      fetch(ep, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      }).catch(() => {});
    }
    if (!this._presenceTimer) {
      this._presenceTimer = setInterval(() => {
        if (!document.hidden && window.HUB_LOCK && window.HUB_LOCK.isUnlocked()) this.publishPresence(false);
      }, 12000);
    }
  },
  getInviteEndpoint(targetSid) {
    const base = this.getCloudUrl();
    if (!base || !targetSid) return '';
    return base + '/arcade_hub_v26/invites/' + encodeURIComponent(String(targetSid)) + '.json';
  },
  async sendInviteToOnlineUser(targetSid, roomCode, gameId = 'hub') {
    const ep = this.getInviteEndpoint(targetSid);
    if (!ep || !roomCode) return false;
    const act = this.getActive();
    const from = ((act && act.name) || (typeof game !== 'undefined' && game.playerName) || 'Un ami').trim().slice(0, 18) || 'Un ami';
    const payload = {
      id: Date.now() + '_' + Math.random().toString(36).slice(2, 7),
      from,
      fromSid: this._presenceId || '',
      roomCode: String(roomCode).trim(),
      game: String(gameId || window.ACTIVE_GAME || 'hub'),
      ts: Date.now()
    };
    try {
      const r = await fetch(ep, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      return !!r.ok;
    } catch (_) { return false; }
  },
  clearMyInvite() {
    const ep = this.getInviteEndpoint(this._presenceId);
    if (!ep) return;
    try { fetch(ep, { method: 'DELETE' }).catch(() => {}); } catch (_) {}
  },
  handleIncomingInvite(inv) {
    if (!inv || typeof inv !== 'object' || !inv.roomCode) return;
    if (inv.fromSid && inv.fromSid === this._presenceId) return;
    const age = Date.now() - Number(inv.ts || 0);
    if (age > 65000 || age < -10000) return;
    const iid = String(inv.id || (inv.roomCode + '_' + inv.ts));
    if (this._lastInviteId === iid) return;
    this._lastInviteId = iid;
    if (window.ARCADE_HUB && window.ARCADE_HUB.onIncomingInvite) {
      window.ARCADE_HUB.onIncomingInvite(inv);
    }
  },
  schedulePresence() {
    clearTimeout(this._presenceDebounce);
    this._presenceDebounce = setTimeout(() => this.publishPresence(true), 800);
  },
  removePresence(keepalive = false) {
    if (this._presenceTimer) { clearInterval(this._presenceTimer); this._presenceTimer = null; }
    clearTimeout(this._presenceDebounce);
    if (this.onlineUsers && this._presenceId) delete this.onlineUsers[this._presenceId];
    if (window.ARCADE_HUB && window.ARCADE_HUB.refreshOnlineUsersUI) window.ARCADE_HUB.refreshOnlineUsersUI();
    const ep = this.getPresenceEndpoint();
    if (!ep) return;
    try {
      fetch(ep, { method: 'DELETE', keepalive: !!keepalive }).catch(() => {});
    } catch (_) {}
  },
  _enforceLiveActiveKick(kind, accOrName, reason = '', by = 'un administrateur') {
    this.db.activeKey = null;
    this.impersonatorKey = null;
    this.publishPresence(true);
    this.saveDB();
    try { if (document.pointerLockElement) document.exitPointerLock(); } catch (_) {}
    try { if (typeof NET !== 'undefined' && NET.connected) NET.reset(); } catch (_) {}
    try { if (window.ARCADE_HUB && window.ARCADE_HUB.openHub) window.ARCADE_HUB.openHub(false); } catch (_) {}
    const nm = (accOrName && accOrName.name) ? accOrName.name : String(accOrName || 'Ton compte');
    if (kind === 'ban') {
      this.showBanAlert(
        'ban',
        'Compte banni',
        `Le compte "${nm}" a été banni en temps réel par ${by || 'un administrateur'}.`,
        reason ? ('Motif : ' + reason) : 'Accès suspendu.'
      );
    } else {
      this.showBanAlert(
        'delete',
        'Compte supprimé',
        `Le compte "${nm}" a été supprimé par ${by || 'un administrateur'}.`,
        ''
      );
    }
    this.renderAll();
    if (window.ARCADE_HUB) window.ARCADE_HUB.refreshAll();
  },
  startCloudStream() {
    const base = this.getCloudUrl();
    if (!base || typeof EventSource === 'undefined') return;
    if (this._cloudES && this._cloudESUrl === base) return;
    this.stopCloudStream();
    try {
      const es = new EventSource(base + '/arcade_hub_v26.json');
      this._cloudES = es;
      this._cloudESUrl = base;
      this._sseConnected = false;
      const handleEvent = (e) => {
        this._sseConnected = true;
        try {
          const msg = JSON.parse(e.data);
          if (!msg || typeof msg !== 'object') return;
          if (msg.path === '/' && msg.data && typeof msg.data === 'object') {
            this.mergeCloudPayload(msg.data);
            if (msg.data.invites && this._presenceId && msg.data.invites[this._presenceId]) {
              this.handleIncomingInvite(msg.data.invites[this._presenceId]);
            }
            this.saveDB();
            this.renderAll();
            if (window.ARCADE_HUB) window.ARCADE_HUB.refreshAll();
          } else if (msg.path === '/invites') {
            if (msg.data && typeof msg.data === 'object' && this._presenceId && msg.data[this._presenceId]) {
              this.handleIncomingInvite(msg.data[this._presenceId]);
            }
          } else if (msg.path && msg.path.startsWith('/invites/')) {
            const parts = msg.path.split('/').filter(Boolean);
            const targetSid = parts[1];
            if (targetSid && targetSid === this._presenceId && msg.data && typeof msg.data === 'object') {
              this.handleIncomingInvite(msg.data);
            }
          } else if (msg.path === '/publicRooms') {
            this.publicRooms = (msg.data && typeof msg.data === 'object') ? msg.data : {};
            if (window.ARCADE_HUB && window.ARCADE_HUB.refreshPublicRoomsUI) window.ARCADE_HUB.refreshPublicRoomsUI();
          } else if (msg.path && msg.path.startsWith('/publicRooms/')) {
            const parts = msg.path.split('/').filter(Boolean);
            const rCode = parts[1];
            if (rCode) {
              if (!this.publicRooms || typeof this.publicRooms !== 'object') this.publicRooms = {};
              if (parts.length === 2) {
                if (msg.data && typeof msg.data === 'object') this.publicRooms[rCode] = msg.data;
                else delete this.publicRooms[rCode];
              } else if (parts.length === 3 && this.publicRooms[rCode]) {
                this.publicRooms[rCode][parts[2]] = msg.data;
              }
              if (window.ARCADE_HUB && window.ARCADE_HUB.refreshPublicRoomsUI) window.ARCADE_HUB.refreshPublicRoomsUI();
            }
          } else if (msg.path === '/records') {
            this.globalRecords = (msg.data && typeof msg.data === 'object') ? msg.data : { tt: {}, bp: {} };
            if (window.ARCADE_HUB && window.ARCADE_HUB.refreshLeaderboardUI) window.ARCADE_HUB.refreshLeaderboardUI();
          } else if (msg.path && msg.path.startsWith('/records/')) {
            const parts = msg.path.split('/').filter(Boolean); // ['records', game, ...sub]
            if (!this.globalRecords || typeof this.globalRecords !== 'object') this.globalRecords = { tt: {}, bp: {} };
            if (parts.length === 2) {
              this.globalRecords[parts[1]] = (msg.data && typeof msg.data === 'object') ? msg.data : {};
            } else if (parts.length === 3) {
              if (!this.globalRecords[parts[1]] || typeof this.globalRecords[parts[1]] !== 'object') this.globalRecords[parts[1]] = {};
              if (msg.data === null) delete this.globalRecords[parts[1]][parts[2]];
              else this.globalRecords[parts[1]][parts[2]] = msg.data;
            } else if (parts.length === 4) {
              if (!this.globalRecords[parts[1]] || typeof this.globalRecords[parts[1]] !== 'object') this.globalRecords[parts[1]] = {};
              if (!this.globalRecords[parts[1]][parts[2]] || typeof this.globalRecords[parts[1]][parts[2]] !== 'object') this.globalRecords[parts[1]][parts[2]] = {};
              if (msg.data === null) delete this.globalRecords[parts[1]][parts[2]][parts[3]];
              else this.globalRecords[parts[1]][parts[2]][parts[3]] = msg.data;
            }
            if (window.ARCADE_HUB && window.ARCADE_HUB.refreshLeaderboardUI) window.ARCADE_HUB.refreshLeaderboardUI();
          } else if (msg.path === '/onlineUsers') {
            this.onlineUsers = (msg.data && typeof msg.data === 'object') ? msg.data : {};
            if (window.HUB_LOCK && window.HUB_LOCK.isUnlocked() && this._presenceId && !this.onlineUsers[this._presenceId]) {
              this.publishPresence(false);
            }
            if (window.ARCADE_HUB) {
              if (window.ARCADE_HUB.refreshOnlineUsersUI) window.ARCADE_HUB.refreshOnlineUsersUI();
              if (window.ARCADE_HUB.refreshAdminUI) window.ARCADE_HUB.refreshAdminUI();
            }
          } else if (msg.path && msg.path.startsWith('/onlineUsers/')) {
            const parts = msg.path.split('/').filter(Boolean);
            const sid = parts[1];
            if (sid) {
              if (!this.onlineUsers || typeof this.onlineUsers !== 'object') this.onlineUsers = {};
              if (parts.length === 2) {
                if (msg.data && typeof msg.data === 'object') {
                  this.onlineUsers[sid] = (e.type === 'patch' && this.onlineUsers[sid])
                    ? { ...this.onlineUsers[sid], ...msg.data }
                    : msg.data;
                } else {
                  delete this.onlineUsers[sid];
                }
              } else if (parts.length === 3 && this.onlineUsers[sid]) {
                this.onlineUsers[sid][parts[2]] = msg.data;
              }
              if (window.ARCADE_HUB) {
                if (window.ARCADE_HUB.refreshOnlineUsersUI) window.ARCADE_HUB.refreshOnlineUsersUI();
                if (window.ARCADE_HUB.refreshAdminUI) window.ARCADE_HUB.refreshAdminUI();
              }
            }
          } else {
            // Sub-path update (e.g. /accounts/xxx/banned or /policy) -> fetch fresh snapshot immediately!
            this.syncCloud(false);
          }
        } catch (_) {}
      };
      es.addEventListener('put', handleEvent);
      es.addEventListener('patch', handleEvent);
      es.addEventListener('open', () => { this._sseConnected = true; });
      es.onerror = () => { this._sseConnected = false; };
    } catch (_) {
      this._sseConnected = false;
    }
  },
  stopCloudStream() {
    if (this._cloudES) {
      try { this._cloudES.close(); } catch (_) {}
      this._cloudES = null;
      this._cloudESUrl = '';
      this._sseConnected = false;
    }
  },
  mergeCloudPayload(remote) {
    if (!remote || typeof remote !== 'object') return;
    this.ensureSchema();
    const prevActiveKey = this.db.activeKey;
    const prevAcc = prevActiveKey ? this.db.accounts[prevActiveKey] : null;
    const prevName = prevAcc ? prevAcc.name : prevActiveKey;
    const prevRole = prevAcc ? prevAcc.role : null;
    const wasImpersonating = !!this.impersonatorKey;

    const remEpoch = Number(remote.resetEpoch) || 0;
    if (remEpoch > (Number(this.db.resetEpoch) || 0)) {
      this.db.resetEpoch = remEpoch;
      this.db.activeKey = null;
      this.impersonatorKey = null;
      this.db.accounts = {};
      this.db.leaderboard = {};
      this.db.deletedKeys = {};
      this.db.nextId = 1;
    }
    // 1. Merge deletion tombstones first so deleted accounts never resurrect!
    const remDel = (remote.deletedKeys && typeof remote.deletedKeys === 'object') ? remote.deletedKeys : {};
    for (const [dk, dAt] of Object.entries(remDel)) {
      const ts = Number(dAt) || 0;
      if (!this.db.deletedKeys[dk] || ts > this.db.deletedKeys[dk]) {
        this.db.deletedKeys[dk] = ts;
      }
    }
    let activeWasDeleted = false;
    for (const [dk, dAt] of Object.entries(this.db.deletedKeys)) {
      const la = this.db.accounts[dk];
      if (la && la.id !== 1 && (la.createdAt || 0) <= dAt) {
        if (prevActiveKey === dk && !wasImpersonating) activeWasDeleted = true;
        if (this.db.activeKey === dk) this.db.activeKey = null;
        delete this.db.accounts[dk];
        delete this.db.leaderboard[dk];
      }
    }
    // 2. Merge remote accounts
    const remAccs = (remote.accounts && typeof remote.accounts === 'object') ? remote.accounts : {};
    for (const [k, ra] of Object.entries(remAccs)) {
      if (!ra || !ra.key || !ra.name) continue;
      const delAt = this.db.deletedKeys[k] || 0;
      if (ra.id !== 1 && delAt > (ra.createdAt || 0)) continue;
      const la = this.db.accounts[k];
      if (!la) {
        this.db.accounts[k] = { ...ra, source: 'CLOUD' };
      } else {
        const rUpd = ra.updatedAt || ra.lastLoginAt || ra.createdAt || 0;
        const lUpd = la.updatedAt || la.lastLoginAt || la.createdAt || 0;
        if (rUpd >= lUpd) {
          this.db.accounts[k] = { ...la, ...ra, settings: la.settings || ra.settings };
        }
      }
    }
    if (typeof remote.nextId === 'number' && remote.nextId > this.db.nextId) {
      this.db.nextId = remote.nextId;
    }
    if (remote.policy && typeof remote.policy === 'object') {
      this.applyRemotePolicy(remote.policy);
    }
    if ('publicRooms' in remote) {
      this.publicRooms = (remote.publicRooms && typeof remote.publicRooms === 'object') ? remote.publicRooms : {};
    }
    if ('onlineUsers' in remote) {
      const prevMine = (this.onlineUsers && this._presenceId && this.onlineUsers[this._presenceId]) ? this.onlineUsers[this._presenceId] : null;
      this.onlineUsers = (remote.onlineUsers && typeof remote.onlineUsers === 'object') ? { ...remote.onlineUsers } : {};
      if (prevMine && !this.onlineUsers[this._presenceId] && window.HUB_LOCK && window.HUB_LOCK.isUnlocked()) {
        this.onlineUsers[this._presenceId] = prevMine;
      }
    }
    if ('records' in remote && remote.records && typeof remote.records === 'object') {
      this.globalRecords = remote.records;
    }
    this.ensureSchema();

    // 3. INSTANT LIVE ENFORCEMENT on currently logged-in user (ZERO reload needed!)
    if (prevActiveKey && !wasImpersonating) {
      const nowAcc = this.db.accounts[prevActiveKey];
      if (nowAcc && nowAcc.banned) {
        this._enforceLiveActiveKick('ban', nowAcc, nowAcc.banReason || '', nowAcc.bannedBy || 'un administrateur');
      } else if (activeWasDeleted || (!nowAcc && this.db.deletedKeys[prevActiveKey])) {
        this._enforceLiveActiveKick('delete', prevName, '', 'un administrateur');
      } else if (nowAcc && prevRole && nowAcc.role !== prevRole) {
        if (typeof NET !== 'undefined' && NET.showGlobalToast) {
          NET.showGlobalToast(nowAcc.role === 'admin' ? '👑 Vous avez reçu le rôle Administrateur !' : '👤 Votre rôle a été mis à jour.', 'ok');
        }
      }
    } else if (!this.db.activeKey && this.getPolicy().requireAccountToPlay && window.ACTIVE_GAME && window.ACTIVE_GAME !== 'hub') {
      if (window.ARCADE_HUB && window.ARCADE_HUB.openHub) window.ARCADE_HUB.openHub(false);
    }
  },

  loadDB() {
    try {
      const raw = localStorage.getItem(ACCOUNTS_DB_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        this.db = {
          nextId: parsed.nextId || 1,
          resetEpoch: Number(parsed.resetEpoch) || 0,
          activeKey: parsed.activeKey || null,
          accounts: parsed.accounts || {},
          leaderboard: parsed.leaderboard || {},
          deletedKeys: parsed.deletedKeys || {},
          cloudUrl: parsed.cloudUrl || ''
        };
      }
    } catch (_) {}
    this.ensureSchema();
    const act = this.getActive();
    if (act) {
      applySettingsObj(act.settings, false);
      game.playerName = act.name;
      const ni = document.getElementById('nickInput');
      if (ni) ni.value = act.name;
    }
    this.renderAll();
    if (this.getCloudUrl()) {
      this.syncCloud(false);
      this.startCloudStream();
      if (!this._cloudPollTimer) {
        this._cloudPollTimer = setInterval(() => {
          if (this.getCloudUrl() && !document.hidden && !this._sseConnected) this.syncCloud(false);
        }, 3000);
      }
      if (!this._pubPruneTimer) {
        this._pubPruneTimer = setInterval(() => {
          if (window.ARCADE_HUB && window.ARCADE_HUB.refreshPublicRoomsUI) window.ARCADE_HUB.refreshPublicRoomsUI();
          if (window.ARCADE_HUB && window.ARCADE_HUB.refreshOnlineUsersUI) window.ARCADE_HUB.refreshOnlineUsersUI();
        }, 10000);
      }
    }
  },

  saveDB(isMatchEnd = false) {
    try { localStorage.setItem(ACCOUNTS_DB_KEY, JSON.stringify(this.db)); } catch (_) {}
    if (typeof PROFILE_AUTO_SYNC !== 'undefined') PROFILE_AUTO_SYNC.scheduleWrite(isMatchEnd);
  },

  getActive() {
    return (this.db.activeKey && this.db.accounts[this.db.activeKey]) || null;
  },

  normKey(name) {
    return (name || '').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');
  },

  makePublicCard(acc) {
    if (!acc) return null;
    const st = acc.stats || {};
    return {
      id: acc.id || 0,
      key: acc.key, name: acc.name,
      role: acc.id === 1 ? 'admin' : (acc.role || 'player'),
      banned: !!acc.banned,
      banReason: acc.banReason || '',
      elo: Math.round(acc.elo || 920),
      fgCrowns: acc.fgCrowns || 0,
      fgQuals: acc.fgQuals || 0,
      createdAt: acc.createdAt || Date.now(),
      kills: st.kills || 0, deaths: st.deaths || 0, hs: st.hs || 0, wb: st.wb || 0,
      mvps: st.mvps || 0, wins: st.wins || 0, matches: st.matches || 0,
      plants: st.plants || 0, defuses: st.defuses || 0, updatedAt: Date.now()
    };
  },

  getPublicProfile() {
    const act = this.getActive();
    if (act) return this.makePublicCard(act);
    const nm = (game.playerName || 'Vous').trim() || 'Vous';
    return { id: 0, key: 'guest_' + this.normKey(nm), name: nm, role: 'player', banned: false, elo: 920, kills: 0, deaths: 0, hs: 0, wb: 0, mvps: 0, wins: 0, matches: 0, isGuest: true };
  },

  upsertLeaderboard(pub, source = 'LOCAL') {
    if (!pub || !pub.key || pub.isGuest) return;
    const existing = this.db.leaderboard[pub.key];
    if (existing && existing.source === 'LOCAL' && source === 'P2P') return;
    this.db.leaderboard[pub.key] = { ...pub, source };
    this.saveDB();
    this.renderLeaderboard();
  },

  upsertRemoteAccount(pub, peerCid = null) {
    if (!pub || !pub.key || pub.isGuest) return null;
    if (peerCid) this.onlinePeers.set(pub.key, peerCid);
    const ex = this.db.accounts[pub.key];
    if (ex) {
      // Preserve local admin-controlled ban/role/id while updating live stats
      ex.name = pub.name || ex.name;
      ex.elo = typeof pub.elo === 'number' ? pub.elo : ex.elo;
      ex.fgCrowns = Math.max(ex.fgCrowns || 0, pub.fgCrowns || 0);
      ex.fgQuals = Math.max(ex.fgQuals || 0, pub.fgQuals || 0);
      ex.lastLoginAt = Date.now();
      if (pub.role === 'admin' && ex.source === 'P2P') ex.role = 'admin';
      if (ex.stats) {
        ex.stats.kills = Math.max(ex.stats.kills || 0, pub.kills || 0);
        ex.stats.deaths = Math.max(ex.stats.deaths || 0, pub.deaths || 0);
        ex.stats.wins = Math.max(ex.stats.wins || 0, pub.wins || 0);
        ex.stats.matches = Math.max(ex.stats.matches || 0, pub.matches || 0);
      }
      this.saveDB();
      if (window.ARCADE_HUB && window.ARCADE_HUB.refreshAdminUI) window.ARCADE_HUB.refreshAdminUI();
      return ex;
    }
    // New remote player discovered in the P2P room -> register in Admin's account list!
    const newId = this.db.nextId++;
    const rec = {
      id: newId,
      key: pub.key,
      name: pub.name || pub.key,
      role: newId === 1 ? 'admin' : (pub.role === 'admin' ? 'admin' : 'player'),
      pwdSalt: '',
      pwdHash: '',
      banned: false,
      banReason: '',
      bannedAt: 0,
      bannedBy: '',
      elo: Math.round(pub.elo || 920),
      fgCrowns: pub.fgCrowns || 0,
      fgQuals: pub.fgQuals || 0,
      createdAt: pub.createdAt || Date.now(),
      lastLoginAt: Date.now(),
      updatedAt: Date.now(),
      source: 'P2P',
      stats: {
        kills: pub.kills || 0, deaths: pub.deaths || 0, hs: pub.hs || 0, wb: pub.wb || 0,
        mvps: pub.mvps || 0, wins: pub.wins || 0, matches: pub.matches || 0,
        plants: pub.plants || 0, defuses: pub.defuses || 0
      },
      history: [],
      settings: { name: pub.name || pub.key }
    };
    this.db.accounts[pub.key] = rec;
    this.ensureSchema();
    this.saveDB();
    if (window.ARCADE_HUB && window.ARCADE_HUB.refreshAdminUI) window.ARCADE_HUB.refreshAdminUI();
    return rec;
  },

  setAuthMsg(text, cls = '') {
    const el = document.getElementById('authStatus');
    if (el) {
      el.style.display = text ? 'block' : 'none';
      el.textContent = text;
      el.className = 'p2p-status' + (cls ? ' ' + cls : '');
    }
    const hel = document.getElementById('hubAcctStatus');
    if (hel) {
      hel.style.display = text ? 'block' : 'none';
      hel.textContent = text;
      hel.className = 'hub-status-msg' + (cls ? ' ' + cls : '');
    }
  },

  createAccount(rawName, rawPwd, rawPwdConfirm) {
    this.ensureSchema();
    const pol = this.getPolicy();
    if (!pol.allowRegistration && !this.isSessionAdmin()) {
      this.setAuthMsg('🚫 Les inscriptions sont actuellement désactivées par un administrateur.', 'err');
      return false;
    }
    const name = (rawName || '').trim().slice(0, 16);
    const key = this.normKey(name);
    const pwd = String(rawPwd || '');
    if (key.length < 2) { this.setAuthMsg('❌ Pseudo invalide (min. 2 lettres ou chiffres, sans email).', 'err'); return false; }
    if (pwd.length < 4) { this.setAuthMsg('❌ Choisis un mot de passe d\'au moins 4 caractères.', 'err'); return false; }
    if (rawPwdConfirm !== undefined && pwd !== String(rawPwdConfirm)) {
      this.setAuthMsg('❌ Les deux mots de passe ne correspondent pas.', 'err');
      return false;
    }
    if (this.db.accounts[key]) {
      this.setAuthMsg(`❌ Le pseudo "${name}" est déjà pris ! Utilise l'onglet Connexion.`, 'err');
      return false;
    }

    const assignedId = this.db.nextId++;
    const isFirst = (assignedId === 1);
    const salt = this._randHex(16);
    const pwdHash = this._hashPwd(pwd, salt);

    game.playerName = name;
    const ni = document.getElementById('nickInput'); if (ni) ni.value = name;
    const acc = {
      id: assignedId,
      key,
      name,
      role: isFirst ? 'admin' : 'player',
      pwdSalt: salt,
      pwdHash,
      banned: false,
      banReason: '',
      bannedAt: 0,
      bannedBy: '',
      elo: 920,
      fgCrowns: 0,
      fgQuals: 0,
      createdAt: Date.now(),
      lastLoginAt: Date.now(),
      updatedAt: Date.now(),
      source: 'LOCAL',
      stats: { kills: 0, deaths: 0, hs: 0, wb: 0, mvps: 0, wins: 0, matches: 0, plants: 0, defuses: 0 },
      history: [],
      settings: collectCurrentSettings(),
    };
    this.impersonatorKey = null;
    this.db.accounts[key] = acc;
    this.db.activeKey = key;
    this.upsertLeaderboard(this.makePublicCard(acc), 'LOCAL');
    this.saveDB();
    const pi = document.getElementById('authPinInput'); if (pi) pi.value = '';
    this.setAuthMsg(
      isFirst
        ? `👑 Compte Fondateur "${name}" créé ! Tu es Administrateur avec la Couronne.`
        : `✅ Compte "${name}" créé et connecté !`,
      'ok'
    );
    this.renderAll();
    this.publishPresence(true);
    if (typeof NET !== 'undefined' && NET.connected) NET.syncMyProfile();
    if (this.getCloudUrl()) this.syncCloud(true);
    return true;
  },

  login(rawName, rawPwd) {
    this.ensureSchema();
    const name = (rawName || '').trim().slice(0, 16);
    const key = this.normKey(name);
    const acc = this.db.accounts[key];
    if (!acc) { this.setAuthMsg(`❌ Compte "${name}" introuvable. Crée-le dans l'onglet « Créer un compte » !`, 'err'); return false; }
    if (acc.banned) {
      this.setAuthMsg(`🚫 Compte banni par ${acc.bannedBy || 'un Administrateur'}${acc.banReason ? ' : ' + acc.banReason : ''}.`, 'err');
      return false;
    }
    if (!this.verifyAccPwd(acc, rawPwd)) {
      this.setAuthMsg('❌ Mot de passe incorrect !', 'err');
      return false;
    }

    this.impersonatorKey = null;
    this.db.activeKey = key;
    acc.lastLoginAt = Date.now();
    applySettingsObj(acc.settings, true);
    game.playerName = acc.name;
    const ni = document.getElementById('nickInput'); if (ni) ni.value = acc.name;
    syncSettingsUI();
    this.upsertLeaderboard(this.makePublicCard(acc), 'LOCAL');
    this.saveDB();
    const pi = document.getElementById('authPinInput'); if (pi) pi.value = '';
    this.setAuthMsg(this.isAdmin(acc) ? `👑 Connecté en tant qu'Administrateur (${acc.name}) !` : `✅ Connecté : ${acc.name}`, 'ok');
    this.renderAll();
    this.publishPresence(true);
    if (typeof NET !== 'undefined' && NET.connected) NET.syncMyProfile();
    if (this.getCloudUrl()) this.syncCloud(true);
    return true;
  },

  logout() {
    this.impersonatorKey = null;
    this.db.activeKey = null;
    game.playerName = 'Invité';
    const ni = document.getElementById('nickInput'); if (ni) ni.value = 'Invité';
    const hni = document.getElementById('hubNickInput'); if (hni) hni.value = 'Invité';
    this.saveDB();
    this.setAuthMsg('Déconnecté. Vous jouez en mode Invité.', '');
    this.renderAll();
    this.publishPresence(true);
  },

  changeOwnPassword(currPwd, newPwd) {
    const act = this.getActive();
    if (!act) return { ok: false, msg: '❌ Aucun compte connecté.' };
    if (!this.impersonatorKey && !this.verifyAccPwd(act, currPwd)) {
      return { ok: false, msg: '❌ Mot de passe actuel incorrect.' };
    }
    if (String(newPwd || '').length < 4) {
      return { ok: false, msg: '❌ Le nouveau mot de passe doit faire au moins 4 caractères.' };
    }
    act.pwdSalt = this._randHex(16);
    act.pwdHash = this._hashPwd(newPwd, act.pwdSalt);
    delete act.pinHash;
    act.updatedAt = Date.now();
    this.saveDB();
    if (this.getCloudUrl()) this.syncCloud(true);
    return { ok: true, msg: '✅ Mot de passe de ton compte mis à jour !' };
  },

  // --- ADMIN CONTROLS (ID #1 Founder & Promoted Admins ONLY) ---
  _broadcastAdminAction(ev) {
    if (typeof NET === 'undefined' || !NET.connected) return;
    const actor = this.getImpersonator() || this.getActive();
    const payload = {
      type: 'ADMIN_ACTION',
      ...ev,
      by: actor ? actor.name : 'Admin',
      fromId: actor ? actor.id : 1,
      fromRole: 'admin'
    };
    if (NET.role === 'HOST') NET.broadcastEvent(payload);
    else if (NET.role === 'CLIENT') NET.sendEvent(payload);
  },

  adminListAccounts() {
    if (!this.isSessionAdmin()) return [];
    this.ensureSchema();
    const onlineKeys = new Set();
    if (this.onlineUsers && typeof this.onlineUsers === 'object') {
      const now = Date.now();
      for (const u of Object.values(this.onlineUsers)) {
        if (u && u.key && (now - (Number(u.updatedAt) || 0)) <= 35000) onlineKeys.add(u.key);
      }
    }
    if (typeof NET !== 'undefined' && NET.connected) {
      const act = this.getActive();
      if (act) onlineKeys.add(act.key);
      if (NET.role === 'HOST' && NET.peers) {
        for (const p of NET.peers.values()) {
          if (p.profile && p.profile.key) onlineKeys.add(p.profile.key);
        }
      } else if (NET.role === 'CLIENT' && Array.isArray(NET.clientLobbyPlayers)) {
        for (const lp of NET.clientLobbyPlayers) {
          const k = this.normKey(lp.name);
          if (k) onlineKeys.add(k);
        }
      }
    }
    return Object.values(this.db.accounts)
      .sort((a, b) => (a.id || 999999) - (b.id || 999999))
      .map(a => ({
        id: a.id,
        key: a.key,
        name: a.name,
        role: a.id === 1 ? 'admin' : (a.role || 'player'),
        isFounder: a.id === 1,
        isAdmin: this.isAdmin(a),
        banned: !!a.banned,
        banReason: a.banReason || '',
        bannedBy: a.bannedBy || '',
        elo: Math.round(a.elo || 920),
        rank: getRankInfo(a.elo || 920),
        stats: { ...(a.stats || {}) },
        fgCrowns: a.fgCrowns || 0,
        fgQuals: a.fgQuals || 0,
        createdAt: a.createdAt || 0,
        lastLoginAt: a.lastLoginAt || 0,
        source: a.source || 'LOCAL',
        isOnline: onlineKeys.has(a.key),
        isActive: this.db.activeKey === a.key
      }));
  },

  adminAccessAccount(targetKey) {
    if (!this.isSessionAdmin()) return { ok: false, msg: '⛔ Réservé aux Administrateurs.' };
    const target = this.db.accounts[targetKey];
    if (!target) return { ok: false, msg: '❌ Compte introuvable.' };
    if (!this.impersonatorKey) {
      const cur = this.getActive();
      if (cur && cur.key !== targetKey) this.impersonatorKey = cur.key;
    } else if (this.impersonatorKey === targetKey) {
      this.impersonatorKey = null;
    }
    this.db.activeKey = target.key;
    applySettingsObj(target.settings, true);
    game.playerName = target.name;
    const ni = document.getElementById('nickInput'); if (ni) ni.value = target.name;
    syncSettingsUI();
    this.saveDB();
    this.renderAll();
    this.publishPresence(true);
    if (typeof NET !== 'undefined' && NET.connected) NET.syncMyProfile();
    return { ok: true, msg: `🕵️ Accès Admin ouvert sur le compte "${target.name}".` };
  },

  adminStopImpersonate() {
    if (!this.impersonatorKey) return false;
    const orig = this.db.accounts[this.impersonatorKey];
    this.impersonatorKey = null;
    if (orig) {
      this.db.activeKey = orig.key;
      applySettingsObj(orig.settings, true);
      game.playerName = orig.name;
      const ni = document.getElementById('nickInput'); if (ni) ni.value = orig.name;
      syncSettingsUI();
    }
    this.saveDB();
    this.renderAll();
    this.publishPresence(true);
    if (typeof NET !== 'undefined' && NET.connected) NET.syncMyProfile();
    return true;
  },

  adminSetRole(targetKey, newRole) {
    if (!this.isSessionAdmin()) return { ok: false, msg: '⛔ Réservé aux Administrateurs.' };
    const target = this.db.accounts[targetKey];
    if (!target) return { ok: false, msg: '❌ Compte introuvable.' };
    if (target.id === 1 && newRole !== 'admin') {
      return { ok: false, msg: '👑 Impossible de retirer le rôle Admin au Fondateur !' };
    }
    target.role = (newRole === 'admin') ? 'admin' : 'player';
    target.updatedAt = Date.now();
    this.upsertLeaderboard(this.makePublicCard(target), target.source || 'LOCAL');
    this.saveDB();
    this._broadcastAdminAction({ action: 'SET_ROLE', targetKey: target.key, role: target.role });
    if (this.getCloudUrl()) this.syncCloud(true);
    this.renderAll();
    return { ok: true, msg: target.role === 'admin' ? `👑 ${target.name} est maintenant Administrateur !` : `👤 ${target.name} est repassé Joueur.` };
  },

  adminSetBan(targetKey, banned, reason = '') {
    if (!this.isSessionAdmin()) return { ok: false, msg: '⛔ Réservé aux Administrateurs.' };
    const target = this.db.accounts[targetKey];
    if (!target) return { ok: false, msg: '❌ Compte introuvable.' };
    if (target.id === 1) {
      return { ok: false, msg: '👑 Impossible de bannir le Fondateur !' };
    }
    const actor = this.getImpersonator() || this.getActive();
    target.banned = !!banned;
    target.banReason = banned ? String(reason || 'Décision Administrateur').slice(0, 120) : '';
    target.bannedAt = banned ? Date.now() : 0;
    target.bannedBy = banned ? (actor ? actor.name : 'Admin') : '';
    target.updatedAt = Date.now();
    if (banned && this.db.activeKey === target.key && !this.impersonatorKey) {
      this.db.activeKey = null;
    }
    this.saveDB();
    this._broadcastAdminAction({ action: banned ? 'BAN' : 'UNBAN', targetKey: target.key, reason: target.banReason });
    if (banned && typeof NET !== 'undefined' && NET.role === 'HOST' && NET.peers) {
      for (const [cid, p] of NET.peers.entries()) {
        if (p.profile && p.profile.key === target.key) {
          setTimeout(() => { try { p.dc && p.dc.close(); p.pc && p.pc.close(); } catch (_) {} }, 250);
        }
      }
    }
    if (this.getCloudUrl()) this.syncCloud(true);
    this.renderAll();
    return { ok: true, msg: banned ? `🚫 Compte "${target.name}" banni.` : `✅ Compte "${target.name}" débanni.` };
  },

  adminDeleteAccount(targetKey) {
    if (!this.isSessionAdmin()) return { ok: false, msg: '⛔ Réservé aux Administrateurs.' };
    const target = this.db.accounts[targetKey];
    if (!target) return { ok: false, msg: '❌ Compte introuvable.' };
    if (target.id === 1) {
      return { ok: false, msg: '👑 Impossible de supprimer le Fondateur !' };
    }
    const nm = target.name;
    if (this.db.activeKey === targetKey) {
      if (this.impersonatorKey) this.adminStopImpersonate();
      else this.db.activeKey = null;
    }
    delete this.db.accounts[targetKey];
    delete this.db.leaderboard[targetKey];
    if (!this.db.deletedKeys) this.db.deletedKeys = {};
    this.db.deletedKeys[targetKey] = Date.now();
    this.saveDB();
    this._broadcastAdminAction({ action: 'DELETE', targetKey });
    if (typeof NET !== 'undefined' && NET.role === 'HOST' && NET.peers) {
      for (const [cid, p] of NET.peers.entries()) {
        if (p.profile && p.profile.key === targetKey) {
          setTimeout(() => { try { p.dc && p.dc.close(); p.pc && p.pc.close(); } catch (_) {} }, 250);
        }
      }
    }
    if (this.getCloudUrl()) this.syncCloud(true);
    this.renderAll();
    return { ok: true, msg: `🗑️ Compte "${nm}" supprimé définitivement.` };
  },

  adminUpdateAccount(targetKey, patch = {}) {
    if (!this.isSessionAdmin()) return { ok: false, msg: '⛔ Réservé aux Administrateurs.' };
    const target = this.db.accounts[targetKey];
    if (!target) return { ok: false, msg: '❌ Compte introuvable.' };
    if (typeof patch.elo === 'number' && isFinite(patch.elo)) {
      target.elo = Math.max(500, Math.min(5000, Math.round(patch.elo)));
    }
    if (typeof patch.fgCrowns === 'number' && isFinite(patch.fgCrowns)) {
      target.fgCrowns = Math.max(0, Math.round(patch.fgCrowns));
    }
    if (patch.newPwd && String(patch.newPwd).length >= 4) {
      target.pwdSalt = this._randHex(16);
      target.pwdHash = this._hashPwd(String(patch.newPwd), target.pwdSalt);
      delete target.pinHash;
      this._broadcastAdminAction({ action: 'RESET_PWD', targetKey: target.key, pwdSalt: target.pwdSalt, pwdHash: target.pwdHash });
    }
    target.updatedAt = Date.now();
    this.upsertLeaderboard(this.makePublicCard(target), target.source || 'LOCAL');
    this.saveDB();
    this._broadcastAdminAction({ action: 'EDIT_STATS', targetKey: target.key, elo: target.elo, fgCrowns: target.fgCrowns });
    if (this.getCloudUrl()) this.syncCloud(true);
    this.renderAll();
    return { ok: true, msg: `✅ Modifications enregistrées sur "${target.name}".` };
  },

  applyRemoteAdminAction(ev, isHostRelaying = false) {
    if (!ev || !ev.action) return;
    if (ev.fromRole !== 'admin' && ev.fromId !== 1) return;
    if (ev.action === 'POLICY_SYNC' && ev.policy) {
      this.applyRemotePolicy(ev.policy);
      return;
    }
    if (!ev.targetKey) return;
    const acc = this.db.accounts[ev.targetKey];
    if (acc && acc.id === 1 && (ev.action === 'BAN' || ev.action === 'DELETE' || (ev.action === 'SET_ROLE' && ev.role !== 'admin'))) {
      return; // Founder ID #1 is always immune
    }
    const isMyActive = (this.db.activeKey === ev.targetKey);
    if (ev.action === 'BAN') {
      if (acc) {
        acc.banned = true;
        acc.banReason = ev.reason || 'Banni par un Administrateur';
        acc.bannedBy = ev.by || 'Admin';
        acc.bannedAt = Date.now();
      }
      if (isMyActive) {
        this._enforceLiveActiveKick('ban', acc || ev.targetKey, ev.reason || '', ev.by || 'un administrateur');
      } else {
        this.saveDB();
      }
    } else if (ev.action === 'UNBAN') {
      if (acc) { acc.banned = false; acc.banReason = ''; this.saveDB(); }
    } else if (ev.action === 'DELETE') {
      if (acc) delete this.db.accounts[ev.targetKey];
      delete this.db.leaderboard[ev.targetKey];
      if (isMyActive) {
        this._enforceLiveActiveKick('delete', acc || ev.targetKey, '', ev.by || 'un administrateur');
      }
      this.saveDB();
    } else if (ev.action === 'SET_ROLE') {
      if (acc) {
        acc.role = (ev.role === 'admin') ? 'admin' : 'player';
        this.saveDB();
        if (isMyActive && typeof NET !== 'undefined' && NET.showGlobalToast) {
          NET.showGlobalToast(acc.role === 'admin' ? `👑 ${ev.by || 'Admin'} t'a promu Administrateur !` : `👤 Rôle mis à jour : Joueur`, 'ok');
        }
      }
    } else if (ev.action === 'RESET_PWD') {
      if (acc && ev.pwdSalt && ev.pwdHash) {
        acc.pwdSalt = ev.pwdSalt;
        acc.pwdHash = ev.pwdHash;
        delete acc.pinHash;
        this.saveDB();
      }
    } else if (ev.action === 'EDIT_STATS') {
      if (acc) {
        if (typeof ev.elo === 'number') acc.elo = ev.elo;
        if (typeof ev.fgCrowns === 'number') acc.fgCrowns = ev.fgCrowns;
        this.saveDB();
      }
    }
    this.renderAll();
    if (window.ARCADE_HUB) window.ARCADE_HUB.refreshAll();
  },

  exportFullDB() {
    if (!this.isSessionAdmin()) return null;
    this.ensureSchema();
    return JSON.stringify({ v: 26, type: 'ARCADE_FULL_DB', exportedAt: Date.now(), nextId: this.db.nextId, accounts: this.db.accounts }, null, 2);
  },
  importFullDB(raw) {
    if (!this.isSessionAdmin()) return { ok: false, msg: '⛔ Réservé aux Administrateurs.' };
    try {
      const parsed = JSON.parse(String(raw || ''));
      if (!parsed || !parsed.accounts || typeof parsed.accounts !== 'object') throw new Error('JSON invalide');
      this.mergeCloudPayload(parsed);
      this.saveDB();
      this.renderAll();
      return { ok: true, msg: `✅ Base importée (${Object.keys(this.db.accounts).length} comptes).`, count: Object.keys(this.db.accounts).length };
    } catch (e) {
      return { ok: false, msg: '❌ Erreur import base : ' + e.message };
    }
  },

  syncSettingsToActive() {
    const act = this.getActive();
    if (!act) return;
    act.settings = collectCurrentSettings();
    act.settings.name = act.name;
    this.saveDB();
  },

  recordMatch(won, scoreLabel) {
    if (won && typeof META_PROG !== 'undefined') META_PROG.unlock('champion');
    const act = this.getActive();
    if (!act) return;
    const ms = game.matchStats || { kills: 0, deaths: 0, hs: 0, wb: 0, mvps: 0, plants: 0, defuses: 0 };
    const st = act.stats;
    const oldRank = getRankInfo(act.elo);

    st.kills   += ms.kills;
    st.deaths  += ms.deaths;
    st.hs      += ms.hs;
    st.wb      += ms.wb;
    st.mvps    += ms.mvps;
    st.plants  += ms.plants;
    st.defuses += ms.defuses;
    st.matches += 1;
    if (won) st.wins += 1;

    // Authentic ELO Delta (win/loss + K/D + MVPs + difficulty / P2P bonus!)
    const diffMult = (NET.role !== 'SOLO' && NET.connected) ? 1.25 : ({ easy: 0.75, normal: 1.0, hard: 1.2, expert: 1.4 }[game.difficulty] || 1.0);
    const kd = ms.kills / Math.max(1, ms.deaths);
    let delta = won
      ? Math.round((22 + clamp(kd * 4, 0, 12) + ms.mvps * 2) * diffMult)
      : Math.round((-18 + clamp(kd * 3, 0, 8) + ms.mvps * 1.5) / Math.max(0.85, diffMult));
    if (won && delta < 10) delta = 10;
    if (!won && delta > -4) delta = -4;

    act.elo = Math.max(500, Math.round(act.elo + delta));
    const newRank = getRankInfo(act.elo);

    act.history.unshift({
      map: game.mapId, mode: MODE_LABELS[game.gameMode] || game.gameMode,
      won, score: scoreLabel, k: ms.kills, d: ms.deaths, delta, at: Date.now()
    });
    if (act.history.length > 8) act.history.length = 8;

    act.updatedAt = Date.now();
    this.upsertLeaderboard(this.makePublicCard(act), 'LOCAL');
    this.saveDB(true);
    this.renderAll();
    if (this.getCloudUrl()) this.syncCloud(true);

    // Show crisp ELO / Rank-Up Toast!
    const toast = document.getElementById('eloToast');
    if (toast) {
      const sign = delta >= 0 ? `+${delta}` : `${delta}`;
      const rankMsg = newRank.idx > oldRank.idx
        ? ` • ⬆ RANG UP : ${newRank.name.toUpperCase()} !`
        : (newRank.idx < oldRank.idx ? ` • ⬇ ${newRank.name}` : ` • ${newRank.name} (${act.elo} ELO)`);
      toast.innerHTML = `<span style="color:${delta >= 0 ? '#84e67e' : '#ff7a7a'};">${sign} ELO</span>${rankMsg}`;
      toast.classList.add('open');
      game.eloToastTimer = 6.0;
    }
    if (newRank.idx > oldRank.idx) SFX.playLevelUp();
    if (typeof NET !== 'undefined' && NET.connected) NET.syncMyProfile();
  },

  syncLocalGameRecordsToAccount(pushGlobal = true) {
    const act = this.getActive();
    const holderName = (act && act.name) || (game && game.playerName) || 'Joueur';
    const holderAdmin = !!(act && this.isAdmin(act)) || /louis/i.test(holderName);
    const holderKey = act ? act.key : null;
    let accountDirty = false;
    const base = this.getCloudUrl();
    if (!this.globalRecords || typeof this.globalRecords !== 'object') this.globalRecords = { tt: {}, bp: {} };
    if (!this.globalRecords.tt || typeof this.globalRecords.tt !== 'object') this.globalRecords.tt = {};
    if (!this.globalRecords.bp || typeof this.globalRecords.bp !== 'object') this.globalRecords.bp = {};
    if (!this.globalRecords.pc || typeof this.globalRecords.pc !== 'object') this.globalRecords.pc = {};

    // 0. Panique en Cuisine : meilleur score + étoiles par cuisine
    try {
      const pcs = JSON.parse(localStorage.getItem('paniquecuisine_save') || '{}');
      const best = (pcs && pcs.best && typeof pcs.best === 'object') ? pcs.best : {};
      const stars = (pcs && pcs.stars && typeof pcs.stars === 'object') ? pcs.stars : {};
      for (const kid of Object.keys(best)) {
        if (!/^[a-z0-9_-]{2,24}$/.test(kid)) continue;
        const sc = Math.max(0, Math.min(99999, Math.round(+best[kid] || 0)));
        const st = Math.max(0, Math.min(3, Math.round(+stars[kid] || 0)));
        if (sc <= 0) continue;
        if (act) {
          if (!act.pcRecords || typeof act.pcRecords !== 'object') act.pcRecords = {};
          const cur = act.pcRecords[kid];
          if (!cur || typeof cur.score !== 'number' || sc > cur.score || st > (cur.stars || 0)) {
            act.pcRecords[kid] = { score: Math.max(sc, cur && cur.score || 0), stars: Math.max(st, cur && cur.stars || 0), at: Date.now() };
            accountDirty = true;
          }
        }
        if (pushGlobal && base) {
          const curG = this.globalRecords.pc[kid];
          if (!curG || typeof curG.score !== 'number' || sc > curG.score) {
            const entry = { score: sc, stars: st, holder: holderName, holderKey, holderAdmin, at: Date.now() };
            this.globalRecords.pc[kid] = entry;
            fetch(base + '/arcade_hub_v26/records/pc/' + encodeURIComponent(kid) + '.json', {
              method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(entry)
            }).catch(() => {});
          }
        }
      }
    } catch (_) {}

    // 1. Turbo Tacot 3D per-circuit records
    try {
      const rec = JSON.parse(localStorage.getItem('turbo-tacot-records') || '{}');
      if (rec && typeof rec === 'object') {
        for (const [trackId, v] of Object.entries(rec)) {
          if (!v || typeof v.time !== 'number' || !isFinite(v.time) || v.time <= 1) continue;
          const t = Math.round(v.time * 1000) / 1000;
          const driver = String(v.driver || '').slice(0, 20);
          if (act) {
            if (!act.ttRecords || typeof act.ttRecords !== 'object') act.ttRecords = {};
            const curP = act.ttRecords[trackId];
            if (!curP || typeof curP.time !== 'number' || t < curP.time) {
              act.ttRecords[trackId] = { time: t, driver, at: Date.now() };
              accountDirty = true;
            }
          }
          if (pushGlobal && base) {
            const curG = this.globalRecords.tt[trackId];
            if (!curG || typeof curG.time !== 'number' || t < curG.time) {
              const entry = { time: t, holder: holderName, holderKey, holderAdmin, driver, at: Date.now() };
              this.globalRecords.tt[trackId] = entry;
              fetch(base + '/arcade_hub_v26/records/tt/' + encodeURIComponent(trackId) + '.json', {
                method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(entry)
              }).catch(() => {});
            }
          }
        }
      }
    } catch (_) {}

    // 2. Bouée Prout 3D best times (1..8 players)
    try {
      let bestTime = Infinity, bestN = 0;
      for (let n = 1; n <= 8; n++) {
        const v = parseFloat(localStorage.getItem('boueeprout_best_' + n));
        if (v > 1 && isFinite(v)) {
          const t = Math.round(v * 1000) / 1000;
          if (t < bestTime) { bestTime = t; bestN = n; }
          if (pushGlobal && base) {
            if (!this.globalRecords.bp.byPlayers || typeof this.globalRecords.bp.byPlayers !== 'object') this.globalRecords.bp.byPlayers = {};
            const curBy = this.globalRecords.bp.byPlayers[String(n)];
            if (!curBy || typeof curBy.time !== 'number' || t < curBy.time) {
              const eBy = { time: t, players: n, holder: holderName, holderKey, holderAdmin, at: Date.now() };
              this.globalRecords.bp.byPlayers[String(n)] = eBy;
              fetch(base + '/arcade_hub_v26/records/bp/byPlayers/' + n + '.json', {
                method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(eBy)
              }).catch(() => {});
            }
          }
        }
      }
      if (isFinite(bestTime)) {
        if (act) {
          if (!act.bpBest || typeof act.bpBest.time !== 'number' || bestTime < act.bpBest.time) {
            act.bpBest = { time: bestTime, players: bestN, at: Date.now() };
            accountDirty = true;
          }
        }
        if (pushGlobal && base) {
          const curBest = this.globalRecords.bp.best;
          if (!curBest || typeof curBest.time !== 'number' || bestTime < curBest.time) {
            const eBest = { time: bestTime, players: bestN, holder: holderName, holderKey, holderAdmin, at: Date.now() };
            this.globalRecords.bp.best = eBest;
            fetch(base + '/arcade_hub_v26/records/bp/best.json', {
              method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(eBest)
            }).catch(() => {});
          }
        }
      }
    } catch (_) {}

    if (accountDirty && act) {
      act.updatedAt = Date.now();
      this.saveDB(true);
      if (base) this.syncCloud(true);
    }
    if (window.ARCADE_HUB && window.ARCADE_HUB.refreshLeaderboardUI) window.ARCADE_HUB.refreshLeaderboardUI();
  },

  exportJSONString() {
    const act = this.getActive();
    if (!act) return null;
    act.settings = collectCurrentSettings();
    return JSON.stringify({ v: 14, gameVersion: GAME_VERSION, account: act, settings: act.settings });
  },

  exportCodeString() {
    const j = this.exportJSONString();
    if (!j) return null;
    const bytes = new TextEncoder().encode(j);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return 'CSSP1:' + btoa(bin);
  },

  importPayload(raw) {
    try {
      const txt = (raw || '').trim();
      let jsonStr = txt;
      if (txt.startsWith('CSSP1:')) {
        const bin = atob(txt.slice(6).replace(/\s+/g, ''));
        const u8 = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
        jsonStr = new TextDecoder().decode(u8);
      }
      const parsed = JSON.parse(jsonStr);
      const acc = parsed.account || (parsed.key && parsed.stats ? parsed : null);
      if (!acc) {
        if (parsed && parsed.settings && typeof parsed.settings === 'object') {
          applySettingsObj(parsed.settings, true);
          syncSettingsUI();
          saveSettings();
          this.setAuthMsg('Réglages invité importés avec succès !', 'ok');
          return true;
        }
        throw new Error('Format de profil invalide');
      }
      if (!acc.key || !acc.name || !acc.stats) throw new Error('Format de profil invalide');
      this.db.accounts[acc.key] = acc;
      this.db.activeKey = acc.key;
      applySettingsObj(acc.settings || parsed.settings, true);
      game.playerName = acc.name;
      const ni = document.getElementById('nickInput'); if (ni) ni.value = acc.name;
      syncSettingsUI();
      this.upsertLeaderboard(this.makePublicCard(acc), 'LOCAL');
      this.saveDB();
      this.renderAll();
      this.setAuthMsg(`Compte "${acc.name}" (${acc.elo} ELO) importé avec tous ses réglages !`, 'ok');
      if (typeof NET !== 'undefined' && NET.connected) NET.syncMyProfile();
      return true;
    } catch (err) {
      this.setAuthMsg('Erreur import compte : ' + err.message, 'err');
      return false;
    }
  },

  renderSidebar() {
    const act = this.getActive();
    const nm = document.getElementById('sideAcctName');
    const sb = document.getElementById('sideAcctSub');
    const rk = document.getElementById('sideAcctRank');
    if (!nm || !sb || !rk) return;
    if (act) {
      const r = getRankInfo(act.elo);
      nm.textContent = act.name;
      sb.textContent = `${r.name} • ${act.elo} ELO • ${act.stats.wins}V`;
      rk.textContent = r.tag;
      rk.style.background = r.bg; rk.style.color = r.fg;
    } else {
      nm.textContent = 'Invité (Non connecté)';
      sb.textContent = 'Cliquez pour créer / connecter un compte';
      rk.textContent = 'INVITÉ';
      rk.style.background = '#3a4248'; rk.style.color = '#d6dce2';
    }
  },

  renderProfile() {
    const act = this.getActive();
    const authBox = document.getElementById('authBox');
    const logBox  = document.getElementById('loggedProfileBox');
    if (!authBox || !logBox) return;

    // Quick-fill buttons for existing local accounts on this PC
    const localList = Object.values(this.db.accounts);
    const qw = document.getElementById('quickAccountsWrap');
    const ql = document.getElementById('quickAccountsList');
    if (qw && ql) {
      qw.style.display = (!act && localList.length > 0) ? 'flex' : 'none';
      ql.innerHTML = localList.map(a => {
        const r = getRankInfo(a.elo);
        return `<button class="seg-btn" data-user="${a.name}">${a.name} <span style="color:${r.fg};font-family:monospace;">[${r.tag}]</span></button>`;
      }).join('');
      ql.querySelectorAll('button').forEach(b => {
        b.onclick = () => {
          document.getElementById('authUserInput').value = b.dataset.user;
          document.getElementById('authPinInput').focus();
        };
      });
    }

    authBox.style.display = act ? 'none' : 'flex';
    logBox.style.display  = act ? 'flex' : 'none';
    if (!act) return;

    const r = getRankInfo(act.elo);
    const st = act.stats;
    const kd = (st.kills / Math.max(1, st.deaths)).toFixed(2);
    const hsPct = st.kills > 0 ? Math.round((st.hs / st.kills) * 100) : 0;
    const wrPct = st.matches > 0 ? Math.round((st.wins / st.matches) * 100) : 0;

    const rb = document.getElementById('profRankBadge');
    rb.textContent = r.tag; rb.style.background = r.bg; rb.style.color = r.fg;
    document.getElementById('profName').textContent = act.name;
    document.getElementById('profRankTitle').textContent = r.name;
    document.getElementById('profEloSub').textContent = r.nextMin
      ? `${act.elo} ELO • Prochain rang : ${r.nextName} (${r.nextMin} ELO)`
      : `${act.elo} ELO • Rang Maximum Atteint !`;
    document.getElementById('profEloFill').style.width = `${r.pct.toFixed(1)}%`;

    document.getElementById('profStatsGrid').innerHTML = [
      [st.kills, 'Kills'],
      [kd, 'Ratio K/D'],
      [`${hsPct}%`, 'Headshots'],
      [`${st.wins} / ${st.matches}`, `Victoires (${wrPct}%)`],
      [st.mvps, '★ MVPs'],
      [st.wb, '🧱 Wallbangs'],
      [st.plants, '💣 C4 Posées'],
      [st.defuses, '✂ C4 Désam.'],
    ].map(([v, l]) => `<div class="stat-tile"><div class="stat-tile-val">${v}</div><div class="stat-tile-lbl">${l}</div></div>`).join('');

    const hl = document.getElementById('profHistoryList');
    if (!act.history || act.history.length === 0) {
      hl.innerHTML = `<div style="font-size:11.5px;color:#8c9684;padding:4px;">Aucun match classé joué pour l'instant — lancez une partie pour gagner de l'ELO !</div>`;
    } else {
      hl.innerHTML = act.history.slice(0, 5).map(h => {
        const sign = h.delta >= 0 ? `+${h.delta}` : `${h.delta}`;
        return `<div class="hist-row ${h.won ? 'win' : 'loss'}">
          <span><strong>${h.won ? 'VICTOIRE' : 'DÉFAITE'}</strong> • ${h.map} <small style="color:#9ea894;">(${h.mode})</small></span>
          <span>${h.score} • ${h.k}/${h.d} • <strong style="color:${h.delta >= 0 ? '#84e67e' : '#ff7a7a'};">${sign} ELO</strong></span>
        </div>`;
      }).join('');
    }
  },

  renderLeaderboard() {
    const tbody = document.getElementById('lbTableBody');
    if (!tbody) return;
    const rows = Object.values(this.db.leaderboard);
    const s = this.lbSort;
    rows.sort((a, b) => {
      if (s === 'kills') return (b.kills || 0) - (a.kills || 0);
      if (s === 'wins')  return (b.wins || 0) - (a.wins || 0);
      if (s === 'kd')    return ((b.kills || 0) / Math.max(1, b.deaths || 0)) - ((a.kills || 0) / Math.max(1, a.deaths || 0));
      return (b.elo || 0) - (a.elo || 0);
    });
    if (rows.length === 0) {
      tbody.innerHTML = `<tr><td colspan="8" style="text-align:center;color:#9ea894;padding:12px;">Créez votre compte ci-dessus pour apparaître dans le classement !</td></tr>`;
      return;
    }
    tbody.innerHTML = rows.map((p, i) => {
      const r = getRankInfo(p.elo);
      const kd = ((p.kills || 0) / Math.max(1, p.deaths || 0)).toFixed(2);
      const hsPct = (p.kills || 0) > 0 ? Math.round(((p.hs || 0) / p.kills) * 100) : 0;
      const isMe = (this.db.activeKey === p.key);
      const medal = i === 0 ? '🥇' : (i === 1 ? '🥈' : (i === 2 ? '🥉' : `${i + 1}`));
      return `<tr class="${isMe ? 'lb-me' : ''}">
        <td>${medal}</td>
        <td>${p.name}<span class="lb-src">${p.source === 'P2P' ? 'POTE' : 'PC'}</span></td>
        <td><span class="rank-badge" style="background:${r.bg};color:${r.fg};">${r.tag}</span></td>
        <td style="color:#ffe58a;font-weight:800;">${p.elo}</td>
        <td>${p.wins || 0} / ${p.matches || 0}</td>
        <td>${p.kills || 0}/${p.deaths || 0} (${kd})</td>
        <td>${hsPct}%</td>
        <td style="color:#ffd95a;">★${p.mvps || 0}</td>
      </tr>`;
    }).join('');
  },

  renderAll() {
    this.renderSidebar();
    this.renderProfile();
    this.renderLeaderboard();
    if (typeof META_PROG !== 'undefined') META_PROG.renderUI();
    if (window.ARCADE_HUB) {
      if (window.ARCADE_HUB.refreshAccountUI) window.ARCADE_HUB.refreshAccountUI();
      if (window.ARCADE_HUB.refreshStats) window.ARCADE_HUB.refreshStats();
    }
  }
};

/* --- 🏆 Succès / Défis & Compteur StatTrak™ Gravé sur l'Arme --- */
const ACHIEVEMENT_DEFS = [
  { id: 'first_blood', icon: '🎯', name: 'Premier Sang',       desc: 'Faire votre 1re élimination' },
  { id: 'headhunter',  icon: '💀', name: 'Chirurgien (5 HS)',  desc: 'Cumuler 5 Headshots au total' },
  { id: 'wallbanger',  icon: '🧱', name: 'Mur de Papier',      desc: 'Tuer un ennemi à travers un mur' },
  { id: 'pyromane',    icon: '🔥', name: 'Pyromane',           desc: 'Éliminer un ennemi au Molotov ou HE' },
  { id: 'triple',      icon: '⚡', name: 'Inarrêtable (3K)',   desc: 'Faire 3 kills dans un même round' },
  { id: 'bomb_expert', icon: '💣', name: 'Expert C4',          desc: 'Planter ou désamorcer la bombe C4' },
  { id: 'survivor',    icon: '🛡️', name: 'Clutch Survivant',   desc: 'Gagner un round avec ≤ 25 HP' },
  { id: 'champion',    icon: '👑', name: 'Roi Absolu',         desc: 'Remporter un match complet' },
];

const META_PROG = {
  KEY: 'css_v15_meta_guest',
  guest: { achievements: {}, weaponKills: {}, totalHS: 0 },

  load() {
    try {
      const raw = localStorage.getItem(this.KEY);
      if (raw) {
        const p = JSON.parse(raw);
        this.guest = {
          achievements: p.achievements || {},
          weaponKills: p.weaponKills || {},
          totalHS: p.totalHS || 0,
        };
      }
    } catch (_) {}
    this.renderUI();
  },

  getStore() {
    const act = ACCOUNTS.getActive();
    if (act) {
      if (!act.achievements) act.achievements = {};
      if (!act.weaponKills) act.weaponKills = {};
      return act;
    }
    return this.guest;
  },

  save() {
    const act = ACCOUNTS.getActive();
    if (act) ACCOUNTS.saveDB();
    else {
      try { localStorage.setItem(this.KEY, JSON.stringify(this.guest)); } catch (_) {}
    }
  },

  getWeaponKills(wId) {
    if (!wId) return 0;
    const st = this.getStore();
    return (st.weaponKills && st.weaponKills[wId]) || 0;
  },

  unlock(id) {
    const def = ACHIEVEMENT_DEFS.find(a => a.id === id);
    if (!def) return false;
    const st = this.getStore();
    if (st.achievements[id]) return false;
    st.achievements[id] = Date.now();
    this.save();
    this.renderUI();
    SFX.playAchievement();
    const toast = document.getElementById('achToast');
    if (toast) {
      toast.innerHTML = `<span style="font-size:18px;">${def.icon}</span><div><div style="font-size:10px;color:#ffd559;letter-spacing:0.08em;font-weight:900;">🏆 SUCCÈS DÉBLOQUÉ</div><div style="font-size:13px;font-weight:900;color:#fff;">${def.name} <span style="font-weight:500;color:#d6ceb8;">— ${def.desc}</span></div></div>`;
      toast.classList.add('open');
      game.achToastTimer = 4.6;
    }
    addRadio(`🏆 SUCCÈS DÉBLOQUÉ : ${def.icon} ${def.name} (${def.desc})`, true);
    return true;
  },

  recordPlayerKill(wId, isHS, isWB, roundKills) {
    const st = this.getStore();
    if (wId) st.weaponKills[wId] = (st.weaponKills[wId] || 0) + 1;
    if (isHS) st.totalHS = (st.totalHS || 0) + 1;
    this.save();
    this.unlock('first_blood');
    const hsCount = (ACCOUNTS.getActive() ? ((ACCOUNTS.getActive().stats.hs || 0) + (game.matchStats ? game.matchStats.hs : 0)) : st.totalHS);
    if (hsCount >= 5) this.unlock('headhunter');
    if (isWB) this.unlock('wallbanger');
    if (wId === 'molotov' || wId === 'he') this.unlock('pyromane');
    if (roundKills >= 3) this.unlock('triple');
  },

  renderUI() {
    const grid = document.getElementById('profAchGrid');
    const sum = document.getElementById('profAchSummary');
    if (!grid) return;
    const st = this.getStore();
    const unlockedCount = ACHIEVEMENT_DEFS.filter(a => !!st.achievements[a.id]).length;
    const totalST = Object.values(st.weaponKills || {}).reduce((acc, v) => acc + (v || 0), 0);
    if (sum) sum.textContent = `${unlockedCount}/${ACHIEVEMENT_DEFS.length} succès • StatTrak™ total : ${totalST} kills`;
    grid.innerHTML = ACHIEVEMENT_DEFS.map(a => {
      const done = !!st.achievements[a.id];
      return `<div class="ach-pill ${done ? 'done' : ''}" title="${a.desc}"><span>${a.icon}</span><div><div class="ach-name">${a.name}</div><div class="ach-desc">${a.desc}</div></div></div>`;
    }).join('');
  }
};

function saveSettings() {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(collectCurrentSettings()));
    ACCOUNTS.syncSettingsToActive();
    if (typeof PROFILE_AUTO_SYNC !== 'undefined' && !ACCOUNTS.getActive()) PROFILE_AUTO_SYNC.scheduleWrite(false);
  } catch (_) {}
}
function loadSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) applySettingsObj(JSON.parse(raw), false);
    ACCOUNTS.loadDB();
    META_PROG.load();
  } catch (_) {}
}

function updateCrosshairPreview() {
  const cx = 55, cy = 38;
  const g = game.chGap, l = game.chSize, t = game.chThick, c = game.chColor;
  const setEl = (id, css) => { const e = document.getElementById(id); if (e) e.style.cssText = css; };
  setEl('chPrevTop',   `width:${t}px;height:${l}px;left:${cx - t/2}px;top:${cy - g - l}px;background:${c};`);
  setEl('chPrevBot',   `width:${t}px;height:${l}px;left:${cx - t/2}px;top:${cy + g}px;background:${c};`);
  setEl('chPrevLeft',  `width:${l}px;height:${t}px;left:${cx - g - l}px;top:${cy - t/2}px;background:${c};`);
  setEl('chPrevRight', `width:${l}px;height:${t}px;left:${cx + g}px;top:${cy - t/2}px;background:${c};`);
  const d = document.getElementById('chPrevDot');
  if (d) { d.style.display = game.chDot ? 'block' : 'none'; d.style.background = c; d.style.left = `${cx - 1}px`; d.style.top = `${cy - 1}px`; }
}

function syncSettingsUI() {
  const volPct = Math.round(SFX.volume * 100);
  document.getElementById('sensSlider').value = game.sensitivity;
  document.getElementById('sensReadout').textContent = game.sensitivity.toFixed(1);
  document.getElementById('mSensSlider').value = game.sensitivity;
  document.getElementById('mSensReadout').textContent = game.sensitivity.toFixed(1);

  document.getElementById('volSlider').value = volPct;
  document.getElementById('volReadout').textContent = `${volPct}%`;
  document.getElementById('mVolSlider').value = volPct;
  document.getElementById('mVolReadout').textContent = `${volPct}%`;

  document.getElementById('fovSlider').value = game.fov;
  document.getElementById('fovReadout').textContent = `${game.fov}°`;
  document.getElementById('mFovSlider').value = game.fov;
  document.getElementById('mFovReadout').textContent = `${game.fov}°`;

  document.getElementById('chSizeSlider').value = game.chSize;
  document.getElementById('chGapSlider').value = game.chGap;
  document.getElementById('chThickSlider').value = game.chThick;
  document.getElementById('chDotChk').checked = game.chDot;
  document.getElementById('mChDotChk').checked = game.chDot;
  document.getElementById('mChDynChk').checked = game.chDynamic;
  document.getElementById('netGraphChk').checked = game.showNetGraph;
  document.getElementById('mNetGraphChk').checked = game.showNetGraph;
  const mvChk = document.getElementById('mVoiceChk');
  if (mvChk) mvChk.checked = game.voiceAnnouncer !== false;
  const mSvChk = document.getElementById('mSoundVisChk');
  if (mSvChk) mSvChk.checked = game.soundVis !== false;
  const pSvChk = document.getElementById('pauseSoundVisChk');
  if (pSvChk) pSvChk.checked = game.soundVis !== false;

  ['#gfxGroup', '#mGfxGroup'].forEach(sel => {
    document.querySelectorAll(`${sel} .seg-btn`).forEach(b => b.classList.toggle('active', b.dataset.val === game.gfxQuality));
  });
  document.querySelectorAll('.fx-toggle').forEach(b => {
    const k = b.dataset.fx;
    const on = k === 'dynres' ? game.dynRes !== false : (game.postFx && game.postFx[k] !== false);
    b.classList.toggle('active', !!on);
    b.style.opacity = game.gfxQuality === 'perf' ? '0.45' : '1';
  });
  ['#chColors', '#mChColors'].forEach(sel => {
    document.querySelectorAll(`${sel} .ch-swatch`).forEach(b => b.classList.toggle('active', b.dataset.col === game.chColor));
  });
  document.querySelectorAll('#sprayGroup .seg-btn').forEach(b => b.classList.toggle('active', b.dataset.val === game.sprayType));
  document.querySelectorAll('#arsenalRuleGroup .seg-btn').forEach(b => b.classList.toggle('active', b.dataset.val === game.arsenalRule));
  document.querySelectorAll('#agentSkinGroup .seg-btn').forEach(b => b.classList.toggle('active', b.dataset.val === (game.agentSkin || 'random')));
  document.querySelectorAll('#skinGroup .seg-btn').forEach(b => b.classList.toggle('active', b.dataset.val === game.weaponSkin));
  document.querySelectorAll('#knifeGroup .seg-btn').forEach(b => b.classList.toggle('active', b.dataset.val === game.knifeStyle));
  document.querySelectorAll('#showcaseGroup .seg-btn').forEach(b => b.classList.toggle('active', b.dataset.val === (game.showcaseWeapon || 'knife')));
  updateCrosshairPreview();
}

let currentTab = 'solo';
function switchStartTab(tab) {
  currentTab = tab;
  SFX.init();
  SFX.playUIClick();
  const mapTabIds = { solo: 'tabSolo', host: 'tabHost', join: 'tabJoin', profile: 'tabProfile', options: 'tabOptions', controls: 'tabControls' };
  Object.entries(mapTabIds).forEach(([k, id]) => {
    const el = document.getElementById(id);
    if (el) el.classList.toggle('active', k === tab);
  });

  const titles = {
    solo:     [`Nouvelle Partie — ${game.mapId}`, '8 cartes cultes + Éditeur 3D Forge • 6 modes essentiels + règles combinables ($∞, AWP, Pistols, Low Grav)'],
    host:     ['Salon Privé (2 à 8 potes)', 'Code 4 chiffres en haut • Maps Forge synchronisées auto • Mélange 🎲, Sans Bots 👥 & Chat Salon !'],
    join:     ['Rejoindre un Salon Privé (P2P / LAN)', 'Tape le code à 4 chiffres (+ MDP si privé), choisis ton équipe & clique Prêt !'],
    profile:  ['Profil, Compte & Classement Ranked', 'Rangs ELO (Silver → Légende CS:S), stats, réglages sauvegardés & synchro P2P'],
    options:  ['Skins 3D Live, Couteaux, Viseur & Options', 'Admire ton skin & couteau en 3D en direct derrière le menu !'],
    controls: ['Touches & Raccourcis CS:Source', 'AZERTY (ZQSD) / QWERTY • Spectateur [Espace/X/G] • Éditeur Forge'],
  };
  document.getElementById('menuPanelTitle').textContent = titles[tab][0];
  document.getElementById('menuPanelSub').textContent = titles[tab][1];

  const isPlay = (tab === 'solo' || tab === 'host');
  const isLobby = (tab === 'solo' || tab === 'host' || tab === 'join');
  document.getElementById('quickPlayBar').style.display = tab === 'solo' ? 'grid' : 'none';
  document.getElementById('sharedTopRow').style.display = isLobby ? 'flex' : 'none';
  document.getElementById('hostCampWrap').style.display = isPlay ? 'flex' : 'none';
  document.getElementById('hostConfigHead').style.display = tab === 'host' ? 'flex' : 'none';
  document.getElementById('hostSettingsBlock').style.display = isPlay ? 'block' : 'none';
  document.getElementById('arsenalRuleWrap').style.display = isPlay ? 'flex' : 'none';
  document.getElementById('joinTeamWrap').style.display = tab === 'join' ? 'flex' : 'none';
  document.getElementById('hostP2PPanel').classList.toggle('open', tab === 'host');
  document.getElementById('joinP2PPanel').classList.toggle('open', tab === 'join');
  document.getElementById('profileMenuPanel').style.display = tab === 'profile' ? 'flex' : 'none';
  document.getElementById('optionsMenuPanel').style.display = tab === 'options' ? 'flex' : 'none';
  document.getElementById('controlsMenuPanel').style.display = tab === 'controls' ? 'flex' : 'none';
  document.getElementById('startMatchBtn').style.display = tab === 'solo' ? 'block' : 'none';
  syncCampButtons();
  syncMutatorUI();

  const nick = document.getElementById('nickInput');
  if (!ACCOUNTS.getActive()) {
    if (tab === 'host' && nick.value === 'Vous') nick.value = 'Joueur 1';
    if (tab === 'join' && (nick.value === 'Vous' || nick.value === 'Joueur 1')) nick.value = 'Joueur 2';
  }
  game.playerName = nick.value;
  if (tab === 'host') {
    if (!NET.roomCode) NET.hostCreateShortRoom();
    else renderHostLobby();
  }
  if (tab === 'join') setTimeout(() => { const inp = document.getElementById('joinRoomCodeInput'); if (inp) inp.focus(); }, 30);
  if (tab === 'profile') ACCOUNTS.renderAll();
  if (tab === 'options') updateCrosshairPreview();
}
document.getElementById('tabSolo').onclick = () => switchStartTab('solo');
document.getElementById('tabHost').onclick = () => switchStartTab('host');
document.getElementById('tabJoin').onclick = () => switchStartTab('join');
document.getElementById('tabForge').onclick = () => FORGE.open();
document.getElementById('tabProfile').onclick = () => switchStartTab('profile');
document.getElementById('sidebarAcctPill').onclick = () => switchStartTab('profile');
document.getElementById('tabOptions').onclick = () => switchStartTab('options');
document.getElementById('tabControls').onclick = () => switchStartTab('controls');

// Account Auth, Portable Export/Import & Leaderboard Sort Bindings
document.getElementById('authLoginBtn').onclick = () => {
  SFX.init(); SFX.playUIClick();
  ACCOUNTS.login(document.getElementById('authUserInput').value, document.getElementById('authPinInput').value);
};
document.getElementById('authRegisterBtn').onclick = () => {
  SFX.init(); SFX.playUIClick();
  ACCOUNTS.createAccount(document.getElementById('authUserInput').value, document.getElementById('authPinInput').value);
};
document.getElementById('authPinInput').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') document.getElementById('authLoginBtn').click();
});
document.getElementById('authLogoutBtn').onclick = () => {
  SFX.playUIClick();
  ACCOUNTS.logout();
};
document.getElementById('profExportFileBtn').onclick = () => {
  const act = ACCOUNTS.getActive();
  const str = ACCOUNTS.exportJSONString();
  if (act && str) downloadTextFile(`profil_css_${act.key}.json`, str);
};
document.getElementById('profCopyCodeBtn').onclick = async () => {
  const code = ACCOUNTS.exportCodeString();
  if (!code) return;
  try {
    await navigator.clipboard.writeText(code);
    addRadio('📋 Code compte copié ! Tu peux le coller sur un autre PC du lycée.', true);
    alert('Code compte copié dans le presse-papiers ! Colle-le sur un autre PC via « Coller Code Compte ».');
  } catch (_) {
    prompt('Copiez ce code de compte (Ctrl+C) :', code);
  }
};
document.getElementById('profImportFileBtn').onclick = () => document.getElementById('profImportFileInput').click();
document.getElementById('profImportFileInput').onchange = async (e) => {
  const f = e.target.files[0]; if (!f) return;
  ACCOUNTS.importPayload(await f.text());
  e.target.value = '';
};
document.getElementById('profImportCodeBtn').onclick = () => {
  const code = prompt('Collez ici le code compte (CSSP1:...) ou le contenu JSON :');
  if (code) ACCOUNTS.importPayload(code);
};
const _autoLinkBtn = document.getElementById('profAutoLinkBtn');
if (_autoLinkBtn) _autoLinkBtn.onclick = () => { SFX.playUIClick(); PROFILE_AUTO_SYNC.linkFile(); };
const _autoUnlinkBtn = document.getElementById('profAutoUnlinkBtn');
if (_autoUnlinkBtn) _autoUnlinkBtn.onclick = () => { SFX.playUIClick(); PROFILE_AUTO_SYNC.unlink(); };
document.querySelectorAll('#lbSortGroup .seg-btn').forEach(btn => {
  btn.onclick = () => {
    SFX.playUIClick();
    document.querySelectorAll('#lbSortGroup .seg-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    ACCOUNTS.lbSort = btn.dataset.sort;
    ACCOUNTS.renderLeaderboard();
  };
});

document.getElementById('nickInput').oninput = (e) => {
  game.playerName = e.target.value;
  saveSettings();
  if (currentTab === 'host') { renderHostLobby(); NET.broadcastLobbyState(); }
};

function selectGameModeUI(modeVal) {
  game.gameMode = modeVal;
  game.unlimitedMoney = (game.gameMode === '5v5_inf' || game.gameMode === '1v1_inf' || game.gameMode === 'dm' || !!(game.mutators && game.mutators.infMoney));
  document.querySelectorAll('#gameModeGroup .mode-card').forEach(b => b.classList.toggle('active', b.dataset.val === modeVal));
  document.getElementById('roundsSettingWrap').style.display = isRespawnMode() ? 'none' : 'flex';
  document.getElementById('startMatchBtn').textContent = `Lancer ${MODE_LABELS[game.gameMode] || game.gameMode} sur ${game.mapId}`;
  const pms = document.getElementById('pauseModeSelect');
  if (pms && [...pms.options].some(o => o.value === modeVal)) pms.value = modeVal;
  renderHostLobby();
  NET.broadcastLobbyState();
}

document.querySelectorAll('#gameModeGroup .mode-card').forEach(btn => {
  btn.onclick = () => {
    SFX.init(); SFX.playUIClick();
    selectGameModeUI(btn.dataset.val);
  };
});

document.querySelectorAll('#mapSelectGroup .map-card').forEach(btn => {
  btn.onclick = () => {
    SFX.init(); SFX.playUIClick();
    loadMap(btn.dataset.map);
    saveSettings();
    NET.broadcastLobbyState();
  };
});

// 1-Click Express Quick-Play Bar (Perfect for quick sessions in class!)
function quickLaunchSolo(mapId, modeVal) {
  SFX.init(); SFX.playUIClick();
  NET.reset();
  loadMap(mapId);
  selectGameModeUI(modeVal);
  game.playerName = document.getElementById('nickInput').value || 'Vous';
  saveSettings();
  DOM.startModal.classList.remove('open');
  DOM.hud.classList.add('active');
  initMatch();
  requestLock();
}
document.getElementById('qpDust5v5').onclick = () => {
  game.mutators.awpOnly = false; game.mutators.pistolOnly = false; syncMutatorUI();
  quickLaunchSolo('de_dust2', '5v5');
};
document.getElementById('qpAim1v1').onclick = () => {
  game.mutators.awpOnly = false; game.mutators.pistolOnly = false; syncMutatorUI();
  quickLaunchSolo('aim_map', '1v1_inf');
};
document.getElementById('qpAwpLego').onclick = () => {
  game.mutators.awpOnly = true; game.mutators.pistolOnly = false; syncMutatorUI();
  quickLaunchSolo('awp_lego_2', '5v5');
};
document.getElementById('qpWingmanHost').onclick = () => {
  SFX.init(); SFX.playUIClick();
  loadMap('de_dust2');
  selectGameModeUI('2v2');
  saveSettings();
  switchStartTab('host');
};

document.getElementById('menuMuteBtn').onclick = () => { SFX.init(); toggleMute(); };
document.getElementById('pauseMuteBtn').onclick = () => { SFX.init(); toggleMute(); };
document.getElementById('menuFsBtn').onclick = () => toggleFullscreen();
document.getElementById('pauseFsBtn').onclick = () => toggleFullscreen();
const _bcb = document.getElementById('bossCloseBtn'); if (_bcb) _bcb.onclick = () => toggleBossMode(false);
document.querySelectorAll('#agentSkinGroup .seg-btn').forEach(btn => {
  btn.onclick = () => {
    SFX.playUIClick();
    game.agentSkin = btn.dataset.val;
    game.resolvedAgentSkin = (game.agentSkin === 'random') ? pickRandomAgentSkin(game.resolvedAgentSkin) : game.agentSkin;
    game.showcaseWeapon = 'agent';
    if (game.me) game.me.agentSkin = game.resolvedAgentSkin;
    syncSettingsUI(); saveSettings();
  };
});
document.querySelectorAll('#skinGroup .seg-btn').forEach(btn => {
  btn.onclick = () => { SFX.playUIClick(); game.weaponSkin = btn.dataset.val; syncSettingsUI(); saveSettings(); };
});
document.querySelectorAll('#knifeGroup .seg-btn').forEach(btn => {
  btn.onclick = () => {
    SFX.playUIClick();
    game.knifeStyle = btn.dataset.val;
    game.showcaseWeapon = 'knife';
    SFX.playKnifeDraw(game.knifeStyle);
    syncSettingsUI(); saveSettings();
  };
});
document.querySelectorAll('#showcaseGroup .seg-btn').forEach(btn => {
  btn.onclick = () => {
    SFX.playUIClick();
    game.showcaseWeapon = btn.dataset.val;
    if (game.showcaseWeapon === 'knife') SFX.playKnifeDraw(game.knifeStyle || 'classic');
    syncSettingsUI();
  };
});
document.getElementById('mVoiceChk').onchange = (e) => {
  game.voiceAnnouncer = e.target.checked;
  saveSettings();
};
function toggleMutatorKey(k) {
  if (!k || !game.mutators) return;
  game.mutators[k] = !game.mutators[k];
  if (k === 'awpOnly' && game.mutators.awpOnly) game.mutators.pistolOnly = false;
  if (k === 'pistolOnly' && game.mutators.pistolOnly) game.mutators.awpOnly = false;
  game.unlimitedMoney = (game.gameMode === '5v5_inf' || game.gameMode === '1v1_inf' || game.gameMode === 'dm' || !!game.mutators.infMoney);
  syncMutatorUI();
  NET.broadcastLobbyState();
}
document.querySelectorAll('#mutatorGroup .seg-btn').forEach(btn => {
  btn.onclick = () => {
    SFX.init(); SFX.playUIClick();
    toggleMutatorKey(btn.dataset.mut);
  };
});
document.getElementById('hostNoBotsQuickBtn').onclick = () => {
  SFX.init(); SFX.playUIClick();
  toggleMutatorKey('noBots');
};
document.getElementById('hostShuffleBtn').onclick = () => NET.hostShuffleTeams();
document.getElementById('returnLobbyBtn').onclick = () => NET.hostReturnToLobby();
document.getElementById('pauseApplyMapBtn').onclick = () => {
  if (NET.role === 'CLIENT') { addRadio('Seul l\'hôte ou le mode Solo peut changer de map/mode.', true); return; }
  const nextMap = document.getElementById('pauseMapSelect').value;
  const nextMode = document.getElementById('pauseModeSelect').value;
  SFX.playUIClick();
  loadMap(nextMap);
  selectGameModeUI(nextMode);
  saveSettings();
  togglePause(false);
  initMatch();
  requestLock();
};

document.querySelectorAll('#arsenalRuleGroup .seg-btn').forEach(btn => {
  btn.onclick = () => {
    SFX.playUIClick();
    game.arsenalRule = btn.dataset.val;
    syncSettingsUI(); saveSettings();
  };
});

document.querySelectorAll('#joinTeamGroup .seg-btn').forEach(btn => {
  btn.onclick = () => {
    SFX.playUIClick();
    document.querySelectorAll('#joinTeamGroup .seg-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    game.joinTeamPref = btn.dataset.val;
    if (NET.role === 'CLIENT' && NET.connected) {
      NET.sendEvent({ type: 'SET_TEAM', team: game.joinTeamPref });
    }
  };
});

// Host Private Room Pro buttons
document.getElementById('hostRoomNameInput').oninput = (e) => {
  NET.roomName = (e.target.value || 'Salon Privé CS:S').slice(0, 24);
  NET.broadcastLobbyState();
};
document.getElementById('hostCreateRoomBtn').onclick = () => {
  SFX.init();
  game.playerName = document.getElementById('nickInput').value || 'Joueur 1';
  NET.roomName = (document.getElementById('hostRoomNameInput').value || 'Salon BilIbA CS:S').slice(0, 24);
  NET.hostCreateShortRoom(NET.isPublic !== false);
};
document.getElementById('hostCopyCodeBtn').onclick = () => {
  copyText(NET.roomCode, 'hostStatus');
};
document.getElementById('hostLaunchBtn').onclick = () => launchHostMatch();
function sendLobbyInput(inpId) {
  const inp = document.getElementById(inpId);
  if (!inp || !inp.value.trim()) return;
  NET.sendLobbyChat(inp.value);
  inp.value = '';
}
document.getElementById('hostLobbyChatSend').onclick = () => sendLobbyInput('hostLobbyChatInput');
document.getElementById('hostLobbyChatInput').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') { e.preventDefault(); sendLobbyInput('hostLobbyChatInput'); }
});

// Host Offline Fallback buttons
document.getElementById('hostGenBtn').onclick = async () => {
  SFX.init();
  game.playerName = document.getElementById('nickInput').value || 'Joueur 1';
  setStatus('hostStatus', 'Génération de l\'offre hors-ligne (Ethernet / LAN)...');
  try {
    const code = await NET.hostCreateOfflineOffer();
    document.getElementById('hostOfferTxt').value = code;
    document.getElementById('hostCopyOfferBtn').disabled = false;
    document.getElementById('hostSaveOfferBtn').disabled = false;
    document.getElementById('hostConnectBtn').disabled = false;
    setStatus('hostStatus', 'Offre hors-ligne prête ! Donnez-la à votre pote puis importez sa réponse.', 'ok');
  } catch (err) {
    setStatus('hostStatus', 'Erreur WebRTC : ' + err.message, 'err');
  }
};
document.getElementById('hostCopyOfferBtn').onclick = () => copyText(document.getElementById('hostOfferTxt').value, 'hostStatus');
document.getElementById('hostSaveOfferBtn').onclick = () => downloadTextFile('offre.txt', document.getElementById('hostOfferTxt').value);
document.getElementById('hostLoadAnsBtn').onclick = () => document.getElementById('hostAnsFile').click();
document.getElementById('hostAnsFile').onchange = async (e) => {
  const f = e.target.files[0]; if (!f) return;
  document.getElementById('hostAnswerTxt').value = (await f.text()).trim();
  setStatus('hostStatus', 'Fichier reponse.txt chargé ! Cliquez sur « 2. Connecter (Hors-ligne) ».', 'ok');
};
document.getElementById('hostConnectBtn').onclick = async () => {
  const code = document.getElementById('hostAnswerTxt').value.trim();
  if (!code) { setStatus('hostStatus', 'Collez d\'abord le code réponse !', 'err'); return; }
  setStatus('hostStatus', 'Connexion hors-ligne en cours...');
  try {
    await NET.hostAcceptOfflineAnswer(code);
    setStatus('hostStatus', 'Tunnel direct Ethernet en cours d\'ouverture...', 'ok');
  } catch (err) {
    setStatus('hostStatus', 'Erreur réponse : ' + err.message, 'err');
  }
};

// Join Private Room Pro buttons
document.getElementById('joinRoomBtn').onclick = () => {
  SFX.init();
  game.playerName = document.getElementById('nickInput').value || 'Joueur 2';
  const rCode = document.getElementById('joinRoomCodeInput').value;
  const rb = document.getElementById('joinReadyBtn');
  if (rb) { rb.classList.remove('active'); rb.textContent = '○ Cliquer quand Prêt'; }
  NET.joinShortRoom(rCode);
};
document.getElementById('joinRoomCodeInput').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') document.getElementById('joinRoomBtn').click();
});
document.getElementById('joinReadyBtn').onclick = () => {
  SFX.playUIClick();
  NET.clientReady = !NET.clientReady;
  const rb = document.getElementById('joinReadyBtn');
  rb.classList.toggle('active', NET.clientReady);
  rb.textContent = NET.clientReady ? '✓ Je suis Prêt !' : '○ Cliquer quand Prêt';
  NET.sendEvent({ type: 'READY', ready: NET.clientReady });
};
document.getElementById('joinLobbyChatSend').onclick = () => sendLobbyInput('joinLobbyChatInput');
document.getElementById('joinLobbyChatInput').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') { e.preventDefault(); sendLobbyInput('joinLobbyChatInput'); }
});

// Join Offline Fallback buttons
document.getElementById('joinLoadOfferBtn').onclick = () => document.getElementById('joinOfferFile').click();
document.getElementById('joinOfferFile').onchange = async (e) => {
  const f = e.target.files[0]; if (!f) return;
  document.getElementById('joinOfferTxt').value = (await f.text()).trim();
  setStatus('joinStatus', 'Fichier offre.txt chargé ! Cliquez sur « 1. Générer Réponse hors-ligne ».', 'ok');
};
document.getElementById('joinGenAnsBtn').onclick = async () => {
  SFX.init();
  game.playerName = document.getElementById('nickInput').value || 'Joueur 2';
  const code = document.getElementById('joinOfferTxt').value.trim();
  if (!code) { setStatus('joinStatus', 'Collez d\'abord le code offre hors-ligne !', 'err'); return; }
  setStatus('joinStatus', 'Création de la réponse hors-ligne...');
  try {
    NET.reset();
    NET.role = 'CLIENT';
    const ans = await NET.clientSetupFromOffer(code, false);
    document.getElementById('joinAnswerTxt').value = ans;
    document.getElementById('joinCopyAnsBtn').disabled = false;
    document.getElementById('joinSaveAnsBtn').disabled = false;
    setStatus('joinStatus', 'Réponse prête ! Renvoyez-la à l\'hôte — la partie démarre dès qu\'il connecte.', 'ok');
  } catch (err) {
    setStatus('joinStatus', 'Erreur offre : ' + err.message, 'err');
  }
};
document.getElementById('joinCopyAnsBtn').onclick = () => copyText(document.getElementById('joinAnswerTxt').value, 'joinStatus');
document.getElementById('joinSaveAnsBtn').onclick = () => downloadTextFile('reponse.txt', document.getElementById('joinAnswerTxt').value);

document.getElementById('pickCT').onclick = () => {
  SFX.init(); SFX.playUIClick();
  game.playerTeam = 'CT';
  syncCampButtons();
  if (currentTab === 'host') { renderHostLobby(); NET.broadcastLobbyState(); }
};
document.getElementById('pickT').onclick = () => {
  SFX.init(); SFX.playUIClick();
  game.playerTeam = 'T';
  syncCampButtons();
  if (currentTab === 'host') { renderHostLobby(); NET.broadcastLobbyState(); }
};
document.querySelectorAll('#diffGroup .seg-btn').forEach(btn => {
  btn.onclick = () => {
    SFX.playUIClick();
    document.querySelectorAll('#diffGroup .seg-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    game.difficulty = btn.dataset.val;
  };
});
document.querySelectorAll('#roundsGroup .seg-btn').forEach(btn => {
  btn.onclick = () => {
    SFX.playUIClick();
    document.querySelectorAll('#roundsGroup .seg-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    game.winRounds = parseInt(btn.dataset.val, 10);
  };
});
document.getElementById('startMatchBtn').onclick = () => {
  SFX.init(); SFX.playUIClick();
  NET.reset();
  game.playerName = document.getElementById('nickInput').value || 'Vous';
  saveSettings();
  DOM.startModal.classList.remove('open');
  DOM.hud.classList.add('active');
  initMatch();
  requestLock();
};
document.getElementById('resumeBtn').onclick = () => togglePause(false);
document.getElementById('openBuyFromPauseBtn').onclick = () => { togglePause(false); toggleBuyMenu(true); };
document.getElementById('openConsoleFromPauseBtn').onclick = () => { togglePause(false); toggleConsole(true); };
document.getElementById('swapTeamInGameBtn').onclick = () => {
  if (NET.role === 'CLIENT') { addRadio('Seul l\'hôte ou le mode Solo peut changer d\'équipe en cours de match.', true); return; }
  togglePause(false);
  game.playerTeam = game.playerTeam === 'CT' ? 'T' : 'CT';
  syncCampButtons();
  initMatch();
  requestLock();
};
document.getElementById('switchTeamBtn').onclick = () => {
  togglePause(false);
  closeMapVote();
  closeMatchPodium();
  const kc = document.getElementById('killerCard'); if (kc) kc.classList.remove('open');
  const et = document.getElementById('eloToast'); if (et) et.classList.remove('open');
  NET.reset();
  game.started = false;
  DOM.hud.classList.remove('active');
  DOM.crosshair.style.display = 'none';
  DOM.awpScope.style.display = 'none';
  DOM.startModal.classList.add('open');
  ACCOUNTS.renderAll();
};
document.getElementById('specNextBtn').onclick = () => cycleSpectator();
document.getElementById('specFreeBtn').onclick = () => toggleFreeCam();
document.getElementById('specXrayBtn').onclick = () => toggleSpecXray();
document.getElementById('specTrailsBtn').onclick = () => toggleSpecTrails();
document.getElementById('specFastBtn').onclick = () => {
  if (NET.role === 'SOLO') game.timeScale = game.timeScale > 1 ? 1.0 : 3.0;
};
document.getElementById('pauseSpecCasterBtn').onclick = () => enterSpectatorCasterMode();
document.getElementById('pauseOpenForgeBtn').onclick = () => {
  togglePause(false);
  NET.reset();
  FORGE.open();
};

// 🛠️ Forge / Hammer Lite 3D Map Editor UI Bindings
document.querySelectorAll('#forgeToolGrid .forge-tool-btn').forEach(btn => {
  btn.onclick = () => { SFX.playUIClick(); FORGE.setTool(btn.dataset.tool); };
});
document.getElementById('forgeMapName').oninput = (e) => {
  FORGE.blueprint.name = (e.target.value || 'ma_map_forge').slice(0, 24);
  FORGE.saveToStorage();
};
document.getElementById('forgeWSlider').oninput = (e) => { FORGE.w = parseFloat(e.target.value); FORGE.syncControlsUI(); };
document.getElementById('forgeHSlider').oninput = (e) => { FORGE.h = parseFloat(e.target.value); FORGE.syncControlsUI(); };
document.getElementById('forgeDSlider').oninput = (e) => { FORGE.d = parseFloat(e.target.value); FORGE.syncControlsUI(); };
document.getElementById('forgeRotBtn').onclick = () => FORGE.rotate(1);
document.querySelectorAll('#forgeGridGroup .seg-btn').forEach(btn => {
  btn.onclick = () => { SFX.playUIClick(); FORGE.grid = parseFloat(btn.dataset.grid) || 1; FORGE.syncControlsUI(); };
});
document.getElementById('forgeTexSelect').onchange = (e) => { FORGE.tex = e.target.value; };
document.getElementById('forgeThemeSelect').onchange = (e) => {
  FORGE.pushUndo();
  FORGE.blueprint.theme = e.target.value;
  FORGE.rebuildLive(`Ambiance changée : ${e.target.value}`);
};
document.getElementById('forgeTplAim').onclick = () => {
  FORGE.pushUndo(); FORGE.blueprint = createForgeTemplate('aim'); FORGE.syncControlsUI(); FORGE.rebuildLive('Modèle Arène Aim chargé !');
};
document.getElementById('forgeTplBomb').onclick = () => {
  FORGE.pushUndo(); FORGE.blueprint = createForgeTemplate('bomb'); FORGE.syncControlsUI(); FORGE.rebuildLive('Modèle Bombsite A/B chargé !');
};
document.getElementById('forgeTplEmpty').onclick = () => {
  FORGE.pushUndo(); FORGE.blueprint = createForgeTemplate('empty'); FORGE.syncControlsUI(); FORGE.rebuildLive('Terrain vide prêt à construire !');
};
document.getElementById('forgeUndoBtn').onclick = () => FORGE.undo();
document.getElementById('forgeExportBtn').onclick = () => FORGE.exportJSON();
document.getElementById('forgeImportBtn').onclick = () => document.getElementById('forgeImportInput').click();
document.getElementById('forgeImportInput').onchange = async (e) => {
  const f = e.target.files[0]; if (!f) return;
  FORGE.importJSON(await f.text());
  e.target.value = '';
};
document.getElementById('forgeTestBtn').onclick = () => {
  FORGE.saveToStorage();
  game.forgeOpen = false;
  document.getElementById('forgeOverlay').classList.remove('open');
  quickLaunchSolo('custom_forge', game.gameMode || '5v5');
};
document.getElementById('forgeHostBtn').onclick = () => {
  FORGE.saveToStorage();
  loadMap('custom_forge', false);
  FORGE.close('host');
};
document.getElementById('forgeExitBtn').onclick = () => FORGE.close('solo');

// Synchronized Options Bindings (Pause + Main Menu)
['sensSlider', 'mSensSlider'].forEach(id => {
  document.getElementById(id).oninput = (e) => {
    game.sensitivity = parseFloat(e.target.value);
    syncSettingsUI(); saveSettings();
  };
});
['volSlider', 'mVolSlider'].forEach(id => {
  document.getElementById(id).oninput = (e) => {
    const v = parseInt(e.target.value, 10) / 100;
    SFX.setVolume(v);
    if (v > 0 && game.muted) toggleMute(false);
    else if (v === 0 && !game.muted) { game.muted = true; toggleMute(true); }
    syncSettingsUI(); saveSettings();
  };
});
['fovSlider', 'mFovSlider'].forEach(id => {
  document.getElementById(id).oninput = (e) => {
    game.fov = parseInt(e.target.value, 10);
    syncSettingsUI(); saveSettings();
  };
});
document.getElementById('quickBuyBtn').onclick = () => quickFullBuy();
document.getElementById('rebuyBtn').onclick = () => rebuyLastLoadout();

['#chColors', '#mChColors'].forEach(sel => {
  document.querySelectorAll(`${sel} .ch-swatch`).forEach(btn => {
    btn.onclick = () => { game.chColor = btn.dataset.col; syncSettingsUI(); saveSettings(); };
  });
});
['chDotChk', 'mChDotChk'].forEach(id => {
  document.getElementById(id).onchange = (e) => { game.chDot = e.target.checked; syncSettingsUI(); saveSettings(); };
});
document.getElementById('mChDynChk').onchange = (e) => { game.chDynamic = e.target.checked; syncSettingsUI(); saveSettings(); };
['netGraphChk', 'mNetGraphChk'].forEach(id => {
  document.getElementById(id).onchange = (e) => { game.showNetGraph = e.target.checked; syncSettingsUI(); saveSettings(); };
});
['mSoundVisChk', 'pauseSoundVisChk'].forEach(id => {
  const el = document.getElementById(id);
  if (el) el.onchange = (e) => { game.soundVis = e.target.checked; if (!game.soundVis) game.soundPings = []; syncSettingsUI(); saveSettings(); };
});
document.getElementById('chSizeSlider').oninput = (e) => { game.chSize = parseInt(e.target.value, 10); updateCrosshairPreview(); saveSettings(); };
document.getElementById('chGapSlider').oninput = (e) => { game.chGap = parseInt(e.target.value, 10); updateCrosshairPreview(); saveSettings(); };
document.getElementById('chThickSlider').oninput = (e) => { game.chThick = parseInt(e.target.value, 10); updateCrosshairPreview(); saveSettings(); };

['#gfxGroup', '#mGfxGroup'].forEach(sel => {
  document.querySelectorAll(`${sel} .seg-btn`).forEach(btn => {
    btn.onclick = () => { SFX.playUIClick(); game.gfxQuality = btn.dataset.val; game.gfxUserPinned = true; syncSettingsUI(); saveSettings(); };
  });
});
document.querySelectorAll('#sprayGroup .seg-btn').forEach(btn => {
  btn.onclick = () => { SFX.playUIClick(); game.sprayType = btn.dataset.val; syncSettingsUI(); saveSettings(); };
});
document.querySelectorAll('.fx-toggle').forEach(btn => {
  btn.onclick = () => {
    SFX.playUIClick();
    const k = btn.dataset.fx;
    if (k === 'dynres') { game.dynRes = game.dynRes === false; if (!game.dynRes && game.renderer) game.renderer.pfx.scale = 1.0; }
    else game.postFx[k] = game.postFx[k] === false;
    syncSettingsUI(); saveSettings();
  };
});

/* ============================================================================
   17. MAIN SIMULATION & RENDER LOOP (60 FPS + 30 Hz 5-Player P2P Sync)
============================================================================ */
function stepSimulation(dt) {
  game.simTime += dt;
  game.sprayCooldown = Math.max(0, game.sprayCooldown - dt);
  game.renderer.flashInt = Math.max(0, game.renderer.flashInt - dt * 22);

  if (NET.role === 'CLIENT') {
    if (game.me) {
      updateCommonEntityTimers(game.me, dt);
      if (!game.paused && !game.chatOpen && !game.consoleOpen) updatePlayer(game.me, dt);
    }
    const interp = clamp(dt * 18, 0, 1);
    const camEntC = getCameraEntity();
    for (const p of game.players) {
      if (p.isPlayer) continue;
      const ox = p.x, oz = p.z;
      p.x = lerp(p.x, p.netTx, interp);
      p.y = lerp(p.y, p.netTy, interp);
      p.z = lerp(p.z, p.netTz, interp);
      p.yaw = normAngle(p.yaw + normAngle(p.netYaw - p.yaw) * interp);
      p.pitch = lerp(p.pitch, p.netPitch, interp);
      p.muzzleTimer = Math.max(0, p.muzzleTimer - dt);
      p.hitFlash = Math.max(0, p.hitFlash - dt);
      if (p.alive && !p.crouching) {
        const moved = Math.hypot(p.x - ox, p.z - oz);
        if (moved / Math.max(0.001, dt) > 2.6 && moved < 2.5) {
          p.stepAcc = (p.stepAcc || 0) + moved;
          if (p.stepAcc >= 2.35) {
            p.stepAcc = 0;
            const d = camEntC ? dist3D(p.x, p.y, p.z, camEntC.x, camEntC.y, camEntC.z) : 99;
            if (d < 22) SFX.playFootstep(d * 1.15, game.map.getFloorTex ? game.map.getFloorTex(p.x, p.z, p.y) : 0);
            emitSoundPing('step', p.x, p.z, 24, p.id);
          }
        }
      }
    }
    if (game.bomb.state === 'PLANTED' && game.phase === 'LIVE') {
      const interval = clamp(game.bomb.timer / 35, 0.14, 1.0);
      game.bomb.beepAcc += dt;
      if (game.bomb.beepAcc >= interval) {
        game.bomb.beepAcc = 0;
        const camEnt = getCameraEntity();
        const d = dist3D(game.bomb.x, game.bomb.y, game.bomb.z, camEnt.x, camEnt.y + 1.5, camEnt.z);
        SFX.playBeep(2650, 0.08, d * 0.7);
        emitSoundPing('c4', game.bomb.x, game.bomb.z, 45);
      }
    }
    NET.snapAcc += dt;
    if (NET.snapAcc >= 0.033) { NET.snapAcc = 0; NET.sendClientState(); }
  } else {
    if (game.phase === 'FREEZE') {
      game.phaseTimer -= dt;
      if (game.phaseTimer <= 0) {
        game.phase = 'LIVE';
        game.phaseTimer = (game.gameMode === '1v1_inf' || game.gameMode === 'scoutz' || game.gameMode === 'awp_only') ? 75.0 : 105.0;
        SFX.playBeep(1200, 0.12, 0);
        addRadio('GO GO GO ! Le round commence !');
      }
    } else if (game.phase === 'LIVE') {
      if (game.gameMode === 'zombie' && !game.zombieOutbreakDone) {
        game.zombieOutbreakTimer -= dt;
        if (game.zombieOutbreakTimer <= 0) {
          game.zombieOutbreakDone = true;
          const aliveList = game.players.filter(pl => pl.alive);
          const alphaCount = aliveList.length >= 7 ? 2 : 1;
          for (let a = 0; a < alphaCount && aliveList.length > 1; a++) {
            const pick = aliveList.splice(randInt(0, aliveList.length - 1), 1)[0];
            infectPlayer(pick, null, true);
          }
          showBanner('☣ ZOMBIE OUTBREAK !', 'Survivez 90 secondes ou éliminez les Zombies !', 3.4);
          SFX.speakAnnounce('Zombie infection has started');
        }
      }
      if (game.gameMode !== 'dm') game.buyTimer = Math.max(0, game.buyTimer - dt);
      if (game.bomb.state !== 'PLANTED') {
        game.phaseTimer -= dt;
        if (game.phaseTimer <= 0) {
          if (isRespawnMode()) {
            const top = [...game.players].sort((a, b) => (game.gameMode === 'gungame' ? b.ggLevel - a.ggLevel : b.kills - a.kills))[0];
            game.phase = 'MATCH_END';
            game.phaseTimer = 8.0;
            showBanner(`🏆 FIN DU TEMPS — ${top ? top.name : 'MATCH'} GAGNE !`, `Votez la prochaine map [1-6]`, 8.0);
            SFX.playRoundStinger(top && top.isPlayer);
            finalizeMatchRanked(null, top ? top.id : -1, top ? `${top.kills} kills` : 'Temps écoulé');
            openMapVote();
          } else {
            endRound('CT', 'Temps écoulé !');
          }
        }
      }
    } else if (game.phase === 'ROUND_END') {
      game.phaseTimer -= dt;
      if (game.phaseTimer <= 0) {
        game.round++;
        startRound();
      }
    } else if (game.phase === 'MATCH_END') {
      game.phaseTimer -= dt;
      if (game.phaseTimer <= 0) {
        const winMap = pickWinningVoteMap();
        closeMapVote();
        if (winMap && winMap !== game.mapId) loadMap(winMap);
        initMatch();
      }
    }

    for (const p of game.players) {
      updateCommonEntityTimers(p, dt);
      if (!p.alive && !p.specCaster && isRespawnMode() && game.phase === 'LIVE') {
        p.respawnTimer -= dt;
        if (p.respawnTimer <= 0) respawnPlayer(p);
        continue;
      }
      if (p.isPlayer) {
        if (!game.paused && !game.chatOpen && !game.consoleOpen) updatePlayer(p, dt);
      } else if (p.isRemote) {
        if (isBombMode()) handlePlantOrDefuse(p, dt, p.remoteUsingE);
        if (p.alive && !p.crouching) {
          if (p._lastStepX !== undefined) {
            const moved = Math.hypot(p.x - p._lastStepX, p.z - p._lastStepZ);
            if (moved / Math.max(0.001, dt) > 2.6 && moved < 2.5) {
              p.stepAcc = (p.stepAcc || 0) + moved;
              if (p.stepAcc >= 2.35) {
                p.stepAcc = 0;
                const camEntH = getCameraEntity();
                const d = camEntH ? dist3D(p.x, p.y, p.z, camEntH.x, camEntH.y, camEntH.z) : 99;
                if (d < 22) SFX.playFootstep(d * 1.15, game.map.getFloorTex ? game.map.getFloorTex(p.x, p.z, p.y) : 0);
                emitSoundPing('step', p.x, p.z, 24, p.id);
              }
            }
          }
          p._lastStepX = p.x; p._lastStepZ = p.z;
        }
      } else {
        updateBot(p, dt);
      }
    }

    updateGrenades(dt);
    if (isBombMode()) {
      updateBombAndObjectives(dt);
      updateDroppedWeapons(dt);
    }

    if (NET.role === 'HOST') {
      NET.snapAcc += dt;
      if (NET.snapAcc >= 0.033) { NET.snapAcc = 0; NET.broadcastHostSnapshot(); }
      NET.pingAcc += dt;
      if (NET.pingAcc >= 2.0) {
        NET.pingAcc = 0;
        const nowT = performance.now();
        for (const peer of NET.peers.values()) {
          if (peer.connected) NET.sendEventTo(peer.cid, { type: 'PING', t: nowT, rtt: peer.rttMs });
        }
      }
    }
  }

  for (let i = game.tracers.length - 1; i >= 0; i--) {
    game.tracers[i].life -= dt;
    if (game.tracers[i].life <= 0) game.tracers.splice(i, 1);
  }
  for (let i = game.soundPings.length - 1; i >= 0; i--) {
    game.soundPings[i].life -= dt;
    if (game.soundPings[i].life <= 0) game.soundPings.splice(i, 1);
  }
  for (let i = game.particles.length - 1; i >= 0; i--) {
    const pt = game.particles[i];
    pt.life -= dt;
    pt.vy -= 14 * dt;
    pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.z += pt.vz * dt;
    if (pt.life <= 0) game.particles.splice(i, 1);
  }
  for (let i = game.shells.length - 1; i >= 0; i--) {
    const sh = game.shells[i];
    sh.life -= dt;
    sh.vy -= 16 * dt;
    sh.x += sh.vx * dt; sh.y += sh.vy * dt; sh.z += sh.vz * dt;
    sh.rot += dt * 14;
    const fy = game.map.getFloorY(sh.x, sh.z, sh.y + 0.3);
    if (sh.y < fy + 0.03) { sh.y = fy + 0.03; sh.vy = Math.abs(sh.vy) > 0.6 ? -sh.vy * 0.35 : 0; sh.vx *= 0.65; sh.vz *= 0.65; }
    if (sh.life <= 0) game.shells.splice(i, 1);
  }

  game.flashAlpha = Math.max(0, game.flashAlpha - dt * 0.42);
  game.damageAlpha = Math.max(0, game.damageAlpha - dt * 1.4);
  game.killFlashAlpha = Math.max(0, (game.killFlashAlpha || 0) - dt * 2.2);
  game.jumpThrowToast = Math.max(0, (game.jumpThrowToast || 0) - dt);
  game.fovKick = lerp(game.fovKick || 0, 0, clamp(dt * 14, 0, 1));
  game.dmgDirTimer = Math.max(0, game.dmgDirTimer - dt * 1.1);
  game.hitmarkerTimer = Math.max(0, game.hitmarkerTimer - dt);
  if (game.streakTimer > 0) {
    game.streakTimer -= dt;
    if (game.streakTimer <= 0) document.getElementById('streakToast').style.opacity = '0';
  }
  if (game.killerCardTimer > 0) {
    game.killerCardTimer -= dt;
    if (game.killerCardTimer <= 0) {
      const kc = document.getElementById('killerCard');
      if (kc) kc.classList.remove('open');
    }
  }
  if (game.eloToastTimer > 0) {
    game.eloToastTimer -= dt;
    if (game.eloToastTimer <= 0) {
      const et = document.getElementById('eloToast');
      if (et) et.classList.remove('open');
    }
  }
  if (game.achToastTimer > 0) {
    game.achToastTimer -= dt;
    if (game.achToastTimer <= 0) {
      const at = document.getElementById('achToast');
      if (at) at.classList.remove('open');
    }
  }
  if (game.pings && game.pings.length > 0) {
    for (let i = game.pings.length - 1; i >= 0; i--) {
      game.pings[i].life -= dt;
      if (game.pings[i].life <= 0) game.pings.splice(i, 1);
    }
  }
  if (game.nadeTrails && game.nadeTrails.length > 0) {
    for (let i = game.nadeTrails.length - 1; i >= 0; i--) {
      game.nadeTrails[i].life -= dt;
      if (game.nadeTrails[i].life <= 0) game.nadeTrails.splice(i, 1);
    }
  }
  // Record lightweight 20 Hz replay ring buffer during LIVE phase for End-of-Round Killcam!
  if (game.phase === 'LIVE' && game.started) {
    game._replayAcc = (game._replayAcc || 0) + dt;
    if (game._replayAcc >= 0.05) {
      game._replayAcc = 0;
      game.replayBuf.push({
        t: game.simTime,
        players: game.players.map(pl => ({
          id: pl.id, name: pl.name, team: pl.team, agentSkin: pl.agentSkin, isZombie: !!pl.isZombie,
          alive: pl.alive, x: pl.x, y: pl.y, z: pl.z, vx: pl.vx, vz: pl.vz,
          yaw: pl.yaw, pitch: pl.pitch, height: pl.height, crouching: pl.crouching,
          weapon: pl.weapon, scopeLevel: pl.scopeLevel || 0, muzzleTimer: pl.muzzleTimer, hitFlash: pl.hitFlash, hasC4: pl.hasC4, ggLevel: pl.ggLevel || 0
        })),
        tracers: game.tracers.slice(0, 8).map(tr => ({ ...tr })),
      });
      if (game.replayBuf.length > 64) game.replayBuf.shift();
    }
  }
  // Advance Slow-Mo Killcam Playback (0.48x cinema speed!)
  if (game.killcam && game.killcam.active) {
    game.killcam.playIdx += dt * 20 * 0.48;
    if (game.killcam.playIdx >= game.killcam.frames.length - 1) {
      stopKillcamReplay();
    }
  }
  if (game.bannerTimer > 0) {
    game.bannerTimer -= dt;
    if (game.bannerTimer <= 0) {
      DOM.bannerMain.style.display = 'none';
      DOM.bannerSub.style.display = 'none';
    }
  }
}

function startKillcamReplay() {
  if (!game.replayBuf || game.replayBuf.length < 10 || !game.lastKillMeta) return;
  if (game.simTime - game.lastKillMeta.at > 2.4) return;
  const frames = game.replayBuf.slice(-46);
  if (frames.length < 8) return;
  game.killcam = {
    active: true,
    frames,
    playIdx: 0,
    killerId: game.lastKillMeta.killerId,
    killerName: game.lastKillMeta.killerName,
    victimName: game.lastKillMeta.victimName,
    wId: game.lastKillMeta.wId,
    hs: !!game.lastKillMeta.hs,
  };
  const bar = document.getElementById('killcamBar');
  const txt = document.getElementById('killcamText');
  if (txt) {
    const wn = (WEAPONS[game.killcam.wId] && (WEAPONS[game.killcam.wId].short || WEAPONS[game.killcam.wId].name)) || game.killcam.wId;
    txt.textContent = `🎬 RALENTI KILLCAM • ${fmtPlayerName(game.killcam.killerName)} ▸ ${fmtPlayerName(game.killcam.victimName)} (${wn}${game.killcam.hs ? ' • HS' : ''})`;
  }
  if (bar) bar.classList.add('open');
}

function stopKillcamReplay() {
  if (game.killcam) game.killcam.active = false;
  const bar = document.getElementById('killcamBar');
  if (bar) bar.classList.remove('open');
}

function collectDynamicLights() {
  const R = game.renderer;
  const out = R.dynLights;
  out.length = 0;
  if (!game.started || game.gfxQuality === 'perf') return;
  const camEnt = getCameraEntity();
  const cx = camEnt.x, cy = camEnt.y + 1.5, cz = camEnt.z;
  const fp = R.flashPos;
  for (const p of game.players) {
    if (!p.alive || p.muzzleTimer <= 0 || p.id === camEnt.id) continue;
    const w = WEAPONS[p.weapon];
    if (!w || w.melee || w.grenade || (p.silenced && w.canSilence)) continue;
    const e = getEyePos(p);
    const fx = e.x + Math.sin(p.yaw) * 0.8, fz = e.z - Math.cos(p.yaw) * 0.8, fy = e.y - 0.15;
    if (R.flashInt > 0.5 && Math.abs(fp[0] - e.x) + Math.abs(fp[2] - e.z) < 0.6) continue;
    out.push({ x: fx, y: fy, z: fz, i: 2.4, r: 1.0, g: 0.66, b: 0.28, d: dist3D(fx, fy, fz, cx, cy, cz) });
  }
  if (game.fires && game.fires.length > 0) {
    for (const f of game.fires) {
      const flick = 2.6 + Math.sin(game.simTime * 19 + f.x * 3) * 0.55;
      out.push({ x: f.x, y: f.y + 0.9, z: f.z, i: flick, r: 1.0, g: 0.42, b: 0.10, d: dist3D(f.x, f.y, f.z, cx, cy, cz) - 4 });
    }
  }
  if (game.bomb && game.bomb.state === 'PLANTED' && game.bomb.beepAcc < 0.14) {
    const b = game.bomb;
    out.push({ x: b.x, y: b.y + 0.35, z: b.z, i: 1.8, r: 1.0, g: 0.12, b: 0.08, d: dist3D(b.x, b.y, b.z, cx, cy, cz) - 6 });
  }
  if (game.mapId === 'de_dust2' && out.length < 4) {
    const lanterns = [
      { x: -30.5, y: 4.5, z:  6.2, i: 1.5, r: 1.0, g: 0.68, b: 0.32 }, // Upper Tunnels
      { x: -14.0, y: 3.9, z: -6.5, i: 1.3, r: 1.0, g: 0.66, b: 0.30 }, // Lower Tunnels
      { x:  32.2, y: 4.2, z: 16.8, i: 1.3, r: 1.0, g: 0.72, b: 0.38 }, // Long Doors
    ];
    for (const L of lanterns) {
      const d = dist3D(L.x, L.y, L.z, cx, cy, cz);
      if (d < 26) out.push({ x: L.x, y: L.y, z: L.z, i: L.i, r: L.r, g: L.g, b: L.b, d: d + 12 });
    }
  }
  if (out.length > 4) out.sort((a, b) => a.d - b.d);
}

function renderScene() {
  collectDynamicLights();
  renderSceneInner();
  game.renderer.endFrame();
}

function renderSceneInner() {
  const R = game.renderer;
  const nowSec = performance.now() * 0.001;
  let camX, camY, camZ, camYaw, camPitch, fov = game.fov || 78;

  const drawSkylineDomes = () => {
    if (!game.map.domes) return;
    for (const d of game.map.domes) {
      R.drawSphere(d.x, d.y, d.z, 0, 0, 0, d.r * 2, d.r * 1.55, d.r * 2, d.col[0], d.col[1], d.col[2], 1, 0, 0.25);
      R.drawCyl(d.x, d.y + d.r * 1.05, d.z, Math.PI * 0.5, 0, 0, 0.16, 0.16, 1.3, 0.92, 0.76, 0.34, 1, 0, 1.6);
    }
  };

  // 🛠️ Live 3D Forge / Hammer Lite Map Editor Viewport!
  if (game.forgeOpen) {
    const fc = FORGE.cam;
    R.renderShadowPass(null, game.map.palms, nowSec);
    R.beginFrame(fc.x, fc.y, fc.z, fc.yaw, fc.pitch, 68, nowSec);
    drawSkylineDomes();
    for (const palm of game.map.palms) R.drawPalmTree(palm, nowSec);
    FORGE.renderEditorOverlays(R, nowSec);
    return;
  }

  if (!game.started) {
    const mc = (game.map && game.map.menuCam) || { r: 26, cx: 4, cy: 12.5, cz: -6, lx: 6, ly: 2.0, lz: -12 };
    const t = nowSec * 0.20;
    camX = Math.cos(t) * mc.r + mc.cx;
    camY = mc.cy + Math.sin(t * 1.7) * 1.8;
    camZ = Math.sin(t) * mc.r + mc.cz;
    camYaw = Math.atan2(mc.lx - camX, -(mc.lz - camZ));
    camPitch = Math.atan2(mc.ly - camY, Math.hypot(mc.lx - camX, mc.lz - camZ));
    R.renderShadowPass(null, game.map.palms, nowSec);
    R.beginFrame(camX, camY, camZ, camYaw, camPitch, 68, nowSec);
    drawSkylineDomes();
    for (const palm of game.map.palms) R.drawPalmTree(palm, nowSec);
    // Live 3D Rotating Agent / Weapon / Skin / Knife Showcase when browsing Options!
    if (typeof currentTab !== 'undefined' && currentTab === 'options') {
      const sw = game.showcaseWeapon || 'agent';
      if (sw === 'agent') {
        const gl = R.gl;
        gl.clear(gl.DEPTH_BUFFER_BIT);
        const w = R.canvas.width, h = R.canvas.height;
        mat4Perspective(R.proj, 46 * DEG2RAD, w / Math.max(1, h), 0.05, 20);
        mat4LookAt(R.view, 0, 1.05, 3.1, -0.75, 0.95, 0, 0, 1, 0);
        mat4Mul(R.vp, R.proj, R.view);
        gl.uniform3f(R.loc.uCamPos, 0, 1.05, 3.1);
        gl.uniform1f(R.loc.uFogDensity, 0);
        gl.uniform1f(R.loc.uShadowMode, 0);
        const nickEl = document.getElementById('nickInput');
        const demoName = (nickEl && nickEl.value) ? nickEl.value : (game.playerName || 'Vous');
        const demoSkinKey = getActivePlayerAgentSkinKey();
        const demoAgent = {
          id: 99, name: demoName, alive: true, isPlayer: true, team: game.playerTeam || 'CT',
          agentSkin: demoSkinKey, isZombie: false,
          x: -1.45, y: 0, z: 0, vx: 0, vz: 0, yaw: nowSec * 0.85, pitch: 0,
          crouching: false, hasC4: false, weapon: 'ak47', scopeLevel: 0,
          muzzleTimer: 0, hitFlash: 0, ggLevel: 0
        };
        R.drawCharacter(demoAgent, nowSec);
      } else {
        const demoP = {
          alive: true, isPlayer: true, team: game.playerTeam || 'CT',
          agentSkin: getActivePlayerAgentSkinKey(), weapon: sw, isZombie: false,
          vx: 0, vz: 0, onGround: true, reloading: false, reloadProgress: 0,
          recoilKick: 0, fireCooldown: 0, muzzleTimer: 0, knifeSwing: 0, knifeHeavy: false,
          equipTimer: 0, inspectTimer: 1.5 - (nowSec * 0.65 % 1.5),
          scopeLevel: 0, silenced: (sw === 'm4a1' || sw === 'usp'),
          swayX: -0.26, swayY: 0.02, strafeRoll: 0, landDip: 0, ggLevel: 0, ammo: { elites: 30 }
        };
        R.drawViewmodel(demoP, nowSec);
      }
    }
    return;
  }

  // Slow-Mo End-of-Round Killcam Replay Pose Interpolation
  let renderPlayers = game.players;
  let renderTracers = game.tracers;
  let camEnt = getCameraEntity();
  let isKillcam = false;
  if (game.killcam && game.killcam.active && game.killcam.frames.length >= 2) {
    const kc = game.killcam;
    const i0 = clamp(Math.floor(kc.playIdx), 0, kc.frames.length - 2);
    const frac = clamp(kc.playIdx - i0, 0, 1);
    const f0 = kc.frames[i0], f1 = kc.frames[i0 + 1];
    renderPlayers = f0.players.map((p0, idx) => {
      const p1 = f1.players[idx] || p0;
      return {
        ...p0,
        x: lerp(p0.x, p1.x, frac), y: lerp(p0.y, p1.y, frac), z: lerp(p0.z, p1.z, frac),
        yaw: normAngle(p0.yaw + normAngle(p1.yaw - p0.yaw) * frac),
        pitch: lerp(p0.pitch, p1.pitch, frac),
        height: lerp(p0.height || 1.82, p1.height || 1.82, frac),
        alive: frac < 0.5 ? p0.alive : p1.alive,
      };
    });
    renderTracers = f1.tracers || f0.tracers || [];
    const kEnt = renderPlayers.find(pl => pl.id === kc.killerId);
    if (kEnt) {
      camEnt = kEnt;
      isKillcam = true;
    }
  }

  const inFreeCam = !!(isSpectatingNow() && game.specFreeCam && !isKillcam);
  const eye = getEyePos(camEnt);
  const wDef = WEAPONS[camEnt.weapon];
  if (inFreeCam) {
    camX = game.freeCam.x; camY = game.freeCam.y; camZ = game.freeCam.z;
    camYaw = game.freeCam.yaw; camPitch = clamp(game.freeCam.pitch, -1.48, 1.48);
    fov = game.fov || 78;
  } else {
    camX = eye.x; camY = eye.y; camZ = eye.z;
    camYaw = camEnt.yaw + (camEnt.punchYaw || 0);
    camPitch = clamp(camEnt.pitch + (camEnt.punchPitch || 0), -1.48, 1.48);
    if (camEnt.scopeLevel === 1) fov = (wDef && wDef.augZoom) ? Math.round(fov * 0.62) : 34;
    else if (camEnt.scopeLevel === 2) fov = 14;
    else fov += (game.fovKick || 0);
  }

  // Third-Person Camera [F5] (auto-switches back to 1st-person while scoped, Free-Cam, or Killcam!)
  const isTPS = !!(game.thirdPerson && !inFreeCam && !isKillcam && camEnt.alive && camEnt.scopeLevel === 0);
  if (isTPS) {
    const cp = Math.cos(camPitch), sp = Math.sin(camPitch);
    const fwdX = Math.sin(camYaw) * cp, fwdY = sp, fwdZ = -Math.cos(camYaw) * cp;
    const rightX = Math.cos(camYaw), rightZ = Math.sin(camYaw);
    const ancX = eye.x, ancY = eye.y + 0.14, ancZ = eye.z;
    const desX = ancX - fwdX * 3.1 + rightX * 0.48;
    const desY = ancY - fwdY * 3.1 + 0.22;
    const desZ = ancZ - fwdZ * 3.1 + rightZ * 0.48;
    const rx = desX - ancX, ry = desY - ancY, rz = desZ - ancZ;
    const maxD = Math.hypot(rx, ry, rz) || 1;
    const hitD = raycastWorld(ancX, ancY, ancZ, rx / maxD, ry / maxD, rz / maxD, maxD, game.map);
    const safeD = Math.max(0.45, Math.min(maxD, hitD - 0.32));
    camX = ancX + (rx / maxD) * safeD;
    camY = ancY + (ry / maxD) * safeD;
    camZ = ancZ + (rz / maxD) * safeD;
    const floorY = game.map.getFloorY(camX, camZ, ancY);
    if (camY < floorY + 0.28) camY = floorY + 0.28;
  }
  game._camX = camX; game._camY = camY; game._camZ = camZ;

  R.renderShadowPass(renderPlayers, game.map.palms, game.simTime);
  R.beginFrame(camX, camY, camZ, camYaw, camPitch, fov, game.simTime);

  drawSkylineDomes();
  for (const palm of game.map.palms) R.drawPalmTree(palm, game.simTime);

  // Wall Spray Logos [V]
  for (const sp of game.sprays) R.drawSprayDecal(sp);

  // Dropped Primary & Secondary Weapons on Ground
  for (const dw of game.droppedWeapons) R.drawDroppedWeapon(dw, game.simTime);

  for (const dc of game.decals) {
    R.drawSphere(dc.x, dc.y, dc.z, 0, 0, 0, 0.13, 0.13, 0.13, 0.08, 0.07, 0.06, 0.88, 1);
  }
  for (const sh of game.shells) {
    R.drawCyl(sh.x, sh.y, sh.z, sh.rot, sh.rot * 0.7, 0, 0.022, 0.022, 0.068, 0.96, 0.80, 0.30, clamp(sh.life * 2, 0, 1), 0, 1.8);
  }
  const moteCol = (game.map.theme && game.map.theme.dustCol) || [1.0, 0.94, 0.76];
  const isSnow = (game.mapId === 'fy_iceworld');
  for (const m of game.dustMotes) {
    const mx = m.x + Math.sin(game.simTime * 0.35 + m.ph) * 1.4;
    const my = isSnow ? (1.0 + ((m.y - game.simTime * 0.85 + 64) % 6.8)) : (m.y + Math.cos(game.simTime * 0.25 + m.ph) * 0.45);
    const sz = isSnow ? 0.085 : 0.065;
    R.drawSphere(mx, my, m.z, 0, 0, 0, sz, sz, sz, moteCol[0], moteCol[1], moteCol[2], isSnow ? 0.52 : 0.30, 1);
  }

  for (const p of renderPlayers) {
    if (p.id === camEnt.id && p.alive && !isTPS && !inFreeCam) continue;
    R.drawCharacter(p, game.simTime);
  }

  if (game.bomb.state === 'DROPPED' || game.bomb.state === 'PLANTED') {
    const b = game.bomb;
    R.drawCube(b.x, b.y + 0.07, b.z, 0, 0.4, 0, 0.32, 0.14, 0.24, 0.68, 0.56, 0.24, 1, 0, 0.45);
    const blink = game.bomb.state === 'PLANTED' && (game.bomb.beepAcc < 0.12);
    R.drawSphere(b.x, b.y + 0.16, b.z, 0, 0, 0, 0.09, 0.06, 0.09, blink ? 1.0 : 0.35, 0.08, 0.08, 1, 1);
    if (blink) {
      R.drawSphere(b.x, b.y + 0.17, b.z, 0, 0, 0, 0.28, 0.28, 0.28, 1.0, 0.18, 0.12, 0.28, 1);
    }
  }

  for (const g of game.grenades) {
    const c = g.type === 'he' ? [0.22, 0.36, 0.20] : (g.type === 'flash' ? [0.85, 0.87, 0.90] : (g.type === 'molotov' ? [0.82, 0.36, 0.12] : [0.44, 0.52, 0.46]));
    if (g.type === 'he') {
      R.drawSphere(g.x, g.y, g.z, game.simTime * 8, game.simTime * 6, 0, 0.17, 0.22, 0.17, c[0], c[1], c[2], 1, 0, 0.9);
    } else if (g.type === 'molotov') {
      R.drawCyl(g.x, g.y, g.z, game.simTime * 10, game.simTime * 7, 0, 0.12, 0.12, 0.26, c[0], c[1], c[2], 1, 0, 1.4);
      R.drawSphere(g.x, g.y + 0.15, g.z, 0, 0, 0, 0.14, 0.18, 0.14, 1.0, 0.62, 0.12, 0.92, 1);
    } else {
      R.drawCyl(g.x, g.y, g.z, game.simTime * 8, game.simTime * 6, 0, 0.13, 0.13, 0.24, c[0], c[1], c[2], 1, 0, 1.2);
    }
  }

  // 🔥 Volumetric Molotov / Incendiary Fire Zones (extinguished instantly by Smokes!)
  if (game.fires && game.fires.length > 0) {
    for (const f of game.fires) {
      const fade = clamp(f.life / 1.2, 0, 1);
      const rad = f.radius * (0.85 + 0.15 * fade);
      // Charred scorch floor glow
      R.drawSphere(f.x, f.y + 0.04, f.z, 0, 0, 0, rad * 1.95, 0.06, rad * 1.95, 0.22, 0.07, 0.02, 0.72 * fade, 1);
      // 11 flickering layered volumetric flames
      for (let fi = 0; fi < 11; fi++) {
        const ang = fi * 2.399 + f.x;
        const dist = (fi === 0) ? 0 : (rad * (0.28 + ((fi * 37) % 100) / 145));
        const fx = f.x + Math.cos(ang) * dist;
        const fz = f.z + Math.sin(ang) * dist;
        const flick = Math.sin(game.simTime * 16 + fi * 2.1);
        const fh = (0.72 + (fi % 3) * 0.28 + flick * 0.18) * fade;
        const fw = (0.58 + (fi % 4) * 0.14) * fade;
        R.drawSphere(fx, f.y + fh * 0.42, fz, 0, game.simTime * 2 + fi, 0, fw, fh, fw, 1.0, 0.30 + (fi % 3) * 0.14, 0.05, 0.86 * fade, 1);
        R.drawSphere(fx, f.y + fh * 0.68, fz, 0, -game.simTime * 3 + fi, 0, fw * 0.56, fh * 0.65, fw * 0.56, 1.0, 0.82, 0.22, 0.88 * fade, 1);
      }
    }
  }

  // 📍 3D Tactical Team Pings (Middle-Click / H)
  if (game.pings && game.pings.length > 0) {
    for (const pg of game.pings) {
      if (!isFFA() && pg.team && pg.team !== game.playerTeam) continue;
      const a = clamp(pg.life / 1.0, 0, 1);
      const col = pg.kind === 'enemy' ? [1.0, 0.22, 0.20] : (pg.kind === 'bomb' ? [1.0, 0.76, 0.15] : [0.28, 0.85, 1.0]);
      const bob = Math.sin(game.simTime * 6.5) * 0.12;
      // Vertical translucent beacon beam + rotating diamond
      R.drawCyl(pg.x, pg.y + 1.4, pg.z, Math.PI * 0.5, 0, 0, 0.09, 0.09, 2.8, col[0], col[1], col[2], 0.42 * a, 1);
      R.drawCube(pg.x, pg.y + 0.55 + bob, pg.z, 0.78, game.simTime * 3.0, 0.78, 0.26, 0.26, 0.26, col[0], col[1], col[2], 0.94 * a, 1);
      R.drawSphere(pg.x, pg.y + 0.05, pg.z, 0, 0, 0, 0.72, 0.05, 0.72, col[0], col[1], col[2], 0.45 * a, 1);
    }
  }

  // 100% OPAQUE Dense Volumetric Smoke Clouds (14 tightly packed puffs — ZERO see-through!)
  for (const s of game.smokes) {
    const fade = s.life > 2.6 ? 1.0 : clamp(s.life / 2.6, 0, 1);
    const r = s.radius;
    const puffs = [
      [0,        1.45, 0,        1.32],
      [ r*0.46,  0.95,  r*0.28,  1.06],
      [-r*0.46,  0.95, -r*0.28,  1.06],
      [ r*0.32,  1.00, -r*0.44,  1.04],
      [-r*0.32,  1.00,  r*0.44,  1.04],
      [ r*0.56,  1.65,  0,       0.98],
      [-r*0.56,  1.65,  0,       0.98],
      [0,        1.65,  r*0.54,  0.98],
      [0,        1.65, -r*0.54,  0.98],
      [0,        2.65,  0,       1.08],
      [ r*0.34,  2.45,  r*0.28,  0.92],
      [-r*0.34,  2.45, -r*0.28,  0.92],
      [ r*0.28,  0.55,  r*0.22,  0.95],
      [-r*0.28,  0.55, -r*0.22,  0.95],
    ];
    for (let i = 0; i < puffs.length; i++) {
      const o = puffs[i];
      const wobble = Math.sin(game.simTime * 0.75 + i * 1.9) * 0.11;
      const sz = r * o[3] * 1.22;
      const shade = 0.72 + (i % 4) * 0.035;
      R.drawSphere(
        s.x + o[0] + wobble,
        s.y + o[1] + wobble * 0.3,
        s.z + o[2] - wobble,
        0, game.simTime * 0.08 + i, 0,
        sz, sz * 0.88, sz,
        shade, shade * 0.99, shade * 0.96,
        fade, 0, 0.0
      );
    }
  }

  for (const tr of renderTracers) {
    const mx = (tr.x1 + tr.x2) * 0.5, my = (tr.y1 + tr.y2) * 0.5, mz = (tr.z1 + tr.z2) * 0.5;
    const dx = tr.x2 - tr.x1, dy = tr.y2 - tr.y1, dz = tr.z2 - tr.z1;
    const len = Math.hypot(dx, dy, dz);
    if (len < 0.1) continue;
    const yaw = Math.atan2(dx, -dz);
    const pitch = Math.atan2(dy, Math.hypot(dx, dz));
    R.drawCyl(mx, my, mz, pitch, -yaw, 0, 0.022, 0.022, len, tr.col[0], tr.col[1], tr.col[2], tr.life / tr.maxLife * 0.85, 1);
  }

  for (const pt of game.particles) {
    const a = clamp(pt.life / pt.maxLife, 0, 1);
    R.drawSphere(pt.x, pt.y, pt.z, 0, 0, 0, pt.size * 1.15, pt.size * 1.15, pt.size * 1.15, pt.r, pt.g, pt.b, a, 1);
  }

  // 🎥 SPECTATOR PRO: WebGL Through-Wall X-Ray Silhouettes + 3D Aim Sightlines
  const specXrayActive = !!(isSpectatingNow() && game.specXray && !isKillcam);
  if (specXrayActive) {
    const gl = R.gl;
    // 1) Through-wall glowing team silhouettes (drawn ONLY where occluded by walls via gl.GREATER!)
    gl.depthMask(false);
    gl.depthFunc(gl.GREATER);
    for (const p of renderPlayers) {
      if (!p.alive || (!inFreeCam && p.id === camEnt.id)) continue;
      R.drawCharacterXray(p, game.simTime);
    }
    gl.depthFunc(gl.LESS);
    gl.depthMask(true);

    // 2) Crisp team-colored 3D sightlines showing where each player is aiming!
    for (const p of renderPlayers) {
      if (!p.alive || (!inFreeCam && p.id === camEnt.id)) continue;
      const pe = getEyePos(p);
      const cp = Math.cos(p.pitch || 0), sp = Math.sin(p.pitch || 0);
      const dx = Math.sin(p.yaw) * cp, dy = sp, dz = -Math.cos(p.yaw) * cp;
      const maxRay = Math.min(26, raycastWorld(pe.x, pe.y, pe.z, dx, dy, dz, 26, game.map));
      if (maxRay > 0.6) {
        const mx = pe.x + dx * (maxRay * 0.5), my = pe.y + dy * (maxRay * 0.5), mz = pe.z + dz * (maxRay * 0.5);
        const col = p.isZombie ? [0.30, 0.96, 0.36] : (p.team === 'CT' ? [0.22, 0.80, 1.0] : [1.0, 0.56, 0.16]);
        R.drawCyl(mx, my, mz, p.pitch || 0, -p.yaw, 0, 0.016, 0.016, maxRay, col[0], col[1], col[2], 0.42, 1);
      }
    }
  }

  // ☄️ 3D GRENADE TRAJECTORIES (Spectator Pro [G] OR Console `sv_grenade_trajectory 1`)
  const showNadeTrails = !!((isSpectatingNow() && game.specTrails) || game.svGrenadeTraj);
  if (showNadeTrails) {
    const trailColOf = (tp) => tp === 'he' ? [1.0, 0.28, 0.20] : (tp === 'flash' ? [1.0, 0.96, 0.42] : (tp === 'molotov' ? [1.0, 0.48, 0.10] : [0.42, 0.92, 1.0]));
    const drawTrail3D = (pts, col, alpha) => {
      if (!pts || pts.length < 2) return;
      for (let k = 0; k < pts.length - 1; k++) {
        const a = pts[k], b = pts[k + 1];
        const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
        const len = Math.hypot(dx, dy, dz);
        if (len < 0.04) continue;
        const yaw = Math.atan2(dx, -dz);
        const pitch = Math.atan2(dy, Math.hypot(dx, dz));
        R.drawCyl((a.x + b.x) * 0.5, (a.y + b.y) * 0.5, (a.z + b.z) * 0.5, pitch, -yaw, 0, 0.036, 0.036, len, col[0], col[1], col[2], alpha, 1);
        if (b.b) R.drawSphere(b.x, b.y, b.z, 0, 0, 0, 0.15, 0.15, 0.15, col[0], col[1], col[2], Math.min(1, alpha + 0.18), 1);
      }
    };
    for (const g of game.grenades) {
      if (g.trail && g.trail.length >= 2) drawTrail3D(g.trail, trailColOf(g.type), 0.92);
    }
    for (const tr of game.nadeTrails) {
      const a = clamp(tr.life / 2.5, 0, 1) * 0.78;
      drawTrail3D(tr.pts, trailColOf(tr.type), a);
    }
    // Live Throw Preview Arc when holding a grenade with `sv_grenade_trajectory 1`
    if (game.svGrenadeTraj && game.me && game.me.alive && WEAPONS[game.me.weapon] && WEAPONS[game.me.weapon].grenade) {
      const mp = game.me;
      const mode = (mp.nadePin && mp.nadePin.mode) || 'long';
      const pe = getEyePos(mp);
      const cp = Math.cos(mp.pitch), sp = Math.sin(mp.pitch);
      const pitchAdd = (mode === 'short') ? 0.20 : (mode === 'medium' ? 0.18 : 0.15);
      const dx0 = Math.sin(mp.yaw) * cp, dy0 = sp + pitchAdd, dz0 = -Math.cos(mp.yaw) * cp;
      const dl = Math.hypot(dx0, dy0, dz0) || 1;
      const spd = (mode === 'short') ? 8.2 : (mode === 'medium' ? 14.6 : 21.8);
      let px = pe.x + (dx0 / dl) * 0.45, py = pe.y - 0.04 + (dy0 / dl) * 0.28, pz = pe.z + (dz0 / dl) * 0.45;
      let vx = (dx0 / dl) * spd, vy = (dy0 / dl) * spd, vz = (dz0 / dl) * spd;
      const prevPts = [{ x: px, y: py, z: pz, b: false }];
      const stepDt = 0.05;
      for (let s = 0; s < 32; s++) {
        vy -= 18.5 * stepDt;
        let bnc = false;
        const nx = px + vx * stepDt, nz = pz + vz * stepDt;
        if (collidesHorizontal(nx, py, pz, 0.14, 0.25, game.map)) { vx *= -0.52; vz *= 0.84; bnc = true; } else px = nx;
        if (collidesHorizontal(px, py, nz, 0.14, 0.25, game.map)) { vz *= -0.52; vx *= 0.84; bnc = true; } else pz = nz;
        py += vy * stepDt;
        const fy = game.map.getFloorY(px, pz, py + 0.35);
        if (py <= fy + 0.12) { py = fy + 0.12; if (Math.abs(vy) > 1.35) { vy = -vy * 0.42; bnc = true; } else vy = 0; vx *= 0.68; vz *= 0.68; }
        prevPts.push({ x: px, y: py, z: pz, b: bnc });
      }
      drawTrail3D(prevPts, trailColOf(mp.weapon), 0.65);
    }
  }

  // Save world VP matrix for 3D Ping & Spectator X-Ray screen projection before viewmodel overwrites R.vp
  game._worldVP = new Float32Array(R.vp);

  if (!isTPS && !inFreeCam) R.drawViewmodel(camEnt, game.simTime);
}

function updatePingHUD() {
  const layer = document.getElementById('pingLayer');
  if (!layer) return;
  if (!game.started || game.paused || !game.pings || game.pings.length === 0 || !game._worldVP) {
    if (layer.childElementCount > 0) layer.innerHTML = '';
    return;
  }
  const m = game._worldVP;
  const W = window.innerWidth, H = window.innerHeight;
  const camEnt = getCameraEntity();
  let html = '';
  for (const pg of game.pings) {
    if (!isFFA() && pg.team && pg.team !== game.playerTeam) continue;
    const px = pg.x, py = pg.y + 1.25, pz = pg.z;
    const cx = m[0] * px + m[4] * py + m[8] * pz + m[12];
    const cy = m[1] * px + m[5] * py + m[9] * pz + m[13];
    const cw = m[3] * px + m[7] * py + m[11] * pz + m[15];
    if (cw <= 0.1) continue;
    const sx = (cx / cw * 0.5 + 0.5) * W;
    const sy = (1 - (cy / cw * 0.5 + 0.5)) * H;
    if (sx < -60 || sx > W + 60 || sy < -40 || sy > H + 40) continue;
    const d = camEnt ? Math.round(dist3D(px, py, pz, camEnt.x, camEnt.y + 1.5, camEnt.z)) : 0;
    const cls = pg.kind === 'enemy' ? 'enemy' : (pg.kind === 'bomb' ? 'bomb' : 'spot');
    const ico = pg.kind === 'enemy' ? '⚠️' : (pg.kind === 'bomb' ? '💣' : '📍');
    html += `<div class="ping-tag ${cls}" style="left:${sx.toFixed(1)}px;top:${sy.toFixed(1)}px;">${ico} ${pg.label} • ${d}m</div>`;
  }
  layer.innerHTML = html;
}

// 🎥 Spectator Pro X-Ray Overhead Nameplates (Name, HP Bar & Equipped Weapon)
function updateSpecXrayHUD() {
  const layer = document.getElementById('specXrayLayer');
  if (!layer) return;
  const active = !!(isSpectatingNow() && game.specXray && !game.paused && game._worldVP && !(game.killcam && game.killcam.active));
  if (!active) {
    if (layer.childElementCount > 0) layer.innerHTML = '';
    return;
  }
  const m = game._worldVP;
  const W = window.innerWidth, H = window.innerHeight;
  const camEnt = getCameraEntity();
  let html = '';
  for (const pl of game.players) {
    if (!pl.alive || (!game.specFreeCam && camEnt && pl.id === camEnt.id)) continue;
    const px = pl.x, py = pl.y + (pl.height || 1.82) + 0.42, pz = pl.z;
    const cx = m[0] * px + m[4] * py + m[8] * pz + m[12];
    const cy = m[1] * px + m[5] * py + m[9] * pz + m[13];
    const cw = m[3] * px + m[7] * py + m[11] * pz + m[15];
    if (cw <= 0.2) continue;
    const sx = (cx / cw * 0.5 + 0.5) * W;
    const sy = (1 - (cy / cw * 0.5 + 0.5)) * H;
    if (sx < -80 || sx > W + 80 || sy < -40 || sy > H + 40) continue;
    const cls = pl.isZombie ? 'zm' : (pl.team === 'CT' ? 'ct' : 't');
    const wShort = (WEAPONS[pl.weapon] && (WEAPONS[pl.weapon].short || WEAPONS[pl.weapon].name)) || pl.weapon;
    const hpPct = clamp((pl.hp / (pl.isZombie ? 550 : 100)) * 100, 0, 100);
    html += `<div class="xray-tag ${cls}" style="left:${sx.toFixed(1)}px;top:${sy.toFixed(1)}px;"><div>${fmtPlayerName(pl.name)} <span style="opacity:0.85;">${Math.max(0, Math.round(pl.hp))}</span> • <span style="color:#fff2a8;">${wShort}</span></div><div class="xray-hp-bg"><div class="xray-hp-fill" style="width:${hpPct.toFixed(0)}%;"></div></div></div>`;
  }
  layer.innerHTML = html;
}

function frame(now) {
  requestAnimationFrame(frame);
  if (window.ACTIVE_GAME && window.ACTIVE_GAME !== 'cs') {
    game.lastTime = now;
    return;
  }
  if (!game.lastTime) game.lastTime = now;
  const rawDt = Math.max(0.001, (now - game.lastTime) / 1000);
  const dt = clamp(rawDt, 0.001, 0.05);
  game.lastTime = now;
  game.frameMs = lerp(game.frameMs, rawDt * 1000, 0.12);
  game.fpsSmooth = lerp(game.fpsSmooth, 1 / rawDt, 0.12);

  if (game.forgeOpen) {
    FORGE.updateCamera(dt);
  } else if (game.started && (!game.paused || NET.role !== 'SOLO')) {
    const steps = (NET.role === 'SOLO' && game.timeScale > 1) ? 3 : 1;
    for (let s = 0; s < steps; s++) stepSimulation(dt);
    updateFreeCam(dt);
    updateHUD();
    drawRadar();
    if (game.scoreboardOpen) renderScoreboard();
  }
  drawSoundVisualizer();

  // Opaque full-screen grey veil when camera is inside a smoke cloud (zero inside-smoke X-ray while playing!)
  const smokeOv = document.getElementById('smokeOverlay');
  if (smokeOv) {
    let smDens = 0;
    if (game.started && !game.forgeOpen && game.smokes.length > 0 && !(isSpectatingNow() && game.specFreeCam)) {
      const camEnt = getCameraEntity();
      const eye = getEyePos(camEnt);
      const sx = (game._camX !== undefined) ? game._camX : eye.x;
      const sy = (game._camY !== undefined) ? game._camY : eye.y;
      const sz = (game._camZ !== undefined) ? game._camZ : eye.z;
      smDens = Math.max(getSmokeDensityAt(sx, sy, sz, game.smokes), getSmokeDensityAt(eye.x, eye.y, eye.z, game.smokes));
    }
    smokeOv.style.opacity = (smDens * 0.99).toFixed(3);
  }

  DOM.flashOverlay.style.opacity = ((game.renderer && game.renderer.pfx && game.renderer.pfx.active) ? 0 : game.flashAlpha).toFixed(3);
  DOM.damageVignette.style.boxShadow = `inset 0 0 100px rgba(210, 18, 18, ${(game.damageAlpha * 0.75).toFixed(3)})`;
  const kfEl = document.getElementById('killFlash');
  if (kfEl) kfEl.style.boxShadow = `inset 0 0 85px rgba(255, 224, 96, ${((game.killFlashAlpha || 0) * 0.45).toFixed(3)})`;
  DOM.hitmarker.style.opacity = game.hitmarkerTimer > 0 ? '1' : '0';
  DOM.hitmarker.querySelector('path').setAttribute('stroke', game.hitmarkerHS ? '#ffd54a' : '#ffffff');

  if (game.started && !game.paused) autoQualityGuard(rawDt);
  renderScene();
  updatePingHUD();
  updateSpecXrayHUD();
}

// v28.0-lab: Smart 2-second real FPS guard ("Mode Lycée / Perf auto") —
// measures true rendered FPS over 2.0 continuous seconds and only steps quality down if < 28 FPS,
// while strictly respecting any manual user quality selection (game.gfxUserPinned).
function autoQualityGuard(rawDt) {
  if (game.autoQuality === false || game.gfxUserPinned || document.hidden || game.gfxQuality === 'perf' || game.renderScaleFixed) {
    game._fpsWinT = 0; game._fpsWinFrames = 0; return;
  }
  const R = game.renderer;
  const P = R && R.pfx;
  const dt = Math.min(Math.max(rawDt, 0.001), 0.25);
  game.aqCooldown = Math.max(0, (game.aqCooldown || 0) - dt);
  if (game.aqCooldown > 0) { game._fpsWinT = 0; game._fpsWinFrames = 0; return; }
  game._fpsWinT = (game._fpsWinT || 0) + dt;
  game._fpsWinFrames = (game._fpsWinFrames || 0) + 1;
  if (game._fpsWinT >= 2.0) {
    const realFps = game._fpsWinFrames / game._fpsWinT;
    game._fpsWinT = 0;
    game._fpsWinFrames = 0;
    if (realFps < 28) {
      game.aqCooldown = 6;
      const prev = game.gfxQuality;
      game.gfxQuality = prev === 'ultra' ? 'high' : 'perf';
      if (P) P.scale = 1.0;
      syncSettingsUI(); saveSettings();
      const label = game.gfxQuality === 'high' ? 'Élevé' : 'Perf Lycée';
      addRadio(`⚡ Mode Perf auto : qualité réglée sur « ${label} » (${Math.round(realFps)} FPS mesurés sur 2s).`);
      if (window.CS_BRIDGE && window.CS_BRIDGE.showToast) {
        window.CS_BRIDGE.showToast(`⚡ Mode Perf auto CS : ${label} (${Math.round(realFps)} FPS)`, 'info');
      }
      conLog(`[auto-2s] gfx ${prev} -> ${game.gfxQuality} (realFps=${Math.round(realFps)})`, 'ok');
    }
  }
}

// Multi-Game Hub Bridge for Counter-Strike: Source + Unified Accounts + Unified P2P Party (v18.0)
window.CS_BRIDGE = {
  version: GAME_VERSION,
  enter(nick) {
    if (window.HUB_LOCK && !window.HUB_LOCK.isUnlocked()) return;
    if (ACCOUNTS.getPolicy().requireAccountToPlay && !ACCOUNTS.getActive()) return;
    if (nick) {
      game.playerName = nick;
      const inp = document.getElementById('nickInput');
      if (inp) inp.value = nick;
    }
    DOM.startModal.classList.add('open');
    if (NET.role === 'HOST') {
      switchStartTab('host');
      renderHostLobby();
      NET.broadcastLobbyState();
    } else if (NET.role === 'CLIENT') {
      switchStartTab('join');
    } else {
      switchStartTab('solo');
    }
    ACCOUNTS.renderAll();
  },
  leaveToHub(keepParty = true) {
    if (game.paused) togglePause(false);
    if (game.buyOpen) toggleBuyMenu(false);
    if (game.consoleOpen) toggleConsole(false);
    if (game.forgeOpen) {
      game.forgeOpen = false;
      const fov = document.getElementById('forgeOverlay');
      if (fov) fov.classList.remove('open');
    }
    closeMapVote();
    closeMatchPodium();
    stopKillcamReplay();
    if (!keepParty) NET.reset();
    else if (NET.role === 'HOST') NET.hostReopenSignaling();
    game.started = false;
    game.keys = {};
    if (document.pointerLockElement) { try { document.exitPointerLock(); } catch (_) {} }
    DOM.hud.classList.remove('active');
    DOM.startModal.classList.remove('open');
    DOM.crosshair.style.display = 'none';
    DOM.awpScope.style.display = 'none';
  },
  setNick(nick) {
    if (!nick) return;
    game.playerName = nick;
    const inp = document.getElementById('nickInput');
    if (inp) inp.value = nick;
    saveSettings();
    if (typeof ACCOUNTS !== 'undefined' && ACCOUNTS.schedulePresence) ACCOUNTS.schedulePresence();
  },
  publishPresence(force = false) {
    if (typeof ACCOUNTS !== 'undefined' && ACCOUNTS.publishPresence) ACCOUNTS.publishPresence(force);
  },
  removePresence(keepalive = false) {
    if (typeof ACCOUNTS !== 'undefined' && ACCOUNTS.removePresence) ACCOUNTS.removePresence(keepalive);
  },
  getOnlineUsers() {
    const raw = (typeof ACCOUNTS !== 'undefined' && ACCOUNTS.onlineUsers && typeof ACCOUNTS.onlineUsers === 'object') ? ACCOUNTS.onlineUsers : {};
    const mySid = (typeof ACCOUNTS !== 'undefined' && ACCOUNTS._presenceId) ? ACCOUNTS._presenceId : '';
    const actKey = (typeof ACCOUNTS !== 'undefined' && ACCOUNTS.db && ACCOUNTS.db.activeKey) ? ACCOUNTS.db.activeKey : null;
    const now = Date.now();
    const byKey = new Map();
    const guests = [];
    for (const [k, u] of Object.entries(raw)) {
      if (!u || typeof u !== 'object') continue;
      const upd = Number(u.updatedAt || 0);
      if (upd > 0 && (now - upd) > 35000) continue;
      const sid = String(u.sid || k);
      const isMe = (sid === mySid) || !!(actKey && u.key && u.key === actKey);
      const isGuest = !!u.isGuest || !u.key;
      const rawName = String(u.name || 'Invité').slice(0, 18);
      const entry = {
        sid,
        name: isGuest ? 'Invité' : rawName,
        key: u.key || null,
        isGuest,
        isAdmin: !!u.isAdmin,
        badge: String(u.badge || '').slice(0, 24),
        isMe,
        elo: typeof u.elo === 'number' ? Math.round(u.elo) : null,
        rank: typeof u.elo === 'number' ? getRankInfo(u.elo) : null,
        game: String(u.game || 'hub'),
        ver: String(u.ver || ''),
        inRoom: !!u.inRoom,
        updatedAt: upd
      };
      if (entry.key && !entry.isGuest) {
        const prev = byKey.get(entry.key);
        if (!prev || entry.isMe || (!prev.isMe && entry.updatedAt >= prev.updatedAt)) {
          byKey.set(entry.key, entry);
        }
      } else {
        guests.push(entry);
      }
    }
    const list = [...byKey.values(), ...guests];
    list.sort((a, b) => {
      if (a.isMe !== b.isMe) return a.isMe ? -1 : 1;
      if (a.isAdmin !== b.isAdmin) return a.isAdmin ? -1 : 1;
      return a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' });
    });
    return list;
  },
  getNick() {
    const act = ACCOUNTS.getActive();
    return (act && act.name) || (game.playerName && game.playerName !== 'Vous' ? game.playerName : 'Invité');
  },
  getSummary() {
    const act = ACCOUNTS.getActive();
    if (act) {
      const r = getRankInfo(act.elo || 920);
      return `${r.tag} ${r.name} • ${act.elo || 920} ELO • ${(act.stats && act.stats.kills) || 0} Kills`;
    }
    let tot = 0;
    if (typeof META_PROG !== 'undefined') {
      const st = META_PROG.getStore();
      if (st && st.weaponKills) tot = Object.values(st.weaponKills).reduce((a, b) => a + (b || 0), 0);
    }
    return `9 Maps + Forge 3D • StatTrak™ : ${tot} kills • Salons P2P prêts`;
  },
  toggleBoss() { toggleBossMode(); },

  // --- UNIFIED CS:GO ACCOUNT SYSTEM API (Accessible directly from Hub!) ---
  getActiveAccount() {
    const act = ACCOUNTS.getActive();
    if (!act) return null;
    const rank = getRankInfo(act.elo || 920);
    return {
      id: act.id || 0,
      key: act.key, name: act.name,
      role: act.id === 1 ? 'admin' : (act.role || 'player'),
      isFounder: act.id === 1,
      isAdmin: ACCOUNTS.isAdmin(act),
      banned: !!act.banned,
      elo: Math.round(act.elo || 920), rank,
      stats: { ...(act.stats || {}) },
      fgCrowns: act.fgCrowns || 0,
      fgQuals: act.fgQuals || 0,
    };
  },
  listLocalAccounts() {
    ACCOUNTS.ensureSchema();
    return Object.values(ACCOUNTS.db.accounts || {})
      .sort((a, b) => (a.id || 999999) - (b.id || 999999))
      .map(a => ({
        id: a.id, key: a.key, name: a.name,
        role: a.id === 1 ? 'admin' : (a.role || 'player'),
        isFounder: a.id === 1,
        isAdmin: ACCOUNTS.isAdmin(a),
        banned: !!a.banned,
        elo: Math.round(a.elo || 920), rank: getRankInfo(a.elo || 920)
      }));
  },
  isSessionAdmin() { return ACCOUNTS.isSessionAdmin(); },
  isAdminName(name) { return ACCOUNTS.isAdminName(name); },
  getImpersonator() {
    const imp = ACCOUNTS.getImpersonator();
    return imp ? { id: imp.id, key: imp.key, name: imp.name } : null;
  },
  login(user, pwd) { return ACCOUNTS.login(user, pwd); },
  register(user, pwd, pwd2) { return ACCOUNTS.createAccount(user, pwd, pwd2); },
  logout() { ACCOUNTS.logout(); },
  changeOwnPassword(curr, nw) { return ACCOUNTS.changeOwnPassword(curr, nw); },
  adminListAccounts() { return ACCOUNTS.adminListAccounts(); },
  adminAccessAccount(key) { return ACCOUNTS.adminAccessAccount(key); },
  adminStopImpersonate() { return ACCOUNTS.adminStopImpersonate(); },
  adminSetRole(key, role) { return ACCOUNTS.adminSetRole(key, role); },
  adminSetBan(key, banned, reason) { return ACCOUNTS.adminSetBan(key, banned, reason); },
  adminDeleteAccount(key) { return ACCOUNTS.adminDeleteAccount(key); },
  adminUpdateAccount(key, patch) { return ACCOUNTS.adminUpdateAccount(key, patch); },
  exportFullDB() {
    const str = ACCOUNTS.exportFullDB();
    if (str) downloadTextFile('arcade_hub_accounts_db.json', str);
    return !!str;
  },
  importFullDB(raw) { return ACCOUNTS.importFullDB(raw); },
  getPolicy() { return ACCOUNTS.getPolicy(); },
  adminSetPolicy(patch) { return ACCOUNTS.adminSetPolicy(patch); },
  adminCreateAccount(name, pwd, role) { return ACCOUNTS.adminCreateAccount(name, pwd, role); },
  getCloudUrl() { return ACCOUNTS.getCloudUrl(); },
  setCloudUrl(url) { return ACCOUNTS.setCloudUrl(url); },
  syncCloud(pushAfter = true) { return ACCOUNTS.syncCloud(pushAfter); },
  exportJSON() {
    const str = ACCOUNTS.exportJSONString();
    const act = ACCOUNTS.getActive();
    if (str && act) downloadTextFile(`arcade_profile_${act.key}.json`, str);
    return !!str;
  },
  exportCode() { return ACCOUNTS.exportCodeString(); },
  importPayload(raw) { return ACCOUNTS.importPayload(raw); },
  linkAutoExport() { if (typeof PROFILE_AUTO_SYNC !== 'undefined') return PROFILE_AUTO_SYNC.linkFolder(); },
  unlinkAutoExport() { if (typeof PROFILE_AUTO_SYNC !== 'undefined') PROFILE_AUTO_SYNC.unlinkFolder(); },
  getAutoExportText() {
    const el = document.getElementById('profAutoStatus');
    return el ? el.textContent : '';
  },
  recordFgProgress(isCrown) {
    const act = ACCOUNTS.getActive();
    if (!act) return;
    act.fgQuals = (act.fgQuals || 0) + 1;
    if (isCrown) act.fgCrowns = (act.fgCrowns || 0) + 1;
    act.updatedAt = Date.now();
    ACCOUNTS.saveDB(true);
    ACCOUNTS.renderAll();
    if (ACCOUNTS.getCloudUrl()) ACCOUNTS.syncCloud(true);
  },
  syncGameRecords(pushGlobal = true) {
    if (typeof ACCOUNTS !== 'undefined' && ACCOUNTS.syncLocalGameRecordsToAccount) {
      ACCOUNTS.syncLocalGameRecordsToAccount(pushGlobal);
    }
  },
  getLeaderboardData() {
    ACCOUNTS.ensureSchema();
    const activeKey = ACCOUNTS.db.activeKey || null;
    const all = Object.values(ACCOUNTS.db.accounts || {}).filter(a => a && !a.banned);
    const players = all.map(a => {
      const st = a.stats || {};
      const elo = Math.round(a.elo || 920);
      const rank = getRankInfo(elo);
      const kills = st.kills || 0;
      const deaths = st.deaths || 0;
      const wins = st.wins || 0;
      const hs = st.hs || 0;
      const fgCrowns = a.fgCrowns || 0;
      const fgQuals = a.fgQuals || 0;
      const ttRec = (a.ttRecords && typeof a.ttRecords === 'object') ? a.ttRecords : {};
      let ttBest = null, ttCount = 0;
      for (const [tid, rv] of Object.entries(ttRec)) {
        if (rv && typeof rv.time === 'number' && isFinite(rv.time) && rv.time > 1) {
          ttCount++;
          if (!ttBest || rv.time < ttBest.time) ttBest = { trackId: tid, time: rv.time, driver: rv.driver || '' };
        }
      }
      const bpBest = (a.bpBest && typeof a.bpBest.time === 'number' && isFinite(a.bpBest.time) && a.bpBest.time > 1)
        ? { time: a.bpBest.time, players: a.bpBest.players || 1 }
        : null;
      const pcRec = (a.pcRecords && typeof a.pcRecords === 'object') ? a.pcRecords : {};
      let pcStars = 0, pcTotal = 0, pcCount = 0;
      for (const rv of Object.values(pcRec)) {
        if (!rv || typeof rv.score !== 'number') continue;
        pcCount++; pcTotal += Math.max(0, rv.score); pcStars += Math.max(0, Math.min(3, rv.stars || 0));
      }
      // Unified BilIbA Score across all games
      const globalScore = Math.round(
        elo + kills * 2 + wins * 15 + fgCrowns * 120 + fgQuals * 18 + ttCount * 75 + (bpBest ? 100 : 0) + pcStars * 25
      );
      return {
        id: a.id || 0,
        key: a.key,
        name: a.name,
        isAdmin: ACCOUNTS.isAdmin(a) || /louis/i.test(a.name),
        badge: String(a.badge || '').slice(0, 24),
        isMe: a.key === activeKey,
        elo, rank, kills, deaths, wins, hs,
        kd: (kills / Math.max(1, deaths)).toFixed(2),
        fgCrowns, fgQuals, ttRec, ttBest, ttCount, bpBest, pcRec, pcStars, pcTotal, pcCount, globalScore
      };
    });

    // Build merged global records (combining Firebase /records + personal bests across all accounts)
    const gRec = (ACCOUNTS.globalRecords && typeof ACCOUNTS.globalRecords === 'object') ? ACCOUNTS.globalRecords : {};
    const ttGlobal = { ...((gRec.tt && typeof gRec.tt === 'object') ? gRec.tt : {}) };
    const bpGlobal = {
      best: (gRec.bp && gRec.bp.best && typeof gRec.bp.best.time === 'number') ? { ...gRec.bp.best } : null,
      byPlayers: { ...((gRec.bp && gRec.bp.byPlayers && typeof gRec.bp.byPlayers === 'object') ? gRec.bp.byPlayers : {}) }
    };
    for (const p of players) {
      for (const [tid, rv] of Object.entries(p.ttRec || {})) {
        if (!rv || typeof rv.time !== 'number' || !isFinite(rv.time) || rv.time <= 1) continue;
        if (!ttGlobal[tid] || typeof ttGlobal[tid].time !== 'number' || rv.time < ttGlobal[tid].time) {
          ttGlobal[tid] = { time: rv.time, holder: p.name, holderAdmin: p.isAdmin, driver: rv.driver || '' };
        }
      }
      if (p.bpBest && (!bpGlobal.best || p.bpBest.time < bpGlobal.best.time)) {
        bpGlobal.best = { time: p.bpBest.time, players: p.bpBest.players || 1, holder: p.name, holderAdmin: p.isAdmin };
      }
    }

    const pcGlobal = { ...((gRec.pc && typeof gRec.pc === 'object') ? gRec.pc : {}) };
    for (const p of players) {
      for (const [kid, rv] of Object.entries(p.pcRec || {})) {
        if (!rv || typeof rv.score !== 'number' || rv.score <= 0) continue;
        if (!pcGlobal[kid] || typeof pcGlobal[kid].score !== 'number' || rv.score > pcGlobal[kid].score) {
          pcGlobal[kid] = { score: rv.score, stars: rv.stars || 0, holder: p.name, holderAdmin: p.isAdmin };
        }
      }
    }

    return { players, records: { tt: ttGlobal, bp: bpGlobal, pc: pcGlobal } };
  },

  // --- UNIFIED HUB P2P PARTY ROOM & FALL GUYS MULTIPLAYER TRANSPORT ---
  getPartyState() {
    const myName = this.getNick();
    const myAcc = this.getActiveAccount();
    let players = [];
    if (NET.role === 'HOST') {
      players.push({
        cid: 'HOST', name: myName, isHost: true, connected: true, rttMs: 0,
        rank: myAcc ? myAcc.rank : null, elo: myAcc ? myAcc.elo : null
      });
      for (const p of NET.peers.values()) {
        if (!p.connected) continue;
        players.push({
          cid: p.cid, name: p.name || 'Joueur', isHost: false, connected: true, rttMs: p.rttMs || 2,
          rank: p.profile && p.profile.elo ? getRankInfo(p.profile.elo) : null,
          elo: p.profile ? p.profile.elo : null
        });
      }
    } else if (NET.role === 'CLIENT') {
      players = (NET.clientLobbyPlayers || []).map((pl, idx) => ({
        cid: pl.isHost ? 'HOST' : `p_${idx}`, name: pl.name, isHost: !!pl.isHost, connected: true,
        rttMs: pl.isHost ? NET.rttMs : 0,
        rank: pl.elo ? getRankInfo(pl.elo) : null, elo: pl.elo || null
      }));
      if (players.length === 0 && NET.connected) {
        players.push({ cid: 'ME', name: myName, isHost: false, connected: true, rttMs: NET.rttMs, rank: myAcc ? myAcc.rank : null });
      }
    }
    return {
      role: NET.role,
      roomCode: NET.roomCode || '',
      isPublic: !!NET.isPublic,
      connected: NET.connected,
      transport: NET.transport || 'P2P',
      clientCid: NET.clientCid || '',
      maxPlayers: MAX_HUMAN_PLAYERS,
      players
    };
  },
  createPartyRoom(isPublic = true) {
    NET.roomPass = '';
    NET.hostCreateShortRoom(!!isPublic);
    return NET.roomCode;
  },
  setPartyPublic(isPublic) {
    NET.setRoomPublic(!!isPublic);
  },
  refreshPublicRoom() {
    if (NET.role === 'HOST' && NET.isPublic) NET.publishPublicRoom();
  },
  getPublicRooms() {
    const raw = (typeof ACCOUNTS !== 'undefined' && ACCOUNTS.publicRooms && typeof ACCOUNTS.publicRooms === 'object') ? ACCOUNTS.publicRooms : {};
    const now = Date.now();
    const list = [];
    // Péremption indépendante des horloges : on note QUAND (horloge locale) le battement de cœur
    // (updatedAt, republié toutes les 10 s par l'hôte) a changé. S'il ne bouge plus depuis 75 s,
    // le salon est mort (onglet fermé, crash, horloge décalée) ; après 3 min on le retire de la base.
    const myCode = (NET.role === 'HOST' && NET.roomCode) ? String(NET.roomCode) : '';
    for (const [k, r] of Object.entries(raw)) {
      if (!r || typeof r !== 'object') continue;
      const code = String(r.code || k).trim();
      if (!/^[0-9]{3,6}$/.test(code)) continue;
      const upd = Number(r.updatedAt || r.createdAt || 0);
      let sn = PUB_ROOM_SEEN[code];
      if (!sn || sn.upd !== upd) { sn = PUB_ROOM_SEEN[code] = { upd, at: now, pruned: false }; }
      const localAge = now - sn.at;
      const veryOld = upd > 0 && (now - upd) > 10 * 60 * 1000;
      if (code !== myCode && (localAge > 75000 || veryOld)) {
        if (!sn.pruned && (localAge > 180000 || veryOld)) { sn.pruned = true; NET.forgetPublicRoom(code); }
        continue;
      }
      // Salon d'une version plus ANCIENNE que la nôtre : onglet resté ouvert avant une mise à jour,
      // impossible à rejoindre → on ne l'affiche pas.
      if (r.ver && window.HUB_UPDATER && window.HUB_UPDATER.compareVersions && window.HUB_UPDATER.compareVersions(String(r.ver), GAME_VERSION) < 0) continue;
      list.push({
        code,
        hostName: String(r.hostName || 'Hôte').slice(0, 18),
        hostAdmin: !!r.hostAdmin,
        players: Math.max(1, Number(r.players) || 1),
        maxPlayers: Math.max(2, Number(r.maxPlayers) || MAX_HUMAN_PLAYERS),
        game: String(r.game || 'hub'),
        ver: String(r.ver || ''),
        updatedAt: upd
      });
    }
    list.sort((a, b) => b.updatedAt - a.updatedAt);
    return list;
  },
  showVersionMismatchError(otherVer, roleLabel) {
    NET.showVersionMismatchError(otherVer, roleLabel);
  },
  markOutdated(remoteVer) {
    NET.markOutdated(remoteVer);
  },
  joinPartyRoom(code) {
    NET.joinShortRoom(code, '');
  },
  leaveParty() {
    NET.leaveGracefully();
    setTimeout(() => {
      NET.reset();
      setStatus('hostStatus', 'Salon fermé.');
      setStatus('joinStatus', 'Déconnecté du salon.');
    }, 55);
  },
  kickPeer(cid) {
    if (NET.role === 'HOST') NET.hostKickPeer(cid);
  },
  sendPartyChat(text) {
    if (NET.role !== 'SOLO') NET.sendLobbyChat(text);
  },
  broadcastHubEvent(ev) {
    if (NET.role === 'HOST') NET.broadcastEvent(ev);
  },
  sendToHostEvent(ev) {
    if (NET.role === 'CLIENT') NET.sendEvent(ev);
  },
  sendToPeerEvent(cid, ev) {
    if (NET.role === 'HOST') NET.sendEventTo(cid, ev);
  },
  broadcastFgState(obj) {
    if (NET.role === 'HOST') NET.broadcastState(obj);
  },
  sendFgInputToHost(obj) {
    if (NET.role === 'CLIENT') NET.sendState(obj);
  },
  broadcastTtState(obj) {
    if (NET.role === 'HOST') NET.broadcastState(obj);
  },
  sendTtInputToHost(obj) {
    if (NET.role === 'CLIENT') NET.sendState(obj);
  },
  broadcastBpState(obj) {
    if (NET.role === 'HOST') NET.broadcastState(obj);
  },
  sendBpInputToHost(obj) {
    if (NET.role === 'CLIENT') NET.sendState(obj);
  },
  broadcastRbState(obj) {
    if (NET.role === 'HOST') NET.broadcastState(obj);
  },
  sendRbInputToHost(obj) {
    if (NET.role === 'CLIENT') NET.sendState(obj);
  },
  broadcastGmState(obj) {
    if (NET.role === 'HOST') NET.broadcastState(obj);
  },
  sendGmInputToHost(obj) {
    if (NET.role === 'CLIENT') NET.sendState(obj);
  },
  broadcastPcState(obj) {
    if (NET.role === 'HOST') NET.broadcastState(obj);
  },
  sendPcInputToHost(obj) {
    if (NET.role === 'CLIENT') NET.sendState(obj);
  },
  broadcastKrState(obj) {
    if (NET.role === 'HOST') NET.broadcastState(obj);
  },
  sendKrInputToHost(obj) {
    if (NET.role === 'CLIENT') NET.sendState(obj);
  },
  // Jeux plugins games/<id>/ (voir hub/game-plugins.js)
  broadcastPluginState(obj) {
    if (NET.role === 'HOST') NET.broadcastState(obj);
  },
  sendPluginInputToHost(obj) {
    if (NET.role === 'CLIENT') NET.sendState(obj);
  },
  getConnectedPeers() {
    if (NET.role !== 'HOST') return [];
    const out = [];
    for (const p of NET.peers.values()) {
      if (p.connected) out.push({ cid: p.cid, name: p.name || 'Joueur' });
    }
    return out;
  },
  sendInvite(targetSid, roomCode, gameId) {
    if (typeof ACCOUNTS !== 'undefined' && ACCOUNTS.sendInviteToOnlineUser) {
      return ACCOUNTS.sendInviteToOnlineUser(targetSid, roomCode, gameId);
    }
    return Promise.resolve(false);
  },
  clearMyInvite() {
    if (typeof ACCOUNTS !== 'undefined' && ACCOUNTS.clearMyInvite) ACCOUNTS.clearMyInvite();
  },
  setAccountBadge(badge) {
    const act = ACCOUNTS.getActive();
    if (!act) return;
    act.badge = String(badge || '').slice(0, 24);
    act.updatedAt = Date.now();
    ACCOUNTS.saveDB(true);
    if (ACCOUNTS.getCloudUrl()) ACCOUNTS.syncCloud(true);
  },
  showToast(msg, kind = 'ok') {
    if (typeof NET !== 'undefined' && NET.showGlobalToast) NET.showGlobalToast(msg, kind);
  }
};
const _csHubBtn1 = document.getElementById('csBackToHubBtn');
if (_csHubBtn1) _csHubBtn1.onclick = () => { if (window.ARCADE_HUB) window.ARCADE_HUB.openHub(true); };
const _csHubBtn2 = document.getElementById('pauseBackToHubBtn');
if (_csHubBtn2) _csHubBtn2.onclick = () => { if (window.ARCADE_HUB) window.ARCADE_HUB.openHub(true); };
window.addEventListener('beforeunload', () => {
  try { NET.leaveGracefully(); } catch (_) {}
  try { if (typeof ACCOUNTS !== 'undefined' && ACCOUNTS.removePresence) ACCOUNTS.removePresence(true); } catch (_) {}
});
window.addEventListener('pagehide', () => {
  try { NET.leaveGracefully(); } catch (_) {}
  try { if (typeof ACCOUNTS !== 'undefined' && ACCOUNTS.removePresence) ACCOUNTS.removePresence(true); } catch (_) {}
});
let _hiddenStreamTimer = null;
document.addEventListener('visibilitychange', () => {
  // Onglet en arrière-plan depuis 15 s : il rend sa connexion permanente à la base (synchro compte),
  // pour laisser la place à l'onglet où l'on joue. Elle est rouverte dès qu'on revient sur l'onglet.
  if (typeof ACCOUNTS !== 'undefined') {
    if (document.hidden) {
      if (_hiddenStreamTimer) clearTimeout(_hiddenStreamTimer);
      _hiddenStreamTimer = setTimeout(() => { if (document.hidden && ACCOUNTS.stopCloudStream) ACCOUNTS.stopCloudStream(); }, 15000);
    } else {
      if (_hiddenStreamTimer) { clearTimeout(_hiddenStreamTimer); _hiddenStreamTimer = null; }
      if (ACCOUNTS.getCloudUrl && ACCOUNTS.getCloudUrl() && !ACCOUNTS._cloudES && ACCOUNTS.startCloudStream) { ACCOUNTS.startCloudStream(); if (ACCOUNTS.syncCloud) ACCOUNTS.syncCloud(false); }
    }
  }
  netTabsAnnounce();
  if (!document.hidden && typeof ACCOUNTS !== 'undefined' && ACCOUNTS.publishPresence) ACCOUNTS.publishPresence(false);
  // Onglet hôte revenu au premier plan : battement de cœur immédiat (minuteurs ralentis en arrière-plan).
  if (!document.hidden && NET.role === 'HOST' && NET.isPublic && NET.roomCode) { try { NET.publishPublicRoom(); } catch (_) {} }
});

// Bootstrap
FORGE.loadFromStorage();
loadSettings();
syncSettingsUI();
PROFILE_AUTO_SYNC.init();
conLog(`Counter-Strike: Source WebGL ${GAME_VERSION} Ultimate HD — BilIbA Multi-Jeux (CS:Source + Fall Guys 3D), Forge 3D & Spectateur Pro ! Tapez "help".`, 'ok');
game.map = buildMapById(game.mapId);
game.renderer = new WebGLRenderer(DOM.canvas, game.map);
loadMap(game.mapId, true);
renderHostLobby();
requestAnimationFrame(frame);

})();
