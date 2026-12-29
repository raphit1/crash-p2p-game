'use strict';
/* =====================================================================
   FINAL.JS — le déroulé de la fin d'une partie
   1. Sprint   : les 45 dernières secondes (halo, minuterie, battement de cœur, compte à rebours)
   2. Podium   : la cérémonie (marbre et laiton rendus dans Blender, projecteurs, trophées, confettis)
   3. Bilan    : le récap de la soirée, en cartes que l'on fait défiler
   4. Partage  : l'image 1080×1920 à envoyer aux amis
   L'écran de résultats lui-même est rempli par app.js (événement game-session-ended).
   window.finPodium : promesse tenue quand le podium est refermé (epice.js l'attend avant sa roue).
   ===================================================================== */
const Fin = (() => {
  const H = document.documentElement, IMG = '/img/final/';
  const calme = () => H.classList.contains('leger') || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const son = (n, o) => { if (typeof Sons !== 'undefined') return Sons.joue(n, o); };
  const n0 = n => Math.round(n).toLocaleString('fr-FR'), signe = n => (n >= 0 ? '+' : '−') + n0(Math.abs(n));
  const jet = n => n0(n) + (Math.abs(Math.round(n)) > 1 ? ' jetons' : ' jeton');
  const memeNom = (a, b) => String(a || '').toLowerCase() === String(b || '').toLowerCase(), moi = n => memeNom(n, S.myName);
  const nomJeu = id => { const j = CATALOGUE.find(x => x.id === id); return j ? j.titre : 'un jeu'; };
  const boite = (cls, html) => { const d = document.createElement('div'); d.className = cls; d.innerHTML = html || ''; return d; };
  const trait = d => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const IC = { fleche: trait('<path d="M5 12h14M13 6l6 6-6 6"/>'), retour: trait('<path d="M19 12H5M11 6l-6 6 6 6"/>'), croix: trait('<path d="M6 6l12 12M18 6L6 18"/>'), partage: trait('<path d="M12 15V4M8 7.500L12 3.500l4 4M6 11.500H5v9h14v-9h-1"/>'), bas: trait('<path d="M12 4v11M8 11.500l4 4 4-4M5 20h14"/>') };

  // ---------- petit moteur WebGL (un triangle plein écran ou des sommets à soi) ----------
  function programme(cv, vert, frag, noms, opts) {
    let gl = null; try { gl = cv.getContext('webgl', Object.assign({ alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'low-power' }, opts)); } catch (e) {} if (!gl) return null;
    const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, vert], [gl.FRAGMENT_SHADER, frag]]) { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) { console.warn('final', gl.getShaderInfoLog(o)); return null; } gl.attachShader(p, o); }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return null; gl.useProgram(p); const u = {}; noms.forEach(n => { u[n] = gl.getUniformLocation(p, n); });
    return { gl, p, u, fin() { const x = gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); } };
  }
  const PLEIN = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
  const plein = g => { const gl = g.gl; gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); const k = gl.getAttribLocation(g.p, 'a'); gl.enableVertexAttribArray(k); gl.vertexAttribPointer(k, 2, gl.FLOAT, false, 0, 0); return g; };
  const BRUIT = 'float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}float fb(vec2 p){float s=0.,a=.5;for(int i=0;i<3;i++){s+=a*n(p);p=p*2.03+vec2(17.,9.);a*=.5;}return s;}';

  /* =================================================================== 1. SPRINT FINAL */
  const Sprint = (() => {
    const DUREE = 45; let el = null, audio = null, on = false, reste = 0, g = null, raf = 0, phase = 0, der = 0, vu = '';
    // lumière qui court le long du bord de l'écran, comme du métal chauffé : le centre reste intact
    const HALO = `precision mediump float;uniform vec2 R;uniform float T,U,B;${BRUIT}
      void main(){vec2 p=gl_FragCoord.xy,q=abs(p-R*.5)-R*.5+vec2(13.);float d=max(0.,-(length(max(q,0.))+min(max(q.x,q.y),0.)-13.));
      float m=fb(p*.022+vec2(T*.12,-T*.34))*.75+fb(p*.055+vec2(-T*.2,-T*.7))*.35,w=mix(5.,12.5,U)*(.5+m*1.15)*(1.+.24*B);
      float i=exp(-d/w)*mix(.5,.86,U)*(.6+.5*B*mix(.6,1.,U)),c=exp(-d/(w*.2))*(.2+.6*m);
      vec3 or=vec3(1.,.66,.24),br=vec3(1.,.2,.07),k=mix(or,br,smoothstep(.15,.95,U));vec3 col=k*i+mix(vec3(1.,.86,.55),vec3(1.,.62,.36),U)*c*.55;
      gl_FragColor=vec4(col,clamp(i*.8,0.,.85));}`;
    function image(t) {
      raf = requestAnimationFrame(image); if (document.hidden || t - der < 31) return; const dt = Math.min(.1, (t - der) / 1000); der = t;
      const u = 1 - Math.max(0, reste) / DUREE; phase += dt * (1 + .42 * u * u) * 1.053; const f = phase % 1, bat = Math.exp(-Math.pow((f - .06) / .07, 2)) + .7 * Math.exp(-Math.pow((f - .3) / .08, 2));
      const cv = g.gl.canvas, W = Math.max(2, Math.round(innerWidth / 3)), Hh = Math.max(2, Math.round(innerHeight / 3)); if (cv.width !== W || cv.height !== Hh) { cv.width = W; cv.height = Hh; g.gl.viewport(0, 0, W, Hh); }
      g.gl.uniform2f(g.u.R, W, Hh); g.gl.uniform1f(g.u.T, t / 1000 % 900); g.gl.uniform1f(g.u.U, u); g.gl.uniform1f(g.u.B, bat); g.gl.drawArrays(g.gl.TRIANGLES, 0, 3);
    }
    // qui est devant, et de combien ? (même règle que le classement : gain en % de la mise de départ)
    function rang() {
      const r = Jeux.room(); if (!r) return ''; const f = p => p.balance + (p.enJeu || 0), k = p => f(p) / (p.initialBalance || 1000), l = [...r.players].sort((a, b) => k(b) - k(a)), i = l.findIndex(p => p.id === socket.id); if (i < 0) return '';
      const m = l[i]; if (l.length < 2) return `Tu es à <b>${fmtPctG((k(m) - 1) * 100)}</b>`;
      const ecart = (a, b) => Math.max(1, Math.ceil(Math.abs(k(a) - k(b)) * (m.initialBalance || 1000)));
      if (!i) return Math.abs(k(m) - k(l[1])) < 1e-9 ? `À égalité avec <b>${nm(l[1].name)}</b>` : `Tu es en tête, <b>${jet(ecart(m, l[1]))}</b> devant ${nm(l[1].name)}`;
      return Math.abs(k(m) - k(l[i - 1])) < 1e-9 ? `À égalité avec <b>${nm(l[i - 1].name)}</b>` : `Tu es ${i + 1}<sup>e</sup>, à <b>${jet(ecart(m, l[i - 1]))}</b> de ${nm(l[i - 1].name)}`;
    }
    function ouvre(t) {
      on = true; vu = S.code; if (!el) { el = boite('fs', '<canvas class="fs-halo"></canvas><div class="fs-anneau"></div><div class="fs-annonce" role="status"><strong></strong><span></span></div><div class="fs-chiffre" aria-hidden="true"></div>'); document.body.appendChild(el); }
      H.classList.add('sprint'); el.classList.add('on');
      const a = el.querySelector('.fs-annonce'); a.firstChild.textContent = t >= 40 ? `Dernières ${t} secondes` : `Plus que ${t} secondes`; a.lastChild.innerHTML = rang(); a.classList.remove('vu'); void a.offsetWidth; a.classList.add('vu'); setTimeout(() => a.classList.remove('vu'), 4300);
      if (typeof Sons !== 'undefined') audio = Sons.sprint(t);
      if (!calme()) { if (!g) { const cv = el.querySelector('canvas'); g = programme(cv, PLEIN, HALO, ['R', 'T', 'U', 'B']); if (g) plein(g); } if (g) { el.classList.add('gl'); der = performance.now(); raf = requestAnimationFrame(image); } }
      Podium.precharge();
    }
    function ferme() { if (!on) return; on = false; cancelAnimationFrame(raf); H.classList.remove('sprint', 'sprint-10'); el.classList.remove('on', 'gl'); el.querySelector('.fs-chiffre').textContent = ''; if (audio) audio.stop(500); audio = null; }
    function tic(t) {
      if (S.phase === 'ended' || t > DUREE || t <= 0) { if (t === 0 && on) { chiffre(0); son('cloche_fin', { v: .8 }); } return ferme(); } // la boucle « coeur » bat toutes les 0,95 s
      reste = t; if (!on) ouvre(t); H.style.setProperty('--sprint', (1 - t / DUREE).toFixed(3)); H.classList.toggle('sprint-10', t <= 10); if (t <= 10) chiffre(t);
    }
    function chiffre(t) {
      const c = el.querySelector('.fs-chiffre'); c.textContent = t; if (t) son('compte_rebours', { v: .5 + (10 - t) * .05, variante: 0 });
      if (!calme()) c.animate([{ opacity: 0, transform: 'scale(1.55)', filter: 'blur(6px)', easing: 'cubic-bezier(.2,.9,.3,1)' }, { opacity: 1, transform: 'none', filter: 'none', offset: .22 }, { opacity: 1, transform: 'none', offset: .55, easing: 'ease-in' }, { opacity: 0, transform: 'scale(.86)' }], { duration: 960 });
    }
    socket.on('timer-update', d => tic(d.timeRemaining));
    return { tic, ferme, actif: () => on, rang };
  })();

  /* =================================================================== 2. PODIUM */
  const Podium = (() => {
    // position des marches dans l'image du décor, en % (calculée par le script Blender)
    const GEO = { 1: { x: 50, l: 17.76, h: 33.67 }, 2: { x: 31.95, l: 17.53, h: 45.51 }, 3: { x: 68.05, l: 17.52, h: 53.45 } }, SOL = 79, LARGE = 53.63;
    const METAL = { 1: 'or', 2: 'argent', 3: 'bronze' }, RANG = { 1: 'Première place', 2: 'Deuxième place', 3: 'Troisième place' };
    let el = null, images = null, actif = null;
    const precharge = () => images = images || Promise.race([Promise.all(['base' + (H.classList.contains('spicy') ? '-rouge' : ''), 'l1', 'l2', 'l3', 'or', 'argent', 'bronze'].map(n => { const i = new Image(); i.src = IMG + n + '.webp'; return i.decode().catch(() => {}); })), new Promise(r => setTimeout(r, 4000))]);

    // projecteurs : faisceaux dans la fumée, et poussières qui passent dans la lumière (A = lampe x,y → cible x,y en pixels ; L = demi-largeur à l'arrivée)
    const FAISCEAUX = `precision highp float;uniform vec2 R;uniform float T,L,K;uniform vec3 I;uniform vec4 A[3];${BRUIT}
      float f(vec2 p,vec4 a,float w){vec2 d=a.zw-a.xy;float g=length(d);d/=g;vec2 q=p-a.xy;float s=dot(q,d)/g,e=abs(q.x*d.y-q.y*d.x)/mix(w*.13,w,max(s,0.));
        return smoothstep(-.02,.02,s)*smoothstep(1.15,.35,e)*(.5+.5*exp(-e*e*3.5))/(.3+s*1.15)*smoothstep(1.12,.8,s);}
      void main(){vec2 p=vec2(gl_FragCoord.x,R.y-gl_FragCoord.y),q=p/K*2.6;float m=.3+1.05*fb(q+vec2(T*.06,T*.035)+.8*fb(q*1.6-vec2(T*.05,0.)));
        vec3 b=vec3(f(p,A[0],L*1.12),f(p,A[1],L),f(p,A[2],L))*I;float s=b.x+b.y+b.z;
        vec2 c=p/K*46.+vec2(sin(T*.21)*1.4,T*.55),j=floor(c);float r=h(j),po=smoothstep(.16,.0,length(fract(c)-.5-.3*vec2(sin(r*40.+T),cos(r*70.+T*.8))))*step(.86,r)*(.5+.5*sin(T*2.+r*60.));
        gl_FragColor=vec4(vec3(1.,.82,.56)*s*m*.36+vec3(1.,.88,.68)*po*s*.8,0.);}`;
    // confettis de métal : chaque feuille tourne et accroche la lumière ; toute la trajectoire est calculée par la carte graphique
    const CONF_V = `attribute vec2 c;attribute vec4 a,b;uniform vec2 R;uniform float T,D;uniform vec4 P;varying vec3 N,E;varying vec2 U;varying float Z,Q,F;
      mat3 rot(vec3 k,float g){float s=sin(g),c=cos(g),o=1.-c;return mat3(o*k.x*k.x+c,o*k.x*k.y+k.z*s,o*k.z*k.x-k.y*s,o*k.x*k.y-k.z*s,o*k.y*k.y+c,o*k.y*k.z+k.x*s,o*k.z*k.x+k.y*s,o*k.y*k.z-k.x*s,o*k.z*k.z+c);}
      void main(){float can=step(a.x,.56),d=can*a.y*.22+(1.-can)*(.35+a.y*4.6),t=T-d;Z=mix(.62,2.5,pow(b.w,5.));Q=b.z;float vt=mix(82.,150.,b.x)*mix(1.,1.5,Z-.6),k=2.1,o=(1.-exp(-k*t))/k,cote=a.z<.5?-1.:1.;
        vec2 p=can>.5?vec2(P.x+cote*P.z*.62,P.y):vec2(R.x*(a.z*1.25-.12),-30.);float an=mix(-.12,.72,a.w)*-cote,v=mix(820.,1750.,b.y)*P.w;
        if(can>.5)p+=vec2(sin(an)*v*o,-cos(an)*v*o+vt*(t-o));else p.y+=vt*t;
        p.x+=sin(t*mix(1.3,2.6,b.x)+a.w*20.)*20.*Z*min(1.,t);
        vec3 ax=normalize(vec3(b.x-.5,b.y-.5,(a.w-.5)*.7)+.01);mat3 M=rot(ax,a.w*30.+t*mix(3.,8.5,b.y));vec2 g=c*vec2(mix(3.4,5.2,b.x),mix(5.5,8.5,b.y))*Z;vec3 w=M*vec3(g,0.);
        N=M*vec3(0,0,1);E=M*vec3(1,0,0);U=c;F=t<0.?0.:1.;vec2 s=(p+w.xy)/R*2.-1.;gl_Position=t<0.?vec4(3.,3.,0.,1.):vec4(s.x,-s.y,0.,1.);}`;
    const CONF_F = `precision mediump float;varying vec3 N,E;varying vec2 U;varying float Z,Q,F;uniform float S,G;
      void main(){vec3 n=normalize(N+E*U.x*.6);if(n.z<0.)n=-n;vec3 r=reflect(vec3(0,0,-1),n);
        float l=pow(max(0.,dot(r,normalize(vec3(-.25,.85,.45)))),14.)*2.6+pow(max(0.,dot(r,normalize(vec3(.75,.35,.5)))),9.)*1.1+smoothstep(-.2,.9,r.y)*.42+.1+pow(1.-n.z,3.)*.35;
        vec3 b=Q<.46?vec3(1.,.69,.25):Q<.66?vec3(1.,.86,.62):Q<.82?vec3(.86,.89,.95):Q<.92?vec3(1.,.5,.3):mix(vec3(.08,.62,.42),vec3(.85,.07,.12),S);
        float f=Z>1.5?.75:.16,m=smoothstep(1.,1.-f,abs(U.x))*smoothstep(1.,1.-f,abs(U.y))*G*(Z>1.5?.85:1.);gl_FragColor=vec4(b*l+max(0.,l-1.5)*.5,1.)*m;}`;

    const reste = p => p.performance * 100;
    async function joue(d, court) {
      if (actif) return actif.fin; let fini; const fin = new Promise(r => { fini = r; }), lb = d.leaderboard, n = lb.length, seul = n < 2, gagne = lb[0];
      const egal = !seul && lb.every(p => p.netCents === gagne.netCents && p.finalBalance === gagne.finalBalance), perdu = seul && gagne.performance < 0, statique = calme();
      const marches = lb.slice(0, 3).map((p, i) => ({ p, k: i + 1 })), av = p => typeof avHTML === 'function' ? avHTML(p.name, p.cos, 200).replace('--s:200px', '--s:var(--av)') : '';
      el = boite('fin po' + (court ? ' court' : '') + (statique ? ' fixe' : ''), `<div class="po-cam"><div class="po-decor"><img class="po-base" src="${IMG}base${H.classList.contains('spicy') ? '-rouge' : ''}.webp" alt=""><img class="po-l l3" src="${IMG}l3.webp" alt=""><img class="po-l l2" src="${IMG}l2.webp" alt=""><img class="po-l l1" src="${IMG}l1.webp" alt=""></div>
          <canvas class="po-fais"></canvas>
          <div class="po-marches">${marches.map(({ p, k }) => `<div class="po-m m${k}" style="left:${GEO[k].x - GEO[k].l / 2}%;width:${GEO[k].l}%;top:${GEO[k].h}%;height:${SOL - GEO[k].h}%">
            <div class="po-perso">${k === 1 && perdu ? '' : `<div class="po-tro t-${METAL[k]}">${k === 1 && !statique ? '<canvas width="280" height="280"></canvas>' : `<img src="${IMG}${METAL[k]}.webp" alt="">`}</div>`}<div class="po-av">${av(p)}</div></div>
            <div class="po-nom"><b>${esc(p.name)}</b><span class="${p.performance >= 0 ? 'p' : 'm'}">${fmtPctG(reste(p))}</span></div></div>`).join('')}</div></div>
        <canvas class="po-conf"></canvas><div class="po-titre" aria-live="polite"></div>
        ${n > 3 ? `<div class="po-suite">${lb.slice(3).map((p, i) => `<span>${typeof avHTML === 'function' ? avHTML(p.name, p.cos, 34) : ''}<i>${i + 4}<sup>e</sup></i><b>${esc(p.name)}</b></span>`).join('')}</div>` : ''}
        <div class="po-bas"><button class="cz-btn cz-btn--gold cz-btn--xl" data-a="bilan">Voir le récap</button><button class="cz-btn cz-btn--ghost cz-btn--xl" data-a="fin">Résultats</button></div>
        <button class="po-passe" data-a="fin">Passer</button>`);
      el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Podium'); document.body.appendChild(el); H.classList.add('ceremonie');
      const $e = q => el.querySelector(q); let vite = false, clos = false, minuteurs = [];
      const pause = ms => new Promise(r => { if (vite || clos) return r(); const f = () => { clearTimeout(t); minuteurs = minuteurs.filter(x => x !== f); r(); }, t = setTimeout(f, ms); minuteurs.push(f); });
      function accelere() { if (vite) return; vite = true; [...minuteurs].forEach(f => f()); requestAnimationFrame(() => el.getAnimations({ subtree: true }).forEach(a => { try { if (a.effect.getComputedTiming().iterations !== Infinity) a.finish(); } catch (e) {} })); }
      function ferme(suite) { if (clos) return; clos = true; [...minuteurs].forEach(f => f()); el.classList.add('part'); const e = el, s = scene; actif = null; setTimeout(() => { s.stop(); e.remove(); if (!document.querySelector('.fin')) H.classList.remove('ceremonie'); }, 480); fini(suite); }
      el.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b) return ferme(b.dataset.a); court ? ferme('fin') : accelere(); });
      actif = { fin, ferme, accelere, get el() { return el; } };

      // ---------- place des choses selon l'écran ----------
      const G = {};
      function mesure() {
        const W = innerWidth, V = innerHeight, bas = court ? 90 : n > 3 ? 176 : 136, titreH = 122 + Math.min(60, Math.max(34, W * .105)) * 1.1, P = Math.max(210, Math.min(W * .94, (V - titreH - bas) / 1.29, 640)), w = P / LARGE * 100, sol = V - bas;
        el.style.setProperty('--w', w + 'px'); el.style.setProperty('--haut', sol - w * .75 * SOL / 100 + 'px'); el.style.setProperty('--av', Math.round(P * .235) + 'px'); el.style.setProperty('--sol', sol + 'px'); el.style.setProperty('--p', P + 'px');
        Object.assign(G, { W, V, P, w, x0: W / 2 - w / 2, y0: sol - w * .75 * SOL / 100, sol });
      }
      mesure(); addEventListener('resize', mesure);

      // ---------- lumière et confettis ----------
      const lum = [0, 0, 0], but = [0, 0, 0]; let feu = 0;
      const scene = (() => {
        const cf = $e('.po-fais'), cc = $e('.po-conf'), ct = $e('.po-tro canvas'), F = statique ? null : programme(cf, PLEIN, FAISCEAUX, ['R', 'T', 'L', 'K', 'I', 'A[0]']), C = statique ? null : programme(cc, CONF_V, CONF_F, ['R', 'T', 'D', 'P', 'S', 'G'], { antialias: true }); let raf = 0, der = 0, t0 = performance.now(); const N = innerWidth < 700 ? 190 : 300;
        if (F) plein(F); else cf.remove();
        if (C) { const gl = C.gl, r = Math.random, v = []; for (let i = 0; i < N; i++) { const s = Array.from({ length: 8 }, r); for (const q of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) v.push(...q, ...s); }
          gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW); [['c', 2, 0], ['a', 4, 8], ['b', 4, 24]].forEach(([k, q, o]) => { const l = gl.getAttribLocation(C.p, k); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, q, gl.FLOAT, false, 40, o); }); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); } else cc.remove();
        const sprite = new Image(); sprite.src = IMG + 'or-tour.webp'; const cx = ct && ct.getContext('2d'); let vuTr = -1;
        const taille = (cv, gl, k) => { const w = Math.round(G.W * k), hh = Math.round(G.V * k); if (cv.width !== w || cv.height !== hh) { cv.width = w; cv.height = hh; gl.viewport(0, 0, w, hh); } };
        function image(t) {
          raf = requestAnimationFrame(image); if (document.hidden) return; const dt = Math.min(.1, (t - der) / 1000 || .016); der = t;
          for (let i = 0; i < 3; i++) lum[i] += (but[i] - lum[i]) * Math.min(1, dt * (but[i] > lum[i] ? 9 : 4));
          if (F) { const k = .5, g = F.gl; taille(cf, g, k); g.uniform2f(F.u.R, cf.width, cf.height); g.uniform1f(F.u.T, (t - t0) / 1000); g.uniform1f(F.u.L, G.P * .19 * k); g.uniform1f(F.u.K, G.P * k); g.uniform3f(F.u.I, lum[0] * 1.15, lum[1], lum[2]);
            const c = [1, 2, 3].flatMap(j => { const x = G.x0 + G.w * GEO[j].x / 100, y = G.y0 + G.w * .75 * GEO[j].h / 100; return [(G.W / 2 + (x - G.W / 2) * 2.3) * k, -G.P * .1 * k, x * k, (y + G.P * .1) * k]; }); g.uniform4fv(F.u['A[0]'], c); g.drawArrays(g.TRIANGLES, 0, 3); }
          if (C && feu) { const k = Math.min(2, devicePixelRatio || 1), g = C.gl, T = (t - feu) / 1000; taille(cc, g, k); g.uniform2f(C.u.R, G.W, G.V); g.uniform1f(C.u.T, T); g.uniform4f(C.u.P, G.W / 2, G.sol, G.P, Math.min(1.25, G.P / 420)); g.uniform1f(C.u.S, H.classList.contains('spicy') ? 1 : 0); g.uniform1f(C.u.G, Math.max(0, Math.min(1, 11 - T))); g.clear(g.COLOR_BUFFER_BIT); if (T < 11) g.drawArrays(g.TRIANGLES, 0, N * 6); }
          if (cx && sprite.complete && sprite.naturalWidth) { // trophée d'or qui tourne : 24 vues, fondues l'une dans l'autre
            const q = ((t - t0) / 230) % 24, i = Math.floor(q), f = Math.round((q - i) * 8) / 8; if (i + f !== vuTr) { vuTr = i + f; const s = sprite.naturalWidth / 6, vue = (j, a) => { cx.globalAlpha = a; cx.drawImage(sprite, j % 6 * s, Math.floor(j / 6) * s, s, s, 0, 0, 280, 280); }; cx.globalCompositeOperation = 'copy'; vue(i, 1 - f); cx.globalCompositeOperation = 'lighter'; if (f) vue((i + 1) % 24, f); } }
        }
        if (!statique) raf = requestAnimationFrame(image);
        return { stop() { cancelAnimationFrame(raf); removeEventListener('resize', mesure); [F, C].forEach(x => x && x.fin()); } };
      })();
      const allume = (k, v = 1) => { but[k - 1] = v; const i = $e('.po-l.l' + k); if (i) i.style.opacity = v; };
      const titre = (petit, grand, bas = '', cls = '') => { const t = $e('.po-titre'); t.className = 'po-titre ' + cls; t.innerHTML = `<small>${petit}</small><strong>${grand}</strong>${bas ? `<span>${bas}</span>` : ''}`; void t.offsetWidth; t.classList.add('on'); };
      const anime = (q, k, o) => { const e = $e(q); if (!e || vite || clos || statique) return null; return e.animate(k, Object.assign({ fill: 'backwards' }, o)); };
      // l'avatar part du sol, saute et se pose sur sa marche
      async function monte(k) {
        const h = G.w * .75 * (SOL - GEO[k].h) / 100, m = $e('.m' + k); if (!m) return; m.classList.add('la'); allume(k); son('marche_podium', { v: .8, demi: (3 - k) * 2 });
        anime(`.m${k} .po-av`, [{ transform: `translateY(${h * .82}px) scale(.72)`, opacity: 0, filter: 'brightness(.15)' }, { transform: `translateY(${h * .6}px) scale(.8)`, opacity: 1, filter: 'brightness(.4)', offset: .22, easing: 'cubic-bezier(.3,.1,.3,1)' }, { transform: 'translateY(-22%) scale(1.02)', filter: 'brightness(1.15)', offset: .7, easing: 'cubic-bezier(.6,0,.9,.6)' }, { transform: 'translateY(0) scale(1.05,.93)', offset: .86, easing: 'ease-out' }, { transform: 'none' }], { duration: 900 });
        anime(`.m${k} .po-nom`, [{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 500, delay: 620, easing: 'cubic-bezier(.2,.8,.2,1)' });
        anime(`.m${k} .po-tro`, [{ opacity: 0, transform: 'translateY(-120%) scale(.8)' }, { opacity: 1, transform: 'none' }], { duration: k === 1 ? 1300 : 800, delay: k === 1 ? 650 : 480, easing: 'cubic-bezier(.16,.9,.24,1)' });
        await pause(court ? 420 : 620); if (!clos && !vite) son('jeton_pose', { v: .9, vitesse: .7 });
      }
      (async () => {
        if (typeof Sons !== 'undefined') { Sons.charge('podium', 'fete'); Sons.musique(null); }
        await precharge(); if (clos) return; el.classList.add('pret'); await pause(court ? 350 : 900);
        if (n > 3) { el.classList.add('suite'); if (!court) { titre('Ils ont tout donné', 'Hors du podium'); await pause(1500); } }
        for (const k of [3, 2]) if (marches[k - 1]) { titre(RANG[k], nm(lb[k - 1].name)); await monte(k); await pause(court ? 330 : 1050); }
        if (!seul && !court && !clos) { [2, 3].forEach(k => marches[k - 1] && allume(k, .3)); titre('Et la première place', 'revient à…', '', 'attente'); son('roulement_tambour', { v: .8 }); await pause(1750); }
        if (clos) return; [2, 3].forEach(k => marches[k - 1] && allume(k, .8));
        if (egal) titre('Personne ne se détache', 'Égalité parfaite', '', 'or'); else if (seul) titre(perdu ? 'Cette fois' : 'Belle soirée', perdu ? 'La maison gagne' : nm(gagne.name), fmtPctG(reste(gagne)), 'or'); else titre(moi(gagne.name) ? 'Tu remportes la partie' : 'Victoire de', nm(gagne.name), d.publique ? fmtPctG(reste(gagne)) : `${gagne.net >= 0 ? '+' : ''}${eur(gagne.net)}`, 'or');
        if (!perdu && !egal && gagne.ef && gagne.ef !== 'pieces' && !statique && Skins) Skins.effets().then(E => { const a = $e('.po-m.m1 .po-av'); if (a && !clos) E.joue(gagne.ef, a, 1.6); }).catch(() => {}); // l'effet de gain du vainqueur
        if (!perdu) { son('fanfare', { v: .95 }); son('applaudissements', { v: .55, delai: 1.4 }); }
        const f = monte(1); if (!perdu && !statique) { await pause(500); if (!clos) { feu = performance.now(); if (vite) feu -= 900; } } await f; if (clos) return; $e('.po-cam').classList.add('sacre');
        await pause(court ? 1900 : 1500); if (clos) return; if (court) return ferme('fin'); el.classList.add('choix');
      })();
      return fin;
    }
    return { precharge, joue, get actif() { return actif; } };
  })();

  /* =================================================================== 3. BILAN DE LA SOIRÉE */
  // une couleur par joueur, la même partout (courbes, partage du pot) ; ordre vérifié pour les daltoniens
  const TEINTES = ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef', '#eb6263'];
  const teinte = (d, nom) => { const i = d.charts.players.findIndex(p => p.name === nom); return i < 0 || i > 7 ? '#8d8a84' : TEINTES[i]; };
  const avatar = (d, nom, t) => { const p = d.leaderboard.find(x => x.name === nom); return typeof avHTML === 'function' ? avHTML(nom, p && p.cos, t) : ''; };
  // image d'un jeu : celle de sa tuile dans le menu (elle suit donc toutes les refontes)
  const vignette = id => { const j = CATALOGUE.find(x => x.id === id), t = j && [...document.querySelectorAll('.app-tile')].find(e => e.dataset.nom === j.nom || (e.getAttribute('onclick') || '').includes(`'${j.nom}'`)), i = t && t.querySelector('.app-icon'); return i ? i.innerHTML : `<img src="${IMG}bilan-debut.webp" alt="">`; };
  const duree = s => s < 90 ? s + ' s' : Math.round(s / 60) + ' min';
  const xM = m => '×' + (m >= 100 ? n0(m) : m.toLocaleString('fr-FR', { minimumFractionDigits: 0, maximumFractionDigits: 2 }));

  // courbes de fortune (en % de la mise de départ), prêtes à dessiner en SVG ou sur un canevas
  function courbes(d, W, HH, marge) { // tout le monde part de sa mise (0 %)
    const now = d.charts.t, t00 = (d.bilan && d.bilan.debut) || 0, L = d.charts.players.map(p => { const pts = chSeries(p, now); if (t00 && pts[0][0] > t00 && pts[0][1]) pts.unshift([t00, 0]); return { nom: p.name, c: teinte(d, p.name), pts }; }); let t0 = Infinity, t1 = now, a = 0, b = 0;
    L.forEach(l => l.pts.forEach(([t, y]) => { t0 = Math.min(t0, t); a = Math.min(a, y); b = Math.max(b, y); })); if (!(t1 > t0)) t0 = t1 - 1000;
    const log = Math.max(-a, b) > 3000, f = y => log ? Math.sign(y) * Math.log10(1 + Math.abs(y)) : y; let lo = f(a), hi = f(b); if (hi - lo < 1e-6) { hi += 10; lo -= 10; } const e = (hi - lo) * .06; lo -= e; hi += e;
    const X = t => marge.g + (t - t0) / (t1 - t0) * (W - marge.g - marge.d), Y = y => marge.h + (1 - (f(y) - lo) / (hi - lo)) * (HH - marge.h - marge.b);
    L.forEach(l => { l.xy = l.pts.map(([t, y]) => [X(t), Y(y)]); l.fin = l.pts[l.pts.length - 1][1]; });
    // étiquettes de droite : on les écarte pour qu'elles ne se touchent pas
    const E = L.map(l => ({ l, y: l.xy[l.xy.length - 1][1] })).sort((p, q) => p.y - q.y), pas = marge.pas || 30; for (let i = 1; i < E.length; i++) E[i].y = Math.max(E[i].y, E[i - 1].y + pas); const trop = E.length ? E[E.length - 1].y - (HH - marge.b) : 0; if (trop > 0) { E[E.length - 1].y -= trop; for (let i = E.length - 2; i >= 0; i--) E[i].y = Math.min(E[i].y, E[i + 1].y - pas); } E.forEach(q => { q.l.ey = q.y; });
    return { L, X, Y, zero: Y(0), log, a, b };
  }
  const chemin = p => p.map((q, i) => (i ? 'L' : 'M') + q[0].toFixed(1) + ' ' + q[1].toFixed(1)).join('');
  function courbeSvg(d) {
    const W = 360, HH = 400, m = { g: 6, d: 66, h: 14, b: 16, pas: 32 }, c = courbes(d, W, HH, m), ligne = c.L.slice().sort((a, b) => a.fin - b.fin);
    return `<svg class="bi-courbe" viewBox="0 0 ${W} ${HH}" role="img" aria-label="Courbe des fortunes"><defs>${c.L.map((l, i) => `<linearGradient id="bc${i}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${l.c}" stop-opacity=".34"/><stop offset="1" stop-color="${l.c}" stop-opacity="0"/></linearGradient>`).join('')}</defs>
      <line x1="${m.g}" x2="${W - m.d}" y1="${c.zero.toFixed(1)}" y2="${c.zero.toFixed(1)}" class="zero"/>
      ${ligne.map(l => { const i = c.L.indexOf(l), z = l.xy[l.xy.length - 1]; return (c.L.length < 2 ? `<path class="aire" d="${chemin(l.xy)}L${z[0].toFixed(1)} ${c.zero.toFixed(1)}L${l.xy[0][0].toFixed(1)} ${c.zero.toFixed(1)}Z" fill="url(#bc${i})"/>` : '') + `<path class="tr" pathLength="1" d="${chemin(l.xy)}" stroke="${l.c}"/><circle class="bout" cx="${z[0].toFixed(1)}" cy="${z[1].toFixed(1)}" r="4.5" fill="${l.c}"/>`; }).join('')}
      <text x="${W - m.d - 6}" y="${(c.zero - 6).toFixed(1)}" text-anchor="end" class="gr">mise de départ</text>
      ${c.L.map(l => `<g class="et"><text x="${W - m.d + 10}" y="${(l.ey + 1).toFixed(1)}">${esc(l.nom.length > 8 ? l.nom.slice(0, 7) + '…' : l.nom)}</text><text x="${W - m.d + 10}" y="${(l.ey + 14).toFixed(1)}" class="v">${fmtPctG(Math.round(l.fin))}</text></g>`).join('')}</svg>${c.log ? '<p class="bi-note">Échelle resserrée : les écarts sont énormes.</p>' : ''}`;
  }

  const Bilan = (() => {
    let el = null;
    const phrase = (n, toi, lui) => moi(n) ? toi : lui;
    // toutes les cartes possibles ; celles qui n'ont pas de quoi parler sont sautées
    function cartes(d) {
      const b = d.bilan || { joueurs: [] }, J = b.joueurs, C = [], max = (f, g) => J.filter(f).sort((x, y) => g(y) - g(x))[0], tot = J.reduce((a, j) => a + j.n, 0), mise = J.reduce((a, j) => a + j.mise, 0), seul = J.length < 2;
      const carte = (id, img, sur, qui, nombre, unite, texte, extra = '') => C.push({ id, html: `<div class="bi-obj"><img src="${IMG}${img}.webp" alt="" loading="lazy"></div><div class="bi-txt"><small>${sur}</small>${qui ? `<div class="bi-qui">${avatar(d, qui, 44)}<strong>${nm(qui)}</strong></div>` : ''}<div class="bi-num" data-n="${nombre}">${nombre}${unite ? `<i>${unite}</i>` : ''}</div><p>${texte}</p>${extra}</div>` });
      const jour = new Date(d.finie || Date.now()).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
      C.push({ id: 'debut', html: `<div class="bi-obj"><img src="${IMG}bilan-debut.webp" alt=""></div><div class="bi-txt"><small>${esc(jour)}</small><h2>${seul ? 'Ta partie' : 'La soirée'} en ${tot > 1 ? n0(tot) + ' paris' : 'bref'}</h2><div class="bi-qui table">${d.leaderboard.slice(0, 6).map(p => avatar(d, p.name, 46)).join('')}</div><p>${b.duree ? duree(b.duree) + ' de jeu, ' : ''}${mise ? jet(mise) + ' misés' : 'aucune mise'}${seul ? '' : `, ${eur(d.pot)} dans le pot`}.</p><p class="bi-aide">Fais défiler</p></div>` });
      const g = max(j => j.gain, j => j.gain.net); if (g) carte('gain', 'bilan-gain', seul ? 'Ton plus gros gain' : 'Le plus gros gain', seul ? '' : g.nom, '+' + n0(g.gain.net), 'jetons', `${nomJeu(g.gain.jeu)}${g.gain.mult > 1 ? `, <b>${xM(g.gain.mult)}</b>` : ''}, avec une mise de ${jet(g.gain.mise)}.`);
      const m = max(j => j.mult, j => j.mult.mult); if (m && (!g || m.nom !== g.nom || m.mult.mult !== g.gain.mult)) carte('mult', 'bilan-mult', 'Le plus gros multiplicateur', seul ? '' : m.nom, xM(m.mult.mult), '', `${nomJeu(m.mult.jeu)}. ${jet(m.mult.mise)} de mise, ${jet(m.mult.gain)} à l'arrivée.`);
      const p = max(j => j.perte, j => -j.perte.net); if (p) carte('perte', 'bilan-perte', seul ? 'Ta plus grosse perte' : 'La plus grosse perte', seul ? '' : p.nom, '−' + n0(-p.perte.net), 'jetons', `Envolés d'un coup, ${nomJeu(p.perte.jeu) === 'un jeu' ? 'en un tour' : 'jeu : ' + nomJeu(p.perte.jeu)}.`);
      const r = max(j => j.risque, j => j.risque.part * 1e12 + j.risque.mise); if (r && r.risque.part >= .15) { const pc = Math.round(r.risque.part * 100), ok = r.risque.net > 0; carte('risque', 'bilan-risque', 'Le plus gros risque', seul ? '' : r.nom, pc + ' %', 'de sa fortune'.replace('sa', seul || moi(r.nom) ? 'ta' : 'sa'), `${pc >= 99 ? 'Tapis' : jet(r.risque.mise)} sur ${nomJeu(r.risque.jeu)}… et ${ok ? `c'est passé : <b class="p">${signe(r.risque.net)}</b>` : r.risque.net < 0 ? `c'est tombé : <b class="m">${signe(r.risque.net)}</b>` : 'mise rendue'}.`); }
      const rm = max(j => j.remontee, j => j.remontee.part); if (rm) carte('remontee', 'bilan-remontee', seul ? 'Ta plus belle remontée' : 'La plus belle remontée', seul ? '' : rm.nom, '+' + n0(rm.remontee.a - rm.remontee.de), 'jetons', `De ${n0(rm.remontee.de)} à ${jet(rm.remontee.a)}, ${phrase(rm.nom, 'tu as', 'sans jamais')} ${moi(rm.nom) ? 'tenu bon' : 'lâcher'}.`);
      if (!seul) { const l = J.filter(j => j.n).sort((x, y) => y.n - x.n); if (l.length) carte('actif', 'bilan-actif', 'Le joueur le plus actif', l[0].nom, n0(l[0].n), l[0].n > 1 ? 'paris' : 'pari', `Soit ${jet(l[0].mise)} misés au total.`, `<div class="bi-barres">${l.slice(0, 5).map(j => `<div><span>${esc(j.nom)}</span><i style="--l:${Math.max(3, j.n / l[0].n * 100)}%"></i><b>${n0(j.n)}</b></div>`).join('')}</div>`); }
      const jx = {}; J.forEach(j => j.jeux.forEach(x => { const y = jx[x.id] = jx[x.id] || { id: x.id, n: 0, net: 0 }; y.n += x.n; y.net += x.net; })); const jl = Object.values(jx).sort((x, y) => y.n - x.n);
      if (jl.length) C.push({ id: 'jeu', html: `<div class="bi-obj tuile">${vignette(jl[0].id)}</div><div class="bi-txt"><small>${seul ? 'Ton jeu préféré' : 'Le jeu préféré de la table'}</small><h2>${esc(nomJeu(jl[0].id))}</h2><p>${n0(jl[0].n)} partie${jl[0].n > 1 ? 's' : ''}, ${jl[0].net >= 0 ? `et ${seul ? 'tu y as' : 'la table y a'} gagné ${jet(jl[0].net)}` : `et ${seul ? 'tu y as laissé' : 'la maison y a pris'} ${jet(-jl[0].net)}`}.</p>${jl.length > 1 ? `<div class="bi-barres">${jl.slice(1, 5).map(x => `<div><span>${esc(nomJeu(x.id))}</span><i style="--l:${Math.max(3, x.n / jl[0].n * 100)}%"></i><b>${n0(x.n)}</b></div>`).join('')}</div>` : ''}</div>` });
      if (d.charts.players.some(q => (q.pts || []).length > 2)) C.push({ id: 'courbe', html: `<div class="bi-txt"><small>Minute par minute</small><h2>${seul ? 'Ta fortune' : 'Vos fortunes'}</h2><p>${sommet(d)}</p></div>${courbeSvg(d)}` });
      C.push({ id: 'partage', html: `<div class="bi-img"><canvas width="1080" height="1920" role="img" aria-label="Image à partager"></canvas></div><div class="bi-act"><button class="cz-btn cz-btn--gold cz-btn--xl" data-a="partage">${IC.partage} Partager</button><button class="cz-btn cz-btn--ghost cz-btn--xl" data-a="garde">${IC.bas} Enregistrer</button></div>` });
      return C;
    }
    function sommet(d) { let m = null; d.charts.players.forEach(p => chSeries(p, d.charts.t).forEach(([, y]) => { if (!m || y > m.y) m = { n: p.name, y }; })); return !m || m.y < 1 ? 'Personne n\'a dépassé sa mise de départ.' : `Le sommet : <b>${moi(m.n) ? 'toi' : esc(m.n)}</b>, à <b class="p">${fmtPctG(Math.round(m.y))}</b>.`; }
    // les chiffres montent quand la carte arrive
    function compte(e) { const t = e && e.firstChild; if (!t || e.dataset.ok) return; e.dataset.ok = 1; const m = /^(\D*)([\d\s\u202f\u00a0]+(?:,\d+)?)(.*)$/.exec(e.dataset.n); if (!m || calme()) return; const v = parseFloat(m[2].replace(/[\s\u202f\u00a0]/g, '').replace(',', '.')), dec = (m[2].split(',')[1] || '').length, t0 = performance.now(), f = x => { const k = Math.min(1, (x - t0) / 1100), q = v * (1 - Math.pow(1 - k, 4)); t.nodeValue = k < 1 ? m[1] + q.toLocaleString('fr-FR', { minimumFractionDigits: dec, maximumFractionDigits: dec }) + m[3] : e.dataset.n; if (k < 1) requestAnimationFrame(f); }; t.nodeValue = m[1] + '0' + m[3]; requestAnimationFrame(f); }
    function ouvre(d, au = 0) {
      if (el || !d) return Promise.resolve(); let fini; const fin = new Promise(r => { fini = r; }), C = cartes(d); let ici = -1;
      el = boite('fin bi', `<div class="bi-haut"><div class="bi-prog">${C.map(() => '<i></i>').join('')}</div><button class="bi-x" aria-label="Fermer le récap" data-a="fin">${IC.croix}</button></div><div class="bi-piste" tabindex="0">${C.map((c, i) => `<section class="bi-c c-${c.id}" data-i="${i}">${c.html}</section>`).join('')}</div><button class="bi-nav g" data-a="av" aria-label="Carte précédente">${IC.retour}</button><button class="bi-nav d" data-a="ap" aria-label="Carte suivante">${IC.fleche}</button>`);
      el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Récap de la partie'); document.body.appendChild(el); H.classList.add('ceremonie');
      const e = el, piste = e.querySelector('.bi-piste'), S_ = [...piste.children], P = [...e.querySelectorAll('.bi-prog i')], cv = e.querySelector('.bi-img canvas'); let peint = null; const peindre = () => peint = peint || Partage.dessine(cv, d);
      let arret = 0, vise = -1e4; function va(i) { vise = performance.now(); i = Math.max(0, Math.min(S_.length - 1, i)); piste.scrollTo({ left: S_[i].offsetLeft - (piste.clientWidth - S_[i].clientWidth) / 2, behavior: calme() ? 'auto' : 'smooth' }); voir(i); }
      function voir(i) { if (i === ici) return; const pr = ici; ici = i; P.forEach((p, k) => p.classList.toggle('ok', k <= i)); S_.forEach((s, k) => s.classList.toggle('ici', k === i)); S_[i].classList.add('vu'); // une carte déjà vue garde son contenu : plus d'écran noir en revenant en arrière
        compte(S_[i].querySelector('.bi-num')); if (pr >= 0) son('carte_glisse', { v: .35 }); if (i >= S_.length - 2) peindre(); e.classList.toggle('fini', i === S_.length - 1); e.classList.toggle('debut', !i); }
      const proche = () => { if (performance.now() - vise < 900) { arret = setTimeout(proche, 200); return; } const m = piste.scrollLeft + piste.clientWidth / 2; let b = 0, e0 = 1e9; S_.forEach((s, k) => { const x = Math.abs(s.offsetLeft + s.clientWidth / 2 - m); if (x < e0) { e0 = x; b = k; } }); voir(b); }; piste.addEventListener('scroll', () => { clearTimeout(arret); arret = setTimeout(proche, 90); }, { passive: true }); // glissé au doigt : la carte du milieu, une fois le mouvement fini
      const clavier = k => { if (k.key === 'ArrowRight') va(ici + 1); else if (k.key === 'ArrowLeft') va(ici - 1); else if (k.key === 'Escape') ferme(); else return; k.preventDefault(); }; addEventListener('keydown', clavier);
      function ferme() { if (!el) return; removeEventListener('keydown', clavier); clearTimeout(arret); el = null; e.classList.add('part'); setTimeout(() => { e.remove(); if (!document.querySelector('.fin')) H.classList.remove('ceremonie'); }, 420); fini(); }
      e.addEventListener('click', async v => {
        const a = v.target.closest('[data-a]'); if (!a) { const c = v.target.closest('.bi-c'); if (c && +c.dataset.i !== ici) return va(+c.dataset.i); if (innerWidth < 760 && !v.target.closest('.bi-img,a')) va(ici + (v.clientX < innerWidth * .28 ? -1 : 1)); return; } // comme une « story » : on touche pour avancer
        const q = a.dataset.a; if (q === 'fin') ferme(); else if (q === 'av') va(ici - 1); else if (q === 'ap') va(ici + 1); else { a.disabled = true; await peindre(); await Partage.envoie(cv, q === 'garde'); a.disabled = false; }
      });
      requestAnimationFrame(() => { e.classList.add('on'); if (au) piste.scrollLeft = S_[Math.min(au, S_.length - 1)].offsetLeft; proche(); }); return fin;
    }
    return { ouvre, cartes };
  })();

  /* =================================================================== 4. IMAGE À PARTAGER (1080 × 1920) */
  const Partage = (() => {
    const charge = src => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = src; });
    async function dessine(cv, d) {
      const x = cv.getContext('2d'), W = 1080, V = 1920, lb = d.leaderboard, J = (d.bilan && d.bilan.joueurs) || [], seul = lb.length < 2;
      await Promise.all(['800 60px Bricolage', '600 40px Bricolage', '400 60px Anton', '500 30px Inter', '700 30px Inter'].map(f => document.fonts.load(f, 'Aé0+').catch(() => {})));
      const [fond, or, argent, bronze, ...av] = await Promise.all([charge(IMG + 'partage.webp'), charge(IMG + 'or.webp'), charge(IMG + 'argent.webp'), charge(IMG + 'bronze.webp'), ...lb.slice(0, 6).map(p => p.cos && p.cos.av ? charge(`/avatar/${encodeURIComponent(p.name.toLowerCase())}?v=${p.cos.av}`) : null)]);
      x.fillStyle = '#050606'; x.fillRect(0, 0, W, V); if (fond) x.drawImage(fond, 0, 0, W, V);
      const txt = (s, X, Y, police, c = '#fff', al = 'left', large) => { x.font = police; x.textAlign = al; x.fillStyle = c; if (large) { let t = parseInt(/(\d+)px/.exec(police)[1]); while (x.measureText(s).width > large && t > 18) { t -= 2; x.font = police.replace(/\d+px/, t + 'px'); } } x.fillText(s, X, Y); };
      const orG = (y, h) => { const g = x.createLinearGradient(0, y - h, 0, y); g.addColorStop(0, '#fff4d8'); g.addColorStop(.5, '#f0c677'); g.addColorStop(1, '#b57a2c'); return g; };
      const rond = (p, im, X, Y, r, anneau) => { x.save(); x.beginPath(); x.arc(X, Y, r, 0, 7); x.closePath(); x.shadowColor = 'rgba(0,0,0,.7)'; x.shadowBlur = 30; x.shadowOffsetY = 10; x.fillStyle = '#111'; x.fill(); x.shadowColor = 'transparent'; x.clip(); if (im) x.drawImage(im, X - r, Y - r, r * 2, r * 2); else { const hue = [...String(p.name)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 360, 7), g = x.createLinearGradient(X, Y - r, X, Y + r); g.addColorStop(0, `hsl(${hue} 45% 42%)`); g.addColorStop(1, `hsl(${hue} 55% 17%)`); x.fillStyle = g; x.fillRect(X - r, Y - r, r * 2, r * 2); txt(p.name.charAt(0).toUpperCase(), X, Y + r * .36, `800 ${Math.round(r)}px Bricolage`, '#fff', 'center'); } x.restore(); const g = x.createLinearGradient(X - r, Y - r, X + r, Y + r); anneau.forEach((c, i) => g.addColorStop(i / (anneau.length - 1), c)); x.lineWidth = r * .09; x.strokeStyle = g; x.beginPath(); x.arc(X, Y, r, 0, 7); x.stroke(); };
      const ANN = [['#fff0c8', '#c98a32', '#ffe3a0', '#8f5a18'], ['#ffffff', '#8d949d', '#eef2f6', '#5d636b'], ['#ffd2a8', '#9a5426', '#f0b080', '#5c2c10'], ['#666', '#333']];
      const g0 = lb[0], jour = new Date(d.finie || Date.now()).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
      txt('Crash P2P Arena', 72, 116, '800 44px Bricolage', '#fff'); txt(jour, W - 72, 114, '500 30px Inter', 'rgba(255,255,255,.62)', 'right');
      // vainqueur
      if (or && !(seul && g0.performance < 0)) x.drawImage(or, W / 2 - 170, 170, 340, 340); rond(g0, av[0], W / 2, 600, 112, ANN[0]);
      const egal = !seul && lb.every(p => p.netCents === g0.netCents && p.finalBalance === g0.finalBalance);
      txt(seul ? 'Ma partie' : egal ? 'Personne ne se détache' : 'Remporte la soirée', W / 2, 778, '500 36px Inter', 'rgba(255,255,255,.72)', 'center'); txt(egal ? 'Égalité parfaite' : g0.name, W / 2, 880, '800 108px Bricolage', orG(880, 84), 'center', 900);
      txt(fmtPctG(g0.performance * 100) + (seul || d.publique ? '' : `   ${g0.net > 0 ? '+' : ''}${eur(g0.net)}`), W / 2, 958, '400 58px Anton', '#fff', 'center');
      let y = 1050; const carte = (X, Y, L, h, r = 34) => { x.beginPath(); x.roundRect(X, Y, L, h, r); x.fillStyle = 'rgba(255,255,255,.065)'; x.fill(); x.lineWidth = 2; x.strokeStyle = 'rgba(255,255,255,.1)'; x.stroke(); };
      // autres joueurs
      const au = lb.slice(1, 5), hp = au.length > 2 ? 94 : 104; au.forEach((p, i) => { carte(72, y, W - 144, hp, 30); const y0 = y; y += (hp - 104) / 2; const t = i === 0 ? argent : i === 1 ? bronze : null; if (t) x.drawImage(t, 92, y + 8, 88, 88); else txt(String(i + 2), 136, y + 68, '400 46px Anton', 'rgba(255,255,255,.6)', 'center'); rond(p, av[i + 1], 232, y + 52, 33, ANN[Math.min(3, i + 1)]); txt(p.name, 288, y + 66, '600 42px Bricolage', '#fff', 'left', 360); txt(fmtPctG(p.performance * 100), W - 108, y + 68, '400 44px Anton', p.performance >= 0 ? '#7fe0ac' : '#ff9d8f', 'right'); y = y0 + hp + 14; }); if (au.length) y += 14;
      // chiffres clés
      const mx = (f, g) => J.filter(f).sort((a, b) => g(b) - g(a))[0], F = [], gg = mx(j => j.gain, j => j.gain.net), mm = mx(j => j.mult, j => j.mult.mult), pp = mx(j => j.perte, j => -j.perte.net), tot = J.reduce((a, j) => a + j.n, 0);
      if (gg) F.push(['Plus gros gain', '+' + n0(gg.gain.net), `${seul ? '' : gg.nom + ', '}${nomJeu(gg.gain.jeu)}`]); if (mm) F.push(['Meilleur multiplicateur', xM(mm.mult.mult), `${seul ? '' : mm.nom + ', '}${nomJeu(mm.mult.jeu)}`]); if (pp) F.push(['Plus grosse perte', '−' + n0(-pp.perte.net), `${seul ? '' : pp.nom + ', '}${nomJeu(pp.perte.jeu)}`]); F.push(['Paris joués', n0(tot), d.bilan && d.bilan.duree ? `en ${duree(d.bilan.duree)}` : '']);
      const dispo = V - 140 - y, lig = Math.max(1, Math.min(Math.ceil(F.length / 2), Math.floor((dispo + 16) / 186))); F.length = Math.min(F.length, lig * 2); const hF = Math.max(170, Math.min(216, dispo / lig - 16)), hC = dispo - lig * (hF + 16);
      F.forEach(([a, b, c], i) => { const X = 72 + (i % 2) * 476, Y = y + Math.floor(i / 2) * (hF + 16), L = F.length % 2 && i === F.length - 1 ? 936 : 460; carte(X, Y, L, hF); txt(a, X + 34, Y + 54, '500 28px Inter', 'rgba(255,255,255,.66)'); txt(b, X + 34, Y + 122, '400 60px Anton', orG(Y + 122, 50), 'left', L - 68); txt(c, X + 34, Y + 166, '500 26px Inter', 'rgba(255,255,255,.75)', 'left', L - 68); }); y += lig * (hF + 16);
      // courbe des fortunes si la place le permet
      if (hC > 150 && d.charts.players.some(q => (q.pts || []).length > 2)) { carte(72, y, 936, hC); const c = courbes(d, 936, hC, { g: 34, d: 34, h: 40, b: 40, pas: 40 }); x.save(); x.translate(72, y); x.strokeStyle = 'rgba(255,255,255,.25)'; x.lineWidth = 2; x.setLineDash([6, 8]); x.beginPath(); x.moveTo(34, c.zero); x.lineTo(902, c.zero); x.stroke(); x.setLineDash([]); c.L.forEach(l => { x.strokeStyle = l.c; x.lineWidth = 6; x.lineJoin = x.lineCap = 'round'; x.shadowColor = l.c; x.shadowBlur = 22; x.beginPath(); l.xy.forEach((q, i) => i ? x.lineTo(...q) : x.moveTo(...q)); x.stroke(); x.shadowBlur = 0; }); x.restore(); }
      txt('Casino entre amis, jetons fictifs', W / 2, V - 66, '500 28px Inter', 'rgba(255,255,255,.5)', 'center'); return cv;
    }
    async function envoie(cv, garde) {
      const blob = await new Promise(r => cv.toBlob(r, 'image/png')); if (!blob) return czToast('Image impossible à créer.'); const nom = 'crash-p2p-recap.png';
      if (!garde && navigator.canShare) { const f = new File([blob], nom, { type: 'image/png' }); if (navigator.canShare({ files: [f] })) try { return await navigator.share({ files: [f], title: 'Récap de la partie' }); } catch (e) { if (e.name === 'AbortError') return; } }
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nom; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 20000); czToast('Image enregistrée dans tes téléchargements.', 'ok');
    }
    return { dessine, envoie };
  })();

  /* =================================================================== enchaînement : podium → récap → résultats */
  const cle = c => 'podium:' + c, deja = c => { try { return sessionStorage.getItem(cle(c)) === '1'; } catch (e) { return false; } };
  // appelé par app.js quand la session se termine ; vivant = on était bien dans la partie (pas un rechargement de page)
  function partie(d, vivant) {
    Sprint.ferme(); const court = !!(d.spicy && d.spicy.etape !== 'fini'); if (!vivant || deja(d.code) || !d.leaderboard.length) return window.finPodium = Promise.resolve(false);
    try { sessionStorage.setItem(cle(d.code), '1'); } catch (e) {}
    return window.finPodium = Podium.joue(d, court).then(suite => { if (suite === 'bilan') Bilan.ouvre(d); return true; }).catch(e => { console.error(e); document.querySelectorAll('.fin.po').forEach(x => x.remove()); H.classList.remove('ceremonie'); return false; });
  }
  // l'expérience gagnée est annoncée par une petite bulle, cachée pendant la cérémonie : on la rappelle dans les résultats
  socket.on('xp-gain', d => { const e = $('endXp'); if (e && S.phase === 'ended') e.innerHTML = `+${n0(d.gain)} XP${d.info.level > d.from ? `, tu passes <b>niveau ${d.info.level}</b>` : `, niveau ${d.info.level}`}${d.gem > 0 ? `<span class="tst-gem fi-gem">${Kit.icone('gemme', 15)} +${d.gem} gemmes</span>` : ''}`; });
  return { Sprint, Podium, Bilan, Partage, partie, teinte, avatar, vignette, IC, calme };
})();
