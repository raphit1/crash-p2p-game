'use strict';
/* =====================================================================
   PLINKO-MOTEUR.JS — le plateau commun aux deux Plinko (en direct : js/jeux/pd.js · solo : js/jeux2.js)
   -------------------------------------------------------------------
   Le cadre, la laque, les picots, les cases et les billes sont modélisés et éclairés dans Blender (Cycles), puis
   assemblés ici en WebGL. La lumière (cases qui s'allument, picots éclairés par en dessous) est ajoutée par-dessus.
   La case d'arrivée vient TOUJOURS du serveur. La chute est une vraie simulation (gravité, chocs, frottement, rotation) :
   on rejoue les rebonds jusqu'à ce qu'ils mènent à la bonne case, puis on cale la durée sur l'heure du serveur.

     const p = Plinko.cree(boite, { theme: 'pd'|'pk', rangs: 12, risque: 'medium', horloge: () => Date.now(), arrive(b){} })
     p.regle({ rangs, risque })            redessine le plateau
     p.lache({ t0, pas, duree, cases:[…], mults:[…], c, s, moi, rangs, risque })   c = couleur 0…7, 8 = acier ; s = matière de la boutique (skins.js)
     p.marche(true|false) · p.vide() · p.enVol() · p.detruit()
     Plinko.bille(c, taille, s)            → image d'une bille (HTML)
     Plinko.texte(m, court) · Plinko.chaleur(m) 0 (froid) … 1 (brûlant) · Plinko.commandes(boite, {...})  voir plus bas
   Unités du plateau : 1 = écart entre deux picots, y vers le bas depuis la première rangée.
   ===================================================================== */
