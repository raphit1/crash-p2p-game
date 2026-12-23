'use strict';
/* =====================================================================
   COURSE DE CHEVAUX — une course pour toute la room (règles, cotes et tirage : jeux/ch.js côté serveur)
   1. ALLURE   : positions des chevaux à chaque instant, déduites de la chorégraphie du serveur
   2. PISTE    : le dessin (WebGL2 ; version 2D simple pour le mode léger)
   3. ÉCRAN    : paris, classement, encouragements, arrivée
   Chevaux et jockeys : un seul rendu 3D « neutre » du galop (24 images + 1 à l'arrêt), teinté par masques pour chaque robe et casaque.
   ===================================================================== */
(() => {
  const IMG = '/img/ch/', V = (document.currentScript && document.currentScript.src.split('?')[1]) || '1';
  const borne = (x, a, b) => x < a ? a : x > b ? b : x, mel = (a, b, t) => a + (b - a) * t, doux = (x, a, b) => { x = borne((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };

  /* ------------------------------------------------------------------ 1. ALLURE */
  function courbe(xs, ys) { // passe par tous les points sans jamais dépasser (interpolation monotone)
    const n = xs.length, h = [], d = [], m = new Array(n).fill(0);
    for (let i = 0; i < n - 1; i++) { h[i] = xs[i + 1] - xs[i]; d[i] = (ys[i + 1] - ys[i]) / h[i]; }
    for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : 3 * (h[i - 1] + h[i]) / ((2 * h[i] + h[i - 1]) / d[i - 1] + (h[i] + 2 * h[i - 1]) / d[i]);
    return x => { if (x <= xs[0]) return ys[0]; if (x >= xs[n - 1]) return ys[n - 1]; let i = 0; while (x > xs[i + 1]) i++; const t = (x - xs[i]) / h[i], a = t * t * (3 - 2 * t); return ys[i] * (1 - a) + ys[i + 1] * a + (m[i] * t * (1 - t) * (1 - t) - m[i + 1] * t * t * (1 - t)) * h[i]; };
  }
  function Course(traj, C) { // C = réglages du serveur ; tout est en mètres et en secondes
    const e = traj.map(l => courbe(C.reperes, l.map(x => x / 100))), T0 = C.duree, F = 1.6, PAS = 6.4;
    const X = t => { if (t <= 0) return 0; if (t < C.elan) return C.vitesse * t * t / (2 * C.elan); const u = t - T0 - .5, x = C.vitesse * (Math.min(t, T0 + .5) - C.elan / 2); return u <= 0 ? x : u < 2.4 ? x + C.vitesse * (u - .085 * u * u) : x + C.vitesse * (2.4 - .085 * 5.76 + (u - 2.4) * .592); };
    const L = X(T0), ts = F * PAS * C.elan / C.vitesse, extra = t => { const u = borne(t, 0, ts); return F * u - C.vitesse * u * u / (2 * C.elan * PAS); };
    // horloge : temps réel depuis le départ → temps de la course (boîtes, course, ralenti sur la ligne, course)
    const a = C.boites + T0 - C.avant, b = a + (C.avant + C.apres) / C.ralenti, R = .22, k = 1 - C.ralenti;
    const rampe = (s, c) => s < c - R ? 0 : s > c + R ? s - c : (s - c + R) * (s - c + R) / (4 * R); // intégrale d'une marche adoucie
    const temps = s => Math.max(0, s - C.boites - k * rampe(s, a) + k * rampe(s, b));
    return {
      L, T0, temps, X, ligne: C.boites + T0 - C.avant + C.avant / C.ralenti, debutRalenti: a, finRalenti: b,
      lent: s => 1 - doux(s, a - R, a + R) * (1 - doux(s, b - R, b + R)),              // 0 = plein ralenti, 1 = vitesse normale
      nez: (i, t) => X(t) + e[i](borne(t / T0, 0, 1)), ecart: (i, t) => e[i](borne(t / T0, 0, 1)),
      phase: (i, t) => (X(t) + e[i](borne(t / T0, 0, 1))) / PAS + extra(t) + i * .37 + .11, vitesse: t => (X(t + .02) - X(t - .02)) / .04,
      passage(i) { let lo = T0 - 3, hi = T0 + 4; for (let q = 0; q < 36; q++) { const m = (lo + hi) / 2; X(m) + e[i](borne(m / T0, 0, 1)) < L ? lo = m : hi = m; } return lo; } // instant où ce cheval franchit la ligne
    };
  }

  /* ------------------------------------------------------------------ Robes */
  const lin = h => [1, 3, 5].map(i => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return v <= .04045 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); });
  // corps, bas des membres, crins, pommelures
  const ROBES = {
    bai: ['#8a4a22', '#1c1310', '#16100e', 0], bai_brun: ['#4c2c1b', '#130e0c', '#0f0b0a', 0], alezan: ['#a8571f', '#8a4418', '#b87238', 0], alezan_brule: ['#642f18', '#46210f', '#74411f', 0],
    noir: ['#26201f', '#110e0e', '#0d0b0b', 0], gris: ['#8f8d8c', '#4a4849', '#c2bfba', .6], gris_fonce: ['#5a5859', '#2b292a', '#3a3839', .55], gris_clair: ['#cfccc6', '#8d8987', '#dedbd4', .15]
  };
  const PALE = lin('#d6d2cc'), BLANC = lin('#e2dcd2');
  function allure(p) { // apparence prête pour le dessin
    if (p._a) return p._a; const r = ROBES[p.robe] || ROBES.bai, k = p.casaque.map(lin);
    return p._a = { u: new Float32Array([...lin(r[0]), ...lin(r[1]), ...lin(r[2]), ...k[0], ...k[1], ...k[2], ...k[3]]), b: [p.blancs[0], p.blancs[1], p.blancs[2], r[3]], mo: [p.motif === 1 ? 1 : 0, p.motif === 2 ? 1 : 0] };
  }

  /* ------------------------------------------------------------------ 2. PISTE */
  const NF = 24, COL = 5, CADRE = 3.5, RATIO = .656, SMAX = 1.25, GMAX = 1.6;
  const G = /*GALOP>*/{sol:[0.4681,0.9605],nez:1.658,num:[[0.4021,0.4374,0.4302,0.4367,0.4035,0.4808],[0.4015,0.4424,0.4296,0.4412,0.4032,0.4858],[0.4013,0.4467,0.4294,0.4452,0.4033,0.4901],[0.4015,0.4502,0.4296,0.4484,0.4036,0.4936],[0.4021,0.4527,0.4302,0.4509,0.4043,0.496],[0.403,0.4542,0.4311,0.4526,0.4051,0.4976],[0.4042,0.4551,0.4323,0.4537,0.4061,0.4985],[0.4056,0.4554,0.4337,0.4544,0.4072,0.4988],[0.4072,0.4552,0.4353,0.4547,0.4084,0.4986],[0.4087,0.4544,0.4368,0.4546,0.4095,0.4978],[0.4101,0.453,0.4383,0.4539,0.4105,0.4964],[0.4114,0.4509,0.4396,0.4524,0.4114,0.4943],[0.4124,0.4478,0.4405,0.45,0.412,0.4912],[0.413,0.4438,0.4412,0.4465,0.4123,0.4872],[0.4133,0.4391,0.4414,0.4421,0.4123,0.4824],[0.4131,0.434,0.4413,0.4372,0.412,0.4773],[0.4126,0.429,0.4407,0.4323,0.4113,0.4723],[0.4116,0.4247,0.4398,0.4279,0.4105,0.468],[0.4104,0.4217,0.4385,0.4246,0.4094,0.4651],[0.4089,0.4204,0.437,0.4229,0.4082,0.4638],[0.4073,0.421,0.4355,0.423,0.407,0.4644],[0.4057,0.4234,0.4339,0.4247,0.4058,0.4669],[0.4043,0.4273,0.4324,0.428,0.4048,0.4707],[0.403,0.4322,0.4312,0.4321,0.404,0.4756],[0.4076,0.4062,0.4358,0.4075,0.4077,0.4496]]}/*<GALOP*/;   // écrit par l'atelier : point au sol, bout du nez, plan du numéro pour chaque image
  const FOND = .17;                                                           // vitesse de défilement des tribunes (elles sont loin)
  const SE = .175, PROF = 46, VOIES = i => .5 + (5 - i) * 1.42;                // hauteur de vue, profondeur, distance de chaque couloir (le 1 est au fond)
  const ech = z => PROF / (PROF + z), haut = z => z * SE * ech(z);

  const charge = (nom, ok) => new Promise(r => { const i = new Image(); i.decoding = 'async'; i.onload = () => r(i); i.onerror = () => r(null); i.src = IMG + nom + '.webp?' + V; });
  const FICHIERS = ['galop-s', 'galop-g', 'galop-m1', 'galop-m2', 'ciel', 'fond', 'herbe', 'lice', 'boites', 'poteau'];
  let images = null; const chargeTout = () => images || (images = Promise.all(FICHIERS.map(n => charge(n))).then(l => Object.fromEntries(FICHIERS.map((n, i) => [n, l[i]]))));

  /* ---------- Particules : mottes de gazon, poussière éclairée, éclats de photos dans les tribunes ---------- */
  function Particules() {
    const P = []; const al = (a, b) => a + Math.random() * (b - a);
    return {
      P, motte(x, z, v) { if (P.length > 230) return; for (let k = 0; k < 3; k++) P.push({ t: 0, d: al(.45, .85), x: x + al(-.1, .1), y: .04, z: z + al(-.15, .15), vx: v * al(.15, .5) - al(1.5, 4), vy: al(1.1, 3.1), r: al(.016, .042), g: 1, k: 0, c: Math.random() }); },
      poussiere(x, z, v, f = 1) { if (P.length > 230) return; P.push({ t: 0, d: al(.8, 1.7), x, y: al(.05, .25), z, vx: v * al(.25, .5), vy: al(.15, .6), r: al(.25, .5), g: 0, k: 1, c: al(.5, 1) * f }); },
      flash(x) { P.push({ t: 0, d: al(.10, .18), x, y: 0, z: 0, vx: 0, vy: 0, r: al(.16, .30), g: 0, k: 2, c: 1, h: al(.25, .8) }); },
      avance(dt) { for (let i = P.length - 1; i >= 0; i--) { const p = P[i]; p.t += dt; if (p.t >= p.d || (p.g && p.y < 0)) { P.splice(i, 1); continue; } p.x += p.vx * dt; p.y += p.vy * dt; if (p.g) p.vy -= 9.8 * dt; else { p.vx *= 1 - 1.6 * dt; p.vy *= 1 - .8 * dt; } } }, vide() { P.length = 0; }
    };
  }

  /* ---------- Dessin WebGL2 ---------- */
  function PisteGL(cv, I) {
    const gl = cv.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: false }); if (!gl) return null;
    const VS = `#version 300 es
      in vec2 a; uniform vec2 uO,uX,uY,uE; out vec2 v; out vec2 px; void main(){ v=a; px=uO+a.x*uX+a.y*uY; gl_Position=vec4(px/uE*2.-1.,0.,1.); }`;
    const T = `#version 300 es
      precision highp float; in vec2 v; in vec2 px; out vec4 o; uniform vec2 uE;`;
    const prog = (vs, fs) => {
      const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const h = gl.createShader(t); gl.shaderSource(h, s.trim()); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(h)); gl.attachShader(p, h); }
      gl.bindAttribLocation(p, 0, 'a'); gl.linkProgram(p); const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0; for (let i = 0; i < n; i++) { const nom = gl.getActiveUniform(p, i).name.replace('[0]', ''); u[nom] = gl.getUniformLocation(p, nom); } return { p, u };
    };
    const P = {
      // image simple ou bande répétée, avec flou de mouvement horizontal
      bande: prog(VS, T + `uniform sampler2D t; uniform vec4 uUV; uniform float uF,uA,uL; uniform vec3 uT; uniform float uG;
        void main(){ vec2 q=vec2(uUV.x+v.x*uUV.z,uUV.y+(1.-v.y)*uUV.w); vec4 c=vec4(0.); float j=fract(sin(dot(px,vec2(12.9898,78.233)))*43758.5)-.5; if(uF<.0005)c=texture(t,q); else { for(int i=0;i<9;i++) c+=textureLod(t,q+vec2((float(i)-4.+j)/9.*uF,0.),uL); c/=9.; }
          c.rgb*=uT; c.rgb+=uG*c.a*vec3(1.,.9,.75); o=c*uA; }`),
      // la pelouse : plan en perspective, bandes de tonte, flaques de lumière des projecteurs, ligne d'arrivée
      sol: prog(VS, T + `uniform sampler2D t; uniform float uCx,uM,uB,uFl,uLa,uD; uniform vec2 uK;
        void main(){ float h=(gl_FragCoord.y-uB)/uM, z=h*uK.y/(uK.x*uK.y-h), s=uK.y/(uK.y+z); if(z>70.||z<-20.){o=vec4(.05,.07,.06,1.);return;}
          float X=uCx+(gl_FragCoord.x-uE.x*.5)/(uM*s); float j=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5)-.5; vec3 c=vec3(0.); float tonte=0.,li=0.; float lod=log2(max(1.,620./(uM*s*3.2)));
          for(int i=0;i<8;i++){ float x=X+(float(i)-3.5+j)/8.*uFl; vec3 g=textureLod(t,vec2(x/4.,-z/6.),lod+uFl*.6).rgb; float b=smoothstep(-.12,.12,sin(x*.6283)); c+=g; tonte+=b; li+=step(abs(x-uLa),.11)+step(abs(x-uLa-.42),.035); }
          c/=8.;tonte/=8.;li/=8.; c*=mix(.87,1.11,tonte); vec3 lp=vec3(1.10,1.02,.86); float fl=.62+.46*(.5+.5*cos((X-3.)*.2244))*exp(-pow((z-4.)/9.,2.)); c*=fl*lp*1.14; c=mix(c,vec3(.86,.85,.80)*fl,clamp(li,0.,1.)*.92*smoothstep(12.8,12.2,z)*smoothstep(-4.,-3.4,z));
          c=mix(c,vec3(.115,.105,.13),smoothstep(6.,40.,z)*.75); c*=mix(.42,1.,smoothstep(-5.2,-.4,z)); o=vec4(c,1.); }`),
      cheval: prog(VS, T + `uniform sampler2D tS,tG,t1,t2; uniform vec4 uC; uniform vec2 uTa; uniform float uM2,uLu,uRe,uGr,uBr; uniform vec3 uCo[7]; uniform vec4 uB; uniform vec2 uMo; uniform vec3 uPa,uBl;
        void main(){ vec2 k=vec2(v.x,1.-v.y)*uTa, a=uC.xy+k, b=uC.zw+k; vec4 S=texture(tS,a,-.8); if(uM2>0.)S=mix(S,texture(tS,b,-.8),uM2); if(S.a<.004){discard;} vec3 G=texture(tG,a,-.6).rgb,A=texture(t1,a).rgb,B=texture(t2,a).rgb; if(uM2>0.){G=mix(G,texture(tG,b).rgb,uM2);A=mix(A,texture(t1,b).rgb,uM2);B=mix(B,texture(t2,b).rgb,uM2);}
          float ia=1./S.a; vec3 s=pow(S.rgb*ia,vec3(2.2))*${SMAX.toFixed(2)}; A=clamp(A*ia,0.,1.); B=clamp(B*ia,0.,1.); G=pow(G,vec3(2.2))*${GMAX.toFixed(2)};
          float g=A.g,p=A.b; vec3 H=mix(uCo[0],uPa,p*(1.-g)*uB.w); H=mix(H,uCo[1],g*(1.-p)); H=mix(H,uCo[2],g*p); H=mix(H,uBl,clamp(B.r*uB.x+B.g*uB.y+B.b*uB.z,0.,1.));
          vec3 J=mix(vec3(1.),mix(uCo[3],uCo[4],clamp(p*uMo.x+g*uMo.y,0.,1.)),B.r); J=mix(J,uCo[5],B.g); J=mix(J,uCo[6],B.b);
          vec3 x=s*mix(J,H,smoothstep(.08,.6,A.r))*uLu+G*uRe; x=x/(1.+x*.35)*1.18; x=pow(clamp(x,0.,1.),vec3(1./2.2)); x=mix(x,vec3(.17,.17,.21),uBr); float l=dot(x,vec3(.3,.59,.11)); x=mix(x,vec3(pow(l,.82)*1.02),uGr); o=vec4(x*S.a,S.a); }`),
      ombre: prog(VS, T + `uniform sampler2D tS; uniform vec4 uC; uniform vec2 uTa; uniform float uA; void main(){ vec2 k=uC.xy+vec2(v.x,v.y)*uTa; float a=(textureLod(tS,k,2.2).a+textureLod(tS,k+vec2(.004,.002),2.6).a+textureLod(tS,k-vec2(.004,.002),2.6).a)/3.; a*=uA*(1.-.55*v.y)*smoothstep(0.,.05,v.x)*smoothstep(1.,.95,v.x); o=vec4(vec3(.012,.018,.02)*a,a); }`),
      uni: prog(VS, T + `uniform vec4 uA,uB; void main(){ o=mix(uA,uB,v.y); }`),
      part: prog(`#version 300 es
        in vec4 a; in vec4 c; uniform vec2 uE; out vec2 v; out vec4 k; void main(){ v=a.zw; k=c; gl_Position=vec4(a.xy/uE*2.-1.,0.,1.); }`, `#version 300 es
        precision highp float; in vec2 v; in vec4 k; out vec4 o; float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);} float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
        void main(){ vec2 q=fract(v)*2.-1.; float r=length(q); float s=floor(v.x); if(k.r>.99){ float a=pow(max(0.,1.-r),2.2)*k.a; o=vec4(k.rgb*a*1.6,a); } else if(k.a>=0.){ float a=(1.-smoothstep(.1,1.,r)); a*=mix(1.,n(q*2.6+s*7.)*.7+n(q*5.+s*3.)*.5,.75); a*=k.a; o=vec4(k.rgb*a,a);} else { float a=(1.-smoothstep(.55,1.,r+.35*n(q*3.+s)))*-k.a; o=vec4(k.rgb*a,a);} }`)
    };
    const quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW); const va = gl.createVertexArray(); gl.bindVertexArray(va); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const pb = gl.createBuffer(), pv = gl.createVertexArray(), pc = gl.getAttribLocation(P.part.p, 'c'); gl.bindVertexArray(pv); gl.bindBuffer(gl.ARRAY_BUFFER, pb); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 32, 0); gl.enableVertexAttribArray(pc); gl.vertexAttribPointer(pc, 4, gl.FLOAT, false, 32, 16);
    const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
    function tex(im, o = {}) {
      const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, !!o.alpha); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
      if (im) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im); else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
      gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, o.rep ? gl.REPEAT : gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, o.repy ? gl.REPEAT : gl.CLAMP_TO_EDGE);
      if (aniso && o.fin) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4); return t;
    }
    const X = { s: tex(I['galop-s'], { alpha: 1 }), g: tex(I['galop-g']), m1: tex(I['galop-m1']), m2: tex(I['galop-m2']), ciel: tex(I.ciel, { rep: 1 }), fond: tex(I.fond, { alpha: 1, rep: 1 }), herbe: tex(I.herbe, { rep: 1, repy: 1 }), lice: tex(I.lice, { alpha: 1, rep: 1 }), boites: tex(I.boites, { alpha: 1 }), poteau: tex(I.poteau, { alpha: 1 }), num: null };
    // les six numéros de dossard
    { const c = document.createElement('canvas'); c.width = 768; c.height = 128; const x = c.getContext('2d'); x.fillStyle = '#16141a'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '900 118px Anton, "Bricolage", Impact, sans-serif'; for (let i = 0; i < 6; i++) x.fillText(i + 1, i * 128 + 64, 70); X.num = tex(c, { alpha: 1 }); }
    gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    let W = 1, H = 1, cur = null;
    const use = p => { cur = p; gl.useProgram(p.p); gl.uniform2f(p.u.uE, W, H); }, f1 = (n, x) => gl.uniform1f(cur.u[n], x), unite = (n, t, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(cur.u[n], i); };
    const place = (ox, oy, xx, xy, yx, yy) => { gl.uniform2f(cur.u.uO, ox, oy); gl.uniform2f(cur.u.uX, xx, xy); gl.uniform2f(cur.u.uY, yx, yy); gl.bindVertexArray(va); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); };
    const cel = f => [f % COL / COL, Math.floor(f / COL) / COL], Q = CADRE * RATIO;
    // bande ou image : t texture, x y l h en pixels (y vers le haut), uv = [u0, v0, du, dv]
    function bande(t, x, y, l, h, uv, o = {}) { use(P.bande); unite('t', t, 0); gl.uniform4f(cur.u.uUV, ...uv); f1('uF', o.flou || 0); f1('uL', o.lod || 0); f1('uA', o.a == null ? 1 : o.a); f1('uG', o.gain || 0); const c = o.t || [1, 1, 1]; gl.uniform3f(cur.u.uT, c[0], c[1], c[2]); place(x, y, l, 0, 0, h); }
    function cheval(c, ox, oy, e, o = {}) { // ox, oy = point au sol sous le cheval ; e = pixels par mètre
      const a = allure(c.p), F = c.f0, l = CADRE * e, h = Q * e; use(P.cheval); unite('tS', X.s, 0); unite('tG', X.g, 1); unite('t1', X.m1, 2); unite('t2', X.m2, 3); gl.uniform4f(cur.u.uC, ...cel(F), ...cel(c.f1 == null ? F : c.f1)); gl.uniform2f(cur.u.uTa, 1 / COL, 1 / COL);
      f1('uM2', c.mix || 0); f1('uLu', o.lu || 1); f1('uRe', o.re == null ? 1 : o.re); f1('uGr', o.gris || 0); f1('uBr', o.brume || 0); gl.uniform3fv(cur.u.uCo, a.u); gl.uniform4f(cur.u.uB, ...a.b); gl.uniform2f(cur.u.uMo, ...a.mo); gl.uniform3f(cur.u.uPa, ...PALE); gl.uniform3f(cur.u.uBl, ...BLANC);
      const x0 = ox - G.sol[0] * l, y0 = oy - (1 - G.sol[1]) * h; place(x0, y0, l, 0, 0, h);
      const n = G.num[F]; if (n && c.no != null) { // numéro posé sur le drap de selle, il suit le mouvement
        const m = G.num[c.f1 == null ? F : c.f1], t = c.mix || 0, q = k => mel(n[k], m[k], t), px = x => x0 + x * l, py = y => y0 + (1 - y) * h, ax = px(q(0)), ay = py(q(1)), ux = px(q(2)) - ax, uy = py(q(3)) - ay, wx = ax - px(q(4)), wy = ay - py(q(5)), k = 1.45;
        use(P.bande); unite('t', X.num, 0); gl.uniform4f(cur.u.uUV, c.no / 6, 0, 1 / 6, 1); f1('uF', 0); f1('uL', 0); f1('uA', .94); f1('uG', 0); gl.uniform3f(cur.u.uT, 1, 1, 1); place(ax - (ux + wx) * k + 0, ay - (uy + wy) * k, ux * 2 * k, uy * 2 * k, wx * 2 * k, wy * 2 * k); }
    }
    const tampon = new Float32Array(260 * 48), COINS = [[-1, -1], [1, -1], [-1, 1], [-1, 1], [1, -1], [1, 1]];
    function particules(L, v, m, base) {
      let n = 0; const T = tampon; for (const p of L) {
        if (n >= 260) break; const u = p.t / p.d; let x, y, r, c;
        if (p.k === 2) { x = W / 2 + (p.x - v.cx * FOND) * m; y = base + (2.35 + p.h * 1.5) * m; r = p.r * m * (1 - u * .4) * .6; c = [1, .97, .9, .95 * (1 - u)]; }
        else { const s = ech(p.z); x = W / 2 + (p.x - v.cx) * m * s; y = base + (haut(p.z) + p.y * s) * m; r = (p.k ? p.r * (1 + u * 2.4) : p.r) * m * s; if (x < -r || x > W + r) continue; if (p.k) { const a = .28 * p.c * Math.sin(Math.PI * Math.min(1, u * 1.15 + .1)) ; c = [.74, .66, .54, Math.max(0, a)]; } else { const g = .5 + p.c * .5; c = [.20 * g, .17 * g, .08 * g, -Math.min(1, (1 - u) * 3)]; } }
        const q = COINS, sd = Math.floor(p.r * 9973) % 50;
        for (let i = 0; i < 6; i++) { const o = n * 48 + i * 8, a = q[i][0], b = q[i][1]; T[o] = x + a * r; T[o + 1] = y + b * r; T[o + 2] = sd + (a > 0 ? .999 : .001); T[o + 3] = b > 0 ? .999 : .001; T[o + 4] = c[0]; T[o + 5] = c[1]; T[o + 6] = c[2]; T[o + 7] = c[3]; } n++;
      }
      if (!n) return; use(P.part); gl.bindVertexArray(pv); gl.bindBuffer(gl.ARRAY_BUFFER, pb); gl.bufferData(gl.ARRAY_BUFFER, T.subarray(0, n * 48), gl.DYNAMIC_DRAW); gl.drawArrays(gl.TRIANGLES, 0, n * 6);
    }
    return {
      gl: true, perdu: () => gl.isContextLost(),
      taille(l, h) { if (l !== W || h !== H) { W = cv.width = l; H = cv.height = h; } },
      dessine(v, part) { // v = { cx, large, base, chevaux, vit, fl, L, boites, porte, eclat }
        gl.viewport(0, 0, W, H); const m = W / v.large, base = v.base * m, sx = (x, z) => W / 2 + (x - v.cx) * m * ech(z), sy = (y, z) => base + (haut(z) + y * ech(z)) * m, fl = v.fl;
        const yc = base + 2.2 * m; bande(X.ciel, 0, yc, W, H - yc, [v.cx * .0016 + .1, borne(1 - (H - yc) / m / 11, 0, .6), v.large / 34, 1 - borne(1 - (H - yc) / m / 11, 0, .6)]);
        use(P.sol); unite('t', X.herbe, 0); f1('uCx', v.cx); f1('uM', m); f1('uB', base); f1('uFl', fl); f1('uLa', v.L); gl.uniform2f(cur.u.uK, SE, PROF); place(0, 0, W, 0, 0, base + 2.9 * m);
        const LF = 18, HF = I.fond ? LF * I.fond.height / I.fond.width : 8; bande(X.fond, 0, base + 2.12 * m, W, HF * m, [v.cx * FOND / LF - v.large / LF / 2 + .33, 0, v.large / LF, 1], { flou: fl * FOND / LF, lod: 0, t: [1, 1, 1], gain: v.eclat * .05 });
        if (part) particules(part.P.filter(p => p.k === 2), v, m, base);
        { const z = 12.6, s = ech(z), l = v.large / s / 4; bande(X.lice, 0, sy(-.12, z), W, 1.5 * s * m, [(v.cx - v.large / s / 2) / 4, 0, l, 1], { flou: fl / 4, lod: Math.min(3, fl * 3) }); }
        const poteau = z => { if (!I.poteau) return; const s = ech(z), h = 4.6 * s * m, l = h * I.poteau.width / I.poteau.height, x = sx(v.L, z); if (x > -l && x < W + l) bande(X.poteau, x - l / 2, sy(-.05, z), l, h, [0, 0, 1, 1], { flou: 0 }); }; poteau(11.6);
        // boîtes de départ : une cloison entre chaque cheval
        const B = I.boites, cloison = k => { if (!B || v.boites < 0) return; const z = VOIES(k) + .71, s = ech(z), e = m * s, x = sx(v.boites, z); if (x < -4 * e || x > W + 4 * e) return; bande(X.boites, x - 3.35 * e, sy(-.03, z), 4 * e, 2.95 * e, [0, 0, .5, 1]); bande(X.boites, x - .25 * e, sy(-.03, z), e, 2.95 * e, [.5 + Math.min(3, Math.floor(v.porte * 3.99)) * .125, 0, .125, 1]); };
        const ordre = v.chevaux.slice().sort((a, b) => a.voie - b.voie); ordre.forEach((c, i) => {
          const z = VOIES(c.voie), s = ech(z), e = m * s, ox = sx(c.x - G.nez, z), oy = sy(0, z), l = CADRE * e, h = Q * e; c.sx = ox; c.sy = oy; c.se = e;
          cloison(c.voie); if (part) particules(part.P.filter(p => p.k !== 2 && p.z > z - .1 && p.z <= z + 1.3), v, m, base);
          if (ox < -l || ox > W + l) return;
          use(P.ombre); unite('tS', X.s, 0); gl.uniform4f(cur.u.uC, ...cel(c.f0), 0, 0); gl.uniform2f(cur.u.uTa, 1 / COL, -1 / COL); gl.uniform4f(cur.u.uC, cel(c.f0)[0], cel(c.f0)[1] + 1 / COL, 0, 0);
          for (const [k, sk, a] of [[.21, .30, .50], [.17, -.36, .30]]) { f1('uA', a); const hh = h * k, y1 = oy + (1 - G.sol[1]) * hh; place(ox - G.sol[0] * l - sk * (1 - G.sol[1]) * h * .5, y1, l, 0, sk * h * .5, -hh); }
          const lum = 1.24 + .30 * Math.cos((c.x - 3) * .2244); cheval(c, ox, oy, e, { lu: lum * (c.pale ? .8 : 1), re: .8 + .5 * lum, brume: .015 * (5 - c.voie) });
        });
        cloison(-1); if (part) particules(part.P.filter(p => p.k !== 2 && p.z <= VOIES(5) - .1), v, m, base);
      },
      photo(v) { // photo-finish : fond clair, noir et blanc, une ligne par nez
        gl.viewport(0, 0, W, H); const m = W / v.large, base = v.base * m; use(P.uni); gl.uniform4f(cur.u.uA, .50, .50, .49, 1); gl.uniform4f(cur.u.uB, .74, .74, .72, 1); place(0, 0, W, 0, 0, H);
        for (const c of v.chevaux.slice().sort((a, b) => a.voie - b.voie)) { const z = VOIES(c.voie), s = ech(z), e = m * s, ox = W * v.ligne + (c.x - G.nez) * e, oy = base + haut(z) * m; use(P.ombre); unite('tS', X.s, 0); gl.uniform4f(cur.u.uC, cel(c.f0)[0], cel(c.f0)[1] + 1 / COL, 0, 0); gl.uniform2f(cur.u.uTa, 1 / COL, -1 / COL); f1('uA', .5); place(ox - G.sol[0] * CADRE * e, oy + (1 - G.sol[1]) * Q * e * .2, CADRE * e, 0, 0, -Q * e * .2); cheval(c, ox, oy, e, { gris: 1, lu: 1.35, re: .7 }); }
      },
      portrait(c, x2, l, h, cadre) { // un cheval seul sur fond transparent → copié dans un canvas 2D. cadre = [x, y, largeur] en mètres (coin bas gauche)
        const W0 = W, H0 = H; W = cv.width = l; H = cv.height = h; gl.viewport(0, 0, l, h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); const e = l / cadre[2]; use(P.uni); gl.uniform4f(cur.u.uA, .055, .085, .09, 1); gl.uniform4f(cur.u.uB, .20, .22, .25, 1); place(0, 0, l, 0, 0, h); cheval(c, -cadre[0] * e, -cadre[1] * e, e, { lu: 1.12, re: 1.1 }); x2.clearRect(0, 0, l, h); x2.drawImage(cv, 0, 0); W = cv.width = W0; H = cv.height = H0;
      },
      copie: (x2, l, h) => x2.drawImage(cv, 0, 0, l, h),
      detruit() { const x = gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); }
    };
  }

  /* ---------- Dessin 2D (mode léger, ou téléphone sans WebGL2) : mêmes images, sans flou ni particules ---------- */
  function Piste2D(cv, I) {
    const g = cv.getContext('2d'), cache = new Map(), R = .5; let W = 1, H = 1, brut = null;
    function teinte(p) { // feuille teintée d'un cheval, calculée une seule fois
      const cle = p.robe + p.blancs + p.casaque + p.motif; if (cache.has(cle)) return cache.get(cle); if (!I['galop-s']) return null;
      const w = Math.round(I['galop-s'].width * R), h = Math.round(I['galop-s'].height * R), lit = n => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d', { willReadFrequently: true }); if (I[n]) x.drawImage(I[n], 0, 0, w, h); return x.getImageData(0, 0, w, h).data; };
      if (!brut) brut = { s: lit('galop-s'), g: lit('galop-g'), a: lit('galop-m1'), b: lit('galop-m2'), dec: Float32Array.from({ length: 256 }, (_, i) => Math.pow(i / 255, 2.2)), enc: Uint8ClampedArray.from({ length: 1025 }, (_, i) => { const x = i / 512; return Math.round(255 * Math.pow(Math.min(1, x / (1 + x * .35) * 1.18), 1 / 2.2)); }) };
      const { s, g: G_, a: A, b: B, dec, enc } = brut, q = allure(p), u = q.u, o = new ImageData(w, h), d = o.data;
      for (let i = 0; i < d.length; i += 4) {
        const al = s[i + 3]; if (!al) continue; d[i + 3] = al; const c = A[i] / 255, c2 = c < .08 ? 0 : c > .6 ? 1 : (c - .08) / .52, gg = A[i + 1] / 255, pp = A[i + 2] / 255, r = B[i] / 255, m = B[i + 1] / 255, t = B[i + 2] / 255, bl = Math.min(1, r * q.b[0] + m * q.b[1] + t * q.b[2]), mo = Math.min(1, pp * q.mo[0] + gg * q.mo[1]);
        for (let k = 0; k < 3; k++) { let x = mel(u[k], PALE[k], pp * (1 - gg) * q.b[3]); x = mel(x, u[3 + k], gg * (1 - pp)); x = mel(x, u[6 + k], gg * pp); x = mel(x, BLANC[k], bl); let j = mel(1, mel(u[9 + k], u[12 + k], mo), r); j = mel(j, u[15 + k], m); j = mel(j, u[18 + k], t); d[i + k] = enc[Math.min(1024, (dec[s[i + k]] * SMAX * mel(j, x, c2) + dec[G_[i + k]] * GMAX) * 512 | 0)]; }
      }
      const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').putImageData(o, 0, 0); cache.set(cle, c); if (cache.size > 14) cache.delete(cache.keys().next().value); return c;
    }
    const Q = CADRE * RATIO;
    function cheval(c, ox, oy, e, x = g) {
      const t = teinte(c.p); if (!t) return; const l = CADRE * e, h = Q * e, cw = t.width / COL, ch = t.height / COL, x0 = ox - G.sol[0] * l, y0 = oy - G.sol[1] * h; x.drawImage(t, c.f0 % COL * cw, Math.floor(c.f0 / COL) * ch, cw, ch, x0, y0, l, h);
      const n = G.num[c.f0]; if (n && c.no != null) { x.save(); x.translate(x0 + n[0] * l, y0 + n[1] * h); x.rotate(Math.atan2((n[3] - n[1]) * h, (n[2] - n[0]) * l)); x.fillStyle = '#16141a'; x.font = `900 ${.30 * e}px Anton, Impact, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(c.no + 1, 0, 0); x.restore(); }
    }
    return {
      gl: false, perdu: () => false, taille(l, h) { if (l !== W || h !== H) { W = cv.width = l; H = cv.height = h; } }, prepare: teinte,
      dessine(v) {
        const m = W / v.large, base = H - v.base * m, sx = (x, z) => W / 2 + (x - v.cx) * m * ech(z), sy = (y, z) => base - (haut(z) + y * ech(z)) * m; g.fillStyle = '#1b2030'; g.fillRect(0, 0, W, H);
        const yc = base - 2.2 * m; if (I.ciel) g.drawImage(I.ciel, 0, 0, I.ciel.width * .5, I.ciel.height, 0, 0, W, yc + 4);
        const bandeR = (im, x0, y, l, h) => { let x = -((x0 % l) + l) % l; for (; x < W; x += l) g.drawImage(im, x, y, l + 1, h); };
        const s2 = g.createLinearGradient(0, yc, 0, H); s2.addColorStop(0, '#2c3a26'); s2.addColorStop(.3, '#3c5226'); s2.addColorStop(1, '#22301a'); g.fillStyle = s2; g.fillRect(0, yc - m * .6, W, H - yc + m);
        for (let k = Math.floor((v.cx - v.large) / 10) - 1; k < (v.cx + v.large) / 10 + 1; k++) { g.fillStyle = 'rgb(210 230 150 / .07)'; g.beginPath(); g.moveTo(sx(k * 10, 13), sy(0, 13)); g.lineTo(sx(k * 10 + 5, 13), sy(0, 13)); g.lineTo(sx(k * 10 + 5, -7), sy(0, -7)); g.lineTo(sx(k * 10, -7), sy(0, -7)); g.fill(); }
        if (I.fond) { const l = 18 * m; bandeR(I.fond, v.cx * FOND * m + l * .33 - W / 2, base - 2.12 * m - l * I.fond.height / I.fond.width, l, l * I.fond.height / I.fond.width); }
        if (I.lice) { const s = ech(12.6), l = 4 * s * m; bandeR(I.lice, v.cx * s * m - W / 2, sy(-.12, 12.6) - 1.5 * s * m, l, 1.5 * s * m); }
        g.fillStyle = 'rgb(235 232 220 / .85)'; g.beginPath(); g.moveTo(sx(v.L - .11, 12), sy(0, 12)); g.lineTo(sx(v.L + .11, 12), sy(0, 12)); g.lineTo(sx(v.L + .11, -4), sy(0, -4)); g.lineTo(sx(v.L - .11, -4), sy(0, -4)); g.fill();
        if (I.poteau) { const s = ech(11.6), h = 4.6 * s * m, l = h * I.poteau.width / I.poteau.height; g.drawImage(I.poteau, sx(v.L, 11.6) - l / 2, sy(-.05, 11.6) - h, l, h); }
        const B = I.boites, cloison = k => { if (!B) return; const z = VOIES(k) + .71, e = m * ech(z), x = sx(v.boites, z); if (x < -4 * e || x > W + 4 * e) return; g.drawImage(B, 0, 0, B.width / 2, B.height, x - 3.35 * e, sy(-.03, z) - 2.95 * e, 4 * e, 2.95 * e); const p = Math.min(3, Math.floor(v.porte * 3.99)); g.drawImage(B, B.width * (.5 + p * .125), 0, B.width / 8, B.height, x - .25 * e, sy(-.03, z) - 2.95 * e, e, 2.95 * e); };
        v.chevaux.slice().sort((a, b) => a.voie - b.voie).forEach(c => { const z = VOIES(c.voie), e = m * ech(z), ox = sx(c.x - G.nez, z), oy = sy(0, z); c.sx = ox; c.sy = H - oy; c.se = e; cloison(c.voie); if (ox < -4 * e || ox > W + 4 * e) return; g.fillStyle = 'rgb(5 9 8 / .38)'; g.beginPath(); g.ellipse(ox, oy + .02 * e, 1.15 * e, .13 * e, 0, 0, 7); g.fill(); cheval(c, ox, oy, e); }); cloison(-1);
      },
      photo(v) { const m = W / v.large, base = H - v.base * m; g.filter = 'grayscale(1)'; const f = g.createLinearGradient(0, 0, 0, H); f.addColorStop(0, '#bdbdb8'); f.addColorStop(1, '#80807d'); g.fillStyle = f; g.fillRect(0, 0, W, H); for (const c of v.chevaux.slice().sort((a, b) => a.voie - b.voie)) { const z = VOIES(c.voie), e = m * ech(z); cheval(c, W * v.ligne + (c.x - G.nez) * e, base - haut(z) * m, e); } g.filter = 'none'; },
      portrait(c, x2, l, h, cadre) { const e = l / cadre[2], f = x2.createLinearGradient(0, 0, 0, h); f.addColorStop(0, '#33383f'); f.addColorStop(1, '#0e1617'); x2.fillStyle = f; x2.fillRect(0, 0, l, h); cheval(c, -cadre[0] * e, h + cadre[1] * e, e, x2); },
      copie: (x2, l, h) => x2.drawImage(cv, 0, 0, l, h), detruit() {}
    };
  }

  /* ------------------------------------------------------------------ 3. ÉCRAN */
  const nf = n => Math.round(n).toLocaleString('fr-FR'), ct = c => (c / 100).toLocaleString('fr-FR', { minimumFractionDigits: c < 1000 ? 2 : c < 10000 ? 1 : 0, maximumFractionDigits: c < 1000 ? 2 : c < 10000 ? 1 : 0 });
  const MANIERE = ['En tête', 'Régulier', 'Finit fort'], RANG = ['1er', '2e', '3e', '4e', '5e', '6e'], PHOTO = .35 * 2.4; // photo-finish si moins d'un tiers de longueur
  let fige = null; // tests : bloque l'horloge de la course
  let el, scene, cv, piste = null, part = Particules(), E = null, course = null, decal = 0, best = 1e9, ouvert = false, boucle = 0, dern = 0, mise, mode = 'simple', duo = [], ordreExact = false, visages = {}, attente = [], sons = {}, cam = null, faits = {}, dernierEntre = 0, solde0 = 0, mesDer = null, ralentis = 0, qualite = 1, tetes = [], puces = [], phases = [];
  const q = s => el.querySelector(s), heure = () => fige == null ? Date.now() + decal : E.course.t0 + fige * 1000, moiNom = () => S.myName, moi = () => E && E.joueurs.find(j => j.nom === moiNom()), leger = () => document.documentElement.classList.contains('leger');
  const plus = (f, ms) => { const t = setTimeout(() => { attente = attente.filter(x => x !== t); if (ouvert) f(); }, ms); attente.push(t); }, rienNeSuit = () => { attente.forEach(clearTimeout); attente = []; };
  const av = (nom, t) => avHTML(nom, visages[String(nom).toLowerCase()] || null, t), couleurs = p => `--c1:${p.casaque[0]};--c2:${p.casaque[1]};--c3:${p.casaque[2]};--c4:${p.casaque[3]}`;
  const clair = h => { const [r, g, b] = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)); return r * .3 + g * .59 + b * .11 > 150; }, pastille = (p, i, c = '') => `<i class="ch-no ${c}" style="--c:${p.casaque[0]};color:${clair(p.casaque[0]) ? '#16141a' : '#fff'}">${i + 1}</i>`;
  function cale() { best = 1e9; for (let i = 0; i < 4; i++) setTimeout(() => { const a = Date.now(); socket.emit('ch-heure', 0, t => { const b = Date.now(), l = b - a; if (l < best) { best = l; decal = Math.round(t - (a + b) / 2); } }); }, i * 220); }
  const vers = d => { if (d && d.t && !decal) decal = d.t - Date.now(); };
  const mesChevaux = () => { const j = moi(), s = new Map(); if (j) j.mises.forEach(([t, a, b, m]) => { s.set(a, (s.get(a) || 0) + m); if (b >= 0) s.set(b, (s.get(b) || 0) + m); }); return s; };
  const monCheval = () => { const s = [...mesChevaux()].sort((a, b) => b[1] - a[1]); return s.length ? s[0][0] : -1; };

  /* ---------- La liste des partants ---------- */
  function partants() {
    const co = E.cotes; q('.ch-partants').innerHTML = E.partants.map((p, i) => `<li data-c="${i}" style="${couleurs(p)}"><button type="button" class="ch-qui" data-son="" aria-label="${esc(p.nom)}"><span class="ch-photo"><canvas width="150" height="120"></canvas>${pastille(p, i)}</span><span class="ch-nom"><b>${esc(p.nom)}</b><small><span class="ch-forme" title="Ses dernières arrivées">${p.forme.map(f => `<i class="f${f}">${f}</i>`).join('') || 'Débute'}</span><em>${MANIERE[p.maniere]}</em></small></span></button>
      <span class="ch-amis"></span><span class="ch-cotes"><button type="button" class="ch-cote" data-t="g" data-c="${i}" data-son=""><small>Gagnant</small><b>${ct(co.g[i])}</b><u></u></button><button type="button" class="ch-cote" data-t="p" data-c="${i}" data-son=""><small>Placé</small><b>${ct(co.p[i])}</b><u></u></button></span><span class="ch-choix">${Kit.icone('coche', 16)}</span></li>`).join('');
    tetes = E.partants.map((p, i) => { const d = document.createElement('div'); d.className = 'ch-tete'; d.innerHTML = `<span></span>${pastille(p, i)}`; return d; }); q('.ch-tetes').replaceChildren(...tetes);
    puces = E.partants.map((p, i) => { const d = document.createElement('span'); d.innerHTML = pastille(p, i); return d; }); q('.ch-rang').replaceChildren(...puces); q('.ch-parcours').innerHTML = '<i class="ch-bout"></i>' + E.partants.map((p, i) => `<i class="ch-pt" style="--c:${p.casaque[0]}"></i>`).join('');
    portraitsFaits = ''; portraits();
  }
  let portraitsFaits = '';
  function portraits() { // la tête du cheval et son jockey, pris dans le vrai rendu
    if (!piste || !E || !E.partants.length) return; const cle = E.n + '|' + E.partants.map(p => p.id); if (portraitsFaits === cle) return; portraitsFaits = cle;
    [...el.querySelectorAll('.ch-photo canvas')].forEach((c, i) => piste.portrait({ p: E.partants[i], f0: 5, no: null }, c.getContext('2d'), c.width, c.height, [-.02, .84, 1.86]));
  }
  const libelle = (b, court) => { const p = E.partants, n = i => p[i] ? (court ? 'n° ' + (i + 1) : esc(p[i].nom)) : '?'; return b[0] === 'g' ? n(b[1]) + ' gagnant' : b[0] === 'p' ? n(b[1]) + ' placé' : `${n(b[1])} ${b[0] === 'o' ? 'puis' : 'et'} ${n(b[2])}`; };
  const coteDe = b => b[0] === 'g' ? E.cotes.g[b[1]] : b[0] === 'p' ? E.cotes.p[b[1]] : b[0] === 'c' ? E.cotes.c[Math.min(b[1], b[2]) + '-' + Math.max(b[1], b[2])] : E.cotes.o[b[1] + '-' + b[2]];
  function mises() { // jetons posés, amis, liste des paris, boutons
    if (!E || !E.cotes) return; const m = moi(), j = m ? m.mises : [], paris = E.phase === 'paris', miens = mesChevaux();
    el.querySelectorAll('.ch-cote').forEach(b => { const x = j.find(y => y[0] === b.dataset.t && y[1] === +b.dataset.c), u = b.querySelector('u'), t = x ? nf(x[3]) : ''; if (u.textContent !== t) { u.textContent = t; u.classList.remove('pop'); if (t) { u.offsetWidth; u.classList.add('pop'); } } b.classList.toggle('mis', !!x); b.disabled = !paris; });
    el.querySelectorAll('.ch-partants li').forEach((li, i) => {
      const a = E.joueurs.filter(x => x.nom !== moiNom() && x.mises.some(y => y[1] === i || y[2] === i)); li.querySelector('.ch-amis').innerHTML = a.slice(0, 3).map(x => av(x.nom, 22)).join(''); li.classList.toggle('mien', miens.has(i)); li.classList.toggle('choisi', mode === 'couple' && duo.includes(i)); li.dataset.pl = mode === 'couple' && ordreExact && duo.includes(i) ? RANG[duo.indexOf(i)] : '';
      const t = tetes[i]; if (t) { const l = E.joueurs.filter(x => x.mises.some(y => y[1] === i || y[2] === i)); t.firstChild.innerHTML = l.slice(0, 3).map(x => av(x.nom, 20)).join(''); t.classList.toggle('mien', miens.has(i)); t.classList.toggle('vide', !l.length); } if (puces[i]) puces[i].classList.toggle('mien', miens.has(i));
    });
    // couplé
    const cp = q('.ch-couple'), ok = duo.length === 2, b = ok ? [ordreExact ? 'o' : 'c', duo[0], duo[1]] : null; el.querySelector('.ch-carte').dataset.mode = mode; cp.querySelector('p').innerHTML = ok ? `<b>${libelle(b)}</b><small>${ordreExact ? 'premier et deuxième, dans cet ordre' : 'aux deux premières places, peu importe l\'ordre'}</small>` : `<b>${duo.length ? 'Encore un cheval' : 'Choisis deux chevaux'}</b><small>Ils doivent prendre les deux premières places</small>`; const go = cp.querySelector('.ch-cp-go'); go.disabled = !ok || !paris; go.innerHTML = ok ? `<small>Parier à</small><b>${ct(coteDe(b))}</b>` : '<small>Cote</small><b>–</b>';
    // les paris de tout le monde
    const L = E.joueurs.slice().sort((x, y) => (y.nom === moiNom()) - (x.nom === moiNom()) || y.total - x.total); q('.ch-nb').textContent = L.filter(x => x.la).length > 1 ? L.filter(x => x.la).length + ' joueurs' : 'Tu es seul pour l\'instant';
    const gains = E.phase === 'resultat' && E.der && E.der.n === E.n ? E.der.gains : null;
    q('.ch-joueurs').innerHTML = L.map(x => { const g = gains && gains.find(y => y.nom === x.nom), l = g ? g.det.map(d => `<span class="${d[4] ? 'ok' : 'ko'}">${libelle(d, true)}</span>`) : x.mises.map(y => `<span>${libelle(y, true)} <b>${nf(y[3])}</b></span>`), net = g ? g.gain - g.mise : null; return `<li>${av(x.nom, 34)}<div><b>${nm(x.nom)}</b><p>${l.join('') || `<em>${paris ? (x.pret ? 'Prêt' : 'Regarde les partants') : 'Regarde la course'}</em>`}</p></div><strong class="${net === null ? '' : net >= 0 ? 'plus' : 'moins'}">${net === null ? (x.pret && paris ? Kit.icone('coche', 18) : '') : (net >= 0 ? '+' : '−') + nf(Math.abs(net))}</strong></li>`; }).join('');
    boutons();
  }
  function boutons() {
    const m = moi(), paris = E.phase === 'paris', t = m ? m.total : 0, la = E.joueurs.filter(x => x.la), pr = la.filter(x => x.pret).length, go = q('.ch-go'), cta = q('.ch-cta'), c = monCheval(); q('[data-a="annuler"]').disabled = q('[data-a="effacer"]').disabled = !paris || !t; cta.dataset.phase = E.phase;
    let a, b = '', off = false; if (paris) { [a, b] = m && m.pret && la.length > 1 ? ['Prêt', pr + ' sur ' + la.length] : [la.length > 1 ? 'Je suis prêt' : 'Donner le départ', t ? nf(t) + ' misés' : 'sans parier']; } else if (E.phase === 'course') { a = c >= 0 ? 'Encourage ' + esc(E.partants[c].nom) : 'Encourage la course'; b = 'touche vite'; } else { a = 'Prochaine course'; b = 'dans un instant'; off = true; }
    go.disabled = off; const h = `<span>${a}</span><small>${b}</small>`; if (go.dataset.h !== h) { go.dataset.h = h; go.innerHTML = h; } go.classList.toggle('pret', !!(paris && m && m.pret));
  }
  function equite() {
    q('.ch-hash').textContent = E.hash || '…'; const d = E.der;
    q('.ch-preuve').innerHTML = d ? `Course n° ${d.n}. Graine révélée : <code>${esc(d.graine)}</code><br>Son empreinte annoncée avant les paris : <code>${esc(d.hash)}</code><br>Chaque place est tirée parmi les chevaux restants, en proportion de leurs chances, avec HMAC-SHA256(graine, « ch:${d.n}:arrivee0 », « …arrivee1 », etc.).` : 'La graine de la première course sera révélée après l\'arrivée.';
    q('.ch-chances').innerHTML = E.partants.map((p, i) => `<li>${pastille(p, i)}<span>${esc(p.nom)}</span><b>${p.chance.toLocaleString('fr-FR')} %</b></li>`).join('');
  }
  function histoire() { q('.ch-hist').innerHTML = E.hist.length ? E.hist.slice(0, 8).map(h => `<li style="--c1:${h.casaque[0]};--c2:${h.casaque[1]}"><i></i><span>${esc(h.nom)}</span><b>${ct(h.cote)}</b></li>`).join('') : '<li class="vide">La première arrivée s\'affichera ici.</li>'; }
  function tout() { partants(); mises(); equite(); histoire(); }
  function dit(a, b) { q('.ch-etat b').textContent = a; q('.ch-etat span').textContent = b || ''; }
  function plan(p) { scene.dataset.plan = p; }

  /* ---------- Les trois temps ---------- */
  function enParis(neuf) { plan('paris'); dit('Les paris sont ouverts', 'Course n° ' + E.n); course = null; faits = {}; part.vide(); cam = null; duo = []; q('.ch-arrivee').classList.remove('vu', 'photo'); coupeSons(400); if (neuf) { scene.classList.remove('coupe'); scene.offsetWidth; scene.classList.add('coupe'); Sons.joue('gong_debut', { v: .22 }); if (Math.random() < .45) plus(() => Sons.joue('hennissement', { v: .32, pan: .5 }), 2600 + Math.random() * 4000); } sons.foule = Sons.boucle('foule', { v: .10, fondu: 900 }); }
  function enCourse(neuf) {
    plan('course'); course = Course(E.course.traj, E.reglage); faits = {}; dit('Les chevaux sont aux boîtes', ''); phases = E.partants.map(() => -1); if (!sons.foule) sons.foule = Sons.boucle('foule', { v: .12 }); const s = (heure() - E.course.t0) / 1000; if (s > 1) faits.porte = 1; if (s > course.ligne) { faits.arrivee = 1; faits.lent = 1; }
    Object.assign(faits, { ordreFin: E.partants.map((_, i) => [course.passage(i), i]).sort((a, b) => a[0] - b[0]) }); faits.serre = (faits.ordreFin[1][0] - faits.ordreFin[0][0]) * 17 < PHOTO;
    const r = scene.getBoundingClientRect(); if (r.top < 40 || r.bottom > innerHeight) scrollTo({ top: Math.max(0, scrollY + r.top - 76), behavior: Kit.calme() ? 'auto' : 'smooth' }); // la course revient à l'écran
  }
  function enResultat(neuf) {
    if (!course && E.course) { course = Course(E.course.traj, E.reglage); faits = { porte: 1, lent: 1, arrivee: 1 }; } plan('resultat'); const d = E.der, p = E.partants, g = d.gains.find(x => x.nom === moiNom()), net = g ? g.gain - g.mise : 0; dit('Arrivée', p[d.arr[0]].nom + ' gagne');
    const a = q('.ch-arrivee'); q('.ch-tableau').innerHTML = `<ol>${d.arr.map((c, k) => `<li class="r${k + 1}${mesChevauxDe(g).has(c) ? ' mien' : ''}" style="--i:${k}"><em>${k + 1}</em>${pastille(p[c], c)}<span>${esc(p[c].nom)}</span></li>`).join('')}</ol><p class="ch-rapports"><span>Gagnant <b>${ct(d.rapports.g)}</b></span><span>Placé <b>${ct(d.rapports.p[0])}</b> et <b>${ct(d.rapports.p[1])}</b></span><span>Couplé <b>${ct(d.rapports.c)}</b></span><span>Dans l'ordre <b>${ct(d.rapports.o)}</b></span></p>`;
    q('.ch-net').className = 'ch-net ' + (g ? (net > 0 ? 'plus' : net < 0 ? 'moins' : '') : ''); q('.ch-net').innerHTML = g ? (net > 0 ? `<small>Tu gagnes</small><b>+${nf(net)}${Kit.icone('jeton', 24)}</b>` : net === 0 ? '<small>Tu récupères ta mise</small>' : `<small>Perdu</small><b>−${nf(-net)}</b>`) : ''; a.classList.remove('photo'); a.classList.add('vu');
    if (!neuf) return; if (g && g.gain > 0) { const r = g.gain / g.mise; Sons.joue(r >= 12 ? 'gain_gros' : r >= 3 ? 'gain_moyen' : 'gain_petit', { v: .8 }); if (net > 0) plus(() => Kit.pieces(q('.ch-net'), null, borne(Math.round(4 + r * 2), 5, 22)), 350); } else if (g) Sons.joue('perte', { v: .5 });
  }
  const mesChevauxDe = g => { const s = new Set(); if (g) g.det.forEach(d => { s.add(d[1]); if (d[2] >= 0) s.add(d[2]); }); return s; };
  const applique = neuf => { rienNeSuit(); if (E.phase === 'paris') enParis(neuf); else if (E.phase === 'course') enCourse(neuf); else if (E.phase === 'resultat') enResultat(neuf); else { plan('paris'); dit('La piste se prépare', ''); } };

  /* ---------- Sons de la course ---------- */
  function coupeSons(ms = 300) { Object.values(sons).forEach(b => b && b.stop && b.stop(ms)); sons = {}; }
  function sonsCourse(s, t) {
    if (!faits.porte && s >= course.T0 * 0 + 1.45) { faits.porte = 1; Sons.joue('depart', { v: .9 }); }
    if (!sons.galop && s > 1.8) sons.galop = Sons.boucle('galop', { v: .0, vitesse: .8 }); const u = borne(t / course.T0, 0, 1.2), lent = course.lent(s);
    if (sons.galop) { sons.galop.vitesse((.72 + .30 * borne(course.vitesse(t) / 17, 0, 1) + .08 * u) * mel(.55, 1, lent), 160); sons.galop.volume(E.phase === 'resultat' ? .12 : mel(.9, .5, 1 - lent) * borne(t / .8, 0, 1), 200); }
    if (sons.foule) { sons.foule.volume(E.phase === 'resultat' ? .22 : .14 + .75 * Math.pow(u, 2.2) * mel(.55, 1, lent), 300); sons.foule.vitesse(1 + .08 * u, 300); }
    if (!faits.lent && s > course.debutRalenti) { faits.lent = 1; Sons.joue('whoosh_grave', { v: .55 }); if (navigator.vibrate) navigator.vibrate(18); }
    if (!faits.arrivee && s > course.ligne) { faits.arrivee = 1; Sons.joue('arrivee', { v: .95 }); if (navigator.vibrate) navigator.vibrate([30, 40, 60]); }
  }

  /* ---------- Une image ---------- */
  function image(ts) {
    boucle = requestAnimationFrame(image); if (!piste || !E || !E.partants.length || document.hidden || ts - dern < (course ? 9 : 31)) return; /* aux boîtes la caméra glisse à peine : 30 images/s ; en course, 60 même sur un écran à 120 Hz */ const dt = Math.min(.05, (ts - dern) / 1000 || .016), lentCalcul = ts - dern > 42; dern = ts;
    if (piste.gl && !leger()) { ralentis = lentCalcul ? ralentis + 1 : Math.max(0, ralentis - .35); if (ralentis > 26 && qualite > .5) { qualite -= .2; ralentis = 0; taille(); } } // téléphone lent : on baisse la définition plutôt que la fluidité
    if (piste.perdu()) { recree(); return; }
    const phase = E.phase, s = course ? (heure() - E.course.t0) / 1000 : 0, t = course ? course.temps(s) : 0, portrait = sL < 560, L = course ? course.L : 0; let vue, chevaux, vit = 0;
    if (!course) { // aux boîtes : la caméra glisse lentement
      chevaux = E.partants.map((p, i) => ({ p, no: i, voie: i, x: .12, f0: NF, mix: 0 })); const k = ts / 1000; vue = { cx: (portrait ? -1.0 : -1.3) + Math.sin(k * .21) * .35, large: (portrait ? 6.6 : 9.4) + Math.sin(k * .16) * .25, base: portrait ? .72 : .8, boites: 0, porte: 0, L: 9999, fl: 0, eclat: 0 };
      q2chrono();
    } else {
      sonsCourse(s, t); vit = course.vitesse(t); const lent = course.lent(s), enVie = t > .02;
      chevaux = E.partants.map((p, i) => { const f = ((course.phase(i, t) % 1) + 1) % 1 * NF, f0 = Math.floor(f) % NF; return { p, no: i, voie: i, x: enVie ? course.nez(i, t) : .12, f0: enVie ? f0 : NF, f1: enVie ? (f0 + 1) % NF : NF, mix: piste.gl && enVie && lent < .9 ? doux(f - Math.floor(f), .15, .85) : 0, ph: f / NF }; });
      const xs = chevaux.map(c => c.x), tete = Math.max(...xs), mc = monCheval(), fin = phase === 'resultat', g = faits.ordreFin || (faits.ordreFin = E.partants.map((_, i) => [course.passage(i), i]).sort((a, b) => a[0] - b[0])), u = t / course.T0;
      let large = portrait ? mel(8.6, 7.4, doux(u, .1, .3)) : mel(12.5, 11.5, doux(u, .1, .3)), vise;
      large = mel(large, portrait ? 6.0 : 9.0, doux(s, course.debutRalenti - 1.6, course.debutRalenti + .5)); vise = tete - large * .24;
      if (mc >= 0 && !fin) { const x = xs[mc], d = tete - x; if (d < large * .62) vise = Math.min(vise, x + large * .30); else if (d < large * 1.05) { large = Math.min(large * 1.3, d / .62); vise = Math.min(tete - large * .24, x + large * .32); } } // garder son cheval à l'image tant que c'est possible
      const ligne = L - large * .22; vise = mel(vise, ligne, doux(tete, L - large * .9, L - large * .12) * (fin ? 0 : 1 - doux(s, course.finRalenti - .3, course.finRalenti + .5)));
      if (fin || s > course.finRalenti - .3) { const xg = xs[g[0][1]]; const w = doux(s, course.finRalenti - .3, course.finRalenti + .6); vise = mel(vise, xg - large * .1, w); large = mel(large, portrait ? 5.4 : 8, w); }
      if (!cam) cam = { cx: vise, large }; const k = 1 - Math.exp(-dt * (s < 3 ? 9 : 6)), xa = course.X(t); if (cam.x != null) cam.cx += xa - cam.x; cam.x = xa; cam.cx += (vise - cam.cx) * k; // la caméra avance avec le peloton, puis se recale en douceur
      cam.large += (large - cam.large) * (1 - Math.exp(-dt * 3));
      const camV = enVie ? vit * mel(E.reglage.ralenti, 1, lent) : 0, trem = enVie && !Kit.calme() ? Math.sin(ts * .031) * .012 + Math.sin(ts * .047) * .008 : 0;
      vue = { cx: cam.cx, large: cam.large, base: (portrait ? .72 : .85) + trem, boites: t < 4 ? 0 : -1, porte: borne((s - 1.45) / .28, 0, 1), L, fl: Math.min(.42, camV * .017), eclat: doux(u, .8, 1) };
      if (piste.gl && enVie) { // mottes et poussière au poser de chaque membre
        const v = vit; chevaux.forEach((c, i) => { const p0 = phases[i], p1 = c.ph; if (p0 >= 0 && Math.abs(c.x - vue.cx) < vue.large * .75) for (const [f, dx] of [[.17, -1.5], [.29, -1.5], [.52, -.35], [.69, -.35]]) if (p1 >= p0 ? p0 < f && p1 >= f : p0 < f || p1 >= f) { const z = VOIES(i) - .1; part.motte(c.x - G.nez + dx, z, v); part.poussiere(c.x - G.nez + dx, z, v); if (Math.random() < .5) part.poussiere(c.x - G.nez + dx - .3, z, v, .8); } phases[i] = p1; });
        if (Math.random() < dt * mel(.6, 14, doux(u, .75, 1)) * (fin ? .3 : 1)) part.flash(vue.cx * FOND + (Math.random() - .5) * vue.large);
      }
      part.avance(dt * mel(E.reglage.ralenti, 1, lent)); suivi(chevaux, s, t, L);
      if (!faits.photo && faits.serre && phase === 'course' && s > course.finRalenti + .55) photoFinish(g);
    }
    vue.chevaux = chevaux; piste.dessine(vue, piste.gl ? part : null); etiquettes(chevaux, course ? t : 9);
  }
  function q2chrono() { const r = Math.max(0, (E.fin - heure()) / 1000), b = q('.ch-chrono b'), n = Math.ceil(r); if (+b.dataset.n !== n) { b.dataset.n = n; b.textContent = n; if (n <= 5 && n > 0 && E.phase === 'paris') Sons.joue('tic', { v: .45 }); scene.classList.toggle('presse', n <= 5); } q('.ch-chrono i').style.transform = `scaleX(${borne(r / 20, 0, 1)})`; }
  function etiquettes(ch, depart) { // petits portraits au-dessus des chevaux sur lesquels quelqu'un a parié
    const d = cv.width / sL, H = sH, W = sL; ch.forEach((c, i) => { const t = tetes[i]; if (!t || c.sx === undefined) return; const x = (c.sx + .62 * c.se) / d, y = H - (c.sy + 2.22 * c.se) / d, v = x > -10 && x < W + 10; t.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`; t.style.opacity = v && (depart > .7 || t.classList.contains('mien')) ? 1 : 0; });
  }
  let rangT = 0;
  function suivi(ch, s, t, L) { // classement en direct + parcours
    const now = performance.now(); if (now - rangT < 110) return; rangT = now; const o = ch.map((c, i) => [t < course.T0 ? c.x : course.ecart(i, t), i]).sort((a, b) => b[0] - a[0]); o.forEach(([, i], k) => { puces[i].style.transform = `translate3d(${k * 100}%,0,0)`; puces[i].classList.toggle('tete', k === 0); });
    const pts = q('.ch-parcours').children; ch.forEach((c, i) => { pts[i + 1].style.left = borne(c.x / L * 100, 0, 100) + '%'; });
    const u = t / course.T0, m = E.phase !== 'course' ? '' : s < 1.4 ? 'Les chevaux sont aux boîtes' : u < .16 ? 'Ils sont partis' : u < .62 ? esc(E.partants[o[0][1]].nom) + ' mène' : u < 1 ? 'Dernière ligne droite' : faits.serre ? 'Photo-finish' : 'Arrivée'; if (m && m !== faits.dit) { faits.dit = m; q('.ch-etat b').innerHTML = m; q('.ch-etat span').textContent = ''; }
  }
  function photoFinish(g) { // la photo : chaque cheval à l'écart exact de son passage sur la ligne
    faits.photo = 1; const c = q('.ch-ph'), l = c.width, h = c.height, W = cv.width, H = cv.height; piste.taille(l, h);
    piste.photo({ large: 7.3, base: .22, ligne: .8, chevaux: E.partants.map((p, i) => { const ti = course.passage(i), f = Math.floor((((course.phase(i, g[0][0]) % 1) + 1) % 1) * NF) % NF; return { p, no: i, voie: i, x: -(ti - g[0][0]) * 17, f0: f, mix: 0 }; }) });
    c.getContext('2d').drawImage(cv, 0, 0); piste.taille(W, H); q('.ch-ph-e').textContent = 'Écart : ' + ((g[1][0] - g[0][0])).toLocaleString('fr-FR', { minimumFractionDigits: 3, maximumFractionDigits: 3 }) + ' s'; q('.ch-arrivee').classList.add('vu', 'photo'); Sons.joue('roulement_tambour', { v: .5 });
  }

  /* ---------- Encouragements ---------- */
  let criT = 0;
  function encourage(x, y) {
    if (!E || E.phase !== 'course' || !course) return; let c = monCheval(); if (c < 0) { const t = course.temps((heure() - E.course.t0) / 1000); c = E.partants.map((_, i) => [course.nez(i, t), i]).sort((a, b) => b[0] - a[0])[0][1]; }
    const now = performance.now(); if (now - criT > 85) { criT = now; Jeux.envoie('ch-encourager', { c }); } if (navigator.vibrate) navigator.vibrate(6); Sons.joue('gobelet_pose', { v: .16, vitesse: 1.1 + Math.random() * .3 }); pousse(c); if (sons.foule) sons.foule.volume(.75, 60);
    if (x != null && !Kit.calme()) { const r = document.createElement('i'); r.className = 'ch-onde'; r.style.cssText = `left:${x}px;top:${y}px;--c:${E.partants[c].casaque[0]}`; q('.ch-cris').append(r); setTimeout(() => r.remove(), 650); }
  }
  function pousse(c) { const t = tetes[c]; if (!t) return; const n = t.lastElementChild; if (n.animate) n.animate([{ transform: 'scale(1.55)' }, { transform: 'scale(1)' }], { duration: 320, easing: 'cubic-bezier(.2,.9,.3,1.2)' }); }
  function cri(nom, c) { pousse(c); if (nom === moiNom() || Kit.calme() || q('.ch-cris').childElementCount > 14) return; const t = tetes[c], m = /translate3d\(([-\d.]+)px, ?([-\d.]+)px/.exec(t ? t.style.transform : ''); if (!m) return; const d = document.createElement('span'); d.className = 'ch-cri'; d.innerHTML = av(nom, 26); d.style.cssText = `left:${borne(+m[1] + (Math.random() - .5) * 60, 16, scene.clientWidth - 16)}px;top:${+m[2] - 6}px`; q('.ch-cris').append(d); setTimeout(() => d.remove(), 1100); }

  /* ---------- Mise en route du dessin ---------- */
  let sL = 366, sH = 245; // taille de la scène, mesurée seulement quand elle change (la relire à chaque image forçait une mise en page complète)
  function taille() { if (!piste || !scene.clientWidth) return; sL = scene.clientWidth; sH = scene.clientHeight; const d = leger() ? 1 : Math.min(devicePixelRatio || 1, 2) * qualite; piste.taille(Math.round(sL * d), Math.round(sH * d)); }
  let creation = 0, pisteLegere = null;
  async function recree() { // première ouverture, contexte graphique perdu, ou changement du mode léger
    if (creation) return; creation = 1; piste = null; const I = await chargeTout(); creation = 0; if (!ouvert) { images = images; } const n = document.createElement('canvas'); n.className = 'ch-piste'; n.setAttribute('aria-hidden', 'true'); q('.ch-piste').replaceWith(n); cv = n; pisteLegere = leger();
    try { piste = pisteLegere ? null : PisteGL(cv, I); } catch (e) { console.warn('Piste : dessin simple', e); piste = null; }
    if (!piste) { const m = document.createElement('canvas'); m.className = 'ch-piste'; cv.replaceWith(m); cv = m; piste = Piste2D(cv, I); } taille(); portraitsFaits = ''; portraits(); scene.classList.add('prete');
  }

  /* ---------- Messages du serveur ---------- */
  const recoit = (ev, f) => socket.on(ev, d => { vers(d); if (!el) return; if (!ouvert) { return; } f(d); });
  recoit('ch-etat', d => { E = d; tout(); applique(false); });
  recoit('ch-ouvre', d => { E = d; tout(); applique(true); });
  recoit('ch-presse', d => { if (E) E.fin = d.fin; });
  recoit('ch-tapis', d => { if (!E || d.n !== E.n) return; E.joueurs = d.joueurs; mises(); });
  recoit('ch-depart', d => { if (!E || d.n !== E.n) return entre(); Object.assign(E, { phase: 'course', fin: d.fin, joueurs: d.joueurs, course: { t0: d.t0, traj: d.traj } }); applique(true); mises(); });
  recoit('ch-resultat', d => { if (!E || d.n !== E.n) return entre(); Object.assign(E, { phase: 'resultat', fin: d.fin, joueurs: d.joueurs, hist: d.hist, der: { n: d.n, arr: d.arr, gains: d.gains, graine: d.graine, hash: d.hash, rapports: d.rapports } }); applique(true); mises(); equite(); histoire(); });
  recoit('ch-cris', d => d.l.forEach(([nom, c, n]) => { for (let k = 0; k < Math.min(3, n); k++) plus(() => cri(nom, c), k * 70); }));
  recoit('ch-info', d => { if (d.refus) Sons.joue('refus', { v: .6 }); if (d.msg) czToast(d.msg); });
  recoit('ch-ferme', () => { coupeSons(); });
  function entre() { dernierEntre = Date.now(); Jeux.envoie('ch-entre'); }
  socket.on('connect', () => { if (ouvert) setTimeout(() => { if (ouvert) { cale(); entre(); } }, 900); });

  /* ---------- Gestes ---------- */
  function parie(type, a, b) {
    if (!E || E.phase !== 'paris') return Sons.joue('refus', { v: .5 }); const m = mise.valeur(); if (!m) return czToast('Choisis une mise.'); if (m > S.balance) { Sons.joue('refus', { v: .6 }); return czToast('Pas assez de jetons.'); }
    Sons.joue('jeton_pose', { v: .8 }); Jeux.envoie('ch-miser', { type, a, b, m });
  }
  function clic(e) {
    const c = e.target.closest('.ch-cote'); if (c) return parie(c.dataset.t, +c.dataset.c); const seg = e.target.closest('[data-mode]'); if (seg && seg.tagName === 'BUTTON') { mode = seg.dataset.mode; el.querySelectorAll('.ch-modes button').forEach(b => { b.classList.toggle('active', b === seg); b.setAttribute('aria-pressed', String(b === seg)); }); Sons.joue('bascule', { v: .5 }); return mises(); }
    const li = e.target.closest('.ch-partants li'); if (li && mode === 'couple') { const i = +li.dataset.c; Sons.joue('clic'); duo = duo.includes(i) ? duo.filter(x => x !== i) : duo.length > 1 ? [duo[1], i] : [...duo, i]; return mises(); }
    if (e.target.closest('.ch-cp-go') && duo.length === 2) return parie(ordreExact ? 'o' : 'c', duo[0], duo[1]);
    const a = e.target.closest('[data-a]'); if (!a || a.disabled) return; if (a.dataset.a === 'annuler' || a.dataset.a === 'effacer') { Sons.joue('jetons_ramasse', { v: .5 }); return Jeux.envoie('ch-' + a.dataset.a); }
    if (a.dataset.a === 'go') { if (E.phase === 'course') return encourage(); if (E.phase !== 'paris') return; const m = moi(); Sons.joue('clic'); Jeux.envoie('ch-pret', { on: !(m && m.pret) }); }
  }

  Jeux.monte('ch', {
    html: `
    <div class="cz-stage ch-scene" data-plan="paris"><canvas class="ch-piste" aria-hidden="true"></canvas><div class="ch-voile"></div>
      <div class="ch-tetes" aria-hidden="true"></div><div class="ch-cris" aria-hidden="true"></div>
      <div class="ch-haut"><div class="ch-etat" role="status"><b>La piste se prépare</b><span></span></div><div class="ch-chrono" aria-label="Temps restant pour parier"><b>–</b><small>s</small><i></i></div></div>
      <div class="ch-bas"><div class="ch-parcours" aria-hidden="true"></div><div class="ch-rang" aria-hidden="true"></div></div>
      <div class="ch-arrivee"><figure class="ch-photo-finish"><canvas class="ch-ph" width="840" height="450"></canvas><i></i><figcaption><b>Photo-finish</b><span class="ch-ph-e"></span></figcaption></figure><div class="ch-tableau"></div><div class="ch-net" role="status"></div></div>
    </div>
    <section class="cz-panel ch-carte" data-mode="simple"><div class="cz-seg ch-modes" role="group" aria-label="Type de pari"><button type="button" class="active" data-mode="simple" aria-pressed="true" data-son="">Gagnant ou placé</button><button type="button" data-mode="couple" aria-pressed="false" data-son="">Couplé</button></div>
      <ul class="ch-partants"></ul>
      <div class="ch-couple"><p></p><label class="ch-ordre"><input type="checkbox"><span>Dans l'ordre</span></label><button type="button" class="cz-btn cz-btn--gold ch-cp-go" data-son=""></button></div></section>
    <div class="cz-controls">
      <section class="cz-panel card ch-room"><h4>Les paris de la table <small class="ch-nb"></small></h4><ul class="ch-joueurs"></ul></section>
      <section class="cz-panel card"><h4>Derniers gagnants</h4><ul class="ch-hist"></ul></section>
      <details class="cz-panel ch-details"><summary>Comment ça paie</summary><p><b>Gagnant</b> : ton cheval finit premier. <b>Placé</b> : il finit premier ou deuxième. <b>Couplé</b> : tes deux chevaux prennent les deux premières places ; « dans l'ordre » paie plus. La cote multiplie ta mise : 100 jetons à 2,45 rendent 245 jetons.</p><p>Les petits chiffres sous le nom sont ses dernières arrivées, la plus récente à gauche.</p><ul class="ch-chances"></ul></details>
      <details class="cz-panel ch-details"><summary>Tirage vérifiable</summary><p>Empreinte de la course en cours, publiée avant les paris :</p><code class="ch-hash"></code><p class="ch-preuve"></p></details>
      <div class="rank-card card"><h4>Classement en direct <small class="rankMe"></small></h4><div class="rankList"></div></div>
    </div>
    <div class="cz-cta ch-cta"><div class="ch-mise"></div><div class="ch-actions"><button type="button" class="ch-act" data-a="annuler" data-son="" aria-label="Annuler le dernier pari">${Kit.icone('annuler', 20)}</button><button type="button" class="ch-act" data-a="effacer" data-son="" aria-label="Effacer mes paris">${Kit.icone('effacer', 20)}</button><button type="button" class="cz-btn cz-btn--gold ch-go" data-a="go" data-son=""></button></div></div>`,
    init(e) {
      el = e; scene = q('.ch-scene'); cv = q('.ch-piste'); mise = Kit.mise(q('.ch-mise'), { id: 'chMise', defaut: 50, etiquette: 'Mise' }); el.addEventListener('click', clic); q('.ch-ordre input').addEventListener('change', x => { ordreExact = x.target.checked; mises(); });
      scene.addEventListener('pointerdown', x => { if (E && E.phase === 'course') { const r = scene.getBoundingClientRect(); encourage(x.clientX - r.left, x.clientY - r.top); } });
      new ResizeObserver(() => taille()).observe(scene); document.addEventListener('visibilitychange', () => { if (document.hidden) coupeSons(100); else if (ouvert) { cale(); entre(); } });
    },
    ouvre() { ouvert = true; dernierEntre = 0; cale(); entre(); if (!piste || pisteLegere !== leger()) recree(); cancelAnimationFrame(boucle); dern = performance.now(); boucle = requestAnimationFrame(image); },
    ferme() { ouvert = false; cancelAnimationFrame(boucle); rienNeSuit(); coupeSons(); Jeux.envoie('ch-sort'); },
    sync(m, room) { visages = {}; room.players.forEach(p => { visages[p.name.toLowerCase()] = p.cos; }); if (E && ouvert && !(m.x.ch && m.x.ch.la) && Date.now() - dernierEntre > 2500) entre(); if (pisteLegere !== null && pisteLegere !== leger() && piste) recree(); }
  });
  window._ch = { etat: () => E, course: () => course, Course, piste: () => piste, vue: () => cam, fige: s => { fige = s; cam = null; }, photo: () => photoFinish(faits.ordreFin) }; // pour les tests
})();
