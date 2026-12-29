'use strict';
/* =====================================================================
   ROULETTE-ROUE.JS — la roue commune aux deux roulettes (en direct et solo)
   -------------------------------------------------------------------
   La roue est modélisée et éclairée dans Blender (Cycles). Ici on replace ces images sur la vraie
   forme de la roue, en WebGL : le bois, les ombres et les reflets viennent du rendu et ne bougent pas,
   seuls les numéros, les cloisons, la tourelle et la bille tournent. À l'arrêt, l'image est celle de Blender.
   La bille suit des trajectoires calculées par une vraie simulation (roulement, rebonds sur les losanges,
   sauts de case) : on choisit la trajectoire, puis on cale le cylindre pour que la bonne case soit dessous.

     const roue = RlRoue.cree(boite, { horloge: () => Date.now(), son: (type, force) => {}, bande: () => false });
     roue.repos({ num, v, t0, D })        la bille dort dans sa case (dernier tirage)
     roue.lance({ num, v, t0, D, libre }) lancer : la bille est posée à t0 + D ; libre = roulette solo
     roue.marche(true|false)              dessine ou non ; roue.detruit()
   Angles : en radians, sens des aiguilles d'une montre, 0 = fond de la table.
   ===================================================================== */
const RlRoue = (() => {
  const ORDRE = GAMES.RL_ORDER, N = 37, TAU = Math.PI * 2, SEG = TAU / N, R = .105, IMG = '/img/rl/', V = (document.currentScript.src.split('?')[1] || '').replace(/^/, '?');
  const WS = 1.9, W0 = .11; // vitesse du cylindre pendant la chute de la bille, puis au repos (rad/s)
  const CASE_FIN = -.17;    // où la case gagnante s'arrête presque : juste à gauche du fond, face à la caméra
  /* ---------- Profils (rayon, hauteur) en décimètres : les mêmes que dans Blender ---------- */
  const CUVE = [[4.10, 0], [4.12, .6], [4.12, 1.08], [4.09, 1.19], [4.02, 1.27], [3.92, 1.3], [3.8, 1.3], [3.72, 1.275], [3.675, 1.22], [3.665, 1.17], [3.645, 1.115], [3.6, 1.07], [3.53, 1.04], [3.44, 1.022], [3.34, 1.005], [3.31, .995], [2.6, .675], [2.585, .688], [2.555, .682], [2.535, .655], [2.53, .5]];
  const BORD = [[2.505, .5], [2.505, .6], [2.49, .626], [2.465, .63], [2.445, .62]], PEINT = [[2.445, .618], [2.105, .512], [2.075, .5], [2.05, .365], [1.665, .338], [1.632, .5]];
  const JONC = [[1.632, .5], [1.622, .52], [1.6, .53], [1.575, .528], [1.56, .518]], CONE = [[1.56, .518], [1.3, .606], [1, .69], [.72, .752], [.52, .785], [.2, .80]];
  const TOUR = [[.52, .785], [.515, .815], [.49, .835], [.4, .845], [.34, .865], [.3, .9], [.27, .96], [.245, 1.02], [.235, 1.06], [.25, 1.09], [.29, 1.105], [.31, 1.13], [.31, 1.16], [.29, 1.185], [.24, 1.2], [.19, 1.215], [.155, 1.25], [.135, 1.31], [.13, 1.36], [.145, 1.385], [.17, 1.4], [.175, 1.42], [.16, 1.44], [.115, 1.455], [.085, 1.475], [.075, 1.5], [.1, 1.525], [.125, 1.56], [.132, 1.6], [.12, 1.645], [.09, 1.68], [.045, 1.7], [0, 1.705]];
  /* ---------- Les deux caméras du rendu Blender ; X, Y = position dans l'image, en demi-largeurs ---------- */
  const CAMS = { A: { p: [0, -10.2, 11.8], v: [0, -.55, .45], f: 57 }, B: { p: [0, -1.05, 5.6], v: [0, 1.93, .42], f: 58 } };
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], norm = a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const lerp = (a, b, k) => a + (b - a) * k, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), doux = x => { x = clamp(x, 0, 1); return x * x * x * (x * (x * 6 - 15) + 10); };
  // matrice (colonnes) : point → (X, Y, profondeur, distance) ; cadre = [centre x, centre y, demi-largeur, demi-hauteur]
  function matrice(c, cadre = [0, 0, 1, 1]) {
    const f = norm(sub(c.v, c.p)), r = norm(cross(f, [0, 0, 1])), u = cross(r, f), k = c.f / 18, [cx, cy, hw, hh] = cadre, n = .6, l = 70, a = (l + n) / (l - n), b = -2 * l * n / (l - n);
    const L1 = r.map((x, i) => x * k / hw - f[i] * cx / hw), L2 = u.map((x, i) => x * k / hh - f[i] * cy / hh), L3 = f.map(x => x * a), t = [-dot(L1, c.p), -dot(L2, c.p), -dot(L3, c.p) + b, -dot(f, c.p)];
    return new Float32Array([L1[0], L2[0], L3[0], f[0], L1[1], L2[1], L3[1], f[1], L1[2], L2[2], L3[2], f[2], t[0], t[1], t[2], t[3]]);
  }
  const proj = (m, x, y, z) => { const w = m[3] * x + m[7] * y + m[11] * z + m[15]; return [(m[0] * x + m[4] * y + m[8] * z + m[12]) / w, (m[1] * x + m[5] * y + m[9] * z + m[13]) / w, w]; };
  const MA = matrice(CAMS.A), MB = matrice(CAMS.B);

  /* =====================================================================
     1. LE MOUVEMENT — fonction pure du temps : tout le monde voit la même chose au même instant
     ===================================================================== */
  let lots = null; // trajectoires simulées
  function deplie(q) { // écarts sur un octet → tableaux angle / rayon / hauteur
    const s = atob(q.b), n = q.n, K = [1000, 500, 500], T = [];
    for (let k = 0, i = 0; k < 3; k++) { const a = new Float32Array(n); let x = q.d[k]; a[0] = x / K[k]; for (let j = 1; j < n; j++, i++) { let d = s.charCodeAt(i); if (d > 127) d -= 256; x += d; a[j] = x / K[k]; } T.push(a); }
    const touche = T[1].findIndex(r => r < 2.5); // la bille touche le cylindre
    return { a0: q.a, q0: q.q, c: q.c, w: q.w, n, A: T[0], R: T[1], Z: T[2], duree: (n - 1) / 60, touche: Math.max(0, touche) / 60, evts: q.e };
  }
  let lotsP = null; const chargeLots = () => lotsP || (lotsP = fetch(IMG + 'billes.json' + V).then(r => r.json()).then(j => (lots = { lon: j.lon.map(deplie), cou: j.cou.map(deplie) })).catch(e => { lotsP = null; throw e; })); // toujours une promesse ; nouvel essai possible si le réseau a coupé
  const mod = (x, m) => ((x % m) + m) % m;
  /** prépare un lancer. a0 = angle du cylindre à t0 (sans effet sur l'arrivée en mode direct : un joueur en retard retombe juste) */
  function plan(o, a0) {
    const D = (o.D || 8000) / 1000, L = lots.lon, C = lots.cou, liste = o.libre && D < 4.7 ? C : L, T = liste[o.v % liste.length], tc = Math.max(.25, D - T.duree), i = ORDRE.indexOf(o.num);
    const qFin = T.q0 + WS * T.duree, bFin = T.a0 + T.A[T.n - 1], decale = (T.c - i) * SEG, m = (WS - W0) * tc;
    let best = null;
    for (let j = 0; j < 8; j++) for (const beta of o.libre ? [0, 45, -45, 90, -90] : [0]) { // la roue est la même tous les 45° : on choisit l'orientation la plus naturelle
      const J = j * Math.PI / 4, be = beta * Math.PI / 180; let c = mod(be + CASE_FIN - (bFin + J), TAU); if (c < .55) c += TAU;
      let F = mod(T.q0 + decale + J - a0 - W0 * tc, TAU); while (F < .42 * m) F += TAU;
      const cout = o.libre ? 2.2 * Math.abs(F - .6 * m) / Math.max(1, tc) + 1.3 * Math.abs(c - 1.3) + .9 * Math.abs(be) : Math.abs(c - 1.3); // en direct : ne dépend pas de a0
      if (!best || cout < best.cout) best = { cout, J, be, c, F };
    }
    const k = clamp(1.5 / tc, .26, 1.3);
    return Object.assign(best, { T, tc, D, i, m, k, a0, decale, t0: o.t0, num: o.num, qFin: qFin + decale + best.J, tau: best.c / (WS - W0) });
  }
  // angle du cylindre, u secondes après t0
  function angle(P, u) {
    if (u < P.tc) { const x = clamp(u / P.tc, 0, 1); return P.a0 + W0 * u + P.F * (3 * x * x - 2 * x * x * x) + P.m * (x * x * x - x * x); }
    const T0 = P.qFin - WS * P.T.duree; if (u < P.D) return T0 + WS * (u - P.tc);
    const e = u - P.D; return P.qFin + W0 * e + P.c * (1 - Math.exp(-e / P.tau));
  }
  // bille : [angle, rayon, hauteur] u secondes après t0
  function bille(P, u) {
    const T = P.T;
    if (u >= P.D) { const n = T.n - 1; return [angle(P, u) + (P.i + mod((T.a0 + T.A[n] - T.q0 - WS * T.duree) / SEG, 1)) * SEG, T.R[n], T.Z[n]]; }
    if (u < P.tc) { const x = P.tc - Math.max(0, u); return [T.a0 + P.J - T.w / P.k * (Math.exp(P.k * x) - 1), lerp(3.545, T.R[0], doux(1 - x / .5)), lerp(1.158, T.Z[0], doux(1 - x / .5))]; }
    const s = clamp((u - P.tc) * 60, 0, T.n - 1), i = Math.min(T.n - 2, Math.floor(s)), f = s - i; return [T.a0 + P.J + lerp(T.A[i], T.A[i + 1], f), lerp(T.R[i], T.R[i + 1], f), lerp(T.Z[i], T.Z[i + 1], f)];
  }

  /* =====================================================================
     2. LES FORMES
     ===================================================================== */
  function tourne(P, seg, mat, out) { // surface de révolution, couture doublée pour que le motif tourne sans raccord visible
    let L = [0]; for (let i = 1; i < P.length; i++) L.push(L[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); const tot = L[L.length - 1];
    for (let k = 0; k < P.length - 1; k++) { // chaque bande a ses propres normales (arêtes nettes), adoucies si l'angle est faible
      const nn = i => { const a = P[i], b = P[i + 1]; return norm([b[1] - a[1], 0, a[0] - b[0]]); }, n0 = nn(k), av = k > 0 ? nn(k - 1) : n0, ap = k < P.length - 2 ? nn(k + 1) : n0, lis = (a, b) => dot(a, b) > .72 ? norm([a[0] + b[0], 0, a[2] + b[2]]) : a, na = lis(n0, av), nb = lis(n0, ap), base = out.v.length / 9;
      for (let i = 0; i <= seg; i++) { const a = i / seg * TAU, s = Math.sin(a), c = Math.cos(a); for (const [q, n, l] of [[P[k], na, L[k]], [P[k + 1], nb, L[k + 1]]]) { const g = n[2] < -.2 ? -1 : 1; out.v.push(q[0] * s, q[0] * c, q[1], n[0] * s * g, n[0] * c * g, n[2] * g, i / seg, l / tot, mat); } }
      for (let i = 0; i < seg; i++) { const b = base + i * 2; out.i.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
    }
  }
  function lame(a, out) { // cloison de laiton : petite plaque au sommet arrondi, posée à l'angle a
    const r0 = 1.655, r1 = 2.058, z0 = .33, z1 = .462, e = .0145, s = Math.sin(a), c = Math.cos(a), coupe = [[-e, z0, -1, 0], [-e, z1 - e, -.95, .3], [-e * .5, z1, -.35, .94], [e * .5, z1, .35, .94], [e, z1 - e, .95, .3], [e, z0, 1, 0]], base = out.v.length / 9;
    const pt = (r, t, z, nr, nt, nz) => out.v.push(r * s + t * c, r * c - t * s, z, nr * s + nt * c, nr * c - nt * s, nz, 0, 0, 0);
    coupe.forEach(([t, z, nt, nz]) => { pt(r0, t, z, 0, nt, nz); pt(r1, t, z, 0, nt, nz); }); for (let i = 0; i < 5; i++) { const b = base + i * 2; out.i.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
    [[r0, -1], [r1, 1]].forEach(([r, g]) => { const b = out.v.length / 9; [[-e, z0], [e, z0], [e, z1 - e * .4], [-e, z1 - e * .4]].forEach(([t, z]) => pt(r, t, z, g, 0, 0)); out.i.push(b, b + 1, b + 2, b, b + 2, b + 3); });
  }
  function tige(a, r0, r1, z, prof, out) { // bras de la tourelle : révolution autour d'un rayon
    const s = Math.sin(a), c = Math.cos(a), n = 14, base = out.v.length / 9;
    prof.forEach(([x, q], i) => { const p0 = prof[Math.max(0, i - 1)], p1 = prof[Math.min(prof.length - 1, i + 1)], dx = p1[0] - p0[0], dq = p1[1] - p0[1], l = Math.hypot(dx, dq) || 1; for (let j = 0; j <= n; j++) { const b = j / n * TAU, cb = Math.cos(b), sb = Math.sin(b), r = r0 + x * (r1 - r0), nr = -dq / l, nq = dx / l, t = q * cb; out.v.push(r * s + t * c, r * c - t * s, z + q * sb, nr * s + nq * cb * c, nr * c - nq * cb * s, nq * sb, 0, 0, 1); } });
    for (let i = 0; i < prof.length - 1; i++) for (let j = 0; j < n; j++) { const b = base + i * (n + 1) + j; out.i.push(b, b + 1, b + n + 1, b + 1, b + n + 2, b + n + 1); }
  }
  const BRAS = (() => { const P = [[0, .034], [.80, .034], [.81, .05], [.83, .054], [.85, .05], [.86, .034], [.875, .034]]; for (let i = 0; i <= 10; i++) { const a = Math.PI * (.12 + .88 * i / 10); P.push([1 - Math.cos(a) * .078 / .61 * 1, Math.sin(a) * .078]); } return P; })(); // tige, bague, boule

  /* =====================================================================
     3. LE DESSIN (WebGL 2)
     ===================================================================== */
  const COMMUN = `#version 300 es
  precision highp float;precision highp sampler2D;
  uniform sampler2D tFA,tFB,tLA,tLB,tGA,tGB,tEnv; uniform float uK,uExpo,uSom; uniform vec4 uBi; uniform float uBo,uHab; uniform vec3 uTeinte,uBois,uMet; uniform vec2 uR;
  out vec4 sortie;
  const vec3 LAMPE=vec3(-.191,-.359,.9135);
  vec3 dec(vec3 e,float s){vec3 y=pow(e,vec3(2.2));return s*y/(1.-min(y,vec3(.985)));}
  // matières de la boutique : le bois et le laiton de la photo changent de teinte, la lumière reste
  vec3 habille(vec3 c){if(uHab<.5)return c;float l=dot(c,vec3(.30,.59,.11)),m=smoothstep(.40,.60,c.g/max(c.r,1e-4));return mix(c.r*1.7*uBois+l*l*.35*(uBois+.05),l*uMet*1.25,m);}
  float dans(vec2 u){vec2 d=min(u,1.-u);return smoothstep(0.,.05,min(d.x,d.y));}
  // courbe de film AgX (la même que Blender), puis coins assombris et grain anti-bandes
  vec3 agx(vec3 v){const mat3 m=mat3(.842479062253094,.0423282422610123,.0423756549057051,.0784335999999992,.878468636469772,.0784336,.0792237451477643,.0791661274605434,.879142973793104);const mat3 n=mat3(1.19687900512017,-.0528968517574562,-.0529716355144438,-.0980208811401368,1.15190312990417,-.0980434501171241,-.0990297440797205,-.0989611768448433,1.15107367264116);
    v=m*v;v=clamp((log2(max(v,1e-7))+12.47393)/16.5,0.,1.);vec3 a=v*v,b=a*a;v=15.5*b*a-40.14*b*v+31.96*b-6.868*a*v+.4298*a+.1191*v-.00232;
    float l=dot(v,vec3(.2126,.7152,.0722));v=pow(max(v,0.),vec3(1.18));v=mix(vec3(dot(v,vec3(.2126,.7152,.0722))),v,1.14);return clamp(n*v,0.,1.);}
  vec4 fini(vec3 c,float a){vec2 q=gl_FragCoord.xy/uR-.5;c*=uExpo*(1.-uSom*smoothstep(.18,.62,length(q*vec2(1.,.92))));c=agx(c);c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/200.;return vec4(c*a,a);}
  // ombre de la bille : contact + ombre portée par la lampe
  float ombre(vec3 p,vec3 n){vec3 d=uBi.xyz-p;float l=length(d),q=uBi.w/l;float ao=1.-.85*clamp(dot(n,d/l),0.,1.)*q*q;float t=dot(d,LAMPE);float per=length(d-LAMPE*t),pen=.03+.13*max(t,0.);float s=t>-.03?(1.-smoothstep(uBi.w-pen*.8,uBi.w+pen,per))*(uBi.w*uBi.w)/((uBi.w+pen*.35)*(uBi.w+pen*.35)):0.;return mix(1.,ao*(1.-.72*s),uBo);}
  `;
  const VS = `#version 300 es
  layout(location=0) in vec3 aP;layout(location=1) in vec3 aN;layout(location=2) in vec3 aU;
  uniform mat4 uV,uA,uB;uniform float uRot;out vec3 vP,vN,vU;out vec4 vA,vB;
  void main(){vec3 p=aP,n=aN;if(uRot!=0.){float s=sin(uRot),c=cos(uRot);p.xy=vec2(c*p.x+s*p.y,-s*p.x+c*p.y);n.xy=vec2(c*n.x+s*n.y,-s*n.x+c*n.y);}vP=p;vN=n;vU=aU;vA=uA*vec4(p,1.);vB=uB*vec4(p,1.);gl_Position=uV*vec4(p,1.);}`;
  const VAR = 'in vec3 vP,vN,vU;in vec4 vA,vB;';
  // cuve et tapis : le rendu Blender, plaqué sur la forme
  const F_FOND = COMMUN + VAR + `void main(){vec2 a=vA.xy/vA.w,b=vB.xy/vB.w;vec3 c=dec(texture(tFA,vec2(a.x/1.25,a.y/.8)*.5+.5).rgb,.5);
    vec2 ub=vec2(b.x,b.y/.71635)*.5+.5;float w=uK*dans(ub)*step(0.,vB.w);if(w>0.)c=mix(c,dec(texture(tFB,ub).rgb,.5),w);
    if(vU.z<.5){float l=dot(c,vec3(.25,.6,.15));c=mix(c,l*uTeinte,step(.0001,uTeinte.x+uTeinte.y));c*=1.-.8*smoothstep(1.05,1.7,abs(a.x));}else c=habille(c);
    sortie=fini(c*ombre(vP,normalize(vN)),1.);}`;
  // cylindre : couleur qui tourne × lumière fixe + reflets fixes
  const F_CYL = COMMUN + VAR + `uniform sampler2D tBande,tBois;uniform float uAng,uFlou,uGain,uCase;
    void main(){vec2 a=vA.xy/vA.w,b=vB.xy/vB.w,ua=vec2(a.x,a.y/.8)*.5+.5,ub=vec2(b.x,b.y/.71635)*.5+.5;float w=uK*dans(ub);
    vec3 L=dec(texture(tLA,ua).rgb,.5),G=dec(texture(tGA,ua).rgb,.5);if(w>0.){L=mix(L,dec(texture(tLB,ub).rgb,.5),w);G=mix(G,dec(texture(tGB,ub).rgb,.5),w);}
    L*=2.;vec3 al=vec3(0.);float ao=1.;
    if(vU.z<1.5){float u=vU.x-uAng;if(uFlou<.0003)al=texture(tBande,vec2(u,vU.y)).rgb;else{for(int i=-4;i<=4;i++)al+=texture(tBande,vec2(u+uFlou*float(i)*.25,vU.y)).rgb;al/=9.;} // flou de vitesse
      float f=abs(fract(u*37.)-.5)*2.,bas=smoothstep(.36,.42,vU.y);ao=mix(1.,mix(.34,1.,smoothstep(1.,.62,f)),bas);
      float ici=1.-smoothstep(.485,.515,abs(mod(u*37.-uCase-.5+18.5,37.)-18.5));al*=1.+uGain*(ici*1.3-.55*(1.-ici));G*=1.-uGain*.4*(1.-ici);al+=uGain*ici*al*al*3.;}
    else if(vU.z<2.5){float s=sin(uAng*6.2831853),c=cos(uAng*6.2831853);vec2 p=vec2(c*vP.x-s*vP.y,s*vP.x+c*vP.y);al=texture(tBois,abs(p)/1.58).rgb*(1.-.45*uGain);if(uHab>.5)al=al.r*uBois*1.1;}
    if(uHab>.5){float g=dot(G,vec3(.3,.59,.11));G=mix(G,g*uMet*1.2,.92);}
    sortie=fini((al*L*ao+G)*ombre(vP,normalize(vN)),1.);}`;
  const F_METAL = COMMUN + VAR + `uniform vec3 uOeil;void main(){vec3 n=normalize(vN),v=normalize(uOeil-vP);if(dot(n,v)<0.)n=-n;vec3 r=reflect(-v,n);
    vec2 e=vec2(.5+atan(r.x,r.y)/6.2831853,.5+asin(clamp(r.z,-1.,1.))/3.14159265);vec3 c=dec(textureLod(tEnv,e,vU.z<.5?3.4:1.6).rgb,1.5);float f=pow(1.-max(dot(n,v),0.),5.);
    float ao=vU.z<.5?mix(.22,1.,smoothstep(.34,.46,vP.z)):1.;if(uHab>.5)c=vec3(dot(c,vec3(.45,.42,.13)));sortie=fini(c*mix(uHab>.5?uMet*.92:vec3(.90,.60,.24),vec3(1.),f)*ao*1.15*ombre(vP,n),1.);}`;
  const F_TOUR = COMMUN + VAR + `uniform sampler2D tTour;uniform vec3 uOeil;void main(){vec2 a=vA.xy/vA.w;vec2 u=(vec2(a.x,a.y/.8)*.5+.5-vec2(.40,.46))/vec2(.20,.26);vec3 c=dec(texture(tTour,u).rgb,.5);
    vec3 n=normalize(vN),v=normalize(uOeil-vP),r=reflect(-v,n);vec2 e=vec2(.5+atan(r.x,r.y)/6.2831853,.5+asin(clamp(r.z,-1.,1.))/3.14159265);if(uHab>.5)c=dot(c,vec3(.32,.56,.12))*uMet*1.35;c=mix(c,dec(textureLod(tEnv,e,1.4).rgb,1.5)*(uHab>.5?uMet*.92:vec3(.9,.6,.24)),uK);sortie=fini(c,1.);}`;
  const VS_BILLE = `#version 300 es
  layout(location=0) in vec3 aP;uniform mat4 uV;uniform vec4 uC[28];uniform float uOp[28];out vec3 vP,vN;out float vO;
  void main(){vec4 c=uC[gl_InstanceID];vP=c.xyz+aP*c.w;vN=aP;vO=uOp[gl_InstanceID];gl_Position=uV*vec4(vP,1.);}`;
  const F_BILLE = COMMUN + `in vec3 vP,vN;in float vO;uniform vec3 uOeil,uSol,uBC;uniform vec4 uBM;uniform float uCreux;
  void main(){vec3 n=normalize(vN),v=normalize(uOeil-vP),r=reflect(-v,n);vec2 e=vec2(.5+atan(r.x,r.y)/6.2831853,.5+asin(clamp(r.z,-1.,1.))/3.14159265);
    float dif=max(dot(n,LAMPE)*.82+.18,0.);vec3 am=mix(uSol,vec3(.16,.12,.085),n.z*.5+.5)*mix(1.,.55+.45*n.z,uCreux);
    float nv=max(dot(n,v),0.);vec3 bc=uBC;if(uBM.z>0.){vec3 ir=.5+.5*cos(6.2832*(nv*1.2+n.x*.35+n.z*.25+vec3(0.,.33,.62)));bc=mix(bc,ir,uBM.z);}vec3 c=bc*(dif*vec3(1.55,1.18,.78)+am*1.6)*(1.-uBM.x)+bc*uBM.y;float f=mix(.04,.82,uBM.x)+(1.-mix(.04,.82,uBM.x))*pow(1.-nv,5.);
    vec3 rf=dec(textureLod(tEnv,e,1.).rgb,1.5);float sp=pow(max(dot(r,LAMPE),0.),420.)*26.;sortie=fini(c+rf*f*.9+vec3(1.,.85,.62)*sp,vO);}`;

  // habits de la boutique : bois, métal (teintes linéaires), bille et sa nature [métal, lueur, irisation, 0]
  const HABITS = {
    argentee: { bois: [.060, .058, .064], met: [.80, .82, .86], bille: [.62, .64, .68], nature: [1, 0, 0, 0], leger: 'grayscale(1) brightness(.92)' },
    orrose: { bois: [.25, .055, .085], met: [1., .60, .47], bille: [.93, .86, .84], nature: [.12, 0, .22, 0], leger: 'hue-rotate(-18deg) saturate(1.1)' },
    cadran: { bois: [.018, .040, .165], met: [.74, .82, .96], bille: [.70, .82, 1.], nature: [0, .55, .45, 0], leger: 'grayscale(.7) hue-rotate(190deg) saturate(1.6)' },
    nuitneon: { bois: [.016, .010, .030], met: [.55, .26, 1.], bille: [.30, .95, 1.], nature: [0, 1.1, 0, 0], leger: 'hue-rotate(240deg) saturate(1.3) brightness(.9)' },
    ivoire: { bois: [.62, .55, .44], met: [1., .72, .30], bille: [.03, .03, .035], nature: [.35, 0, 0, 0], leger: 'brightness(1.25) saturate(.6)' },
    laque: { bois: [.46, .018, .010], met: [1., .70, .27], bille: [1., .82, .45], nature: [.9, 0, 0, 0], leger: 'saturate(1.6) hue-rotate(-12deg)' }
  };
  const IMAGES = { fondA: ['tFA'], lumA: ['tLA'], refA: ['tGA'], bande: ['tBande', 1], placage: ['tBois', 1], env: ['tEnv'], tourelle: ['tTour'] }, PLUS = { fondB: ['tFB'], lumB: ['tLB'], refB: ['tGB'] };
  const chargees = {}; // images partagées entre les deux roulettes
  const image = n => chargees[n] || (chargees[n] = new Promise((ok, ko) => { const i = new Image(); i.onload = () => (i.decode ? i.decode().catch(() => {}) : Promise.resolve()).then(() => ok(i)); i.onerror = () => { delete chargees[n]; ko(new Error('image ' + n)); }; i.src = IMG + n + '.webp' + V; }));

  class Peintre {
    constructor(cv) {
      const gl = this.gl = cv.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'low-power' }); if (!gl) throw new Error('pas de WebGL 2'); this.cv = cv; this.kB = 0;
      const an = gl.getExtension('EXT_texture_filter_anisotropic'); this.an = an && [an.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(an.MAX_TEXTURE_MAX_ANISOTROPY_EXT))];
      const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o; };
      const prog = (v, f) => { const p = gl.createProgram(), a = sh(gl.VERTEX_SHADER, v), b = sh(gl.FRAGMENT_SHADER, f); gl.attachShader(p, a); gl.attachShader(p, b); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || gl.getShaderInfoLog(a) || gl.getShaderInfoLog(b)); const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const k = gl.getActiveUniform(p, i).name.replace('[0]', ''); u[k] = gl.getUniformLocation(p, k); } return { p, u }; };
      this.P = { fond: prog(VS, F_FOND), cyl: prog(VS, F_CYL), metal: prog(VS, F_METAL), tour: prog(VS, F_TOUR), bille: prog(VS_BILLE, F_BILLE) };
      const m = f => { const o = { v: [], i: [] }; f(o); return this.maille(o); };
      this.M = {
        fond: m(o => { [[-30, -30], [30, -30], [30, 30], [-30, 30]].forEach(([x, y]) => o.v.push(x, y, 0, 0, 0, 1, 0, 0, 0)); o.i.push(0, 1, 2, 0, 2, 3); tourne(CUVE, 128, 1, o); }),
        cyl: m(o => { tourne(BORD, 128, 3, o); tourne(PEINT, 185, 1, o); tourne(JONC, 112, 3, o); tourne(CONE, 96, 2, o); }),
        metal: m(o => { for (let i = 0; i < N; i++) lame(i * SEG, o); for (let i = 0; i < 4; i++) tige(i * Math.PI / 2 + Math.PI / 4, .12, .735, 1.13, BRAS, o); }),
        tour: m(o => tourne(TOUR, 40, 0, o)),
        bille: m(o => { const a = 22, b = 14; for (let j = 0; j <= b; j++) for (let i = 0; i <= a; i++) { const t = j / b * Math.PI, f = i / a * TAU; o.v.push(Math.sin(t) * Math.cos(f), Math.sin(t) * Math.sin(f), Math.cos(t), 0, 0, 0, 0, 0, 0); } for (let j = 0; j < b; j++) for (let i = 0; i < a; i++) { const k = j * (a + 1) + i; o.i.push(k, k + 1, k + a + 1, k + 1, k + a + 2, k + a + 1); } })
      };
      this.unite = {}; this.tex = {}; this.pret = false;
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    }
    maille(o) { const gl = this.gl, va = gl.createVertexArray(); gl.bindVertexArray(va); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(o.v), gl.STATIC_DRAW); [0, 1, 2].forEach(i => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 36, i * 12); }); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(o.i), gl.STATIC_DRAW); gl.bindVertexArray(null); return { va, n: o.i.length }; }
    texture([nom, couleur], im) {
      const gl = this.gl, k = this.unite[nom] = this.unite[nom] != null ? this.unite[nom] : Object.keys(this.unite).length, t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + k); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, !couleur); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
      gl.texImage2D(gl.TEXTURE_2D, 0, couleur ? gl.SRGB8_ALPHA8 : gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, im); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, nom === 'tBande' || nom === 'tEnv' ? gl.REPEAT : gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); if (this.an && couleur) gl.texParameterf(gl.TEXTURE_2D, this.an[0], this.an[1]); this.tex[nom] = t;
    }
    async charge() {
      const met = async L => { const n = Object.keys(L), ims = await Promise.all(n.map(image)); if (this.mort) return; n.forEach((k, i) => this.texture(L[k], ims[i])); };
      await met(IMAGES); this.pret = true; met(PLUS).then(() => { this.pretB = true; }).catch(() => {}); // le gros plan arrive juste après
    }
    dessine(e) { // e : état complet de l'image
      const gl = this.gl; gl.viewport(0, 0, this.cv.width, this.cv.height); gl.clearColor(.01, .02, .015, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); if (!this.pret) return;
      const k = this.pretB ? e.k : 0, mB = e.beta ? this.orbite(e.beta) : MB;
      const go = (nom, f) => { const { p, u } = this.P[nom]; gl.useProgram(p); for (const t in this.unite) if (u[t]) gl.uniform1i(u[t], this.unite[t]); if (u.uV) gl.uniformMatrix4fv(u.uV, false, e.V); if (u.uA) gl.uniformMatrix4fv(u.uA, false, MA); if (u.uB) gl.uniformMatrix4fv(u.uB, false, mB);
        gl.uniform1f(u.uK, k); gl.uniform1f(u.uExpo, e.expo); gl.uniform1f(u.uSom, nom === 'bille' ? e.sombre * .3 : e.sombre); gl.uniform2f(u.uR, this.cv.width, this.cv.height); if (u.uBi) gl.uniform4f(u.uBi, ...e.bille, R); if (u.uBo) gl.uniform1f(u.uBo, e.op); if (u.uRot) gl.uniform1f(u.uRot, 0); if (u.uOeil) gl.uniform3f(u.uOeil, ...e.oeil); const hb = e.habit; if (u.uHab) gl.uniform1f(u.uHab, hb ? 1 : 0); if (hb && u.uBois) gl.uniform3f(u.uBois, ...hb.bois); if (hb && u.uMet) gl.uniform3f(u.uMet, ...hb.met); if (u.uBC) { gl.uniform3f(u.uBC, ...(hb ? hb.bille : [.86, .82, .74])); gl.uniform4f(u.uBM, ...(hb ? hb.nature : [0, 0, 0, 0])); } if (f) f(u);
        const m = this.M[nom]; gl.bindVertexArray(m.va); return m; };
      const trace = m => gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_INT, 0);
      trace(go('fond', u => gl.uniform3f(u.uTeinte, ...e.teinte)));
      trace(go('cyl', u => { gl.uniform1f(u.uAng, mod(e.ang / TAU, 1)); gl.uniform1f(u.uFlou, e.flou); gl.uniform1f(u.uGain, e.gain); gl.uniform1f(u.uCase, e.cas); }));
      trace(go('metal', u => gl.uniform1f(u.uRot, mod(e.ang, TAU) + 1e-5)));
      trace(go('tour'));
      if (e.trace.length) { gl.enable(gl.BLEND); gl.enable(gl.CULL_FACE); gl.cullFace(gl.FRONT); gl.depthMask(e.trace.length === 1); // sphère vue de l'extérieur seulement
        const m = go('bille', u => { const c = new Float32Array(112), o = new Float32Array(28); e.trace.forEach((q, i) => { c.set([q[0], q[1], q[2], R], i * 4); o[i] = q[3]; }); gl.uniform4fv(u.uC, c); gl.uniform1fv(u.uOp, o); gl.uniform3f(u.uSol, ...e.sol); gl.uniform1f(u.uCreux, e.creux); });
        gl.drawElementsInstanced(gl.TRIANGLES, m.n, gl.UNSIGNED_INT, 0, e.trace.length); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.depthMask(true); }
      gl.bindVertexArray(null);
    }
    orbite(b) { const s = Math.sin(b), c = Math.cos(b), t = p => [c * p[0] + s * p[1], -s * p[0] + c * p[1], p[2]]; return matrice({ p: t(CAMS.B.p), v: t(CAMS.B.v), f: CAMS.B.f }); }
    detruit() { this.mort = true; const x = this.gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); }
  }

  /* =====================================================================
     4. MODE LÉGER — sans WebGL : le cylindre est une image qui tourne, mise en perspective par le navigateur
     ===================================================================== */
  class Leger {
    constructor(boite, nuit) { this.nuit = nuit; this.el = document.createElement('div'); this.el.className = 'rr-leger'; this.el.innerHTML = `<img class="f" alt=""><div class="p"><img alt=""></div><i class="b"></i><img class="t" alt="">`; boite.prepend(this.el); this.im = this.el.querySelector('.p img'); this.p = this.el.querySelector('.p'); this.b = this.el.querySelector('.b'); }
    async charge() { const [f, d, t] = await Promise.all(['leger-fond' + (this.nuit ? '-nuit' : ''), 'leger-disque', 'leger-tourelle'].map(image)); this.el.children[0].src = f.src; this.im.src = d.src; this.el.querySelector('.t').src = t.src; this.pret = true; }
    dessine(e, w, h) {
      if (!this.pret) return; if (this.hb !== e.habit) { this.hb = e.habit; for (const i of [this.el.children[0], this.el.querySelector('.t')]) i.style.filter = e.habit ? e.habit.leger : ''; } const [cx, cy, hw, hh] = e.cadre, px = (X, Y) => [((X - cx) / hw + 1) * w / 2, (1 - (Y - cy) / hh) * h / 2], [x0, y0] = px(-1.25, .8), [x1, y1] = px(1.25, -.8); // place de l'image dans la boîte
      const st = this.el.children[0].style; st.transform = `translate(${x0}px,${y0}px)`; st.width = x1 - x0 + 'px'; st.height = y1 - y0 + 'px';
      const [t0, u0] = px(-.2, .352), [t1, u1] = px(.2, -.064), ts = this.el.querySelector('.t').style; ts.transform = `translate(${t0}px,${u0}px)`; ts.width = t1 - t0 + 'px'; ts.height = u1 - u0 + 'px';
      // plan du cylindre (z = 0,52) → écran : matrice 3D équivalente pour un carré de 1000 px centré sur l'axe
      const D = 2.485 * 2 / 1000, z = .55, m = MA, col = (a, b) => [a, b], q = i => [m[i] * D, m[4 + i] * -D, m[8 + i] * z + m[12 + i]], X = q(0), Y = q(1), W = q(3), S = (v, c, d, k, g) => v.map((x, i) => (x * g - c * W[i] * g) / d * k + k * W[i]);
      const A = S(X, cx, hw, w / 2, 1), By = Y.map((y, i) => (W[i] - (y - cy * W[i]) / hh) * h / 2);
      this.p.style.transform = `matrix3d(${[A[0], By[0], 0, W[0], A[1], By[1], 0, W[1], 0, 0, 1, 0, A[2], By[2], 0, W[2]].join(',')})`; this.im.style.transform = `rotate(${e.ang}rad)`;
      const bi = e.trace[0]; if (bi) { const p = proj(m, ...e.bille), [bx, by] = px(p[0], p[1]), r = R * (CAMS.A.f / 18) / p[2] / hw * w / 2; this.b.style.cssText = `transform:translate(${bx - r}px,${by - r}px);width:${2 * r}px;height:${2 * r}px;opacity:${bi[3] < 1 ? .8 : 1}`; } else this.b.style.opacity = 0;
      this.el.classList.toggle('gagne', e.gain > .5);
    }
    detruit() { this.el.remove(); }
  }

  /* =====================================================================
     5. LA SCÈNE : caméra, bille, sons
     ===================================================================== */
  function cree(boite, o = {}) {
    const horloge = o.horloge || Date.now, calme = matchMedia('(prefers-reduced-motion: reduce)').matches, leger = () => document.documentElement.classList.contains('leger');
    const cv = document.createElement('canvas'); cv.className = 'rr-toile'; cv.setAttribute('aria-hidden', 'true'); boite.prepend(cv);
    let P = null, art = null, on = false, raf = 0, der = 0, lent = 16, ech = 1, w = 0, h = 0, sonI = 0, pretR, veut = null, dernier = null, mort = false; const pret = new Promise(r => { pretR = r; });
    const habit = () => HABITS[o.habit ? (typeof o.habit === 'function' ? o.habit() : o.habit) : typeof Skins !== 'undefined' && Skins ? Skins.mien('roulette') : ''] || null;
    const enLeger = () => { cv.style.display = 'none'; art = new Leger(boite, !!o.teinte); return art.charge(); };
    chargeLots().then(() => { if (mort) return; if (leger()) return enLeger(); try { art = new Peintre(cv); } catch (e) { console.warn('roulette :', e.message); return enLeger(); } return art.charge().catch(e => { console.warn(e); art.detruit(); return enLeger(); }); }).then(() => { if (mort) return; boite.classList.add('rr-pret'); applique(); pretR(); if (on) demarre(); }).catch(e => console.error('roulette :', e));
    cv.addEventListener('webglcontextlost', e => { e.preventDefault(); if (!mort && art instanceof Peintre) enLeger(); });

    function applique() { // un ordre reçu avant la fin du chargement attend ici
      if (!veut || !lots) return; const [type, q] = veut; veut = null;
      const a0 = P ? angle(P, (q.t0 - P.t0) / 1000) : 0;
      if (q.avant && !P) { const A = plan(q.avant, 0); P = plan(q, angle(A, (q.t0 - A.t0) / 1000)); } else P = plan(q, type === 'repos' ? 0 : a0);
      const u = (horloge() - P.t0) / 1000; sonI = 0; while (sonI < P.T.evts.length && P.tc + P.T.evts[sonI][0] < u) sonI++; P.finDit = u > P.D + .4; P.roule = false; if (!raf && on) demarre(); if (!on) rendu();
    }
    const demande = (t, q) => { veut = [t, q]; applique(); };

    function taille() { const b = boite.getBoundingClientRect(); w = Math.max(2, boite.clientWidth || b.width); h = Math.max(2, boite.clientHeight || b.height); if (art instanceof Peintre) { const d = Math.min(2, devicePixelRatio || 1) * ech, W = Math.round(w * d), H = Math.round(h * d); if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; } } }
    // cadre large. bande = 1 : gros sur l'arc du fond (pendant les mises) ; 0 : toute la piste de la bille est visible (pendant le lancer)
    let bande = 1, bandeDe = 1, bandeA = 1, bandeT = -1e9;
    function cadreA() {
      const r = w / h, x = clamp((performance.now() - bandeT) / 900, 0, 1); bande = lerp(bandeDe, bandeA, doux(x)); const plein = Math.max(.915, .70 * r), hw = Math.exp(lerp(Math.log(plein), Math.log(Math.min(plein, .93)), bande)), hh = hw / r;
      return [0, hh > .76 ? .003 : lerp(.035, .80 - hh, bande), hw, hh];
    }
    function cadreB() { const r = w / h; const hw = Math.min(1, .71 * r) * .98; return [0, .03, hw, hw / r]; }

    function etat(t) {
      const u = (t - P.t0) / 1000, ang = angle(P, u), b = bille(P, u), s = Math.sin(b[0]), c = Math.cos(b[0]), pos = [b[1] * s, b[1] * c, b[2]], fin = u - P.D, dureeR = o.gros || 3.5;
      // gros plan : la caméra s'approche quand la bille touche le cylindre, puis se pose sur la case gagnante
      const va = P.tc + P.T.touche, k0 = calme || art instanceof Leger ? 0 : doux((u - va + .15) / (P.D - va + 1.0)), k = clamp(k0 * (1 - doux((fin - dureeR) / 1.3)), 0, 1);
      const g = fin > 0 ? Math.min(1, fin / .35) * (1 - doux((fin - dureeR - .4) / 1)) : 0, vit = (angle(P, u + .01) - ang) / .01;
      let trace = [], op = 1; if (u < 0) op = 0; else if (u < P.tc) op = Math.min(1, u / .16);
      if (op > 0) { // flou de mouvement : la bille laisse sa traînée sur la durée de pose d'une image
        const pose = Math.min(1 / 40, Math.max(1 / 75, lent / 1000)), q0 = bille(P, Math.max(0, u - pose)), arc = Math.hypot(b[1] * (b[0] - q0[0]), b[1] - q0[1], b[2] - q0[2]), n = fin > 0 ? 1 : arc < R * .16 ? 1 : clamp(Math.ceil(arc / (R * .15)), 4, 28);
        if (n === 1) trace = [[...pos, op]]; else { const dens = 2 * R / (arc / n), tot = Math.min(1, 3.3 * R / (arc + 1.2 * R) + .1), a = 1 - Math.pow(1 - Math.min(.99, tot), 1 / Math.max(1, Math.min(n - 1, dens))); for (let i = 0; i < n; i++) { const q = bille(P, Math.max(0, u - pose * (1 - i / (n - 1)))); trace.push([q[1] * Math.sin(q[0]), q[1] * Math.cos(q[0]), q[2], a * op]); } }
      }
      const cA = cadreA(), cB = cadreB(), cam = { p: CAMS.A.p.map((x, i) => lerp(x, CAMS.B.p[i], k)), v: CAMS.A.v.map((x, i) => lerp(x, CAMS.B.v[i], k)), f: lerp(CAMS.A.f, CAMS.B.f, k) };
      // la caméra accompagne la case qui va gagner : la bille reste dans l'image pendant que le cylindre finit de ralentir
      const reste = Math.max(0, P.qFin + W0 * Math.max(0, fin) + P.c - ang), be = k * (P.be - 1.5 * Math.tanh(reste / 1.5)); if (Math.abs(be) > 1e-4) { const S = Math.sin(be), C = Math.cos(be); [cam.p, cam.v].forEach(p => { const [x, y] = p; p[0] = C * x + S * y; p[1] = -S * x + C * y; }); }
      const cadre = cA.map((x, i) => i < 2 ? lerp(x, cB[i], k) : Math.exp(lerp(Math.log(x), Math.log(cB[i]), k))); cadre[3] = cadre[2] * h / w;
      const n = P.num, bas = b[1] < 2.3; return { V: matrice(cam, cadre), cadre, oeil: cam.p, k, beta: P.be, ang, flou: Math.abs(vit) / TAU / 120, gain: g * .8, cas: P.i, habit: habit(), bille: pos, op: op * (u < P.tc ? .55 : 1), trace, sol: !bas ? [.10, .045, .02] : n === 0 && fin > 0 ? [.02, .12, .05] : GAMES.rlColor(ORDRE[mod(Math.floor((b[0] - ang) / SEG), N)]) === 'red' ? [.16, .02, .015] : [.03, .025, .022], creux: bas ? 1 : 0, expo: (o.expo || 1) * (1 + .12 * k), sombre: lerp(.75, .55, k), teinte: o.teinte || [0, 0, 0], u, fin, vb: u >= 0 && u < P.tc + P.T.touche * .7 ? Math.abs(P.T.w) * Math.exp(P.k * Math.max(0, P.tc - u)) : 0 };
    }
    function sons(e) {
      if (!o.son || document.hidden) return; const ev = P.T.evts;
      if (e.u >= 0 && e.u < P.tc + .4 && !P.roule) { P.roule = true; o.son('roule', { reste: P.tc - e.u, D: P.D }); }
      while (sonI < ev.length && P.tc + ev[sonI][0] <= e.u) { const [t, ty, f] = ev[sonI++]; if (e.u - P.tc - t < .25) o.son(ty === 'l' ? 'losange' : ty === 'c' ? 'cloison' : ty === 'f' ? 'case' : 'choc', { force: clamp(f / 9, .12, 1), pan: clamp(e.bille[0] / 5, -1, 1) }); }
      if (e.fin >= 0 && !P.finDit) { P.finDit = true; o.son('posee', {}); if (o.posee) o.posee(P.num); }
    }
    function rendu() { if (!P || !art || !art.pret) return; taille(); const e = dernier = etat(horloge()); art.dessine(e, w, h); sons(e); }
    function boucle(t) {
      if (!on) { raf = 0; return; } raf = requestAnimationFrame(boucle); if (document.hidden) return;
      const u = P ? (horloge() - P.t0) / 1000 : 99, vif = P && u < P.D + 6; if (t - der < (vif ? 9 : 31)) return; // au repos le cylindre tourne lentement : 30 images/s suffisent
      const dt = t - der; der = t; if (vif && dt < 200) { lent = lent * .94 + dt * .06; if (lent > 30 && ech > .55 && art instanceof Peintre) { ech *= .85; lent = 18; } } // téléphone modeste : on baisse la finesse
      rendu();
    }
    function demarre() { if (raf || !art || !art.pret) return; der = performance.now(); raf = requestAnimationFrame(boucle); }
    const ro = new ResizeObserver(() => { if (on && art && art.pret) rendu(); }); ro.observe(boite);
    return {
      pret, repos: q => demande('repos', q), lance: q => demande('lance', q), cadre(q) { const c = q === 'bande' ? 1 : 0; if (c === bandeA) return; bandeDe = bande; bandeA = c; bandeT = performance.now(); }, marche(v) { on = v; if (v) demarre(); else { cancelAnimationFrame(raf); raf = 0; } }, etat: () => dernier, taille, plan: () => P, rendu,
      detruit() { mort = true; on = false; cancelAnimationFrame(raf); ro.disconnect(); if (art) art.detruit(); cv.remove(); }
    };
  }
  return { cree, precharge: () => { chargeLots(); Object.keys(IMAGES).forEach(n => image(n).catch(() => {})); }, ORDRE, interne: { plan, angle, bille, chargeLots, lots: () => lots, MA, MB, proj, matrice, CAMS } };
})();
