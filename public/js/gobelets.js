'use strict';
/* =====================================================================
   GOBELETS.JS — Just Mixed (#jm-screen) : trois gobelets d'argent repoussé sur une table de cabaret
   Le serveur tire le gobelet vide AU MOMENT DU CHOIX (2 chances sur 3). Le mélange est donc un spectacle :
   pour ne tromper personne, les perles se cachent pendant que la lumière est éteinte, et l'écran le dit.
   - GobScene : la scène. Décor rendu en 3D (img/jm/fond.webp), gobelets et perles en WebGL (vrai relief, vrais reflets,
     ombres calculées, flou de vitesse). Sans WebGL ou en mode léger : mêmes objets en images.
   - Positions 0, 1, 2 = gauche, milieu, droite. S.jmAt[position] = numéro du gobelet qui s'y trouve.
   ===================================================================== */
const GobScene = (() => {
  const IMG = '/img/jm/', V = (document.currentScript.src.split('?')[1] || '').replace(/^/, '?');
  const EL = 22 * Math.PI / 180, SE = Math.sin(EL), CE = Math.cos(EL), D = 10, ZC = .75, TY = .25, TX = .35, IW = 1400, IH = 1000, CAM = [0, -D * CE, ZC + D * SE]; // même caméra que l'image du décor
  const PX = [-1.5, 0, 1.5], LUM = [-1.75, -2.1, 8.6], RP = .235, ATTENTE = [[-.42, -1.72], [.42, -1.72]]; // places des gobelets, projecteur, rayon des perles, perles au repos
  // profil du gobelet retourné (rayon, hauteur) ; relief entre les points 6 et 12
  const PROF = [[.560, .012], [.592, 0], [.618, .022], [.618, .052], [.596, .076], [.574, .082], [.566, .10], [.557, .20], [.541, .40], [.523, .60], [.503, .80], [.481, 1.0], [.457, 1.18], [.452, 1.20], [.468, 1.215], [.474, 1.24], [.466, 1.262], [.448, 1.272], [.436, 1.285], [.418, 1.318], [.385, 1.340], [.345, 1.342], [.315, 1.325], [.295, 1.300], [.27, 1.288], [.0, 1.284]];
  const TETE = `precision highp float; precision highp int;
const vec3 CP = vec3(${CAM.map(v => v.toFixed(6))}), F = vec3(0., ${CE.toFixed(7)}, ${(-SE).toFixed(7)}), U = vec3(0., ${SE.toFixed(7)}, ${CE.toFixed(7)}), LP = vec3(${LUM});
`;
  const VSM = TETE + `layout(location=0) in vec3 a; layout(location=1) in vec3 n; layout(location=2) in vec3 t; layout(location=3) in vec3 q;
uniform mat3 M; uniform vec3 P; uniform float S; uniform vec4 uV; out vec3 vP, vN, vT, vQ;
void main() { vP = P + M * a * S; vN = M * n; vT = M * t; vQ = q; vec3 v = vP - CP; float x = v.x, y = dot(v, U), z = dot(v, F); vec2 h = .5 * z + .5 * vec2(x / ${TX}, -y / ${TY}); vec2 s = (h - uV.xy * z) / uV.zw; gl_Position = vec4(s.x * 2. - z, z - s.y * 2., (z - 8.) * .1 * z, z); }`;
  const COMMUN = TETE + `uniform vec3 C[3]; uniform mat3 R[3]; uniform vec4 B[2]; uniform float uJ, uF; uniform vec3 uC; uniform sampler2D T;
vec3 lin(vec3 c) { return c * c * (c * .3 + .7); }
vec2 image(vec3 p) { vec3 v = p - CP; float z = dot(v, F); return vec2(.5 + .5 * v.x / (z * ${TX}), .5 - .5 * dot(v, U) / (z * ${TY})); }
// lumière du projecteur qui arrive en p : on cherche où le rayon passe au plus près de l'axe de chaque gobelet
float jour(vec3 p, int sauf) {
  float v = 1.; vec3 l = LP - p; float dl = length(l); l /= dl;
  for (int i = 0; i < 3; i++) { if (i == sauf) continue; vec3 o = (p - C[i]) * R[i], d = l * R[i]; if (o.z > 1.33) continue; vec2 a = o.xy, b = d.xy / max(d.z, .05); float bb = max(dot(b, b), 1e-4), z0 = -dot(a, b) / bb; vec2 pr = a + b * z0; float h = length(pr), s = -h * .115 / sqrt(max(bb - .0132, .002)), z = clamp(z0 + s / sqrt(bb), max(-o.z, .0), 1.33 - o.z), g = .60 - .115 * (o.z + z) - length(a + b * z), w = .040 * z + .006; v *= 1. - smoothstep(-w, w, g); }
  for (int i = 0; i < 2; i++) { if (B[i].w < .01) continue; vec3 c = B[i].xyz - p; float t = dot(c, l); if (t < .02) continue; float g = B[i].w - length(c - l * t), w = .040 * t + .006; v *= 1. - smoothstep(-w, w, g); }
  return v;
}
float creux(vec3 p, int sauf) { // lumière de la salle cachée par les objets posés tout près
  float v = 1.; for (int i = 0; i < 3; i++) { if (i == sauf) continue; vec3 c = C[i]; float d = max(0., length(p.xy - c.xy) - .60); v *= 1. - .72 * exp(-d * 4.2) * exp(-max(0., c.z - p.z) * 2.4); }
  for (int i = 0; i < 2; i++) { if (B[i].w < .01) continue; float d = length(p.xy - B[i].xy) / B[i].w; v *= 1. - .75 * exp(-d * d * .9) * exp(-max(0., B[i].z - B[i].w - p.z) * 4.); } return v;
}
float foyer(vec3 p) { float d = length(p.xy - uC.xy); return mix(1., .10 + .90 * smoothstep(1.55, .55, d), uF); } // le projecteur se resserre sur le gobelet choisi
vec3 tapis(vec3 q, float lod) { return lin(textureLod(T, image(q), lod).rgb); }
`;
  const FSF = COMMUN + `uniform vec4 uV; in vec2 vU; out vec4 O;
void main() {
  vec2 uv = uV.xy + vU * uV.zw, n = vec2(uv.x * 2. - 1., 1. - uv.y * 2.); vec3 rd = F + vec3(n.x * ${TX}, 0., 0.) + U * n.y * ${TY}, c = lin(texture(T, uv).rgb), q = CP + rd * (-CP.z / rd.z);
  float r = length(q.xy - vec2(0., .55)); if (rd.z < 0. && r < 5.05) { float v = jour(q, -1), k = mix(.09, 1., v) * mix(.6, 1., creux(q, -1)); c *= mix(1., k, smoothstep(5.05, 4.8, r)) * mix(.045, 1., uJ) * foyer(q); } else c *= mix(.42, 1., uJ) * mix(1., .55, uF);
  O = vec4(pow(c, vec3(1. / 2.2)), 1.);
}`;
  const VSF = `precision highp float; layout(location=0) in vec2 a; out vec2 vU; void main() { vU = vec2(a.x * .5 + .5, .5 - a.y * .5); gl_Position = vec4(a, 0., 1.); }`;
  const FSG = COMMUN + `uniform sampler2D N, E; uniform int uK; uniform float uE; in vec3 vP, vN, vT, vQ; out vec4 O;
const float PI = 3.14159265;
vec3 salle(vec3 d, float lod) { vec3 c = textureLod(E, vec2(.5 + atan(d.x, d.y) / (2. * PI), .5 - asin(clamp(d.z, -1., 1.)) / PI), lod).rgb; return c * c / (1.06 - .92 * c) * 3.4 + vec3(.030, .020, .022); }
vec3 monde(vec3 p, vec3 d, float lod) {
  if (d.z < -.02) { float t = -p.z / d.z; vec3 q = p + d * t; if (length(q.xy - vec2(0., .55)) < 5.) return tapis(q, 1. + lod * .55 + log2(1. + t * 1.6)) * 1.15 * mix(.16, 1., jour(q, -1)) * mix(.05, 1., uJ) * foyer(q); }
  return salle(d, lod) * mix(.34, 1., uJ);
}
vec3 reflet(vec3 p, vec3 d, float lod) { // ce que voit le métal : la salle, la table, et les autres gobelets
  float best = 1e9; vec3 hp, hn;
  for (int i = 0; i < 3; i++) { if (i == uK) continue; vec3 o = (p - C[i]) * R[i], e = d * R[i]; float k = .115, r0 = .585, a = dot(e.xy, e.xy) - k * k * e.z * e.z, b = dot(o.xy, e.xy) + k * (r0 - k * o.z) * e.z, c = dot(o.xy, o.xy) - (r0 - k * o.z) * (r0 - k * o.z), h = b * b - a * c; if (h < 0.) continue; float t = (-b - sqrt(h)) / a, z = o.z + e.z * t; if (t < .01 || t > best || z < 0. || z > 1.33) continue; best = t; vec3 l = o + e * t; hp = p + d * t; hn = R[i] * normalize(vec3(l.xy / length(l.xy), k)); }
  if (best < 1e8) { vec3 r = reflect(d, hn); return monde(hp, r, lod + 2.) * vec3(.86, .82, .76) * .85 + vec3(.55, .46, .34) * uJ * foyer(hp) * pow(max(0., dot(hn, normalize(normalize(LP - hp) - d))), 28.); }
  for (int i = 0; i < 2; i++) { if (B[i].w < .01) continue; vec3 o = p - B[i].xyz; float b = dot(o, d), h = b * b - dot(o, o) + B[i].w * B[i].w; if (h < 0. || b > 0.) continue; vec3 q = o + d * (-b - sqrt(h)), n = normalize(q); return vec3(.42, .012, .012) * (.10 + uJ * max(0., dot(n, normalize(LP)))); }
  return monde(p, d, lod);
}
float ggx(float nh, float a) { float a2 = a * a, d = nh * nh * (a2 - 1.) + 1.; return a2 / (PI * d * d); }
void main() {
  vec3 V = normalize(vP - CP), n = normalize(vN); if (dot(n, V) > 0.) n = -n; vec3 L = normalize(LP - vP), c; float j = uJ * foyer(vP);
  if (uK == 3) { // perle de laque rouge
    float v = jour(vP + n * .01, -1), ao = .35 + .65 * smoothstep(-.9, .5, n.z), nl = max(0., dot(n, L)); vec3 r = reflect(V, n); float fr = .045 + .955 * pow(1. - max(0., -dot(n, V)), 5.);
    c = vec3(.50, .006, .012) * (nl * v * 1.55 * j + .10 * ao * mix(.5, 1., uJ)) + monde(vP, r, 1.5) * fr * 1.5 * ao + vec3(1., .88, .70) * v * j * ggx(max(0., dot(n, normalize(L - V))), .16) * .10; c += vec3(.5, .01, .01) * .14 * pow(1. - max(0., -dot(n, V)), 2.) * j;
  } else {
    float ao = 1.; vec3 t = normalize(vT), b = cross(n, t); float or_ = 0., rug = .20;
    if (vQ.z < .5) { vec3 m = texture(N, vec2(vQ.x, 1. - vQ.y), .6).rgb; vec2 g = (m.rg - .5) * 2.7; if (b.z < 0.) b = -b; n = normalize(n - t * g.x + b * g.y); ao = m.b; }
    else if (vQ.z > 2.5) rug = .16; else if (vQ.z < 1.5) { or_ = 1.; rug = .18; } else { or_ = 1.; rug = .34; ao = .25 + .35 * vQ.y; }
    float large = vQ.z > 2.5 ? .34 : .85; vec3 r = reflect(V, n); if (dot(r, normalize(vN) * -sign(dot(vN, V))) < 0.) r = reflect(r, -normalize(vN)); // un reflet ne traverse pas le métal
    vec3 f = mix(vec3(.95, .93, .90), vec3(1., .66, .26), or_), pat = mix(vec3(.30, .20, .13), vec3(.34, .16, .06), or_); float v = jour(vP + normalize(vN) * .02 * -sign(dot(vN, V)), uK), k = smoothstep(.12, .92, ao);
    c = reflet(vP + n * .004, r, 1.6 + rug * 3.) * mix(.42, 1., k); vec3 h = normalize(L - V); float nl = max(0., dot(n, L)), sp = ggx(max(0., dot(n, h)), .055 + rug * .32) * nl * .30 + ggx(max(0., dot(n, h)), .50) * nl * large; c += vec3(1., .86, .66) * min(sp, 5.) * v * j * mix(.25, 1., k) * 1.25;
    c *= mix(pat, f, k); c *= mix(1., .45, exp(-max(0., vP.z) * 9.) * .8);
  }
  c = max(vec3(0.), c * uE); c = (c * (2.51 * c + .03)) / (c * (2.43 * c + .59) + .14); O = vec4(pow(c, vec3(1. / 2.2)), 1.);
}`;
  // dernière passe : l'image, la fumée dans le faisceau, le vignettage
  const FSC = TETE + `uniform sampler2D I; uniform vec4 uV; uniform float uA, uT, uJ, uS; in vec2 vU; out vec4 O;
float ha(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float br(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(ha(i), ha(i + vec2(1., 0.)), f.x), mix(ha(i + vec2(0., 1.)), ha(i + 1.), f.x), f.y); }
void main() {
  if (uS < .5) { O = vec4(texture(I, vec2(vU.x, 1. - vU.y)).rgb, uA); return; }
  vec2 uv = uV.xy + vU * uV.zw, n = vec2(uv.x * 2. - 1., 1. - uv.y * 2.); vec3 d = normalize(F + vec3(n.x * ${TX}, 0., 0.) + U * n.y * ${TY}), a = normalize(vec3(0., .15, 0.) - LP), w = CP - LP;
  float b = dot(d, a), dw = dot(d, w), aw = dot(a, w), k = 1. - b * b, s = (aw - b * dw) / k, t = (b * aw - dw) / k; vec3 p = CP + d * t, q = LP + a * s; float r = max(.05, s * .39), e = length(p - q) / r, m = smoothstep(1.05, .15, e) * smoothstep(-.2, 1.2, p.z) * exp(-s * .16);
  vec2 z = vec2(p.x * .9 + uT * .06, p.z * 1.1 - uT * .10); float f = br(z) * .5 + br(z * 2.1 + 7. + uT * .05) * .3 + br(z * 4.3 + 3.) * .2; f = smoothstep(.25, .85, f);
  vec3 c = vec3(1., .80, .58) * m * (.10 + .55 * f) * uJ; float g = ha(gl_FragCoord.xy + fract(uT)) - .5; O = vec4(c + g * .014, 0.);
}`;
  const lerp = (a, b, k) => a + (b - a) * k, doux = k => k * k * (3 - 2 * k), borne = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), mord = k => 1 - Math.pow(1 - k, 3);

  function tour() { // gobelet : maille de révolution ; q = (tuile du décor, hauteur dans le décor, matière)
    const N = 96, ex = PROF, L = [0]; ex.forEach((p, i) => { if (i) L.push(L[i - 1] + Math.hypot(p[0] - ex[i - 1][0], p[1] - ex[i - 1][1])); }); const v = [], ind = []; let base = 0;
    const bande = (pts, mat, dedans) => { // pts = [r, z, nr, nz, vq]
      pts.forEach(([r, z, nr, nz, q]) => { for (let k = 0; k <= N; k++) { const a = k / N * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a), g = dedans ? -1 : 1; v.push(r * c, r * s, z, nr * c * g, nr * s * g, nz * g, -s, c, 0, k / N * 8, q, mat); } });
      for (let i = 0; i < pts.length - 1; i++) for (let k = 0; k < N; k++) { const a = base + i * (N + 1) + k, b = a + N + 1; ind.push(a, a + 1, b, a + 1, b + 1, b); } base += pts.length * (N + 1);
    };
    const pt = (a, b, sub, mat, qa, qb) => { const l = []; for (let i = a; i < b; i++) for (let j = 0; j < sub; j++) l.push([i, j / sub]); l.push([b, 0]); return l.map(([i, f]) => { const p = ex[i], n = ex[Math.min(ex.length - 1, i + 1)], at = m => { const x = ex[Math.max(0, m - 1)], y = ex[Math.min(ex.length - 1, m + 1)], dr = y[0] - x[0], dz = y[1] - x[1], h = Math.hypot(dr, dz) || 1; return [dz / h, -dr / h]; }, na = at(i), nb = at(Math.min(ex.length - 1, i + 1)), nr = lerp(na[0], nb[0], f), nz = lerp(na[1], nb[1], f), h = Math.hypot(nr, nz) || 1; return [lerp(p[0], n[0], f), lerp(p[1], n[1], f), nr / h, nz / h, qa === undefined ? .004 : (lerp(L[i], L[Math.min(L.length - 1, i + 1)], f) - L[6]) / (L[12] - L[6])]; }); };
    bande(pt(0, 6, 2, 1), 1); bande(pt(6, 12, 3, 0, 0, 1), 0); bande(pt(12, 25, 2, 0).map(p => (p[4] = 1.2, p)), 3);
    bande([[.558, .012], [.545, .06], [.52, .40], [.47, 1.10], [.40, 1.24], [0, 1.25]].map(([r, z]) => [r, z, .995, .1, 1 - z / 1.3]), 2, true); return { v: new Float32Array(v), i: new Uint16Array(ind) };
  }
  function boule() { const v = [], ind = [], A = 32, B = 20; for (let i = 0; i <= B; i++) for (let k = 0; k <= A; k++) { const t = i / B * Math.PI, a = k / A * 2 * Math.PI, x = Math.sin(t) * Math.cos(a), y = Math.sin(t) * Math.sin(a), z = Math.cos(t); v.push(x, y, z, x, y, z, 1, 0, 0, 0, 0, 0); } for (let i = 0; i < B; i++) for (let k = 0; k < A; k++) { const a = i * (A + 1) + k, b = a + A + 1; ind.push(a, b, a + 1, a + 1, b, b + 1); } return { v: new Float32Array(v), i: new Uint16Array(ind) }; }

  function monte(boite) {
    const cv = document.createElement('canvas'), fx = document.createElement('canvas'); cv.className = fx.className = 'jm-toile'; boite.prepend(fx, cv);
    let G = null, pr = {}, me = {}, tx = {}, cib = null, im = {}, vivant = false, raf = 0, W = 0, H = 0, vue = null, qual = 1, lent = 0, avant = 0, perdu = false, essai = false, dernier = 0, pistes = [];
    // état de la scène
    const E = { g: [0, 1, 2].map(i => ({ x: PX[i], y: 0, z: 0, ax: 0, ay: 0, r: i * .43 + .1 })), p: ATTENTE.map(([x, y]) => ({ x, y, z: RP, r: RP })), jour: 1, foyer: 0, cx: 0, cy: 0 };
    const deux = () => Kit.calme() || !G || perdu;
    function prepare() {
      if (essai) return; essai = true; G = MiniGL.cree(cv); if (!G) return;
      try {
        const gl = G.gl, A = [[0, 3, 0], [1, 3, 3], [2, 3, 6], [3, 3, 9]], t = tour(), b = boule(); pr.f = G.programme(VSF, FSF); pr.g = G.programme(VSM, FSG); pr.c = G.programme(VSF, FSC); me.g = G.maille(t.v, 12, t.i, A); me.b = G.maille(b.v, 12, b.i, A); me.q = G.maille(new Float32Array([-1, -1, 3, -1, -1, 3]), 2, null, [[0, 2, 0]]);
        tx.T = G.texture(im.fond); tx.N = G.texture(im.relief, { repete: 'x' }); tx.E = G.texture(im.salle, { repete: 'x' }); [tx.T, tx.N, tx.E].forEach((x, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, x); }); gl.activeTexture(gl.TEXTURE3);
        const an = gl.getExtension('EXT_texture_filter_anisotropic'); if (an) { gl.activeTexture(gl.TEXTURE1); gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, 4); gl.activeTexture(gl.TEXTURE3); }
      } catch (e) { console.warn('Just Mixed : images à la place du WebGL.', e); G = null; }
    }
    cv.addEventListener('webglcontextlost', e => { e.preventDefault(); perdu = true; montre(); }); cv.addEventListener('webglcontextrestored', () => { perdu = essai = false; cib = null; prepare(); montre(); go(); });
    function mesure() {
      const r = boite.getBoundingClientRect(); if (!r.width) return false; W = r.width; H = r.height; const e = Math.max(W / IW, H / IH, Math.min(W / (IW * .665), H / (IH * .77))), w = Math.min(1, W / (IW * e)), h = Math.min(1, H / (IH * e)); vue = { x: (1 - w) / 2, y: borne(.545 - h * .54, 0, 1 - h), w, h }; return true;
    }
    const projette = (x, y, z) => { const vx = x - CAM[0], vy = y - CAM[1], vz = z - CAM[2], zf = vy * CE - vz * SE, yu = vy * SE + vz * CE; return { x: (.5 + .5 * vx / (zf * TX) - vue.x) / vue.w * W, y: (.5 - .5 * yu / (zf * TY) - vue.y) / vue.h * H, k: D / zf }; };
    const mat = o => { const cz = Math.cos(o.r), sz = Math.sin(o.r), cx = Math.cos(o.ax), sx = Math.sin(o.ax), cy = Math.cos(o.ay), sy = Math.sin(o.ay); const r = (a, b) => { const m = []; for (let c = 0; c < 3; c++) for (let l = 0; l < 3; l++) m.push(a[l] * b[c * 3] + a[l + 3] * b[c * 3 + 1] + a[l + 6] * b[c * 3 + 2]); return m; }; const X = [1, 0, 0, 0, cx, sx, 0, -sx, cx], Y = [cy, 0, -sy, 0, 1, 0, sy, 0, cy], Z = [cz, sz, 0, -sz, cz, 0, 0, 0, 1], pen = r(X, Y); return [pen, r(pen, Z)]; };
    function scene() { // une image complète, à l'instant de E
      const gl = G.gl, C = [], R = [], B = [], ms = E.g.map(o => { const m = mat(o); C.push(o.x, o.y, o.z); R.push(...m[0]); return m[1]; }); E.p.forEach(p => B.push(p.x, p.y, p.z, p.r));
      const commun = p => { gl.useProgram(p.p); gl.uniform4f(p.u.uV, vue.x, vue.y, vue.w, vue.h); gl.uniform3fv(p.u.C, C); gl.uniformMatrix3fv(p.u.R, false, R); gl.uniform4fv(p.u.B, B); gl.uniform1f(p.u.uJ, E.jour); gl.uniform1f(p.u.uF, E.foyer); gl.uniform3f(p.u.uC, E.cx, E.cy, 0); gl.uniform1i(p.u.T, 0); };
      cib.debut(); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.clear(gl.DEPTH_BUFFER_BIT); commun(pr.f); me.q.trace(); gl.enable(gl.DEPTH_TEST); commun(pr.g); const u = pr.g.u; gl.uniform1i(u.N, 1); gl.uniform1i(u.E, 2); gl.uniform1f(u.uE, .98);
      E.g.forEach((o, i) => { gl.uniform1i(u.uK, i); gl.uniform3f(u.P, o.x, o.y, o.z); gl.uniform1f(u.S, 1); gl.uniformMatrix3fv(u.M, false, ms[i]); me.g.trace(); });
      gl.uniform1i(u.uK, 3); E.p.forEach(p => { if (p.r < .01) return; gl.uniform3f(u.P, p.x, p.y, p.z); gl.uniform1f(u.S, p.r); gl.uniformMatrix3fv(u.M, false, [1, 0, 0, 0, 1, 0, 0, 0, 1]); me.b.trace(); }); cib.fin();
    }
    function trace(t, dt) {
      if (!vue && !mesure()) return; if (deux()) return trace2(); const gl = G.gl, k = Math.min(2, Math.max(1, devicePixelRatio || 1)) * qual, w = Math.round(W * k), h = Math.round(H * k);
      if (!cib || cib.l !== w || cib.h !== h) { if (cib) cib.detruit(); cv.width = w; cv.height = h; cib = G.cible(w, h); gl.activeTexture(gl.TEXTURE3); }
      // flou de vitesse : plusieurs instants de la même image, mélangés
      let vit = 0; if (dt && pistes.length) { const a = E.g.map(o => [o.x, o.y, o.z]); joue(t - dt * .6); vit = Math.max(...E.g.map((o, i) => Math.hypot(o.x - a[i][0], o.y - a[i][1], o.z - a[i][2]))); joue(t); } const n = vit > .035 ? Math.min(qual < .75 ? 3 : 5, 2 + Math.floor(vit * 14)) : 1;
      const colle = (a, s) => { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, w, h); gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(s ? gl.ONE : gl.SRC_ALPHA, s ? gl.ONE : gl.ONE_MINUS_SRC_ALPHA); gl.useProgram(pr.c.p); gl.bindTexture(gl.TEXTURE_2D, cib.t); const u = pr.c.u; gl.uniform1i(u.I, 3); gl.uniform4f(u.uV, vue.x, vue.y, vue.w, vue.h); gl.uniform1f(u.uA, a); gl.uniform1f(u.uT, (t / 1000) % 600); gl.uniform1f(u.uJ, E.jour); gl.uniform1f(u.uS, s); me.q.trace(); };
      for (let i = 0; i < n; i++) { if (n > 1) joue(t - dt * .6 * i / n); scene(); colle(1 / (i + 1), 0); } if (n > 1) joue(t); colle(1, 1);
    }
    /* version en images (mode léger) */
    const S2 = { gx: 0, gy: 0 };
    function trace2() {
      if (!im.fond) return; const k = Math.min(2, devicePixelRatio || 1), w = Math.round(W * k), h = Math.round(H * k); if (fx.width !== w || fx.height !== h) { fx.width = w; fx.height = h; } const g = fx.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.imageSmoothingQuality = 'high';
      g.drawImage(im.fond, vue.x * im.fond.width, vue.y * im.fond.height, vue.w * im.fond.width, vue.h * im.fond.height, 0, 0, w, h); if (!im.seul) return; g.scale(k, k); const e = W / (vue.w * IW) * IW / im.seul.width; // im.seul : même cadrage que le décor ; gobelet au centre, perle à droite
      if (E.jour < .98) { g.fillStyle = `rgba(4,1,5,${.88 * (1 - E.jour)})`; g.fillRect(0, 0, W, H); }
      const L = [...E.g.map((o, i) => ({ y: o.y, o, i, g: 1 })), ...E.p.filter(p => p.r > .01).map(p => ({ y: p.y, o: p }))].sort((a, b) => b.y - a.y); const ref = projette(0, 0, 0), ombre = (x, y, r, a) => { const c = projette(x, y, 0), R0 = r * W / (vue.w * TX * 2 * D) * c.k; g.save(); g.translate(c.x, c.y); g.scale(1, .42); const d = g.createRadialGradient(0, 0, R0 * .3, 0, 0, R0 * 1.25); d.addColorStop(0, `rgba(0,0,0,${a})`); d.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = d; g.fillRect(-R0 * 2, -R0 * 2, R0 * 4, R0 * 4); g.restore(); };
      L.forEach(({ o, g: gob }) => ombre(o.x + (gob ? .16 + o.z * .2 : .06), o.y + (gob ? .22 + o.z * .22 : .08), gob ? .66 : .27, gob ? .85 - o.z * .3 : .8));
      const iw = im.seul.width, ih = im.seul.height; g.globalAlpha = lerp(.12, 1, E.jour);
      L.forEach(({ o, g: gob }) => { const [sx, sy, sw, sh, ax, ay] = gob ? [.36, .16, .28, .52, .5, S2.gy] : [.60, .40, .18, .24, S2.px, S2.py], c = projette(o.x, o.y, gob ? o.z : o.z - o.r), z = e * c.k / (gob ? 1 : S2.pk); g.save(); g.translate(c.x, c.y); if (gob) g.rotate(o.ay); g.drawImage(im.seul, sx * iw, sy * ih, sw * iw, sh * ih, (sx - ax) * iw * z, (sy - ay) * ih * z, sw * iw * z, sh * ih * z); g.restore(); });
    }
    { const f = (x, y, z) => { const vy = y - CAM[1], vz = z - CAM[2], zf = vy * CE - vz * SE; return [.5 + .5 * x / (zf * TX), .5 - .5 * (vy * SE + vz * CE) / (zf * TY), D / zf]; }; S2.gy = f(0, 0, 0)[1]; [S2.px, S2.py, S2.pk] = f(1.35, 0, 0); }
    /* ----- animations : fonctions du temps, pour pouvoir calculer aussi l'instant d'avant (flou) ----- */
    const joue = t => { for (const p of pistes) if (t >= p.t0) p.f(borne((t - p.t0) / p.d)); };
    const piste = (ms, f, delai = 0) => new Promise(ok => { const t0 = performance.now() + delai; if (!vivant || document.hidden || ms <= 1) { setTimeout(() => { f(1); if (vivant) go(); ok(); }, document.hidden ? ms + delai : delai); return; } pistes.push({ t0, d: ms, f, ok }); go(); });
    function image(t) {
      raf = 0; if (!vivant) return; const dt = Math.min(34, avant ? t - avant : 16); avant = t; joue(t); trace(t, dt); const finies = pistes.filter(p => t >= p.t0 + p.d); if (finies.length) { pistes = pistes.filter(p => !finies.includes(p)); finies.forEach(p => { p.f(1); p.ok(); }); }
      if (pistes.length && !deux()) { if (dt > 26) { if (++lent > 6 && qual > .62) { qual *= .85; lent = 0; } } else if (lent) lent -= .5; }
      if (pistes.length) raf = requestAnimationFrame(image); else if (!deux() && !document.hidden) dernier = setTimeout(() => { if (!raf && vivant) raf = requestAnimationFrame(image); }, 60); else avant = 0; // au repos : la fumée seule, 16 images par seconde
    }
    const go = () => { clearTimeout(dernier); if (!raf && vivant) raf = requestAnimationFrame(image); };
    function montre() { const l = deux(); cv.style.display = l ? 'none' : ''; fx.style.display = l ? '' : 'none'; if (l && !im.seul) MiniGL.image(IMG + 'seul.webp' + V).then(i => { im.seul = i; go(); }).catch(() => {}); }
    const pret = Promise.all(['fond', 'relief', 'salle'].map(n => MiniGL.image(IMG + n + '.webp' + V).then(i => { im[n] = i; })));
    document.addEventListener('visibilitychange', () => { if (document.hidden) { const l = pistes; pistes = []; l.forEach(p => { p.f(1); p.ok(); }); } else if (vivant) go(); });
    new ResizeObserver(() => { if (vivant && mesure()) go(); }).observe(boite);
    return {
      E, PX, RP, ATTENTE, piste, go, projette, pret, deux, calme: () => Kit.calme(),
      ouvre() { vivant = true; mesure(); pret.then(() => { if (!Kit.calme()) prepare(); montre(); boite.classList.add('pret'); if (vivant) { mesure(); go(); } }).catch(() => boite.classList.add('secours')); },
      ferme() { vivant = false; cancelAnimationFrame(raf); clearTimeout(dernier); raf = 0; avant = 0; const l = pistes; pistes = []; l.forEach(p => { p.f(1); p.ok(); }); if (cib && !perdu) cib.detruit(); cib = null; },
      bascule() { if (!Kit.calme() && im.fond) prepare(); montre(); go(); }, get vue() { return vue; }, _qual: () => qual
    };
  }
  return { monte, lerp, doux, mord };
})();

