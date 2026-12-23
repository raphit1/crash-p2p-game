'use strict';
/* =====================================================================
   ARC.JS — Arrows X (#ar-screen) : le tir à l'arc, dans une galerie d'armes à l'aube
   Tables, probabilités et tirage : shared-constants.js et server.js (inchangés). La cible est honnête : la surface d'un anneau
   est proportionnelle à sa vraie probabilité, et la flèche se plante au hasard DANS l'anneau tiré par le serveur.
   - ArcScene : la scène. La galerie est rendue en 3D (img/ar/salle-*.webp) puis projetée sur ses murs : la caméra peut
     avancer dedans. Cible, flèches, faisceaux de lumière, poussière et ruban de vent sont calculés en direct (WebGL 2).
     Sans WebGL ou en mode léger : les mêmes images, sans vol de caméra.
   Repère : X = droite, Y = vers la cible (la cible est en y = 0), Z = haut, en mètres.
   ===================================================================== */
const AR_MODES = GAMES.AR_MODES, arHit = GAMES.arHit;
const AR_CADRE = { easy: { y: -6.5, vent: .25, dit: 'À 6 mètres, air calme' }, medium: { y: -10, vent: .8, dit: 'À 10 mètres, petite brise' }, hard: { y: -15, vent: 1.7, dit: 'À 15 mètres, vent de travers' } };
// Rayon extérieur de chaque anneau (0 à 1), du bord vers le centre : racine de la part de probabilité restante
const AR_RAYONS = {}; Object.keys(AR_MODES).forEach(m => { const l = AR_MODES[m].rows, tot = l.reduce((a, r) => a + r[1], 0); let acc = 0; const o = []; for (let i = l.length - 1; i >= 0; i--) { acc += l[i][1]; o[i] = Math.sqrt(acc / tot); } AR_RAYONS[m] = o; });

