/* SIGN-OFF — shared helpers */
window.SO = {};
(function () {
  const U = SO.U = {};
  U.clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  U.lerp = (a, b, t) => a + (b - a) * t;
  U.sat = v => v < 0 ? 0 : v > 1 ? 1 : v;
  U.smooth = (a, b, v) => { const t = U.sat((v - a) / (b - a)); return t * t * (3 - 2 * t); };
  U.damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
  U.angDiff = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
  U.dampAng = (a, b, k, dt) => a + U.angDiff(a, b) * (1 - Math.exp(-k * dt));
  U.rng = function (seed) {
    let a = seed >>> 0;
    const f = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    f.range = (a, b) => a + f() * (b - a);
    f.int = n => Math.floor(f() * n);
    f.pick = arr => arr[Math.floor(f() * arr.length)];
    f.shuffle = arr => { for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(f() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; };
    return f;
  };

  // tileable gradient noise -------------------------------------------------
  const P = new Uint8Array(512), GX = new Float32Array(256), GY = new Float32Array(256);
  { const r = U.rng(907); const p = []; for (let i = 0; i < 256; i++) p.push(i); r.shuffle(p);
    for (let i = 0; i < 512; i++) P[i] = p[i & 255];
    for (let i = 0; i < 256; i++) { const a = r() * Math.PI * 2; GX[i] = Math.cos(a); GY[i] = Math.sin(a); } }
  // x,y in lattice units, px,py = integer period
  U.noise = function (x, y, px, py, s) {
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
    const x0 = ((xi % px) + px) % px, y0 = ((yi % py) + py) % py, x1 = (x0 + 1) % px, y1 = (y0 + 1) % py;
    const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
    s &= 255;
    const a = P[P[(x0 + s) & 255] + (y0 & 255)], b = P[P[(x1 + s) & 255] + (y0 & 255)], c = P[P[(x0 + s) & 255] + (y1 & 255)], d = P[P[(x1 + s) & 255] + (y1 & 255)];
    const n00 = GX[a] * fx + GY[a] * fy, n10 = GX[b] * (fx - 1) + GY[b] * fy, n01 = GX[c] * fx + GY[c] * (fy - 1), n11 = GX[d] * (fx - 1) + GY[d] * (fy - 1);
    const p = n00 + u * (n10 - n00), q = n01 + u * (n11 - n01);
    return (p + v * (q - p)) * 1.5;
  };
  U.fbm = function (x, y, p, oct, s) {
    let a = 0.5, r = 0, f = 1;
    for (let i = 0; i < oct; i++) { r += a * U.noise(x * f, y * f, p * f, p * f, s + i * 17); f *= 2; a *= 0.5; }
    return r;
  };
  U.hash = (x, y, s) => P[P[(x + s) & 255] + (y & 255)] / 255;
  U.wait = ms => new Promise(r => setTimeout(r, ms));
  U.nextFrame = () => new Promise(r => setTimeout(r, 0));
})();
