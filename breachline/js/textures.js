// Procedural canvas textures: weapon finishes and world materials
(function (BL) {
  'use strict';
  const cache = {};

  function rng(seed) {
    let s = seed >>> 0 || 1;
    return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 100000) / 100000; };
  }
  function hash(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

  function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h || w; return c; }

  // Draw a finish pattern into a 2D context
  function drawPattern(g, size, pattern, colors, seed) {
    const r = rng(seed);
    const c0 = colors[0], c1 = colors[1] || colors[0], c2 = colors[2] || c1, c3 = colors[3] || c2;
    g.fillStyle = c0; g.fillRect(0, 0, size, size);
    switch (pattern) {
      case 'solid': {
        const gr = g.createLinearGradient(0, 0, size, size);
        gr.addColorStop(0, c0); gr.addColorStop(1, c1);
        g.fillStyle = gr; g.fillRect(0, 0, size, size);
        break;
      }
      case 'steel': {
        const gr = g.createLinearGradient(0, 0, size, 0);
        for (let i = 0; i <= 6; i++) gr.addColorStop(i / 6, i % 2 ? c1 : c0);
        g.fillStyle = gr; g.fillRect(0, 0, size, size);
        g.globalAlpha = 0.08;
        for (let i = 0; i < 300; i++) { g.fillStyle = r() > 0.5 ? '#fff' : '#000'; g.fillRect(r() * size, r() * size, r() * 40, 1); }
        g.globalAlpha = 1;
        break;
      }
      case 'camo': {
        for (let k = 1; k < colors.length; k++) {
          g.fillStyle = colors[k];
          for (let i = 0; i < 26; i++) {
            const x = r() * size, y = r() * size, rad = 10 + r() * size * 0.12;
            g.beginPath();
            for (let a = 0; a < 8; a++) {
              const ang = a / 8 * Math.PI * 2, rr = rad * (0.6 + r() * 0.6);
              const px = x + Math.cos(ang) * rr, py = y + Math.sin(ang) * rr;
              a ? g.lineTo(px, py) : g.moveTo(px, py);
            }
            g.closePath(); g.fill();
          }
        }
        break;
      }
      case 'digital': {
        const cell = size / 32;
        for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
          const v = r();
          if (v > 0.55) { g.fillStyle = v > 0.82 ? c2 : c1; g.fillRect(x * cell, y * cell, cell * (1 + Math.floor(r() * 3)), cell); }
        }
        break;
      }
      case 'stripes': {
        g.fillStyle = c1;
        for (let i = 0; i < 18; i++) {
          const y = r() * size, w = 4 + r() * 14;
          g.beginPath(); g.moveTo(0, y);
          for (let x = 0; x <= size; x += size / 10) g.lineTo(x, y + Math.sin(x * 0.03 + i) * 12 + (r() - 0.5) * 10);
          for (let x = size; x >= 0; x -= size / 10) g.lineTo(x, y + w + Math.sin(x * 0.03 + i) * 12);
          g.closePath(); g.fill();
        }
        break;
      }
      case 'fade': {
        const gr = g.createLinearGradient(0, size, size, 0);
        colors.forEach((c, i) => gr.addColorStop(i / (colors.length - 1), c));
        g.fillStyle = gr; g.fillRect(0, 0, size, size);
        break;
      }
      case 'marble': {
        const gr = g.createLinearGradient(0, 0, size, size);
        gr.addColorStop(0, c0); gr.addColorStop(1, c1); g.fillStyle = gr; g.fillRect(0, 0, size, size);
        for (let i = 0; i < 40; i++) {
          g.strokeStyle = i % 3 ? c2 : c1; g.globalAlpha = 0.25 + r() * 0.5; g.lineWidth = 1 + r() * 6;
          g.beginPath(); let x = r() * size, y = r() * size; g.moveTo(x, y);
          for (let k = 0; k < 6; k++) { x += (r() - 0.5) * 120; y += (r() - 0.5) * 120; g.quadraticCurveTo(x + (r() - .5) * 60, y + (r() - .5) * 60, x, y); }
          g.stroke();
        }
        g.globalAlpha = 1;
        break;
      }
      case 'carbon': {
        const s = 8;
        for (let y = 0; y < size; y += s) for (let x = 0; x < size; x += s) {
          g.fillStyle = ((x + y) / s) % 2 ? c1 : c0; g.fillRect(x, y, s, s);
          g.fillStyle = 'rgba(255,255,255,0.05)'; g.fillRect(x, y, s, s / 2);
        }
        break;
      }
      case 'hex': {
        const R = size / 16, h = R * Math.sqrt(3);
        g.lineWidth = 2; g.strokeStyle = c1;
        for (let row = -1; row < size / h + 1; row++) for (let col = -1; col < size / (R * 1.5) + 1; col++) {
          const cx = col * R * 1.5, cy = row * h + (col % 2 ? h / 2 : 0);
          g.beginPath();
          for (let a = 0; a < 6; a++) { const ang = a * Math.PI / 3; const px = cx + Math.cos(ang) * R * 0.92, py = cy + Math.sin(ang) * R * 0.92; a ? g.lineTo(px, py) : g.moveTo(px, py); }
          g.closePath();
          if (r() > 0.8) { g.fillStyle = c1; g.globalAlpha = 0.4; g.fill(); g.globalAlpha = 1; }
          g.stroke();
        }
        break;
      }
      case 'waves': {
        for (let i = 0; i < 24; i++) {
          g.strokeStyle = i % 2 ? c1 : c2; g.lineWidth = 3 + r() * 8; g.globalAlpha = 0.7;
          g.beginPath(); const y0 = i / 24 * size * 1.2 - size * 0.1;
          for (let x = 0; x <= size; x += 8) { const y = y0 + Math.sin(x / size * Math.PI * 3 + i * 0.6) * 18; x ? g.lineTo(x, y) : g.moveTo(x, y); }
          g.stroke();
        }
        g.globalAlpha = 1;
        break;
      }
      case 'galaxy': {
        const gr = g.createRadialGradient(size * 0.4, size * 0.5, 10, size / 2, size / 2, size * 0.8);
        gr.addColorStop(0, c1); gr.addColorStop(0.5, c0); gr.addColorStop(1, c0);
        g.fillStyle = gr; g.fillRect(0, 0, size, size);
        for (let i = 0; i < 6; i++) {
          const gg = g.createRadialGradient(r() * size, r() * size, 0, r() * size, r() * size, size * 0.3);
          gg.addColorStop(0, c2); gg.addColorStop(1, 'rgba(0,0,0,0)');
          g.globalAlpha = 0.35; g.fillStyle = gg; g.fillRect(0, 0, size, size);
        }
        g.globalAlpha = 1;
        for (let i = 0; i < 260; i++) { g.fillStyle = r() > 0.9 ? c2 : '#fff'; const s = r() * 2; g.fillRect(r() * size, r() * size, s, s); }
        break;
      }
      case 'circuit': {
        g.strokeStyle = c1; g.lineWidth = 2; g.shadowColor = c1; g.shadowBlur = 6;
        for (let i = 0; i < 60; i++) {
          let x = Math.floor(r() * 16) * size / 16, y = Math.floor(r() * 16) * size / 16;
          g.beginPath(); g.moveTo(x, y);
          for (let k = 0; k < 4; k++) { if (r() > 0.5) x += (r() > 0.5 ? 1 : -1) * size / 8; else y += (r() > 0.5 ? 1 : -1) * size / 8; g.lineTo(x, y); }
          g.stroke(); g.fillStyle = c1; g.fillRect(x - 3, y - 3, 6, 6);
        }
        g.shadowBlur = 0;
        break;
      }
      case 'splatter': {
        for (let i = 0; i < 70; i++) {
          g.fillStyle = r() > 0.5 ? c1 : c2; g.globalAlpha = 0.5 + r() * 0.5;
          const x = r() * size, y = r() * size, rad = 2 + r() * 16;
          g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill();
          for (let k = 0; k < 4; k++) { g.beginPath(); g.arc(x + (r() - .5) * rad * 4, y + (r() - .5) * rad * 4, rad * r() * 0.4, 0, Math.PI * 2); g.fill(); }
        }
        g.globalAlpha = 1;
        break;
      }
    }
    // subtle wear
    g.globalAlpha = 0.06;
    for (let i = 0; i < 200; i++) { g.fillStyle = r() > 0.5 ? '#fff' : '#000'; g.fillRect(r() * size, r() * size, 1 + r() * 3, 1 + r() * 3); }
    g.globalAlpha = 1;
  }

  BL.skinCanvas = function (skin, size) {
    size = size || 256;
    const c = canvas(size);
    const g = c.getContext('2d');
    if (!skin) { g.fillStyle = '#2f3237'; g.fillRect(0, 0, size, size); return c; }
    drawPattern(g, size, skin.pattern, skin.colors, hash(skin.id));
    return c;
  };

  BL.skinTexture = function (skin) {
    const key = 'skin:' + (skin ? skin.id : 'none');
    if (cache[key]) return cache[key];
    const t = new THREE.CanvasTexture(BL.skinCanvas(skin, 256));
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.encoding = THREE.sRGBEncoding;
    cache[key] = t;
    return t;
  };

  // ------------------------------------------------------------- world materials
  function shade(hex, f) {
    const n = parseInt(hex.slice(1), 16);
    let r = (n >> 16) & 255, gg = (n >> 8) & 255, b = n & 255;
    r = Math.min(255, Math.max(0, r * f)); gg = Math.min(255, Math.max(0, gg * f)); b = Math.min(255, Math.max(0, b * f));
    return 'rgb(' + (r | 0) + ',' + (gg | 0) + ',' + (b | 0) + ')';
  }

  BL.worldTexture = function (kind, base, seed) {
    const key = 'w:' + kind + base + (seed || 0);
    if (cache[key]) return cache[key];
    const S = 256, c = canvas(S), g = c.getContext('2d'), r = rng(hash(key));
    g.fillStyle = base; g.fillRect(0, 0, S, S);
    // grain
    for (let i = 0; i < 2500; i++) { g.fillStyle = shade(base, 0.85 + r() * 0.3); g.fillRect(r() * S, r() * S, 2 + r() * 3, 2 + r() * 3); }
    if (kind === 'brick' || kind === 'block') {
      const bh = kind === 'brick' ? 32 : 64, bw = kind === 'brick' ? 64 : 128;
      g.strokeStyle = shade(base, 0.7); g.lineWidth = 3;
      for (let y = 0; y < S; y += bh) {
        g.beginPath(); g.moveTo(0, y); g.lineTo(S, y); g.stroke();
        for (let x = ((y / bh) % 2) * bw / 2; x < S; x += bw) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + bh); g.stroke(); }
      }
    } else if (kind === 'tile') {
      g.strokeStyle = shade(base, 0.75); g.lineWidth = 2;
      for (let i = 0; i <= S; i += 64) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, S); g.moveTo(0, i); g.lineTo(S, i); g.stroke(); }
    } else if (kind === 'crate') {
      g.strokeStyle = shade(base, 0.55); g.lineWidth = 10; g.strokeRect(5, 5, S - 10, S - 10);
      g.lineWidth = 8; g.beginPath(); g.moveTo(10, 10); g.lineTo(S - 10, S - 10); g.stroke();
      g.strokeStyle = shade(base, 0.8); g.lineWidth = 2;
      for (let y = 0; y < S; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(S, y); g.stroke(); }
    } else if (kind === 'container') {
      for (let x = 0; x < S; x += 16) { g.fillStyle = shade(base, x % 32 ? 0.82 : 1.05); g.fillRect(x, 0, 8, S); }
      g.fillStyle = shade(base, 0.6); g.fillRect(0, 0, S, 8); g.fillRect(0, S - 8, S, 8);
    } else if (kind === 'concrete') {
      g.globalAlpha = 0.2;
      for (let i = 0; i < 30; i++) { g.strokeStyle = shade(base, 0.6); g.beginPath(); let x = r() * S, y = r() * S; g.moveTo(x, y); for (let k = 0; k < 5; k++) { x += (r() - .5) * 30; y += (r() - .5) * 30; g.lineTo(x, y); } g.stroke(); }
      g.globalAlpha = 1;
    } else if (kind === 'site') {
      g.fillStyle = 'rgba(0,0,0,0)';
    } else if (kind === 'grid') {
      g.strokeStyle = shade(base, 0.7); g.lineWidth = 2;
      for (let i = 0; i <= S; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, S); g.moveTo(0, i); g.lineTo(S, i); g.stroke(); }
      g.strokeStyle = shade(base, 0.55); g.lineWidth = 4; g.strokeRect(0, 0, S, S);
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.encoding = THREE.sRGBEncoding;
    t.anisotropy = 4;
    cache[key] = t;
    return t;
  };

  BL.labelTexture = function (text, color, bg) {
    const key = 'lbl:' + text + color + bg;
    if (cache[key]) return cache[key];
    const c = canvas(256), g = c.getContext('2d');
    if (bg) { g.fillStyle = bg; g.fillRect(0, 0, 256, 256); }
    g.fillStyle = color; g.font = 'bold 200px Oswald, Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, 128, 140);
    const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding;
    cache[key] = t; return t;
  };
})(window.BL);
