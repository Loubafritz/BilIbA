// 3D models built from primitives: viewmodels, knives, gloves, characters
(function (BL) {
  'use strict';
  const M = {};
  const matCache = {};

  function std(color, rough, metal) {
    const k = color + '|' + rough + '|' + metal;
    if (!matCache[k]) matCache[k] = new THREE.MeshStandardMaterial({ color, roughness: rough == null ? 0.6 : rough, metalness: metal || 0 });
    return matCache[k];
  }
  function skinMat(skin) {
    const k = 'skin|' + (skin ? skin.id : 'none');
    if (!matCache[k]) {
      matCache[k] = skin
        ? new THREE.MeshStandardMaterial({ map: BL.skinTexture(skin), roughness: skin.pattern === 'steel' ? 0.25 : 0.45, metalness: skin.pattern === 'steel' ? 0.8 : 0.25 })
        : new THREE.MeshStandardMaterial({ color: 0x3a3d42, roughness: 0.5, metalness: 0.35 });
    }
    return matCache[k];
  }
  M.std = std; M.skinMat = skinMat;

  function box(w, h, d, mat, x, y, z, parent) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x || 0, y || 0, z || 0);
    if (parent) parent.add(m);
    return m;
  }
  function cyl(r, len, mat, x, y, z, parent, rt) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rt || r, r, len, 10), mat);
    m.rotation.x = Math.PI / 2;
    m.position.set(x || 0, y || 0, z || 0);
    if (parent) parent.add(m);
    return m;
  }

  const DARK = () => std(0x1c1e21, 0.5, 0.6);
  const MID = () => std(0x2c2f33, 0.55, 0.5);

  // Gun specs (local units: metres-ish, -Z is forward)
  const SPECS = {
    vex18:   { kind: 'pistol', L: 0.19, H: 0.04, grip: 0.1 },
    p9:      { kind: 'pistol', L: 0.2, H: 0.042, grip: 0.105 },
    stinger: { kind: 'pistol', L: 0.21, H: 0.044, grip: 0.11, comp: true },
    hammer:  { kind: 'pistol', L: 0.26, H: 0.055, grip: 0.12, big: true },
    wasp:    { kind: 'smg', L: 0.36, H: 0.07, mag: 'stick', stock: 'wire', barrel: 0.08 },
    hornet:  { kind: 'smg', L: 0.42, H: 0.075, mag: 'stick', stock: 'solid', barrel: 0.12, supp: true },
    rattler: { kind: 'shotgun', L: 0.55, H: 0.075, mag: 'tube', stock: 'solid', barrel: 0.35 },
    jackal:  { kind: 'rifle', L: 0.55, H: 0.08, mag: 'curved', stock: 'skeleton', barrel: 0.2 },
    lancer:  { kind: 'rifle', L: 0.55, H: 0.08, mag: 'straight', stock: 'solid', barrel: 0.22, rail: true },
    ravager: { kind: 'rifle', L: 0.6, H: 0.085, mag: 'curved', stock: 'solid', barrel: 0.24 },
    sentinel:{ kind: 'rifle', L: 0.62, H: 0.085, mag: 'straight', stock: 'solid', barrel: 0.25, rail: true, supp: true },
    kestrel: { kind: 'sniper', L: 0.7, H: 0.07, mag: 'box', stock: 'solid', barrel: 0.35, scope: 0.026 },
    longbow: { kind: 'sniper', L: 0.8, H: 0.09, mag: 'box', stock: 'thumb', barrel: 0.4, scope: 0.034 }
  };
  M.SPECS = SPECS;

  // Build a gun mesh group. returns {group, muzzle (Object3D), mag (Object3D), slide}
  M.buildGun = function (wid, skin, lowDetail) {
    const sp = SPECS[wid] || SPECS.ravager;
    const g = new THREE.Group();
    const body = skinMat(skin), dark = DARK(), mid = MID();
    const muzzle = new THREE.Object3D();
    let mag = null, slide = null;

    if (sp.kind === 'pistol') {
      slide = box(0.034, sp.H * 0.55, sp.L, body, 0, sp.H * 0.3, -sp.L * 0.45, g);
      box(0.03, sp.H * 0.5, sp.L * 0.85, mid, 0, -sp.H * 0.05, -sp.L * 0.42, g);
      const grip = box(0.03, sp.grip, 0.045, sp.big ? body : dark, 0, -sp.grip * 0.5, -0.01, g);
      grip.rotation.x = 0.22;
      box(0.012, 0.03, 0.035, dark, 0, -0.035, -0.06, g); // trigger guard
      cyl(0.008, 0.04, dark, 0, sp.H * 0.3, -sp.L * 0.92, g);
      if (sp.comp) box(0.036, sp.H * 0.5, 0.04, dark, 0, sp.H * 0.3, -sp.L - 0.01, g);
      box(0.006, 0.01, 0.01, dark, 0, sp.H * 0.62, -sp.L * 0.85, g);
      box(0.012, 0.01, 0.01, dark, 0, sp.H * 0.62, -0.02, g);
      mag = new THREE.Object3D(); mag.position.set(0, -sp.grip, 0); g.add(mag);
      box(0.026, 0.02, 0.04, dark, 0, 0, 0, mag);
      muzzle.position.set(0, sp.H * 0.3, -sp.L - 0.03);
    } else {
      const L = sp.L, H = sp.H;
      // receiver
      box(0.05, H, L * 0.45, body, 0, 0, -L * 0.2, g);
      // handguard
      box(0.046, H * 0.8, L * 0.35, sp.kind === 'shotgun' ? body : mid, 0, -0.004, -L * 0.6, g);
      // barrel
      cyl(0.011, sp.barrel + L * 0.2, dark, 0, H * 0.15, -L * 0.75 - sp.barrel * 0.4, g);
      if (sp.supp) cyl(0.02, 0.14, dark, 0, H * 0.15, -L * 0.8 - sp.barrel - 0.04, g);
      // grip
      const grip = box(0.034, 0.11, 0.045, dark, 0, -H * 0.5 - 0.045, 0.02, g); grip.rotation.x = 0.3;
      box(0.012, 0.03, 0.05, dark, 0, -H * 0.6, -0.05, g);
      // stock
      if (sp.stock === 'solid' || sp.stock === 'thumb') {
        const s = box(0.045, H * 1.05, 0.26, body, 0, -0.01, 0.17, g); s.rotation.x = -0.05;
        box(0.047, H * 1.2, 0.03, dark, 0, -0.012, 0.3, g);
        if (sp.stock === 'thumb') box(0.03, 0.04, 0.06, mid, 0, -H * 0.7, 0.12, g);
      } else if (sp.stock === 'skeleton') {
        box(0.02, 0.015, 0.25, dark, 0, H * 0.25, 0.15, g);
        box(0.02, 0.015, 0.25, dark, 0, -H * 0.3, 0.15, g);
        box(0.04, H * 1.1, 0.03, body, 0, -0.01, 0.28, g);
      } else if (sp.stock === 'wire') {
        box(0.012, 0.012, 0.2, dark, 0.015, 0, 0.12, g);
        box(0.012, 0.012, 0.2, dark, -0.015, 0, 0.12, g);
        box(0.04, 0.06, 0.012, dark, 0, -0.01, 0.22, g);
      }
      // rail / sights
      if (sp.rail) { box(0.022, 0.012, L * 0.6, dark, 0, H * 0.56, -L * 0.35, g); box(0.02, 0.04, 0.05, dark, 0, H * 0.7, -0.02, g); }
      box(0.008, 0.025, 0.01, dark, 0, H * 0.6, -L * 0.85, g);
      // scope
      if (sp.scope) {
        const sc = cyl(sp.scope, 0.26, dark, 0, H * 0.5 + sp.scope + 0.01, -L * 0.3, g);
        cyl(sp.scope * 1.35, 0.05, dark, 0, H * 0.5 + sp.scope + 0.01, -L * 0.3 - 0.14, g);
        cyl(sp.scope * 1.25, 0.04, dark, 0, H * 0.5 + sp.scope + 0.01, -L * 0.3 + 0.13, g);
        box(0.015, 0.02, 0.02, dark, 0, H * 0.5 + 0.005, -L * 0.36, g);
        box(0.015, 0.02, 0.02, dark, 0, H * 0.5 + 0.005, -L * 0.22, g);
        const lens = new THREE.Mesh(new THREE.CircleGeometry(sp.scope * 0.9, 16), std(0x2a5a8a, 0.1, 0.9));
        lens.position.set(0, H * 0.5 + sp.scope + 0.01, -L * 0.3 + 0.151); g.add(lens);
        void sc;
      }
      // magazine
      mag = new THREE.Object3D(); mag.position.set(0, -H * 0.5, -L * 0.28); g.add(mag);
      if (sp.mag === 'curved') {
        for (let i = 0; i < 4; i++) { const m = box(0.03, 0.045, 0.05, i % 2 ? body : dark, 0, -0.02 - i * 0.04, -i * 0.012, mag); m.rotation.x = -0.15 * i; }
      } else if (sp.mag === 'straight' || sp.mag === 'stick') {
        box(0.028, sp.mag === 'stick' ? 0.15 : 0.13, 0.05, dark, 0, -0.07, 0, mag);
      } else if (sp.mag === 'box') {
        box(0.035, 0.06, 0.08, dark, 0, -0.03, 0, mag);
      } else if (sp.mag === 'tube') {
        cyl(0.014, L * 0.5, dark, 0, H * 0.4, -L * 0.25, mag);
        const pump = box(0.05, 0.045, 0.14, mid, 0, H * 0.35, -L * 0.45, mag); void pump;
      }
      muzzle.position.set(0, H * 0.15, -L * 0.8 - sp.barrel - (sp.supp ? 0.12 : 0.02));
    }
    g.add(muzzle);
    if (lowDetail) g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    return { group: g, muzzle, mag, slide, spec: sp };
  };

  // ---------------------------------------------------------------- knives
  function bladeShape(type) {
    const s = new THREE.Shape();
    switch (type) {
      case 'curved': // karambit
        s.moveTo(0, 0); s.quadraticCurveTo(0.06, 0.02, 0.1, -0.06); s.quadraticCurveTo(0.11, -0.1, 0.085, -0.11);
        s.quadraticCurveTo(0.08, -0.05, 0.02, -0.025); s.lineTo(0, -0.02); s.closePath(); break;
      case 'long':
        s.moveTo(0, 0); s.lineTo(0.2, 0.004); s.lineTo(0.24, -0.012); s.lineTo(0.2, -0.026); s.lineTo(0, -0.026); s.closePath(); break;
      case 'bowie':
        s.moveTo(0, 0); s.lineTo(0.15, 0.002); s.quadraticCurveTo(0.2, 0.01, 0.22, -0.005); s.lineTo(0.17, -0.04); s.lineTo(0, -0.04); s.closePath(); break;
      case 'tanto':
        s.moveTo(0, 0); s.lineTo(0.16, 0); s.lineTo(0.19, -0.012); s.lineTo(0.16, -0.032); s.lineTo(0, -0.032); s.closePath(); break;
      case 'butterfly':
        s.moveTo(0, 0); s.lineTo(0.13, 0); s.lineTo(0.16, -0.01); s.lineTo(0.13, -0.024); s.lineTo(0, -0.024); s.closePath(); break;
      default:
        s.moveTo(0, 0); s.lineTo(0.15, 0); s.quadraticCurveTo(0.18, -0.005, 0.18, -0.012); s.lineTo(0.15, -0.03); s.lineTo(0, -0.03); s.closePath();
    }
    return s;
  }

  M.buildKnife = function (knifeType, skin) {
    const k = BL.KNIVES[knifeType] || BL.KNIVES.combat;
    const g = new THREE.Group();
    const bladeMat = skin ? skinMat(skin) : std(0xc9ced4, 0.25, 0.85);
    const geo = new THREE.ExtrudeGeometry(bladeShape(k.blade), { depth: 0.004, bevelEnabled: true, bevelSize: 0.002, bevelThickness: 0.002, bevelSegments: 1 });
    // normalise UVs for skin texture
    const pos = geo.attributes.position, uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getX(i) * 4, pos.getY(i) * 4);
    const blade = new THREE.Mesh(geo, bladeMat);
    // orient: blade extends along -Z, edge down
    blade.rotation.y = Math.PI / 2;
    blade.position.set(-0.002, 0.012, -0.03);
    g.add(blade);
    const handleMat = std(k.blade === 'butterfly' ? 0x7a7f86 : 0x1d1f22, 0.6, k.blade === 'butterfly' ? 0.7 : 0.1);
    if (k.blade === 'curved') {
      const h = box(0.022, 0.03, 0.1, handleMat, 0, -0.005, 0.03, g); h.rotation.x = -0.4;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.018, 0.005, 6, 14), std(0x9aa0a6, 0.3, 0.8));
      ring.position.set(0, -0.03, 0.09); ring.rotation.y = Math.PI / 2; g.add(ring);
    } else if (k.blade === 'butterfly') {
      const hl = box(0.01, 0.022, 0.12, handleMat, 0.008, 0, 0.04, g);
      const hr = box(0.01, 0.022, 0.12, handleMat, -0.008, 0, 0.04, g);
      g.userData.halves = [hl, hr];
    } else {
      box(0.06, 0.012, 0.012, std(0x2a2c2f, 0.4, 0.8), 0, 0, -0.025, g); // guard
      box(0.022, 0.03, 0.11, handleMat, 0, 0, 0.03, g);
      box(0.026, 0.034, 0.012, std(0x2a2c2f, 0.4, 0.8), 0, 0, 0.09, g);
    }
    return g;
  };

  // ---------------------------------------------------------------- hands
  M.buildArm = function (gloveSkin, sleeveColor, gloveType) {
    const arm = new THREE.Group();
    const sleeve = std(sleeveColor || 0x4a4f3a, 0.9, 0);
    const glove = gloveSkin ? skinMat(gloveSkin) : std(0x2e2b26, 0.8, 0);
    const forearm = box(0.075, 0.075, 0.32, sleeve, 0, 0, 0.18, arm);
    void forearm;
    const cuffMat = gloveType === 'wraps' ? std(0xd9d2c1, 0.9, 0) : glove;
    box(0.08, 0.08, 0.05, cuffMat, 0, 0, 0.03, arm);
    const hand = box(0.07, 0.04, 0.085, glove, 0, -0.005, -0.04, arm);
    void hand;
    // fingers
    for (let i = 0; i < 4; i++) box(0.015, 0.018, 0.05, glove, -0.025 + i * 0.017, -0.02, -0.08, arm);
    box(0.018, 0.018, 0.045, glove, 0.04, 0.005, -0.04, arm); // thumb
    if (gloveType === 'tactical') box(0.072, 0.012, 0.05, std(0x111111, 0.5, 0.3), 0, 0.02, -0.04, arm);
    if (gloveType === 'sport') box(0.081, 0.02, 0.02, std(0xffffff, 0.7, 0), 0, 0, 0.055, arm);
    return arm;
  };

  // ---------------------------------------------------------------- characters
  const TEAM_LOOK = {
    T: { body: 0x7a5c3a, vest: 0x4d3a26, pants: 0x5a5040, head: 0x2b2b2b, accent: 0xe0a03a },
    CT: { body: 0x34465c, vest: 0x1f2b3a, pants: 0x2b3340, head: 0x1a2430, accent: 0x5aa0e6 },
    FFA: { body: 0x55585c, vest: 0x333538, pants: 0x3a3c40, head: 0x222222, accent: 0xff5555 }
  };

  M.buildCharacter = function (team, weaponId) {
    const look = TEAM_LOOK[team] || TEAM_LOOK.FFA;
    const root = new THREE.Group();
    const body = new THREE.Group(); root.add(body);
    const mBody = std(look.body, 0.85, 0), mVest = std(look.vest, 0.7, 0.1), mPants = std(look.pants, 0.9, 0);
    const mSkin = std(0xc89d7c, 0.8, 0), mHead = std(look.head, 0.6, 0.2), mAcc = std(look.accent, 0.5, 0.2);
    const mBoot = std(0x1a1a1a, 0.8, 0);

    const hips = new THREE.Group(); hips.position.y = 0.92; body.add(hips);
    const torso = new THREE.Group(); hips.add(torso);
    box(0.42, 0.52, 0.24, mBody, 0, 0.3, 0, torso);
    box(0.44, 0.38, 0.27, mVest, 0, 0.34, 0, torso);
    box(0.12, 0.05, 0.28, mAcc, 0.12, 0.5, 0, torso);
    const neck = new THREE.Group(); neck.position.y = 0.6; torso.add(neck);
    const head = box(0.22, 0.24, 0.24, mSkin, 0, 0.14, 0, neck);
    box(0.25, 0.13, 0.27, mHead, 0, 0.23, 0, neck); // helmet / cap
    box(0.2, 0.06, 0.03, std(0x111111, 0.3, 0.5), 0, 0.15, -0.125, neck); // goggles/visor
    head.userData.part = 'head';

    function limb(len, w, mat, foot) {
      const g = new THREE.Group();
      box(w, len * 0.5, w, mat, 0, -len * 0.25, 0, g);
      const lower = new THREE.Group(); lower.position.y = -len * 0.5; g.add(lower);
      box(w * 0.9, len * 0.5, w * 0.9, mat, 0, -len * 0.25, 0, lower);
      if (foot) box(w, 0.08, w * 1.6, mBoot, 0, -len * 0.5 + 0.02, -0.04, lower);
      else box(w * 0.85, 0.08, w * 0.85, mSkin, 0, -len * 0.52, 0, lower);
      g.userData.lower = lower;
      return g;
    }
    const legL = limb(0.9, 0.16, mPants, true); legL.position.set(-0.11, 0, 0); hips.add(legL);
    const legR = limb(0.9, 0.16, mPants, true); legR.position.set(0.11, 0, 0); hips.add(legR);
    const armL = limb(0.6, 0.11, mBody, false); armL.position.set(-0.27, 0.55, 0); torso.add(armL);
    const armR = limb(0.6, 0.11, mBody, false); armR.position.set(0.27, 0.55, 0); torso.add(armR);
    // hold-weapon pose
    armR.rotation.x = -1.2; armR.userData.lower.rotation.x = -0.3;
    armR.rotation.z = -0.15;
    armL.rotation.x = -1.35; armL.rotation.z = 0.55; armL.userData.lower.rotation.x = -0.3;

    const gunHolder = new THREE.Group(); gunHolder.position.set(0.12, 0.42, -0.35); torso.add(gunHolder);
    root.userData = { body, hips, torso, neck, legL, legR, armL, armR, gunHolder, walk: 0, dead: 0, gunId: null };
    M.setCharacterWeapon(root, weaponId);
    root.traverse(o => { if (o.isMesh) { o.castShadow = true; } });
    return root;
  };

  M.setCharacterWeapon = function (ch, wid) {
    const u = ch.userData;
    if (u.gunId === wid) return;
    u.gunId = wid;
    while (u.gunHolder.children.length) u.gunHolder.remove(u.gunHolder.children[0]);
    if (!wid) return;
    const w = BL.WEAPONS[wid];
    let m;
    if (!w || w.type === 'knife') m = M.buildKnife('combat');
    else if (w.type === 'grenade') m = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), std(0x3d4a2a, 0.6, 0.2));
    else m = M.buildGun(wid, null, true).group;
    m.scale.setScalar(1.25);
    u.gunHolder.add(m);
  };

  // pose: { speed (0..1), crouch (0..1), pitch, dt, dead }
  M.animateCharacter = function (ch, s) {
    const u = ch.userData;
    if (s.dead) {
      u.dead = Math.min(1, u.dead + s.dt * 2.6);
      const e = 1 - Math.pow(1 - u.dead, 3);
      u.body.rotation.x = e * (u.deathDir || 1) * 1.45;
      u.body.position.y = -e * 0.2;
      u.armL.rotation.z = 0.55 - e * 1.3; u.armR.rotation.x = -1.2 + e * 1.8;
      u.legL.rotation.x = e * 0.3; u.legR.rotation.x = -e * 0.2;
      return;
    }
    if (u.dead) { u.dead = 0; u.body.rotation.x = 0; u.body.position.y = 0; u.armL.rotation.z = 0.55; u.armR.rotation.x = -1.2; u.legL.rotation.x = 0; u.legR.rotation.x = 0; }
    u.walk += s.dt * (4 + s.speed * 7) * (s.speed > 0.05 ? 1 : 0);
    const amp = Math.min(1, s.speed) * 0.7;
    const sw = Math.sin(u.walk) * amp;
    const cr = s.crouch || 0;
    u.legL.rotation.x = sw - cr * 1.1; u.legR.rotation.x = -sw - cr * 1.1;
    u.legL.userData.lower.rotation.x = Math.max(0, -Math.sin(u.walk)) * amp + cr * 1.9;
    u.legR.userData.lower.rotation.x = Math.max(0, Math.sin(u.walk)) * amp + cr * 1.9;
    u.hips.position.y = 0.92 - cr * 0.38 + Math.abs(Math.cos(u.walk)) * amp * 0.04;
    u.torso.rotation.x = -cr * 0.25 + Math.max(-0.5, Math.min(0.5, -(s.pitch || 0) * 0.5));
    u.neck.rotation.x = Math.max(-0.6, Math.min(0.6, (s.pitch || 0) * 0.5));
  };

  M.characterDeathDir = function (ch, dir) { ch.userData.deathDir = dir; };

  BL.models = M;
})(window.BL);