/* ---------- Le jeu ---------- */
const GB = { mise: null, scene: null, part: 0, vol: false, solde: null, presse: false, leve: false, t: 0, hist: [] };
const JM_GAIN = GAMES.JM_MULT; // 1,478 : même valeur que le serveur (shared-constants.js)
const jmSon = (n, o) => S.view === 'jm' ? Sons.joue(n, o) : null, jmPan = i => (i - 1) * .55;
const jmDit = (t, s = '', c = '') => { const e = $('jmStatus'); e.className = 'jm-dit ' + c; e.innerHTML = `<b>${t}</b>${s ? `<small>${s}</small>` : ''}`; };
function jmPeint() { // bouton principal et zones à toucher, d'après la phase
  if (!GB.scene) return; const p = S.jmPhase, m = GB.mise.valeur(), b = $('jmStartBtn'), repos = p === 'idle', choix = p === 'pick';
  $('jmScene').dataset.phase = p; GB.mise.actif(repos); $('jmChoix').querySelectorAll('button').forEach(x => { x.disabled = !choix; });
  b.disabled = !repos && p !== 'anim' || (p === 'anim' && GB.presse); b.classList.toggle('attend', !repos);
  setH(b, repos ? `<span>${GB.hist.length ? 'Rejouer' : 'Jouer'}</span><small>${m ? `${fmtN(m)} pour toucher ${fmtN(Math.floor(m * JM_GAIN))}` : 'Choisis ta mise'} ${Kit.icone('jeton', 15)}</small>`
    : p === 'anim' && !GB.presse ? '<span>Passer le mélange</span><small>Choisir tout de suite</small>' : choix ? '<span>Touche un gobelet</span><small>Deux sur trois cachent une perle</small>' : '<span>Suspense</span><small>Le gobelet se lève</small>');
}
function jmPlaces() { // les trois zones à toucher suivent les gobelets à l'écran
  const s = GB.scene; if (!s || !s.vue) return; [...$('jmChoix').children].forEach((b, i) => { const a = s.projette(s.PX[i], 0, 0), h = s.projette(s.PX[i], 0, 1.35), l = s.projette(s.PX[i] + .68, 0, .3); b.style.cssText = `left:${a.x - (l.x - a.x)}px;width:${2 * (l.x - a.x)}px;top:${h.y - 14}px;height:${a.y - h.y + 44}px`; });
}
function buildJm() { // appelé par app.js à la première ouverture
  if (GB.scene) return; S.jmCups = [0, 1, 2]; S.jmAt = [0, 1, 2]; S.jmPhase = S.jmPhase || 'idle';
  GB.mise = Kit.mise($('jmMise'), { id: 'jmBetAmount', defaut: 50, onChange: () => jmPeint() }); GB.scene = GobScene.monte($('jmScene'));
  const c = $('jmChoix'); c.innerHTML = ['de gauche', 'du milieu', 'de droite'].map(n => `<button type="button" data-son="" disabled aria-label="Gobelet ${n}"></button>`).join('');
  [...c.children].forEach((b, i) => { b.onclick = () => jmPick(S.jmAt[i]); const sur = v => () => { if (S.jmPhase !== 'pick' || GB.scene.deux()) return; const g = GB.scene.E.g[S.jmAt[i]], z0 = g.z; GB.scene.piste(160, k => { if (S.jmPhase === 'pick') g.z = GobScene.lerp(z0, v, GobScene.mord(k)); }); }; b.addEventListener('pointerenter', sur(.07)); b.addEventListener('pointerleave', sur(0)); });
  const suite = window.soldeVers; if (suite) window.soldeVers = v => { if (GB.vol && S.view === 'jm') GB.solde = v; else suite(v); }; // le solde ne bouge à l'écran qu'une fois le gobelet levé
  new ResizeObserver(() => jmPlaces()).observe($('jmScene'));
  Bus.sur('vue', v => { if (v === 'jm') jmOuvre(); else { GB.scene.ferme(); jmSolde(); } }); Bus.sur('leger', () => { if (S.view === 'jm') GB.scene.bascule(); }); Bus.sur('room', () => jmReprise());
  $('jmScene').dataset.phase = 'idle'; jmDit('Deux perles, trois gobelets', 'Touche Jouer : elles se cachent dans le noir', 'accueil'); jmPeint();
}
function jmOuvre() { GB.scene.ouvre(); GB.scene.pret.then(jmPlaces).catch(() => {}); jmPlaces(); jmReprise(); jmPeint(); }
const jmSolde = () => { GB.vol = false; if (GB.solde !== null) { const v = GB.solde; GB.solde = null; if (window.soldeVers) soldeVers(v); } };
function jmPose() { // gobelets baissés sur la table, perles cachées
  const E = GB.scene.E; E.g.forEach(g => { g.z = g.ax = g.ay = 0; g.y = 0; }); S.jmAt.forEach((id, i) => { E.g[id].x = GB.scene.PX[i]; }); E.p.forEach(p => { p.r = 0; }); E.foyer = 0; E.jour = 1; GB.leve = false;
}
function jmReprise() { // une mise est restée en attente (page rechargée) : on reprend au moment du choix
  const m = Jeux.moi(); if (S.view !== 'jm' || S.jmPhase !== 'idle' || !m || !m.jm || !m.jm.active) return; jmPose(); GB.scene.go(); S.jmPhase = 'pick'; jmDit('Choisis un gobelet', `Ta mise de ${fmtN(m.jm.bet)} t'attendait`); jmPeint(); jmPlaces();
}

