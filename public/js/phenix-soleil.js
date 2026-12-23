/* =====================================================================
   PHENIX-SOLEIL.JS — le soleil vivant (WebGL) et les particules
   - surface en ébullition, protubérances, couronne ; « eclipse » fait
     passer la lune devant, « chaleur » attise le feu
   - s'adapte au téléphone : baisse sa finesse si l'image ralentit,
     s'arrête quand l'écran n'est pas visible ; sans WebGL, un dégradé suffit
   ===================================================================== */
const PhSoleil = (() => {
  const FS = `precision highp float;uniform vec2 R,C;uniform float T,E,H,Q;
  float h(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
  float n(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z);}
  float f4(vec3 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*n(p);p=p*2.07+3.1;a*=.5;}return s;}
  float f3(vec3 p){float a=.55,s=0.;for(int i=0;i<3;i++){s+=a*n(p);p=p*2.1+1.7;a*=.5;}return s;}
  void main(){
    vec2 u=(gl_FragCoord.xy-C*R)/(Q*min(R.x,R.y*1.1)); float r=length(u); float t=T*.5;
    vec3 bg=mix(vec3(.10,.035,.12),vec3(.022,.008,.045),smoothstep(.6,2.2,r)); vec3 c=bg; vec2 d=u/max(r,1e-3);
    // couronne et protubérances (toujours calculées : elles dépassent derrière la grille)
    float w=f3(vec3(d*2.2,t*.22)),ray=f3(vec3(d*(5.+w*3.),r*1.3-t*.55)); float k=max(r-1.,0.);
    float cor=exp(-k*(3.4-1.5*w-.9*H))*(.35+1.05*ray); float lang=smoothstep(.52,.86,f3(vec3(d*3.4,r*2.6-t*.9)))*exp(-k*5.);
    vec3 cc=mix(vec3(.95,.16,.03),vec3(1.,.72,.30),clamp(exp(-k*4.2)+.18*ray,0.,1.));
    cc=mix(cc,mix(vec3(.95,.20,.03),vec3(1.,.84,.62),clamp(exp(-k*6.),0.,1.)),E*.75);
    c+=cc*(cor*(.85+.5*H)+lang*(.9+H)); c+=cc*exp(-k*16.)*.9;
    if(r<1.){ // surface : sphère, granulation déformée, taches, assombrissement du bord
      float z=sqrt(1.-r*r); vec3 p=vec3(u,z); float a=t*.10; p.xz=mat2(cos(a),-sin(a),sin(a),cos(a))*p.xz;
      vec3 q=vec3(f4(p*2.6+t*.10),f4(p*2.6+5.2-t*.08),f3(p*2.6+9.1)); float m=f4(p*3.4+q*2.6+t*.06); float g=f3(p*13.+q*3.+t*.25);
      float v=m*.86+g*.30; vec3 s=mix(vec3(.42,.03,.01),vec3(1.,.30,.03),smoothstep(.28,.56,v)); s=mix(s,vec3(1.,.72,.20),smoothstep(.52,.74,v)); s=mix(s,vec3(1.,.96,.80),smoothstep(.70,.90,v+H*.10));
      s*=.55+.75*pow(z,.55); s+=vec3(1.,.42,.10)*pow(1.-z,3.)*1.1; float e=smoothstep(1.,.985,r); c=mix(c,s*(1.+.35*H),e);
    }
    // éclipse : la lune glisse devant
    vec2 mo=u-vec2((1.-E)*2.5,(1.-E)*.9); float mr=length(mo)/.985;
    if(E>.001){ vec3 mc=vec3(.018,.007,.020)+vec3(.05,.022,.030)*f3(vec3(mo*4.,2.)); mc+=vec3(1.,.36,.10)*pow(clamp(mr,0.,1.),18.)*.75*E; c=mix(c,mc,smoothstep(1.,.985,mr)); float di=exp(-length(u-vec2(.70,.70))*9.)*smoothstep(.9,1.,E); c+=vec3(1.,.92,.78)*di*1.5; }
    c=1.-exp(-c*1.35); c=pow(c,vec3(.92)); c+=(h(vec3(gl_FragCoord.xy,T))-.5)*.018; gl_FragColor=vec4(c,1.);
  }`;
  let gl, U, cv, raf = 0, on = false, der = 0, ech = .62, lent = 0, nb = 0, t0 = 0, perdue = false, pertes = 0; const e = { eclipse: 0, chaleur: 0, vE: 0, vH: 0 };
  function init(c) {
    cv = c; gl = c.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' }); if (!gl) return;
    const sh = (ty, s) => { const o = gl.createShader(ty); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
    try {
      const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}')); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(p); gl.useProgram(p);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.bindAttribLocation(p, 0, 'a'); gl.vertexAttribPointer(gl.getAttribLocation(p, 'a'), 2, gl.FLOAT, false, 0, 0);
      U = {}; ['R', 'C', 'T', 'E', 'H', 'Q'].forEach(k => { U[k] = gl.getUniformLocation(p, k); });
    } catch (x) { console.warn('soleil', x); gl = null; }
    t0 = performance.now();
    c.addEventListener('webglcontextlost', () => { if (cv !== c) return; gl = null; perdue = ++pertes < 9; if (on) { stop(); go(); } }); // scène reprise par le téléphone : on la refait
  }
  const stop = () => { on = false; cancelAnimationFrame(raf); };
  function dessine(t) {
    const W = Math.max(2, Math.round(cv.clientWidth * ech)), H = Math.max(2, Math.round(cv.clientHeight * ech)); if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; gl.viewport(0, 0, W, H); }
    e.vE += (e.eclipse - e.vE) * .045; e.vH += (e.chaleur - e.vH) * .07;
    const cad = document.getElementById('phCadre'), y = cad ? 1 - (cad.offsetTop + cad.offsetHeight / 2) / cv.clientHeight : .5;
    gl.uniform2f(U.R, W, H); gl.uniform2f(U.C, .5, y); gl.uniform1f(U.T, (t - t0) / 1000); gl.uniform1f(U.E, e.vE); gl.uniform1f(U.H, e.vH);
    gl.uniform1f(U.Q, cad ? cad.offsetWidth * .69 / Math.min(cv.clientWidth, cv.clientHeight * 1.1) : .5); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  function boucle(t) {
    if (!on) return; raf = requestAnimationFrame(boucle); if (document.hidden || t - der < 31) return;
    const dt = t - der; der = t; nb++; if (nb > 10 && dt < 500) { lent = lent * .92 + dt * .08; if (nb % 45 === 0 && lent > 46 && ech > .26) ech *= .78; }
    dessine(t);
  }
  function go() {
    if (Leger.actif()) return; if (perdue) { perdue = false; init(toileNeuve(cv)); } if (on || !gl) return; // mode léger : image fixe posée par leger.css
    on = true; der = 0; lent = 33; nb = 0; if (matchMedia('(prefers-reduced-motion: reduce)').matches) { on = false; dessine(t0 + 9000); return; } raf = requestAnimationFrame(boucle);
  }
  return { init, etat: e, go, stop };
})();