const ArcScene = (() => {
  const IMG = '/img/ar/', V = (document.currentScript.src.split('?')[1] || '').replace(/^/, '?'), RF = .56, ZC = 1.35, YF = -.087, LF = .98; // rayon de la face, hauteur du centre, plan de la face, longueur d'une flèche
  const SO = (() => { const v = [.72, .60, -.385], h = Math.hypot(...v); return v.map(x => x / h); })(); // direction du soleil : la même que dans les images
  const PLANS = { a: [-15, 42], b: [-10, 42], c: [-6.5, 44], d: [-3, 66] }, PLAN = { easy: 'c', medium: 'b', hard: 'a' };
  const lerp = (a, b, k) => a + (b - a) * k, doux = k => k * k * (3 - 2 * k), borne = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), mord = k => 1 - Math.pow(1 - k, 3), al = (a, b) => a + Math.random() * (b - a), mele = (a, b, k) => a.map((v, i) => lerp(v, b[i], k)), rampe = (a, b, x) => doux(borne((x - a) / (b - a)));
  const TETE = `precision highp float; precision highp int;
const vec3 S = vec3(${SO.map(v => v.toFixed(6))}); uniform mat4 uM; uniform vec3 uE; uniform float uT, uW;
vec3 lin(vec3 c) { return c * c * (c * .3 + .7); }
float ha(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
float br(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(mix(ha(i), ha(i + vec3(1,0,0)), f.x), mix(ha(i + vec3(0,1,0)), ha(i + vec3(1,1,0)), f.x), f.y), mix(mix(ha(i + vec3(0,0,1)), ha(i + vec3(1,0,1)), f.x), mix(ha(i + vec3(0,1,1)), ha(i + 1.), f.x), f.y), f.z); }
float arche(vec3 p) { // le soleil passe-t-il par une arcade pour arriver en p ?
  vec3 q = p - S * ((p.x + 2.6) / S.x); float u = abs(fract((2.65 - q.y) / 3.3) - .5) * 3.3, h = 2.02 + 1.475 * sqrt(max(0., 1. - u * u / 1.5625)); return smoothstep(1.32, 1.16, u) * smoothstep(h + .10, h - .12, q.z) * smoothstep(.10, .30, q.z);
}
`;
  const TETEF = TETE + `vec3 air(vec3 c, vec3 p) { // brume et faisceaux entre l'œil et p
  float d = length(p - uE), g = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233)) + uT * 5.3) * 43758.5453), s = 0.; for (int i = 0; i < 14; i++) { vec3 q = mix(uE, p, (float(i) + g) / 14.); s += arche(q) * (.30 + 1.15 * br(q * 1.5 + vec3(-uT * (.10 + uW * .35), 0., -uT * .05))); }
  s *= min(d, 15.) / 14.; return c * exp(-d * .012) + vec3(.62, .40, .22) * (1. - exp(-d * .010)) * .22 + vec3(1., .66, .36) * s * .016;
}
`;
  const FIN = `c = max(c, vec3(0.)); c = c / (1. + max(vec3(0.), c - .75) * .8); `;
  const VSS = TETE + `layout(location=0) in vec3 a; out vec3 vP; void main() { vP = a; gl_Position = uM * vec4(a, 1.); }`;
  const FSS = TETEF + `uniform sampler2D A, B; uniform vec2 uA, uB; uniform float uX, uF; in vec3 vP; out vec4 O;
vec2 pl(vec2 c, out float ok) { float z = vP.y - c.x; vec2 q = vec2(vP.x, 1.55 - vP.z) / (max(z, .05) * c.y); ok = smoothstep(.15, .8, z) * smoothstep(1., .90, max(abs(q.x), abs(q.y))); return .5 + .5 * clamp(q, -1., 1.); }
void main() { float k, m; vec2 a = pl(uA, k), b = pl(uB, m); vec3 c = lin(texture(A, a, uF + (1. - k) * 5.5).rgb) * mix(.30, 1., k), e = lin(texture(B, b, uF).rgb); c = mix(c, e, m * uX); c = air(c, vP); ${FIN} O = vec4(pow(c, vec3(1. / 2.2)), 1.); }`;
  // la cible : la face, puis des tranches de plus en plus sombres pour l'épaisseur de la paille
  const VSC = TETE + `layout(location=0) in vec2 a; uniform float uY, uB; uniform vec2 uQ; out vec2 vU; out vec3 vP; void main() { vU = vec2(a.x, -a.y) * .5 + .5; float z = a.y * uQ.x + uQ.y; vec3 p = vec3(a.x * uQ.x, ${YF} + uY + z * sin(uB), z); vP = p; gl_Position = uM * vec4(p, 1.); }`;
  const FSC = TETEF + `uniform sampler2D C; uniform float uY, uG; uniform vec2 uR; uniform int uN; uniform vec4 uO[24]; in vec2 vU; in vec3 vP; out vec4 O;
void main() {
  vec4 t = texture(C, vU); if (t.a < .08) discard; vec3 c = lin(t.rgb); vec2 q = (vU - .5) * vec2(1.52, -1.52); float r = length(q) / ${RF}, lu = 1.;
  if (uY > .18) c *= 1.; else if (uY < .001) {
    for (int i = 0; i < uN; i++) { vec2 d = q - uO[i].xy, l = uO[i].zw; float h = clamp(dot(d, l) / dot(l, l), 0., 1.), w = .0075 + h * .012 + smoothstep(.74, .80, h) * .020 * smoothstep(1.02, .93, h), o = smoothstep(w, w * .35, length(d - l * h)); lu *= 1. - o * .80 * (1. - h * .45); float tr = length(d); lu *= 1. - .85 * smoothstep(.013, .006, tr); }
    c *= lu; if (uG > .001) { float e = smoothstep(uR.x - .006, uR.x + .004, r) * smoothstep(uR.y + .006, uR.y - .004, r), b = exp(-pow(min(abs(r - uR.x), abs(r - uR.y)) / .012, 2.)); if (r > 1.) e = 0.; c = c * (1. - uG * .30 * (1. - e)) + vec3(1., .62, .24) * uG * (e * (.10 + 1.0 * c) + b * .55 * step(r, 1.02)); }
  } else c *= vec3(.62, .52, .42) * (1. - uY * 4.);
  c = air(c, vP); ${FIN} O = vec4(pow(c, vec3(1. / 2.2)), smoothstep(.10, .70, t.a));
}`;
  // une flèche : a = (distance à la pointe, écart, écart), matière en w
  const VSF = TETE + `layout(location=0) in vec4 a; layout(location=1) in vec3 n; uniform vec3 uP; uniform mat3 uD; uniform vec2 uV; out vec3 vP, vN; out vec4 vA; void main() { float h = a.x / ${LF}; vec3 p = uP + uD * vec3(-a.x, a.y + uV.x * h * h, a.z + uV.y * h * h); vP = p; vN = uD * n; vA = a; gl_Position = uM * vec4(p, 1.); }`;
  const FSF = TETEF + `in vec3 vP, vN; in vec4 vA; out vec4 O;
void main() {
  vec3 n = normalize(vN), v = normalize(uE - vP); float so = arche(vP), nl; vec3 c; if (dot(n, v) < 0.) n = -n;
  if (vA.w < .5) { float g = br(vec3(vA.x * 9., vA.yz * 900.)); c = mix(vec3(.30, .17, .075), vec3(.62, .40, .20), g); if (vA.x > .72 && fract(vA.x * 14.) > .5 && vA.x < .78) c = vec3(.30, .015, .012); }
  else if (vA.w < 1.5) c = vec3(.030, .020, .014); else if (vA.w < 2.5) c = vec3(.34, .35, .37);
  else { float s = br(vec3((vA.x + length(vA.yz) * 1.1) * 420., length(vA.yz) * 30., vA.w)), r = length(vA.yz); c = (vA.w < 3.5 ? vec3(.46, .42, .35) : vec3(.26, .012, .011)) * (.45 + .75 * s); c *= .75 + .35 * smoothstep(.008, .03, r); }
  nl = max(0., dot(n, -S)); if (vA.w > 2.5) nl = .35 + .55 * abs(dot(n, S)); vec3 h = normalize(v - S); c = c * (vec3(.20, .22, .27) + vec3(3.1, 2.0, 1.12) * nl * so) + vec3(1., .72, .42) * so * pow(max(0., dot(n, h)), 40.) * (vA.w < 2.5 ? .55 : .05); c = air(c, vP); ${FIN} O = vec4(pow(c, vec3(1. / 2.2)), 1.);
}`;
  // petites choses : brins de paille, poussière, ruban
  const VSP = TETE + `layout(location=0) in vec3 a; layout(location=1) in vec2 u; layout(location=2) in vec4 c; out vec2 vU; out vec4 vC; void main() { vU = u; vC = c; gl_Position = uM * vec4(a, 1.); }`;
  const FSP = `precision highp float; in vec2 vU; in vec4 vC; out vec4 O; void main() { float a = vC.a * (dot(vU, vU) > 0. ? smoothstep(1., .1, length(vU)) : 1.); O = vec4(pow(vC.rgb, vec3(1. / 2.2)) * a, a); }`;
  // dernière passe : traînée de vitesse vers le point de fuite, vignettage, grain ; puis l'arc par-dessus
  const VSQ = `precision highp float; layout(location=0) in vec2 a; out vec2 vU; void main() { vU = a * .5 + .5; gl_Position = vec4(a, 0., 1.); }`;
  const FSQ = `precision highp float; uniform sampler2D I; uniform vec2 uC; uniform float uB, uT; in vec2 vU; out vec4 O; float h(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
void main() { vec3 c = vec3(0.); vec2 d = vU - uC; if (uB > .002) { float g = h(gl_FragCoord.xy); for (int i = 0; i < 10; i++) c += texture(I, vU - d * uB * (float(i) + g) / 10.).rgb; c *= .1; } else c = texture(I, vU).rgb; float r = length((vU - .5) * vec2(1.02, 1.)); c *= 1. - smoothstep(.36, .86, r) * .62; c += (h(gl_FragCoord.xy + fract(uT)) - .5) * .018; O = vec4(c, 1.); }`;
  const VSA = `precision highp float; layout(location=0) in vec2 a; uniform vec4 uR; out vec2 vU; void main() { vU = vec2(a.x, 1. - a.y); gl_Position = vec4(uR.xy + a * uR.zw, 0., 1.); }`;
  const FSA = `precision highp float; uniform sampler2D F; uniform vec2 uF; uniform float uK, uO; in vec2 vU; out vec4 O; vec4 im(float f) { vec2 u = clamp(vU, .002, .998); return texture(F, (u + vec2(mod(f, 3.), floor(f / 3.))) / vec2(3., 2.)); } void main() { O = mix(im(uF.x), im(uF.y), uK) * uO; }`;

  const boite = (x0, x1, y0, y1, z0, z1, f) => { const P = { fond: [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], haut: [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], sol: [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]], gauche: [[x0, y0, z0], [x0, y1, z0], [x0, y1, z1], [x0, y0, z1]], droite: [[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]] }; return f.flatMap(k => { const [a, b, c, d] = P[k]; return [a, b, c, a, c, d].flat(); }); };
  function salle() { return new Float32Array([...boite(-2.6, 2.55, -22, 2.6, 0, 4.1, ['haut', 'sol', 'gauche', 'droite']), ...boite(-2.7, 2.6, 2.6, 2.6, -.1, 4.2, ['fond']), ...boite(-2.15, 2.35, 1.44, 2.6, 0, 1.80, ['fond', 'haut', 'gauche']), ...boite(-1.1, 1.0, 1.46, 2.6, 1.80, 2.22, ['fond', 'haut']), ...boite(1.75, 2.35, -1.0, -.5, 0, .93, ['fond', 'gauche'])]); }
  function fleche() { // [a.x, a.y, a.z, matière, nx, ny, nz] par sommet
    const v = [], tube = (l, mat, N = 8) => { for (let i = 0; i < l.length - 1; i++) for (let k = 0; k < N; k++) { const q = [[i, k], [i, k + 1], [i + 1, k + 1], [i, k], [i + 1, k + 1], [i + 1, k]]; q.forEach(([a, b]) => { const g = b / N * 2 * Math.PI, c = Math.cos(g), s = Math.sin(g), [x, r] = l[a]; v.push(x, c * r, s * r, mat, 0, c, s); }); } };
    tube([[-.02, .0], [0, .010], [.03, .009]], 2); tube([[.03, .0085], [LF, .0082]], 0, 10); tube([[LF - .012, .0112], [LF + .012, .0118], [LF + .02, .001]], 1);
    for (let k = 0; k < 3; k++) { const g = k * 2.0944 + .5, c = Math.cos(g), s = Math.sin(g), n = 12, H = i => { const q = i / n; return .040 * Math.pow(Math.min(1, q * 4), .6) * (q > .9 ? 1 - (q - .9) * 4 : 1); }, X = i => LF - .055 - .20 * (1 - i / n); for (let i = 0; i < n; i++) [[i, 0], [i + 1, 0], [i + 1, 1], [i, 0], [i + 1, 1], [i, 1]].forEach(([a, b]) => { const r = .008 + H(a) * b, x = X(a) + H(a) * b * .7; v.push(x, c * r, s * r, k ? 4 : 3, 0, -s, c); }); } return new Float32Array(v);
  }
  const mul = (a, b) => { const r = new Float32Array(16); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + j] * b[i * 4 + k]; r[i * 4 + j] = s; } return r; };
  const norme = v => { const h = Math.hypot(...v) || 1; return v.map(x => x / h); }, croix = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], pt = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  function vueDe(o, but, f, asp, roulis = 0) { const w = norme(but.map((v, i) => v - o[i])), r0 = norme(croix(w, [0, 0, 1])), u0 = croix(r0, w), c = Math.cos(roulis), s = Math.sin(roulis), r = r0.map((v, i) => v * c + u0[i] * s), u = croix(r, w), t = 1 / Math.tan(f * Math.PI / 360), n = .04, l = 70; const P = [t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (l + n) / (n - l), -1, 0, 0, 2 * l * n / (n - l), 0], M = [r[0], u[0], -w[0], 0, r[1], u[1], -w[1], 0, r[2], u[2], -w[2], 0, -pt(r, o), -pt(u, o), pt(w, o), 1]; return mul(P, M); }

  function monte(bo) {
    const cv = document.createElement('canvas'), fx = document.createElement('canvas'); cv.className = fx.className = 'ar-toile'; bo.prepend(fx, cv);
    let G = null, pr = {}, me = {}, tx = {}, cib = null, im = {}, vivant = false, raf = 0, W = 0, H = 0, qual = 1, lent = 0, avant = 0, perdu = false, essai = false, veille = 0, pistes = [], mode = 'easy', MV = null, dernier = 0;
    const E = { o: [0, -6.5, 1.55], b: [0, 0, 1.2], f: 28, libre: 0, blur: 0, flou: 0, sec: 0, arc: { d: 0, op: 1, x: 0, y: 0, s: 1, v: 0 }, fl: [], brins: [], anneau: [0, 0], lueur: 0, secoue: 0, tSec: 0 };
    const poses = Array.from({ length: 46 }, () => ({ p: [al(-2.4, 2.4), al(-9, 1), al(.3, 3.2)], s: al(.5, 1), t: al(0, 9) }));
    const deux = () => Kit.calme() || !G || perdu;
    const charge = n => im[n] ? Promise.resolve(im[n]) : MiniGL.image(IMG + n + '.webp' + V).then(i => (im[n] = i)), nomPlan = m => 'salle-' + PLAN[m];
    function prepare() {
      if (essai) return; essai = true; G = MiniGL.cree(cv); if (!G) return;
      try {
        const gl = G.gl; pr.s = G.programme(VSS, FSS); pr.c = G.programme(VSC, FSC); pr.f = G.programme(VSF, FSF); pr.p = G.programme(VSP, FSP); pr.q = G.programme(VSQ, FSQ); pr.a = G.programme(VSA, FSA);
        me.s = G.maille(salle(), 3, null, [[0, 3, 0]]); me.c = G.maille(new Float32Array([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1]), 2, null, [[0, 2, 0]]); me.q = G.maille(new Float32Array([-1, -1, 3, -1, -1, 3]), 2, null, [[0, 2, 0]]); me.a = G.maille(new Float32Array([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1]), 2, null, [[0, 2, 0]]); me.f = G.maille(fleche(), 7, null, [[0, 4, 0], [1, 3, 4]]); me.p = G.maille(new Float32Array(9 * 6 * 420), 9, null, [[0, 3, 0], [1, 2, 3], [2, 4, 5]], gl.DYNAMIC_DRAW); me.tab = new Float32Array(9 * 6 * 420);
      } catch (e) { console.warn('Arrows X : images à la place du WebGL.', e); G = null; }
    }
    const tex = n => { if (!tx[n] && im[n]) { G.gl.activeTexture(G.gl.TEXTURE7); if (n === 'arc') G.gl.pixelStorei(G.gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); tx[n] = G.texture(im[n]); G.gl.pixelStorei(G.gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); } return tx[n]; };
    cv.addEventListener('webglcontextlost', e => { e.preventDefault(); perdu = true; montre(); }); cv.addEventListener('webglcontextrestored', () => { perdu = essai = false; tx = {}; cib = null; prepare(); montre(); go(); });
    const mesure = () => { const r = bo.getBoundingClientRect(); if (!r.width) return false; W = r.width; H = r.height; return true; };
    const repos = (m = mode) => ({ o: [0, AR_CADRE[m].y, 1.55], b: [0, 0, 1.35 + AR_CADRE[m].y * .012], f: 28 });
    const projette = p => { if (!MV) return null; const w = MV[3] * p[0] + MV[7] * p[1] + MV[11] * p[2] + MV[15]; if (w < .05) return null; return { x: (.5 + .5 * (MV[0] * p[0] + MV[4] * p[1] + MV[8] * p[2] + MV[12]) / w) * W, y: (.5 - .5 * (MV[1] * p[0] + MV[5] * p[1] + MV[9] * p[2] + MV[13]) / w) * H, w }; };
    const base = d => { const x = norme(d), y = norme(croix([0, 0, 1], x)), z = croix(x, y); return [x, y, z]; };
    /* ----- image ----- */
    function trace(t) {
      if (!W && !mesure()) return; const s = t / 1000, ve = AR_CADRE[mode].vent, asp = W / H, tr = E.sec > .001 ? E.sec : 0, vie = 1 - E.libre, o = [E.o[0] + Math.sin(s * .55) * .018 * vie + Math.sin(s * 71) * .014 * tr, E.o[1], E.o[2] + Math.sin(s * .83) * .014 * vie + Math.cos(s * 63) * .012 * tr]; MV = vueDe(o, E.b, E.f, asp, Math.sin(s * .37) * .003 * vie); if (deux()) return trace2();
      const gl = G.gl, k = Math.min(2, Math.max(1, devicePixelRatio || 1)) * qual, w = Math.round(W * k), h = Math.round(H * k); if (!cib || cib.l !== w || cib.h !== h) { if (cib) cib.detruit(); cv.width = w; cv.height = h; gl.activeTexture(gl.TEXTURE6); cib = G.cible(w, h); }
      const pl = nomPlan(mode), A = tex(pl) ? pl : Object.keys(im).find(n => n.startsWith('salle') && tex(n)), B = tex('salle-d') ? 'salle-d' : A, C = tex('cible-' + mode); if (!A) return; const pA = PLANS[A.slice(6)], pB = PLANS[B.slice(6)], T = (u, n, x) => { gl.activeTexture(gl.TEXTURE0 + u); gl.bindTexture(gl.TEXTURE_2D, n); gl.uniform1i(x, u); };
      const use = p => { gl.useProgram(p.p); gl.uniformMatrix4fv(p.u.uM, false, MV); if (p.u.uE) gl.uniform3fv(p.u.uE, o); if (p.u.uT) gl.uniform1f(p.u.uT, s % 900); if (p.u.uW) gl.uniform1f(p.u.uW, ve); return p.u; };
      cib.debut(); gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.depthMask(true); gl.clearColor(.03, .02, .015, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      let u = use(pr.s); T(0, tx[A], u.A); T(1, tx[B], u.B); const tn = a => Math.tan(a * Math.PI / 360); gl.uniform2f(u.uA, pA[0], tn(pA[1])); gl.uniform2f(u.uB, pB[0], tn(pB[1])); gl.uniform1f(u.uX, B === A ? 0 : rampe(pA[0] + .5, -4.0, o[1])); gl.uniform1f(u.uF, E.flou); me.s.trace();
      if (C) { u = use(pr.c); T(2, C, u.C); gl.uniform1f(u.uB, E.secoue); const pl2 = E.fl.filter(f => f.plante && f.face), O = new Float32Array(96); pl2.slice(-24).forEach((f, i) => { const d = f.d, q = f.l || LF; O.set([f.p[0], f.p[2] - ZC, (SO[0] / SO[1] * d[1] - d[0]) * q, (SO[2] / SO[1] * d[1] - d[2]) * q], i * 4); }); gl.uniform1i(u.uN, Math.min(24, pl2.length)); gl.uniform4fv(u.uO, O); gl.uniform2f(u.uR, E.anneau[0], E.anneau[1]); gl.uniform1f(u.uG, E.lueur); gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE); if (tex('pied')) { T(2, tx.pied, u.C); gl.uniform2f(u.uQ, 1.2, 1.15); gl.uniform1f(u.uY, .30); gl.uniform1f(u.uB, 0); me.c.trace(); T(2, C, u.C); gl.uniform1f(u.uB, E.secoue); } gl.uniform2f(u.uQ, .76, ZC); for (let i = 5; i >= 0; i--) { gl.uniform1f(u.uY, i * .026); me.c.trace(); } gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE); }
      if (E.fl.length) { u = use(pr.f); E.fl.forEach(f => { if (f.cache) return; const [x, y, z] = base(f.d), c = Math.cos(f.r || 0), n = Math.sin(f.r || 0), Y = y.map((v, i) => v * c + z[i] * n), Z = z.map((v, i) => v * c - y[i] * n); gl.uniformMatrix3fv(u.uD, false, [...x, ...Y, ...Z]); const e = f.enf || 0; gl.uniform3f(u.uP, f.p[0] + f.d[0] * e, f.p[1] + f.d[1] * e + (f.face ? E.secoue * f.p[2] : 0), f.p[2] + f.d[2] * e); const a = f.tv ? (t - f.tv) / 1000 : 9, vi = a < 1.6 ? Math.exp(-a * 3.6) * .11 * (f.force || 1) : 0; gl.uniform2f(u.uV, Math.sin(a * 92) * vi, Math.cos(a * 80) * vi * .8); me.f.trace(); }); }
      const n = petites(t, o, ve); if (n) { u = use(pr.p); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.bindBuffer(gl.ARRAY_BUFFER, me.p.b); gl.bufferSubData(gl.ARRAY_BUFFER, 0, me.tab.subarray(0, n * 9)); me.p.trace(n); gl.depthMask(true); } cib.fin();
      gl.viewport(0, 0, w, h); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.useProgram(pr.q.p); T(6, cib.t, pr.q.u.I); const c = projette(E.b) || { x: W / 2, y: H / 2 }; gl.uniform2f(pr.q.u.uC, c.x / W, 1 - c.y / H); gl.uniform1f(pr.q.u.uB, E.blur); gl.uniform1f(pr.q.u.uT, s % 60); me.q.trace();
      const a = E.arc; if (a.op > .01 && tex('arc')) { gl.useProgram(pr.a.p); T(3, tx.arc, pr.a.u.F); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); const f = a.v ? 5 : borne(a.d) * 4, i = Math.min(4, Math.floor(f)); gl.uniform2f(pr.a.u.uF, i, a.v ? 5 : Math.min(4, i + 1)); gl.uniform1f(pr.a.u.uK, a.v ? 0 : f - i); gl.uniform1f(pr.a.u.uO, a.op); const r = cadreArc(s); gl.uniform4f(pr.a.u.uR, r.x / W * 2 - 1, 1 - (r.y + r.h) / H * 2, r.w / W * 2, r.h / H * 2); me.a.trace(); }
    }
    function cadreArc(s) { const a = E.arc, c = projette([0, 0, ZC]) || { x: W / 2, y: H / 2 }, h = Math.max(H * 1.24, W * 1.02) * a.s, w = h / 1.15, vie = 1 - a.d * .6; return { x: c.x - w * .5 + .12 * h + (a.x + Math.sin(s * .9) * .006 * vie) * H, y: c.y - h * .5 + (a.y + Math.sin(s * 1.25) * .007 * vie) * H, w, h }; }
    // brins, poussière, ruban : tout dans un seul tableau de triangles
    function petites(t, o, ve) {
      const T = me.tab, s = t / 1000, dt = Math.min(.04, Math.max(0, (t - dernier) / 1000)); dernier = t; let n = 0; const S6 = [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]], sommet = (p, u, c) => { if (n >= 2500) return; T.set([p[0], p[1], p[2], u[0], u[1], c[0], c[1], c[2], c[3]], n * 9); n++; }, w = norme(E.b.map((v, i) => v - o[i])), r = norme(croix(w, [0, 0, 1])), u = croix(r, w);
      const jourEn = p => { const k = (p[0] + 2.6) / SO[0], y = p[1] - SO[1] * k, z = p[2] - SO[2] * k, q = Math.abs(((2.65 - y) / 3.3 % 1 + 1) % 1 - .5) * 3.3; return q < 1.22 && z > .2 && z < 2.02 + 1.475 * Math.sqrt(Math.max(0, 1 - q * q / 1.5625)) ? 1 : 0; };
      // ruban au bout d'une perche : il montre le vent
      { const X = -1.02, Y = .30, l = .012, z1 = 2.47; for (let i = 0; i < 6; i++) { const a = i / 6 * z1, b = (i + 1) / 6 * z1, j = jourEn([X, Y, (a + b) / 2]); [[-l, -l * .2, .9], [-l * .2, l, .35]].forEach(([g, d, f]) => { const k = .24 + j * f, c = [.34 * k, .20 * k, .09 * k, 1]; [[g, a], [d, a], [d, b], [g, a], [d, b], [g, b]].forEach(([x, z]) => sommet([X + x, Y, z], [0, 0], c)); }); } }
      { const N = 16, L = .66, an = Math.max(.08, 1.30 - ve * .85), P = []; let x = -1.02, z = 2.42, y = .30; for (let i = 0; i <= N; i++) { const q = i / N, a = an * (1 - q * .15) + Math.sin(s * (3 + ve * 4) - q * 7) * (.10 + ve * .16) * (.3 + q), b = Math.sin(s * (2.4 + ve * 3) - q * 5.5) * (.25 + ve * .25) * q; P.push([x, y, z]); x += Math.cos(a) * L / N * Math.cos(b); z -= Math.sin(a) * L / N; y += Math.sin(b) * L / N; }
        for (let i = 0; i < N; i++) { const A = P[i], B = P[i + 1], d = norme(B.map((v, k) => v - A[k])), nn = norme(croix(d, [0, .25, 1])), l = .30 + .75 * Math.abs(pt(nn, SO)) * jourEn(A) + .12, c = [.42 * l, .020 * l, .018 * l, 1], g = i === N - 1 ? .35 : 1, up = [0, 0, .042 * (1 - i / N * .35)], q = [[A, 1], [B, g], [B, -g], [A, 1], [B, -g], [A, -1]]; q.forEach(([p, e]) => sommet([p[0] + up[0] * e, p[1], p[2] + up[2] * e], [0, 0], c)); } }
      poses.forEach(m => { m.p[0] += (.05 + ve * .75 * m.s) * dt; m.p[1] += .06 * ve * dt; m.p[2] += (Math.sin(s * m.s + m.t) * .05 - .02) * dt; if (m.p[0] > 2.5 || m.p[2] < .1) { m.p = [-2.5, o[1] + al(1, 9), al(.4, 3.1)]; } const d = pt(m.p.map((v, i) => v - o[i]), w); if (d < .7 || m.p[1] > 1.4) return; const l = jourEn(m.p); if (!l) return; const e = .0045 + .0016 * d * m.s * .6, a = .26 * m.s * Math.min(1, d - .7), et = 1 + ve * .9; S6.forEach(([a1, b1]) => sommet(m.p.map((v, i) => v + (r[i] * a1 * et + u[i] * b1) * e), [a1, b1], [1, .72, .42, a])); });
      E.brins = E.brins.filter(b => { const a = (t - b.t0) / 1000; if (a < 0) return true; if (a > b.vie) return false; b.v[2] -= 7.5 * dt * b.g; b.v = b.v.map(v => v * (1 - 1.8 * dt)); b.v[0] += ve * .9 * dt; b.p = b.p.map((v, i) => v + b.v[i] * dt); if (b.p[2] < .02) { b.p[2] = .02; b.v = [0, 0, 0]; } b.a += b.va * dt; const op = Math.min(1, (b.vie - a) * 3) * b.op, l = .30 + .70 * jourEn(b.p), c = b.c.map(v => v * l);
        if (b.rond) S6.forEach(([x, y]) => sommet(b.p.map((v, i) => v + (r[i] * x + u[i] * y) * b.s * (1 + a * 3.5)), [x, y], [...c, op * (1 - a / b.vie)])); else { const ca = Math.cos(b.a), sa = Math.sin(b.a), d = r.map((v, i) => v * ca + u[i] * sa), e = r.map((v, i) => -v * sa + u[i] * ca); S6.forEach(([x, y]) => sommet(b.p.map((v, i) => v + d[i] * x * b.s + e[i] * y * .0016), [0, 0], [...c, op])); } return true; });
      return n;
    }
    function gerbe(p, n, sol, force = 1) { const t0 = performance.now(); for (let i = 0; i < n; i++) E.brins.push({ t0, p: p.slice(), v: [al(-1, 1) * 1.1 * force, -al(.4, 2.2) * force, al(sol ? .6 : -.4, sol ? 2.4 : 1.7) * force], s: al(.008, .030), a: al(0, 6), va: al(-14, 14), g: 1, vie: al(.6, 1.5), op: 1, c: sol ? [.22, .14, .07] : [.85, .58, .24] }); for (let i = 0; i < 6; i++) E.brins.push({ t0, rond: true, p: p.slice(), v: [al(-.4, .4), -al(.1, .6), al(.0, .4)], s: al(.02, .05), a: 0, va: 0, g: .05, vie: al(.5, 1.1), op: .20, c: sol ? [.45, .30, .17] : [.95, .70, .40] }); if (E.brins.length > 150) E.brins.splice(0, E.brins.length - 150); }
    /* version en images */
    function trace2() {
      const pl = E.o[1] > -4.5 ? 'salle-d' : nomPlan(mode), A = im[pl] || im[nomPlan(mode)]; if (!A) return; const k = Math.min(2, devicePixelRatio || 1), w = Math.round(W * k), h = Math.round(H * k); if (fx.width !== w || fx.height !== h) { fx.width = w; fx.height = h; } const g = fx.getContext('2d'); g.setTransform(k, 0, 0, k, 0, 0); g.imageSmoothingQuality = 'high'; g.fillStyle = '#0b0705'; g.fillRect(0, 0, W, H);
      const p = PLANS[A === im['salle-d'] ? 'd' : PLAN[mode]], c = projette([0, 0, ZC]), m = projette([1, 0, ZC]), pm = Math.hypot(m.x - c.x, m.y - c.y), t = Math.tan(p[1] * Math.PI / 360), larg = 2 * -p[0] * t * pm; g.drawImage(A, c.x - larg / 2, c.y - larg / 2 + (ZC - 1.55) * pm, larg, larg); if (im.pied) g.drawImage(im.pied, c.x - 1.2 * pm, c.y + (ZC - 2.35) * pm, 2.4 * pm, 2.4 * pm); const C = im['cible-' + mode]; if (C) g.drawImage(C, c.x - .76 * pm, c.y - .76 * pm, 1.52 * pm, 1.52 * pm);
      if (E.lueur > .01) { const f = im['cible-' + mode]; if (f) { const a = E.anneau.map(v => v * RF * pm); g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = E.lueur * .45; g.fillStyle = '#ff9d3c'; g.beginPath(); g.arc(c.x, c.y, a[1], 0, 7); g.arc(c.x, c.y, a[0], 0, 7, true); g.fill(); g.restore(); } }
      const F = im.fleche; if (F) E.fl.forEach(f => { const q = projette([f.p[0], f.face ? 0 : f.p[1], f.p[2]]); if (!q) return; const e = 1.25 * pm * (c.w / q.w); g.drawImage(F, q.x - e * .08, q.y - e * .62, e, e); });
      const v = g.createRadialGradient(W / 2, H / 2, H * .3, W / 2, H / 2, H * .85); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.6)'); g.fillStyle = v; g.fillRect(0, 0, W, H);
      if (im.arc && E.arc.op > .5) { const r = cadreArc(0), iw = im.arc.width / 3, ih = im.arc.height / 2, i = E.arc.v ? 5 : Math.round(E.arc.d * 4); g.drawImage(im.arc, i % 3 * iw, Math.floor(i / 3) * ih, iw, ih, r.x, r.y, r.w, r.h); }
    }
    /* ----- temps ----- */
    const joue = t => { for (const p of pistes) if (t >= p.t0) p.f(borne((t - p.t0) / p.d)); };
    const piste = (ms, f, delai = 0) => new Promise(ok => { if (!vivant || document.hidden || ms <= 1) { setTimeout(() => { f(1); if (vivant) go(); ok(); }, document.hidden ? ms + delai : delai); return; } pistes.push({ t0: performance.now() + delai, d: ms, f, ok }); go(); });
    function vide() { const l = pistes; pistes = []; l.forEach(p => { p.f(1); p.ok(); }); }
    function image(t) {
      raf = 0; if (!vivant) return; const dt = avant ? t - avant : 16; avant = t; joue(t); trace(t); const finies = pistes.filter(p => t >= p.t0 + p.d); if (finies.length) { pistes = pistes.filter(p => !finies.includes(p)); finies.forEach(p => { p.f(1); p.ok(); }); }
      const vit = pistes.length || E.brins.length || E.fl.some(f => f.tv && t - f.tv < 1600); if (vit && !deux()) { if (dt > 26 && dt < 400) { if (++lent > 6 && qual > .62) { qual *= .85; lent = 0; } } else if (lent > 0) lent -= .5; }
      if (vit) raf = requestAnimationFrame(image); else if (!deux() && !document.hidden) veille = setTimeout(() => { if (!raf && vivant) raf = requestAnimationFrame(image); }, 26); else avant = 0;
    }
    const go = () => { clearTimeout(veille); if (!raf && vivant) raf = requestAnimationFrame(image); };
    function montre() { const l = deux(); cv.style.display = l ? 'none' : ''; fx.style.display = l ? '' : 'none'; if (l && !im.fleche) charge('fleche').then(go).catch(() => {}); }
    document.addEventListener('visibilitychange', () => { if (document.hidden) vide(); else if (vivant) go(); }); new ResizeObserver(() => { if (vivant && mesure()) go(); }).observe(bo);
    const api = {
      E, piste, go, projette, deux, repos, gerbe, RF, ZC, YF, get mode() { return mode; }, _qual: () => qual,
      choisis(m) { // change de distance : on charge les images du mode puis la caméra recule ou avance
        mode = m; const r = repos(); return Promise.all([charge(nomPlan(m)), charge('cible-' + m)]).catch(() => {}).then(() => { if (mode !== m) return; const o = E.o.slice(), b = E.b.slice(), a = E.arc, v0 = [E.f, E.libre, E.flou, a.op, a.y, a.x]; a.v = a.d = 0; a.s = 1; E.lueur = 0;
          return piste(!vivant || deux() || (Math.abs(o[1] - r.o[1]) < .01 && a.op > .99) ? 1 : 900, k => { if (mode !== m) return; const e = doux(k); E.o = mele(o, r.o, e); E.b = mele(b, r.b, e); E.f = lerp(v0[0], 28, e); E.libre = lerp(v0[1], 0, e); E.flou = lerp(v0[2], 0, e); a.op = lerp(v0[3], 1, e); a.y = lerp(v0[4], 0, e); a.x = lerp(v0[5], 0, e); }); });
      },
      ouvre(m) { vivant = true; mode = m; mesure(); const r = repos(); E.o = r.o; E.b = r.b; E.f = r.f; Object.assign(E.arc, { d: 0, op: 1, x: 0, y: 0, s: 1, v: 0 }); E.libre = E.blur = E.flou = E.lueur = E.secoue = E.sec = 0; Promise.all([charge(nomPlan(m)), charge('cible-' + m), charge('arc'), charge('pied')]).then(() => { if (!Kit.calme()) prepare(); montre(); bo.classList.add('pret'); go(); charge('salle-d').then(go).catch(() => {}); }).catch(() => bo.classList.add('secours')); },
      ferme() { vivant = false; cancelAnimationFrame(raf); clearTimeout(veille); raf = 0; avant = 0; vide(); E.brins = []; if (cib && !perdu) cib.detruit(); cib = null; }, vide, bascule() { if (!Kit.calme() && im.arc) prepare(); montre(); go(); }
    };
    return api;
  }
  return { monte, lerp, doux, mord, mele, borne, rampe, al, norme, SO, LF };
})();

