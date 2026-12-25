/* SIGN-OFF — bunker layout, collision, line of sight, path finding, light baking */
(function () {
  const U = SO.U;
  const C = 2.5, W = 33, H = 27, HT = 3.0;
  const M = SO.Map = { C, W, H, HT };
  const SOLID = 0, CORR = 1, ROOM = 2, DOOR = 3;
  M.SOLID = SOLID; M.CORR = CORR; M.ROOM = ROOM; M.DOOR = DOOR;
  const grid = M.grid = new Uint8Array(W * H), rid = M.rid = new Int8Array(W * H).fill(-1);
  M.at = (x, z) => (x < 0 || z < 0 || x >= W || z >= H) ? SOLID : grid[z * W + x];
  M.roomAt = (wx, wz) => { const x = Math.floor(wx / C), z = Math.floor(wz / C); return (x < 0 || z < 0 || x >= W || z >= H) ? -1 : rid[z * W + x]; };

  // id, x0,z0,x1,z1, wall, floor
  M.rooms = [
    { id: 'dorm', r: [1, 1, 6, 4], wall: 'paint', floor: 'lino' },
    { id: 'canteen', r: [8, 1, 14, 4], wall: 'tile', floor: 'checker' },
    { id: 'archive', r: [16, 1, 22, 4], wall: 'paint', floor: 'carpet' },
    { id: 'studio', r: [24, 1, 31, 4], wall: 'acoustic', floor: 'carpet' },
    { id: 'relay', r: [4, 8, 9, 11], wall: 'concrete', floor: 'lino' },
    { id: 'control', r: [13, 8, 19, 11], wall: 'acoustic', floor: 'lino' },
    { id: 'workshop', r: [23, 8, 28, 11], wall: 'concrete', floor: 'concrete' },
    { id: 'washroom', r: [4, 15, 9, 18], wall: 'tile', floor: 'tile' },
    { id: 'generator', r: [13, 15, 19, 18], wall: 'concrete', floor: 'concrete' },
    { id: 'storage', r: [23, 15, 28, 18], wall: 'concrete', floor: 'concrete' },
    { id: 'medical', r: [1, 22, 7, 25], wall: 'tile', floor: 'checker' },
    { id: 'lobby', r: [10, 22, 14, 24], wall: 'paint', floor: 'lino' },
    { id: 'boiler', r: [17, 22, 23, 25], wall: 'concrete', floor: 'concrete' },
    { id: 'cold', r: [25, 22, 31, 25], wall: 'tile', floor: 'tile' }
  ];
  M.room = id => M.rooms.find(r => r.id === id);
  const carve = (x0, z0, x1, z1, t, id) => { for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) { grid[z * W + x] = t; rid[z * W + x] = id === undefined ? -1 : id; } };
  carve(2, 6, 30, 6, CORR); carve(2, 13, 21, 13, CORR); carve(2, 20, 30, 20, CORR);
  for (const x of [2, 11, 21, 30]) carve(x, 6, x, 20, CORR);
  carve(25, 13, 25, 13, CORR);
  M.rooms.forEach((r, i) => { r.i = i; carve(...r.r, ROOM, i); r.x0 = r.r[0] * C; r.z0 = r.r[1] * C; r.x1 = (r.r[2] + 1) * C; r.z1 = (r.r[3] + 1) * C; r.cx = (r.x0 + r.x1) / 2; r.cz = (r.z0 + r.z1) / 2; });
  M.lift = { x: 12, z: 25 }; carve(12, 25, 12, 25, ROOM, M.room('lobby').i);

  // doors: cell x,z ; axis 'x' = you walk along x through it
  M.doors = [
    [4, 5], [11, 5], [19, 5], [28, 5], [7, 3], [15, 2], [23, 3],
    [6, 7], [3, 9], [10, 10], [12, 9], [20, 10], [16, 12], [22, 10], [29, 9], [25, 12], [25, 14],
    [6, 14], [10, 16], [16, 14], [12, 17], [20, 16], [15, 19], [22, 17], [26, 19],
    [4, 21], [12, 21], [19, 21], [29, 21], [24, 23]
  ].map(([x, z], i) => {
    grid[z * W + x] = DOOR;
    const ax = (M.at(x - 1, z) !== SOLID && M.at(x + 1, z) !== SOLID) ? 'x' : 'z';
    return { i, x, z, axis: ax, wx: (x + .5) * C, wz: (z + .5) * C, open: 0, target: 0, hp: 3 };
  });
  M.doorW = 1.3; M.doorH = 2.3;

  // ---- colliders -----------------------------------------------------------
  const buckets = []; for (let i = 0; i < W * H; i++) buckets.push([]);
  M.colliders = [];
  M.addCollider = function (x0, z0, x1, z1, h, door) {
    const c = { x0, z0, x1, z1, h, door }; M.colliders.push(c);
    for (let z = Math.floor((z0 - .6) / C); z <= Math.floor((z1 + .6) / C); z++) for (let x = Math.floor((x0 - .6) / C); x <= Math.floor((x1 + .6) / C); x++)
      if (x >= 0 && z >= 0 && x < W && z < H) buckets[z * W + x].push(c);
    return c;
  };
  M.reset = () => { for (const d of M.doors) { d.open = d.target = 0; d.hp = 3; d.shake = 0; } };
  function push(p, r, x0, z0, x1, z1) {
    const nx = U.clamp(p.x, x0, x1), nz = U.clamp(p.z, z0, z1); let dx = p.x - nx, dz = p.z - nz; const d2 = dx * dx + dz * dz;
    if (d2 >= r * r) return false;
    if (d2 > 1e-9) { const d = Math.sqrt(d2), k = (r - d) / d; p.x += dx * k; p.z += dz * k; }
    else { const l = p.x - x0, rr = x1 - p.x, t = p.z - z0, b = z1 - p.z, m = Math.min(l, rr, t, b); if (m === l) p.x = x0 - r; else if (m === rr) p.x = x1 + r; else if (m === t) p.z = z0 - r; else p.z = z1 + r; }
    return true;
  }
  M.collide = function (p, r, ignoreDoors) {
    let hit = false;
    for (let it = 0; it < 3; it++) {
      const cx = Math.floor(p.x / C), cz = Math.floor(p.z / C); let any = false;
      for (let z = cz - 1; z <= cz + 1; z++) for (let x = cx - 1; x <= cx + 1; x++) if (M.at(x, z) === SOLID) any = push(p, r, x * C, z * C, x * C + C, z * C + C) || any;
      const b = (cx >= 0 && cz >= 0 && cx < W && cz < H) ? buckets[cz * W + cx] : [];
      for (const c of b) { if (c.door) { if (ignoreDoors || c.door.open > .35) continue; } any = push(p, r, c.x0, c.z0, c.x1, c.z1) || any; }
      if (!any) break; hit = true;
    }
    return hit;
  };

  // ---- fine occupancy: bit0 wall/tall, bit1 low cover --------------------------
  const F = 10, FW = W * F, FH = H * F, FS = C / F;
  M.F = F; M.FW = FW; M.FH = FH;
  const occ = M.occ = new Uint8Array(FW * FH), doorOcc = new Int8Array(FW * FH).fill(-1);
  M.buildOcc = function () {
    for (let z = 0; z < FH; z++) for (let x = 0; x < FW; x++) if (M.at(Math.floor(x / F), Math.floor(z / F)) === SOLID) occ[z * FW + x] = 3;
    for (const c of M.colliders) {
      const x0 = Math.round(c.x0 / FS), x1 = Math.max(x0 + 1, Math.round(c.x1 / FS)), z0 = Math.round(c.z0 / FS), z1 = Math.max(z0 + 1, Math.round(c.z1 / FS));
      for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) { if (x < 0 || z < 0 || x >= FW || z >= FH) continue; const i = z * FW + x; if (c.door) doorOcc[i] = c.door.i; else occ[i] |= c.h > 1.5 ? 3 : c.h > .75 ? 2 : 4; }
    }
  };
  // returns true when the segment is clear. mask: 1 = tall only, 2 = also low cover
  M.los = function (ax, az, bx, bz, mask, ignoreDoors) {
    let x = ax / FS, z = az / FS; const ex = bx / FS, ez = bz / FS; const dx = ex - x, dz = ez - z, n = Math.ceil(Math.hypot(dx, dz) * 1.6) || 1, sx = dx / n, sz = dz / n;
    for (let i = 0; i <= n; i++, x += sx, z += sz) {
      const xi = x | 0, zi = z | 0; if (xi < 0 || zi < 0 || xi >= FW || zi >= FH) return false; const k = zi * FW + xi;
      if (occ[k] & mask) return false;
      if (!ignoreDoors && doorOcc[k] >= 0 && M.doors[doorOcc[k]].open < .4) return false;
    }
    return true;
  };

  // ---- navigation ------------------------------------------------------------
  const N = 5, NW = W * N, NH = H * N, NS = C / N; const nav = M.nav = new Uint8Array(NW * NH);
  M.buildNav = function (r) {
    const near = new Uint8Array(NW * NH);
    for (let z = 0; z < NH; z++) for (let x = 0; x < NW; x++) { const p = { x: (x + .5) * NS, z: (z + .5) * NS }, ox = p.x, oz = p.z; if (M.at(Math.floor(p.x / C), Math.floor(p.z / C)) === SOLID) continue; M.collide(p, r, true); nav[z * NW + x] = (Math.hypot(p.x - ox, p.z - oz) > .02) ? 0 : 1; }
    // keep only the region reachable from the control room
    const q = [M.navIdx(M.room('control').cx, M.room('control').z1 - 1)], seen = new Uint8Array(NW * NH); let s0 = M.nearestNav(M.room('control').cx, M.room('control').z1 - 1); q[0] = s0; seen[s0] = 1;
    while (q.length) { const c = q.pop(), x = c % NW, z = (c / NW) | 0; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = (z + b) * NW + x + a; if (nav[n] && !seen[n]) { seen[n] = 1; q.push(n); } } }
    let total = 0; for (let i = 0; i < nav.length; i++) { if (nav[i] && !seen[i]) nav[i] = 0; if (nav[i]) total++; }
    for (let z = 1; z < NH - 1; z++) for (let x = 1; x < NW - 1; x++) { const i = z * NW + x; if (!nav[i]) continue; let c = 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (!nav[i + b * NW + a]) c++; near[i] = c; }
    M.navNear = near; return total;
  };
  M.navIdx = (x, z) => U.clamp(Math.floor(z / NS), 0, NH - 1) * NW + U.clamp(Math.floor(x / NS), 0, NW - 1);
  M.navPos = i => ({ x: (i % NW + .5) * NS, z: (((i / NW) | 0) + .5) * NS });
  M.nearestNav = function (x, z) {
    const i = M.navIdx(x, z); if (nav[i]) return i; const cx = i % NW, cz = (i / NW) | 0; let best = -1, bd = 1e9;
    for (let r = 1; r < 9 && best < 0; r++) for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) { if (Math.max(Math.abs(a), Math.abs(b)) !== r) continue; const X = cx + a, Z = cz + b; if (X < 0 || Z < 0 || X >= NW || Z >= NH) continue; const j = Z * NW + X; if (nav[j]) { const d = Math.hypot((X + .5) * NS - x, (Z + .5) * NS - z); if (d < bd) { bd = d; best = j; } } }
    return best < 0 ? i : best;
  };
  const g = new Float32Array(NW * NH), from = new Int32Array(NW * NH), mark = new Uint32Array(NW * NH), closed = new Uint32Array(NW * NH); let stamp = 0;
  const heapI = new Int32Array(NW * NH * 4), heapF = new Float32Array(NW * NH * 4); let hn = 0;
  function hpush(i, f) { let c = hn++; while (c > 0) { const p = (c - 1) >> 1; if (heapF[p] <= f) break; heapF[c] = heapF[p]; heapI[c] = heapI[p]; c = p; } heapF[c] = f; heapI[c] = i; }
  function hpop() { const r = heapI[0], f = heapF[--hn], i = heapI[hn]; let c = 0; for (; ;) { let k = c * 2 + 1; if (k >= hn) break; if (k + 1 < hn && heapF[k + 1] < heapF[k]) k++; if (heapF[k] >= f) break; heapF[c] = heapF[k]; heapI[c] = heapI[k]; c = k; } heapF[c] = f; heapI[c] = i; return r; }
  const D = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];
  function clearLine(a, b) { let x = a.x / NS, z = a.z / NS; const dx = b.x / NS - x, dz = b.z / NS - z, n = Math.ceil(Math.hypot(dx, dz) * 3) || 1; for (let i = 0; i <= n; i++) { const xi = Math.floor(x + dx * i / n), zi = Math.floor(z + dz * i / n); if (!nav[zi * NW + xi]) return false; } return true; }
  M.path = function (ax, az, bx, bz) {
    const s = M.nearestNav(ax, az), e = M.nearestNav(bx, bz), ex = e % NW, ez = (e / NW) | 0; stamp++; hn = 0;
    g[s] = 0; mark[s] = stamp; from[s] = -1; hpush(s, 0); let ok = false;
    while (hn) {
      const c = hpop(); if (closed[c] === stamp) continue; closed[c] = stamp; if (c === e) { ok = true; break; } const cx = c % NW, cz = (c / NW) | 0;
      for (const [a, b, w] of D) {
        const n = (cz + b) * NW + cx + a; if (!nav[n] || closed[n] === stamp) continue; if (a && b && (!nav[cz * NW + cx + a] || !nav[(cz + b) * NW + cx])) continue;
        const ng = g[c] + w * (1 + M.navNear[n] * .12); if (mark[n] !== stamp || ng < g[n]) { g[n] = ng; mark[n] = stamp; from[n] = c; hpush(n, ng + Math.hypot((n % NW) - ex, ((n / NW) | 0) - ez)); }
      }
    }
    if (!ok) return null;
    const raw = []; for (let c = e; c !== -1; c = from[c]) raw.push(M.navPos(c)); raw.reverse();
    const out = []; let i = 0; while (i < raw.length - 1) { let j = Math.min(raw.length - 1, i + 24); while (j > i + 1 && !clearLine(raw[i], raw[j])) j--; out.push(raw[j]); i = j; }
    out.len = g[e] * NS; return out;
  };

  // ---- light baking ------------------------------------------------------------
  // lights: {x,z,r,i,ch,len,axis}
  M.bake = function (lights) {
    const n = FW * FH, L = new Float32Array(n * 4), DX = new Float32Array(n), DZ = new Float32Array(n), DW = new Float32Array(n);
    for (const l of lights) {
      const pts = l.len ? [-.4, 0, .4].map(k => l.axis === 'x' ? [l.x + k * l.len, l.z] : [l.x, l.z + k * l.len]) : [[l.x - .12, l.z - .1], [l.x + .12, l.z + .1]];
      const R = Math.ceil(l.r / FS), cx = Math.floor(l.x / FS), cz = Math.floor(l.z / FS), hgt = l.h === undefined ? 1.7 : l.h;
      for (let z = Math.max(0, cz - R); z <= Math.min(FH - 1, cz + R); z++) for (let x = Math.max(0, cx - R); x <= Math.min(FW - 1, cx + R); x++) {
        const k = z * FW + x; if (occ[k] & 1) continue; const wx = (x + .5) * FS, wz = (z + .5) * FS; const dd = Math.hypot(wx - l.x, wz - l.z); if (dd > l.r) continue;
        let v = 0; for (const p of pts) if (M.los(p[0], p[1], wx, wz, 1, true)) v++; if (!v) continue; v /= pts.length;
        const fall = 1 - dd / l.r, d3 = Math.hypot(dd, hgt), I = l.i * v * fall * fall * (3.2 / (1 + d3 * d3 * .55));
        L[k * 4 + l.ch] += I; DX[k] += (l.x - wx) / d3 * I; DZ[k] += (l.z - wz) / d3 * I; DW[k] += I;
      }
    }
    // cheap indirect bounce: masked blur added back
    const T = new Float32Array(n * 4), B = new Float32Array(L);
    for (let pass = 0; pass < 3; pass++) {
      const R = 5; for (const [sx, sz] of [[1, 0], [0, 1]]) {
        for (let z = 0; z < FH; z++) for (let x = 0; x < FW; x++) { const k = z * FW + x; if (occ[k] & 1) { continue; } let w = 1, a = B[k * 4], b = B[k * 4 + 1], c = B[k * 4 + 2], d = B[k * 4 + 3];
          for (const s of [-1, 1]) for (let j = 1; j <= R; j++) { const X = x + sx * j * s, Z = z + sz * j * s; if (X < 0 || Z < 0 || X >= FW || Z >= FH) break; const q = Z * FW + X; if (occ[q] & 1) break; a += B[q * 4]; b += B[q * 4 + 1]; c += B[q * 4 + 2]; d += B[q * 4 + 3]; w++; }
          T[k * 4] = a / w; T[k * 4 + 1] = b / w; T[k * 4 + 2] = c / w; T[k * 4 + 3] = d / w; }
        B.set(T);
      }
    }
    for (let i = 0; i < n * 4; i++) L[i] = L[i] * .85 + B[i] * .4;
    // distance fields for ambient occlusion
    const dist = mask => { const d = new Float32Array(n); for (let i = 0; i < n; i++) d[i] = (occ[i] & mask) ? 0 : 99; for (let z = 0; z < FH; z++) for (let x = 0; x < FW; x++) { const i = z * FW + x; if (x) d[i] = Math.min(d[i], d[i - 1] + 1); if (z) d[i] = Math.min(d[i], d[i - FW] + 1); if (x && z) d[i] = Math.min(d[i], d[i - FW - 1] + 1.4); if (z && x < FW - 1) d[i] = Math.min(d[i], d[i - FW + 1] + 1.4); } for (let z = FH - 1; z >= 0; z--) for (let x = FW - 1; x >= 0; x--) { const i = z * FW + x; if (x < FW - 1) d[i] = Math.min(d[i], d[i + 1] + 1); if (z < FH - 1) d[i] = Math.min(d[i], d[i + FW] + 1); if (x < FW - 1 && z < FH - 1) d[i] = Math.min(d[i], d[i + FW + 1] + 1.4); if (z < FH - 1 && x) d[i] = Math.min(d[i], d[i + FW - 1] + 1.4); } return d; };
    const dAll = dist(7), dWall = dist(1), dir = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { const w = DW[i] || 1; dir[i * 4] = DX[i] / w; dir[i * 4 + 1] = DZ[i] / w; dir[i * 4 + 2] = U.sat(dAll[i] / 5); dir[i * 4 + 3] = U.sat(dWall[i] / 5); }
    // dilate into solids so bilinear sampling at walls does not darken
    for (let pass = 0; pass < 2; pass++) { const src = L.slice(), known = M._k = pass ? M._k : new Uint8Array(n); if (!pass) for (let i = 0; i < n; i++) known[i] = (occ[i] & 1) ? 0 : 1; const nk = known.slice();
      for (let z = 1; z < FH - 1; z++) for (let x = 1; x < FW - 1; x++) { const k = z * FW + x; if (known[k]) continue; let w = 0, a = 0, b = 0, c = 0, d = 0, e = 0, f = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const q = k + j * FW + i; if (!known[q]) continue; w++; a += src[q * 4]; b += src[q * 4 + 1]; c += src[q * 4 + 2]; d += src[q * 4 + 3]; e += dir[q * 4]; f += dir[q * 4 + 1]; } if (w) { L[k * 4] = a / w; L[k * 4 + 1] = b / w; L[k * 4 + 2] = c / w; L[k * 4 + 3] = d / w; dir[k * 4] = e / w; dir[k * 4 + 1] = f / w; nk[k] = 1; } } M._k = nk; }
    M.light = L;
    return { light: L, dir, w: FW, h: FH };
  };
  // brightness 0..1 at a world position, used by the AI
  M.lightAt = (x, z, ch) => { const i = (U.clamp(Math.floor(z / FS), 0, FH - 1) * FW + U.clamp(Math.floor(x / FS), 0, FW - 1)) * 4; const L = M.light; return L[i] * ch[0] + L[i + 1] * ch[1] + L[i + 2] * ch[2] + L[i + 3] * ch[3]; };
})();
