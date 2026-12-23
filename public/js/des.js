'use strict';
/* =====================================================================
   DES.JS — les Dés (#dc-screen) : quatre dés à dix faces en résine rubis sur une piste de feutre et de cuir
   Le serveur tire le nombre (0,00 à 99,99). Les deux grands dés montrent l'entier, les deux petits les centièmes.
   - Trajectoires : vraie physique, calculée d'avance (img/dc/jets.bin, 8 lancers) ; seuls les chiffres gravés changent.
   - Dés : lancer de rayons dans un shader (réfraction, absorption, chiffres dorés vus à travers la résine).
   - Mode léger ou pas de WebGL 2 : mêmes dés, en images (img/dc/repos.webp).
   ===================================================================== */
const Des3D = (() => {
  const IMG = '/img/dc/', V = (document.currentScript.src.split('?')[1] || '').replace(/^/, '?');
  const POS = [[-3.05, 0, .70], [-.90, 0, .70], [1.30, 0, .55], [3.02, 0, .55]], IW = 1080, IH = 864, TX = .225, TY = .18; // place des dés ; image de la piste et champ de sa caméra
  const JETS = [[52, [6, 4, 8, 5]], [58, [2, 4, 7, 7]], [47, [8, 9, 7, 1]], [65, [4, 2, 7, 9]], [55, [2, 7, 9, 2]], [60, [6, 6, 4, 0]], [54, [2, 7, 5, 1]], [49, [3, 8, 8, 9]]]; // images à 60 i/s, face du dessus à l'arrivée
  const PHI = 41.5 * Math.PI / 180, N = [0, 1, 2, 3, 4].map(i => [Math.cos(i * 1.2566370614) * Math.cos(PHI), Math.sin(i * 1.2566370614) * Math.cos(PHI), Math.sin(PHI)]), BASE = [1, 7, 3, 9, 5, 8, 2, 6, 0, 4];
  const EL = 56 * Math.PI / 180, SE = Math.sin(EL), CE = Math.cos(EL), DIST = 9.3 * 80 / 36, CAM = [0, .55 - CE * DIST, .3 + SE * DIST];
  const VS = `#version 300 es
in vec2 a; void main() { gl_Position = vec4(a, 0., 1.); }`;
  const FS = `#version 300 es
precision highp float; precision highp int;
uniform vec4 uV; uniform vec4 D[4]; uniform mat3 M[4]; uniform int C[4]; uniform float uLod, uJ, uN; uniform int uAA; uniform sampler2D T, A; out vec4 O;
const vec3 N[5] = vec3[5](${N.map(n => `vec3(${n.map(v => v.toFixed(7)).join(',')})`).join(',')});
const int B[10] = int[10](${BASE.join(',')});
const vec3 CP = vec3(${CAM.map(v => v.toFixed(6)).join(',')}), F = vec3(0., ${CE.toFixed(7)}, ${(-SE).toFixed(7)}), U = vec3(0., ${SE.toFixed(7)}, ${CE.toFixed(7)});
const vec3 K = vec3(-.106, -.290, .951); const float ETA = 1.53; const vec3 SIG = vec3(.42, 4.6, 3.3);
vec3 lin(vec3 c) { return c * c * (c * .3 + .7); }
bool dalle(vec3 o, vec3 d, out float a, out float b, out int fa, out int fb) {
  a = -1e9; b = 1e9; fa = fb = 0;
  for (int i = 0; i < 5; i++) { float p = dot(N[i], o), q = dot(N[i], d); q = abs(q) < 1e-6 ? 1e-6 : q; float s = q > 0. ? 1. : -1., t1 = (-s - p) / q, t2 = (s - p) / q; if (t1 > a) { a = t1; fa = q > 0. ? i + 5 : i; } if (t2 < b) { b = t2; fb = q > 0. ? i : i + 5; } }
  return a < b;
}
vec3 sol(vec2 p) { vec3 r = vec3(p, 0.) - CP; float z = dot(r, F); vec2 n = vec2(r.x / (z * ${TX}), dot(r, U) / (z * ${TY})); return lin(textureLod(T, vec2(.5 + .5 * n.x, .5 - .5 * n.y), 1.).rgb); }
// ombre rubis des dés sur le feutre : la lumière traverse la résine et se colore
vec3 ombre(vec3 p) {
  vec3 T_ = vec3(1.);
  for (int k = 0; k < 4; k++) {
    vec3 c = D[k].xyz - p; float s = D[k].w, l = dot(c, K); if (dot(c, c) - l * l > s * s * 4.6) continue; vec3 m = vec3(0.); vec3 o = (-c * M[k]) / s;
    for (int j = 0; j < 4; j++) { vec3 L = normalize(K + vec3(float(j & 1) - .5, float(j >> 1) - .5, 0.) * .15) * M[k]; float a, b; int e, f; float h = dalle(o, L, a, b, e, f) && b > 0. ? (b - max(a, 0.)) * s : 0.; m += mix(vec3(1.), exp(-h * vec3(.62, 4.2, 3.6)) * .80 + vec3(.05, 0., .002) * smoothstep(.5, 1.6, h), smoothstep(0., .25, h)); }
    T_ *= m * .25; float r = length(c.xy) / s; T_ *= 1. - .68 * exp(-r * r * .95) * exp(-max(0., c.z - s) * 1.6 / s);
  }
  return T_;
}
vec3 salle(vec3 d) { // ce que reflètent les dés : une suspension chaude, une bande de lumière au fond, un rebond froid à gauche
  vec3 c = mix(vec3(.006, .012, .014), vec3(.050, .034, .022), smoothstep(-.3, .9, d.z)); float k = dot(d, K);
  if (k > 0.) { vec2 q = vec2(d.x + .106 * k, d.y + .29 * k) / k; c += vec3(11., 8.4, 5.6) * smoothstep(.36, .25, abs(q.x)) * smoothstep(.24, .15, abs(q.y)); }
  c += vec3(2.6, 1.7, .95) * smoothstep(.16, .05, abs(d.z - .50)) * smoothstep(.25, .8, d.y); c += vec3(.30, .85, 1.) * .9 * smoothstep(.16, .04, abs(d.x + .84)) * smoothstep(.0, .3, d.z); return c;
}
vec3 monde(vec3 p, vec3 d) { if (d.z < -.02) { vec3 q = p + d * (-p.z / d.z); return sol(q.xy) * 1.25 * (.35 + .65 * ombre(q)); } return salle(d); }
float chiffre(int k, int f, vec3 p, out vec3 g) {
  vec3 n = f < 5 ? N[f] : -N[f - 5], u = vec3(0., 0., f < 5 ? 1. : -1.); u = normalize(u - n * dot(u, n)); vec3 r = cross(u, n); vec2 q = vec2(dot(p, r), dot(p, u) + .235) / 1.42 + .5; g = vec3(0.);
  if (q.x < .02 || q.x > .98 || q.y < .02 || q.y > .98) return 0.; float d = float((B[f] + C[k]) % 10); vec2 t = vec2((d + q.x) * .1, 1. - q.y); const vec2 e = vec2(.0022, .022);
  float m = textureLod(A, t, uLod).r; g = r * (textureLod(A, t - vec2(e.x, 0.), uLod).r - textureLod(A, t + vec2(e.x, 0.), uLod).r) - u * (textureLod(A, t - vec2(0., e.y), uLod).r - textureLod(A, t + vec2(0., e.y), uLod).r); return smoothstep(.36, .64, m);
}
vec3 de(int k, vec3 ro, vec3 rd, float t, int f) {
  float s = D[k].w; mat3 R = M[k]; vec3 o = ((ro - D[k].xyz) * R) / s, d = rd * R, p = o + d * t, n = f < 5 ? N[f] : -N[f - 5], g;
  float m = chiffre(k, f, p, g); vec3 nb = n; float ar = 0.; // arêtes : un biseau très fin accroche la lumière
  for (int j = 0; j < 5; j++) { if (j == f % 5) continue; float q = dot(N[j], p), e = 1. - abs(q), w = 1. - smoothstep(.0, .055, e); nb += N[j] * sign(q) * w * .75; ar = max(ar, w); }
  nb = normalize(nb + g * .55 * (1. - ar)); float co = max(0., -dot(d, nb)), Fr = .044 + .956 * pow(1. - co, 5.); vec3 wp = ro + rd * t * s, wn = R * nb;
  vec3 rf = salle(reflect(rd, wn)); vec3 c = rf * Fr; float haut = max(0., dot(wn, K));
  if (m > .001) { vec3 or_ = vec3(1., .58, .19) * (rf * .55 + .05 + .62 * haut + uN * .45) * mix(.34, 1.06, smoothstep(.72, .97, wn.z)); c = mix(c, or_, m); }
  float thr1 = (1. - Fr) * (1. - m); if (thr1 < .01) return c; vec3 th = vec3(thr1); d = refract(d, normalize(mix(n, nb, .6)), 1. / ETA); if (d == vec3(0.)) return c;
  vec3 Lk = K * R; c += th * vec3(.030, .0004, .0012) * (.35 + haut) + th * ar * vec3(.15, .010, .012) * (.2 + haut); p -= n * .0004;
  for (int b = 0; b < 5; b++) {
    float a, z; int e, h; dalle(p, d, a, z, e, h); vec3 q = p + d * z, nn = h < 5 ? N[h] : -N[h - 5]; th *= exp(-z * s * SIG);
    c += th * vec3(.125, .002, .005) * (1. - exp(-z * s * .9)) * (.55 + .45 * q.z * Lk.z); // la résine diffuse un peu de lumière
    float m2 = chiffre(k, h, q, g); c += th * m2 * vec3(.36, .16, .035) * (.22 + .6 * max(0., dot(-nn, Lk)) + uN * .3); th *= 1. - m2;
    vec3 x = refract(d, -nn, ETA); float ci = abs(dot(d, nn));
    if (x != vec3(0.)) { float f2 = .044 + .956 * pow(1. - abs(dot(x, nn)), 5.); c += th * (1. - f2) * monde(D[k].xyz + R * q * s, R * x); th *= f2; }
    if (max(th.r, max(th.g, th.b)) < .02) break; d = reflect(d, nn); p = q - nn * .0004;
  }
  return c;
}
vec3 vue(vec2 px) {
  vec2 uv = uV.xy + px * uV.zw, n = vec2(uv.x * 2. - 1., 1. - uv.y * 2.); vec3 rd = normalize(F + vec3(n.x * ${TX}, 0., 0.) + U * n.y * ${TY}); float best = 1e9, tn = 0.; int ik = -1, fc = 0;
  for (int k = 0; k < 4; k++) { vec3 oc = CP - D[k].xyz; float s = D[k].w, b = dot(oc, rd); if (dot(oc, oc) - b * b > s * s * 2.32) continue; float a, z; int e, f; if (dalle((oc * M[k]) / s, rd * M[k], a, z, e, f) && a * s < best) { best = a * s; tn = a; ik = k; fc = e; } }
  if (ik < 0) { vec3 q = CP + rd * (-CP.z / rd.z), c = lin(texture(T, uv).rgb) * uJ; if (q.y < 2.95) { c *= ombre(q); float w = length((q.xy - vec2(-.02, -.05)) * vec2(.24, .62)); c *= 1. + uN * .55 * exp(-w * w * 1.3); c += uN * vec3(.030, .018, .006) * exp(-w * w * 1.3); } return c; }
  vec3 c = de(ik, CP, rd, tn, fc) * (.72 + .28 * uJ); c *= 1.12; return (c * (2.51 * c + .03)) / (c * (2.43 * c + .59) + .14);
}
void main() { vec3 c = vec3(0.); int n = uAA; for (int i = 0; i < n; i++) for (int j = 0; j < n; j++) { vec3 v = vue(gl_FragCoord.xy * vec2(1., -1.) + vec2(0., uV.w < 0. ? 0. : 0.) + (vec2(float(i), float(j)) + .5) / float(n) - vec2(.5, .5)); c += min(v, vec3(1.)); } c /= float(n * n); O = vec4(pow(c, vec3(1. / 2.2)), 1.); }`;
  const charge = src => new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = src + V; });
  let jets = null; // Int16Array découpé par lancer
  const chargeJets = () => fetch(IMG + 'jets.bin' + V).then(r => { if (!r.ok) throw new Error('jets'); return r.arrayBuffer(); }).then(b => { const a = new Int16Array(b); let o = 0; jets = JETS.map(([n, f]) => { const j = { n, f, a: a.subarray(o, o + n * 28) }; o += n * 28; return j; }); });
  const mat = q => { const [x, y, z, w] = q; return [1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w), 2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w), 2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y)]; };
  // pose « modèle » : la face 0 vers le haut, son chiffre droit pour le joueur
  const DROIT = (() => { const n = N[0], u = [-n[2] * n[0], -n[2] * n[1], 1 - n[2] * n[2]], l = Math.hypot(...u); u.forEach((v, i) => { u[i] = v / l; }); const r = [u[1] * n[2] - u[2] * n[1], u[2] * n[0] - u[0] * n[2], u[0] * n[1] - u[1] * n[0]]; return [r[0], u[0], n[0], r[1], u[1], n[1], r[2], u[2], n[2]]; })(); // colonnes = images de x, y, z

  function chiffres() { // planche des dix chiffres (blanc sur noir, un peu floue : elle sert aussi de relief)
    const c = document.createElement('canvas'), h = 160; c.width = h * 10; c.height = h; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, c.width, h); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.font = `800 ${h * .92}px Bricolage, Inter, sans-serif`; try { g.filter = 'blur(1.6px)'; } catch (e) {}
    for (let i = 0; i < 10; i++) { g.fillText(i, h * (i + .5), h * .82); if (i === 6 || i === 9) g.fillRect(h * (i + .32), h * .885, h * .36, h * .05); } return c;
  }

  /** Monte la scène dans une boîte. o.arrive(lancer) à la fin d'un jet. */
  function monte(boite, o = {}) {
    let cv = document.createElement('canvas'); const fixe = document.createElement('canvas'); cv.className = 'dc-toile'; fixe.className = 'dc-toile'; let gl = null, pertes = 0, loc = {}, piste = null, repos = null, vivant = false, W = 0, H = 0, vue = null, raf = 0, joue = null, t0 = 0, cible = [4, 7, 3, 2], eclat = 0, eclatVers = 0, jour = 1, perdu = false, dernier = -1, etat = [], essai = false, qual = 1, lent = 0, avant = 0;
    boite.prepend(fixe, cv); const leger = () => Kit.calme() || !gl || perdu;
    const place = () => POS.forEach(([x, y, s], k) => { etat[k] = { p: [x, y, s], m: DROIT, c: (cible[k] - BASE[0] + 10) % 10 }; });
    function prepare() {
      try { gl = cv.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' }); } catch (e) { gl = null; } if (!gl) return;
      const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
      try {
        const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); gl.useProgram(p);
        gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); const a = gl.getAttribLocation(p, 'a'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
        ['uV', 'D', 'M', 'C', 'uLod', 'uJ', 'uN', 'uAA', 'T', 'A'].forEach(n => { loc[n] = gl.getUniformLocation(p, n); });
        [piste, chiffres()].forEach((im, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); });
        gl.uniform1i(loc.T, 0); gl.uniform1i(loc.A, 1);
      } catch (e) { console.warn('Dés : images à la place du WebGL.', e); gl = null; }
    }
    const surveille = () => cv.addEventListener('webglcontextlost', e => { if (e.target !== cv) return; e.preventDefault(); perdu = true; pertes++; bascule(); }); surveille(); // scène reprise par le téléphone : images en attendant, refaite à la prochaine ouverture
    // cadrage : la piste couvre la boîte, la rangée de dés reste aux deux tiers de la hauteur
    function mesure() {
      const r = boite.getBoundingClientRect(); if (!r.width) return false; W = r.width; H = r.height; const e = Math.max(W / IW, H / IH), w = W / (IW * e), h = H / (IH * e), yDes = .5 - .5 * ((-.6 * SE + .2 * CE) / DIST) / TY;
      vue = { x: (1 - w) / 2, y: Math.max(0, Math.min(1 - h, yDes - h * Math.max(.47, Math.min(.60, .47 + (H / W - .58) * .6)))), w, h }; return true;
    }
    function taille(c, k) { const w = Math.round(W * k), h = Math.round(H * k); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } }
    function trace(fin) {
      if (!vue && !mesure()) return; if (leger()) return traceImage();
      const dpr = devicePixelRatio || 1, k = fin ? Math.min(2.5, Math.max(1.5, dpr)) : Math.min(2, Math.max(1, dpr)) * qual; taille(cv, k); gl.viewport(0, 0, cv.width, cv.height);
      gl.uniform4f(loc.uV, vue.x, vue.y + vue.h, vue.w / cv.width, vue.h / cv.height); const D = [], M = [], C = []; etat.forEach((e, i) => { D.push(...e.p, POS[i][2]); M.push(...e.m); C.push(e.c); });
      gl.uniform4fv(loc.D, D); gl.uniformMatrix3fv(loc.M, false, M); gl.uniform1iv(loc.C, C); gl.uniform1f(loc.uLod, Math.max(0, Math.log2(160 / (.72 * cv.width / (9.3 * vue.w))))); gl.uniform1f(loc.uJ, jour); gl.uniform1f(loc.uN, eclat); gl.uniform1i(loc.uAA, fin ? 2 : 1); gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    // version en images : la piste, puis les quatre dés découpés dans des rendus identiques
    function traceImage() {
      if (!piste) return; const k = Math.min(2, devicePixelRatio || 1); taille(fixe, k); const g = fixe.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(piste, vue.x * IW, vue.y * IH, vue.w * IW, vue.h * IH, 0, 0, fixe.width, fixe.height);
      if (repos && !joue) { const e = fixe.width / (vue.w * IW), c = 250; POS.forEach((p, i) => { const x = CASES[i]; g.drawImage(repos, cible[i] * c, i * c, c, c, (x[0] - vue.x * IW) * e, (x[1] - vue.y * IH) * e, c * e, c * e); }); }
    }
    const CASES = POS.map(([x, y, s]) => { const z = DIST - 0, px = x, py = (y - .55) * SE + (s - .3) * CE, pz = DIST + (y - .55) * CE - (s - .3) * SE; return [Math.round((.5 + .5 * px / (pz * TX)) * IW - 125), Math.round((.5 - .5 * py / (pz * TY)) * IH - 115)]; });
    function bascule() { if (!gl && piste && !essai && !document.documentElement.classList.contains('leger')) { essai = true; prepare(); } const l = leger(); cv.style.display = l ? 'none' : ''; fixe.style.display = l ? '' : 'none'; if (l && !repos) charge(IMG + 'repos.webp').then(i => { repos = i; if (vivant) trace(true); }).catch(() => {}); }
    /* ----- animation ----- */
    const lerp = (a, b, k) => a + (b - a) * k;
    function image(t) {
      raf = 0; if (!vivant) return; if (!t0) t0 = t; let bouge = false;
      if (joue) {
        const s = (t - t0) / 1000;
        if (joue.prend) { const k = Math.min(1, s / .17), e = k * k; etat.forEach((d, i) => { d.p = [joue.de[i][0] * (1 - .35 * e), joue.de[i][1] - 7.5 * e, joue.de[i][2] + 1.8 * e * (1 - e) * 4 * .5 + e]; d.m = tourne(joue.dm[i], -e * 2.4); }); if (k >= 1 && joue.suite) { const c = joue.suite; joue = null; demarre(c, t); } bouge = true; }
        else {
          const j = joue.j, q = joue.t + s * 60, a = Math.min(j.n - 1, Math.floor(q)), b = Math.min(j.n - 1, a + 1), f = Math.min(1, q - a);
          for (let i = 0; i < 4; i++) { const o1 = (a * 4 + i) * 7, o2 = (b * 4 + i) * 7, d = etat[i], z = j.a; d.p = [0, 1, 2].map(c => lerp(z[o1 + c], z[o2 + c], f) / 2000); let u = [3, 4, 5, 6].map(c => z[o1 + c] / 32000), v = [3, 4, 5, 6].map(c => z[o2 + c] / 32000); if (u.reduce((x, y, c) => x + y * v[c], 0) < 0) v = v.map(y => -y); let w = u.map((y, c) => lerp(y, v[c], f)); const l = Math.hypot(...w); d.m = mat(w.map(y => y / l)); }
          if (!joue.vu && q >= joue.pose) { joue.vu = true; if (o.arrive) o.arrive(joue.c); }
          bouge = q < j.n - 1; if (!bouge) joue = null;
        }
        // téléphone lent : on baisse un peu la finesse pendant le mouvement
        if (avant && t - avant > 26) { if (++lent > 5 && qual > .55) { qual *= .82; lent = 0; } } avant = t;
      } else avant = 0;
      if (Math.abs(eclat - eclatVers) > .004) { eclat += (eclatVers - eclat) * .14; bouge = true; } else eclat = eclatVers;
      trace(!bouge); if (bouge) raf = requestAnimationFrame(image); else t0 = 0;
    }
    const go = () => { if (!raf && vivant) raf = requestAnimationFrame(image); };
    const tourne = (m, a) => { const c = Math.cos(a), s = Math.sin(a), r = m.slice(); for (let k = 0; k < 3; k++) { const y = m[k * 3 + 1], z = m[k * 3 + 2]; r[k * 3 + 1] = y * c - z * s; r[k * 3 + 2] = y * s + z * c; } return r; };
    function demarre(c, t) { // c = les quatre chiffres : on grave chaque dé pour que la face du dessus soit la bonne
      let n; do n = Math.floor(Math.random() * jets.length); while (n === dernier && jets.length > 1); dernier = n; const j = jets[n]; cible = c; for (let i = 0; i < 4; i++) etat[i].c = (c[i] - BASE[j.f[i]] + 10) % 10; joue = { j, t: 4, c, pose: j.n - 7 }; t0 = t || 0; eclat = 0; if (o.roule) o.roule(j); go();
    }
    const api = {
      pret: null,
      ouvre() { if (perdu && pertes < 9) { cv = toileNeuve(cv); surveille(); gl = null; perdu = essai = false; } vivant = true; mesure(); bascule(); place(); joue = null; eclat = eclatVers = 0; t0 = 0; if (piste) { trace(true); go(); } },
      ferme() { vivant = false; cancelAnimationFrame(raf); raf = 0; joue = null; },
      /** le joueur ramasse les dés (en attendant la réponse du serveur) */
      prend() { eclatVers = 0; if (!vivant || leger() || !jets) return; joue = { prend: true, de: etat.map(e => e.p.slice()), dm: etat.map(e => e.m.slice()) }; t0 = 0; go(); },
      /** le résultat est connu : [dizaines, unités, dixièmes, centièmes] */
      lance(c) {
        if (!vivant || leger() || !jets) { cible = c; place(); joue = null; if (vivant) trace(true); fixe.classList.remove('neuf'); fixe.offsetWidth; fixe.classList.add('neuf'); setTimeout(() => { if (o.arrive) o.arrive(c); }, 120); return; }
        if (joue && joue.prend) joue.suite = c; else demarre(c);
      },
      /** repose tout de suite les dés sur un nombre */
      pose(c) { cible = c; joue = null; t0 = 0; place(); if (vivant) { if (raf) { cancelAnimationFrame(raf); raf = 0; } trace(true); } },
      eclaire(v) { eclatVers = v; if (vivant && !leger()) go(); }, enJeu: () => !!joue, bascule() { bascule(); if (vivant) trace(true); }, get cv() { return cv; }, fixe, _etat: () => ({ gl: !!gl, qual, vue, CASES })
    };
    new ResizeObserver(() => { if (vivant && mesure() && !joue) trace(true); }).observe(boite);
    place(); api.pret = Promise.all([charge(IMG + 'piste.webp'), chargeJets(), document.fonts && document.fonts.load ? document.fonts.load('800 100px Bricolage', '0123456789').catch(() => {}) : 0]).then(([p]) => { piste = p; bascule(); if (vivant) { mesure(); trace(true); } boite.classList.add('pret'); });
    return api;
  }
  return { monte };
})();

