// World: builds a map from its grid, handles collision, ray casts and navigation
(function (BL) {
  'use strict';
  const CS = 3;            // cell size (metres)
  const WALL_H = 7;
  const SOLID = { '#': { h: WALL_H, inset: 0 }, 'C': { h: 2.2, inset: 0.25 }, 'c': { h: 1.1, inset: 0.35 }, 'h': { h: 1.05, inset: 0.55 } };

  class World {
    constructor(mapId, scene, quality) {
      this.map = BL.MAPS[mapId];
      this.theme = BL.THEMES[this.map.theme];
      this.grid = this.map.grid;
      this.H = this.grid.length;
      this.W = Math.max(...this.grid.map(r => r.length));
      this.CS = CS;
      this.scene = scene;
      this.quality = quality || 'high';
      this.spawns = { T: [], CT: [], S: [], R: [] };
      this.sites = {};
      this.boxes = [];       // per-cell solid boxes: index -> {x0,x1,z0,z1,h}
      this.cells = new Array(this.W * this.H).fill(null);
      this.parse();
      this.buildNav();
      if (scene) this.build();
    }

    ch(cx, cz) { return (this.grid[cz] || '')[cx] || '#'; }
    idx(cx, cz) { return cz * this.W + cx; }
    cellOf(x, z) { return [Math.floor(x / CS), Math.floor(z / CS)]; }
    center(cx, cz) { return new THREE.Vector3((cx + 0.5) * CS, 0, (cz + 0.5) * CS); }

    parse() {
      const siteCells = { A: [], B: [] };
      for (let z = 0; z < this.H; z++) for (let x = 0; x < this.W; x++) {
        const c = this.ch(x, z);
        const s = SOLID[c];
        if (s) {
          const b = { x0: x * CS + s.inset, x1: (x + 1) * CS - s.inset, z0: z * CS + s.inset, z1: (z + 1) * CS - s.inset, h: s.h, c };
          this.cells[this.idx(x, z)] = b;
          this.boxes.push(b);
        }
        if (c === 'T') this.spawns.T.push([x, z]);
        if (c === 'D') this.spawns.CT.push([x, z]);
        if (c === 'S') this.spawns.S.push([x, z]);
        if (c === 'R') this.spawns.R.push([x, z]);
        if (c === 'A' || c === 'B') siteCells[c].push([x, z]);
      }
      for (const k of ['A', 'B']) {
        if (!siteCells[k].length) continue;
        let sx = 0, sz = 0, mnx = 1e9, mxx = -1e9, mnz = 1e9, mxz = -1e9;
        for (const [x, z] of siteCells[k]) { sx += x; sz += z; mnx = Math.min(mnx, x); mxx = Math.max(mxx, x); mnz = Math.min(mnz, z); mxz = Math.max(mxz, z); }
        const n = siteCells[k].length;
        this.sites[k] = {
          id: k, cells: siteCells[k],
          center: new THREE.Vector3((sx / n + 0.5) * CS, 0, (sz / n + 0.5) * CS),
          set: new Set(siteCells[k].map(c => c[0] + ',' + c[1])),
          rect: [mnx, mnz, mxx, mxz]
        };
      }
      // free spawns fallback: all open cells
      this.openCells = [];
      for (let z = 0; z < this.H; z++) for (let x = 0; x < this.W; x++) if (!this.cells[this.idx(x, z)]) this.openCells.push([x, z]);
    }

    siteAt(x, z) {
      const [cx, cz] = this.cellOf(x, z);
      for (const k in this.sites) if (this.sites[k].set.has(cx + ',' + cz)) return k;
      return null;
    }

    // ---------------------------------------------------------------- physics
    solidsNear(x0, x1, z0, z1) {
      const out = [];
      const cx0 = Math.floor(x0 / CS), cx1 = Math.floor(x1 / CS), cz0 = Math.floor(z0 / CS), cz1 = Math.floor(z1 / CS);
      for (let z = cz0; z <= cz1; z++) for (let x = cx0; x <= cx1; x++) {
        if (x < 0 || z < 0 || x >= this.W || z >= this.H) { out.push({ x0: x * CS, x1: (x + 1) * CS, z0: z * CS, z1: (z + 1) * CS, h: 99 }); continue; }
        const b = this.cells[this.idx(x, z)];
        if (b) out.push(b);
      }
      return out;
    }

    // ground height under a footprint for given feet y
    groundAt(x, z, r, feetY) {
      let g = 0;
      for (const b of this.solidsNear(x - r, x + r, z - r, z + r)) {
        if (x + r > b.x0 && x - r < b.x1 && z + r > b.z0 && z - r < b.z1 && b.h <= feetY + 0.05 && b.h > g) g = b.h;
      }
      return g;
    }

    // move a cylinder-ish AABB along axis, return resolved position and if stepped
    // ent: {pos(Vector3 feet), vel, onGround, height}
    moveEntity(ent, dx, dz, r, stepH) {
      const p = ent.pos;
      const step = stepH == null ? 0.55 : stepH;
      const tryAxis = (axis, d) => {
        if (!d) return;
        const nx = axis === 0 ? p.x + d : p.x, nz = axis === 1 ? p.z + d : p.z;
        const blocks = this.solidsNear(nx - r, nx + r, nz - r, nz + r);
        let blocked = null;
        for (const b of blocks) {
          if (nx + r > b.x0 && nx - r < b.x1 && nz + r > b.z0 && nz - r < b.z1) {
            if (b.h > p.y + 0.02 && 0 < p.y + ent.height) {
              if (ent.onGround && b.h - p.y <= step && this.headroom(nx, nz, r, b.h, ent.height)) { blocked = blocked || null; p.y = Math.max(p.y, b.h); continue; }
              blocked = b; break;
            }
          }
        }
        if (!blocked) { if (axis === 0) p.x = nx; else p.z = nz; return; }
        // slide flush against the block
        if (axis === 0) p.x = d > 0 ? blocked.x0 - r - 0.001 : blocked.x1 + r + 0.001;
        else p.z = d > 0 ? blocked.z0 - r - 0.001 : blocked.z1 + r + 0.001;
        if (axis === 0) ent.vel.x = 0; else ent.vel.z = 0;
      };
      // sub-step long moves to avoid tunnelling
      const n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dz)) / (r * 0.9)));
      for (let i = 0; i < n; i++) { tryAxis(0, dx / n); tryAxis(1, dz / n); }
    }
    headroom() { return true; } // open sky, no ceilings

    // ---------------------------------------------------------------- ray casting
    // Exact ray vs per-cell boxes using grid traversal. Returns {t, point, normal, box} or null
    raycast(o, d, maxT) {
      maxT = maxT || 300;
      let cx = Math.floor(o.x / CS), cz = Math.floor(o.z / CS);
      const stepX = d.x > 0 ? 1 : -1, stepZ = d.z > 0 ? 1 : -1;
      const tDX = d.x !== 0 ? Math.abs(CS / d.x) : Infinity, tDZ = d.z !== 0 ? Math.abs(CS / d.z) : Infinity;
      let tMX = d.x !== 0 ? ((stepX > 0 ? (cx + 1) * CS - o.x : o.x - cx * CS) / Math.abs(d.x)) : Infinity;
      let tMZ = d.z !== 0 ? ((stepZ > 0 ? (cz + 1) * CS - o.z : o.z - cz * CS) / Math.abs(d.z)) : Infinity;
      let t = 0;
      // floor hit
      const floorT = d.y < 0 ? -o.y / d.y : Infinity;
      for (let i = 0; i < 400; i++) {
        if (cx < 0 || cz < 0 || cx >= this.W || cz >= this.H) break;
        const b = this.cells[this.idx(cx, cz)];
        if (b) {
          const hit = rayBox(o, d, b);
          if (hit && hit.t <= maxT && hit.t >= 0 && hit.t < floorT) return { t: hit.t, normal: hit.n, box: b, point: new THREE.Vector3(o.x + d.x * hit.t, o.y + d.y * hit.t, o.z + d.z * hit.t) };
        }
        if (tMX < tMZ) { t = tMX; tMX += tDX; cx += stepX; } else { t = tMZ; tMZ += tDZ; cz += stepZ; }
        if (t > maxT || t > floorT) break;
      }
      if (floorT <= maxT) return { t: floorT, normal: new THREE.Vector3(0, 1, 0), box: null, point: new THREE.Vector3(o.x + d.x * floorT, 0, o.z + d.z * floorT) };
      return null;
    }

    los(a, b) {
      const d = new THREE.Vector3().subVectors(b, a);
      const len = d.length();
      if (len < 0.001) return true;
      d.divideScalar(len);
      const h = this.raycast(a, d, len);
      return !h || h.t >= len - 0.05;
    }

    // ---------------------------------------------------------------- navigation
    buildNav() {
      this.walk = new Uint8Array(this.W * this.H);
      this.cost = new Float32Array(this.W * this.H);
      for (let z = 0; z < this.H; z++) for (let x = 0; x < this.W; x++) {
        const w = !this.cells[this.idx(x, z)] ? 1 : 0;
        this.walk[this.idx(x, z)] = w;
      }
      for (let z = 0; z < this.H; z++) for (let x = 0; x < this.W; x++) {
        let near = 0;
        for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) if (!this.walkable(x + dx, z + dz)) near++;
        this.cost[this.idx(x, z)] = 1 + near * 0.35;
      }
    }
    walkable(x, z) { return x >= 0 && z >= 0 && x < this.W && z < this.H && this.walk[this.idx(x, z)] === 1; }

    nearestWalkable(cx, cz) {
      if (this.walkable(cx, cz)) return [cx, cz];
      for (let r = 1; r < 6; r++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) if (this.walkable(cx + dx, cz + dz)) return [cx + dx, cz + dz];
      return [cx, cz];
    }

    // A* returning list of Vector3 waypoints (cell centres, smoothed)
    findPath(from, to) {
      let [sx, sz] = this.nearestWalkable(...this.cellOf(from.x, from.z));
      let [tx, tz] = this.nearestWalkable(...this.cellOf(to.x, to.z));
      const W = this.W, N = W * this.H;
      const g = new Float32Array(N).fill(Infinity), came = new Int32Array(N).fill(-1), closed = new Uint8Array(N);
      const open = [];
      const s = sz * W + sx, t = tz * W + tx;
      g[s] = 0; open.push([Math.hypot(tx - sx, tz - sz), s]);
      const dirs = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];
      let found = false, iter = 0;
      while (open.length && iter++ < 6000) {
        // pop min
        let bi = 0; for (let i = 1; i < open.length; i++) if (open[i][0] < open[bi][0]) bi = i;
        const cur = open[bi][1]; open[bi] = open[open.length - 1]; open.pop();
        if (closed[cur]) continue; closed[cur] = 1;
        if (cur === t) { found = true; break; }
        const cx = cur % W, cz = (cur / W) | 0;
        for (const [dx, dz, c] of dirs) {
          const nx = cx + dx, nz = cz + dz;
          if (!this.walkable(nx, nz)) continue;
          if (dx && dz && (!this.walkable(cx + dx, cz) || !this.walkable(cx, cz + dz))) continue;
          const ni = nz * W + nx;
          const ng = g[cur] + c * this.cost[ni];
          if (ng < g[ni]) { g[ni] = ng; came[ni] = cur; open.push([ng + Math.hypot(tx - nx, tz - nz), ni]); }
        }
      }
      if (!found) return [to.clone()];
      const cellsPath = [];
      for (let c = t; c !== -1; c = came[c]) cellsPath.push([c % W, (c / W) | 0]);
      cellsPath.reverse();
      // smoothing via walkable line test
      const pts = [];
      let i = 0;
      while (i < cellsPath.length - 1) {
        let j = cellsPath.length - 1;
        while (j > i + 1 && !this.clearLine(cellsPath[i], cellsPath[j])) j--;
        pts.push(cellsPath[j]);
        i = j;
      }
      const out = pts.map(([x, z]) => this.center(x, z));
      if (out.length) out[out.length - 1] = new THREE.Vector3(to.x, 0, to.z);
      return out;
    }
    clearLine(a, b) {
      const dx = b[0] - a[0], dz = b[1] - a[1];
      const n = Math.ceil(Math.max(Math.abs(dx), Math.abs(dz)) * 3);
      for (let i = 0; i <= n; i++) {
        const fx = a[0] + 0.5 + dx * i / n, fz = a[1] + 0.5 + dz * i / n;
        // check with clearance
        for (const [ox, oz] of [[0.2, 0.2], [-0.2, 0.2], [0.2, -0.2], [-0.2, -0.2]]) if (!this.walkable(Math.floor(fx + ox), Math.floor(fz + oz))) return false;
      }
      return true;
    }

    randomOpenPoint(far) {
      for (let k = 0; k < 30; k++) {
        const c = this.openCells[Math.floor(Math.random() * this.openCells.length)];
        if (!this.walkable(c[0], c[1])) continue;
        const p = this.center(c[0], c[1]);
        if (!far || far(p)) return p;
      }
      const c = this.openCells[0];
      return this.center(c[0], c[1]);
    }

    spawnPoint(team, i) {
      const list = team === 'T' ? this.spawns.T : team === 'CT' ? this.spawns.CT : this.spawns.S;
      if (!list.length) return this.randomOpenPoint();
      const c = list[(i * 7 + 3) % list.length];
      const p = this.center(c[0], c[1]);
      p.x += ((i * 13) % 3 - 1) * 0.6; p.z += ((i * 5) % 3 - 1) * 0.6;
      return p;
    }

    // ---------------------------------------------------------------- rendering
    build() {
      const th = this.theme, sc = this.scene, W = this.W * CS, H = this.H * CS;
      const hi = this.quality !== 'low';
      const group = new THREE.Group(); this.group = group; sc.add(group);
      // sky
      const skyGeo = new THREE.SphereGeometry(400, 24, 12);
      const top = new THREE.Color(th.sky[1]), bottom = new THREE.Color(th.sky[0]);
      const cols = [];
      const pos = skyGeo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const t = Math.max(0, Math.min(1, pos.getY(i) / 250 + 0.2));
        const c = bottom.clone().lerp(top, t); cols.push(c.r, c.g, c.b);
      }
      skyGeo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
      const sky = new THREE.Mesh(skyGeo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
      sky.position.set(W / 2, 0, H / 2); group.add(sky);
      sc.fog = new THREE.Fog(th.fog, 60, 260);
      sc.background = new THREE.Color(th.sky[0]);

      // lights
      const hemi = new THREE.HemisphereLight(th.sky[1], 0x4a3d30, th.amb);
      group.add(hemi);
      const sun = new THREE.DirectionalLight(th.sun, th.sunI);
      sun.position.set(W * 0.5 + 40, 70, H * 0.5 + 25);
      sun.target.position.set(W * 0.5, 0, H * 0.5);
      group.add(sun); group.add(sun.target);
      if (BL.settings.shadows && hi) {
        sun.castShadow = true;
        const s = Math.max(W, H) * 0.62;
        sun.shadow.camera.left = -s; sun.shadow.camera.right = s; sun.shadow.camera.top = s; sun.shadow.camera.bottom = -s;
        sun.shadow.camera.near = 10; sun.shadow.camera.far = 220;
        sun.shadow.mapSize.set(this.quality === 'ultra' ? 4096 : 2048, this.quality === 'ultra' ? 4096 : 2048);
        sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.04;
      }

      // floor
      const floorTex = BL.worldTexture(th === BL.THEMES.aim ? 'grid' : (this.map.theme === 'desert' ? 'concrete' : 'tile'), th.floor);
      floorTex.repeat.set(W / 6, H / 6);
      const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.95 }));
      floor.rotation.x = -Math.PI / 2; floor.position.set(W / 2, 0, H / 2); floor.receiveShadow = true;
      group.add(floor);
      // outer ground beyond walls
      const outer = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), new THREE.MeshStandardMaterial({ color: th.floor, roughness: 1 }));
      outer.rotation.x = -Math.PI / 2; outer.position.set(W / 2, -0.02, H / 2); group.add(outer);

      // walls: greedy merge per row
      const wallKind = this.map.theme === 'harbor' || this.map.theme === 'industrial' ? 'block' : 'brick';
      const wallMats = [th.wall, th.wall2].map(c => new THREE.MeshStandardMaterial({ map: BL.worldTexture(wallKind, c), roughness: 0.9 }));
      const trimMat = new THREE.MeshStandardMaterial({ color: th.trim, roughness: 0.8 });
      for (let z = 0; z < this.H; z++) {
        let x = 0;
        while (x < this.W) {
          if (this.ch(x, z) !== '#') { x++; continue; }
          let x2 = x; while (x2 + 1 < this.W && this.ch(x2 + 1, z) === '#') x2++;
          const len = (x2 - x + 1) * CS;
          const geo = new THREE.BoxGeometry(len, WALL_H, CS);
          // scale UVs to world size
          const uv = geo.attributes.uv, n = geo.attributes.normal;
          for (let i = 0; i < uv.count; i++) {
            const nx = Math.abs(n.getX(i)), ny = Math.abs(n.getY(i));
            const sx = nx > 0.5 ? CS : len, sy = ny > 0.5 ? CS : WALL_H;
            uv.setXY(i, uv.getX(i) * sx / 4, uv.getY(i) * sy / 4);
          }
          const m = new THREE.Mesh(geo, wallMats[(x + z) % 3 === 0 ? 1 : 0]);
          m.position.set((x + x2 + 1) * CS / 2, WALL_H / 2, (z + 0.5) * CS);
          m.castShadow = true; m.receiveShadow = true;
          group.add(m);
          if (hi) {
            const trim = new THREE.Mesh(new THREE.BoxGeometry(len + 0.1, 0.25, CS + 0.12), trimMat);
            trim.position.set(m.position.x, WALL_H + 0.1, m.position.z); group.add(trim);
            const base = new THREE.Mesh(new THREE.BoxGeometry(len + 0.06, 0.4, CS + 0.06), trimMat);
            base.position.set(m.position.x, 0.2, m.position.z); base.receiveShadow = true; group.add(base);
          }
          x = x2 + 1;
        }
      }

      // crates / covers
      const crateTex = BL.worldTexture(this.map.theme === 'harbor' ? 'container' : 'crate', th.crate);
      const crateTex2 = BL.worldTexture(this.map.theme === 'harbor' ? 'container' : 'crate', th.crate2 || th.crate, 1);
      const crateMat = new THREE.MeshStandardMaterial({ map: crateTex, roughness: 0.8 });
      const crateMat2 = new THREE.MeshStandardMaterial({ map: crateTex2, roughness: 0.8 });
      const lowWallMat = new THREE.MeshStandardMaterial({ map: BL.worldTexture('block', th.wall2, 2), roughness: 0.9 });
      for (const b of this.boxes) {
        if (b.c === '#') continue;
        const w = b.x1 - b.x0, d = b.z1 - b.z0;
        const mat = b.c === 'h' ? lowWallMat : ((Math.floor(b.x0) + Math.floor(b.z0)) % 2 ? crateMat : crateMat2);
        if (b.c === 'C' && this.map.theme !== 'harbor') {
          const m1 = new THREE.Mesh(new THREE.BoxGeometry(w, b.h / 2, d), mat);
          m1.position.set((b.x0 + b.x1) / 2, b.h / 4, (b.z0 + b.z1) / 2);
          const m2 = new THREE.Mesh(new THREE.BoxGeometry(w * 0.96, b.h / 2, d * 0.96), mat);
          m2.position.set(m1.position.x, b.h * 0.75, m1.position.z); m2.rotation.y = 0.04;
          [m1, m2].forEach(m => { m.castShadow = true; m.receiveShadow = true; group.add(m); });
        } else {
          const m = new THREE.Mesh(new THREE.BoxGeometry(w, b.h, d), mat);
          m.position.set((b.x0 + b.x1) / 2, b.h / 2, (b.z0 + b.z1) / 2);
          m.castShadow = true; m.receiveShadow = true; group.add(m);
        }
      }

      // bomb sites: painted zones + letters
      for (const k in this.sites) {
        const s = this.sites[k];
        const [x0, z0, x1, z1] = s.rect;
        const mat = new THREE.MeshBasicMaterial({ color: 0xff4040, transparent: true, opacity: 0.12, depthWrite: false });
        for (const [cx, cz] of s.cells) {
          const t = new THREE.Mesh(new THREE.PlaneGeometry(CS, CS), mat);
          t.rotation.x = -Math.PI / 2; t.position.set((cx + 0.5) * CS, 0.015, (cz + 0.5) * CS); group.add(t);
        }
        const lbl = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), new THREE.MeshBasicMaterial({ map: BL.labelTexture(k, 'rgba(200,30,30,0.75)'), transparent: true, depthWrite: false }));
        lbl.rotation.x = -Math.PI / 2; lbl.position.set(s.center.x, 0.02, s.center.z); group.add(lbl);
        // wall sign
        void x0; void z0; void x1; void z1;
      }
      // spawn floor tint
      const spawnMat = { T: new THREE.MeshBasicMaterial({ color: 0xe0a03a, transparent: true, opacity: 0.08, depthWrite: false }), CT: new THREE.MeshBasicMaterial({ color: 0x5aa0e6, transparent: true, opacity: 0.08, depthWrite: false }) };
      for (const team of ['T', 'CT']) for (const [cx, cz] of this.spawns[team]) {
        const t = new THREE.Mesh(new THREE.PlaneGeometry(CS, CS), spawnMat[team]);
        t.rotation.x = -Math.PI / 2; t.position.set((cx + 0.5) * CS, 0.012, (cz + 0.5) * CS); group.add(t);
      }

      // decor: lamps on some walls / barrels
      if (hi) this.decorate(group);
    }

    decorate(group) {
      const th = this.theme;
      const barrelMat = new THREE.MeshStandardMaterial({ color: this.map.theme === 'harbor' ? 0x2f6fa6 : 0x6b3a1e, roughness: 0.6, metalness: 0.3 });
      const lampMat = new THREE.MeshBasicMaterial({ color: 0xfff1c0 });
      let n = 0;
      for (let z = 1; z < this.H - 1; z++) for (let x = 1; x < this.W - 1; x++) {
        if (this.ch(x, z) !== '.') continue;
        const wallN = this.ch(x, z - 1) === '#', wallS = this.ch(x, z + 1) === '#';
        const h = (x * 73856093 ^ z * 19349663) >>> 0;
        if ((wallN || wallS) && h % 23 === 0 && n < 30) {
          // lamp on wall
          const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.2, 0.2), lampMat);
          lamp.position.set((x + 0.5) * CS, 3.6, wallN ? z * CS + 0.12 : (z + 1) * CS - 0.12);
          group.add(lamp); n++;
        }
        if ((wallN || wallS) && h % 41 === 5) {
          const b = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.95, 12), barrelMat);
          b.position.set((x + 0.5) * CS + ((h >> 3) % 2 ? 0.8 : -0.8), 0.475, wallN ? z * CS + 0.45 : (z + 1) * CS - 0.45);
          b.castShadow = true; group.add(b);
          // purely cosmetic, small: add as low solid for bullets? skip — keeps collision simple
        }
      }
      void th;
    }

    dispose() {
      if (!this.group) return;
      this.scene.remove(this.group);
      this.group.traverse(o => { if (o.geometry) o.geometry.dispose(); });
    }
  }

  function rayBox(o, d, b) {
    let tmin = -Infinity, tmax = Infinity, n = null, nTmp;
    const axes = [['x', b.x0, b.x1], ['y', 0, b.h], ['z', b.z0, b.z1]];
    for (const [ax, lo, hi] of axes) {
      const od = o[ax], dd = d[ax];
      if (Math.abs(dd) < 1e-9) { if (od < lo || od > hi) return null; continue; }
      let t1 = (lo - od) / dd, t2 = (hi - od) / dd, s = -1;
      if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; s = 1; }
      if (t1 > tmin) { tmin = t1; nTmp = ax; n = s; }
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) return null;
    }
    if (tmax < 0) return null;
    const normal = new THREE.Vector3();
    if (nTmp) normal[nTmp] = n;
    return { t: Math.max(0, tmin), n: normal };
  }

  BL.World = World;
  BL.CS = CS;
})(window.BL);
