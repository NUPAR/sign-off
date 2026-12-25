/* SIGN-OFF — every surface is generated here, no image files */
(function () {
  const U = SO.U, { sat, lerp, smooth, noise, fbm } = U;
  const T = SO.Tex = {};
  let aniso = 8;
  function mk(data, w, h, srgb) {
    const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = aniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t;
  }
  // fn(u,v,o) fills o = [r,g,b (0..1 sRGB), height, roughness, metal]
  function gen(w, h, bump, fn) {
    const col = new Uint8Array(w * h * 4), nor = new Uint8Array(w * h * 4), orm = new Uint8Array(w * h * 4), H = new Float32Array(w * h), o = [0, 0, 0, 0, 0, 0];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { o[5] = 0; fn(x / w, y / h, o); const i = y * w + x; col[i * 4] = sat(o[0]) * 255; col[i * 4 + 1] = sat(o[1]) * 255; col[i * 4 + 2] = sat(o[2]) * 255; col[i * 4 + 3] = 255; H[i] = o[3]; orm[i * 4 + 1] = sat(o[4]) * 255; orm[i * 4 + 2] = sat(o[5]) * 255; orm[i * 4] = 255; orm[i * 4 + 3] = 255; }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const l = H[y * w + (x + w - 1) % w], r = H[y * w + (x + 1) % w], d = H[((y + h - 1) % h) * w + x], u = H[((y + 1) % h) * w + x]; let nx = (l - r) * bump, ny = (d - u) * bump; const k = 1 / Math.hypot(nx, ny, 1), i = (y * w + x) * 4; nor[i] = (nx * k * .5 + .5) * 255; nor[i + 1] = (ny * k * .5 + .5) * 255; nor[i + 2] = (k * .5 + .5) * 255; nor[i + 3] = 255; }
    return { map: mk(col, w, h, true), normalMap: mk(nor, w, h), orm: mk(orm, w, h) };
  }
  const mix3 = (o, r, g, b, t) => { o[0] = lerp(o[0], r, t); o[1] = lerp(o[1], g, t); o[2] = lerp(o[2], b, t); };
  const line = (v, n, w) => { const f = v * n - Math.floor(v * n); return 1 - smooth(0, w, Math.min(f, 1 - f)); };

  T.makers = {
    // walls span 5m x 3m
    paint: () => gen(1024, 512, 5, (u, v, o) => {
      const n = fbm(u * 5, v * 4, 1e4 | 0, 1, 3), g = fbm(u * 10, v * 6, 10, 5, 9), f = fbm(u * 60, v * 36, 60, 2, 40), chip = fbm(u * 14, v * 9, 14, 5, 77) + (.18 - Math.abs(v - .42)) * .25 - v * .05;
      const lower = v < .42, stripe = v > .42 && v < .455;
      if (lower) { o[0] = .235; o[1] = .335; o[2] = .30; } else { o[0] = .60; o[1] = .575; o[2] = .49; } if (stripe) { o[0] = .42; o[1] = .13; o[2] = .09; }
      const k = 1 + g * .28 + f * .07; o[0] *= k; o[1] *= k; o[2] *= k; o[3] = f * .10 + g * .12 + (stripe ? .03 : 0); o[4] = lower ? .46 + g * .3 : .68 + g * .2;
      const st = sat(fbm(u * 24, v * 1.0, 24, 4, 120) * 1.8 - .1) * smooth(.15, .9, v) + smooth(.16, 0, v) * .75 * (.7 + g); mix3(o, .13, .105, .075, sat(st) * .62);
      const c = smooth(.27, .31, chip); if (c > 0) { const q = .37 + f * .25 + g * .2; mix3(o, q, q * .95, q * .87, c); o[3] -= c * .32; o[4] = lerp(o[4], .92, c); }
      const e = smooth(.235, .27, chip) * (1 - c); mix3(o, .12, .10, .08, e * .4);
    }),
    concrete: () => gen(1024, 512, 6, (u, v, o) => {
      const g = fbm(u * 6, v * 4, 6, 6, 21), f = fbm(u * 64, v * 32, 64, 2, 5), p = noise(u * 150, v * 90, 150, 90, 8);
      const b = .40 + g * .34 + f * .07; o[0] = b * 1.02; o[1] = b * .985; o[2] = b * .92; o[3] = g * .3 + f * .13; o[4] = .86 + g * .15;
      if (p > .6) { o[3] -= (p - .6) * 1.4; mix3(o, .15, .14, .13, .45); }
      const jx = line(u, 2, .006), jy = line(v, 2, .010), j = Math.max(jx, jy); o[3] -= j * .5; mix3(o, .14, .13, .12, j * .75);
      const hx = Math.abs(((u * 4) % 1) - .5), hy = Math.abs(((v * 2) % 1) - .5), hd = Math.hypot((hx - .32) * 1.25, (hy - .32) * 1.5); if (hd < .028) { o[3] -= .5; mix3(o, .08, .08, .07, .8); }
      const st = sat(fbm(u * 20, v * .8, 20, 4, 61) * 2 - .12); mix3(o, .17, .12, .08, st * .6); mix3(o, .10, .09, .075, smooth(.14, 0, v) * .6);
    }),
    tile: () => gen(1024, 512, 5, (u, v, o) => {
      const nx = 28, ny = 16, tx = Math.floor(u * nx), ty = Math.floor(v * ny), h = U.hash(tx, ty, 3), g = fbm(u * 7, v * 5, 7, 5, 91), f = fbm(u * 50, v * 30, 50, 2, 33);
      const low = ty < 9; const gr = Math.max(line(u, nx, .055), line(v, ny, .055)); const b = low ? .70 + h * .07 : .58 + g * .12; o[0] = b * .93; o[1] = b; o[2] = b * .95; if (ty === 9) { o[0] = .12; o[1] = .22; o[2] = .20; }
      o[3] = (h - .5) * .05 + (low || ty === 9 ? 0 : f * .1); o[4] = low || ty === 9 ? .17 + g * .2 : .75;
      if (low || ty === 9) { if (gr > 0) { o[3] -= gr * .4; o[4] = lerp(o[4], .9, gr); mix3(o, .23, .20, .16, gr * .85); } if (h > .955) { mix3(o, .30, .28, .25, .9); o[3] -= .5; o[4] = .95; } }
      const st = sat(fbm(u * 18, v * 1.2, 18, 4, 14) * 1.9 - .1 + smooth(.2, 0, v) * .5); mix3(o, .22, .155, .085, st * .6); o[4] = sat(o[4] + st * .3);
    }),
    acoustic: () => gen(1024, 512, 5, (u, v, o) => {
      const g = fbm(u * 6, v * 5, 6, 5, 71);
      if (v < .33) { const s = (u * 16) % 1, w = fbm(u * 40, v * 5, 40, 4, 12 + Math.floor(u * 16)), gr = line(u, 16, .03); o[0] = .29 + w * .16; o[1] = .165 + w * .10; o[2] = .085 + w * .06; o[3] = w * .1 - gr * .5; o[4] = .5 + g * .3; mix3(o, .04, .03, .02, gr * .8); }
      else if (v < .36) { o[0] = .16; o[1] = .09; o[2] = .05; o[3] = .3; o[4] = .4; }
      else { const px = (u * 96) % 1 - .5, py = ((v - .36) * 60) % 1 - .5, d = Math.hypot(px, py), hole = 1 - smooth(.18, .3, d), gr = Math.max(line(u, 4, .008), line((v - .36) / .64, 2, .012)); const b = .50 + g * .17; o[0] = b * 1.05; o[1] = b * .93; o[2] = b * .72; o[3] = -hole * .32 - gr * .6; o[4] = .88; mix3(o, .06, .05, .04, Math.max(hole * .85, gr * .85)); }
      const st = sat(fbm(u * 10, v * 1.5, 10, 4, 201) * 2 - .2); mix3(o, .12, .08, .05, st * .55); mix3(o, .06, .05, .04, smooth(.08, 0, v) * .6);
    }),
    // floors span 5m
    floor_concrete: () => gen(1024, 1024, 6, (u, v, o) => {
      const g = fbm(u * 6, v * 6, 6, 6, 31), f = fbm(u * 70, v * 70, 70, 2, 15), w = smooth(.05, .28, fbm(u * 5, v * 5, 5, 4, 55)); const b = .30 + g * .26 + f * .06; o[0] = b * 1.03; o[1] = b; o[2] = b * .94; o[3] = g * .2 + f * .12; o[4] = .82 + g * .1;
      const cr = Math.abs(fbm(u * 5, v * 5, 5, 5, 99)); const c = 1 - smooth(.004, .016, cr); o[3] -= c * .4; mix3(o, .08, .07, .06, c * .7); o[4] = lerp(o[4], .22, w * .85); mix3(o, .10, .095, .085, w * .5); o[3] *= 1 - w * .75;
    }),
    floor_lino: () => gen(1024, 1024, 4, (u, v, o) => {
      const n = 10, tx = Math.floor(u * n), ty = Math.floor(v * n), h = U.hash(tx, ty, 9), g = fbm(u * 8, v * 8, 8, 5, 44), s = fbm(u * 60, v * 60, 60, 2, 66), gr = Math.max(line(u, n, .012), line(v, n, .012)); const b = .33 + h * .045 + g * .13 + s * .08; o[0] = b * .92; o[1] = b * .97; o[2] = b * .86; o[3] = h * .06 + s * .03 - gr * .3; o[4] = .34 + g * .45 + h * .08; mix3(o, .07, .06, .05, gr * .8);
      const d = sat(fbm(u * 6, v * 6, 6, 5, 130) * 2.1 - .1); mix3(o, .12, .10, .075, d * .6); o[4] = sat(o[4] + d * .35); const sc = Math.abs(noise(u * 7 + v * 9, v * 3, 16, 3, 60)); if (sc < .006 && g > .02) { mix3(o, .07, .06, .05, .3); }
    }),
    floor_checker: () => gen(1024, 1024, 4, (u, v, o) => {
      const n = 12, tx = Math.floor(u * n), ty = Math.floor(v * n), h = U.hash(tx, ty, 29), g = fbm(u * 8, v * 8, 8, 5, 144), gr = Math.max(line(u, n, .014), line(v, n, .014)), k = (tx + ty) & 1; const b = k ? .56 + h * .05 : .13 + h * .03; o[0] = b; o[1] = b * .97; o[2] = b * .88; o[0] += g * .1; o[1] += g * .1; o[2] += g * .09; o[3] = h * .08 - gr * .3; o[4] = .28 + g * .4; mix3(o, .06, .05, .04, gr * .8);
      const d = sat(fbm(u * 6, v * 6, 6, 5, 170) * 2.1 - .05); mix3(o, .14, .11, .075, d * .65); o[4] = sat(o[4] + d * .4); if (h > .97) { o[3] -= .35; mix3(o, .22, .20, .17, .85); o[4] = .9; }
    }),
    floor_tile: () => gen(1024, 1024, 4, (u, v, o) => {
      const n = 32, tx = Math.floor(u * n), ty = Math.floor(v * n), h = U.hash(tx, ty, 49), g = fbm(u * 6, v * 6, 6, 5, 184), gr = Math.max(line(u, n, .05), line(v, n, .05)), w = smooth(.0, .25, fbm(u * 5, v * 5, 5, 4, 7)); const b = .47 + h * .09 + g * .12; o[0] = b * .88; o[1] = b * .97; o[2] = b * .92; o[3] = h * .1 - gr * .4; o[4] = lerp(.42, .1, w) + gr * .4 * (1 - w); mix3(o, .13, .11, .085, gr * .85); const d = sat(fbm(u * 7, v * 7, 7, 5, 190) * 2.2 - .1); mix3(o, .19, .13, .07, d * .6);
    }),
    floor_carpet: () => gen(512, 512, 3, (u, v, o) => {
      const f = noise(u * 128, v * 128, 128, 128, 2), g = fbm(u * 6, v * 6, 6, 5, 64), p = ((Math.floor(u * 20) + Math.floor(v * 20)) % 5 === 0) ? 1 : 0; o[0] = .24 + p * .06; o[1] = .115 + p * .06; o[2] = .095 + p * .02; const k = 1 + g * .5 + f * .4; o[0] *= k; o[1] *= k; o[2] *= k; o[3] = f * .5; o[4] = .97; const d = sat(fbm(u * 5, v * 5, 5, 5, 90) * 2 - .15); mix3(o, .06, .045, .035, d * .7);
    }),
    ceiling: () => gen(1024, 1024, 4, (u, v, o) => {
      const n = 8, tx = Math.floor(u * n), ty = Math.floor(v * n), h = U.hash(tx, ty, 77), g = fbm(u * 7, v * 7, 7, 5, 222), p = noise(u * 250, v * 250, 250, 250, 4), gr = Math.max(line(u, n, .02), line(v, n, .02)); const b = .44 + h * .05 + g * .12; o[0] = b; o[1] = b * .97; o[2] = b * .89; o[3] = (p > .42 ? -.16 : 0) + h * .1; o[4] = .93; if (p > .42) mix3(o, .15, .14, .12, .38); o[3] -= gr * .5; mix3(o, .11, .10, .09, gr * .8);
      const d = fbm(u * 5, v * 5, 5, 5, 240); const ring = smooth(.13, .19, d) * (1 - smooth(.19, .23, d)) * .6 + smooth(.15, .3, d) * .55; mix3(o, .24, .155, .07, ring); if (h > .965) { mix3(o, .015, .015, .015, .97); o[3] = -.6; }
    }),
    // props
    metal: () => gen(512, 512, 4, (u, v, o) => {
      const g = fbm(u * 5, v * 5, 5, 6, 11), f = fbm(u * 60, v * 60, 60, 2, 17), chip = fbm(u * 10, v * 10, 10, 5, 27); const b = .74 + g * .22 + f * .05; o[0] = o[1] = o[2] = b; o[3] = f * .07; o[4] = .44 + g * .3; o[5] = .0; const c = smooth(.335, .36, chip); mix3(o, .34, .20, .12, c * .9); o[3] -= c * .22; o[4] = lerp(o[4], .85, c); const d = sat(fbm(u * 4, v * 4, 4, 5, 37) * 1.8 - .1); mix3(o, .23, .19, .15, d * .45);
    }),
    steel: () => gen(512, 512, 3, (u, v, o) => {
      const b = noise(u * 4, v * 180, 4, 180, 5) * .08, g = fbm(u * 6, v * 6, 6, 5, 39); const k = .60 + b + g * .2; o[0] = k; o[1] = k * .99; o[2] = k * .96; o[3] = b * .6; o[4] = .34 + g * .35; o[5] = .85; const d = sat(fbm(u * 5, v * 5, 5, 5, 49) * 2 - .2); mix3(o, .27, .16, .09, d * .7); o[4] += d * .4; o[5] -= d * .7;
    }),
    rust: () => gen(512, 512, 7, (u, v, o) => {
      const g = fbm(u * 6, v * 6, 6, 6, 59), f = fbm(u * 40, v * 40, 40, 3, 69); const k = sat(.5 + g + f * .3); o[0] = lerp(.17, .47, k); o[1] = lerp(.10, .23, k); o[2] = lerp(.075, .115, k); o[3] = g * .3 + f * .35; o[4] = .83 + f * .2; o[5] = .1;
    }),
    wood: () => gen(512, 512, 4, (u, v, o) => {
      const w = fbm(u * 3, v * 40, 40, 4, 79), r = Math.sin((v * 14 + fbm(u * 2, v * 4, 4, 3, 89) * 2.5) * 6.283) * .5 + .5, g = fbm(u * 5, v * 5, 5, 4, 98); const b = .55 + r * .14 + w * .3 + g * .15; o[0] = b * .80; o[1] = b * .56; o[2] = b * .35; o[3] = w * .25 + r * .06; o[4] = .58 + w * .3; const d = sat(g * 2 - .15); mix3(o, .13, .08, .05, d * .5);
    }),
    fabric: () => gen(512, 512, 4, (u, v, o) => {
      const a = Math.sin(u * 6.283 * 80) * Math.sin(v * 6.283 * 80), g = fbm(u * 5, v * 5, 5, 5, 109), b = .70 + a * .06 + g * .3; o[0] = b; o[1] = b * .97; o[2] = b * .91; o[3] = a * .15 + g * 1.2; o[4] = .96; const d = sat(fbm(u * 4, v * 4, 4, 5, 119) * 2.4 - .2); mix3(o, .30, .19, .10, d * .7);
    }),
    plastic: () => gen(256, 256, 2, (u, v, o) => { const f = noise(u * 100, v * 100, 100, 100, 6), g = fbm(u * 4, v * 4, 4, 4, 129); const b = .80 + g * .16; o[0] = o[1] = o[2] = b; o[3] = f * .16; o[4] = .5 + g * .25; })
  };

  // ---- canvas atlases ------------------------------------------------------
  const localised = []; // textures that carry words are redrawn when the language changes
  T.relang = () => localised.forEach(({ c, t, draw }) => { const g = c.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.textAlign = 'start'; g.clearRect(0, 0, c.width, c.height); draw(g, c.width, c.height); t.needsUpdate = true; });
  const SIGNF = 'DoHyeon,Impact,"Malgun Gothic",sans-serif', fit = (g, s, x, y, max, size) => { do { g.font = size + 'px ' + SIGNF; size -= 4; } while (size > 12 && g.measureText(s).width > max); g.fillText(s, x, y); };
  T.canvas = function (w, h, draw, o = {}) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); localised.push({ c, t, draw }); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (o.repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };

  // panel atlas 4x4: electronics faces, screens, posters, signs
  T.PANEL = { rack: [0, 0, 1, 2], rack2: [1, 0, 1, 2], meters: [2, 0, 2, 1], knobs: [2, 1, 2, 1], tapeface: [0, 2, 1, 1], gauge: [1, 2, 1, 1], breaker: [2, 2, 1, 1], keyboard: [3, 2, 1, 1], poster1: [0, 3, 1, 1], poster2: [1, 3, 1, 1], paper: [2, 3, 1, 1], map: [3, 3, 1, 1] };
  T.panels = () => T.canvas(2048, 2048, (g, W) => {
    const S = W / 4, r = U.rng(4242); g.fillStyle = '#777'; g.fillRect(0, 0, W, W);
    const cell = (k, f) => { const p = T.PANEL[k]; g.save(); g.beginPath(); g.rect(p[0] * S, p[1] * S, p[2] * S, p[3] * S); g.clip(); g.translate(p[0] * S, p[1] * S); f(p[2] * S, p[3] * S); g.restore(); };
    const screws = (w, h) => { for (const [x, y] of [[12, 12], [w - 12, 12], [12, h - 12], [w - 12, h - 12]]) { g.fillStyle = '#999'; g.beginPath(); g.arc(x, y, 6, 0, 7); g.fill(); g.strokeStyle = '#222'; g.lineWidth = 2; g.beginPath(); g.moveTo(x - 4, y - 3); g.lineTo(x + 4, y + 3); g.stroke(); } };
    const knob = (x, y, R) => { g.fillStyle = '#0d0d0d'; g.beginPath(); g.arc(x, y + 3, R + 2, 0, 7); g.fill(); const gr = g.createRadialGradient(x - R * .3, y - R * .4, 1, x, y, R); gr.addColorStop(0, '#666'); gr.addColorStop(1, '#1a1a1a'); g.fillStyle = gr; g.beginPath(); g.arc(x, y, R, 0, 7); g.fill(); const a = r() * 5 - 2.5; g.strokeStyle = '#ddd'; g.lineWidth = 3; g.beginPath(); g.moveTo(x + Math.sin(a) * R * .3, y - Math.cos(a) * R * .3); g.lineTo(x + Math.sin(a) * R * .9, y - Math.cos(a) * R * .9); g.stroke(); };
    const meter = (x, y, w, h) => { g.fillStyle = '#111'; g.fillRect(x - 6, y - 6, w + 12, h + 12); g.fillStyle = '#cbb98a'; g.fillRect(x, y, w, h); g.strokeStyle = '#222'; g.lineWidth = 2; for (let i = 0; i <= 10; i++) { const a = -1 + i * .2, cx = x + w / 2, cy = y + h * 1.15, R = h * .95; g.strokeStyle = i > 7 ? '#a01010' : '#222'; g.beginPath(); g.moveTo(cx + Math.sin(a) * R, cy - Math.cos(a) * R); g.lineTo(cx + Math.sin(a) * R * .86, cy - Math.cos(a) * R * .86); g.stroke(); } g.strokeStyle = '#111'; g.lineWidth = 3; const a = -1 + r() * .5; g.beginPath(); g.moveTo(x + w / 2, y + h); g.lineTo(x + w / 2 + Math.sin(a) * h * .85, y + h * 1.15 - Math.cos(a) * h * .85); g.stroke(); };
    const rack = (w, h) => { g.fillStyle = '#2b2e2c'; g.fillRect(0, 0, w, h); let y = 10; while (y < h - 40) { const H = 40 + r.int(4) * 28; const cc = r.pick(['#3a3f3a', '#4a4d45', '#33383c', '#514b3e']); g.fillStyle = cc; g.fillRect(14, y, w - 28, H - 6); g.strokeStyle = '#111'; g.lineWidth = 2; g.strokeRect(14, y, w - 28, H - 6); const k = r.int(4); if (k === 0) { g.fillStyle = '#0c0c0c'; for (let i = 0; i < 14; i++) g.fillRect(40 + i * 31, y + 8, 18, H - 22); } else if (k === 1) for (let i = 0; i < 8; i++) knob(60 + i * 55, y + H / 2 - 3, Math.min(15, H * .3)); else if (k === 2) { for (let i = 0; i < 22; i++) for (let j = 0; j < Math.floor(H / 22); j++) { g.fillStyle = r() < .8 ? '#0a0a0a' : '#7d2418'; g.beginPath(); g.arc(40 + i * 21, y + 12 + j * 20, 5, 0, 7); g.fill(); } } else { meter(50, y + 10, 90, Math.max(20, H - 28)); meter(170, y + 10, 90, Math.max(20, H - 28)); knob(330, y + H / 2, 12); knob(390, y + H / 2, 12); } g.fillStyle = 'rgba(230,225,200,.7)'; g.font = '12px monospace'; g.fillText('TX-' + r.int(900), w - 90, y + 16); y += H; } screws(w, h); };
    cell('rack', rack); cell('rack2', rack);
    cell('meters', (w, h) => { g.fillStyle = '#4b5048'; g.fillRect(0, 0, w, h); for (let i = 0; i < 6; i++) meter(40 + i * 164, 40, 130, 90); for (let i = 0; i < 18; i++) knob(50 + i * 54, 200, 18); for (let i = 0; i < 12; i++) { g.fillStyle = '#111'; g.fillRect(50 + i * 80, 250, 14, 200); g.fillStyle = '#b8b3a0'; g.fillRect(40 + i * 80, 270 + r() * 140, 34, 26); } screws(w, h); });
    cell('knobs', (w, h) => { g.fillStyle = '#55524a'; g.fillRect(0, 0, w, h); for (let j = 0; j < 4; j++) for (let i = 0; i < 16; i++) knob(45 + i * 62, 60 + j * 90, 20); for (let i = 0; i < 24; i++) { g.fillStyle = r.pick(['#c9c2a6', '#8d2a1a', '#c9c2a6', '#33403a']); g.fillRect(34 + i * 40, 420, 28, 56); } screws(w, h); });
    cell('tapeface', (w, h) => { g.fillStyle = '#8b8a82'; g.fillRect(0, 0, w, h); g.fillStyle = '#6f6e67'; g.fillRect(20, 330, w - 40, 160); meter(50, 350, 120, 80); meter(200, 350, 120, 80); for (let i = 0; i < 5; i++) { g.fillStyle = i === 0 ? '#9b1b10' : '#22221f'; g.fillRect(350 + i * 28, 360, 22, 50); } screws(w, h); });
    cell('gauge', (w, h) => { g.fillStyle = '#39403c'; g.fillRect(0, 0, w, h); for (const [x, y] of [[135, 135], [377, 135], [135, 377], [377, 377]]) { g.fillStyle = '#999'; g.beginPath(); g.arc(x, y, 100, 0, 7); g.fill(); g.fillStyle = '#ddd6bd'; g.beginPath(); g.arc(x, y, 86, 0, 7); g.fill(); g.strokeStyle = '#222'; g.lineWidth = 3; for (let i = 0; i < 21; i++) { const a = -2.3 + i * .23; g.beginPath(); g.moveTo(x + Math.sin(a) * 80, y - Math.cos(a) * 80); g.lineTo(x + Math.sin(a) * 66, y - Math.cos(a) * 66); g.stroke(); } const a = r() * 4 - 2; g.strokeStyle = '#a00'; g.lineWidth = 5; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.sin(a) * 62, y - Math.cos(a) * 62); g.stroke(); } });
    cell('breaker', (w, h) => { g.fillStyle = '#5a5f58'; g.fillRect(0, 0, w, h); g.fillStyle = '#c9a417'; g.fillRect(0, 0, w, 60); g.fillStyle = '#111'; for (let i = -1; i < 14; i++) { g.beginPath(); g.moveTo(i * 44, 60); g.lineTo(i * 44 + 22, 60); g.lineTo(i * 44 + 52, 0); g.lineTo(i * 44 + 30, 0); g.fill(); } for (let j = 0; j < 4; j++) for (let i = 0; i < 6; i++) { g.fillStyle = '#15161a'; g.fillRect(40 + i * 75, 90 + j * 100, 52, 78); g.fillStyle = '#ccc'; g.fillRect(56 + i * 75, (r() < .3 ? 98 : 130) + j * 100, 20, 30); } });
    cell('keyboard', (w, h) => { g.fillStyle = '#b5ab90'; g.fillRect(0, 0, w, h); for (let j = 0; j < 6; j++) for (let i = 0; i < 16; i++) { g.fillStyle = '#7d765f'; g.fillRect(16 + i * 30.5, 30 + j * 76, 26, 66); g.fillStyle = '#d6cdb2'; g.fillRect(18 + i * 30.5, 30 + j * 76, 22, 56); } });
    const paper = (w, h, c) => { g.fillStyle = c; g.fillRect(0, 0, w, h); for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(90,60,25,${r() * .09})`; g.beginPath(); g.arc(r() * w, r() * h, 20 + r() * 90, 0, 7); g.fill(); } };
    cell('poster1', (w, h) => { paper(w, h, '#b9a678'); g.fillStyle = '#7e1f14'; g.fillRect(24, 24, w - 48, 130); const tx = SO.I18n.t; g.fillStyle = '#e6d8ae'; g.textAlign = 'center'; fit(g, tx.poster1[0], w / 2, 118, w - 84, 90); g.fillStyle = '#1d2a2c'; g.beginPath(); g.moveTo(w / 2 - 70, 440); g.lineTo(w / 2, 190); g.lineTo(w / 2 + 70, 440); g.fill(); g.lineWidth = 10; g.strokeStyle = '#7e1f14'; for (let i = 1; i < 4; i++) { g.beginPath(); g.arc(w / 2, 200, 40 * i, -.9, .9); g.stroke(); g.beginPath(); g.arc(w / 2, 200, 40 * i, Math.PI - .9, Math.PI + .9); g.stroke(); } g.fillStyle = '#1d2a2c'; fit(g, tx.poster1[1], w / 2, 490, w - 70, 42); });
    cell('poster2', (w, h) => { paper(w, h, '#a9b0a0'); g.fillStyle = '#20302f'; g.textAlign = 'center'; const tx = SO.I18n.t; fit(g, tx.poster2[0], w / 2, 92, w - 70, 76); fit(g, tx.poster2[1], w / 2, 168, w - 70, 76); g.beginPath(); g.arc(w / 2, 300, 105, 0, 7); g.fill(); g.fillStyle = '#a9b0a0'; g.beginPath(); g.arc(w / 2, 300, 92, 0, 7); g.fill(); g.strokeStyle = '#20302f'; g.lineWidth = 9; g.beginPath(); g.moveTo(w / 2, 300); g.lineTo(w / 2 + 62, 300 + 5); g.moveTo(w / 2, 300); g.lineTo(w / 2 + 55, 300 - 60); g.stroke(); g.fillStyle = '#20302f'; fit(g, tx.poster2[2], w / 2, 474, w - 60, 46); });
    cell('paper', (w, h) => { paper(w, h, '#cfc7ae'); g.fillStyle = 'rgba(30,30,30,.75)'; for (let i = 0; i < 26; i++) { let x = 40; while (x < w - 60) { const l = 12 + r() * 50; g.fillRect(x, 50 + i * 16, Math.min(l, w - 50 - x), 5); x += l + 9; } if (r() < .15) i++; } });
    cell('map', (w, h) => { g.fillStyle = '#1b2c38'; g.fillRect(0, 0, w, h); g.strokeStyle = '#9cc'; g.lineWidth = 2; const k = w / 36, M = SO.Map; for (const q of M.rooms) g.strokeRect((q.r[0] + 1) * k, (q.r[1] + 4) * k, (q.r[2] - q.r[0] + 1) * k, (q.r[3] - q.r[1] + 1) * k); g.fillStyle = '#bdd'; g.textAlign = 'left'; fit(g, SO.I18n.t.plan, 24, 48, w - 60, 38); });
  });

  // decal atlas 4x4 with alpha
  T.DECAL = { blood1: [0, 0], blood2: [1, 0], drag: [2, 0], hand: [3, 0], claw: [0, 1], grime: [1, 1], leak: [2, 1], listen: [3, 1], puddle: [0, 2], circle: [1, 2], arrow: [2, 2], they: [3, 2], crack: [0, 3], oil: [1, 3], tally: [2, 3], dust: [3, 3] };
  T.decals = () => T.canvas(2048, 2048, (g, W) => {
    const S = W / 4, r = U.rng(99); const cell = (k, f) => { const [x, y] = T.DECAL[k]; g.save(); g.beginPath(); g.rect(x * S + 2, y * S + 2, S - 4, S - 4); g.clip(); g.translate(x * S + S / 2, y * S + S / 2); f(S); g.restore(); };
    const splat = (c, n, R, spread) => { for (let i = 0; i < n; i++) { const a = r() * 7, d = Math.pow(r(), 1.7) * spread, s = R * (1 - d / spread) * r() + 2; g.fillStyle = c; g.globalAlpha = .55 + r() * .45; g.beginPath(); g.ellipse(Math.cos(a) * d, Math.sin(a) * d, s * (1 + r()), s, a, 0, 7); g.fill(); } g.globalAlpha = 1; };
    cell('blood1', () => { splat('#2c0504', 260, 44, 230); splat('#1a0202', 80, 40, 110); });
    cell('blood2', () => { splat('#2c0504', 90, 30, 160); for (let i = 0; i < 14; i++) { const x = r() * 260 - 130; g.fillStyle = '#240403'; g.fillRect(x, 0, 3 + r() * 7, 60 + r() * 180); } });
    cell('drag', () => { for (let i = 0; i < 70; i++) { g.strokeStyle = `rgba(38,6,4,${.12 + r() * .4})`; g.lineWidth = 2 + r() * 14; const y = r() * 150 - 75; g.beginPath(); g.moveTo(-250, y); g.bezierCurveTo(-80, y + r() * 60 - 30, 80, y + r() * 60 - 30, 250 - r() * 60, y + 20); g.stroke(); } });
    cell('hand', () => { g.fillStyle = 'rgba(48,8,6,.9)'; g.beginPath(); g.ellipse(0, 60, 58, 66, 0, 0, 7); g.fill(); for (let i = 0; i < 4; i++) { g.save(); g.rotate(-.35 + i * .24); g.beginPath(); g.ellipse(0, -80 + (i === 0 || i === 3 ? 14 : 0), 13, 68, 0, 0, 7); g.fill(); g.restore(); } g.save(); g.translate(-58, 50); g.rotate(-.9); g.beginPath(); g.ellipse(0, -30, 13, 46, 0, 0, 7); g.fill(); g.restore(); for (let i = 0; i < 9; i++) g.fillRect(-50 + r() * 100, 90, 3 + r() * 4, 40 + r() * 100); });
    cell('claw', () => { for (let i = 0; i < 4; i++) { const x = -100 + i * 62; g.strokeStyle = 'rgba(8,7,6,.95)'; for (let k = 0; k < 5; k++) { g.lineWidth = 2 + r() * 9; g.beginPath(); g.moveTo(x + r() * 10 - 60, -210 + r() * 30); g.quadraticCurveTo(x + r() * 12, 0, x + 60 + r() * 12, 190 + r() * 30); g.stroke(); } } });
    cell('grime', () => { for (let i = 0; i < 500; i++) { const a = r() * 7, d = r() * 230; g.fillStyle = `rgba(14,11,8,${.05 * (1 - d / 250)})`; g.beginPath(); g.arc(Math.cos(a) * d, Math.sin(a) * d, 10 + r() * 50, 0, 7); g.fill(); } });
    cell('leak', () => { for (let i = 0; i < 60; i++) { const x = (r() + r() + r() - 1.5) * 150, gr = g.createLinearGradient(0, -250, 0, 250 * r()); gr.addColorStop(0, 'rgba(38,22,9,.5)'); gr.addColorStop(1, 'rgba(38,22,9,0)'); g.fillStyle = gr; g.fillRect(x, -250, 3 + r() * 22, 500); } });
    const scrawl = (lines, size) => { g.fillStyle = 'rgba(12,10,9,.94)'; g.textAlign = 'center'; for (let k = 0; k < 3; k++) { g.save(); g.translate(r() * 5, r() * 5); g.rotate(r() * .04 - .02); let z = size; do { g.font = `${z}px NanumPen,"Ink Free","Malgun Gothic",cursive`; z -= 6; } while (z > 40 && Math.max(...lines.map(l => g.measureText(l).width)) > 440); g.lineWidth = 5; g.lineJoin = 'round'; g.strokeStyle = g.fillStyle; lines.forEach((l, i) => { const y = (i - (lines.length - 1) / 2) * z * .92 + z * .28; g.fillText(l, 0, y); g.strokeText(l, 0, y); }); g.restore(); } for (let i = 0; i < 7; i++) { const x = r() * 300 - 150; g.fillRect(x, 60 + r() * 60, 2 + r() * 4, 40 + r() * 90); } };
    cell('listen', () => scrawl(SO.I18n.t.scrawl1, 250)); cell('they', () => scrawl(SO.I18n.t.scrawl2, 210));
    cell('puddle', () => { splat('rgba(10,14,14,1)', 160, 70, 200); });
    cell('circle', () => { for (let i = 0; i < 26; i++) { g.strokeStyle = 'rgba(12,10,9,.55)'; g.lineWidth = 2 + r() * 7; g.beginPath(); g.ellipse(r() * 14 - 7, r() * 14 - 7, 120 + r() * 60, 120 + r() * 60, r() * 7, 0, 5 + r() * 2); g.stroke(); } });
    cell('arrow', () => { g.fillStyle = '#c9a417'; g.beginPath(); g.moveTo(-180, -34); g.lineTo(40, -34); g.lineTo(40, -100); g.lineTo(190, 0); g.lineTo(40, 100); g.lineTo(40, 34); g.lineTo(-180, 34); g.fill(); g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 90; i++) { g.beginPath(); g.arc(r() * 400 - 200, r() * 220 - 110, r() * 14, 0, 7); g.fill(); } });
    cell('crack', () => { const br = (x, y, a, l, w) => { if (l < 6) return; g.strokeStyle = 'rgba(8,7,6,.9)'; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); for (let i = 0; i < 6; i++) { a += r() * .9 - .45; x += Math.cos(a) * l / 6; y += Math.sin(a) * l / 6; g.lineTo(x, y); if (r() < .3) br(x, y, a + (r() < .5 ? .8 : -.8), l * .5, w * .6); } g.stroke(); br(x, y, a, l * .7, w * .7); }; for (let i = 0; i < 6; i++) br(0, 0, i * 1.05 + r(), 110, 5); });
    cell('oil', () => splat('#070605', 180, 60, 200));
    cell('tally', () => { for (let j = 0; j < 5; j++) for (let i = 0; i < 6; i++) { g.strokeStyle = 'rgba(12,10,9,.85)'; g.lineWidth = 5; const x = -200 + i * 72, y = -190 + j * 82; for (let k = 0; k < 4; k++) { g.beginPath(); g.moveTo(x + k * 12, y + r() * 6); g.lineTo(x + k * 12 + r() * 6 - 3, y + 50); g.stroke(); } g.beginPath(); g.moveTo(x - 8, y + 40); g.lineTo(x + 46, y + 10); g.stroke(); } });
    cell('dust', () => { for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(40,36,30,${r() * .5})`; const a = r() * 7, d = r() * r() * 240; g.fillRect(Math.cos(a) * d, Math.sin(a) * d, 2 + r() * 9, 2 + r() * 9); } });
  });
  // signs: 8 rows x 2 cols
  T.SIGNS = ['DORMITORY', 'CANTEEN', 'ARCHIVE', 'STUDIO B', 'RELAY ROOM', 'CONTROL', 'WORKSHOP', 'WASHROOM', 'GENERATOR', 'STORAGE', 'MEDICAL', 'LIFT', 'BOILER', 'COLD STORE', 'ON AIR', 'NO SIGNAL'];
  T.signs = () => T.canvas(2048, 2048, (g) => { const r = U.rng(5); T.SIGNS.forEach((s, i) => { const x = (i % 2) * 1024, y = Math.floor(i / 2) * 256; g.fillStyle = i === 14 ? '#190403' : i === 11 ? '#0f3d2c' : '#23302f'; g.fillRect(x, y, 1024, 256); g.strokeStyle = i === 14 ? '#a21' : '#d8cfae'; g.lineWidth = 10; g.strokeRect(x + 22, y + 22, 980, 212); g.fillStyle = i === 14 ? '#ff4a32' : '#e2d9b8'; g.textAlign = 'center'; const loc = SO.I18n.t.signs; if (loc) { fit(g, loc[i], x + 512, y + 158, 900, 136); fit(g, s, x + 512, y + 216, 820, 46); } else fit(g, s, x + 512, y + 176, 900, 150); for (let k = 0; k < 200; k++) { g.fillStyle = `rgba(30,22,12,${r() * .25})`; g.fillRect(x + r() * 1024, y + r() * 256, r() * 40, r() * 8); } }); });
  // flashlight cookie
  T.cookie = () => { const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 512, 512); const gr = g.createRadialGradient(256, 256, 0, 256, 256, 250); for (const [p, v] of [[0, 255], [.16, 238], [.30, 150], [.42, 92], [.62, 62], [.80, 44], [.90, 16], [1, 0]]) gr.addColorStop(p, `rgb(${v},${v * .97 | 0},${v * .90 | 0})`); g.fillStyle = gr; g.fillRect(0, 0, 512, 512); g.lineWidth = 5; for (const [R, a] of [[70, .035], [108, .03], [165, .025], [205, .04]]) { g.strokeStyle = `rgba(255,250,235,${a})`; g.beginPath(); g.arc(258, 254, R, 0, 7); g.stroke(); } g.globalAlpha = .018; const r = U.rng(3); for (let i = 0; i < 30; i++) { g.fillStyle = r() < .5 ? '#000' : '#fff'; g.beginPath(); g.arc(256 + r() * 300 - 150, 256 + r() * 300 - 150, 8 + r() * 40, 0, 7); g.fill(); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
})();