/* ---------- Le jeu ---------- */
const AR = { mise: null, scene: null, part: 0, en: false, passe: false, vol: false, solde: null, hist: [], res: null, ok: null };
const arX = v => '×' + (+v).toLocaleString('fr-FR', { maximumFractionDigits: 2 }), arSon = (n, o) => S.view === 'ar' ? Sons.joue(n, o) : null, arPl = (n, m) => `${n} ${m}${n > 1 ? 's' : ''}`;
const arDartsVal = () => Math.max(1, Math.min(20, parseInt($('arDarts').value) || 1));
const AR_FAMILLES = [['or', 'Or', m => m >= 20], ['rouge', 'Rouge', m => m >= 8 && m < 20], ['bleu', 'Bleu', m => m >= 2 && m < 8], ['ivoire', 'Ivoire', m => m >= 1 && m < 2], ['cuir', 'Cuir', m => m < 1]]; // couleurs peintes sur la cible
const arPc = v => (v * 100).toLocaleString('fr-FR', { maximumFractionDigits: v < .1 ? 1 : 0 }) + ' %';
function arDit(gros, petit = '', c = '') { const e = $('arStatus'); e.className = 'ar-dit ' + c; e.innerHTML = `<b>${gros}</b>${petit ? `<small>${petit}</small>` : ''}`; }
const arRepos = () => arDit(AR_MODES[S.arMode].name, AR_CADRE[S.arMode].dit, 'repos');
function arInfo() { // modes et barème du mode choisi
  document.querySelectorAll('#arModes .ar-mode').forEach(b => { const o = b.dataset.m === S.arMode; b.classList.toggle('on', o); b.setAttribute('aria-pressed', o); });
  const l = AR_MODES[S.arMode].rows, tot = l.reduce((a, r) => a + r[1], 0), h = arHit(S.arMode);
  setH($('arBareme'), AR_FAMILLES.map(([c, n, f]) => { const g = l.filter(r => f(r[0])); if (!g.length) return ''; const a = g[0][0], b = g[g.length - 1][0]; return `<div><i class="${c}"></i><span>${n}</span><b>${a === b ? arX(a) : `${arX(a)} à ${arX(b)}`}</b><em>${arPc(g.reduce((x, r) => x + r[1], 0) / tot * h)}</em></div>`; }).join('') + `<div><i class="vide"></i><span>À côté</span><b>Perdu</b><em>${arPc(1 - h)}</em></div>`);
}
function arControls() { // boutons, d'après l'état du serveur et l'animation en cours
  if (!AR.scene) return; const actif = !!(S.arState && S.arState.active) && !AR.en, m = AR.mise.valeur(), n = arDartsVal(), b = $('arStartBtn');
  show('arStartBtn', !actif); show('arThrowBtn', actif); AR.mise.actif(!actif && !AR.en); $('arDarts').disabled = actif || AR.en; $('arDartQuick').querySelectorAll('button').forEach(x => { x.disabled = actif || AR.en; x.classList.toggle('on', +x.dataset.n === n); });
  document.querySelectorAll('#arModes .ar-mode').forEach(x => { x.disabled = actif || AR.en; }); $('arScene').classList.toggle('en-tir', AR.en); b.classList.toggle('attend', AR.en); b.disabled = AR.en && (AR.passe || !AR.vole);
  setH(b, AR.en ? `<span>${AR.vole ? 'Passer' : 'L\'arc se tend'}</span><small>${AR.vole ? 'Voir le résultat tout de suite' : 'Retiens ton souffle'}</small>` : `<span>Tirer ${n > 1 ? n + ' flèches' : 'la flèche'}</span><small>${m ? `${fmtN(m * n)} ${Kit.icone('jeton', 15)}${n > 1 ? `soit ${fmtN(m)} par flèche` : ''}` : 'Choisis ta mise'}</small>`);
}
function arInit() { // à chaque ouverture de l'écran
  if (!AR.scene) {
    AR.scene = ArcScene.monte($('arScene')); AR.mise = Kit.mise($('arMise'), { id: 'arBetAmount', defaut: 50, etiquette: 'Mise par flèche', onChange: () => arControls() });
    $('arModes').innerHTML = Object.entries(AR_MODES).map(([id, m]) => `<button type="button" class="ar-mode" data-m="${id}"><b>${m.name}</b><small>jusqu'à ${arX(m.max)}</small><small>touche à ${arPc(arHit(id))}</small></button>`).join('');
    $('arModes').addEventListener('click', e => { const b = e.target.closest('.ar-mode'); if (!b || b.disabled || b.dataset.m === S.arMode) return; S.arMode = b.dataset.m; AR.part++; AR.scene.E.fl = []; AR.scene.E.lueur = 0; arInfo(); arRepos(); arControls(); AR.scene.choisis(S.arMode); Sons.joue('whoosh_leger', { v: .5 }); });
    $('arDartQuick').addEventListener('click', e => { const b = e.target.closest('button'); if (b && !b.disabled) { $('arDarts').value = b.dataset.n; arControls(); } }); $('arDarts').addEventListener('input', arControls); $('arDarts').addEventListener('change', () => { $('arDarts').value = arDartsVal(); arControls(); }); $('arDarts').addEventListener('focus', e => e.target.select());
    const suite = window.soldeVers; if (suite) window.soldeVers = v => { if (AR.vol && S.view === 'ar') AR.solde = v; else suite(v); }; AR.suite = suite; // le gain n'apparaît qu'une fois la flèche plantée
    Bus.sur('vue', v => { if (v === 'ar') return; AR.passe = true; AR.scene.ferme(); arSolde(); }); Bus.sur('leger', () => { if (S.view === 'ar') AR.scene.bascule(); });
  }
  if (S.arState && S.arState.active) S.arMode = S.arState.mode; AR.scene.ouvre(S.arMode); arInfo(); if (!AR.en) arRepos(); arSync();
}
function arSync() { // appelé par app.js à chaque mise à jour de la room
  if (S.view !== 'ar' || !AR.scene) return; const st = S.arState; if (st && st.active && !AR.en && st.mode !== S.arMode) { S.arMode = st.mode; arInfo(); AR.scene.choisis(st.mode); } if (st && st.active && !AR.en) arDit('Ton arc est armé', `${fmtN(st.bet)} jetons en jeu`, 'repos'); arControls();
}
const arSolde = () => { AR.vol = false; if (AR.solde !== null) { const v = AR.solde; AR.solde = null; if (window.soldeVers) soldeVers(v); } };

