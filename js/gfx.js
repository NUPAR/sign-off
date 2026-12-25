/* SIGN-OFF — materials with baked directional light, geometry builder, post-processing */
(function () {
  const U = SO.U; const G = SO.Gfx = {};
  G.chan = [new THREE.Color(.80, .97, .90), new THREE.Color(.80, .97, .90), new THREE.Color(1.0, .58, .25), new THREE.Color(1.0, .085, .045)];
  G.level = [1, 1, 1, 0];
  const uni = G.uni = {
    tLM: { value: null }, tLD: { value: null }, uSize: { value: new THREE.Vector2(82.5, 67.5) }, uLC: { value: [0, 1, 2, 3].map(() => new THREE.Vector3()) },
    uFog: { value: .040 }, uFogCol: { value: new THREE.Color(.0035, .0048, .0052) }, uFlash: { value: 0 }, uFDir: { value: new THREE.Vector3(0, 0, -1) }, uAmb: { value: new THREE.Vector3(.0035, .0045, .005) }, uTime: { value: 0 }
  };
  const PARS = `
    varying vec3 vWP; uniform sampler2D tLM, tLD; uniform vec2 uSize; uniform vec3 uLC[4]; uniform float uFog, uFlash, uTime; uniform vec3 uFogCol, uFDir, uAmb;
    vec3 bakedIrr(vec2 p){ vec4 l = texture2D(tLM, p / uSize); return l.r*uLC[0] + l.g*uLC[1] + l.b*uLC[2] + l.a*uLC[3]; }
    vec3 applyFog(vec3 c){
      vec3 d = vWP - cameraPosition; float L = length(d); vec3 rd = d / max(L, .001);
      float f = 1. - exp(-L*L*uFog*uFog);
      vec3 mid = cameraPosition + d * .6; vec3 fc = uFogCol + (bakedIrr(vWP.xz) + bakedIrr(mid.xz)) * .018;
      float cone = smoothstep(.80, 1., dot(rd, uFDir)); float inS = uFlash * cone * cone * (1. - exp(-L*.16)) * .012;
      return mix(c, fc, f) + vec3(1., .95, .84) * inS;
    }`;
  G.patch = function (mat, o = {}) {
    mat.onBeforeCompile = s => {
      Object.assign(s.uniforms, uni); if (o.uniforms) Object.assign(s.uniforms, o.uniforms);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;' + (o.vpars || '')).replace('#include <project_vertex>', `#include <project_vertex>
        { vec4 wp4 = vec4(transformed, 1.);
        #ifdef USE_INSTANCING
          wp4 = instanceMatrix * wp4;
        #endif
        vWP = (modelMatrix * wp4).xyz; }`);
      if (o.color) s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n' + o.color);
      if (o.norm) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + o.norm);
      if (o.rough) s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + o.rough);
      if (o.vmain) s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + o.vmain);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + PARS + (o.pars || ''));
      if (!mat.isMeshBasicMaterial) s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        {
          vec3 wN = inverseTransformDirection(normal, viewMatrix), gN = inverseTransformDirection(nonPerturbedNormal, viewMatrix), V = normalize(cameraPosition - vWP);
          vec2 sp = vWP.xz + gN.xz * .24; vec3 irr = bakedIrr(sp); vec4 ld = texture2D(tLD, sp / uSize);
          float hy = clamp((2.75 - vWP.y) / 1.7, -.2, 1.5);
          vec3 Ld = normalize(vec3(ld.x, max(.12, sqrt(max(0., 1. - dot(ld.xy, ld.xy)))) * hy + .02, ld.y));
          float nl = dot(wN, Ld); float dif = .30 + .95 * max(nl, 0.) + .12 * max(-nl, 0.);
          float up = smoothstep(.55, .9, gN.y), dn = smoothstep(.55, .9, -gN.y), side = 1. - max(up, dn);
          vec4 lc = texture2D(tLD, (vWP.xz + gN.xz * .6) / uSize);
          float ao = ${o.noAO ? '1.' : `up * mix(1., mix(.34, 1., smoothstep(0., .9, ld.z)), step(vWP.y, .05)) + dn * mix(.45, 1., smoothstep(0., .8, ld.w)) + side * mix(.55, 1., smoothstep(.05, 1., lc.w)) * mix(.5, 1., smoothstep(0., .45, vWP.y)) * mix(.55, 1., smoothstep(0., .35, 3. - vWP.y))`};
          reflectedLight.directDiffuse *= mix(.55, 1., ao);
          reflectedLight.indirectDiffuse += diffuseColor.rgb * (1. - metalnessFactor * .8) * (irr * dif * ao + uAmb${o.ambient ? ' + vec3(' + o.ambient + ')' : ''});
          vec3 Hh = normalize(Ld + V); float ro = clamp(material.roughness, .06, 1.); float a2 = ro*ro*ro*ro; float nh = max(dot(wN, Hh), 0.); float dd = nh*nh*(a2 - 1.) + 1.; float D = a2 / (3.1416 * dd * dd);
          float fr = pow(1. - clamp(dot(wN, V), 0., 1.), 5.); vec3 F = mix(vec3(.04), diffuseColor.rgb, metalnessFactor); F += (1. - F) * fr * (1. - ro) * .9;
          reflectedLight.indirectSpecular += irr * ao * F * (min(D, 40.) * max(nl, 0.) * .55 + (1. - ro) * .55);
          ${o.frag || ''}
        }`);
      s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `${o.pre || ''}\n#include <opaque_fragment>\n gl_FragColor.rgb = applyFog(gl_FragColor.rgb);`);
    };
    mat.customProgramCacheKey = () => (o.key || '') + (o.noAO ? 'n' : '') + (o.ambient || '');
    return mat;
  };

  // ---- geometry builder ----------------------------------------------------
  const m4 = new THREE.Matrix4(), ml = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), n = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), pos = new THREE.Vector3(), nm = new THREE.Matrix3();
  class Builder {
    constructor(sizes, chunk) { this.sizes = sizes || {}; this.chunk = chunk || 0; this.data = new Map(); this.f = new THREE.Matrix4(); this.fx = this.fy = this.fz = this.fr = 0; this.rand = U.rng(12); }
    at(x, y, z, r = 0) { this.fx = x; this.fy = y; this.fz = z; this.fr = r; this.f.makeRotationY(r).setPosition(x, y, z); return this; }
    toWorld(x, z) { const c = Math.cos(this.fr), s = Math.sin(this.fr); return { x: this.fx + x * c + z * s, z: this.fz - x * s + z * c }; }
    buf(mat) { let k = mat; if (this.chunk) { v.set(0, 0, 0).applyMatrix4(m4); k = mat + '|' + Math.floor(v.x / this.chunk) + ',' + Math.floor(v.z / this.chunk); } let d = this.data.get(k); if (!d) this.data.set(k, d = { mat, p: [], n: [], u: [], c: [], i: [] }); return d; }
    local(x, y, z, o) { e.set(o.rx || 0, o.ry || 0, o.rz || 0, 'YXZ'); q.setFromEuler(e); ml.compose(pos.set(x, y, z), q, one); m4.multiplyMatrices(this.f, ml); nm.setFromMatrix4(m4); }
    vert(d, x, y, z, nx, ny, nz, u, w, c) { v.set(x, y, z).applyMatrix4(m4); n.set(nx, ny, nz).applyMatrix3(nm).normalize(); d.p.push(v.x, v.y, v.z); d.n.push(n.x, n.y, n.z); d.u.push(u, w); d.c.push(c[0], c[1], c[2]); return d.p.length / 3 - 1; }
    box(mat, x, y, z, w, h, l, o = {}) {
      this.local(x, y, z, o); const d = this.buf(mat), c = o.c || [1, 1, 1], s = this.sizes[mat] || 1, H = [w / 2, h / 2, l / 2], b = Math.min(o.b === undefined ? .008 : o.b, H[0] * .45, H[1] * .45, H[2] * .45), ou = this.rand(), ov = this.rand(), id = {};
      for (let a = 0; a < 3; a++) for (let k = 0; k < 8; k++) { const sg = [k & 1 ? 1 : -1, k & 2 ? 1 : -1, k & 4 ? 1 : -1], p = sg.map((t, i) => t * (i === a ? H[i] : H[i] - b)); const nn = [0, 0, 0]; nn[a] = sg[a]; const uu = a === 0 ? [p[2], p[1]] : a === 1 ? [p[0], p[2]] : [p[0], p[1]]; const rot = o.uvr; id[a * 8 + k] = this.vert(d, ...p, ...nn, (rot ? uu[1] : uu[0]) / s + ou, (rot ? uu[0] : uu[1]) / s + ov, c); }
      const tri = (A, B, C) => { const P = d.p, N = d.n; const ax = P[B * 3] - P[A * 3], ay = P[B * 3 + 1] - P[A * 3 + 1], az = P[B * 3 + 2] - P[A * 3 + 2], bx = P[C * 3] - P[A * 3], by = P[C * 3 + 1] - P[A * 3 + 1], bz = P[C * 3 + 2] - P[A * 3 + 2]; const cx = ay * bz - az * by, cy = az * bx - ax * bz, cz = ax * by - ay * bx; const dt = cx * (N[A * 3] + N[B * 3] + N[C * 3]) + cy * (N[A * 3 + 1] + N[B * 3 + 1] + N[C * 3 + 1]) + cz * (N[A * 3 + 2] + N[B * 3 + 2] + N[C * 3 + 2]); if (dt >= 0) d.i.push(A, B, C); else d.i.push(A, C, B); };
      const quad = (A, B, C, D) => { tri(A, B, C); tri(B, D, C); };
      for (let a = 0; a < 3; a++) { const b1 = 1 << ((a + 1) % 3), b2 = 1 << ((a + 2) % 3), ba = 1 << a; for (const s0 of [0, ba]) quad(id[a * 8 + s0], id[a * 8 + s0 + b1], id[a * 8 + s0 + b2], id[a * 8 + s0 + b1 + b2]); }
      if (b > .0005) { for (let a = 0; a < 3; a++) { const A = (a + 1) % 3, B = (a + 2) % 3; for (let k = 0; k < 4; k++) { const base = (k & 1 ? 1 << A : 0) | (k & 2 ? 1 << B : 0), t = base | (1 << a); quad(id[A * 8 + base], id[A * 8 + t], id[B * 8 + base], id[B * 8 + t]); } } for (let k = 0; k < 8; k++) tri(id[k], id[8 + k], id[16 + k]); }
      return this;
    }
    // cylinder along local y (use rx/rz to lay down)
    cyl(mat, x, y, z, r, h, o = {}) {
      if (o.axis === 'x') o = Object.assign({ rz: Math.PI / 2 }, o); if (o.axis === 'z') o = Object.assign({ rx: Math.PI / 2 }, o);
      this.local(x, y, z, o); const d = this.buf(mat), c = o.c || [1, 1, 1], s = this.sizes[mat] || 1, N = o.seg || 16, r2 = o.r2 === undefined ? r : o.r2, sl = (r - r2) / h; const st = d.p.length / 3, circ = Math.max(1, Math.round(6.283 * r / s * 1)) * 1;
      for (let i = 0; i <= N; i++) { const a = i / N * Math.PI * 2, X = Math.cos(a), Z = Math.sin(a); this.vert(d, X * r, -h / 2, Z * r, X, sl, Z, i / N * circ, 0, c); this.vert(d, X * r2, h / 2, Z * r2, X, sl, Z, i / N * circ, h / s, c); }
      for (let i = 0; i < N; i++) { const a = st + i * 2; d.i.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      if (!o.open) for (const t of [1, -1]) { const R = t > 0 ? r2 : r; if (R < .001) continue; const cc = this.vert(d, 0, t * h / 2, 0, 0, t, 0, .5, .5, c), s1 = d.p.length / 3; for (let i = 0; i <= N; i++) { const a = i / N * Math.PI * 2; this.vert(d, Math.cos(a) * R, t * h / 2, Math.sin(a) * R, 0, t, 0, .5 + Math.cos(a) * R / s, .5 + Math.sin(a) * R / s, c); } for (let i = 0; i < N; i++) t > 0 ? d.i.push(cc, s1 + i + 1, s1 + i) : d.i.push(cc, s1 + i, s1 + i + 1); }
      return this;
    }
    torus(mat, x, y, z, R, r, o = {}) { this.local(x, y, z, o); const d = this.buf(mat), c = o.c || [1, 1, 1], N = o.seg || 20, K = 8, arc = o.arc || Math.PI * 2, st = d.p.length / 3; for (let i = 0; i <= N; i++) for (let j = 0; j <= K; j++) { const a = i / N * arc, b = j / K * 6.2832, X = Math.cos(a), Y = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b); this.vert(d, X * (R + r * cb), Y * (R + r * cb), r * sb, X * cb, Y * cb, sb, i / N * 4, j / K, c); } for (let i = 0; i < N; i++) for (let j = 0; j < K; j++) { const a = st + i * (K + 1) + j, b = a + K + 1; d.i.push(a, b, a + 1, b, b + 1, a + 1); } return this; }
    sphere(mat, x, y, z, r, o = {}) { this.local(x, y, z, o); const d = this.buf(mat), c = o.c || [1, 1, 1], N = o.seg || 16, K = N >> 1, st = d.p.length / 3, sy = o.sy || 1; for (let j = 0; j <= K; j++) for (let i = 0; i <= N; i++) { const a = i / N * 6.2832, b = j / K * Math.PI, X = Math.cos(a) * Math.sin(b), Y = Math.cos(b), Z = Math.sin(a) * Math.sin(b); this.vert(d, X * r, Y * r * sy, Z * r, X, Y / sy, Z, i / N * 2, j / K, c); } for (let j = 0; j < K; j++) for (let i = 0; i < N; i++) { const a = st + j * (N + 1) + i, b = a + N + 1; d.i.push(a, a + 1, b, a + 1, b + 1, b); } return this; }
    // quad facing local +z, explicit uv rect
    quad(mat, x, y, z, w, h, uv, o = {}) { this.local(x, y, z, o); const d = this.buf(mat), c = o.c || [1, 1, 1], [a, b, A, B] = uv || [0, 0, 1, 1]; const s = this.vert(d, -w / 2, -h / 2, 0, 0, 0, 1, a, b, c); this.vert(d, w / 2, -h / 2, 0, 0, 0, 1, A, b, c); this.vert(d, w / 2, h / 2, 0, 0, 0, 1, A, B, c); this.vert(d, -w / 2, h / 2, 0, 0, 0, 1, a, B, c); d.i.push(s, s + 1, s + 2, s, s + 2, s + 3); return this; }
    panel(key, x, y, z, w, h, o) { const p = SO.Tex.PANEL[key]; return this.quad('panel', x, y, z, w, h, [p[0] / 4, 1 - (p[1] + p[3]) / 4, (p[0] + p[2]) / 4, 1 - p[1] / 4], o); }
    decal(key, x, y, z, w, h, o) { const p = SO.Tex.DECAL[key]; return this.quad('decal', x, y, z, w, h, [p[0] / 4 + .002, 1 - (p[1] + 1) / 4 + .002, (p[0] + 1) / 4 - .002, 1 - p[1] / 4 - .002], o); }
    sign(i, x, y, z, w, h, o) { const cx = i % 2, cy = Math.floor(i / 2); return this.quad('sign', x, y, z, w, h, [cx / 2 + .008, 1 - (cy + 1) / 8 + .004, (cx + 1) / 2 - .008, 1 - cy / 8 - .004], o); }
    build(mats, group, o = {}) { for (const d of this.data.values()) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(d.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(d.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(d.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(d.c, 3)); g.setIndex(d.i); g.computeBoundingSphere(); const M = mats[d.mat]; if (!M) throw new Error('material ' + d.mat); const m = new THREE.Mesh(g, M); m.name = d.mat; const flat = M.transparent || M.isMeshBasicMaterial; m.castShadow = !flat && o.cast !== false; m.receiveShadow = !flat; if (M.transparent) m.renderOrder = d.mat === 'decal' ? 1 : 2; m.matrixAutoUpdate = !!o.dynamic; group.add(m); } return group; }
  }
  G.Builder = Builder;

  // ---- post processing -------------------------------------------------------
  G.Post = class {
    constructor(r) {
      this.r = r; this.scene = new THREE.Scene(); this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.q.frustumCulled = false; this.scene.add(this.q);
      const vs = 'varying vec2 vU; void main(){ vU = uv; gl_Position = vec4(position.xy, 0., 1.); }'; const mk = (u, fs) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: vs, fragmentShader: 'varying vec2 vU;\n' + fs, depthTest: false, depthWrite: false });
      this.down = mk({ t: { value: null }, px: { value: new THREE.Vector2() }, first: { value: 0 } }, `uniform sampler2D t; uniform vec2 px; uniform float first; vec3 s(vec2 o){ vec3 c = texture2D(t, vU + o*px).rgb; c = min(c, vec3(24.)); if(first>.5){ float l = max(c.r,max(c.g,c.b)); c *= smoothstep(.55, 1.6, l); c /= 1. + l*.12; } return c; } void main(){ vec3 c = s(vec2(0.))*4. + s(vec2(-1.,-1.)) + s(vec2(1.,-1.)) + s(vec2(-1.,1.)) + s(vec2(1.,1.)); gl_FragColor = vec4(c/8., 1.); }`);
      this.up = mk({ t: { value: null }, b: { value: null }, px: { value: new THREE.Vector2() } }, `uniform sampler2D t,b; uniform vec2 px; void main(){ vec3 c = vec3(0.); c += texture2D(t, vU+vec2(-2.,0.)*px).rgb + texture2D(t, vU+vec2(2.,0.)*px).rgb + texture2D(t, vU+vec2(0.,-2.)*px).rgb + texture2D(t, vU+vec2(0.,2.)*px).rgb; c += 2.*(texture2D(t, vU+vec2(-1.,1.)*px).rgb + texture2D(t, vU+vec2(1.,1.)*px).rgb + texture2D(t, vU+vec2(-1.,-1.)*px).rgb + texture2D(t, vU+vec2(1.,-1.)*px).rgb); gl_FragColor = vec4(c/12. + texture2D(b, vU).rgb, 1.); }`);
      const u = this.u = { t: { value: null }, b: { value: null }, time: { value: 0 }, res: { value: new THREE.Vector2(1, 1) }, exposure: { value: 1.25 }, near: { value: 0 }, hurt: { value: 0 }, fade: { value: 1 }, red: { value: 0 }, locker: { value: 0 }, stat: { value: 0 }, gamma: { value: 1 } };
      this.final = mk(u, `uniform sampler2D t,b; uniform float time,exposure,near,hurt,fade,red,locker,stat,gamma; uniform vec2 res;
        float h(vec2 p){ vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q, q.yzx+33.33); return fract((q.x+q.y)*q.z); }
        vec3 aces(vec3 x){ x *= .72; return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14), 0., 1.); }
        void main(){
          vec2 uv = vU, c = uv - .5; float asp = res.x/res.y; float r2 = dot(c*vec2(asp,1.), c*vec2(asp,1.));
          float ty = floor(time*24.); float tear = step(.995 - stat*.10, h(vec2(floor(uv.y*70.), ty))) * stat; uv.x += tear * (h(vec2(ty, floor(uv.y*70.)))-.5) * .09;
          uv += c * r2 * .035;
          float ca = .0011 + near*.0045 + hurt*.007 + stat*.004; vec2 o = c * (.35 + r2) * ca * 3.;
          vec3 col = vec3(texture2D(t, uv+o).r, texture2D(t, uv).g, texture2D(t, uv-o).b);
          vec3 bl = texture2D(b, uv).rgb; col += bl * .20; col *= exposure;
          col *= mix(1., .30, smoothstep(.10, .95, r2*(1.15+near*.5)));
          col = aces(col);
          float l = dot(col, vec3(.299,.587,.114)); col = mix(vec3(l), col, 1.08); col = mix(col, col*vec3(.93,1.0,1.03) + vec3(.0,.004,.006), .7);
          float pulse = .75 + .25*sin(time*6.5); float ed = smoothstep(.10, .62, r2); col = mix(col, vec3(.30,.008,.004)*(l*1.5+.22), ed*hurt*pulse); col = mix(col, col*vec3(1.1,.72,.68), red*.4);
          col = pow(max(col, 0.), vec3(1./2.2/gamma));
          float g = h(gl_FragCoord.xy + fract(time)*311.) - .5; col += g * (.050 + near*.035 + stat*.12) * (1.15 - l);
          if(locker > 0.){ float s = fract(uv.y*8. + .1); float slit = smoothstep(.20,.25,s)*(1.-smoothstep(.74,.79,s)); float win = step(.30, uv.y)*step(uv.y, .82)*smoothstep(.17,.20,uv.x)*(1.-smoothstep(.80,.83,uv.x)); vec3 metal = vec3(.012,.014,.014)*(1.+h(floor(gl_FragCoord.xy*.5))*.4); col = mix(col, mix(metal, col, slit*win), locker); }
          gl_FragColor = vec4(col * fade, 1.);
        }`);
    }
    size(w, h, samples) { if (this.rt) this.rt.dispose(); (this.m || []).forEach(x => x.dispose()); const o = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, colorSpace: THREE.LinearSRGBColorSpace }; this.rt = new THREE.WebGLRenderTarget(w, h, Object.assign({ samples }, o)); this.m = []; this.k = []; for (let i = 0; i < 6; i++) { w = Math.max(2, w >> 1); h = Math.max(2, h >> 1); this.m.push(new THREE.WebGLRenderTarget(w, h, Object.assign({ depthBuffer: false }, o))); this.k.push(new THREE.WebGLRenderTarget(w, h, Object.assign({ depthBuffer: false }, o))); } }
    pass(mat, rt) { this.q.material = mat; this.r.setRenderTarget(rt); this.r.render(this.scene, this.cam); }
    render(scene, cam) {
      const r = this.r; r.setRenderTarget(this.rt); r.clear(); r.render(scene, cam); let src = this.rt; const D = this.down.uniforms, P = this.up.uniforms;
      this.m.forEach((m, i) => { D.t.value = src.texture; D.px.value.set(1 / src.width, 1 / src.height); D.first.value = i === 0 ? 1 : 0; this.pass(this.down, m); src = m; });
      for (let i = this.m.length - 2; i >= 0; i--) { P.t.value = src.texture; P.b.value = this.m[i].texture; P.px.value.set(1 / src.width, 1 / src.height); this.pass(this.up, this.k[i]); src = this.k[i]; }
      this.u.t.value = this.rt.texture; this.u.b.value = src.texture; this.u.res.value.set(this.rt.width, this.rt.height); this.pass(this.final, null);
    }
  };
})();