function startJm() {
  if (S.jmPhase === 'anim') { GB.presse = true; return jmPeint(); } if (S.jmPhase !== 'idle') return;
  const amount = GB.mise.valeur(); if (!amount) return czToast('Entre une mise valide.'); if (amount > S.balance) { Sons.joue('refus', { v: .6 }); return czToast('Pas assez de jetons.'); }
  Sons.joue('jeton_pose'); S.jmPhase = 'starting'; jmPeint(); socket.emit('jm-start', { roomCode: S.code, amount });
  clearTimeout(GB.t); GB.t = setTimeout(() => { if (S.jmPhase === 'starting') { S.jmPhase = 'idle'; jmReprise(); jmPeint(); } }, 3000);
}
socket.on('error-message', () => { if (GB.scene && S.jmPhase === 'idle') jmPeint(); }); // app.js vient de libérer la phase
socket.on('jm-started', async () => {
  if (!GB.scene) return; const part = ++GB.part, s = GB.scene, E = s.E, { lerp, doux } = GobScene, ici = () => part === GB.part, calme = s.calme(); clearTimeout(GB.t);
  S.jmPhase = 'anim'; GB.presse = false; jmPeint(); $('jmStatus').className = 'jm-dit parti';
  // 1) le projecteur s'éteint : les perles se cachent dans le noir, les gobelets se posent
  jmSon('bascule', { v: .8, vitesse: .7 }); await s.piste(calme ? 120 : 260, k => { E.jour = 1 - k; }); if (!ici()) return;
  jmSon('gobelet_souleve', { v: .5 }); jmSon('bille_pose', { v: .55, delai: .16, pan: -.3 }); jmSon('bille_pose', { v: .5, delai: .33, pan: .35 }); jmSon('gobelet_pose', { v: .8, delai: .52 });
  const z0 = E.g.map(g => [g.z, g.ax, g.ay, g.y, g.x]), but = E.g.map((g, i) => s.PX[S.jmAt.indexOf(i)]); await s.piste(calme ? 200 : 620, k => { const e = doux(k); E.g.forEach((g, i) => { g.z = lerp(z0[i][0], 0, e); g.ax = lerp(z0[i][1], 0, e); g.ay = lerp(z0[i][2], 0, e); g.y = lerp(z0[i][3], 0, e); g.x = lerp(z0[i][4], but[i], e); }); if (k > .5) E.p.forEach(p => { p.r = 0; }); }); if (!ici()) return;
  jmPose(); E.jour = 0; jmDit('Les perles sont cachées', 'Dans le noir, pour tout le monde'); jmSon('bascule', { v: .8, vitesse: .85 }); await s.piste(calme ? 160 : 380, k => { E.jour = k; }); if (!ici()) return;
  // 2) le mélange : deux gobelets tournent l'un autour de l'autre, de plus en plus vite
  if (!s.deux()) {
    const n = 12; let avant = -1; await s.piste(260, () => {});
    for (let e = 0; e < n && !GB.presse && ici() && S.view === 'jm'; e++) {
      let c; do c = Math.floor(Math.random() * 3); while (c === avant); avant = c; const [i, j] = [[0, 1], [1, 2], [0, 2]][c], sens = Math.random() < .5 ? 1 : -1, A = E.g[S.jmAt[i]], B = E.g[S.jmAt[j]], ms = 430 - 215 * e / (n - 1), xm = (s.PX[i] + s.PX[j]) / 2, rx = (s.PX[j] - s.PX[i]) / 2, ry = c === 2 ? 1.30 : .72, ra = A.r, rb = B.r;
      jmSon('gobelet_glisse', { v: .55 + .25 * e / n, vitesse: .95 + .35 * e / n, pan: xm * .4 });
      await s.piste(ms, k => { const a = Math.PI * (k * .35 + doux(k) * .65), co = Math.cos(a), si = Math.sin(a) * sens; A.x = xm - rx * co; A.y = -ry * si; B.x = xm + rx * co; B.y = ry * si; A.r = ra + a * .8 * sens; B.r = rb + a * .8 * sens; });
      [S.jmAt[i], S.jmAt[j]] = [S.jmAt[j], S.jmAt[i]];
    }
  }
  if (!ici()) return; jmPose(); s.go(); S.jmPhase = 'pick'; jmPlaces(); jmDit('Choisis un gobelet', 'Deux sur trois cachent une perle'); jmPeint(); jmSon('gobelet_pose', { v: .35 });
});

