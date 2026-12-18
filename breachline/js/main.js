// Boot: renderer, main loop, menu backdrop
(function (BL) {
  'use strict';
  const canvas = document.getElementById('game');
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: BL.settings.quality !== 'low', powerPreference: 'high-performance' });
  } catch (e) {
    document.body.innerHTML = '<div style="padding:40px;font:18px sans-serif;color:#fff;background:#111;height:100vh">WebGL is not available in this browser, so Breachline cannot run here.</div>';
    return;
  }
  renderer.setPixelRatio(Math.min(BL.settings.quality === 'ultra' ? 2 : 1.5, devicePixelRatio));
  renderer.setSize(innerWidth, innerHeight);
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  BL.renderer = renderer;

  // menu backdrop: slowly orbiting camera over a map with idle characters
  let bg = null;
  function buildBackdrop() {
    const scene = new THREE.Scene();
    const ids = ['sandfort', 'harbor', 'foundry'];
    const world = new BL.World(ids[Math.floor(Math.random() * ids.length)], scene, 'medium');
    const cam = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 900);
    const chars = [];
    for (let i = 0; i < 6; i++) {
      const team = i % 2 ? 'T' : 'CT';
      const ch = BL.models.buildCharacter(team, ['ravager', 'sentinel', 'longbow', 'hornet', 'jackal', 'lancer'][i]);
      const p = world.spawnPoint(team, i);
      ch.position.copy(p);
      ch.rotation.y = Math.random() * 6;
      scene.add(ch); chars.push(ch);
    }
    bg = { scene, world, cam, chars, t: Math.random() * 100 };
  }

  let last = performance.now(), fpsAcc = 0, fpsN = 0, fpsT = 0;
  function loop(now) {
    requestAnimationFrame(loop);
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    fpsAcc += dt; fpsN++; fpsT += dt;
    if (fpsT > 0.5) { const el = document.getElementById('fps'); if (el) el.textContent = Math.round(fpsN / fpsAcc) + ' FPS'; fpsAcc = 0; fpsN = 0; fpsT = 0; }
    const g = BL.game;
    if (g) {
      g.update(dt);
      if (BL.game === g) g.render(renderer);
      return;
    }
    if (!bg) buildBackdrop();
    bg.t += dt * 0.05;
    const W = bg.world.W * BL.CS, H = bg.world.H * BL.CS;
    bg.cam.position.set(W / 2 + Math.cos(bg.t) * W * 0.55, 34, H / 2 + Math.sin(bg.t) * H * 0.55);
    bg.cam.lookAt(W / 2, 0, H / 2);
    for (const c of bg.chars) BL.models.animateCharacter(c, { speed: 0, crouch: 0, pitch: 0, dt });
    renderer.render(bg.scene, bg.cam);
  }

  window.addEventListener('resize', () => {
    renderer.setSize(innerWidth, innerHeight);
    if (BL.game) BL.game.resize(innerWidth, innerHeight);
    if (bg) { bg.cam.aspect = innerWidth / innerHeight; bg.cam.updateProjectionMatrix(); }
  });

  // free the backdrop while a match runs
  const origStart = BL.ui.startMatch;
  BL.ui.startMatch = function (cfg) {
    if (bg) { bg.world.dispose(); bg = null; }
    origStart(cfg);
  };

  BL.ui.init();
  requestAnimationFrame(loop);
})(window.BL);