const Plinko = (() => {
  const IMG = '/img/pd/', V = typeof document === 'undefined' ? '' : (document.currentScript.src.split('?')[1] || '').replace(/^/, '?');
  const clamp = (x, a, b) => x < a ? a : x > b ? b : x, lerp = (a, b, k) => a + (b - a) * k, doux = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
  const ST = Math.sin(25 * Math.PI / 180), CT = Math.cos(25 * Math.PI / 180); // caméra penchée de 25° : on voit le dessus des picots
  const hasard = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

  /* =====================================================================
     1. LA CHUTE
     ===================================================================== */
  const RP = .125, RB = .25, TOUCHE = RP + RB, G = 30, DT = 1 / 120, ZB = .29;
  // simule une chute vers la case K (0…n). Renvoie { P: [x, y, angle…] tous les DT, C: chocs [instant, rangée, picot, force], n: instant d'arrivée }
  function simule(n, K, dy, bac, H) {
    const bits = Array.from({ length: n }, (_, i) => i < K ? 1 : 0); for (let i = n - 1; i > 0; i--) { const j = Math.floor(H() * (i + 1)); [bits[i], bits[j]] = [bits[j], bits[i]]; }
    const P = [], C = []; let k = 0, s = [(H() - .5) * .1, -1.5, (H() - .5) * .3, 1.4, H() * 6.28, (H() - .5) * 5]; // x y vx vy angle rotation
    // un choc avec le picot (px, py)
    const choc = (s, px, py, biais, ct, i, r, j) => {
      const ex = s[0] - px, ey = s[1] - py, d2 = ex * ex + ey * ey; if (d2 >= TOUCHE * TOUCHE) return false;
      const d = Math.sqrt(d2) || 1e-4; let nx = ex / d, ny = ey / d; s[0] = px + nx * TOUCHE; s[1] = py + ny * TOUCHE;
      const g = (H() - .5) * .34 + biais, cg = Math.cos(g), sg = Math.sin(g), qx = nx * cg - ny * sg, qy = nx * sg + ny * cg; nx = qx; ny = ey < 0 ? -Math.abs(qy) : qy;
      const vn = s[2] * nx + s[3] * ny; if (vn >= 0) return false;
      const e = vn > -.9 ? .12 : .34 + H() * .26, tx = -ny, ty = nx; let vt = s[2] * tx + s[3] * ty; const gl = vt - s[5] * RB; vt -= gl * .26; s[5] += gl * 1.1; // le frottement fait tourner la bille
      s[2] = nx * -vn * e + tx * vt; s[3] = ny * -vn * e + ty * vt; if (vn < -.7) ct.push(i, r, j, Math.min(1, -vn / 6)); return vn < -.3;
    };
    const avance = s => { s[3] += G * DT; s[0] += s[2] * DT; s[1] += s[3] * DT; s[4] += s[5] * DT; };
    // une rangée : de la porte précédente jusqu'à l'intervalle voulu
    const rang = (s0, r, cible, dir, force) => {
      const s = s0.slice(), pts = [], ct = []; let touche = false; const porte = r * dy + .36 * dy;
      for (let i = 0; i < 150; i++) {
        avance(s);
        for (let q = r ? r - 1 : 0; q <= r; q++) { const py = q * dy; if (Math.abs(s[1] - py) > TOUCHE) continue; const c = (q + 2) / 2, j0 = Math.round(s[0] + c); for (let j = Math.max(0, j0 - 1); j <= Math.min(q + 2, j0 + 1); j++) if (choc(s, j - c, py, q === r && force ? dir * .35 : 0, ct, i, q, j) && q === r) touche = true; }
        pts.push(s[0], s[1], s[4]);
        if (s[1] >= porte) return Math.abs(s[0] - cible) < .5 ? { s, pts, ct, touche } : null;
        if (r && i > 15 && s[1] < (r - 1) * dy - .3) return null;
      }
      return null;
    };
    for (let r = 0; r < n; r++) {
      const dir = bits[r] ? 1 : -1; k += bits[r]; const cible = k - (r + 1) / 2, suite = r + 1 < n ? (bits[r + 1] ? 1 : -1) : 0; let bon = null, ok = null;
      for (let q = 0; q < 44 && !bon; q++) { const c = rang(s, r, cible, dir, q > 8); if (!c) continue; ok = c; if (q > 26) break; const dec = c.s[0] + c.s[2] * .62 * dy / Math.max(2, c.s[3] + 1.5) - cible; if (c.touche && (!suite || dec * suite > .01 && Math.abs(dec) < .42)) bon = c; }
      bon = bon || ok; if (!bon) return null;
      const b = P.length / 3; for (const v of bon.pts) P.push(v); for (let i = 0; i < bon.ct.length; i += 4) C.push([b + bon.ct[i], bon.ct[i + 1], bon.ct[i + 2], bon.ct[i + 3]]); s = bon.s;
    }
    const X = k - n / 2, sol = (n - 1) * dy + bac, vide = []; // dans la case : cloisons, puis fond
    for (let i = 0; i < 240; i++) {
      avance(s); if (s[1] < (n - 1) * dy + TOUCHE) { choc(s, X - .5, (n - 1) * dy, 0, vide, 0, 0, 0); choc(s, X + .5, (n - 1) * dy, 0, vide, 0, 0, 0); }
      if (s[1] > sol - .8 && Math.abs(s[0] - X) > .2) { const e = Math.sign(s[0] - X); s[0] = X + e * .2; if (s[2] * e > 0) s[2] *= -.35; }
      if (s[1] >= sol) { s[1] = sol; P.push(s[0], s[1], s[4]); break; } P.push(s[0], s[1], s[4]);
    }
    return { P: new Float32Array(P), C, n: P.length / 3 - 1, X, sol };
  }
  const MEDIANE = (n, dy) => (.383 * n + .33) * Math.sqrt(dy / .95) / DT; // durée habituelle d'une chute, en pas
  /** réserve de chutes par case : une même chute (ou son reflet dans un miroir) ressert, la pluie de billes ne coûte presque rien */
  function reserve(n, dy, bac, graine = 1) {
    const H = hasard(graine), L = new Map(), PAR_CASE = 14, med = MEDIANE(n, dy);
    return K => {
      const m = Math.min(K, n - K), l = L.get(m) || []; L.set(m, l); let t;
      if (l.length < PAR_CASE) { let mieux = null; for (let i = 0; i < 6; i++) { const c = simule(n, m, dy, bac, H); if (!c) continue; const e = Math.abs(c.n / med - 1); if (!mieux || e < mieux.e) mieux = Object.assign(c, { e }); if (e < .17) break; } if (mieux) l.push(mieux); t = mieux; }
      if (!t) t = l[Math.floor(Math.random() * l.length)]; if (!t) return null;
      return { t, miroir: K !== m || (n === 2 * m && Math.random() < .5) ? -1 : 1 };
    };
  }

  /* =====================================================================
     2. TEXTES ET COULEURS
     ===================================================================== */
  const virg = s => String(s).replace('.', ',');
  const texte = (m, court) => { // 0,27 · 4,4 · 33 · 1 024 · 16k (court = gravé sur la case ; 0,96 reste 0,96 : écrire « 1 » ferait croire que la mise est rendue)
    if (m >= 10000) return Math.round(m / 1000) + 'k'; if (court && m >= 1000) return virg((m / 1000).toFixed(1).replace('.0', '')) + 'k'; if (m >= 1000) return Math.round(m).toLocaleString('fr-FR');
    if (m >= 100 || court && m >= 9.95) return String(Math.round(m)); if (m >= 10) return virg(m.toFixed(1).replace('.0', '')); return virg(court ? (m >= .1 && !(m >= .95 && m < .995) ? m.toFixed(1).replace('.0', '') : m.toFixed(2)) : m.toFixed(2).replace(/\.?0+$/, ''));
  };
  const chaleur = m => clamp((Math.log10(Math.max(m, .1)) + .55) / 2.75, 0, 1);
  const CHAUD = [[0, 150, 192, 238], [.2, 206, 220, 236], [.34, 255, 226, 176], [.55, 255, 172, 84], [.8, 255, 104, 34], [1, 255, 74, 22]]; // de l'acier froid à la braise
  const teinte = k => { let i = 1; while (i < CHAUD.length - 1 && k > CHAUD[i][0]) i++; const a = CHAUD[i - 1], b = CHAUD[i], f = clamp((k - a[0]) / (b[0] - a[0]), 0, 1); return [1, 2, 3].map(q => lerp(a[q], b[q], f) / 255); };
  const css = (c, a = 1) => `rgb(${c.map(v => Math.round(v * 255)).join(' ')} / ${a})`;
  const COULEURS = ['#3d6bff', '#ff8420', '#12bf62', '#f5283d', '#f3e8cc', '#9a45ff', '#12c6e2', '#ffc814', '#c9d2dc'];
  const MOTIFS = ['volutes', 'une bande', 'un point', 'un anneau', 'moitié-moitié', 'une croix', 'deux bandes', 'un triangle', 'acier'];
  const PEAU = s => s && s !== 'resine' && /^[a-z]+$/.test(s) ? `/img/skins/billes/${s}.webp` : null; // même planche que les neuf premières lignes d'atlas.webp
  const bille = (c, taille = 24, s) => `<i class="pl-bille" style="--pb:${taille}px;--pc:${c === 8 ? 8 : c % 8}${PEAU(s) ? `;background-image:url(${PEAU(s)})` : ''}" role="img" aria-label="Bille ${MOTIFS[c === 8 ? 8 : c % 8]}"></i>`;

  if (typeof module !== 'undefined') return { simule, reserve, hasard, MEDIANE, texte, chaleur, teinte };

  /* =====================================================================
     3. LE PEINTRE — une liste d'images à poser, en WebGL 2 (ou en canvas 2D : mode léger, vieux téléphones)
     ===================================================================== */
  // planche d'images : 0-1023 = atlas.webp (Blender), 1024-1535 = lumières dessinées ici, 1536-2047 = textes
  const A = { ombre: [600, 580, 144, 144], picotBas: [824, 580, 72, 72], picotEclat: [900, 580, 72, 72], lueur: [364, 728, 216, 196], col: [364, 580, 230, 144], case: [748, 580, 72, 130],
    halo: [0, 1024, 256, 256], rayons: [256, 1024, 256, 256], anneau: [512, 1024, 256, 256], colonne: [768, 1024, 128, 256], trait: [0, 1290, 128, 32], trainee: [140, 1290, 128, 32], blanc: [290, 1296, 8, 8] };
  const TX = { y: 1536, w: 128, h: 48, col: 8, lig: 10 }, HA = 2688; // 2048-2687 : dix lignes de billes de la boutique, copiées à la demande
  const charge = src => new Promise((ok, ko) => { const i = new Image(); i.onload = () => (i.decode ? i.decode().catch(() => {}) : Promise.resolve()).then(() => ok(i)); i.onerror = () => ko(new Error('image ' + src)); i.src = src + V; });
  const toile = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
  let atlasP = null;
  function atlas() { // une seule fois pour toute la page
    if (atlasP) return atlasP;
    return atlasP = charge(IMG + 'atlas.webp').then(im => {
      const cv = toile(1024, HA), c = cv.getContext('2d'), H = hasard(7); c.drawImage(im, 0, 0);
      const px = (r, f) => { const [x0, y0, w, h] = r, d = c.createImageData(w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = clamp(f((x + .5) / w * 2 - 1, (y + .5) / h * 2 - 1), 0, 1), i = (y * w + x) * 4; d.data[i] = d.data[i + 1] = d.data[i + 2] = 255; d.data[i + 3] = v * 255; } c.putImageData(d, x0, y0); };
      px(A.halo, (x, y) => { const r = Math.hypot(x, y); return r > 1 ? 0 : Math.pow(1 - r, 2.6) * .75 + Math.pow(Math.max(0, 1 - r * 3.4), 2) * .5; });
      const R = Array.from({ length: 34 }, () => [H() * 6.283, .006 + H() * H() * .06, .25 + H() * .75, .35 + H() * .65]); // [angle, largeur, force, longueur]
      px(A.rayons, (x, y) => { const r = Math.hypot(x, y); if (r > 1) return 0; const a = Math.atan2(y, x); let v = 0; for (const [b, l, f, L] of R) { let e = Math.abs(a - b + 9.4248) % 6.2832 - 3.1416; e = Math.abs(e); const w = l * (1 + .5 * r); if (e < w * 3 && r < L) v += f * Math.exp(-e * e / (w * w)) * Math.pow(1 - r / L, 1.3); } return v * smooth(r, .02, .12); });
      px(A.anneau, (x, y) => { const r = Math.hypot(x, y), e = (r - .86) / (r < .86 ? .075 : .04); return Math.exp(-e * e) * (r < 1 ? 1 : 0); });
      px(A.colonne, (x, y) => { const h = (1 - y) / 2; return Math.pow(1 - h, 1.7) * Math.exp(-x * x * (3 + 5 * h)) * smooth(1 - Math.abs(x), 0, .25) * .95; });
      px(A.trait, (x, y) => Math.exp(-y * y * 9) * Math.exp(-x * x * 2.6) * smooth(1 - Math.abs(x), 0, .4));
      px(A.trainee, (x, y) => { const k = (x + 1) / 2; return Math.pow(k, 1.6) * Math.exp(-y * y * 5 / (.35 + .65 * k)) * smooth(1 - x, 0, .14); });
      c.fillStyle = '#fff'; c.fillRect(286, 1292, 16, 16);
      return cv;
    }).catch(e => { atlasP = null; throw e; });
  }
  const smooth = (x, a, b) => doux((x - a) / (b - a));

  const N = 15; // nombres par image : x y l h rot | u0 v0 u1 v1 | r g b a | lumière | libre
  class Liste { constructor(max) { this.t = new Float32Array(max * N); this.n = 0; this.max = max; }
    pose(s, x, y, l, h, rot = 0, r = 1, g = 1, b = 1, a = 1, add = 0) { if (this.n >= this.max || a <= .003) return; const t = this.t; let i = this.n++ * N; t[i++] = x; t[i++] = y; t[i++] = l; t[i++] = h; t[i++] = rot; t[i++] = s[0]; t[i++] = s[1]; t[i++] = s[0] + s[2]; t[i++] = s[1] + s[3]; t[i++] = r; t[i++] = g; t[i++] = b; t[i++] = a; t[i++] = add; } }

  class PeintreGL {
    constructor(cv, at) {
      const gl = cv.getContext('webgl2', { alpha: true, antialias: false, premultipliedAlpha: true, powerPreference: 'high-performance' }); if (!gl) throw new Error('pas de WebGL 2');
      this.gl = gl; this.cv = cv; const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
      const p = this.p = gl.createProgram();
      gl.attachShader(p, sh(gl.VERTEX_SHADER, `#version 300 es
        layout(location=0) in vec2 c;layout(location=1) in vec4 r;layout(location=2) in float a;layout(location=3) in vec4 u;layout(location=4) in vec4 k;layout(location=5) in float l;
        uniform vec2 E,T;out vec2 q;out vec4 v;out float m;void main(){vec2 d=c*r.zw;float s=sin(a),o=cos(a);d=vec2(d.x*o-d.y*s,d.x*s+d.y*o)+r.xy;gl_Position=vec4(d.x/E.x*2.-1.,1.-d.y/E.y*2.,0.,1.);q=mix(u.xy,u.zw,c+.5)/T;v=k;m=l;}`));
      gl.attachShader(p, sh(gl.FRAGMENT_SHADER, `#version 300 es
        precision mediump float;uniform sampler2D t;in vec2 q;in vec4 v;in float m;out vec4 o;void main(){vec4 c=texture(t,q);o=vec4(c.rgb*v.rgb*v.a,c.a*v.a*(1.-m));}`));
      gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); gl.useProgram(p); this.uE = gl.getUniformLocation(p, 'E'); this.uT = gl.getUniformLocation(p, 'T');
      const q = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, q); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-.5, -.5, .5, -.5, -.5, .5, .5, .5]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      this.buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.buf); [[1, 4, 0], [2, 1, 4], [3, 4, 5], [4, 4, 9], [5, 1, 13]].forEach(([i, n, o]) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, N * 4, o * 4); gl.vertexAttribDivisor(i, 1); });
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      this.tA = this.tex(at); this.tF = null; this.at = at;
    }
    tex(im) { const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return t; }
    fond(cv) { if (this.tF) this.gl.deleteTexture(this.tF); this.tF = this.tex(cv); this.lF = cv.width; this.hF = cv.height; }
    textes(cv) { const gl = this.gl; gl.bindTexture(gl.TEXTURE_2D, this.tA); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, TX.y, gl.RGBA, gl.UNSIGNED_BYTE, cv); } // textes : seule cette bande change
    ligne(cv, y) { const gl = this.gl; gl.bindTexture(gl.TEXTURE_2D, this.tA); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y, gl.RGBA, gl.UNSIGNED_BYTE, cv); }
    image(couches, W, H) {
      const gl = this.gl; gl.viewport(0, 0, this.cv.width, this.cv.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.uniform2f(this.uE, W, H);
      for (const [quoi, l] of couches) { if (!l.n) continue; gl.bindTexture(gl.TEXTURE_2D, quoi === 'fond' ? this.tF : this.tA); if (quoi === 'fond') gl.uniform2f(this.uT, this.lF, this.hF); else gl.uniform2f(this.uT, 1024, HA); gl.bufferData(gl.ARRAY_BUFFER, l.t.subarray(0, l.n * N), gl.DYNAMIC_DRAW); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, l.n); }
    }
    detruit() { const e = this.gl.getExtension('WEBGL_lose_context'); if (e) e.loseContext(); }
  }
  class Peintre2D { // mêmes listes, sans teinte des lumières (elles restent chaudes ou froides)
    constructor(cv, at) { this.c = cv.getContext('2d'); this.cv = cv; this.at = at; this.tx = null; }
    fond(cv) { this.f = cv; } textes(cv) { this.at.getContext('2d').clearRect(0, TX.y, 1024, 512); this.at.getContext('2d').drawImage(cv, 0, TX.y); }
    ligne(cv, y) { const c = this.at.getContext('2d'); c.clearRect(0, y, 1024, 64); c.drawImage(cv, 0, y); }
    image(couches, W, H) {
      const c = this.c, k = this.cv.width / W; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, this.cv.width, this.cv.height);
      for (const [quoi, l] of couches) { const im = quoi === 'fond' ? this.f : this.at, t = l.t; let add = 0, al = 1; c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1; c.setTransform(k, 0, 0, k, 0, 0);
        for (let i = 0; i < l.n * N; i += N) { const a = Math.min(1, t[i + 12] * (t[i + 13] ? (t[i + 9] + t[i + 10] + t[i + 11]) / 3 : 1)); if (a !== al) c.globalAlpha = al = a; if (t[i + 13] !== add) { add = t[i + 13]; c.globalCompositeOperation = add ? 'lighter' : 'source-over'; }
          const w = t[i + 2], h = t[i + 3], r = t[i + 4]; if (r) { const s = Math.sin(r) * k, o = Math.cos(r) * k; c.setTransform(o, s, -s, o, t[i] * k, t[i + 1] * k); c.drawImage(im, t[i + 5], t[i + 6], t[i + 7] - t[i + 5], t[i + 8] - t[i + 6], -w / 2, -h / 2, w, h); c.setTransform(k, 0, 0, k, 0, 0); } else c.drawImage(im, t[i + 5], t[i + 6], t[i + 7] - t[i + 5], t[i + 8] - t[i + 6], t[i] - w / 2, t[i + 1] - h / 2, w, h); } }
      c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    }
    detruit() {}
  }

  /* =====================================================================
     4. LE PLATEAU
     ===================================================================== */
  const FOND = { ppu: 72, coin: 1.25 }; // fond-*.webp : 72 pixels par unité, coins de 1,25 unité gardés intacts
  const MG = [12, 8, 28]; // la toile déborde un peu de sa boîte (côtés, haut, bas) : la lumière n'est pas coupée net
  const CADRE = .74, CASE = { bas: .378, haut: 1.434, facade: .478, arret: .885 }; // hauteurs à l'écran (en écarts) au-dessus du bas du plateau
  function cree(boite, o = {}) {
    const theme = o.theme || 'pd', horloge = o.horloge || Date.now, calme = () => typeof Kit !== 'undefined' && Kit.calme(), leger = () => document.documentElement.classList.contains('leger');
    const cv0 = document.createElement('canvas'); cv0.className = 'pl-toile'; cv0.setAttribute('aria-hidden', 'true'); boite.prepend(cv0);
    let cv = cv0, art = null, at = null, imFond = null, mort = false, marche = false, raf = 0, W = 0, H = 0, k = 1, dprMax = 0, g = null, rangs = o.rangs || 12, risque = o.risque || 'medium', mults = [], res = null, sale = true, statique = 0;
    let vuL = 0, vuH = 0, billes = [], attente = [], pops = [], etins = [], boums = [], flash = [], coups = [], colLueur = 0, der = 0, lent = 0, dernSon = 0, dernCase = 0;
    const L0 = new Liste(4), L1 = new Liste(4600), L2 = new Liste(4), L3 = new Liste(1400);
    // ---- textes : petites étiquettes préparées à l'avance
    const txCv = toile(1024, 512), txC = txCv.getContext('2d'), cles = new Map(); let txN = 0, txSale = false;
    function etiq(t, style) { // style 'grave' = gravure allumée, 'pop' = multiplicateur qui s'envole
      const cle = style + t; let i = cles.get(cle); if (i === undefined) {
        i = txN++ % (TX.col * TX.lig); for (const [a, b] of cles) if (b === i) cles.delete(a); cles.set(cle, i); const x = i % TX.col * TX.w, y = Math.floor(i / TX.col) * TX.h; txC.clearRect(x, y, TX.w, TX.h); txC.save(); txC.beginPath(); txC.rect(x, y, TX.w, TX.h); txC.clip(); txC.textAlign = 'center'; txC.textBaseline = 'alphabetic';
        if (style === 'pop') { txC.font = '700 32px Bricolage, Inter, sans-serif'; txC.letterSpacing = '-0.6px'; txC.shadowColor = 'rgb(0 0 0 / .85)'; txC.shadowBlur = 5; txC.shadowOffsetY = 1.5; txC.fillStyle = '#fff'; txC.fillText(t, x + 64, y + 35, 122); txC.fillText(t, x + 64, y + 35, 122); }
        else { txC.font = '36px Anton, Bricolage, sans-serif'; txC.fillStyle = '#fff'; txC.fillText(t, x + 64, y + 39, 124); }
        txC.restore(); txSale = true;
      } return [i % TX.col * TX.w, TX.y + Math.floor(i / TX.col) * TX.h, TX.w, TX.h];
    }

    // ---- mise en place : tout se déduit de la taille de la boîte
    function mesure() {
      const r = boite.getBoundingClientRect(), Lb = Math.round(r.width), Hb = Math.round(r.height); if (Lb < 40 || Hb < 40) return false; W = Lb + 2 * MG[0]; H = Hb + MG[1] + MG[2]; vuL = r.width; vuH = r.height;
      const n = rangs, e = clamp(Lb * .046, 15, 25), li = Lb - 2 * e, hi = Hb - 2 * e, dxMax = Math.min(li / (n + 1.72), 54), fixe = 1.86 + 2.28; // hauteur prise par le col et les cases, en écarts
      let dx = dxMax, dyE = (hi - fixe * dx) / (n - 1); const mini = .78 * CT, maxi = 1.36 * CT; if (dyE < mini * dx) { dx = hi / (fixe + mini * (n - 1)); dyE = mini * dx; } dyE = Math.min(dyE, maxi * dx);
      const lb = Math.min(Lb, Math.round((n + 1.72) * dx + 2 * e + (Lb > 560 ? 10 : 0))), larg = Lb - lb < 40 ? Lb : lb, hb = Math.min(Hb, Math.round(fixe * dx + dyE * (n - 1) + 2 * e)), x0 = MG[0] + Math.round((Lb - larg) / 2), y0 = MG[1] + Math.round((Hb - hb) / 2);
      const bas = y0 + hb - e + e * .1, zero = bas - CASE.bas * dx, cx = W / 2, haut = zero - 2.28 * dx + CASE.bas * dx - dyE * (n - 1), dyP = dyE / dx / CT; // zero = bas du plateau ; haut = pied des picots de la 1re rangée
      const arret = (zero - CASE.arret * dx - haut - ZB * ST * dx) / dx / CT - (n - 1) * dyP; // chute après la dernière rangée, en unités du plateau
      g = { n, e, dx, dyE, dyP, x0, y0, l: larg, h: hb, cx, haut, zero, arret }; k = Math.min(dprMax || 9, W > 700 ? 2 : 2.5, window.devicePixelRatio || 1); cv.width = Math.round(W * k); cv.height = Math.round(H * k); return true;
    }
    const X = x => g.cx + x * g.dx, Y = y => g.haut + y * CT * g.dx, YB = y => Y(y) + ZB * ST * g.dx, caseX = i => i - g.n / 2;

    // ---- décor fixe : cadre découpé en neuf morceaux, cases, chiffres gravés
    function decor() {
      const c0 = toile(W * k, H * k), c = c0.getContext('2d'), { x0, y0, l, h, e, dx } = g, F = FOND, q = F.coin * F.ppu, z = e / (CADRE * F.ppu), Q = q * z, f = imFond, sx = 0, sy = 0, sl = f.width, sh = f.height; c.setTransform(k, 0, 0, k, 0, 0); c.imageSmoothingQuality = 'high';
      c.save(); c.shadowColor = 'rgb(0 0 0 / .85)'; c.shadowBlur = 30 * k; c.shadowOffsetY = 14 * k; c.fillStyle = '#000'; c.fillRect(x0 + 3, y0 + 3, l - 6, h - 6); c.restore();
      const col = [[sx, q, x0, Q], [sx + q, sl - 2 * q, x0 + Q, l - 2 * Q], [sx + sl - q, q, x0 + l - Q, Q]], lig = [[sy, q, y0, Q], [sy + q, sh - 2 * q, y0 + Q, h - 2 * Q], [sy + sh - q, q, y0 + h - Q, Q]], r = 3;
      c.save(); c.beginPath(); c.roundRect(x0, y0, l, h, r); c.clip(); for (const [a, b, u, v] of col) for (const [d, m, w, y] of lig) c.drawImage(f, a, d, b, m, u, w, v + (b === q ? 0 : .5), y + (m === q ? 0 : .5)); c.restore();
      // cases : la même tuile d'acier, revenue à la flamme de plus en plus fort vers les bords
      const [ax, ay, al, ah] = A.case, tl = Math.ceil(al), t = toile(tl, ah), tc = t.getContext('2d'), hT = (CASE.bas + CASE.haut) * dx, yT = g.zero - CASE.haut * dx, px = clamp(dx * .47, 11.5, 21);
      mults.forEach((m, i) => {
        const x = X(caseX(i)) - dx / 2, co = teinte(chaleur(m)), kk = chaleur(m); tc.globalCompositeOperation = 'source-over'; tc.clearRect(0, 0, tl, ah); tc.drawImage(at, ax, ay, al, ah, 0, 0, tl, ah);
        const yF = ah * (1 - (CASE.bas + CASE.facade) / (CASE.bas + CASE.haut)), d = tc.createLinearGradient(0, yF, 0, ah); d.addColorStop(0, css(co.map((v, z2) => v * lerp([.92, .95, 1][z2], 1.05, kk)), .55 + .4 * kk)); d.addColorStop(1, css(co.map(v => v * .62), .6 + .35 * kk)); tc.globalCompositeOperation = 'multiply'; tc.fillStyle = d; tc.fillRect(1.5, yF, tl - 3, ah - yF - 4); tc.globalCompositeOperation = 'destination-in'; tc.drawImage(at, ax, ay, al, ah, 0, 0, tl, ah);
        c.drawImage(t, x, yT, dx + .4, hT);
        if (kk > .5) { const b = c.createRadialGradient(x + dx / 2, g.zero - CASE.facade * dx, 1, x + dx / 2, g.zero - CASE.facade * dx, dx * .95); c.globalCompositeOperation = 'screen'; b.addColorStop(0, css(co, .34 * (kk - .4))); b.addColorStop(1, css(co, 0)); c.fillStyle = b; c.fillRect(x - dx, yT - dx * .3, dx * 3, hT + dx * .3); c.globalCompositeOperation = 'source-over'; } // les bords couvent comme une braise
        const s = texte(m, true), yt = g.zero - .065 * dx + px * .38; c.font = `${px}px Anton, Bricolage, sans-serif`; c.textAlign = 'center'; const lm = dx * .8; c.fillStyle = 'rgb(255 250 240 / .55)'; c.fillText(s, x + dx / 2, yt + .9, lm); c.fillStyle = 'rgb(10 8 7 / .93)'; c.fillText(s, x + dx / 2, yt, lm);
      });
      g.pxG = px; g.ytG = g.zero - .065 * dx + px * .38; g.fac = { y: g.zero - CASE.facade * dx, h: g.y0 + g.h - (g.zero - CASE.facade * dx) }; g.fondC = c0; art.fond(c0);
    }
    function prepare() { if (!art || !imFond || !mesure()) return; mults = PlinkoTables.multipliers(rangs, risque); res = reserves(rangs, g.dyP, g.arret); decor(); flash = mults.map(() => ({ i: 0, c: [1, 1, 1] })); coups.length = 0; sale = false; statique = 3; }

    // ---- billes
    const peaux = new Map(); // matière + couleur → ligne de la planche
    function peau(s, c) {
      const u = PEAU(s); if (!u) return c * 64; const cle = s + c, q = peaux.get(cle); if (q) return q.la ? q.y : c * 64;
      const n = { y: 2048 + peaux.size % 10 * 64, la: false }; for (const [a, b] of peaux) if (b.y === n.y) peaux.delete(a); peaux.set(cle, n);
      charge(u).then(im => { if (mort || !art || peaux.get(cle) !== n) return; const t = toile(1024, 64); t.getContext('2d').drawImage(im, 0, c * 64, 1024, 64, 0, 0, 1024, 64); art.ligne(t, n.y); n.la = true; statique = 3; }).catch(() => {}); return c * 64;
    }
    function lache(d) { // d.t0 = départ de la 1re bille (heure du serveur) ; la bille i tombe dans sa case à t0 + i·pas + duree
      d.cases.forEach((K, i) => attente.push({ t0: d.t0 + i * (d.pas || 0), t1: d.t0 + i * (d.pas || 0) + d.duree, K, m: d.mults[i], i, lot: d, c: d.c || 0, s: d.s, moi: !!d.moi, n: d.rangs || rangs, r: d.risque })); attente.sort((a, b) => a.t0 - b.t0); reveille();
    }
    function naissance(b) { const v = res(b.K); if (!v) return false; b.T = v.t; b.mi = v.miroir; b.ech = v.t.n / (b.t1 - b.t0); b.ev = 0; b.vu = b.n === rangs; b.ph = Math.random(); b.dec = (Math.random() - .5) * .05; return true; }
    function arrivee(b, muet) { b.pose = b.t1; if (!muet && b.vu && b.n === rangs) impact(b); if (o.arrive) o.arrive(b, !!muet); }
    function impact(b) {
      const m = b.m, kk = chaleur(m), co = teinte(kk), f = flash[b.K]; if (!f) return; f.i = Math.max(f.i, .55 + .75 * kk); f.c = co;
      const fort = m >= 10 && (b.moi || m >= 25); if (fort && !calme()) boum(b.K, m, co);
      if (b.moi && (m >= 2 || b.lot.cases.length < 8) || m >= 10) { const x = X(caseX(b.K)), p = { x, y: g.zero - 1.05 * g.dx, t: der, s: '×' + texte(m), k: kk, g: m >= 10 ? 1.55 : m >= 2 ? 1.12 : .92, d: m >= 10 ? 1900 : 900 }; const deja = pops.filter(q => Math.abs(q.x - x) < 6 && der - q.t < 320).length; p.y -= deja * 14; pops.push(p); if (pops.length > 26) pops.shift(); }
      if (o.son === false) return; const nb = billes.length, dt = der - dernCase; // sons : jamais une bouillie quand il pleut
      if (dt > (nb > 40 ? 70 : 34) || m >= 10) { dernCase = der; Sons.joue('case_plinko', { v: (b.moi ? .62 : .24) / (1 + nb / 60), demi: Math.round(12 * kk) - 3, pan: caseX(b.K) / g.n }); }
      if (b.moi && m >= 10) { Sons.joue(m >= 200 ? 'gain_enorme' : m >= 50 ? 'gain_gros' : 'gain_moyen', { v: .85, delai: .05 }); if (m >= 50) Sons.joue('whoosh_grave', { v: .7 }); }
    }
    function boum(K, m, co) { const f = clamp(Math.log10(m) / 3, .3, 1); if (boums.length > 3) boums.shift(); boums.push({ K, x: X(caseX(K)), y: g.zero - .62 * g.dx, t: der, f, d: 1100 + 1500 * f, c: co, a: Math.random() * 6 }); const nb = Math.round((26 + 70 * f) * (lent ? .4 : 1)); for (let i = 0; i < nb; i++) { const a = -Math.PI / 2 + (Math.random() - .5) * 1.5, v = (3 + Math.random() * 13 * (.6 + f)) * g.dx; etins.push({ x: X(caseX(K)) + (Math.random() - .5) * g.dx * .6, y: g.zero - .7 * g.dx, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: der, d: 500 + Math.random() * 1100, l: .6 + Math.random() * .9 }); } if (etins.length > 260) etins.splice(0, etins.length - 260); }

    // ---- une image
    function dessine(t) {
      const { dx, n } = g, dt = Math.min(60, Math.max(0, t - der)) / 1000; der = t; const h = horloge(), nb = billes.length, plein = nb > 220 ? 2 : nb > 110 ? 1 : 0, zen = calme();
      L0.n = L1.n = L2.n = L3.n = 0; L0.pose([0, 0, cv.width, cv.height], W / 2, H / 2, W, H);
      // 1. lumières reçues par le plateau
      let eclair = 0, ec = null; for (const b of boums) { const u = (t - b.t) / b.d; const i = b.f * Math.pow(Math.max(0, 1 - u), 2.2) * smooth(u, 0, .03); if (i > eclair) { eclair = i; ec = b; } }
      if (eclair > .01) L0.pose([0, 0, cv.width, cv.height], W / 2, H / 2, W, H, 0, ec.c[0], ec.c[1], ec.c[2], eclair * .85, 1); // tout le plateau s'éclaire
      for (let i = 0; i <= n; i++) { const f = flash[i]; if (f.i <= .01) continue; const x = X(caseX(i)), y = g.zero - .8 * dx; L1.pose(A.colonne, x, y - dx * 1.7, dx * 2.1, dx * 4.6, 0, f.c[0], f.c[1], f.c[2], f.i * .2, 1); L1.pose(A.halo, x, y, dx * 4.6, dx * 3.4, 0, f.c[0], f.c[1], f.c[2], f.i * .2, 1); }
      for (const b of boums) { const u = (t - b.t) / b.d; if (u >= 1) continue; const i = b.f * Math.pow(1 - u, 1.6), hc = g.zero - g.haut + dx * 2; L1.pose(A.colonne, b.x, b.y - hc * .46, dx * (2.2 + 2.2 * b.f), hc, 0, b.c[0], b.c[1], b.c[2], i * 1.1, 1); L1.pose(A.halo, b.x, b.y, dx * 15 * (.5 + b.f), dx * 11 * (.5 + b.f), 0, b.c[0], b.c[1] * .9, b.c[2] * .8, i * .75, 1); }
      // 2. position des billes
      for (let i = billes.length - 1; i >= 0; i--) { const b = billes[i], el = h - b.t0; let p = el * b.ech; const N1 = b.T.n;
        while (b.ev < b.T.C.length && b.T.C[b.ev][0] <= p) { const c = b.T.C[b.ev++]; if (b.vu) touche(b, c, t); }
        if (p >= N1) { if (!b.pose) arrivee(b, h - b.t1 > 1500); const u = (h - b.t1) / 230; if (u >= 1 || !b.vu) { billes[i] = billes[billes.length - 1]; billes.pop(); continue; } const s = N1 * 3; b.x = b.T.P[s] * b.mi; const re = u < .42 ? .16 * Math.sin(u / .42 * Math.PI) : 0; b.y = b.T.P[s + 1] - re + (u > .42 ? .95 * Math.pow((u - .42) / .58, 1.6) : 0); b.a = b.T.P[s + 2] * b.mi; b.fin = u; }
        else { p = Math.max(0, p); const j = Math.min(N1 - 1, Math.floor(p)), f = p - j, s = j * 3, P = b.T.P; b.x = (P[s] + (P[s + 3] - P[s]) * f) * b.mi + b.dec * smooth(p, 0, 30) * smooth(N1 - p, 0, 60); b.y = P[s + 1] + (P[s + 4] - P[s + 1]) * f; b.a = (P[s + 2] + (P[s + 5] - P[s + 2]) * f) * b.mi; b.fin = 0; const jj = Math.max(0, j - 5) * 3; b.px = P[jj] * b.mi; b.py = P[jj + 1]; } }
      if (billes.length > 1) billes.sort((a, b) => b.y - a.y); // de bas en haut : la caméra regarde d'en haut
      if (!zen || nb < 60) for (const b of billes) if (b.vu && !b.fin) { const x = X(b.x), y = YB(b.y); if (plein < 2) L1.pose(A.ombre, x, y, dx * 2, dx * 2, 0, 1, 1, 1, plein ? .5 : .7); }
      if (plein < 2 && !zen) for (const b of billes) if (b.vu && !b.fin && b.px !== undefined) { const x = X(b.x), y = YB(b.y), xx = X(b.px), yy = YB(b.py), l = Math.hypot(x - xx, y - yy); if (l < dx * .12) continue; const c = RGB[b.c]; L1.pose(A.trainee, (x + xx) / 2, (y + yy) / 2, l + dx * .3, dx * .42, Math.atan2(y - yy, x - xx), c[0], c[1], c[2], (b.moi ? .42 : .26) * (plein ? .7 : 1), 1); }
      // 3. picots et billes, rangée par rangée en remontant
      let q = 0; const tb = dx * .60, S = A; const pose = b => { if (!b.vu) return; const x = X(b.x), y = YB(b.y), z = b.moi ? 1.06 : 1, f = ((Math.round(-b.a / 6.2832 * 16) % 16) + 16) % 16; if (b.moi && plein < 2 && o.halo !== false && !b.fin) L1.pose(A.halo, x, y, dx * 1.5, dx * 1.5, 0, RGB[b.c][0], RGB[b.c][1], RGB[b.c][2], .26, 1); BIL[0] = f * 64; BIL[1] = peau(b.s, b.c); L1.pose(BIL, x, y, tb * z, tb * z); };
      while (q < billes.length && billes[q].y > (n - 1) * g.dyP) pose(billes[q++]);
      for (let r = n - 1; r >= 0; r--) {
        const y = Y(r * g.dyP) + dx * .05, iy = r < n / 3 ? 0 : r < n * 2 / 3 ? 1 : 2;
        for (let j = 0; j < r + 3; j++) { const px = j - (r + 2) / 2, ix = clamp(Math.round(px / (n / 2) * 2) + 2, 0, 4); PIC[0] = ix * 72; PIC[1] = 580 + iy * 72; const v = 1.32 + ((r * 7 + j * 13) % 5) * .04; L1.pose(PIC, X(px), y, dx, dx, 0, v, v, v, 1);
          const c = coups[r * 24 + j]; if (c) { const a = c.f * Math.pow(Math.max(0, 1 - (t - c.t) / 320), 2); if (a > .01) L1.pose(A.picotEclat, X(px), y, dx, dx, 0, 1.2, 1.1, 1, a * 1.3, 1); }
          if (r > n - 5 || eclair > .01) { let R0 = 0, G0 = 0, B0 = 0; if (r > n - 5) for (let i = Math.max(0, j + ((n - r - 2) >> 1) - 3), z = Math.min(n, i + 6); i <= z; i++) { const f = flash[i]; if (f.i > .02) { const ex = caseX(i) - px, ey = (n - r) * .9, a = f.i / (1 + ex * ex + ey * ey) * 1.6; R0 += a * f.c[0]; G0 += a * f.c[1]; B0 += a * f.c[2]; } }
            for (const b of boums) { const u = (t - b.t) / 1000, d = Math.hypot(X(px) - b.x, y - b.y) / dx, o2 = (u * 26 - d) / 3.2, a = b.f * (Math.exp(-o2 * o2) * 1.6 + Math.pow(Math.max(0, 1 - (t - b.t) / b.d), 2) * 3 / (2 + d * .5)); R0 += a * b.c[0]; G0 += a * b.c[1]; B0 += a * b.c[2]; } // une onde de lumière remonte les picots
            if (R0 > .02) { L1.pose(A.picotBas, X(px), y, dx, dx, 0, R0, G0, B0, 1, 1); L1.pose(A.picotEclat, X(px), y, dx, dx, 0, R0, G0, B0, .5, 1); } } }
        while (q < billes.length && billes[q].y > (r - 1) * g.dyP) pose(billes[q++]);
      }
      while (q < billes.length) pose(billes[q++]);
      // 4. façades devant les billes qui s'enfoncent, puis tout ce qui brille
      const fa = g.fac; L2.pose([g.x0 * k, fa.y * k, g.l * k, fa.h * k], g.x0 + g.l / 2, fa.y + fa.h / 2, g.l, fa.h); if (eclair > .01) L2.pose([g.x0 * k, fa.y * k, g.l * k, fa.h * k], g.x0 + g.l / 2, fa.y + fa.h / 2, g.l, fa.h, 0, ec.c[0], ec.c[1], ec.c[2], eclair * .85, 1);
      const hl = 196 / 72 * dx, yl = g.zero + CASE.bas * dx - hl / 2; for (let i = 0; i <= n; i++) { const f = flash[i]; if (f.i <= .01) continue; const x = X(caseX(i)), a = f.i; L3.pose(A.lueur, x, yl, 3 * dx, hl, 0, f.c[0], f.c[1], f.c[2], a * 1.25, 1); L3.pose(A.halo, x, g.zero - .1 * dx, dx * 1.7, dx * 1.5, 0, f.c[0], f.c[1], f.c[2], a * .5, 1);
        const s = etiq(texte(mults[i], true), 'grave'), z = g.pxG / 36, tl = Math.min(1, dx * .8 / (z * 122)); L3.pose(s, x, g.ytG - 15 * z, TX.w * z, TX.h * z, 0, .6 + .4 * f.c[0], .6 + .4 * f.c[1], .6 + .4 * f.c[2], smooth(a, .3, .55)); f.i *= Math.exp(-dt * 4.6); }
      for (const b of boums) { const u = (t - b.t) / b.d; if (u >= 1) continue; const i = b.f * Math.pow(1 - u, 2), c = b.c, z = dx * (9 + 13 * b.f); L3.pose(A.rayons, b.x, b.y, z * (1 + u * .35), z * (1 + u * .35), b.a + u * .5, c[0], c[1], c[2], i * .85, 1); L3.pose(A.rayons, b.x, b.y, z * .8, z * .8, -b.a - u * .7, 1, .92, .8, i * .5, 1); const cr = Math.pow(1 - u, 5); L3.pose(A.halo, b.x, b.y, dx * 7 * (1 + b.f), dx * 5.4 * (1 + b.f), 0, 1, .93, .82, cr * 1.2, 1); const ro = doux(Math.min(1, u * 2.6)); L3.pose(A.anneau, b.x, b.y, dx * 26 * b.f * ro + dx, dx * 26 * b.f * ro + dx, 0, c[0], c[1], c[2], (1 - ro) * .55, 1); }
      for (let i = etins.length - 1; i >= 0; i--) { const s = etins[i], u = (t - s.t) / s.d; if (u >= 1) { etins[i] = etins[etins.length - 1]; etins.pop(); continue; } s.vy += 17 * dx * dt; s.vx *= Math.exp(-dt * 1.2); s.vy *= Math.exp(-dt * .5); s.x += s.vx * dt; s.y += s.vy * dt; const v = Math.hypot(s.vx, s.vy), a = 1 - u; L3.pose(A.trait, s.x, s.y, Math.max(dx * .2, v * .035) * s.l * 1.5, dx * .11 * s.l, Math.atan2(s.vy, s.vx), 1, .55 + .4 * a, .2 + .55 * a * a, a * 1.4, 1); }
      // 5. col d'où tombent les billes
      const lc = 230 / 72 * dx, hc = 2 * dx, yc = Math.max(Y(-1.62) - dx * .34, g.y0 + g.e * .35 + dx * .8); L3.pose(A.col, g.cx, yc, lc, hc); if (colLueur > .01) { L3.pose(A.halo, g.cx, yc + dx * .55, dx * 3.4, dx * 2, 0, 1, .8, .5, colLueur * .5, 1); colLueur *= Math.exp(-dt * 3.4); }
      for (let i = pops.length - 1; i >= 0; i--) { const p = pops[i], u = (t - p.t) / p.d; if (u >= 1) { pops.splice(i, 1); continue; } const s = etiq(p.s, 'pop'), e = 1 - Math.pow(1 - Math.min(1, u * 3.2), 3), z = p.g * (dx > 34 ? .62 : .5) * (.6 + .4 * e) * (p.g > 1.5 ? 1 + .12 * Math.exp(-u * 9) : 1), c = teinte(Math.max(.22, p.k)), a = Math.min(1, (1 - u) * 2.4), x = clamp(p.x, g.x0 + g.e + 30 * z, g.x0 + g.l - g.e - 30 * z); L3.pose(s, x, p.y - e * dx * 1.0 - u * dx * .5, TX.w * z, TX.h * z, 0, lerp(1, c[0], .6), lerp(1, c[1], .6), lerp(1, c[2], .6), a); }
      if (txSale) { txSale = false; art.textes(txCv); }
      art.image([['fond', L0], ['atlas', L1], ['fond', L2], ['atlas', L3]], W, H);
      while (boums.length && t - boums[0].t > boums[0].d) boums.shift();
    }
    const BIL = [0, 0, 64, 64], PIC = [0, 0, 72, 72];
    function touche(b, c, t) { // un choc contre un picot : éclat et note accordée à la hauteur
      const r = c[1], j = b.mi < 0 ? r + 2 - c[2] : c[2]; coups[r * 24 + j] = { t, f: c[3] }; if (o.son === false || c[3] < .22) return;
      const nb = billes.length, dt = t - dernSon; if (dt < (nb > 90 ? 62 : nb > 30 ? 46 : nb > 8 ? 34 : 18) || !b.moi && Math.random() < .55) return; dernSon = t;
      Sons.picot(1 - r / (g.n - 1), { v: (b.moi ? .42 : .17) * (.35 + .65 * c[3]) / (1 + nb / 45), pan: clamp(X(c[2] - (r + 2) / 2) / W * 1.6 - .8, -.8, .8) });
    }
    let recents = [], tP = 0, msJ = 0;
    function boucle(t) {
      raf = 0; if (!marche || mort) return; if (sale) prepare(); if (!g || !art || sale) { raf = requestAnimationFrame(boucle); return; }
      const h = horloge(); while (attente.length && attente[0].t0 <= h + 20) { const b = attente.shift(); if (b.n !== rangs || h - b.t1 > 400 || !naissance(b)) { if (h < b.t1) { b.vu = false; fantomes.push(b); } else arrivee(b, true); continue; } if (h - b.t0 < 500) { colLueur = Math.min(1.2, colLueur + .5); if (o.son !== false && b.i % 3 === 0 && b.i) Sons.joue('bille_lachee', { v: (b.moi ? .3 : .1) / (1 + billes.length / 30) }); } billes.push(b); }
      for (let i = fantomes.length - 1; i >= 0; i--) if (fantomes[i].t1 <= h) { const b = fantomes[i]; fantomes.splice(i, 1); arrivee(b, true); }
      const tj = performance.now(); dessine(t); msJ += (performance.now() - tj - msJ) * .08;
      if (billes.length > 4) { recents.push(t - tP); if (recents.length > 50) { recents.sort((a, b) => a - b); const m = recents[25]; recents = []; if (m > 27 && t - tP < 200) allege(); } } tP = t; // téléphone lent : on baisse la finesse avant que ça saccade
      const vivant = billes.length || pops.length || boums.length || etins.length || colLueur > .02 || flash.some(f => f.i > .01) || coups.some(c => c && t - c.t < 330); if (vivant) statique = 3; else statique--;
      if (vivant || statique > 0) raf = requestAnimationFrame(boucle); else if (attente.length || fantomes.length) setTimeout(reveille, Math.max(4, Math.min(120, (attente.length ? attente[0].t0 : fantomes[0].t1) - horloge() - 12)));
    }
    const fantomes = []; // billes d'un plateau qu'on n'affiche plus (rangées changées en vol) : comptées à l'heure, sans dessin
    function allege() { if (lent >= 2) return; lent++; dprMax = lent === 1 ? Math.min(k, 1.8) : 1.4; sale = true; }
    function reveille() { if (marche && !raf && !mort) raf = requestAnimationFrame(boucle); }
    function neuf() { // peintre : WebGL si possible, sinon canvas 2D
      if (art) art.detruit(); art = null; const veut2D = leger() || o.gl === false;
      if (veut2D || cv !== cv0 || art === null) { const c = document.createElement('canvas'); c.className = 'pl-toile'; c.setAttribute('aria-hidden', 'true'); cv.replaceWith(c); cv = c; }
      if (!veut2D) try { art = new PeintreGL(cv, at); cv.addEventListener('webglcontextlost', e => { e.preventDefault(); if (!mort && marche) setTimeout(() => { if (!mort) { neuf(); reveille(); } }, 250); }); } catch (e) { console.warn('plinko :', e.message); const c = document.createElement('canvas'); c.className = 'pl-toile'; cv.replaceWith(c); cv = c; }
      if (!art) { const copie = toile(1024, HA); copie.getContext('2d').drawImage(at, 0, 0); art = new Peintre2D(cv, copie); } peaux.clear(); boite.dataset.peintre = art instanceof PeintreGL ? 'gl' : '2d'; txSale = true; sale = true;
    }
    const polices = typeof document.fonts !== 'undefined' && document.fonts.load ? Promise.race([Promise.all([document.fonts.load('20px Anton', '0123,×'), document.fonts.load('700 20px Bricolage', '0123,×')]), new Promise(r => setTimeout(r, 1500))]).catch(() => {}) : Promise.resolve();
    let essai = 0; const demarre = () => Promise.all([atlas(), charge(IMG + `fond-${theme}.webp`), polices]).then(([a, f]) => { if (mort) return; at = a; imFond = f; neuf(); boite.classList.add('pl-pret'); reveille(); }).catch(e => { console.error('plinko :', e); if (!mort && essai++ < 5) setTimeout(demarre, 1500 * essai); }); demarre();
    const obs = new ResizeObserver(() => { const r = boite.getBoundingClientRect(); if (Math.abs(r.width - vuL) > 1 || Math.abs(r.height - vuH) > 1) { sale = true; reveille(); } }); obs.observe(boite);
    const modeObs = new MutationObserver(() => { if (at && (boite.dataset.peintre === '2d') !== (leger() || o.gl === false)) { neuf(); reveille(); } }); modeObs.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return {
      lache, reveille, boite,
      regle(x) { const n = x.rangs || rangs, r = x.risque || risque; if (n === rangs && r === risque) return; if (n !== rangs) { for (const b of billes) if (!b.pose) { b.vu = false; fantomes.push(b); } billes = []; } rangs = n; risque = r; sale = true; statique = 3; reveille(); },
      marche(v) { marche = v; if (v) reveille(); else { cancelAnimationFrame(raf); raf = 0; } }, vide() { billes = []; attente = []; fantomes.length = 0; pops = []; etins = []; boums = []; },
      solde() { const l = [...billes.filter(b => !b.pose), ...fantomes, ...attente]; this.vide(); l.forEach(b => arrivee(b, true)); }, // on quitte l'écran : tout est compté d'un coup
      enVol: () => billes.length + attente.length + fantomes.length, geo: () => g, etat: () => ({ billes: billes.length, attente: attente.length, lent, k, ms: +msJ.toFixed(2), peintre: boite.dataset.peintre }),
      lueur() { colLueur = 1; reveille(); }, eclat(K, m) { der = performance.now(); boum(K, m, teinte(chaleur(m))); flash[K].i = 1; flash[K].c = teinte(chaleur(m)); reveille(); },
      detruit() { mort = true; marche = false; cancelAnimationFrame(raf); obs.disconnect(); modeObs.disconnect(); if (art) art.detruit(); cv.remove(); boite.classList.remove('pl-pret'); }
    };
  }
  const RGB = COULEURS.map(h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255)), RES = new Map();
  function reserves(n, dy, bac) { const c = n + '|' + dy.toFixed(2) + '|' + bac.toFixed(2); if (!RES.has(c)) { if (RES.size > 6) RES.delete(RES.keys().next().value); RES.set(c, reserve(n, dy, bac, Math.floor(Math.random() * 1e9))); } return RES.get(c); }

  /* =====================================================================
     5. LES COMMANDES — mise par bille, nombre de billes, risque (et rangées en solo), toujours sous le pouce
     Plinko.commandes(el, { id, rangs: true|false, change(v){}, lance(v){} }) → { v, bloque(bool), actualise() }   v = { mise, billes, risque, rangs }
     ===================================================================== */
  const RISQUES = { low: 'Faible', medium: 'Moyen', high: 'Élevé', ultra: 'Ultra' }, NB = [1, 5, 10, 25, 50, 100], MAX = 100;
  function commandes(el, o) {
    const T = PlinkoTables, cle = 'plinko-' + o.id, v = { mise: 10, billes: 1, risque: 'medium', rangs: 12 }; try { const g = JSON.parse(localStorage.getItem(cle)); if (g) { if (g.mise >= 1) v.mise = Math.floor(g.mise); if (g.billes >= 1 && g.billes <= MAX) v.billes = Math.floor(g.billes); if (RISQUES[g.risque]) v.risque = g.risque; if (o.rangs && g.rangs >= T.MIN_ROWS && g.rangs <= T.MAX_ROWS) v.rangs = Math.floor(g.rangs); } } catch (e) {}
    const court = n => n >= 1e6 ? (n / 1e6).toLocaleString('fr-FR', { maximumFractionDigits: 1 }) + 'M' : n >= 1e4 ? (n / 1e3).toLocaleString('fr-FR', { maximumFractionDigits: 1 }) + 'k' : n.toLocaleString('fr-FR');
    el.classList.add('pl-cta'); el.classList.toggle('quatre', !!o.rangs);
    el.innerHTML = `<div class="pl-tiroirs"><div>
        <section data-t="mise"><h5>Mise par bille</h5><div class="pl-mise"></div></section>
        <section data-t="billes"><h5>Billes par lancer</h5><div class="pl-nb">${NB.map(n => `<button type="button" data-n="${n}">${n}</button>`).join('')}<label><span>Autre</span><input type="number" min="1" max="${MAX}" inputmode="numeric" aria-label="Nombre de billes, de 1 à ${MAX}"></label></div></section>
        <section data-t="risque"><h5>Risque</h5><div class="pl-risque">${T.RISKS.map(r => `<button type="button" data-r="${r}">${RISQUES[r]}<small></small></button>`).join('')}</div></section>
        ${o.rangs ? `<section data-t="rangs"><h5>Rangées de picots</h5><div class="pl-rangs">${Array.from({ length: T.MAX_ROWS - T.MIN_ROWS + 1 }, (_, i) => `<button type="button" data-g="${i + T.MIN_ROWS}">${i + T.MIN_ROWS}</button>`).join('')}</div></section>` : ''}
      </div></div>
      <div class="pl-regl">${[['mise', 'Mise'], ['billes', 'Billes'], ['risque', 'Risque'], ...(o.rangs ? [['rangs', 'Rangées']] : [])].map(([t, n]) => `<button type="button" data-t="${t}" aria-expanded="false"><small>${n}</small><b></b></button>`).join('')}</div>
      <button type="button" class="cz-btn cz-btn--gold cz-btn--xl cz-btn--block pl-go" data-son=""><span></span><small></small></button>`;
    const q = x => el.querySelector(x), champ = q('.pl-nb input'), go = q('.pl-go'), tir = q('.pl-tiroirs');
    const mise = Kit.mise(q('.pl-mise'), { id: cle + '-mise', defaut: v.mise, etiquette: 'Mise par bille', onChange: x => { v.mise = x; maj(); } }); mise.fixe(v.mise, true);
    function ouvre(t) { el.dataset.ouvert = t || ''; el.querySelectorAll('.pl-regl button').forEach(b => b.setAttribute('aria-expanded', String(b.dataset.t === t))); el.querySelectorAll('.pl-tiroirs section').forEach(s => s.classList.toggle('la', s.dataset.t === t)); tir.classList.toggle('la', !!t); }
    function maj(muet) {
      try { localStorage.setItem(cle, JSON.stringify(v)); } catch (e) {} const tot = v.mise * v.billes, r = el.querySelectorAll('.pl-regl b');
      r[0].textContent = v.mise ? court(v.mise) : '–'; r[1].textContent = v.billes; r[2].textContent = RISQUES[v.risque]; if (r[3]) r[3].textContent = v.rangs;
      el.querySelectorAll('.pl-nb button').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.n === v.billes))); if (document.activeElement !== champ) champ.value = NB.includes(v.billes) ? '' : v.billes; champ.parentNode.classList.toggle('on', !NB.includes(v.billes));
      el.querySelectorAll('.pl-risque button').forEach(b => { b.setAttribute('aria-pressed', String(b.dataset.r === v.risque)); b.lastElementChild.textContent = 'max ×' + texte(T.multipliers(v.rangs, b.dataset.r)[0]); }); el.querySelectorAll('.pl-rangs button').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.g === v.rangs)));
      go.firstElementChild.textContent = v.billes > 1 ? `Lâcher ${v.billes} billes` : 'Lâcher la bille'; go.lastElementChild.innerHTML = tot ? `${court(tot)} ${Kit.icone('jeton')}` : 'Choisis ta mise'; solde(); if (!muet && o.change) o.change(v);
    }
    function solde() { const trop = v.mise * v.billes > S.balance; go.classList.toggle('trop', trop); }
    el.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
      if (b === go) { ouvre(); if (!v.mise) { Sons.joue('refus', { v: .6 }); ouvre('mise'); return czToast('Choisis ta mise par bille.'); } if (v.mise * v.billes > S.balance) { Sons.joue('refus', { v: .6 }); return czToast(S.balance < 1 ? 'Tu n\'as plus de jetons.' : `Pas assez de jetons : il en faut ${(v.mise * v.billes).toLocaleString('fr-FR')}.`); } Sons.joue('bille_lachee', { v: .6 }); return o.lance(Object.assign({}, v)); }
      if (d.t) return ouvre(el.dataset.ouvert === d.t ? '' : d.t); if (d.n) { v.billes = +d.n; champ.value = ''; maj(); } if (d.r) { v.risque = d.r; maj(); } if (d.g) { v.rangs = +d.g; maj(); }
    });
    champ.addEventListener('input', () => { const n = Math.floor(+champ.value); if (n >= 1) { v.billes = Math.min(MAX, n); if (n > MAX) champ.value = MAX; maj(); } });
    champ.addEventListener('blur', () => maj(true)); champ.addEventListener('keydown', e => { if (e.key === 'Enter') champ.blur(); });
    document.addEventListener('pointerdown', e => { if (el.dataset.ouvert && !el.contains(e.target)) ouvre(); });
    ouvre(); maj(true); return { v, actualise: solde, ferme: () => ouvre(), el };
  }

  return { cree, commandes, RISQUES, simule, reserve, texte, chaleur, teinte, css, COULEURS, MOTIFS, bille };
})();
if (typeof module !== 'undefined') module.exports = Plinko;