function arStart() {
  if (AR.en) { if (AR.vole && !AR.passe) { AR.passe = true; arControls(); AR.scene.vide(); } return; }
  const amount = AR.mise.valeur(), n = arDartsVal(); if (!amount) return czToast('Entre une mise valide.'); if (amount * n > S.balance) { Sons.joue('refus', { v: .6 }); return czToast('Pas assez de jetons.'); } if (S.arState && S.arState.active) return;
  Sons.joue('jeton_pose', { v: .7 }); if (AR.suite) AR.suite(S.balance - amount * n); arJoue(); socket.emit('ar-start', { roomCode: S.code, amount, mode: S.arMode, darts: n }); czcReveal('#arScene');
}
function arThrow() { if (AR.en || !(S.arState && S.arState.active)) return; arJoue(); socket.emit('ar-throw', { roomCode: S.code }); } // mise restée armée (page rechargée)
socket.on('ar-started', d => { $('arHash').textContent = d.hash; $('arProof').textContent = ''; socket.emit('ar-throw', { roomCode: S.code }); });
socket.on('ar-result', d => {
  if (S.arState) S.arState.active = false; const tt = d.throws && d.throws.length ? d.throws : [d];
  $('arProof').innerHTML = `Graine révélée : <code>${esc(d.seed)}</code><br>Son SHA-256 est l'empreinte ci-dessus. Tirage = HMAC-SHA256(graine, « arrow »${tt.length > 1 ? ', puis « arrow:1 », « arrow:2 »…' : ''}) : ${tt.map(x => x.u).join(', ')}`;
  if (AR.ok) AR.ok(d); else { arFini(d, true); arControls(); }
});
socket.on('error-message', () => { if (AR.ok && !AR.vole) AR.ok(null); });
socket.on('game-session-ended', () => { if (AR.ok) AR.ok(null); AR.passe = true; if (AR.scene) { AR.scene.vide(); arSolde(); } });