/* ---------- Le jeu : réglage de la chance, lancer, résultat ---------- */
const DC = { mise: null, scene: null, chance: 49.5, vol: false, res: null, solde: null, t: 0, hist: [] };
const dcFr = (v, d = 2) => Number(v).toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d });
const dcX = v => '×' + (v >= 1000 ? Math.round(v).toLocaleString('fr-FR') : dcFr(v));
const dcEtat = () => { const chance = Math.round(Math.max(.01, Math.min(98, DC.chance)) * 100) / 100, over = !!S.dcOver, mult = Math.round(.985 / chance * 100 * 10000) / 10000; return { chance, over, mult, amount: DC.mise ? DC.mise.valeur() : 0, seuil: over ? (9999 - Math.round(chance * 100)) / 100 : chance }; }; // mêmes formules que le serveur
function dcPaint(sauf) {
  const e = dcEtat(), pos = e.over ? 100 - e.chance : e.chance, r = $('dcRegle').style, gain = Math.floor(e.amount * e.mult);
  r.setProperty('--p', pos); r.setProperty('--a', e.over ? pos : 0); r.setProperty('--b', e.over ? 100 : pos);
  [['dcUnder', false], ['dcOver', true]].forEach(([i, o]) => { $(i).classList.toggle('on', e.over === o); $(i).setAttribute('aria-pressed', e.over === o); });
  $('dcUnder').querySelector('b').textContent = dcFr(e.chance); $('dcOver').querySelector('b').textContent = dcFr((9999 - Math.round(e.chance * 100)) / 100);
  const s = $('dcSlider'); if (sauf !== s) s.value = pos; s.setAttribute('aria-valuetext', `${dcFr(e.chance)} % de chances`);
  if (sauf !== $('dcChance')) $('dcChance').value = e.chance; $('dcMult').textContent = dcX(e.mult);
  setH($('dcRollBtn'), `<span>Lancer les dés</span><small>${e.amount ? `${fmtN(e.amount)} pour toucher ${fmtN(gain)}` : 'Choisis ta mise'} ${Kit.icone('jeton', 15)}</small>`);
  if (!DC.vol && !$('dcStatus').dataset.r) $('dcStatus').innerHTML = `<span>${e.over ? 'Gagné au-dessus de' : 'Gagné en dessous de'} <b>${dcFr(e.seuil)}</b></span>`;
}
function dcInit() {
  if (!S.dcInited) {
    S.dcInited = true; S.dcOver = false; DC.mise = Kit.mise($('dcMise'), { id: 'dcBet', defaut: 50, onChange: () => dcPaint() });
    const cote = o => { if (S.dcOver === o) return; S.dcOver = o; dcOublie(); dcPaint(); }; $('dcUnder').onclick = () => cote(false); $('dcOver').onclick = () => cote(true);
    const s = $('dcSlider'), c = $('dcChance'); let cran = 0;
    s.addEventListener('input', () => { const v = Math.max(S.dcOver ? 2 : 1, Math.min(S.dcOver ? 99 : 98, +s.value)); if (v !== +s.value) s.value = v; DC.chance = S.dcOver ? 100 - v : v; dcOublie(); dcPaint(s); const n = Math.round(+s.value / 2); if (n !== cran) { cran = n; Sons.joue('tic', { v: .22, vitesse: 1.5 }); } });
    ['pointerdown', 'pointerup', 'pointercancel', 'blur'].forEach(ev => s.addEventListener(ev, () => $('dcRegle').classList.toggle('tenu', ev === 'pointerdown')));
    c.addEventListener('input', () => { const v = parseFloat(c.value.replace(',', '.')); if (v > 0) { DC.chance = v; dcOublie(); dcPaint(c); } }); c.addEventListener('blur', () => dcPaint()); c.addEventListener('focus', () => c.select()); c.addEventListener('keydown', e => { if (e.key === 'Enter') c.blur(); });
    const suite = window.soldeVers; if (suite) window.soldeVers = v => { if (DC.vol && S.view === 'dc') DC.solde = v; else suite(v); }; // le solde ne bouge à l'écran qu'une fois les dés arrêtés
    Bus.sur('vue', v => { if (v === 'dc') return; dcFini(true); if (DC.scene) DC.scene.ferme(); }); Bus.sur('leger', () => { if (S.view === 'dc' && DC.scene) DC.scene.bascule(); });
    DC.scene = Des3D.monte($('dcScene'), { arrive: () => dcFini(), roule: () => { Sons.joue('des_roule', { delai: .06 }); } });
  }
  dcPaint(); DC.scene.ouvre(); socket.emit('pf-hash', { roomCode: S.code });
}
const dcOublie = () => { const s = $('dcStatus'); if (s.dataset.r) { delete s.dataset.r; s.className = 'dc-dit'; $('dcRegle').classList.remove('vu'); DC.scene.eclaire(0); } }; // on change un réglage : le dernier résultat s'efface
function dcRoll() {
  const e = dcEtat(); if (!e.amount) return czToast('Entre une mise valide.'); if (e.amount > S.balance) { Sons.joue('refus', { v: .6 }); return czToast('Pas assez de jetons.'); }
  if (DC.vol) { if (!DC.res) return; dcFini(); } // les dés roulent encore : on montre le résultat et on relance
  dcOublie(); DC.vol = true; DC.res = null; DC.solde = null; $('dcStatus').innerHTML = ''; $('dcScene').classList.add('roule'); Sons.joue('des_secoue', { v: .55, vitesse: 1.25 }); DC.scene.prend();
  socket.emit('dc-roll', { roomCode: S.code, amount: e.amount, chance: e.chance, over: e.over }); clearTimeout(DC.t); DC.t = setTimeout(() => { if (DC.vol && !DC.res) dcFini(true); }, 6000); // coupure réseau : on ne reste jamais bloqué
}
socket.on('error-message', () => { if (DC.vol && !DC.res) dcFini(true); });
socket.on('dc-result', d => {
  $('dcProof').innerHTML = `Graine révélée : <code>${esc(d.proof.seed)}</code><br>Son empreinte SHA-256, publiée avant le lancer : <code>${esc(d.proof.hash)}</code><br>Résultat = HMAC-SHA256(graine, « dice:${d.proof.n} ») ÷ 2^52.<br>Prochaine empreinte : <code>${esc(d.nextHash)}</code>`;
  const n = Math.round(d.roll * 100), c = [1000, 100, 10, 1].map(p => Math.floor(n / p) % 10); if (S.view !== 'dc' || !DC.vol) { DC.res = d; DC.vol = true; if (DC.scene) DC.scene.pose(c); return dcFini(true); }
  DC.res = d; DC.chiffres = c; DC.scene.lance(c); setTimeout(() => { if (DC.res === d) dcFini(); }, 3200); // onglet au ralenti : le résultat arrive quand même
});
// les dés sont arrêtés
function dcFini(muet) {
  if (!DC.vol) return; const d = DC.res; DC.vol = false; DC.res = null; clearTimeout(DC.t); $('dcScene').classList.remove('roule');
  if (DC.solde !== null) { const v = DC.solde; DC.solde = null; if (window.soldeVers) soldeVers(v); }
  if (!d) { DC.scene.pose(DC.chiffres || [4, 7, 3, 2]); return dcPaint(); }
  DC.hist.unshift({ g: d.win, n: d.roll }); DC.hist.length = Math.min(DC.hist.length, 24); setH($('dcHist'), DC.hist.map((h, i) => `<i class="${h.g ? 'oui' : 'non'}${i ? '' : ' neuf'}" title="${h.g ? 'Gagné' : 'Perdu'}">${dcFr(h.n)}</i>`).join(''));
  const s = $('dcStatus'), r = $('dcRegle'); s.dataset.r = 1; s.className = 'dc-dit vu ' + (d.win ? 'oui' : 'non'); s.innerHTML = `<strong>${dcFr(d.roll)}</strong><span>${d.win ? `<b>+${fmtN(d.net)}</b> ${Kit.icone('jeton', 17)}` : `Il fallait ${d.over ? 'plus' : 'moins'} de ${dcFr(d.target)}`}</span>`;
  r.style.setProperty('--r', d.roll); r.classList.remove('vu', 'oui', 'non'); r.offsetWidth; r.classList.add('vu', d.win ? 'oui' : 'non'); DC.scene.eclaire(d.win ? 1 : 0);
  if (muet === true) return; if (!d.win) return Sons.joue('perte', { v: .8 });
  Sons.joue(d.mult < 3 ? 'gain_petit' : d.mult < 10 ? 'gain_moyen' : d.mult < 50 ? 'gain_gros' : 'gain_enorme'); if (d.mult >= 1.5) Kit.pieces(s, null, Math.min(22, 5 + Math.round(d.mult)));
}
