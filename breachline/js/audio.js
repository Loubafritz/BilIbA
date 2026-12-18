// Procedural audio (WebAudio) — no external files
(function (BL) {
  'use strict';
  let ctx = null, master = null, noiseBuf = null;
  const listener = { x: 0, y: 0, z: 0, yaw: 0 };

  function init() {
    if (ctx) return;
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain();
      master.gain.value = BL.settings.volume;
      master.connect(ctx.destination);
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 1.5, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    } catch (e) { ctx = null; }
  }

  function setVolume(v) { if (master) master.gain.value = v; }

  // spatial gain / pan from listener
  function spatial(pos) {
    if (!pos) return { g: 1, pan: 0 };
    const dx = pos.x - listener.x, dz = pos.z - listener.z, dy = (pos.y || 0) - listener.y;
    const dist = Math.sqrt(dx * dx + dz * dz + dy * dy);
    const g = 1 / (1 + dist * 0.06);
    // right vector of listener: yaw rotation
    const rx = Math.cos(listener.yaw), rz = -Math.sin(listener.yaw);
    const pan = dist > 0.01 ? Math.max(-1, Math.min(1, (dx * rx + dz * rz) / dist)) : 0;
    return { g, pan, dist };
  }

  function out(pos, vol) {
    const s = spatial(pos);
    const gain = ctx.createGain();
    gain.gain.value = vol * s.g * BL.settings.sfx;
    let node = gain;
    if (ctx.createStereoPanner) {
      const p = ctx.createStereoPanner();
      p.pan.value = s.pan * 0.85;
      gain.connect(p); p.connect(master);
    } else gain.connect(master);
    return { node, s };
  }

  function noise(dest, t, dur, freq, q, type, vol, decay) {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = type || 'lowpass'; f.frequency.value = freq; f.Q.value = q || 0.7;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + (decay || dur));
    src.connect(f); f.connect(g); g.connect(dest);
    src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.05);
  }
  function tone(dest, t, dur, f0, f1, type, vol) {
    const o = ctx.createOscillator();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(f0, t);
    if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o.connect(g); g.connect(dest);
    o.start(t); o.stop(t + dur + 0.02);
  }

  const GUN_PROFILE = {
    pistol: { f: 2600, body: 140, dur: 0.18, v: 0.55 },
    smg: { f: 3200, body: 160, dur: 0.14, v: 0.45 },
    rifle: { f: 2200, body: 110, dur: 0.24, v: 0.65 },
    sniper: { f: 1600, body: 70, dur: 0.6, v: 0.9 },
    shotgun: { f: 1400, body: 80, dur: 0.4, v: 0.85 }
  };

  const S = {
    shot(type, pos, weaponId) {
      if (!ctx) return;
      const p = GUN_PROFILE[type] || GUN_PROFILE.rifle;
      const { node, s } = out(pos, p.v);
      const t = ctx.currentTime;
      const far = s.dist ? Math.min(1, s.dist / 60) : 0;
      noise(node, t, p.dur, p.f * (1 - far * 0.6), 0.8, 'lowpass', 1, p.dur);
      tone(node, t, p.dur * 0.6, p.body * 2.2, p.body * 0.6, 'triangle', 0.7);
      noise(node, t, 0.03, 6000, 1, 'highpass', 0.5 * (1 - far), 0.03);
      if (type === 'sniper') noise(node, t + 0.05, 0.8, 500, 0.5, 'lowpass', 0.4, 0.8);
      if (weaponId === 'hammer') tone(node, t, 0.2, 260, 70, 'square', 0.25);
    },
    knife(pos, hit) {
      if (!ctx) return;
      const { node } = out(pos, 0.4);
      const t = ctx.currentTime;
      noise(node, t, 0.15, 3500, 3, 'bandpass', 0.6, 0.15);
      if (hit) tone(node, t + 0.05, 0.08, 220, 90, 'triangle', 0.6);
    },
    hit(head) {
      if (!ctx) return;
      const { node } = out(null, head ? 0.5 : 0.3);
      const t = ctx.currentTime;
      if (head) { tone(node, t, 0.12, 1800, 1200, 'square', 0.25); noise(node, t, 0.05, 5000, 2, 'highpass', 0.4, 0.05); }
      else tone(node, t, 0.06, 420, 300, 'triangle', 0.5);
    },
    hurt() {
      if (!ctx) return;
      const { node } = out(null, 0.5);
      const t = ctx.currentTime;
      noise(node, t, 0.12, 900, 1, 'lowpass', 0.8, 0.12);
      tone(node, t, 0.15, 160, 80, 'sine', 0.6);
    },
    step(pos, surface) {
      if (!ctx) return;
      const { node } = out(pos, 0.18);
      const t = ctx.currentTime;
      noise(node, t, 0.08, surface === 'metal' ? 2200 : 900, 1.2, 'bandpass', 0.9, 0.08);
    },
    land(pos) {
      if (!ctx) return;
      const { node } = out(pos, 0.3);
      noise(node, ctx.currentTime, 0.12, 600, 1, 'lowpass', 1, 0.12);
    },
    reload(pos, part) {
      if (!ctx) return;
      const { node } = out(pos, 0.25);
      const t = ctx.currentTime;
      if (part === 0) { noise(node, t, 0.06, 3000, 4, 'bandpass', 0.8, 0.06); tone(node, t, 0.05, 900, 600, 'square', 0.15); }
      else { noise(node, t, 0.05, 4200, 5, 'bandpass', 1, 0.05); tone(node, t + 0.03, 0.06, 1400, 800, 'square', 0.2); }
    },
    empty() {
      if (!ctx) return;
      const { node } = out(null, 0.25);
      tone(node, ctx.currentTime, 0.04, 2400, 1600, 'square', 0.3);
    },
    draw() {
      if (!ctx) return;
      const { node } = out(null, 0.2);
      noise(node, ctx.currentTime, 0.1, 2600, 2, 'bandpass', 0.7, 0.1);
    },
    explode(pos) {
      if (!ctx) return;
      const { node } = out(pos, 1.2);
      const t = ctx.currentTime;
      noise(node, t, 1.4, 900, 0.5, 'lowpass', 1, 1.4);
      tone(node, t, 0.8, 90, 30, 'sine', 1);
    },
    flash(pos) {
      if (!ctx) return;
      const { node } = out(pos, 0.9);
      const t = ctx.currentTime;
      noise(node, t, 0.5, 4000, 0.6, 'highpass', 0.8, 0.5);
      tone(node, t, 0.3, 1200, 400, 'sine', 0.5);
    },
    ring(sec) {
      if (!ctx) return;
      const { node } = out(null, 0.25);
      tone(node, ctx.currentTime, sec, 3800, 3700, 'sine', 0.3);
    },
    smoke(pos) {
      if (!ctx) return;
      const { node } = out(pos, 0.5);
      noise(node, ctx.currentTime, 2.0, 1200, 0.5, 'bandpass', 0.6, 2.0);
    },
    bounce(pos) {
      if (!ctx) return;
      const { node } = out(pos, 0.25);
      tone(node, ctx.currentTime, 0.05, 700, 500, 'triangle', 0.6);
    },
    beep(pos, hi) {
      if (!ctx) return;
      const { node } = out(pos, 0.45);
      tone(node, ctx.currentTime, 0.1, hi ? 2200 : 1800, null, 'square', 0.35);
    },
    plantTick(pos) {
      if (!ctx) return;
      const { node } = out(pos, 0.2);
      tone(node, ctx.currentTime, 0.04, 1000, null, 'square', 0.3);
    },
    ui(kind) {
      if (!ctx) return;
      const { node } = out(null, 0.25);
      const t = ctx.currentTime;
      if (kind === 'buy') { tone(node, t, 0.08, 660, 990, 'triangle', 0.5); }
      else if (kind === 'deny') tone(node, t, 0.12, 220, 160, 'square', 0.3);
      else if (kind === 'round') { tone(node, t, 0.25, 440, null, 'triangle', 0.4); tone(node, t + 0.2, 0.35, 660, null, 'triangle', 0.4); }
      else if (kind === 'win') { [523, 659, 784, 1046].forEach((f, i) => tone(node, t + i * 0.12, 0.3, f, null, 'triangle', 0.4)); }
      else if (kind === 'lose') { [392, 330, 262].forEach((f, i) => tone(node, t + i * 0.16, 0.35, f, null, 'triangle', 0.4)); }
      else if (kind === 'tick') tone(node, t, 0.03, 1800, null, 'square', 0.15);
      else if (kind === 'reveal') { [784, 988, 1318].forEach((f, i) => tone(node, t + i * 0.08, 0.4, f, null, 'sine', 0.4)); }
      else tone(node, t, 0.05, 900, null, 'triangle', 0.3);
    }
  };

  BL.audio = {
    init, setVolume, listener,
    play(name, ...args) { try { if (S[name]) S[name](...args); } catch (e) { /* ignore */ } }
  };
})(window.BL);
