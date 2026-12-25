/* SIGN-OFF — how The Listener hunts: hearing, sight, search, doors, lures */
(function () {
  const U = SO.U, M = SO.Map, Mon = SO.Monster; const AI = SO.AI = {};
  AI.diff = { story: { chase: 4.15, hear: .7, see: .7, lose: 3.2, hits: 3, search: 11 }, normal: { chase: 4.65, hear: 1, see: 1, lose: 4.6, hits: 2, search: 17 }, nightmare: { chase: 5.0, hear: 1.3, see: 1.3, lose: 6.5, hits: 1, search: 24 } };
  AI.cfg = AI.diff.normal; AI.on = {}; const emit = (n, ...a) => AI.on[n] && AI.on[n](...a);
  const m = Mon; const dist = (x, z) => Math.hypot(m.x - x, m.z - z);
  AI.setState = function (s) { if (m.state === s) return; const p = m.state; m.state = s; m.st = 0; m.path = null; m.repath = 0; emit('state', s, p); };
  function goTo(x, z) { m.path = M.path(m.x, m.z, x, z); m.pi = 0; m.goal = { x, z }; }

  // loud = radius in metres at which it can be heard
  AI.hear = function (x, z, loud, kind) {
    if (!m.active || m.state === 'dormant' || m.stagger > 0 || m.rage) return; const d = dist(x, z), clear = M.los(m.x, m.z, x, z, 1); const eff = d * (clear ? 1 : 1.35); const R = loud * AI.cfg.hear; if (eff > R) return;
    if (m.state === 'chase') { if (kind === 'player') { m.known.x = x; m.known.z = z; m.lost = Math.min(m.lost, 1.2); } return; }
    if (m.state === 'smash') return; if (m.lure && kind === 'player' && eff > R * .45) return;
    const err = kind === 'radio' ? 0 : eff * .16, a = Math.random() * 6.28; const strong = eff < R * .45;
    m.inv = { x: x + Math.cos(a) * err, z: z + Math.sin(a) * err, kind, strong }; m.known.x = m.inv.x; m.known.z = m.inv.z;
    if (m.state !== 'investigate') { AI.setState('investigate'); emit('alert'); } else { m.st = Math.min(m.st, 1); m.repath = 0; } if (strong && kind === 'player') m.det = Math.min(.8, m.det + .25);
  };
  AI.lureTo = function (radio) { m.lure = radio; };

  function sight(P) {
    if (P.hidden || P.dead) return 0; const dx = P.x - m.x, dz = P.z - m.z, d = Math.hypot(dx, dz); if (d < .9) return 3; const clear = M.los(m.x, m.z, P.x, P.z, P.crouch > .5 ? 2 : 1); if (!clear) return 0;
    const ang = Math.abs(U.angDiff(m.yaw + m.headYaw * .7, Math.atan2(dx, dz))); const lit = U.sat(M.lightAt(P.x, P.z, SO.Gfx.level) * 1.6); let R = 6.5 + lit * 10 + (P.flash ? 9 : 0); if (P.crouch > .5) R *= P.flash ? .8 : .5; R *= AI.cfg.see;
    // a torch shone straight at it is impossible to miss
    if (P.flash) { const fx = -dx / d, fz = -dz / d; if (fx * P.fx + fz * P.fz > .93 && d < 17) { R = Math.max(R, 17); if (ang < 2.4) return U.sat(1.3 - d / 20) * 1.6; } }
    const fov = m.state === 'chase' || m.state === 'investigate' ? 1.5 : 1.05; if (ang > fov) { return d < 2.2 && P.moving ? 1.2 : 0; } if (d > R) return 0; return U.sat(1.25 - d / R) * (1.2 + (d < 4 ? 2 : 0));
  }
  function pickPatrol(P) {
    const d = dist(P.x, P.z); let best = null, bs = -1e9; for (let i = 0; i < 14; i++) { const r = M.rooms[Math.floor(Math.random() * M.rooms.length)]; let x = r.cx + (Math.random() - .5) * 8, z = r.cz + (Math.random() - .5) * 5; if (Math.random() < .4) { x = (2 + Math.random() * 29) * M.C; z = [6.5, 13.5, 20.5][Math.floor(Math.random() * 3)] * M.C; } const dp = Math.hypot(x - P.x, z - P.z), dm = dist(x, z); let s = Math.random() * 10 - Math.abs(dm - 22) * .25; if (m.relief > 0) s += Math.min(dp, 45) * .7; else if (m.farT > 22) s -= dp * .9; else s -= Math.abs(dp - 17) * .35; if (s > bs) { bs = s; best = { x, z }; } } const p = M.navPos(M.nearestNav(best.x, best.z)); goTo(p.x, p.z); emit('patrol', d);
  }
  function searchPoint() { const k = m.known; for (let i = 0; i < 12; i++) { const a = Math.random() * 6.28, r = 2 + Math.random() * (4 + m.st * .5); const p = M.navPos(M.nearestNav(k.x + (m.pvx || 0) * 1.2 + Math.cos(a) * r, k.z + (m.pvz || 0) * 1.2 + Math.sin(a) * r)); if (Math.hypot(p.x - m.x, p.z - m.z) > 1.5) return p; } return k; }

  function follow(speed, dt) {
    m.want = 0; if (!m.path || m.pi >= m.path.length) return true; let t = m.path[m.pi]; let d = dist(t.x, t.z); while (d < .38 + m.speed * .04 && m.pi < m.path.length) { m.pi++; if (m.pi >= m.path.length) return true; t = m.path[m.pi]; d = dist(t.x, t.z); }
    // doors in the way
    for (const q of M.doors) { if (q.open > .55) continue; const dd = dist(q.wx, q.wz); if (dd > 1.25) continue; const ax = q.axis === 'x' ? 1 : 0, side = ax ? m.x - q.wx : m.z - q.wz, tgt = ax ? t.x - q.wx : t.z - q.wz; if (side * tgt >= 0 && Math.abs(tgt) > .1) continue; const off = ax ? Math.abs(m.z - q.wz) : Math.abs(m.x - q.wx); if (off > 1.1) continue; m.yaw = U.dampAng(m.yaw, Math.atan2(q.wx - m.x, q.wz - m.z), 10, dt); if (q.target > .5) return false; m.bashT -= dt;
      if (m.state === 'chase' || m.rage) { if (m.bashT <= 0) { m.bashT = .50; q.hp--; q.shake = 1; m.swipe = 1; m.swipeArm = 1 - (m.swipeArm || 0); if (q.hp <= 0) { q.fast = true; q.dir = side > 0 ? 1 : -1; if (ax) q.dir = -q.dir; q.target = 1; q.hp = 2; emit('doorBurst', q); m.bashT = .15; } else emit('doorBash', q); } }
      else if (m.bashT <= 0) { if (!q.creep) { q.creep = true; m.bashT = .7; } else { q.creep = false; q.fast = false; q.dir = side > 0 ? 1 : -1; if (ax) q.dir = -q.dir; q.target = 1; emit('doorOpen', q); m.bashT = .3; } } return false; }
    const ty = Math.atan2(t.x - m.x, t.z - m.z), da = Math.abs(U.angDiff(m.yaw, ty)); m.yaw = U.dampAng(m.yaw, ty, speed > 3 ? 9 : 5, dt); m.want = speed * (da > 1.2 ? .25 : da > .6 ? .7 : 1); return false;
  }

  AI.update = function (dt, P) {
    if (!m.active) { m.speed = U.damp(m.speed, 0, 6, dt); m.pose(dt); return; } m.st += dt; m.cool -= dt; m.swipe = Math.max(0, m.swipe - dt * 2.2); m.relief = Math.max(0, m.relief - dt); const d = dist(P.x, P.z); m.farT = d > 24 ? m.farT + dt : Math.max(0, m.farT - dt * 3); m.pd = d;
    const s = m.rage ? 3 : sight(P); const calm = m.state !== 'chase'; if (s > 0) m.det = Math.min(1, m.det + dt * s * (m.state === 'patrol' ? .85 : 1.6)); else m.det = Math.max(0, m.det - dt * .22); m.look = null;
    if (m.stagger > 0) { m.stagger -= dt; m.want = 0; m.scream = U.damp(m.scream, m.stagger > .5 ? 1 : 0, 8, dt); m.look = { x: P.x, y: P.y, z: P.z }; m.reach = 0; if (m.stagger <= 0) m.cool = .4; }
    else {
      m.scream = U.damp(m.scream, 0, 6, dt);
      if (calm && !P.dead && (m.det >= 1 || m.rage)) { AI.setState('chase'); m.chases++; m.lost = 0; m.known.x = P.x; m.known.z = P.z; if (!m.rage) { m.stagger = .75; } emit('spotted'); }
      switch (m.state) {
        case 'patrol': m.reach = U.damp(m.reach, 0, 4, dt); if (m.wait > 0) { m.wait -= dt; m.want = 0; if (m.wait <= 0) pickPatrol(P); } else if (!m.path) pickPatrol(P); else if (follow(1.75, dt)) { m.path = null; m.wait = 1.5 + Math.random() * 3.5; } break;
        case 'investigate': { m.reach = U.damp(m.reach, .15, 4, dt); m.repath -= dt; if (m.inv && m.repath <= 0) { goTo(m.inv.x, m.inv.z); m.repath = 9; } if (m.lure && !m.lure.on) m.lure = null; if (follow(m.inv && m.inv.strong ? 3.5 : 2.9, dt)) { if (m.lure && dist(m.lure.x, m.lure.z) < 2.6) { AI.setState('smash'); break; } if (!m.arr) { m.arr = 2.2; emit('sniff'); } m.arr -= dt; m.look = { x: m.known.x + Math.sin(m.st * 1.7) * 3, y: 1.4, z: m.known.z + Math.cos(m.st * 1.3) * 3 }; if (m.arr <= 0) { m.arr = 0; AI.setState('search'); } } if (m.st > 26) AI.setState('patrol'); break; }
        case 'smash': m.want = 0; if (!m.lure) { AI.setState('search'); break; } m.look = { x: m.lure.x, y: m.lure.y, z: m.lure.z }; m.yaw = U.dampAng(m.yaw, Math.atan2(m.lure.x - m.x, m.lure.z - m.z), 6, dt); if (m.st > 4.2) { m.swipe = 1; emit('smash', m.lure); m.lure = null; AI.setState('search'); m.known.x = m.x; m.known.z = m.z; m.pvx = m.pvz = 0; } break;
        case 'search': { m.reach = U.damp(m.reach, .1, 4, dt); if (m.wait > 0) { m.wait -= dt; m.want = 0; if (m.lockerCheck) { const l = m.lockerCheck; m.look = { x: l.x, y: 1.6, z: l.z }; m.yaw = U.dampAng(m.yaw, Math.atan2(l.x - m.x, l.z - m.z), 6, dt); if (P.hidden === l && !P.breath) { m.sus = (m.sus || 0) + dt; if (m.sus > (AI.cfg.hits > 2 ? 1.6 : .95)) { m.sus = 0; m.lockerCheck = null; m.wait = 0; emit('dragOut'); break; } } } if (m.wait <= 0) { m.lockerCheck = null; m.path = null; m.sus = 0; } }
          else if (!m.path) { let tgt = null; m.checks = m.checks || 0; if (m.checks < 2 && Math.random() < .55) { const near = SO.World.lockers.filter(l => Math.hypot(l.x - m.known.x, l.z - m.known.z) < 9 && l !== m.lastL); if (near.length) { const l = P.hidden && near.includes(P.hidden) && Math.random() < .6 ? P.hidden : near[Math.floor(Math.random() * near.length)]; tgt = { x: l.ox, z: l.oz, l }; m.lastL = l; m.checks++; } } tgt = tgt || searchPoint(); goTo(tgt.x, tgt.z); if (m.path) m.path.l = tgt.l; else m.wait = .5; }
          else if (follow(2.3, dt)) { m.lockerCheck = m.path.l && dist(m.path.l.ox, m.path.l.oz) < 1.4 ? m.path.l : null; if (m.lockerCheck) emit('sniff'); m.wait = m.lockerCheck ? 3.4 : .7 + Math.random() * 1.2; }
          if (m.st > AI.cfg.search && !m.lockerCheck) { m.checks = 0; m.relief = 26; AI.setState('patrol'); emit('gaveUp'); } break; }
        case 'chase': { const see = m.rage || s > 0 || d < 1.6 && !P.hidden; if (see) { m.lost = 0; m.known.x = P.x; m.known.z = P.z; m.pvx = P.vx; m.pvz = P.vz; m.look = { x: P.x, y: P.y, z: P.z }; } else { m.lost += dt; if (m.lost < .9 && !P.hidden) { m.known.x = P.x; m.known.z = P.z; } }
          if (P.hidden && m.lost < 1.1 && d < 7 && P.hideSeen === undefined) P.hideSeen = true; if (P.hidden && P.hideSeen && dist(P.hidden.ox, P.hidden.oz) < 1.1) { emit('dragOut'); break; }
          m.repath -= dt; if (m.repath <= 0) { const k = P.hidden && P.hideSeen ? { x: P.hidden.ox, z: P.hidden.oz } : m.known; goTo(k.x, k.z); m.repath = d < 6 ? .16 : .32; }
          m.reach = U.damp(m.reach, d < 5 ? 1 : .5, 5, dt); const sp = AI.cfg.chase + (m.rage ? .15 : 0); const direct = see && d < 3 && M.los(m.x, m.z, P.x, P.z, 2);
          if (direct) { m.yaw = U.dampAng(m.yaw, Math.atan2(P.x - m.x, P.z - m.z), 12, dt); m.want = d > .85 ? sp : 0; } else if (follow(sp, dt) && !see && m.lost > .5) { m.lost += dt * 3; }
          if (!P.hidden && !P.dead && d < 1.28 && m.cool <= 0 && M.los(m.x, m.z, P.x, P.z, 1)) { m.swipe = 1; m.swipeArm = 1 - (m.swipeArm || 0); m.cool = 1.2; emit('hit'); }
          if (m.lost > AI.cfg.lose && !m.rage) { m.det = .2; m.checks = 0; AI.setState('search'); emit('lostYou'); } break; }
      }
    }
    m.speed = U.damp(m.speed, m.want || 0, (m.want || 0) > m.speed ? 4.5 : 9, dt); m.vx = Math.sin(m.yaw) * m.speed; m.vz = Math.cos(m.yaw) * m.speed; const ox = m.x, oz = m.z; m.x += m.vx * dt; m.z += m.vz * dt; const p = { x: m.x, z: m.z }; M.collide(p, .36, true); m.x = p.x; m.z = p.z;
    if ((m.want || 0) > .5 && Math.hypot(m.x - ox, m.z - oz) < m.want * dt * .15) { m.stillT += dt; if (m.stillT > 1.2) { const q = M.navPos(M.nearestNav(m.x, m.z)); m.x = q.x; m.z = q.z; m.path = null; m.repath = 0; m.stillT = 0; } } else m.stillT = 0;
    let duck = 0; for (const q of M.doors) { const k = dist(q.wx, q.wz); if (k < 1.3) duck = Math.max(duck, 1.3 - k); } m.crouch = U.damp(m.crouch, U.sat(duck * 1.3), 7, dt); m.pose(dt);
  };
  // put it somewhere fair: far from the player, out of sight
  AI.relocate = function (P, min, max) { let best = null, bs = 1e9; for (let i = 0; i < 160; i++) { const p = M.navPos(M.nearestNav((1.5 + Math.random() * 30) * M.C, (1.5 + Math.random() * 24) * M.C)), d = Math.hypot(p.x - P.x, p.z - P.z); if (d < min || M.los(p.x, p.z, P.x, P.z, 1, true)) continue; const s = Math.abs(d - (min + max) / 2) + Math.random() * 3; if (s < bs) { bs = s; best = p; } } if (best) { m.x = best.x; m.z = best.z; m.path = null; m.feet.forEach(f => { f.p.set(best.x + f.s * .15, 0, best.z); f.t = 1; }); } return best; };
})();
