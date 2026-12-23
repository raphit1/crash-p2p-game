'use strict';
/* =====================================================================
   JEUX/KE.JS — le keno (écran)
   Le serveur tire les dix boules ; ici on les fait vivre : quarante boules d'ivoire brassées dans un globe de verre,
   qui sortent une à une par le tube, roulent sur le rail et allument leur case sur le plateau.
     1. Géométrie : la même que le rendu 3D de la machine (atelier/tickets/keno3d.py), 1 unité = 100 points d'une image de 366 × 222
     2. Le brassage : une petite simulation de quarante billes
     3. Le dessin des boules : WebGL (ivoire laqué, numéros qui tournent vraiment) ou simple en mode léger
     4. Le plateau, l'échelle des gains, la partie, le mode automatique
   ===================================================================== */
(() => {
  const IMG = '/img/ke/', LARG = 366, HAUT = 222, E = 7 * Math.PI / 180, CE = Math.cos(E), SE = Math.sin(E);
  const G = { x: -.40, y: .1, z: 1.21, r: .735 }, R = .148, RAIL = { y: -.62, z: .318 }, TUBE = [[.26, 1.00], [.74, 1.00], [1.40, 1.02], [1.60, .88], [1.60, .62]];
  const place = i => -1.49 + i * .303; // position des dix boules sur le rail
  const ecranX = x => 183 + x * 100, ecranY = (y, z) => HAUT - ((z - 1.004) * CE + y * SE + 1.11) * 100;
  const fr = (n, d = 1) => n.toLocaleString('fr-FR', { maximumFractionDigits: d }), plein = n => Math.round(n).toLocaleString('fr-FR');
  const RISQUES = [['calme', 'Calme'], ['vif', 'Vif'], ['ardent', 'Ardent']], AUTOS = [0, 10, 25, 50, 100];
  const J = { ouvert: false, nums: new Set(), risque: 'vif', tables: null, hash: '', preuve: null, hist: [], enJeu: null, touches: 0, sorties: 0, auto: 0, autoN: 0, rapide: false, gen: 0, raf: 0, son: null, mode: 'repos', boules: [], sale: true, net: 0 };
  let el, m, cv, moteur; const q = s => el.querySelector(s), son = (n, o) => { try { return Sons.joue(n, o); } catch (e) { return null; } }, calme = () => Kit.calme(), leger = () => document.documentElement.classList.contains('leger'), dors = ms => new Promise(r => setTimeout(r, ms));

  /* ---------- 1. Rotations (quaternions [x, y, z, w]) ---------- */
  const qMul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
  const qNorm = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); }, qTour = (x, y, z, a) => { const s = Math.sin(a / 2); return [x * s, y * s, z * s, Math.cos(a / 2)]; };
  const qMel = (a, b, t) => { const s = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1; return qNorm(a.map((v, i) => v + (b[i] * s - v) * t)); };
  const auHasard = () => qNorm([Math.random() - .5, Math.random() - .5, Math.random() - .5, Math.random() - .5]);

  /* ---------- 2. Le brassage : positions relatives au centre du globe, x à droite, y vers le fond, z en haut ---------- */
  function remplis() { J.boules = Array.from({ length: 40 }, (_, i) => { const a = Math.random() * 6.283, d = Math.random() * .4; return { n: i + 1, x: Math.cos(a) * d, y: Math.sin(a) * d, z: -.5 + Math.random() * 1, vx: 0, vy: 0, vz: 0, q: auHasard(), ou: 'globe' }; }); for (let i = 0; i < 420; i++) pas(1 / 90, 0); }
  function pas(dt, air) {
    const L = J.boules.filter(b => b.ou === 'globe'), Rm = G.r - R, t = performance.now() / 1000;
    for (const b of L) {
      b.vz -= 5.2 * dt;
      if (air) { // jet d'air par le bas et tourbillon : les boules montent au centre et retombent sur les bords
        const d = Math.hypot(b.x, b.y), k = Math.max(0, 1 - d / .42); b.vz += air * (k * 27 + (b.z < -.25 ? 9 : 0)) * dt; const s = air * 5.5 * dt; b.vx += (b.z * Math.sin(t * 1.7) * 1.4 - b.y) * s; b.vy += b.x * s; b.vx += (Math.random() - .5) * air * 34 * dt; b.vy += (Math.random() - .5) * air * 34 * dt; b.vz += (Math.random() - .5) * air * 20 * dt;
      }
      const f = 1 - (air ? .9 : 1.6) * dt; b.vx *= f; b.vy *= f; b.vz *= f; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
    }
    for (let k = 0; k < 2; k++) {
      for (let i = 0; i < L.length; i++) { const a = L[i]; for (let j = i + 1; j < L.length; j++) { const b = L[j], dx = b.x - a.x; if (dx > 2 * R || dx < -2 * R) continue; const dy = b.y - a.y, dz = b.z - a.z, d2 = dx * dx + dy * dy + dz * dz; if (d2 >= 4 * R * R || d2 < 1e-9) continue;
        const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, nz = dz / d, c = (2 * R - d) * .5; a.x -= nx * c; a.y -= ny * c; a.z -= nz * c; b.x += nx * c; b.y += ny * c; b.z += nz * c; const v = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny + (b.vz - a.vz) * nz; if (v < 0) { const p = v * .5 * 1.45; a.vx += p * nx; a.vy += p * ny; a.vz += p * nz; b.vx -= p * nx; b.vy -= p * ny; b.vz -= p * nz; } } }
      for (const b of L) { const d = Math.hypot(b.x, b.y, b.z); if (d > Rm) { const nx = b.x / d, ny = b.y / d, nz = b.z / d, v = b.vx * nx + b.vy * ny + b.vz * nz; b.x = nx * Rm; b.y = ny * Rm; b.z = nz * Rm; if (v > 0) { b.vx -= v * 1.45 * nx; b.vy -= v * 1.45 * ny; b.vz -= v * 1.45 * nz; } } }
    }
    for (const b of L) { const v = Math.hypot(b.vx, b.vy, b.vz); if (v > .04) { const a = Math.min(.5, v * dt / R * .7); b.q = qNorm(qMul(qTour(b.vz / v * .6 + b.vy / v * .4, b.vx / v, -b.vx / v * .6, a), b.q)); } } // elles roulent en se déplaçant
    return L.reduce((a, b) => a + Math.abs(b.vx) + Math.abs(b.vy) + Math.abs(b.vz), 0) / 40;
  }

  /* trajet d'une boule tirée : bouche du globe → tube → chute → rail jusqu'à sa place */
  const bez = (P, t) => (P.length === 1 ? P[0] : bez(P.slice(1).map((p, i) => [P[i][0] + (p[0] - P[i][0]) * t, P[i][1] + (p[1] - P[i][1]) * t]), t));
  const COURBE = Array.from({ length: 41 }, (_, i) => { const [x, z] = bez(TUBE, i / 40); return [x, -.05 - .30 * i / 40, z]; }).concat(Array.from({ length: 6 }, (_, i) => { const t = (i + 1) / 6; return [1.60 - .03 * t, -.35 - .27 * t, .62 - .302 * t * t]; }));
  const trajet = i => { const P = COURBE.concat([[place(i), RAIL.y, RAIL.z]]), D = [0]; for (let k = 1; k < P.length; k++) D.push(D[k - 1] + Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1], P[k][2] - P[k - 1][2])); return { P, D, L: D[D.length - 1] }; }, TRAJETS = Array.from({ length: 10 }, (_, i) => trajet(i));
  const surTrajet = (T, s) => { let k = 1; while (k < T.D.length - 1 && T.D[k] < s) k++; const t = Math.max(0, Math.min(1, (s - T.D[k - 1]) / (T.D[k] - T.D[k - 1] || 1))), a = T.P[k - 1], b = T.P[k]; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; };

  /* ---------- 3. Le dessin des boules ---------- */
  const ENCRES = ['#17120d', '#14365a', '#0f4a3a', '#7a4a12'];
  function moteurGL(c) {
    const gl = c.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'low-power' }); if (!gl) return null;
    const VS = 'attribute vec2 a;varying vec2 p;uniform vec4 b;uniform vec2 t;void main(){p=a*1.5;vec2 e=(b.xy+a*1.5*b.z)/t;gl_Position=vec4(e.x*2.-1.,1.-e.y*2.,0,1);}';
    const FS = `precision highp float;varying vec2 p;uniform mat3 m;uniform vec4 o;uniform vec3 en;uniform vec4 nu;uniform sampler2D at;uniform float px;
    float bo(vec2 q,vec2 c,vec2 s,float b){vec2 d=abs(q-c)-s;return smoothstep(b,-b,d.x)*smoothstep(b,-b,d.y);}
    void main(){float r=length(p);
      if(o.x>.5){float a=.62*smoothstep(1.42,.72,length(p-vec2(.04,.10)));gl_FragColor=vec4(0,0,0,a*o.w);return;}
      float al=smoothstep(1.+px,1.-px,r);if(al<=0.){discard;}
      vec3 n=vec3(p.x,-p.y,sqrt(max(0.,1.-min(r*r,1.)))),q=m*n,h=abs(q);vec2 u=h.z>h.x&&h.z>h.y?vec2(q.z>0.?q.x:-q.x,q.y):h.x>h.y?vec2(q.x>0.?-q.z:q.z,q.y):vec2(q.x,q.y>0.?-q.z:q.z);
      float d=length(u),w=px*1.3;vec3 c=vec3(.90,.76,.53);float vu=smoothstep(.10,.34,n.z);c=mix(c,en,smoothstep(.63+w,.63-w,d)*vu);c=mix(c,vec3(1.,.94,.79),smoothstep(.55+w,.55-w,d)*vu);
      if(d<.55){vec2 v=u/1.10+.5;v.y=1.-v.y;c=mix(c,vec3(.010,.008,.006),texture2D(at,nu.xy+v*nu.zw).a*vu);}
      vec3 l=normalize(vec3(-.46,.62,.64));float di=max(0.,(dot(n,l)+.28)/1.28);
      vec3 k=c*(vec3(1.02,.97,.88)*di*(.45+.75*di)*1.18+mix(vec3(.15,.095,.045),vec3(.17,.18,.20),n.y*.5+.5)*1.2);
      k+=c*vec3(.55,.26,.09)*pow(1.-n.z,2.)*.55*max(0.,-n.y+.35);
      vec3 f=reflect(vec3(0,0,-1),n);float fr=.045+.55*pow(1.-n.z,4.);
      k+=vec3(1.,.97,.92)*(bo(f.xy,vec2(-.50,.64),vec2(.24,.15),.08)*1.15+bo(f.xy,vec2(.80,.10),vec2(.03,.42),.10)*.28)+fr*mix(vec3(.10,.065,.035),vec3(.24,.28,.33),smoothstep(-.4,.7,f.y));
      k*=o.y;k+=o.z*vec3(1.,.55,.16)*(.10+1.5*pow(1.-n.z,1.6));k=pow(clamp(k/(1.+k*.10),0.,1.),vec3(1./2.2));float a=al*o.w;gl_FragColor=vec4(k*a,a);}`;
    const P = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]]) { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) { console.error('Keno :', gl.getShaderInfoLog(o)); return null; } gl.attachShader(P, o); } gl.linkProgram(P); gl.useProgram(P);
    const u = n => gl.getUniformLocation(P, n), U = { b: u('b'), t: u('t'), m: u('m'), o: u('o'), en: u('en'), nu: u('nu'), px: u('px') }, B = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, B); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW); const la = gl.getAttribLocation(P, 'a'); gl.enableVertexAttribArray(la); gl.vertexAttribPointer(la, 2, gl.FLOAT, false, 0, 0);
    const T = gl.createTexture(), atlas = () => { const K = 128, a = document.createElement('canvas'); a.width = K * 8; a.height = K * 5; const g = a.getContext('2d'); g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.font = `800 ${K * .60}px Bricolage, Inter, sans-serif`; for (let i = 0; i < 40; i++) { const x = (i % 8 + .5) * K, y = ((i >> 3) + .5) * K; g.fillText(i + 1, x, y + K * .205); if (i + 1 === 6 || i + 1 === 9) g.fillRect(x - K * .15, y + K * .27, K * .30, K * .05); } gl.bindTexture(gl.TEXTURE_2D, T); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, a); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); };
    atlas(); if (document.fonts) document.fonts.load('800 60px Bricolage').then(() => { atlas(); J.sale = true; }).catch(() => {});
    const EN = ENCRES.map(h => [1, 3, 5].map(i => Math.pow(parseInt(h.slice(i, i + 2), 16) / 255, 2.2))); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    return { gl: true, perdu: () => gl.isContextLost(), dessine(L, k) { gl.viewport(0, 0, c.width, c.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.uniform2f(U.t, LARG, HAUT);
      for (const b of L) { const r = R * 100 * (b.e || 1); gl.uniform1f(U.px, 1 / (r * k)); gl.uniform4f(U.b, b.sx, b.sy, r, 0); gl.uniform4f(U.o, 1, 0, 0, b.rail ? b.op * .45 : b.op); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        const [x, y, z, w] = b.q; // matrice inverse (monde → boule), rangée par colonnes pour WebGL ; repère de l'écran : x droite, y haut, z vers le joueur
        gl.uniformMatrix3fv(U.m, false, [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w), 2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w), 2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]);
        gl.uniform4f(U.o, 0, b.om, b.lu, b.op); gl.uniform3f(U.en, ...EN[(b.n - 1) / 10 | 0]); gl.uniform4f(U.nu, ((b.n - 1) % 8) / 8, ((b.n - 1) >> 3) / 5, 1 / 8, 1 / 5); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); } } };
  }
  function moteur2D(c) {
    const g = c.getContext('2d'), im = new Image(); im.onload = () => { J.sale = true; }; im.src = IMG + 'boule.webp';
    return { perdu: () => false, dessine(L, k) { g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, LARG, HAUT); for (const b of L) { const r = R * 100, a = 2 * Math.atan2(b.q[2], b.q[3]); g.globalAlpha = b.op; if (im.width) g.drawImage(im, b.sx - r, b.sy - r, 2 * r, 2 * r); g.save(); g.translate(b.sx, b.sy); g.rotate(-a); g.fillStyle = ENCRES[(b.n - 1) / 10 | 0]; g.beginPath(); g.arc(0, 0, r * .56, 0, 7); g.fill(); g.fillStyle = '#f3ead6'; g.beginPath(); g.arc(0, 0, r * .47, 0, 7); g.fill(); g.fillStyle = '#17120d'; g.font = '800 8.5px Bricolage, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(b.n, 0, .6); g.restore(); if (b.lu > .3) { g.strokeStyle = '#ffc56a'; g.lineWidth = 1.6; g.beginPath(); g.arc(b.sx, b.sy, r, 0, 7); g.stroke(); } } g.globalAlpha = 1; } };
  }
  function choisitMoteur() { const veut = !leger() && !J.sansGL; if (moteur && !!moteur.gl === veut && !moteur.perdu()) return; let n = cv.cloneNode(false); cv.replaceWith(n); cv = n; moteur = veut ? moteurGL(cv) : null; if (!moteur) { if (veut) J.sansGL = true; n = cv.cloneNode(false); cv.replaceWith(n); cv = n; moteur = moteur2D(cv); } mesure(); }
  function mesure() { const w = q('.ke-machine').clientWidth; if (!w) return; J.k = w / LARG * Math.min(2, devicePixelRatio || 1); cv.width = Math.round(LARG * J.k); cv.height = Math.round(HAUT * J.k); el.style.setProperty('--ku', (w / LARG).toFixed(4) + 'px'); J.sale = true; }

  let avant = 0, accu = 0;
  function image(t) {
    J.raf = requestAnimationFrame(image); if (document.hidden) return; const dt = Math.min(.05, (t - avant) / 1000 || 0); avant = t; let bouge = J.sale;
    const vise = J.mode === 'brasse' && !calme() ? 1 : 0; J.air = (J.air || 0) + (vise - (J.air || 0)) * Math.min(1, dt * (vise ? 5 : 2.6)); if (J.air < .01) J.air = 0;
    if (J.air || J.agite > .035) { accu += dt; let n = 0; while (accu > 1 / 100 && n++ < 5) { J.agite = pas(1 / 100, J.air); accu -= 1 / 100; } if (n >= 5) accu = 0; bouge = true; }
    for (const b of J.boules) if (b.ou === 'vole') { bouge = true; avance(b, t); } else if (b.ou === 'rail' && b.lu !== b.luV) { b.lu += (b.luV - b.lu) * Math.min(1, dt * 8); if (Math.abs(b.lu - b.luV) < .01) b.lu = b.luV; bouge = true; }
    if (!bouge) return; J.sale = false; dessine();
  }
  function dessine() {
    const L = J.boules.map(b => { const g = b.ou === 'globe', X = g ? G.x + b.x : b.px, Y = g ? G.y + b.y : b.py, Z = g ? G.z + b.z : b.pz; return { n: b.n, q: b.q, sx: ecranX(X), sy: ecranY(Y, Z), prof: Y - Z * .02, op: b.op == null ? 1 : b.op, lu: b.lu || 0, rail: !g, om: g ? Math.max(.45, Math.min(1.05, .92 - b.y * .50 + b.z * .22)) : 1 }; }).sort((a, b) => b.prof - a.prof); moteur.dessine(L, J.k);
  }
  function avance(b, t) { // une boule en route vers le rail
    const k = Math.max(0, Math.min(1, (t - b.t0) / b.dur)), a = Math.min(1, k / .2), T = TRAJETS[b.slot];
    if (k < .2) { const e = a * a * (3 - 2 * a), p = T.P[0]; b.px = b.de[0] + (p[0] - b.de[0]) * e; b.py = b.de[1] + (p[1] - b.de[1]) * e; b.pz = b.de[2] + (p[2] - b.de[2]) * e; b.q = qMel(b.qd, qTour(0, 0, 1, -T.L / R), e); }
    else { const u = (k - .2) / .8, e = u * (1.45 - .45 * u), s = T.L * Math.min(1, e), p = surTrajet(T, s); b.px = p[0]; b.py = p[1]; b.pz = p[2]; b.q = qTour(0, 0, 1, -(T.L - s) / R); }
    if (k >= 1) { b.ou = 'rail'; b.q = [0, 0, 0, 1]; if (b.fin) b.fin(); }
  }
  const demarre = () => { if (!J.raf) { avant = performance.now(); J.sale = true; J.raf = requestAnimationFrame(image); } }, arrete = () => { cancelAnimationFrame(J.raf); J.raf = 0; };
  const lance = (n, slot, dur) => new Promise(ok => { const b = J.boules[n - 1]; Object.assign(b, { ou: 'vole', slot, t0: performance.now(), dur, de: [G.x + b.x, G.y + b.y, G.z + b.z], qd: b.q, px: G.x + b.x, py: G.y + b.y, pz: G.z + b.z, lu: 0, luV: 0, op: 1, fin: ok }); if (calme()) { b.t0 -= dur; } });
  function rappelle() { for (const b of J.boules) if (b.ou !== 'globe') Object.assign(b, { ou: 'globe', fin: null, x: (Math.random() - .5) * .3, y: (Math.random() - .5) * .3, z: .42 - Math.random() * .2, vx: 0, vy: 0, vz: 0, lu: 0, op: 1 }); J.agite = 1; J.sale = true; } // les boules sorties retournent dans le globe
  function montre(boules, nums) { rappelle(); boules.forEach((n, i) => Object.assign(J.boules[n - 1], { ou: 'rail', slot: i, px: place(i), py: RAIL.y, pz: RAIL.z, q: [0, 0, 0, 1], lu: nums.includes(n) ? 1 : 0, luV: nums.includes(n) ? 1 : 0 })); J.sale = true; }

  /* ---------- 4. Le plateau et la partie ---------- */
  const table = () => (J.tables && J.nums.size ? J.tables[J.risque][J.nums.size] : null), casE = n => q(`.ke-plateau [data-n="${n}"]`);
  function plateau() { // allume les cases choisies
    el.querySelectorAll('.ke-plateau button').forEach(b => { const on = J.nums.has(+b.dataset.n); b.classList.toggle('c', on); b.setAttribute('aria-pressed', on); }); echelle(); bouton(); outils();
  }
  function echelle(vivant) { // l'échelle des gains : une marche par nombre de bons numéros
    const T = table(), e = q('.ke-echelle'); if (!T) { e.innerHTML = '<li class="vide">Choisis de 1 à 10 numéros</li>'; e.dataset.cle = ''; return; }
    const cle = J.risque + J.nums.size; if (e.dataset.cle !== cle) { e.dataset.cle = cle; const prem = Math.max(0, T.findIndex(x => x > 0)); e.innerHTML = T.map((x, k) => (k < prem ? '' : `<li data-k="${k}"><small>${k}</small><b>×${fr(x)}</b></li>`)).join(''); }
    e.querySelectorAll('li').forEach(l => { const k = +l.dataset.k; l.classList.toggle('la', !!vivant && k === J.touches); l.classList.toggle('passe', !!vivant && k < J.touches); }); q('.ke-chance').textContent = '';
    const v = m ? m.valeur() : 0, n = J.nums.size, C = (a, b) => { let r = 1; for (let i = 0; i < b; i++) r = r * (a - i) / (i + 1); return b < 0 || b > a ? 0 : r; }, P = k => C(n, k) * C(40 - n, 10 - k) / C(40, 10);
    q('.ke-table').innerHTML = T.map((x, k) => ({ x, k })).filter(o => o.x > 0).reverse().map(o => `<li><b>${o.k} sur ${n}</b><span>×${fr(o.x)}</span><em>${v ? Kit.montant(Math.floor(v * o.x)) : ''}</em><small>${P(o.k) > .02 ? fr(P(o.k) * 100) + ' %' : '1 sur ' + plein(1 / P(o.k))}</small></li>`).join('');
    q('.ke-chance').textContent = `Retour au joueur de cette table : ${fr(T.reduce((a, x, k) => a + x * P(k), 0) * 100, 2)} %, calculé exactement.`;
  }
  const garde = () => { try { return JSON.parse(localStorage.getItem('ke-nums') || '[]').filter(n => n >= 1 && n <= 40).slice(0, 10); } catch (e) { return []; } }, pareil = L => L.length === J.nums.size && L.every(n => J.nums.has(n));
  function outils() { const L = garde(), o = !!(J.enJeu || J.attend || J.auto); q('[data-o="mes"]').disabled = o || !L.length || pareil(L); q('[data-o="garde"]').disabled = o || !J.nums.size || pareil(L); q('[data-o="efface"]').disabled = o || !J.nums.size; q('[data-o="hasard"]').disabled = o; }
  function nettoie() { el.querySelectorAll('.ke-plateau .s, .ke-plateau .g').forEach(b => b.classList.remove('s', 'g')); q('.ke-grand').classList.remove('on'); }
  function dit(h, classe = '') { const e = q('.ke-dit'); e.className = 'ke-dit ' + classe; e.innerHTML = h; }
  const invite = () => dit(J.nums.size ? `<b>${J.nums.size}</b><span>numéro${J.nums.size > 1 ? 's' : ''} choisi${J.nums.size > 1 ? 's' : ''}</span>` : '<span>Choisis tes numéros</span>');
  function touche(n) {
    if (J.enJeu || J.auto) return; nettoie(); if (J.nums.has(n)) { J.nums.delete(n); son('bascule', { v: .4, vitesse: .85 }); } else { if (J.nums.size >= 10) { son('refus'); return czToast('Dix numéros au maximum.'); } J.nums.add(n); son('bascule', { v: .55 }); } plateau(); invite();
  }
  async function hasard(n) { const s = Array.from({ length: 40 }, (_, i) => i + 1); J.nums.clear(); nettoie(); plateau(); const L = []; for (let i = 0; i < n; i++) L.push(s.splice(Math.random() * s.length | 0, 1)[0]); L.sort((a, b) => a - b); const g = ++J.genH; for (const x of L) { if (g !== J.genH) return; J.nums.add(x); casE(x).classList.add('c'); son('bascule', { v: .35 }); if (!calme()) await dors(32); } plateau(); invite(); }
  J.genH = 0;
  function bouton() {
    const b = q('.ke-b1'), met = (h, off) => { if (b.dataset.h !== h) { b.dataset.h = h; b.innerHTML = h; } b.disabled = !!off; }, v = m ? m.valeur() : 0; b.dataset.garde = 'non';
    if (J.auto) return met(`<span>Arrêter</span><small>encore ${J.auto}</small>`); if (J.enJeu || J.attend) return met('<span>Tirage en cours</span>', true);
    if (!J.nums.size) return met('<span>Choisis tes numéros</span>', true); if (!v || v > S.balance) return met(`<span>Lancer le tirage</span><small>${v ? 'pas assez de jetons' : 'choisis une mise'}</small>`, true);
    met(`<span>${J.autoN ? `Lancer ${J.autoN} tirages` : 'Lancer le tirage'}</span><small>${Kit.montant(v)}${J.autoN ? ' chacun' : ''}</small>`);
  }
  const verrou = on => { m.actif(!on); q('.ke-risque').classList.toggle('fige', on); q('.ke-autos').classList.toggle('fige', on); q('.ke-plateau').classList.toggle('fige', on); outils(); bouton(); };

  function joue() {
    if (J.enJeu || J.attend || !J.nums.size) return; J.attend = true; J.gen++; J.genH++; verrou(true); nettoie(); J.touches = J.sorties = 0; echelle(); J.mode = 'brasse'; rappelle(); dit('<span>Les boules se mélangent</span>'); if (!J.son) { try { J.son = Sons.boucle('boules_brassage', { v: J.rapide ? .3 : .5 }); } catch (e) {} }
    Jeux.envoie('ke-joue', { nums: [...J.nums], mise: m.valeur(), risque: J.risque }); clearTimeout(J.tGarde); J.tGarde = setTimeout(() => { if (J.attend) fini(); }, 6000);
  }
  function fini() { J.attend = false; J.enJeu = null; J.mode = 'repos'; if (J.son) { J.son.stop(500); J.son = null; } verrou(!!J.auto); }
  async function tirage(o) { // les dix boules, une à une
    const g = ++J.gen; J.attend = false; clearTimeout(J.tGarde); J.enJeu = o; const S_ = new Set(o.nums), T = J.tables[o.risque][o.nums.length], vite = J.rapide || calme(), NOTES = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21]; bouton();
    await dors(vite ? 160 : 620); let derniere = null;
    for (let i = 0; i < 10; i++) {
      if (g !== J.gen) return; const n = o.boules[i], reste = 9 - i, espoir = !vite && i >= 7 && (T[Math.min(o.nums.length, J.touches + reste + 1)] || 0) >= 5; // les dernières boules prennent leur temps s'il y a gros à gagner
      el.classList.toggle('ke-suspense', espoir); if (espoir) await dors(260 + (i - 7) * 170); if (g !== J.gen) return;
      const dur = vite ? 300 : 760 - i * 14; son('boule_sort', { v: vite ? .4 : .7 }); derniere = lance(n, i, dur).then(() => {
        if (g !== J.gen) return; const bon = S_.has(n), c = casE(n); c.classList.add(bon ? 'g' : 's'); J.sorties++; if (bon) { J.touches++; J.boules[n - 1].luV = 1; son('numero_touche', { v: .8, demi: NOTES[J.touches - 1] }); echelle(true); } else son('bille_pose', { v: .25 });
        dit(`<b>${J.touches}</b><span>bon${J.touches > 1 ? 's' : ''} numéro${J.touches > 1 ? 's' : ''}</span><small>boule ${J.sorties} sur 10</small>`);
      }); await dors(vite ? 75 : 430 + (i > 6 ? (i - 6) * 60 : 0));
    }
    await derniere; if (g !== J.gen) return; el.classList.remove('ke-suspense'); J.mode = 'repos'; if (J.son) { J.son.stop(700); J.son = null; } echelle(true); Jeux.envoie('ke-fini', { id: o.id }); resultat(o, g, vite);
  }
  async function resultat(o, g, vite) {
    J.net += o.gain - o.mise; const net = o.gain - o.mise;
    if (o.gain > 0) {
      dit(`<small>${o.touches} bon${o.touches > 1 ? 's' : ''} numéro${o.touches > 1 ? 's' : ''}, ×${fr(o.mult)}</small><b class="gain">0</b><span>${net > 0 ? 'gagnés' : 'rendus'}</span>`, net > 0 ? 'gain' : ''); Kit.compte(q('.ke-dit b'), 0, o.gain, vite ? 260 : Math.min(1500, 450 + o.mult * 20));
      if (net > 0) { if (!vite || o.mult >= 5) son(o.mult < 3 ? 'gain_petit' : o.mult < 10 ? 'gain_moyen' : o.mult < 50 ? 'gain_gros' : 'gain_enorme'); if (o.mult >= 3) Kit.pieces(q('.ke-dit'), null, Math.min(22, 5 + Math.round(Math.log2(o.mult) * 3))); if (o.mult >= 50) { const e = q('.ke-grand'); e.innerHTML = `<div><small>${o.touches} sur ${o.nums.length}, ×${fr(o.mult)}</small><b>0</b><span>jetons</span></div>`; e.classList.add('on'); Kit.compte(e.querySelector('b'), 0, o.gain, 1900); son('pieces_pluie', { delai: .5 }); setTimeout(() => e.classList.remove('on'), 4000); await dors(1800); } }
    } else { dit(`<b>${o.touches}</b><span>bon${o.touches > 1 ? 's' : ''} numéro${o.touches > 1 ? 's' : ''}</span><small>Pas de gain</small>`, 'rien'); if (!vite) son('perte', { v: .6 }); }
    J.enJeu = null; if (J.auto) J.auto--; const encore = J.auto > 0; if (!encore) { J.auto = 0; verrou(false); } else bouton();
    if (encore) { await dors(vite ? 420 : 1300); if (g !== J.gen || !J.auto) { if (!J.enJeu && !J.attend) verrou(!!J.auto); return; } if (m.valeur() > S.balance) { J.auto = 0; verrou(false); return czToast('Tirages arrêtés : pas assez de jetons.'); } joue(); }
  }
  function historique() { q('.ke-hist').innerHTML = J.hist.length ? J.hist.slice(0, 8).map(h => `<li><span>${h.b.map(n => `<i class="${h.n.includes(n) ? 'g' : ''}">${n}</i>`).join('')}</span><b class="${h.m > 0 ? 'g' : ''}">${h.m > 0 ? '×' + fr(h.m) : 'rien'}</b></li>`).join('') : '<li class="vide">Les derniers tirages s\'afficheront ici.</li>'; }
  function equite() { const p = J.preuve; q('.ke-equite').innerHTML = `<p>Les boules sont fixées avant ta mise. L'empreinte est le scellé du prochain tirage ; sa clé est donnée juste après.</p><dl><dt>Prochain tirage, empreinte</dt><dd>${J.hash || '…'}</dd>${p ? `<dt>Dernier tirage, empreinte</dt><dd>${p.hash}</dd><dt>Sa clé</dt><dd>${p.graine}</dd><dt>Ses boules</dt><dd>${p.boules.join(' · ')}</dd>` : ''}</dl><p>Pour vérifier : SHA-256 de la clé redonne l'empreinte. La boule n vient de HMAC-SHA256(clé, « boule:n ») en comptant à partir de 0, parmi les numéros qui restent.</p>`; }

  socket.on('ke-etat', o => { J.tables = o.tables; J.hash = o.hash; J.preuve = o.preuve; J.hist = o.hist || []; if (!el) return; echelle(); historique(); equite(); if (o.jeu && J.ouvert && !J.enJeu) { J.nums = new Set(o.jeu.nums); J.risque = o.jeu.risque; risque(); plateau(); J.enJeu = o.jeu; montre(o.jeu.boules, o.jeu.nums); o.jeu.boules.forEach(n => casE(n).classList.add(o.jeu.nums.includes(n) ? 'g' : 's')); J.touches = o.jeu.touches; echelle(true); Jeux.envoie('ke-fini', { id: o.jeu.id }); resultat(o.jeu, J.gen, true); } else if (J.ouvert) bouton(); });
  socket.on('ke-tirage', o => { J.hash = o.hash; if (el && J.ouvert) { equite(); tirage(o); } });
  socket.on('ke-refus', () => { if (!el) return; J.auto = 0; fini(); invite(); });
  socket.on('ke-regle', o => { J.preuve = o.preuve; J.hist.unshift({ b: o.preuve.boules, n: J.enJeu && J.enJeu.id === o.id ? J.enJeu.nums : [...J.nums], t: o.touches, m: o.mult }); if (el) { historique(); equite(); } });
  const risque = () => q('.ke-risque').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.r === J.risque));

  Jeux.monte('ke', {
    html: `
    <section class="cz-stage ke-scene">
      <div class="ke-machine"><img src="${IMG}arriere.webp" alt="" draggable="false"><canvas></canvas><img class="ke-avant" src="${IMG}avant.webp" alt="" draggable="false">
        <div class="ke-dit" role="status" aria-live="polite"></div><button type="button" class="ke-vite" aria-pressed="false">${Kit.icone('eclair')} Rapide</button></div>
      <ol class="ke-echelle" aria-label="Gains selon le nombre de bons numéros"></ol>
      <div class="ke-plateau" role="group" aria-label="Numéros de 1 à 40">${Array.from({ length: 40 }, (_, i) => `<button type="button" data-n="${i + 1}" data-son="" aria-pressed="false"><span>${i + 1}</span></button>`).join('')}</div>
      <div class="ke-outils"><button type="button" data-o="hasard">${Kit.icone('de')}<span>Au hasard</span></button><button type="button" data-o="mes">${Kit.icone('etoile')}<span>Mes numéros</span></button><button type="button" data-o="garde">${Kit.icone('coche')}<span>Retenir</span></button><button type="button" data-o="efface">${Kit.icone('effacer')}<span>Effacer</span></button></div>
      <div class="ke-grand"></div>
    </section>
    <div class="cz-controls"><div class="cz-panel ke-reglages">
      <div id="keMise"></div>
      <div><h4>Risque</h4><div class="cz-seg ke-risque" role="group" aria-label="Risque">${RISQUES.map(([r, n]) => `<button type="button" data-r="${r}"${r === 'vif' ? ' class="on"' : ''}>${n}</button>`).join('')}</div></div>
      <div><h4>Tirages à la suite</h4><div class="cz-seg ke-autos" role="group" aria-label="Tirages à la suite">${AUTOS.map(n => `<button type="button" data-a="${n}"${n ? '' : ' class="on"'}>${n || 'Un seul'}</button>`).join('')}</div></div>
    </div></div>
    <div class="cz-cta ke-cta"><button type="button" class="cz-btn cz-btn--gold cz-btn--xl cz-btn--block ke-b1" data-son=""></button></div>
    <div class="cz-panel card ke-panneau"><h4>Gains et chances</h4><ul class="ke-table"></ul><p class="ke-chance"></p></div>
    <div class="cz-panel card ke-panneau"><h4>Derniers tirages</h4><ul class="ke-hist"></ul></div>
    <details class="ja-fair"><summary>${Kit.icone('cadenas')} Équité</summary><div class="ke-equite"></div></details>
    <div class="rank-card card"><h4>Classement en direct <small class="rankMe"></small></h4><div class="rankList"></div></div>`,
    init(e) {
      el = e; cv = q('.ke-machine canvas'); m = Kit.mise(q('#keMise'), { id: 'keBet', defaut: 10, etiquette: 'Ta mise', onChange() { bouton(); echelle(); } });
      q('.ke-plateau').addEventListener('click', x => { const b = x.target.closest('button'); if (b) touche(+b.dataset.n); });
      q('.ke-outils').addEventListener('click', x => { const b = x.target.closest('button'); if (!b || b.disabled || J.enJeu || J.auto) return; const o = b.dataset.o; if (o === 'hasard') return hasard(J.nums.size || 5); nettoie(); if (o === 'mes') J.nums = new Set(garde()); if (o === 'efface') J.nums.clear(); if (o === 'garde') { try { localStorage.setItem('ke-nums', JSON.stringify([...J.nums])); } catch (y) {} czToast('Numéros retenus.'); } plateau(); if (o !== 'garde') invite(); });
      q('.ke-risque').addEventListener('click', x => { const b = x.target.closest('button'); if (!b || J.enJeu || J.auto) return; J.risque = b.dataset.r; risque(); echelle(); });
      q('.ke-autos').addEventListener('click', x => { const b = x.target.closest('button'); if (!b || J.auto) return; J.autoN = +b.dataset.a; q('.ke-autos').querySelectorAll('button').forEach(y => y.classList.toggle('on', y === b)); bouton(); });
      q('.ke-vite').addEventListener('click', () => { J.rapide = !J.rapide; q('.ke-vite').classList.toggle('on', J.rapide); q('.ke-vite').setAttribute('aria-pressed', J.rapide); });
      q('.ke-b1').addEventListener('click', () => { if (J.auto) { J.auto = 0; if (!J.enJeu && !J.attend) { J.gen++; verrou(false); } else bouton(); return; } J.auto = J.autoN; J.net = 0; son('clic'); if (scrollY > 60 && innerWidth < 1000) scrollTo({ top: 0, behavior: calme() ? 'auto' : 'smooth' }); joue(); }); q('.ke-grand').onclick = () => q('.ke-grand').classList.remove('on');
      addEventListener('resize', () => { if (J.ouvert) mesure(); }); remplis(); historique();
    },
    ouvre() { J.ouvert = true; J.gen++; J.enJeu = null; J.attend = false; J.auto = 0; J.mode = 'repos'; choisitMoteur(); mesure(); demarre(); verrou(false); plateau(); invite(); Jeux.envoie('ke-etat'); },
    ferme() { J.ouvert = false; J.gen++; if (J.enJeu) Jeux.envoie('ke-fini', { id: J.enJeu.id }); J.enJeu = null; J.attend = false; J.auto = 0; J.mode = 'repos'; arrete(); if (J.son) { J.son.stop(80); J.son = null; } el.classList.remove('ke-suspense'); nettoie(); rappelle(); },
    sync() { if (J.ouvert) bouton(); }
  });
})();