/* ---------- Particules : étincelles, pièces, ondes, traînées ---------- */
const PhFx = (() => {
  let cv, x, dpr = 1, P = [], raf = 0, W = 0, H = 0, der = 0; const lum = {}, img = {};
  const lueur = c => lum[c] || (lum[c] = (() => { const k = document.createElement('canvas'); k.width = k.height = 64; const g = k.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, '#fff'); r.addColorStop(.18, c); r.addColorStop(1, 'transparent'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return k; })());
  function init(c) { cv = c; x = c.getContext('2d'); img.piece = new Image(); img.piece.src = '/img/phenix/s9.webp'; }
  function taille() { dpr = Math.min(2, devicePixelRatio || 1); W = cv.clientWidth; H = cv.clientHeight; if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); } }
  function go() { if (!raf) { taille(); der = performance.now(); raf = requestAnimationFrame(pas); } }
  function pas(t) {
    const dt = Math.max(0, Math.min(.05, (t - der) / 1000)); der = t; x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, W, H);
    for (let i = P.length - 1; i >= 0; i--) {
      const p = P[i]; if (p.d > 0) { p.d -= dt; continue; } p.a += dt / p.l; if (p.a >= 1) { P[i] = P[P.length - 1]; P.pop(); if (p.fin) p.fin(); continue; }
      const k = p.a;
      if (p.t === 'e') { p.vy += p.g * dt; p.vx *= 1 - p.f * dt; p.vy *= 1 - p.f * dt; p.x += p.vx * dt; p.y += p.vy * dt; const s = p.r * (1 - k * .7); x.globalCompositeOperation = 'lighter'; x.globalAlpha = 1 - k * k; x.drawImage(lueur(p.c), p.x - s, p.y - s, s * 2, s * 2); }
      else if (p.t === 'o') { x.globalCompositeOperation = 'lighter'; x.globalAlpha = (1 - k) * .9; x.strokeStyle = p.c; x.lineWidth = p.r * .16 * (1 - k); x.beginPath(); x.arc(p.x, p.y, p.r * (1 - Math.pow(1 - k, 3)), 0, 6.283); x.stroke(); }
      else if (p.t === 'p') { p.vy += 1100 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.s += p.vs * dt; x.globalCompositeOperation = 'source-over'; x.globalAlpha = k > .8 ? (1 - k) * 5 : 1; const c = Math.cos(p.s); x.save(); x.translate(p.x, p.y); x.rotate(p.q); x.scale(Math.max(.06, Math.abs(c)), 1); if (img.piece.complete) x.drawImage(img.piece, -p.r, -p.r, p.r * 2, p.r * 2); x.restore(); }
      else if (p.t === 'v') { const q = k * k * (3 - 2 * k), m = 1 - q, X = m * m * p.x + 2 * m * q * p.cx + q * q * p.X, Y = m * m * p.y + 2 * m * q * p.cy + q * q * p.Y; x.globalCompositeOperation = 'lighter'; x.globalAlpha = 1; x.drawImage(lueur(p.c), X - p.r, Y - p.r, p.r * 2, p.r * 2); if (Math.random() < .8) P.push({ t: 'e', x: X, y: Y, vx: (Math.random() - .5) * 60, vy: (Math.random() - .5) * 60, g: 40, f: 1, r: p.r * .45, c: p.c, l: .45, a: 0, d: 0 }); }
      else if (p.t === 'x') { // vortex : bras en spirale, disque noir au centre, il s'ouvre, tourne de plus en plus vite puis se referme
        const o = Math.min(1, k * 5) * Math.min(1, (1 - k) * 5), Q = p.r * (o * (2 - o)); p.q += dt * (3 + 7 * k); x.save(); x.translate(p.x, p.y); x.globalCompositeOperation = 'source-over'; x.globalAlpha = .82 * o;
        let g = x.createRadialGradient(0, 0, 0, 0, 0, Q); g.addColorStop(0, '#0a0210'); g.addColorStop(.34, '#1c0520'); g.addColorStop(1, 'transparent'); x.fillStyle = g; x.beginPath(); x.arc(0, 0, Q, 0, 6.283); x.fill(); x.globalCompositeOperation = 'lighter'; x.lineCap = 'butt';
        for (let j = 0; j < 9; j++) { const b = p.q * (j % 2 ? 1 : .72) + j * .698; let X = 0, Y = 0; for (let n = 0; n <= 40; n++) { const u = n / 40, rr = Q * (.13 + .87 * u), an = b + (1 - u) * (1 - u) * 5.2, nx = Math.cos(an) * rr, ny = Math.sin(an) * rr * .96; if (n) { x.globalAlpha = o * (1 - u) * (.35 + .65 * (j % 3) / 2); x.strokeStyle = ['#ff6a18', '#ffc050', '#fff0c8'][j % 3]; x.lineWidth = 1.2 + 7 * (1 - u) * (1 + j % 2) * p.r / 150; x.beginPath(); x.moveTo(X, Y); x.lineTo(nx, ny); x.stroke(); } X = nx; Y = ny; } }
        x.globalAlpha = o; x.strokeStyle = '#fff3d0'; x.lineWidth = 3; x.beginPath(); x.arc(0, 0, Q * .14, 0, 6.283); x.stroke(); x.restore();
        if (!doux() && P.length < 700) for (let j = 0; j < 3; j++) { const an = R(0, 6.283), d = Q * R(.7, 1.05), v = d * 1.9; P.push({ t: 'e', x: p.x + Math.cos(an) * d, y: p.y + Math.sin(an) * d, vx: -Math.cos(an) * v - Math.sin(an) * v * .8, vy: -Math.sin(an) * v + Math.cos(an) * v * .8, g: 0, f: 1.2, r: R(3, 7), c: '#ffb050', l: .5, a: 0, d: 0 }); }
      }
      else if (p.t === 'b') { x.globalCompositeOperation = 'lighter'; x.globalAlpha = Math.sin(k * 3.1416) * p.o; x.save(); x.translate(p.x, p.y); x.rotate(p.q + k * p.vq); for (let j = 0; j < 14; j++) { x.rotate(6.283 / 14); const g = x.createLinearGradient(0, 0, 0, -p.r); g.addColorStop(0, p.c); g.addColorStop(1, 'transparent'); x.fillStyle = g; x.beginPath(); x.moveTo(0, 0); x.lineTo(-p.r * .07, -p.r); x.lineTo(p.r * .07, -p.r); x.fill(); } x.restore(); }
    }
    raf = P.length ? requestAnimationFrame(pas) : 0; if (!raf) x.clearRect(0, 0, W, H);
  }
  const R = (a, b) => a + Math.random() * (b - a);
  const place = el => { taille(); const a = cv.getBoundingClientRect(), b = el.getBoundingClientRect(); return { x: b.left - a.left + b.width / 2, y: b.top - a.top + b.height / 2, r: b.width / 2 }; };
  const add = p => { if (P.length < 900) P.push(Object.assign({ a: 0, d: 0 }, p)); };
  const doux = () => Leger.actif() || matchMedia('(prefers-reduced-motion: reduce)').matches;
  return { init, taille, place,
    gerbe(o, n = 24, c = '#ffb040', v = 260) { if (doux()) return; for (let i = 0; i < n; i++) { const a = R(0, 6.283), s = R(.25, 1) * v; add({ t: 'e', x: o.x, y: o.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - v * .2, g: 320, f: 1.6, r: R(3, 9), c, l: R(.45, 1.1) }); } go(); },
    onde(o, r = 90, c = '#ffd890', l = .6) { add({ t: 'o', x: o.x, y: o.y, r, c, l }); go(); },
    pieces(o, n = 30, v = 620) { if (doux()) return; for (let i = 0; i < n; i++) add({ t: 'p', x: o.x + R(-30, 30), y: o.y, vx: R(-.55, .55) * v, vy: -R(.55, 1.25) * v, r: R(9, 19), s: R(0, 6), vs: R(5, 14), q: R(0, 6), l: R(1.4, 2.3), d: R(0, .5) }); go(); },
    vol(a, b, c = '#ffcf60', l = .55, d = 0) { return new Promise(f => { if (doux()) return f(); add({ t: 'v', x: a.x, y: a.y, X: b.x, Y: b.y, cx: (a.x + b.x) / 2 + R(-90, 90), cy: Math.min(a.y, b.y) - R(30, 110), r: 13, c, l, d, fin: f }); go(); setTimeout(f, (l + d) * 1000 + 400); }); },
    vortex(o, r = 190, l = 3) { add({ t: 'x', x: o.x, y: o.y, r, l, q: 0 }); go(); },
    rayons(o, r = 420, c = 'rgba(255,190,90,.55)', l = 2.4) { if (doux()) return; add({ t: 'b', x: o.x, y: o.y, r, c, l, q: R(0, 6), vq: .7, o: .8 }); go(); },
    pluie(n = 40) { if (doux()) return; for (let i = 0; i < n; i++) add({ t: 'e', x: R(0, W), y: H + R(10, 90), vx: R(-20, 20), vy: -R(140, 420), g: -30, f: .3, r: R(3, 8), c: Math.random() < .5 ? '#ff8a30' : '#ffd070', l: R(1, 2.2), d: R(0, 1) }); go(); } };
})();