// où la flèche se plante : au hasard dans l'anneau tiré par le serveur ; sinon dans les ballots de paille ou dans la terre
function arPoint(l, mode) {
  const { al, norme } = ArcScene, s = AR.scene, ve = AR_CADRE[mode].vent;
  if (l.success) { const rows = AR_MODES[mode].rows, ra = AR_RAYONS[mode], i = Math.max(0, rows.findIndex(r => r[0] === l.multiplier)), r1 = ra[i], r0 = ra[i + 1] || 0, r = Math.sqrt(Math.random() * (r1 * r1 - r0 * r0) + r0 * r0) * s.RF, a = al(0, 2 * Math.PI); return { p: [Math.cos(a) * r, s.YF, s.ZC + Math.sin(a) * r], d: norme([al(-.05, .05) + ve * .025, 1, -al(.05, .13)]), face: true, anneau: [r1, r0], enf: .055 }; }
  if (Math.random() < .4) return { p: [al(-.8, .8), al(-2.1, -.8), .01], d: norme([al(-.05, .05) + ve * .03, 1, -al(.24, .34)]), sol: true, enf: .09 };
  return { p: [(Math.random() < .5 ? -1 : 1) * al(.95, 1.5), 1.43, al(.45, 1.5)], d: norme([al(-.05, .05) + ve * .025, 1, -al(.05, .12)]), enf: .10 };
}
const AR_RALENTI = (() => { const n = 80, l = [0]; for (let i = 1; i <= n; i++) { const k = i / n; l.push(l[i - 1] + (.35 + .65 * Math.min(1, k * 5)) * (1 - .84 * ArcScene.rampe(.58, .76, k))); } return k => { const x = k * n, i = Math.min(n - 1, Math.floor(x)); return ArcScene.lerp(l[i], l[i + 1], x - i) / l[n]; }; })(); // la flèche file, puis le temps ralentit avant l'impact
function arVol(f, dep) { // trajectoire : une courbe qui finit exactement dans l'axe de la flèche plantée
  const P = f.p, D = P[1] - dep[1], hz = ((P[2] - dep[2]) - f.d[2] / f.d[1] * D) / 4, hx = ((P[0] - dep[0]) - f.d[0] / f.d[1] * D) / 4;
  return s => ({ p: [dep[0] + (P[0] - dep[0]) * s + 4 * hx * s * (1 - s), dep[1] + D * s, dep[2] + (P[2] - dep[2]) * s + 4 * hz * s * (1 - s)], d: ArcScene.norme([(P[0] - dep[0]) + 4 * hx * (1 - 2 * s), D, (P[2] - dep[2]) + 4 * hz * (1 - 2 * s)]) });
}
function arImpact(f, l, force) {
  const s = AR.scene, E = s.E; f.plante = true; f.tv = performance.now(); f.force = force; f.l = ArcScene.LF; const deux = s.deux();
  arSon(f.sol ? 'fleche_rate' : 'fleche_impact', { v: .55 + .45 * force, vitesse: ArcScene.al(.94, 1.08), pan: Math.max(-.6, Math.min(.6, f.p[0] * .5)) }); if (deux) return s.go(); s.gerbe(f.p, Math.round((f.face ? 20 : 30) * (.4 + .6 * force)), f.sol, force);
  if (f.face) s.piste(560, k => { E.secoue = Math.sin(k * 38) * Math.exp(-k * 5) * .013 * force; }); s.piste(380, k => { E.sec = (1 - k) * (1 - k) * force; });
}
function arEtiquette(f, l) { // petit multiplicateur qui s'envole de la flèche (rafales)
  const q = AR.scene.projette(f.p); if (!q || S.view !== 'ar') return; const e = document.createElement('i'); e.className = 'ar-pop ' + (l.multiplier >= 2 ? 'fort' : l.multiplier >= 1 ? 'oui' : 'non'); e.textContent = l.success ? arX(l.multiplier) : 'À côté'; e.style.left = Math.max(30, Math.min($('arScene').clientWidth - 30, q.x)) + 'px'; e.style.top = Math.max(60, q.y) + 'px'; $('arScene').append(e); setTimeout(() => e.remove(), 900);
}