function jmPick(id) { // id = numéro du gobelet ; le serveur reçoit sa place (0, 1, 2)
  if (S.jmPhase !== 'pick') return; const s = GB.scene, E = s.E, g = E.g[id], part = GB.part; S.jmPhase = 'wait'; S.jmPick = id; GB.vol = true; GB.t0 = performance.now(); E.cx = g.x; E.cy = 0; jmPeint(); $('jmStatus').className = 'jm-dit parti';
  jmSon('gobelet_glisse', { v: .4, vitesse: 1.4 }); if (!s.deux()) GB.tambour = jmSon('roulement_tambour', { v: .35 }); const f0 = E.foyer, z0 = g.z;
  s.piste(320, k => { E.foyer = GobScene.lerp(f0, 1, GobScene.doux(k)); g.z = GobScene.lerp(z0, 0, k); }); if (!s.deux()) s.piste(760, k => { g.ay = Math.sin(k * 62) * .014 * k; g.ax = Math.sin(k * 49) * .010 * k; }, 120);
  socket.emit('jm-pick', { roomCode: S.code, cup: S.jmAt.indexOf(id) });
  clearTimeout(GB.t); GB.t = setTimeout(() => { if (S.jmPhase === 'wait' && part === GB.part) { S.jmPhase = 'idle'; E.foyer = 0; jmSolde(); jmReprise(); jmPeint(); s.go(); } }, 5000); // coupure réseau : on ne reste jamais bloqué
}
socket.on('jm-result', async d => {
  const moi = Jeux.moi(); if (moi && moi.jm) moi.jm.active = false; if (!GB.scene || S.jmPhase !== 'wait') return jmSolde(); S.jmPhase = 'reveal'; clearTimeout(GB.t); jmPeint();
  const s = GB.scene, E = s.E, part = GB.part, ici = () => part === GB.part, { lerp, doux, mord } = GobScene, deux = s.deux(), attente = Math.max(0, (deux ? 220 : 900) - (performance.now() - GB.t0)); await s.piste(attente, () => {}); if (!ici()) return jmSolde();
  [0, 1, 2].filter(i => i !== d.empty).forEach((i, n) => { Object.assign(E.p[n], { x: s.PX[i], y: 0, z: s.RP, r: s.RP }); });
  const haut = (g, ms, z, dl = 0) => { const x0 = g.x, a0 = g.ax, b0 = g.ay; return s.piste(ms, k => { const e = k < .5 ? doux(k) : lerp(doux(k), mord(k), (k - .5) * 2); g.z = z * e; g.y = .62 * e * e; g.x = x0 + .20 * e * e; g.ax = lerp(a0, -.16, e); g.ay = lerp(b0, .13, e); }, dl); };
  if (GB.tambour) { GB.tambour.stop(260); GB.tambour = null; } const G = E.g[S.jmPick], monte = haut(G, deux ? 1 : 760, 1.02); jmSon('gobelet_souleve', { pan: jmPan(d.cup) }); GB.leve = true;
  await s.piste(deux ? 60 : 380, () => {}); if (!ici()) return jmSolde();
  GB.hist.unshift(d.win); GB.hist.length = Math.min(GB.hist.length, 10); jmSerie(); const g = GB.mise.valeur();
  if (d.win) { jmDit(`+${fmtN(Math.max(0, d.winnings - (GB.pari || g)))} ${Kit.icone('jeton', 24)}`, 'La perle était dessous', 'gagne'); jmSon('gain_petit'); if (S.view === 'jm') Kit.pieces($('jmStatus'), null, 9); } else { jmDit('Gobelet vide', `${fmtN(GB.pari || g)} jetons perdus`, 'perdu'); jmSon('perte'); }
  jmSolde(); await monte; await s.piste(deux ? 60 : 200, () => {}); if (!ici()) return;
  const autres = E.g.filter(x => x !== G); jmSon('gobelet_souleve', { v: .5 }); s.piste(400, k => { E.foyer = 1 - k; }); await Promise.all(autres.map((x, i) => haut(x, deux ? 1 : 520, 1.02, i * 70))); if (!ici()) return;
  await s.piste(140, () => {}); S.jmPhase = 'idle'; jmPeint(); jmReprise();
});
socket.on('jm-started', d => { GB.pari = d && d.bet; });
socket.on('game-session-ended', () => { GB.part++; S.jmPhase = 'idle'; if (GB.scene) { jmSolde(); jmPeint(); } });
const jmSerie = () => setH($('jmSerie'), GB.hist.map((g, i) => `<i class="${g ? 'oui' : 'non'}${i ? '' : ' neuf'}" title="${g ? 'Gagné' : 'Perdu'}"></i>`).join(''));
