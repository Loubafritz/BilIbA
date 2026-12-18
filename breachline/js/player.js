// Local player: input, movement, viewmodel and animations
(function (BL) {
  'use strict';
  const V3 = THREE.Vector3;

  // ---------------------------------------------------------------- input
  const input = {
    keys: {}, pressed: {}, mouse: { l: false, r: false, lp: false, rp: false }, dx: 0, dy: 0, locked: false, enabled: false,
    reset() { this.keys = {}; this.pressed = {}; this.mouse = { l: false, r: false, lp: false, rp: false }; this.dx = this.dy = 0; },
    down(code) { return !!this.keys[code]; },
    hit(code) { const v = !!this.pressed[code]; return v; },
    endFrame() { this.pressed = {}; this.mouse.lp = this.mouse.rp = false; this.dx = this.dy = 0; }
  };
  BL.input = input;

  const GAME_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'KeyR', 'KeyE', 'KeyB', 'KeyF', 'KeyG', 'KeyQ', 'Tab', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'ControlLeft', 'ShiftLeft', 'KeyY', 'KeyU']);
  window.addEventListener('keydown', e => {
    if (!input.enabled) return;
    const typing = document.activeElement && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
    if (typing) return;
    // Block browser shortcuts while playing (Ctrl+D, Ctrl+S, Ctrl+F, Ctrl+R, Ctrl+P, Ctrl+W* etc.)
    if (BL.settings.blockShortcuts && (e.ctrlKey || e.metaKey || e.altKey || GAME_KEYS.has(e.code) || Object.values(BL.settings.keys).includes(e.code))) {
      if (e.code !== 'Escape' && e.code !== 'F11' && e.code !== 'F12') e.preventDefault();
    }
    if (!input.keys[e.code]) input.pressed[e.code] = true;
    input.keys[e.code] = true;
    // ctrl as crouch: ControlLeft code is registered even when combined
  }, true);
  window.addEventListener('keyup', e => { input.keys[e.code] = false; if (input.enabled && BL.settings.blockShortcuts) e.preventDefault(); }, true);
  window.addEventListener('blur', () => input.reset());
  window.addEventListener('mousemove', e => { if (input.locked) { input.dx += e.movementX; input.dy += e.movementY; } });
  window.addEventListener('mousedown', e => {
    if (!input.locked) return;
    if (e.button === 0) { input.mouse.l = true; input.mouse.lp = true; }
    if (e.button === 2) { input.mouse.r = true; input.mouse.rp = true; }
  });
  window.addEventListener('mouseup', e => { if (e.button === 0) input.mouse.l = false; if (e.button === 2) input.mouse.r = false; });
  window.addEventListener('contextmenu', e => { if (input.enabled) e.preventDefault(); });
  window.addEventListener('wheel', e => { if (input.locked) { input.wheel = (input.wheel || 0) + Math.sign(e.deltaY); } }, { passive: true });
  // beforeunload guard while in a match (Ctrl+W cannot be blocked without Keyboard Lock)
  window.addEventListener('beforeunload', e => { if (input.enabled && BL.settings.blockShortcuts) { e.preventDefault(); e.returnValue = ''; } });

  // ---------------------------------------------------------------- viewmodel
  class Viewmodel {
    constructor() {
      this.scene = new THREE.Scene();
      this.cam = new THREE.PerspectiveCamera(BL.settings.viewmodelFov, 1, 0.01, 10);
      this.scene.add(new THREE.HemisphereLight(0xffffff, 0x444444, 0.9));
      const d = new THREE.DirectionalLight(0xffffff, 0.9); d.position.set(1, 2, 1); this.scene.add(d);
      this.root = new THREE.Group(); this.scene.add(this.root);
      this.holder = new THREE.Group(); this.root.add(this.holder);
      this.cur = null; this.t = 0;
      this.kick = 0; this.swing = 0; this.swingSide = 1; this.inspect = 0; this.throwT = 0;
      this.sway = { x: 0, y: 0 }; this.bob = 0; this.muzzle = null;
    }
    setFov(f) { this.cam.fov = f; this.cam.updateProjectionMatrix(); }
    build(wid) {
      while (this.holder.children.length) this.holder.remove(this.holder.children[0]);
      this.cur = wid; this.muzzle = null; this.mag = null; this.inspect = 0;
      const w = BL.WEAPONS[wid];
      const glove = BL.equippedSkin('glove');
      const gloveType = glove ? glove.glove : 'sport';
      const team = BL.game && BL.game.me ? BL.game.me.team : 'CT';
      const sleeve = team === 'T' ? 0x5c4a30 : 0x2b3a4e;
      const g = new THREE.Group(); this.holder.add(g); this.gun = g;
      if (wid === 'bomb') {
        const b = new THREE.Group();
        const body = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.16), BL.models.std(0x3a3226, 0.7, 0.1)); b.add(body);
        const scr = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.01, 0.06), new THREE.MeshBasicMaterial({ color: 0x40ff60 })); scr.position.set(0, 0.065, 0); b.add(scr);
        for (let i = 0; i < 3; i++) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.15, 8), BL.models.std(0xb03020, 0.6)); c.rotation.z = Math.PI / 2; c.position.set(0, -0.02, -0.05 + i * 0.05); b.add(c); }
        b.position.set(0, -0.05, -0.1); g.add(b);
        const al = BL.models.buildArm(glove, sleeve, gloveType); al.position.set(-0.12, -0.08, 0.02); al.rotation.set(0, 0.5, 0); g.add(al);
        const ar = BL.models.buildArm(glove, sleeve, gloveType); ar.position.set(0.12, -0.08, 0.02); ar.rotation.set(0, -0.5, 0); g.add(ar);
        this.base = new V3(0.0, -0.2, -0.42); this.baseRotY = 0;
        return;
      }
      if (!w) return;
      if (w.type === 'knife') {
        const ks = BL.equippedSkin('knife');
        const knife = BL.models.buildKnife(ks ? ks.knife : 'combat', ks && ks.pattern !== 'steel' ? ks : null);
        knife.position.set(0, 0.02, -0.06); knife.rotation.x = -0.25;
        this.knife = knife; g.add(knife);
        const ar = BL.models.buildArm(glove, sleeve, gloveType); ar.position.set(0, -0.01, 0.02); g.add(ar);
        this.base = new V3(0.17, -0.17, -0.38); this.baseRotY = -0.1;
      } else if (w.type === 'grenade') {
        const col = w.nade === 'he' ? 0x4a5a2a : w.nade === 'flash' ? 0xb0b8c0 : 0x6a7680;
        const n = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.1, 10), BL.models.std(col, 0.5, 0.4));
        const top = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.05), BL.models.std(0x222222, 0.5, 0.6)); top.position.set(0, 0.06, 0.01); n.add(top);
        n.position.set(0, 0.03, -0.06); g.add(n);
        const ar = BL.models.buildArm(glove, sleeve, gloveType); ar.position.set(0, -0.01, 0.02); g.add(ar);
        this.base = new V3(0.17, -0.17, -0.36); this.baseRotY = 0;
      } else {
        const skin = BL.equippedSkin(wid);
        const gun = BL.models.buildGun(wid, skin);
        g.add(gun.group);
        this.muzzle = gun.muzzle; this.mag = gun.mag; this.magHome = gun.mag ? gun.mag.position.clone() : null;
        const ar = BL.models.buildArm(glove, sleeve, gloveType);
        ar.position.set(0.0, -0.08, 0.06); ar.rotation.set(0.35, 0, 0); g.add(ar);
        const al = BL.models.buildArm(glove, sleeve, gloveType);
        if (w.type === 'pistol') { al.position.set(-0.03, -0.09, 0.07); al.rotation.set(0.35, 0.35, 0.3); }
        else { al.position.set(-0.04, -0.07, -gun.spec.L * 0.55); al.rotation.set(0.2, 0.55, 0.4); }
        g.add(al);
        const big = w.type === 'rifle' || w.type === 'sniper' || w.type === 'shotgun';
        this.base = big ? new V3(0.17, -0.16, -0.5) : w.type === 'smg' ? new V3(0.15, -0.15, -0.42) : new V3(0.13, -0.13, -0.36);
        this.baseRotY = big ? 0.12 : 0.08;
      }
      if (BL.settings.hand === 'left') this.base.x *= -1;
    }
    fire(w) { this.kick = Math.min(1.2, this.kick + (w.type === 'sniper' || w.type === 'shotgun' ? 1.2 : w.type === 'pistol' ? 0.7 : 0.45)); this.inspect = 0; }
    slash(heavy) { this.swing = heavy ? 1.6 : 1; this.swingSide = heavy ? 0 : -this.swingSide || 1; this.inspect = 0; }
    startInspect() { this.inspect = 3.2; }
    throw() { this.throwT = 0.5; }

    update(dt, e, now) {
      this.t += dt;
      if (!this.base) return;
      const w = e.weapon();
      const speed = Math.hypot(e.vel.x, e.vel.z);
      // bob
      if (BL.settings.bob && e.onGround) this.bob += dt * speed * 1.35;
      const bobAmt = Math.min(1, speed / 6) * (BL.settings.bob ? 1 : 0.2);
      const bx = Math.sin(this.bob) * 0.012 * bobAmt, by = -Math.abs(Math.cos(this.bob)) * 0.012 * bobAmt;
      // sway follows mouse
      this.sway.x += (-BL.input.dx * 0.00025 - this.sway.x) * Math.min(1, dt * 10);
      this.sway.y += (BL.input.dy * 0.00025 - this.sway.y) * Math.min(1, dt * 10);
      this.kick = Math.max(0, this.kick - dt * 7);
      const p = this.root.position, r = this.root.rotation;
      p.set(this.base.x + bx + this.sway.x, this.base.y + by - this.sway.y - (e.onGround ? 0 : 0.015), this.base.z + this.kick * 0.045);
      r.set(this.kick * 0.09 + this.sway.y * 2, this.sway.x * 2 + (this.baseRotY || 0) * (BL.settings.hand === 'left' ? -1 : 1), 0);
      // crouch lowers a bit
      p.y -= e.crouch * 0.01;
      const g = this.holder;
      g.position.set(0, 0, 0); g.rotation.set(0, 0, 0);
      // draw
      const drawLeft = e.drawEnd - now;
      if (drawLeft > 0) {
        const k = Math.min(1, drawLeft / 0.6);
        g.position.y -= k * k * 0.25; g.rotation.x -= k * 0.9;
      }
      // reload
      if (e.reloadEnd > now && w && w.rl) {
        const prog = 1 - (e.reloadEnd - now) / w.rl;
        const dip = Math.sin(Math.min(1, prog) * Math.PI);
        g.rotation.z = dip * 0.6; g.rotation.x = dip * 0.25; g.position.y -= dip * 0.06;
        if (this.mag && this.magHome) {
          const out = prog < 0.25 ? prog / 0.25 : prog < 0.65 ? 1 : Math.max(0, 1 - (prog - 0.65) / 0.25);
          this.mag.position.set(this.magHome.x, this.magHome.y - out * 0.35, this.magHome.z);
          this.mag.visible = !(prog > 0.3 && prog < 0.5);
        }
        if (!this._r0 && prog > 0.2) { this._r0 = true; BL.audio.play('reload', null, 0); }
        if (!this._r1 && prog > 0.72) { this._r1 = true; BL.audio.play('reload', null, 1); }
      } else {
        this._r0 = this._r1 = false;
        if (this.mag && this.magHome) { this.mag.position.copy(this.magHome); this.mag.visible = true; }
      }
      // knife swing
      if (this.swing > 0) {
        this.swing = Math.max(0, this.swing - dt * 3.2);
        const s = Math.sin(Math.min(1, this.swing) * Math.PI);
        if (this.swingSide === 0) { g.rotation.x = -s * 1.4; g.position.z -= s * 0.12; g.position.y += s * 0.08; }
        else { g.rotation.y = s * 1.2 * this.swingSide; g.rotation.z = -s * 0.8 * this.swingSide; g.position.x -= s * 0.12 * this.swingSide; g.position.z -= s * 0.08; }
      }
      // throw
      if (this.throwT > 0) {
        this.throwT = Math.max(0, this.throwT - dt);
        const s = Math.sin((1 - this.throwT / 0.5) * Math.PI);
        g.rotation.x = -s * 1.2; g.position.z -= s * 0.15; g.position.y += s * 0.1;
      }
      // inspect (rotate weapon to show its finish)
      if (this.inspect > 0) {
        this.inspect = Math.max(0, this.inspect - dt);
        const k = 1 - this.inspect / 3.2;
        const ease = Math.sin(k * Math.PI);
        if (w && w.type === 'knife') {
          g.rotation.z = ease * 1.2 + Math.sin(k * Math.PI * 4) * 0.3 * ease; g.rotation.y = -ease * 0.8;
          g.position.x -= ease * 0.08; g.position.y += ease * 0.04;
          if (this.knife && this.knife.userData.halves) this.knife.rotation.z = k * Math.PI * 4;
        } else {
          const phase = k < 0.5 ? k * 2 : 1;
          g.rotation.y = ease * (0.9 + Math.sin(phase * Math.PI) * 0.5); g.rotation.z = ease * 0.5 * Math.sin(k * Math.PI * 2);
          g.rotation.x = ease * 0.2; g.position.x -= ease * 0.1; g.position.y += ease * 0.05;
        }
      } else if (this.knife && this.knife.userData.halves) this.knife.rotation.z = 0;
      this.root.visible = !(e.scoped && w && w.type === 'sniper');
    }
  }
  BL.Viewmodel = Viewmodel;

  // ---------------------------------------------------------------- controller
  class LocalController {
    constructor(match, ent) {
      this.m = match; this.e = ent; this.vm = new Viewmodel(); this.vmWeapon = null;
      this.stepAcc = 0; this.wasGround = true; this.useHold = 0;
    }

    updateLook() {
      const e = this.e, s = BL.settings;
      const w = e.weapon();
      let sens = s.sens * 0.0022 * 0.5; // ~ 1.6 matches common feel
      if (e.scoped && w && w.scope) sens *= s.zoomSens * (e.scoped === 2 ? 0.2 : 0.45);
      e.yaw -= input.dx * sens;
      e.pitch -= input.dy * sens * (s.invertY ? -1 : 1);
      e.pitch = Math.max(-1.55, Math.min(1.55, e.pitch));
    }

    update(dt, now) {
      const e = this.e, m = this.m, K = BL.settings.keys, M = BL.MOVE;
      if (!e.alive) { this.vm.root.visible = false; return; }
      const frozen = m.phase === 'freeze' && !m.mode.ffa && !m.mode.aim;
      const canAct = !m.menuOpen;
      if (canAct) this.updateLook();

      // weapon switching
      if (canAct) {
        if (input.hit(K.slot1)) this.switchTo('primary', now);
        if (input.hit(K.slot2)) this.switchTo('secondary', now);
        if (input.hit(K.slot3)) this.switchTo('knife', now);
        if (input.hit(K.slot4)) { if (e.slot === 'nade' && e.inv.nades.length > 1) { e.inv.nades.push(e.inv.nades.shift()); this.vmWeapon = null; } else this.switchTo('nade', now); }
        if (input.hit(K.slot5)) this.switchTo('bomb', now);
        if (input.hit(K.lastWeapon)) this.switchTo(e.lastSlot, now);
        if (input.wheel) {
          const order = ['primary', 'secondary', 'knife', 'nade', 'bomb'].filter(s => s === 'knife' || (s === 'primary' && e.inv.primary) || (s === 'secondary' && e.inv.secondary) || (s === 'nade' && e.inv.nades.length) || (s === 'bomb' && e.inv.bomb));
          const i = order.indexOf(e.slot);
          this.switchTo(order[(i + (input.wheel > 0 ? 1 : -1) + order.length) % order.length], now);
          input.wheel = 0;
        }
      }
      const wid = e.weaponId();
      if (wid !== this.vmWeapon) { this.vm.build(wid); this.vmWeapon = wid; }

      // movement
      const crouchKey = input.down(K.crouch) || input.down('ControlRight');
      const target = crouchKey ? 1 : 0;
      e.crouch += (target - e.crouch) * Math.min(1, dt * 12);
      if (Math.abs(target - e.crouch) < 0.01) e.crouch = target;
      e.height = 1.8 - e.crouch * 0.5;
      let fx = 0, fz = 0;
      if (canAct && !frozen) {
        if (input.down(K.fwd)) fz -= 1; if (input.down(K.back)) fz += 1;
        if (input.down(K.left)) fx -= 1; if (input.down(K.right)) fx += 1;
      }
      const walking = input.down(K.walk);
      let maxSp = M.RUN * e.speedMul();
      if (e.scoped) maxSp *= 0.55;
      if (crouchKey && e.onGround) maxSp *= M.CROUCH_F; else if (walking) maxSp *= M.WALK_F;
      if (m.defusing === e.id || this.planting) maxSp = 0;
      const sin = Math.sin(e.yaw), cos = Math.cos(e.yaw);
      let wx = fx * cos + fz * sin, wz = -fx * sin + fz * cos;
      const wl = Math.hypot(wx, wz); if (wl > 0) { wx /= wl; wz /= wl; }
      const accel = e.onGround ? M.ACC : M.AIR;
      const tvx = wx * maxSp, tvz = wz * maxSp;
      if (e.onGround) {
        e.vel.x += (tvx - e.vel.x) * Math.min(1, accel * dt / Math.max(1, maxSp));
        e.vel.z += (tvz - e.vel.z) * Math.min(1, accel * dt / Math.max(1, maxSp));
        if (!wl) { e.vel.x *= Math.max(0, 1 - dt * 14); e.vel.z *= Math.max(0, 1 - dt * 14); }
      } else if (wl) {
        // limited air control (allows strafing)
        e.vel.x += wx * M.AIR * dt; e.vel.z += wz * M.AIR * dt;
        const hs = Math.hypot(e.vel.x, e.vel.z), cap = M.RUN * 1.08;
        if (hs > cap) { e.vel.x *= cap / hs; e.vel.z *= cap / hs; }
      }
      if (canAct && !frozen && input.hit(K.jump) && e.onGround) { e.vel.y = M.JUMP; e.onGround = false; }
      e.vel.y -= M.GRAV * dt;
      m.world.moveEntity(e, e.vel.x * dt, e.vel.z * dt, M.R);
      e.pos.y += e.vel.y * dt;
      // crouch-jump lifts legs
      const g = m.world.groundAt(e.pos.x, e.pos.z, M.R, e.pos.y + (e.onGround ? 0.6 : (crouchKey ? 0.32 : 0.02)));
      if (e.pos.y <= g + 0.001 || (e.onGround && e.pos.y - g < 0.6 && e.vel.y <= 0)) {
        if (!e.onGround && e.vel.y < -6) BL.audio.play('land', e.pos);
        e.pos.y = g; e.vel.y = 0; e.onGround = true;
      } else if (e.pos.y > g + 0.05) e.onGround = false;

      // footsteps (silent when walking/crouching)
      const hs = Math.hypot(e.vel.x, e.vel.z);
      if (e.onGround && hs > M.RUN * 0.6) {
        this.stepAcc += hs * dt;
        if (this.stepAcc > 2.3) { this.stepAcc = 0; BL.audio.play('step', null); m.noise(e, 18); }
      }

      // actions
      if (!canAct) return;
      const w = e.weapon();
      if (e.reloading && now >= e.reloadEnd) BL.finishReload(e);
      if (input.hit(K.reload)) { if (BL.startReload(e, now)) this.vm.inspect = 0; }
      if (input.hit(K.inspect) && e.reloadEnd < now) this.vm.startInspect();
      if (input.hit(K.drop)) m.dropCurrent(e);

      // use: plant / defuse / pick up
      const useDown = input.down(K.use) || (e.slot === 'bomb' && input.mouse.l);
      m.handleUse(e, useDown, dt, now, this);

      if (frozen && !m.mode.ffa) return;
      if (!w || e.slot === 'bomb') return;
      if (w.type === 'grenade') {
        if (input.mouse.lp || input.mouse.rp) this.pendingThrow = input.mouse.lp ? 1 : 0.45;
        if (this.pendingThrow && !input.mouse.l && !input.mouse.r) { m.throwGrenade(e, this.pendingThrow); this.vm.throw(); this.pendingThrow = 0; }
        return;
      }
      if (w.type === 'knife') {
        if (input.mouse.l && now >= e.nextFire) { if (BL.fire(m, e, now)) this.vm.slash(false); }
        else if (input.mouse.r && now >= e.nextFire) { if (BL.fire(m, e, now, { alt: true })) this.vm.slash(true); }
        return;
      }
      if (input.mouse.rp && w.scope) { e.scoped = (e.scoped + 1) % (w.scope === 2 ? 3 : 2); BL.audio.play('ui', 'tick'); }
      const trigger = w.auto ? input.mouse.l : input.mouse.lp;
      if (trigger) {
        const before = e.ammo[w.id] ? e.ammo[w.id].mag : 0;
        const res = BL.fire(m, e, now);
        if (res && e.ammo[w.id] && e.ammo[w.id].mag < before) {
          this.vm.fire(w);
          m.stats.shots++;
        }
      }
      if (!input.mouse.l) e.shotsFired = 0;
    }

    switchTo(slot, now) {
      if (this.e.switchTo(slot, now)) { BL.audio.play('draw'); this.pendingThrow = 0; }
    }
  }
  BL.LocalController = LocalController;
})(window.BL);