async function arJoue() { // une partie entière : tension, vol, impact, rafale, résultat
  const part = ++AR.part, s = AR.scene, E = s.E, { lerp, doux, mord, mele, rampe } = ArcScene, ici = () => part === AR.part, mode = S.arMode, deux = s.deux(), ms = v => AR.passe ? 0 : v, base = s.repos(mode);
  AR.en = true; AR.passe = false; AR.vole = false; AR.vol = true; const reponse = new Promise(r => { AR.ok = r; setTimeout(() => r(null), 6000); }); arControls(); $('arStatus').className = 'ar-dit parti';
  // 1) retour au pas de tir, les anciennes flèches sont retirées, l'arc se tend
  const vieilles = E.fl.slice(), o0 = E.o.slice(), b0 = E.b.slice(), f0 = E.f, loin = Math.abs(o0[1] - base.o[1]) > .05, a = E.arc, op0 = a.op, y0 = a.y, l0 = E.lueur, fl0 = E.flou;
  if (loin && !deux) { a.v = 0; a.d = 0; }
  await s.piste(deux ? 1 : loin ? 460 : vieilles.length ? 200 : 1, k => { const e = doux(k); E.o = mele(o0, base.o, e); E.b = mele(b0, base.b, e); E.f = lerp(f0, 28, e); E.libre = 1 - e; E.lueur = l0 * (1 - e); E.flou = fl0 * (1 - e); vieilles.forEach(v => { v.enf = lerp(.06, -1.1, k * k); if (k > .8) v.cache = true; }); a.op = lerp(op0, 1, rampe(.4, 1, k)); a.y = lerp(y0, 0, e); }); E.fl = []; a.v = 0;
  arSon('arc_tend', { v: .9 }); await s.piste(deux ? 200 : 640, k => { const e = doux(k); a.d = e; a.x = -.012 * e; a.y = -.015 * e; E.f = 28 - 2.4 * e; });
  const d = await reponse; AR.ok = null; if (!d) { AR.en = false; AR.passe = false; arSolde(); if (ici()) { s.piste(260, k => { a.d = 1 - k; E.f = 25.6 + 2.4 * k; }); arRepos(); arControls(); } return; }
  const tt = d.throws && d.throws.length ? d.throws : [d], n = tt.length; AR.vole = true; arControls(); if (!deux) await s.piste(ms(110), k => { a.x = -.012 + Math.sin(k * 30) * .0012; });
  // 2) la première flèche : la caméra part avec elle
  const F = tt.map(l => Object.assign(arPoint(l, mode), { r: 0 })), p1 = F[0]; arSon('arc_tir', { v: 1 }); let cumul = 0;
  if (deux) { a.op = 0; E.o = [0, -3.4, 1.5]; E.b = [0, 0, 1.28]; E.f = 30; E.libre = 1; p1.d0 = p1.d; E.fl = [p1]; arImpact(p1, tt[0], 1); }
  else {
    a.v = 1; a.d = 0; s.piste(ms(420), k => { a.y = .05 * Math.sin(k * 3.1) + .55 * k * k; a.x = -.012 + .10 * k; a.s = 1 + .5 * k * k; a.op = 1 - rampe(.25, .8, k); });
    const fin = { p: p1.p, d: p1.d, enf: p1.enf }, dep = [.03, base.o[1] + 1.05, 1.44], T = arVol(fin, dep), cote = p1.p[0] > .5 ? -1 : -1, vue = p1.sol ? { o: [p1.p[0] - .9, p1.p[1] - 1.9, 1.05], b: [p1.p[0] + .12, p1.p[1] - .1, .22] } : { o: [p1.p[0] + cote * .86, p1.p[1] - 1.72, p1.p[2] + .17], b: [p1.p[0] + .10, p1.p[1], p1.p[2] - .02] }, H = $('arScene').clientWidth / $('arScene').clientHeight, fz = H < 1 ? 31 : 28;
    p1.p = dep.slice(); p1.enf = 0; E.fl = [p1]; arSon('whoosh_leger', { v: .8, delai: .10, vitesse: .8 }); let av = dep[1];
    await s.piste(ms(1150 + -base.o[1] * 36), k => { const q = AR_RALENTI(k), v = T(q), w = rampe(.03, .32, k), wi = rampe(.66, 1, k), sv = [v.p[0] - v.d[0] * 1.9 + .30, v.p[1] - 1.9, v.p[2] + .24], sb = [v.p[0] + .02, v.p[1] + 1.3, v.p[2] - .03]; p1.p = v.p; p1.d = v.d; p1.r = q * 11;
      E.o = mele(mele(base.o, sv, w), vue.o, wi); E.b = mele(mele(base.b, sb, w), vue.b, wi); E.libre = w; E.f = lerp(lerp(25.6, 35, rampe(.08, .5, k)), fz, wi); E.blur = Math.min(.16, Math.max(0, (v.p[1] - av) * .22)) * (1 - wi) + E.blur * .4 * (1 - wi); av = v.p[1]; E.flou = 1.6 * wi; });
    Object.assign(p1, fin); E.blur = 0; E.o = vue.o.slice(); E.b = vue.b.slice(); E.f = fz; E.flou = 1.6; arImpact(p1, tt[0], 1);
  }
  if (p1.face) { E.anneau = p1.anneau; if (!deux) s.piste(ms(240), k => { E.lueur = mord(k); }); else E.lueur = 1; } cumul += tt[0].winnings || 0;
  if (n === 1) { arFini(d); await s.piste(ms(1500), () => {}); }
  else {
    // 3) la rafale : la caméra se cale devant la cible, les flèches pleuvent de plus en plus vite
    arDit(tt[0].success ? arX(tt[0].multiplier) : 'À côté', `1 sur ${n}`, 'coup'); await s.piste(ms(620), () => {}); const V = deux ? null : { o: [-1.12, -3.35, 1.62], b: [.06, 0, 1.24] }, o1 = E.o.slice(), b1 = E.b.slice(), f1 = E.f;
    if (V) await s.piste(ms(420), k => { const e = doux(k); E.o = mele(o1, V.o, e); E.b = mele(b1, V.b, e); E.f = lerp(f1, 31, e); E.flou = 1.6 * (1 - e); E.lueur = 1 - e; }); E.lueur = 0; let touche = tt[0].success ? 1 : 0; const vols = [];
    for (let j = 1; j < n; j++) {
      const f = F[j], l = tt[j], fin = { p: f.p, d: f.d, enf: f.enf }, impact = () => { Object.assign(f, fin); arImpact(f, l, .55); if (!AR.passe) arEtiquette(f, l); cumul += l.winnings; if (l.success) touche++; arDit(`${fmtN(cumul)} ${Kit.icone('jeton', 24)}`, `${arPl(touche, 'touche')}, flèche ${j + 1} sur ${n}`, 'coup'); };
      if (deux || AR.passe) { E.fl.push(f); impact(); await s.piste(ms(130), () => {}); }
      else { const T = arVol(fin, [.55, -5.2, 1.75]); f.p = [.55, -5.2, 1.75]; f.enf = 0; E.fl.push(f); arSon('arc_tir', { v: .28, vitesse: 1.15 }); vols.push(s.piste(210, k => { const v = T(k); f.p = v.p; f.d = v.d; f.r = k * 5; }).then(impact)); await s.piste(ms(lerp(420, 190, Math.min(1, j / 10))), () => {}); }
    }
    await Promise.all(vols); await s.piste(ms(280), () => {}); arFini(d); await s.piste(ms(1900), () => {});
  }
  // 4) on revient au pas de tir ; les flèches restent plantées jusqu'au prochain tir
  if (!ici()) return; AR.en = false; AR.vole = false; AR.passe = false; arControls(); if (S.view !== 'ar') { E.fl = []; return; }
  await s.piste(deux ? 900 : 500, () => {}); if (!ici() || AR.en) return; const o2 = E.o.slice(), b2 = E.b.slice(), f2 = E.f, l2 = E.lueur, u2 = E.flou; a.v = 0; a.d = 0; a.s = 1; a.x = 0; a.y = .5;
  await s.piste(deux ? 1 : 1100, k => { if (!ici()) return; const e = doux(k); E.o = mele(o2, base.o, e); E.b = mele(b2, base.b, e); E.f = lerp(f2, 28, e); E.libre = 1 - e; E.flou = u2 * (1 - e); E.lueur = lerp(l2, l2 * .35, e); a.op = rampe(.45, .8, k); a.y = .5 * (1 - rampe(.45, 1, k)); });
}
function arFini(d, muet) { // résultat affiché, solde mis à jour
  const tt = d.throws && d.throws.length ? d.throws : [d], n = tt.length, g = d.winnings, net = g - d.bet, x = d.totalMult === undefined ? d.multiplier : d.totalMult, t = tt.filter(y => y.success).length;
  AR.hist.unshift({ g: net >= 0 && g > 0, t: n > 1 ? `${t}/${n} ${arX(x)}` : g > 0 ? arX(d.multiplier) : 'À côté' }); AR.hist.length = Math.min(AR.hist.length, 16); setH($('arHist'), AR.hist.map((h, i) => `<i class="${h.g ? 'oui' : 'non'}${i ? '' : ' neuf'}">${h.t}</i>`).join(''));
  if (S.view === 'ar') {
    const jeton = Kit.icone('jeton', 17); if (n === 1) arDit(g > 0 ? arX(d.multiplier) : 'À côté', g > 0 ? net > 0 ? `+${fmtN(net)} ${jeton}` : net ? `Tu récupères ${fmtN(g)} sur ${fmtN(d.bet)} ${jeton}` : 'Mise rendue' : `${fmtN(d.bet)} ${jeton} perdus`, net > 0 ? 'gagne' : g > 0 ? 'moyen' : 'perdu');
    else arDit(`${net > 0 ? '+' : net < 0 ? '−' : ''}${fmtN(Math.abs(net))} ${Kit.icone('jeton', 28)}`, `${arPl(t, 'touche')} sur ${n}, ${arX(x)} en tout`, net > 0 ? 'gagne' : 'moyen');
    if (!muet) { if (net > 0) { Sons.joue(x < 3 ? 'gain_petit' : x < 10 ? 'gain_moyen' : x < 50 ? 'gain_gros' : 'gain_enorme'); Kit.pieces($('arStatus'), null, Math.min(22, 6 + Math.round(x))); } else if (!g) Sons.joue('perte', { v: .8 }); }
  } arSolde();
}
