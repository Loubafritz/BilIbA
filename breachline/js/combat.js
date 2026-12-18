// Entities, inventory, firing, damage, grenades
(function (BL) {
  'use strict';
  const V3 = THREE.Vector3;
  const RUN = 6.3, WALK_F = 0.52, CROUCH_F = 0.34;
  BL.MOVE = { RUN, WALK_F, CROUCH_F, JUMP: 5.8, GRAV: 15.5, ACC: 55, AIR: 9, R: 0.38 };

  class Entity {
    constructor(o) {
      this.id = o.id; this.name = o.name || 'Player'; this.team = o.team || 'T';
      this.isBot = !!o.bot; this.isLocal = !!o.local; this.level = o.level || 2;
      this.pos = new V3(); this.vel = new V3(); this.yaw = 0; this.pitch = 0;
      this.height = 1.8; this.crouch = 0; this.onGround = true;
      this.hp = 100; this.armor = 0; this.helmet = false; this.kit = false; this.alive = false;
      this.money = BL.ECON.start;
      this.inv = { primary: null, secondary: null, nades: [], bomb: false };
      this.ammo = {};
      this.slot = 'secondary'; this.lastSlot = 'knife';
      this.k = 0; this.d = 0; this.a = 0; this.mvp = 0; this.score = 0; this.hsk = 0;
      this.roundKills = 0; this.roundDmg = {}; this.dmgDealt = 0;
      this.punch = { x: 0, y: 0 }; this.shotsFired = 0; this.nextFire = 0; this.reloadEnd = 0; this.drawEnd = 0;
      this.spray = 0; this.scoped = 0; this.flash = 0; this.lastHurt = 0;
      this.model = null; this.net = null;
    }
    eye() { return new V3(this.pos.x, this.pos.y + (1.64 - this.crouch * 0.46), this.pos.z); }
    dir() {
      const cp = Math.cos(this.pitch);
      return new V3(-Math.sin(this.yaw) * cp, Math.sin(this.pitch), -Math.cos(this.yaw) * cp);
    }
    weaponId() {
      if (this.slot === 'primary') return this.inv.primary;
      if (this.slot === 'secondary') return this.inv.secondary;
      if (this.slot === 'nade') return this.inv.nades[0] || null;
      if (this.slot === 'bomb') return 'bomb';
      return 'knife';
    }
    weapon() { return BL.WEAPONS[this.weaponId()] || null; }
    speedMul() { const w = this.weapon(); return w ? w.spd : 1; }

    giveWeapon(wid) {
      const w = BL.WEAPONS[wid]; if (!w) return;
      if (w.type === 'grenade') { if (this.inv.nades.length < 4 && this.inv.nades.filter(n => n === wid).length < (wid === 'flash' ? 2 : 1)) this.inv.nades.push(wid); return; }
      if (w.slot === 1) this.inv.primary = wid; else if (w.slot === 2) this.inv.secondary = wid;
      this.ammo[wid] = { mag: w.mag, res: w.res };
    }
    resetLoadout() {
      this.inv = { primary: null, secondary: this.team === 'T' ? 'vex18' : 'p9', nades: [], bomb: false };
      this.ammo = {}; this.giveWeapon(this.inv.secondary);
      this.armor = 0; this.helmet = false; this.kit = false;
    }
    refill() { for (const k in this.ammo) { const w = BL.WEAPONS[k]; if (w) this.ammo[k] = { mag: w.mag, res: w.res }; } }

    switchTo(slot, now) {
      if (slot === this.slot) return false;
      if (slot === 'primary' && !this.inv.primary) return false;
      if (slot === 'secondary' && !this.inv.secondary) return false;
      if (slot === 'nade' && !this.inv.nades.length) return false;
      if (slot === 'bomb' && !this.inv.bomb) return false;
      this.lastSlot = this.slot; this.slot = slot;
      this.reloadEnd = 0; this.scoped = 0;
      this.drawEnd = now + (slot === 'knife' ? 0.35 : 0.6);
      this.nextFire = Math.max(this.nextFire, this.drawEnd - 0.1);
      this.shotsFired = 0;
      return true;
    }
    bestSlot() { return this.inv.primary ? 'primary' : this.inv.secondary ? 'secondary' : 'knife'; }

    hitSpheres() {
      const c = this.crouch, p = this.pos;
      return [
        { part: 'head', y: 1.62 - c * 0.47, r: 0.15 },
        { part: 'chest', y: 1.32 - c * 0.38, r: 0.25 },
        { part: 'stomach', y: 1.02 - c * 0.3, r: 0.24 },
        { part: 'legs', y: 0.62 - c * 0.2, r: 0.2 },
        { part: 'legs', y: 0.25 - c * 0.05, r: 0.2 }
      ].map(s => ({ part: s.part, c: new V3(p.x, p.y + s.y, p.z), r: s.r }));
    }
  }
  BL.Entity = Entity;

  // ---------------------------------------------------------------- helpers
  function raySphere(o, d, c, r) {
    const oc = new V3().subVectors(o, c);
    const b = oc.dot(d), cc = oc.lengthSq() - r * r;
    const h = b * b - cc;
    if (h < 0) return -1;
    const t = -b - Math.sqrt(h);
    return t >= 0 ? t : -1;
  }

  function recoilFor(w, i) {
    // deterministic spray pattern: climb, then sway
    const s = w.rec || 1;
    const climb = i < 10 ? (0.0105 - i * 0.0006) : 0.0018;
    const sway = i < 6 ? (i % 2 ? 0.0012 : -0.0008) : Math.sin(i * 0.55) * 0.0085;
    return { x: sway * s, y: climb * s };
  }
  BL.recoilFor = recoilFor;

  BL.inaccuracy = function (e, w) {
    if (!w || w.type === 'knife' || w.type === 'grenade') return 0;
    const hs = Math.hypot(e.vel.x, e.vel.z);
    const runFrac = Math.min(1, hs / (RUN * w.spd));
    let inacc = w.inacc;
    let moveFactor = runFrac < 0.34 ? runFrac * 0.15 : runFrac; // walking is accurate
    inacc += (w.move || 0.05) * moveFactor;
    if (!e.onGround) inacc += 0.12;
    if (e.crouch > 0.5) inacc *= 0.75;
    if (w.type === 'sniper' && !e.scoped) inacc += w.unscoped || 0.06;
    if (w.auto) inacc += Math.min(0.02, e.spray * 0.0025);
    return inacc;
  };

  // Fire a weapon for an entity. match supplies world, entities, fx and damage routing.
  BL.fire = function (match, e, now, opts) {
    const w = e.weapon();
    if (!w || w.type === 'grenade') return false;
    if (now < e.nextFire || now < e.drawEnd) return false;
    opts = opts || {};
    if (w.type === 'knife') {
      const heavy = !!opts.alt;
      e.nextFire = now + (heavy ? 1.0 : 0.45);
      const o = e.eye(), d = e.dir();
      let best = null;
      for (const t of match.entities.values()) {
        if (t === e || !t.alive || (!match.ffa && t.team === e.team && !match.ff)) continue;
        for (const s of t.hitSpheres()) {
          const tt = raySphere(o, d, s.c, s.r + 0.1);
          if (tt >= 0 && tt < (heavy ? 1.6 : 1.9) && (!best || tt < best.t)) best = { t: tt, ent: t, part: s.part };
        }
      }
      match.onShot(e, 'knife', o, d, best ? best.t : 1.5, heavy);
      if (best) {
        // backstab
        const toV = new V3().subVectors(best.ent.pos, e.pos).setY(0).normalize();
        const facing = new V3(-Math.sin(best.ent.yaw), 0, -Math.cos(best.ent.yaw));
        const back = toV.dot(facing) > 0.5;
        const dmg = back ? (heavy ? 180 : 90) : (heavy ? 65 : 40);
        match.applyDamage(e, best.ent, dmg, best.part === 'head', 'knife', d, w.ap);
      }
      return true;
    }
    const am = e.ammo[w.id];
    if (!am) return false;
    if (now < e.reloadEnd) return false;
    if (am.mag <= 0) { e.nextFire = now + 0.2; if (e.isLocal) BL.audio.play('empty'); if (am.res > 0) BL.startReload(e, now); return false; }
    am.mag--;
    e.nextFire = now + 60 / w.rpm;
    const o = e.eye();
    const aim = e.dir();
    // apply punch to aim
    const yaw = e.yaw - e.punch.x, pitch = e.pitch + e.punch.y;
    const cp = Math.cos(pitch);
    const base = new V3(-Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp);
    void aim;
    const inacc = BL.inaccuracy(e, w) + (opts.extraSpread || 0);
    const pellets = w.pellets || 1;
    let firstHit = null;
    for (let p = 0; p < pellets; p++) {
      const d = base.clone();
      if (inacc > 0) {
        const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * inacc;
        const right = new V3(Math.cos(yaw), 0, -Math.sin(yaw));
        const up = new V3().crossVectors(right, d).normalize();
        d.addScaledVector(right, Math.cos(a) * r).addScaledVector(up, Math.sin(a) * r).normalize();
      }
      const res = BL.traceShot(match, e, o, d, w);
      if (p === 0) firstHit = res;
      match.onShot(e, w.id, o, d, res.t, false, res, p === 0);
    }
    // recoil
    const rc = recoilFor(w, e.shotsFired);
    e.punch.y += rc.y * (e.crouch > 0.5 ? 0.85 : 1);
    e.punch.x += rc.x;
    e.shotsFired++; e.spray++;
    if (w.type === 'sniper') e.scoped = 0;
    return firstHit || true;
  };

  BL.traceShot = function (match, e, o, d, w) {
    const wall = match.world.raycast(o, d, 250);
    const maxT = wall ? wall.t : 250;
    let best = null;
    for (const t of match.entities.values()) {
      if (t === e || !t.alive) continue;
      if (!match.ffa && t.team === e.team && !match.ff) continue;
      for (const s of t.hitSpheres()) {
        const tt = raySphere(o, d, s.c, s.r);
        if (tt >= 0 && tt < maxT && (!best || tt < best.t)) best = { t: tt, ent: t, part: s.part };
      }
    }
    if (best) {
      const mult = best.part === 'head' ? (w.hs || 4) : best.part === 'stomach' ? 1.25 : best.part === 'legs' ? 0.75 : 1;
      const dmg = w.dmg * mult * Math.pow(w.fall || 0.9, best.t / 12.7);
      match.applyDamage(e, best.ent, dmg, best.part === 'head', w.id, d, w.ap, best.part === 'legs');
      return { t: best.t, ent: best.ent, part: best.part, point: o.clone().addScaledVector(d, best.t) };
    }
    if (wall) return { t: wall.t, point: wall.point, normal: wall.normal };
    return { t: 250, point: o.clone().addScaledVector(d, 250) };
  };

  BL.armorCalc = function (target, dmg, head, ap, legs) {
    let hp = dmg;
    if (target.armor > 0 && !legs && (!head || target.helmet)) {
      hp = dmg * ap;
      const armorDmg = (dmg - hp) * 0.5;
      if (armorDmg > target.armor) { hp = Math.max(hp, dmg - target.armor * 2); target.armor = 0; }
      else target.armor -= armorDmg;
    }
    return Math.max(1, Math.round(hp));
  };

  BL.startReload = function (e, now) {
    const w = e.weapon();
    if (!w || !w.mag) return false;
    const am = e.ammo[w.id];
    if (!am || am.mag >= w.mag || am.res <= 0 || now < e.reloadEnd) return false;
    e.reloadEnd = now + w.rl; e.scoped = 0; e.reloading = w.id;
    return true;
  };
  BL.finishReload = function (e) {
    const w = BL.WEAPONS[e.reloading];
    if (!w) return;
    const am = e.ammo[w.id];
    if (am) { const need = w.mag - am.mag, take = Math.min(need, am.res); am.mag += take; am.res -= take; }
    e.reloading = null;
  };

  // ---------------------------------------------------------------- grenades
  class Grenade {
    constructor(match, owner, type, pos, vel, id) {
      this.match = match; this.owner = owner; this.type = type; this.id = id;
      this.pos = pos.clone(); this.vel = vel.clone(); this.t = 0; this.done = false; this.still = 0;
      const col = type === 'he' ? 0x4a5a2a : type === 'flash' ? 0xb0b8c0 : 0x6a7680;
      this.mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.12, 8), new THREE.MeshStandardMaterial({ color: col, roughness: 0.5, metalness: 0.4 }));
      this.mesh.castShadow = true;
      match.scene.add(this.mesh);
    }
    update(dt) {
      if (this.done) return;
      this.t += dt;
      const steps = 3;
      for (let s = 0; s < steps; s++) {
        const h = dt / steps;
        this.vel.y -= 12 * h;
        const sp = this.vel.length();
        if (sp > 0.001) {
          const d = this.vel.clone().divideScalar(sp);
          const hit = this.match.world.raycast(this.pos, d, sp * h + 0.06);
          if (hit) {
            this.pos.copy(hit.point).addScaledVector(hit.normal, 0.07);
            const n = hit.normal;
            const vn = n.clone().multiplyScalar(this.vel.dot(n));
            this.vel.sub(vn.multiplyScalar(1.5)).multiplyScalar(0.6);
            if (sp > 2) BL.audio.play('bounce', this.pos);
          } else this.pos.addScaledVector(this.vel, h);
        }
      }
      if (this.pos.y < 0.06) { this.pos.y = 0.06; this.vel.y = Math.abs(this.vel.y) * 0.3; this.vel.x *= 0.8; this.vel.z *= 0.8; }
      this.mesh.position.copy(this.pos);
      this.mesh.rotation.x += dt * 8; this.mesh.rotation.z += dt * 5;
      if (this.vel.length() < 0.4) this.still += dt;
      const fuse = this.type === 'smoke' ? (this.still > 0.4 || this.t > 3) : this.t > 1.6;
      if (fuse) this.detonate();
    }
    detonate() {
      this.done = true;
      this.match.scene.remove(this.mesh);
      this.match.onGrenade(this);
    }
  }
  BL.Grenade = Grenade;
})(window.BL);
