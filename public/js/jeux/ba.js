'use strict';
/* =====================================================================
   JEUX/BA.JS — Baccara (écran). Règles, tirage et jetons : jeux/ba.js côté serveur.
   1. Souleve : la carte que l'on soulève au doigt (WebGL : la carte se courbe vraiment, avec sa lumière et son ombre)
   2. Le jeu : mises sur le tapis, distribution, 3es cartes expliquées, historique en perles
   ===================================================================== */
(() => {
  /* ===================================================================
     1. SOULEVER UNE CARTE
     La carte (1 × 1,4) est une grille de points. Tout ce qui dépasse la ligne de pli s'enroule autour d'un cylindre de rayon R,
     puis repart à plat au-dessus : on voit alors sa face. Le point saisi suit exactement le doigt.
     =================================================================== */
  const Souleve = (() => {
    const VS = `attribute vec2 p; uniform vec2 d,pos,taille; uniform float c,R,ech,tilt,rot,bas; uniform vec2 dep; uniform int mode; varying vec2 q; varying vec3 n; varying float z; varying vec2 sol;
      const float PI=3.14159265; void main(){ float s=dot(p,d),t=c-s,s2=s; z=0.; n=vec3(0.,0.,1.);
        if(t>0.){ float a=t/R; if(a<PI){ s2=c-R*sin(a); z=R*(1.-cos(a)); n=vec3(d*sin(a),cos(a)); } else { s2=c+t-PI*R; z=2.*R; n=vec3(0.,0.,-1.); } }
        vec2 w=p+d*(s2-s)+dep; float cr=cos(rot),sr=sin(rot); w=mat2(cr,sr,-sr,cr)*w; n.xy=mat2(cr,sr,-sr,cr)*n.xy; float zz=z*bas; q=p; sol=w;
        if(mode==1){ vec2 o=w+zz*vec2(.42,-.62); gl_Position=vec4(o/1.7,.5-z*.4,1.); return; }
        float ct=cos(tilt),st=sin(tilt),y=w.y*ct+zz*st,pr=zz*ct-w.y*st,k=5.2/(5.2-pr); vec2 e=pos+vec2(w.x,y)*k*ech; gl_Position=vec4(e/taille*2.-1.,-pr*.12,1.); }`;
    const FS = `precision highp float; precision highp int; varying vec2 q; varying vec3 n; varying float z; varying vec2 sol; uniform sampler2D dos,nu,face,omb; uniform float index,alpha; uniform int mode; uniform float tilt;
      float bord(vec2 p){ vec2 a=abs(p)-vec2(.5,.7)+.062; return length(max(a,0.))+min(max(a.x,a.y),0.)-.062; }
      float ombre(vec2 s){ vec2 u=s/3.4+.5; float t=0.; for(int i=0;i<12;i++){ float a=float(i)*2.4,r=sqrt(float(i)+.5)*.0115; t+=texture2D(omb,u+vec2(cos(a),sin(a))*r).r; } return t/12.; }
      void main(){ float b=bord(q); if(mode==1){ if(b>0.) discard; gl_FragColor=vec4(smoothstep(.012,.10,z),1.,0.,1.); return; }
        float aa=1.-smoothstep(-.004,.003,b); if(aa<=.003) discard; vec3 V=normalize(vec3(0.,-sin(tilt),cos(tilt))),N=normalize(n); float f=dot(N,V); vec2 u=vec2(q.x+.5,q.y/1.4+.5); vec3 col; float papier=1.;
        if(f>0.){ col=texture2D(dos,u).rgb; papier=.55; } else { vec2 v=vec2(1.-u.x,u.y); col=mix(texture2D(nu,v).rgb,texture2D(face,v).rgb,index); N=-N; }
        vec3 L=normalize(vec3(-.55,.62,.78)); float dif=max(dot(N,L),0.),spec=pow(max(dot(normalize(L+V),N),0.),46.); col=pow(col,vec3(2.1));
        col*=mix(vec3(.20,.24,.27),vec3(1.06,1.,.90),.34+.92*dif); col+=vec3(1.,.93,.80)*spec*.16*papier;
        if(z<.02) col*=1.-.72*ombre(sol); else col*=1.-.30*exp(-abs(f)*7.); // le creux du pli est plus sombre
        gl_FragColor=vec4(pow(col,vec3(1./2.1)),aa*alpha); }`;
    const VSF = `attribute vec2 p; uniform vec2 pos,taille; uniform float ech,tilt; varying vec2 s; void main(){ s=p*1.7; float y=s.y*cos(tilt),pr=-s.y*sin(tilt),k=5.2/(5.2-pr); vec2 e=pos+vec2(s.x,y)*k*ech; gl_Position=vec4(e/taille*2.-1.,.9,1.); }`;
    const FSF = `precision highp float; varying vec2 s; uniform sampler2D omb; uniform float alpha; void main(){ float t=0.; for(int i=0;i<20;i++){ float a=float(i)*2.4,r=sqrt(float(i)+.5)*.016; t+=texture2D(omb,(s+vec2(-.03,.045))/3.4+.5+vec2(cos(a),sin(a))*r).g; } gl_FragColor=vec4(0.,0.,0.,t/20.*.62*alpha); }`;
    let gl = null, cv, P1, P2, buf, nb, quad, fbo, texO, mort = false, data = null, dosDe = '', pertes = 0, tex = {};
    const PI = Math.PI, mele = (a, b, k) => a + (b - a) * k, doux = k => k * k * (3 - 2 * k), image = src => new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = src; });
    const enImage = async svg => { const u = URL.createObjectURL(new Blob([svg.replace('<svg ', '<svg width="500" height="700" ')], { type: 'image/svg+xml' })); try { return await image(u); } finally { URL.revokeObjectURL(u); } };
    async function dessine(c, r, sans) { // face de la carte ; « sans » = les chiffres des coins sont cachés, comme sur les vraies cartes de baccara
      const jeu = sans && Skins.mien('faces') === 'grand' ? 'classique' : Skins.mien('faces'), F = jeu === 'classique' ? '/img/kit/cartes' : '/img/skins/faces/' + jeu; // jeu de cartes de la boutique (« Grand index » n'a que ses coins : on soulève le classique)
      data = data || {}; data[jeu] = data[jeu] || fetch(F + '.json').then(x => x.json()).catch(e => { delete data[jeu]; throw e; });
      let svg = (await data[jeu])[c + '-' + r]; if (sans) { const d = new DOMParser().parseFromString(svg, 'image/svg+xml'); d.querySelectorAll('#i, use').forEach(e => { if (e.id === 'i' || /#i$/.test(e.getAttribute('href') || e.getAttribute('xlink:href') || '')) e.remove(); }); svg = new XMLSerializer().serializeToString(d); }
      const k = document.createElement('canvas'); k.width = 512; k.height = 716; const g = k.getContext('2d'); g.fillStyle = { nocturne: '#121016', atelier: '#f3e6c8' }[jeu] || '#fbf8f0'; g.fillRect(0, 0, 512, 716);
      if (r > 9 && jeu !== 'grand') { const f = await image(`${jeu === 'classique' ? '/img/kit/figure' : F}-${c}-${r}.webp`), w = 512 * .568, h = w * f.naturalHeight / f.naturalWidth; g.drawImage(f, 256 - w / 2, 358 - h / 2, w, h); } g.drawImage(await enImage(svg), 0, 0, 512, 716); return k;
    }
    function texture(nom, im) { const t = tex[nom] = tex[nom] || gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im); for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, a, b); }
    function prog(v, f) { const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); gl.attachShader(p, o); } gl.bindAttribLocation(p, 0, 'p'); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i).name; u[a] = gl.getUniformLocation(p, a); } return { p, u }; }
    function chargeDos() { const u = Skins.dosImage('ebene'); if (u === dosDe) return; dosDe = u; image(u).then(i => { const k = document.createElement('canvas'); k.width = 512; k.height = 716; k.getContext('2d').drawImage(i, 0, 0, 512, 716); if (gl && dosDe === u) texture('dos', k); }).catch(() => { dosDe = ''; }); }
    function prepare(canvas) {
      if (gl) return true; if (mort) return false; cv = canvas.dataset.perdue ? toileNeuve(canvas) : canvas;
      try {
        gl = cv.getContext('webgl', { alpha: true, antialias: true, premultipliedAlpha: false }); if (!gl) throw 0; P1 = prog(VS, FS); P2 = prog(VSF, FSF);
        const X = 44, Y = 60, v = [], ix = []; for (let j = 0; j <= Y; j++) for (let i = 0; i <= X; i++) v.push(i / X - .5, (j / Y - .5) * 1.4); for (let j = 0; j < Y; j++) for (let i = 0; i < X; i++) { const a = j * (X + 1) + i; ix.push(a, a + 1, a + X + 1, a + 1, a + X + 2, a + X + 1); }
        buf = [gl.createBuffer(), gl.createBuffer()]; nb = ix.length; gl.bindBuffer(gl.ARRAY_BUFFER, buf[0]); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buf[1]); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(ix), gl.STATIC_DRAW);
        quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0);
        texO = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, texO); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 256, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER].forEach(a => gl.texParameteri(gl.TEXTURE_2D, a, gl.LINEAR)); [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach(a => gl.texParameteri(gl.TEXTURE_2D, a, gl.CLAMP_TO_EDGE));
        const rb = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, rb); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, 256, 256); fbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texO, 0); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        cv.addEventListener('webglcontextlost', e => { if (e.target !== cv) return; gl = null; tex = {}; dosDe = ''; e.target.dataset.perdue = 1; mort = ++pertes > 8; }); chargeDos(); return true;
      } catch (e) { if (e) console.warn('Baccara : carte à soulever indisponible', e); gl = null; mort = true; return false; }
    }
    function peint(E) {
      const k = Math.min(2, devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight; if (cv.width !== Math.round(w * k) || cv.height !== Math.round(h * k)) { cv.width = Math.round(w * k); cv.height = Math.round(h * k); }
      const U = P1.u, commun = mode => { gl.useProgram(P1.p); gl.uniform1i(U.mode, mode); gl.uniform2f(U.d, E.dx, E.dy); gl.uniform1f(U.c, E.c); gl.uniform1f(U.R, E.R); gl.uniform1f(U.bas, E.bas); gl.uniform2f(U.dep, E.ox, E.oy); gl.uniform1f(U.rot, E.rot); gl.uniform1f(U.tilt, E.tilt); gl.uniform1f(U.ech, E.ech); gl.uniform2f(U.pos, E.x, h - E.y); gl.uniform2f(U.taille, w, h); gl.uniform1f(U.alpha, E.alpha); gl.uniform1f(U.index, E.index);
        ['dos', 'nu', 'face'].forEach((n, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, tex[n] || tex.dos || null); gl.uniform1i(U[n], i); }); gl.bindBuffer(gl.ARRAY_BUFFER, buf[0]); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buf[1]); };
      gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, null); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, 256, 256); gl.clearColor(0, 0, 0, 0); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.disable(gl.BLEND); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); commun(1); gl.drawElements(gl.TRIANGLES, nb, gl.UNSIGNED_SHORT, 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, cv.width, cv.height); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, texO); gl.disable(gl.DEPTH_TEST); gl.useProgram(P2.p); gl.uniform1i(P2.u.omb, 3); gl.uniform2f(P2.u.pos, E.x, h - E.y); gl.uniform2f(P2.u.taille, w, h); gl.uniform1f(P2.u.ech, E.ech); gl.uniform1f(P2.u.tilt, E.tilt); gl.uniform1f(P2.u.alpha, E.alpha); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.enable(gl.DEPTH_TEST); commun(0); gl.uniform1i(U.omb, 3); gl.drawElements(gl.TRIANGLES, nb, gl.UNSIGNED_SHORT, 0);
    }
    // de, vers : { x, y (px dans le canvas), l (largeur px), tilt } ; carte : Promise de { r, c } ; renvoie { fini: Promise, retourne() }
    function ouvre({ de, vers, carte, rot0 = 0, dit = () => {} }) {
      const E = { x: de.x, y: de.y, ech: de.l, tilt: de.tilt, rot: rot0, dx: 1, dy: 0, c: -9, R: .2, ox: 0, oy: 0, bas: 1, alpha: 1, index: 0 };
      let phase = 'entre', t0 = performance.now(), sais = null, F = null, prise = 0, vit = 0, etendue = 1, fin, vu = false, touche = false, prete = false, derniere = t0, son = 0, req = 0, A = null, forcer = false; const promesse = new Promise(ok => { fin = ok; });
      chargeDos(); carte.then(async k => { const [a, b] = await Promise.all([dessine(k.c, k.r, true), dessine(k.c, k.r, false)]); if (gl) { texture('nu', a); texture('face', b); } prete = true; }).catch(() => { prete = true; });
      const versTable = ev => { const b = cv.getBoundingClientRect(), X = (ev.clientX - b.left - E.x) / E.ech, Y = (E.y - (ev.clientY - b.top)) / E.ech, y = Y * 5.2 / (5.2 * Math.cos(E.tilt) - Y * Math.sin(E.tilt)); return { x: X * (5.2 + y * Math.sin(E.tilt)) / 5.2, y }; };
      const longueur = D => { let a = 0, b = 6; for (let i = 0; i < 26; i++) { const t = (a + b) / 2, R = E.R, f = t < PI * R ? t - R * Math.sin(t / R) : 2 * t - PI * R; if (f < D) a = t; else b = t; } return (a + b) / 2; }; // longueur de carte décollée pour que le point saisi se déplace de D
      const portee = () => { etendue = Math.abs(E.dx) + 1.4 * Math.abs(E.dy); }; // de l'extrémité soulevée à l'extrémité opposée
      function choisit(p) { // coin ou bord le plus proche du doigt
        const bx = Math.max(-.5, Math.min(.5, p.x)), by = Math.max(-.7, Math.min(.7, p.y)), ex = .5 - Math.abs(bx), ey = .7 - Math.abs(by); if (ex > .34 && ey > .34) return ex < ey ? { x: Math.sign(bx) * .5, y: by } : { x: bx, y: Math.sign(by || -1) * .7 };
        const coin = ex < .3 && ey < .3; return coin ? { x: Math.sign(bx) * .5, y: Math.sign(by) * .7 } : ex < ey ? { x: Math.sign(bx) * .5, y: by } : { x: bx, y: Math.sign(by) * .7 };
      }
      const bas = ev => { if (phase !== 'attend') return; ev.preventDefault(); try { cv.setPointerCapture(ev.pointerId); } catch (e) {} const p = versTable(ev), g = choisit(p); sais = { g, dx: g.x - p.x, dy: g.y - p.y }; F = { x: g.x, y: g.y }; touche = true; dit('tient'); };
      const bouge = ev => { if (!sais) return; ev.preventDefault(); const p = versTable(ev); F = { x: p.x + sais.dx, y: p.y + sais.dy }; };
      const haut = () => { if (!sais) return; sais = null; if (prise > .42) finit(); else dit('lache'); };
      cv.addEventListener('pointerdown', bas); cv.addEventListener('pointermove', bouge); cv.addEventListener('pointerup', haut); cv.addEventListener('pointercancel', haut);
      function finit() { if (phase !== 'attend' && phase !== 'entre') return; if (!prete) { forcer = true; return; } if (!touche || prise < .02) { E.dx = -.8; E.dy = .6; portee(); } sais = null; phase = 'tourne'; t0 = performance.now(); const al = Math.atan2(E.dy, E.dx); let ro = -2 * al; while (ro > PI / 2) ro -= PI; while (ro <= -PI / 2) ro += PI; A = { t: prise * etendue, ro }; if (typeof Sons !== 'undefined') Sons.joue('carte_retourne', { v: .9, delai: .12 }); dit('tourne'); }
      function pli(t) { E.c = -etendue / 2 + t; }
      function image_(t) {
        if (!gl) { nettoie(); return fin(); } const dt = Math.min(50, t - derniere); derniere = t; const k = Math.min(1, (t - t0) / 460);
        if (phase === 'entre') { const e = 1 - Math.pow(1 - k, 3); E.x = mele(de.x, vers.x, e); E.y = mele(de.y, vers.y, e); E.ech = mele(de.l, vers.l, e); E.tilt = mele(de.tilt, vers.tilt, e); E.rot = mele(rot0, 0, e); if (k >= 1) { phase = 'attend'; t0 = t; dit('attend'); if (forcer && prete) finit(); } }
        else if (phase === 'attend') {
          if (forcer && prete) finit(); let D = 0, g = null;
          if (sais && F) { const vx = F.x - sais.g.x, vy = F.y - sais.g.y; D = Math.hypot(vx, vy); if (D > .015) { let nx = vx / D, ny = vy / D; const px = -Math.sign(sais.g.x) * (Math.abs(sais.g.x) >= .499), py = -Math.sign(sais.g.y) * (Math.abs(sais.g.y) >= .699), pn = Math.hypot(px, py) || 1, dedans = (nx * px + ny * py) / pn; if (dedans < .35) { nx = px / pn; ny = py / pn; D *= Math.max(0, dedans); } const m = prise < .03 ? 1 : Math.min(1, dt * .014), x = mele(E.dx, nx, m), y = mele(E.dy, ny, m), l = Math.hypot(x, y) || 1; E.dx = x / l; E.dy = y / l; portee(); } g = sais.g; }
          let cible = 0; if (g) cible = Math.min(etendue * .97, Math.max(0, longueur(D) + (g.x * E.dx + g.y * E.dy) + etendue / 2)) / etendue; if (g && D < .02) cible = 0;
          if (!touche) { E.dx = -.72; E.dy = .69; portee(); const s = ((t - t0) % 2600) / 2600; cible = .235 * Math.pow(Math.max(0, Math.sin(Math.min(1, s / .72) * PI)), 1.2); prise = cible; } // la carte respire : elle montre qu'on peut la soulever
          else if (g) { const av = prise; prise = mele(prise, cible, Math.min(1, dt * .03)); vit = Math.abs(prise - av); if (vit > .006 && t - son > 170 && typeof Sons !== 'undefined') { son = t; Sons.joue('carte_glisse', { v: Math.min(.35, vit * 9), vitesse: 1.25 }); } }
          else prise += (0 - prise) * Math.min(1, dt * .012);
          if (prete) { pli(prise * etendue); if (prise > .66) finit(); } else pli(Math.min(prise, .1) * etendue);
        } else if (phase === 'tourne') {
          const u = Math.min(1, (t - t0) / 520), e = doux(u), total = etendue + PI * E.R, L = mele(A.t, total + .02, e); pli(L); const cf = -etendue / 2 + total; E.ox = -(2 * cf - PI * E.R) * E.dx * e; E.oy = -(2 * cf - PI * E.R) * E.dy * e; E.rot = A.ro * e; E.bas = 1 - .92 * Math.pow(u, 3); if (u >= 1) { phase = 'montre'; t0 = t; dit('vue'); if (typeof Sons !== 'undefined') Sons.joue('carte_pose', { v: .7 }); }
        } else if (phase === 'montre') { const u = (t - t0); E.index = Math.min(1, u / 160); if (u > 520) { phase = 'sort'; t0 = t; } }
        else if (phase === 'sort') { const u = Math.min(1, (t - t0) / 380), e = doux(u); E.x = mele(vers.x, de.x, e); E.y = mele(vers.y, de.y, e); E.ech = mele(vers.l, de.l, e); E.tilt = mele(vers.tilt, de.tilt, e); E.rot = A.ro + rot0 * e; if (u >= 1) { peint(E); nettoie(); return fin(); } }
        peint(E); req = requestAnimationFrame(image_);
      }
      function nettoie() { cancelAnimationFrame(req); cv.removeEventListener('pointerdown', bas); cv.removeEventListener('pointermove', bouge); cv.removeEventListener('pointerup', haut); cv.removeEventListener('pointercancel', haut); }
      req = requestAnimationFrame(image_);
      return { fini: promesse, retourne: finit, coupe() { nettoie(); fin(); }, etat: () => ({ phase, prise }) };
    }
    const efface = () => { if (gl) { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); } };
    return { prepare, ouvre, efface, possible: () => !mort };
  })();

  /* ===================================================================
     2. LE JEU
     =================================================================== */
  /* mêmes nombres que studio/baccara/plans.py : zones [x, y, largeur, hauteur] */
  const PLAN = {
    v: { j: [-.605, -.62, 1.10, .86], b: [.605, -.62, 1.10, .86], pj: [-.79, -1.36, .70, .46], e: [0, -1.36, .78, .46], pb: [.79, -1.36, .70, .46], jeton: { j: -.17, b: -.17, pj: -.035, e: -.035, pb: -.035 }, dit: [0, .05], carte: .56,
      zones: { j: { x: -.69, y: 1.05, pas: [1.05, 0], total: [-.9, .62] }, b: { x: .69, y: 1.05, pas: [1.05, 0], total: [.9, .62] }, j3: { x: -.69, y: .47, angle: 90 }, b3: { x: .69, y: .47, angle: 90 } } },
    h: { j: [-.98, -.74, 1.10, .90], b: [.98, -.74, 1.10, .90], e: [0, -.74, .72, .90], pj: [-1.91, -.74, .62, .90], pb: [1.91, -.74, .62, .90], jeton: { j: -.17, b: -.17, pj: -.21, e: -.19, pb: -.21 }, dit: [0, .0], carte: .64,
      zones: { j: { x: -.93, y: .95, pas: [1.05, 0], total: [0, .96] }, b: { x: .93, y: .95, pas: [1.05, 0], total: [0, .96] }, j3: { x: -2.09, y: .95, angle: 90 }, b3: { x: 2.09, y: .95, angle: 90 } } }
  };
  const MISES = ['j', 'b', 'e', 'pj', 'pb'], NOM = { j: 'Joueur', b: 'Banque', e: 'Égalité', pj: 'Paire Joueur', pb: 'Paire Banque' }, PAYE = { j: '1 pour 1', b: '0,95 pour 1', e: '9 pour 1', pj: '12 pour 1', pb: '12 pour 1' };
  const ALLURE = { main: ['main', 'À la main', 'Tu soulèves tes cartes toi-même.'], auto: ['lecture', 'Automatique', 'Les cartes se retournent toutes seules.'], vite: ['eclair', 'Rapide', 'Le résultat arrive tout de suite.'] };
  let el, T, mise, E = null, D = null, mises = {}, der = null, phase = 'charge', allure = 'main', main = null, attente = new Map(), finAttendue = null, passe = false, zonesEl = {}, tour = 0, sale = false, ouvert = false;
  const q = s => el.querySelector(s), attends = ms => new Promise(ok => setTimeout(ok, passe ? Math.min(ms, 90) : ms)), pts = c => c.r >= 9 ? 0 : c.r + 1, somme = l => l.reduce((a, c) => a + pts(c), 0) % 10, total = m => MISES.reduce((a, k) => a + (m[k] || 0), 0), memo = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } };
  const vues = c => D[c].filter(Boolean), cle = (c, i) => c + i;

  /* ---------- habillage ---------- */
  function dit(a, b) { const e = q('.ba-dit'); e.innerHTML = a ? `<b>${a}</b>${b ? `<span>${b}</span>` : ''}` : ''; e.classList.toggle('on', !!a); }
  function perles(neuve) {
    const h = E ? E.hist : [], une = (x, i, n) => `<i class="ba-perle ${x[0]}${neuve && i === n - 1 ? ' neuve' : ''}" title="${NOM[x[0]]}, ${x[1]} contre ${x[2]}">${{ j: 'J', b: 'B', e: 'É' }[x[0]]}${x[3] ? '<u class="pj"></u>' : ''}${x[4] ? '<u class="pb"></u>' : ''}</i>`;
    const l = h.slice(-9); q('.ba-perles').innerHTML = l.length ? l.map((x, i) => une(x, i, l.length)).join('') : '<span>Nouveau sabot</span>'; q('.ba-perles').setAttribute('aria-label', l.length ? 'Derniers résultats : ' + l.map(x => NOM[x[0]]).join(', ') : 'Aucun résultat');
    const g = q('.ba-route'), col = Math.max(10, Math.ceil(h.length / 6)); let s = ''; for (let i = 0; i < col * 6; i++) s += `<span>${h[i] ? une(h[i], i, h.length) : ''}</span>`; g.innerHTML = s; g.parentElement.scrollLeft = 1e5;
    const n = k => h.filter(x => x[0] === k).length; q('.ba-comptes').innerHTML = ['j', 'b', 'e'].map(k => `<span><i class="ba-perle ${k}"></i>${NOM[k]} <b>${n(k)}</b></span>`).join('');
  }
  function equite() {
    if (!E) return; q('.ba-sabot').innerHTML = `Sabot n° ${E.no} : ${E.mains} donne${E.mains > 1 ? 's' : ''} jouée${E.mains > 1 ? 's' : ''}, ${E.reste} cartes restantes sur ${E.total}.`; q('.ba-hash').textContent = E.hash;
    q('.ba-vieux').innerHTML = E.preuve ? `<p>Sabot n° ${E.preuve.no}, terminé. Sa graine :</p><code>${esc(E.preuve.graine)}</code><p>Son empreinte annoncée au début :</p><code>${esc(E.preuve.hash)}</code>` : ''; q('.ba-change').disabled = !E.mains || phase !== 'mise';
  }
  function bouton(html, cl, act, off) { return `<button type="button" class="tc-b ${cl}" data-act="${act}" data-son=""${off ? ' disabled' : ''}>${html}</button>`; }
  const resume = m => { const l = MISES.filter(k => m[k]); return l.length === 1 ? `${fmtN(m[l[0]])} sur ${NOM[l[0]]}` : `${fmtN(total(m))} sur ${l.length} cases`; };
  function commandes() {
    const c = q('.tc-cmd'), t = total(mises), ok = phase === 'mise'; el.classList.toggle('a-miser', ok); el.classList.toggle('en-donne', phase === 'donne'); let h;
    if (ok) h = bouton(Kit.icone('effacer', 20) + '<span>Effacer</span>', '', 'efface', !t) + (t ? bouton(`<span>Distribuer<small>${resume(mises)}</small></span>`, 'large clair', 'joue') : der && total(der) <= S.balance ? bouton(`${Kit.icone('relancer', 20)}<span>Rejouer<small>${resume(der)}</small></span>`, 'large clair', 'rejoue') : bouton('<span>Touche Joueur ou Banque</span>', 'large attente', '', true));
    else if (phase === 'donne' && allure === 'main' && main && !passe) h = bouton(Kit.icone('avance', 20) + '<span>Tout voir</span>', '', 'tout') + bouton('<span>Retourner la carte</span>', 'large clair', 'carte', !main.vue);
    else h = bouton(`<span>${phase === 'charge' ? 'Installation de la table' : phase === 'donne' ? 'Les cartes parlent' : 'Un instant'}</span>`, 'large attente', '', true);
    c.dataset.n = ok || h.includes('data-act="carte"') ? 'mise' : ''; if (c._h !== h) { c._h = h; c.innerHTML = h; }
    MISES.forEach(k => { const z = zonesEl[k]; if (!z) return; z.disabled = !ok; z.classList.toggle('mienne', !!mises[k]); z.setAttribute('aria-label', `${NOM[k]}, paie ${PAYE[k]}${mises[k] ? ', ' + mises[k] + ' misés' : ''}`); });
    const a = ALLURE[allure]; q('.ba-allure').innerHTML = `${Kit.icone(a[0], 18)}<span>${a[1]}</span>`;
  }
  function placeZones() { const P = PLAN[T.vue]; MISES.forEach(k => { const [x, y, w, h] = P[k], z = zonesEl[k]; z.style.setProperty('--w', w); z.style.setProperty('--h', h); T.sol(z, x, y); }); T.ancre(q('.ba-dit') || zonesEl.dit, P.dit[0], P.dit[1]); }
  function eteint() { MISES.forEach(k => zonesEl[k].classList.remove('gagne', 'perd')); q('.tc-resultat').classList.remove('on'); }

  /* ---------- miser ---------- */
  async function nettoie() { if (!sale) return; sale = false; eteint(); T.tas().forEach(n => T.fixeMise(n.replace(/\+$/, ''), 0)); T.ramasse(); }
  function pose(k) {
    if (phase !== 'mise') return; const v = mise.valeur(); if (!v) return czToast('Choisis d\'abord la valeur de ton jeton.'); if (total(mises) + v > S.balance) { Sons.joue('refus', { v: .6 }); return czToast('Pas assez de jetons.'); }
    nettoie(); mises[k] = (mises[k] || 0) + v; T.mise(k, mises[k]); if (navigator.vibrate) navigator.vibrate(6);
    dit(NOM[k] + ' : ' + { j: 'tu paries sur la main de gauche.', b: 'tu paries sur la main de droite.', e: 'les deux totaux sont égaux.', pj: 'deux cartes pareilles à gauche.', pb: 'deux cartes pareilles à droite.' }[k], 'Si tu as raison, ça paie ' + PAYE[k] + '.'); commandes();
  }
  function efface() { MISES.forEach(k => { if (mises[k]) T.encaisse(k); }); mises = {}; aide(); commandes(); }
  function rejoue() { if (!der) return; nettoie(); mises = Object.assign({}, der); MISES.forEach(k => { if (mises[k]) T.mise(k, mises[k]); }); joue(); }
  function joue() { if (phase !== 'mise' || !total(mises)) return; if (total(mises) > S.balance) return czToast('Pas assez de jetons.'); nettoie(); phase = 'envoi'; passe = false; commandes(); Jeux.envoie('ba-joue', { mises, vite: allure === 'vite' }); const n = ++tour; setTimeout(() => { if (phase === 'envoi' && n === tour) { phase = 'mise'; commandes(); } }, 6000); }
  const aide = () => matchMedia('(max-width: 999px) and (max-height: 720px)').matches ? dit('Le plus proche de 9 gagne', 'Mise sur Joueur ou sur Banque.') : dit('Pose tes jetons', 'Touche une case du tapis');

  /* ---------- découvrir les cartes ---------- */
  function voit(k) { const c = D[k[0]][+k[1]]; if (c) return Promise.resolve(c); return new Promise(ok => { attente.set(k, ok); Jeux.envoie('ba-voir', { k, num: D.num }); }); }
  function majD(d) { if (!D || d.num !== D.num) return; D.j = d.j; D.b = d.b; for (const [k, ok] of [...attente]) if (D[k[0]][+k[1]]) { attente.delete(k); ok(D[k[0]][+k[1]]); } }
  const place = (c, i) => i < 2 ? [c, i] : [c + '3', 0];
  const pastille = (c, etat) => { const l = vues(c); T.pastille(c, l.length > 1 ? String(somme(l)) : null, etat || ''); };
  async function montre(c, i) { const n0 = tour, [z, n] = place(c, i), k = await voit(cle(c, i)); if (n0 !== tour) return; await T.revele(z, n, k.r, k.c, passe ? { duree: 380 } : {}); }
  async function souleve(c, i) { // la carte vient vers toi, tu la soulèves, elle repart à sa place
    const n0 = tour, [z, n] = place(c, i); if (passe || Kit.calme() || !Souleve.prepare(q('.ba-carte'))) return montre(c, i); const cv = q('.ba-carte');
    const zone = PLAN[T.vue].zones[z], w = PLAN[T.vue].carte, x = zone.x + (i < 2 ? (i - .5) * 1.05 * w : 0), p = T.projette(x, zone.y), cam = q('.tc-cam'), W = cv.clientWidth, H = cv.clientHeight, u = cam.offsetWidth / T.V.cadre, tilt = (90 - T.V.elevation) * Math.PI / 180, L = Math.min(W * .56, H * .40, 250);
    const de = { x: p.x + cam.offsetLeft, y: p.y + cam.offsetTop, l: w * u * p.s, tilt }, el3 = [...T.el.querySelectorAll('.tc-c')].find(e => e.dataset.k === c + i), k = voit(cle(c, i)); let doigt = null;
    q('.ba-scene').classList.add('ba-souleve'); if (el3) el3.style.opacity = 0; Sons.joue('carte_glisse', { v: .6 });
    const autre = c === 'j' ? 'b' : 'j', m = vues(c), but = vues(autre).length > 1 ? somme(vues(autre)) : null;
    dit(''); q('.ba-but').innerHTML = i === 0 ? `<b>Tes cartes : ${NOM[c]}</b>${but !== null ? `<span>En face : ${but}</span>` : ''}` : `<b>Tu as ${somme(m)}</b>${but !== null ? `<span>En face : ${but}</span>` : ''}`;
    const s = main.vue = Souleve.ouvre({ de, vers: { x: W / 2, y: H * .56, l: L, tilt: .20 }, carte: k, rot0: i === 2 ? Math.PI / 2 : 0, dit: x => { if (x === 'attend') { doigt = q('.ba-doigt'); doigt.style.cssText = `left:${W / 2 + L * .42}px;top:${H * .56 + L * .66}px`; if (!memo('baVu')) doigt.classList.add('on'); } if (x === 'tient' || x === 'tourne') { q('.ba-doigt').classList.remove('on'); memo('baVu', '1'); } } }); commandes();
    if (passe) s.retourne(); await s.fini; if (n0 !== tour || !main) return; main.vue = null; q('.ba-doigt').classList.remove('on'); const r = await k; if (n0 !== tour) return; const l = T.cartes(z); l[n] = r; T.fixe(z, l); marque(); q('.ba-scene').classList.remove('ba-souleve'); requestAnimationFrame(Souleve.efface); commandes();
  }
  function marque() { ['j', 'b', 'j3', 'b3'].reduce((l, z) => { T.cartes(z).forEach((_, n) => l.push([z, n])); return l; }, []); const P = PLAN[T.vue], tous = [...T.el.querySelectorAll('.tc-c')], pr = tous.map(e => { const m = /translate3d\(([-\d.]+)px, ?([-\d.]+)px/.exec(e.style.transform) || [0, 0, 0]; return [e, +m[1], -m[2]]; }), u = q('.tc-cam').offsetWidth / T.V.cadre; // retrouve quel élément est quelle carte, d'après sa place
    for (const c of ['j', 'b']) for (let i = 0; i < 3; i++) { const [z] = place(c, i), Z = P.zones[z], x = (Z.x + (i < 2 ? (i - .5) * 1.05 * P.carte : 0)) * u, y = Z.y * u, f = pr.find(a => Math.hypot(a[1] - x, a[2] - y) < P.carte * u * .3); if (f) f[0].dataset.k = c + i; } }

  async function deroule(reprise) {
    const n = ++tour, encore = () => n === tour && D; phase = 'donne'; const mj = (mises.j || 0) + (mises.pj || 0), mb = (mises.b || 0) + (mises.pb || 0); main = allure === 'main' && (mj || mb) && !Kit.calme() && Souleve.possible() ? { c: mj >= mb ? 'j' : 'b', vue: null } : null; commandes();
    const vite = allure === 'vite' && D.complet, moi = main && main.c, face = c => (vite && D[c][2] !== undefined ? 1 : 0);
    if (!reprise) {
      const l = []; for (let i = 0; i < 2; i++) for (const c of ['j', 'b']) l.push(Object.assign({ zone: c }, vite ? D[c][i] : {})); for (const c of ['j', 'b']) if (face(c)) l.push(Object.assign({ zone: c + '3' }, D[c][2]));
      dit(''); if (!vite && !main) for (const k of ['j0', 'j1', 'b0', 'b1']) voit(k); await T.distribue(l, vite ? { pas: 95, duree: 520 } : { pas: 230, duree: 760 }); if (!encore()) return; marque();
    }
    if (vite) { ['j', 'b'].forEach(c => pastille(c)); return termine(n); }
    const ordre = moi === 'j' ? ['b', 'j'] : ['j', 'b'];
    for (const c of ordre) {
      if (moi === c) for (let i = 0; i < 2; i++) { if (T.cartes(c)[i]) continue; await souleve(c, i); if (!encore()) return; }
      else await Promise.all([0, 1].map(async i => { if (T.cartes(c)[i]) return; await attends(i * 160); await montre(c, i); })); if (!encore()) return; pastille(c); await attends(moi ? 420 : 300); if (!encore()) return;
    }
    const tj = somme(D.j.slice(0, 2)), tb = somme(D.b.slice(0, 2));
    if (tj >= 8 || tb >= 8) { dit(`${Math.max(tj, tb)} d'entrée`, 'La donne s\'arrête là, sans 3e carte.'); await attends(900); return encore() && termine(n); }
    const troisieme = async (c, a, b) => { dit(a, b); await attends(750); if (!encore()) return; if (!T.cartes(c + '3').length) await T.distribue([{ zone: c + '3' }], { duree: 760 }); marque(); if (!encore()) return; if (!T.cartes(c + '3')[0]) { if (moi === c) await souleve(c, 2); else { await attends(120); await montre(c, 2); } } if (encore()) pastille(c); };
    if (D.j.length > 2) await troisieme('j', `Le Joueur a ${tj}`, 'De 0 à 5, il tire une 3e carte.'); else { dit(`Le Joueur a ${tj}`, 'À 6 ou 7, il garde ses cartes.'); await attends(950); } if (!encore()) return; await attends(450);
    const v = D.j.length > 2 ? pts(D.j[2]) : null;
    if (D.b.length > 2) await troisieme('b', `La Banque a ${tb}`, v === null ? 'De 0 à 5, elle tire une 3e carte.' : tb <= 2 ? 'De 0 à 2, elle tire toujours.' : `Le Joueur a tiré ${v} : elle tire aussi.`); else { dit(`La Banque a ${tb}`, v === null || tb === 7 ? 'À 6 ou 7, elle garde ses cartes.'.replace('6 ou 7', String(tb)) : `Le Joueur a tiré ${v} : elle garde ses cartes.`); await attends(1000); }
    if (encore()) { await attends(250); termine(n); }
  }
  async function termine(n) {
    const num = D.num, f = await new Promise(ok => { finAttendue = ok; Jeux.envoie('ba-fin', { num }); }); if (n !== tour) return;
    E.hist.push([f.g, f.tj, f.tb, f.pj ? 1 : 0, f.pb ? 1 : 0]); E.mains = f.num; E.reste = f.reste; const net = f.gain - f.mise, gagne = k => k === f.g || (k === 'pj' && f.pj) || (k === 'pb' && f.pb), rendu = k => f.g === 'e' && (k === 'j' || k === 'b');
    pastille('j', f.g === 'j' ? 'gagne' : f.g === 'e' ? 'egal' : 'perd'); pastille('b', f.g === 'b' ? 'gagne' : f.g === 'e' ? 'egal' : 'perd'); MISES.forEach(k => { if (gagne(k)) zonesEl[k].classList.add('gagne'); });
    const r = q('.tc-resultat'); r.dataset.etat = net > 0 ? 'plus' : net < 0 ? 'moins' : 'nul'; r.innerHTML = `<small>${f.g === 'e' ? `Égalité, ${f.tj} partout` : `${NOM[f.g]} gagne, ${Math.max(f.tj, f.tb)} contre ${Math.min(f.tj, f.tb)}`}</small><b>${net > 0 ? '+' + fmtN(net) : net < 0 ? (f.gain ? `Tu récupères ${fmtN(f.gain)} sur ${fmtN(f.mise)}` : 'Perdu') : ''}</b>${net === 0 && f.mise ? '<small>Tu récupères ta mise</small>' : ''}`; r.classList.add('on'); dit('');
    perles(true); equite(); const x = f.gain / f.mise; if (net > 0) Sons.joue(x >= 9 ? 'gain_gros' : x > 2.5 ? 'gain_moyen' : 'gain_petit', { v: .8 }); else if (net < 0) Sons.joue('perte', { v: .6 });
    const jeu = Object.assign({}, mises), PAIE = { j: 1, b: .95, e: 9, pj: 12, pb: 12 }; der = jeu; mises = {}; D = null; main = null; sale = true; phase = 'mise'; if (total(der) > S.balance) der = null; commandes(); // on peut déjà rejouer pendant que les jetons bougent
    const court = allure === 'vite' || passe; passe = false;
    await Promise.all(MISES.filter(k => jeu[k]).map(async k => { if (gagne(k)) { await T.paie(k, Math.round(jeu[k] * PAIE[k])); await attends(court ? 250 : 700); if (n === tour && phase === 'mise' && !mises[k]) await T.encaisse(k); } else if (rendu(k)) { await attends(500); if (n === tour && !mises[k]) await T.encaisse(k); } else await T.prend(k); }));
    if (n === tour && net > 0 && x >= 9) Kit.pieces(q('.tc-resultat'), null, 18); await attends(court ? 700 : 1300); if (n === tour && phase === 'mise') { q('.tc-resultat').classList.remove('on'); if (!total(mises)) dit(f.g === 'e' ? 'Égalité' : NOM[f.g] + ' gagne', 'Rejoue, ou change de case'); }
  }

  /* ---------- messages du serveur ---------- */
  function etat(d) {
    E = d; der = d.der && total(d.der) <= S.balance ? d.der : null; perles(); equite(); if (d.neuf) { czToast('Nouveau sabot : les 416 cartes sont remélangées.', 'info'); Sons.joue('melange', { v: .8 }); if (phase === 'mise') { commandes(); return; } }
    tour++; attente.clear(); T.vide(); eteint(); sale = false; mises = {}; D = null; phase = 'mise';
    if (d.donne) { D = d.donne; mises = Object.assign({}, D.mises); MISES.forEach(k => T.fixeMise(k, mises[k] || 0)); T.fixe('j', D.j.slice(0, 2)); T.fixe('b', D.b.slice(0, 2)); ['j', 'b'].forEach(c => { if (D[c].length > 2 && D[c][2]) T.fixe(c + '3', [D[c][2]]); }); marque(); deroule(true); } else { aide(); commandes(); }
  }
  const recoit = {
    'ba-etat': etat,
    'ba-donne': d => { if (d.sabot) { E = d.sabot; perles(); equite(); czToast('Le sabot était presque vide : les 416 cartes sont remélangées.', 'info'); Sons.joue('melange', { v: .8 }); } if (phase !== 'envoi') return; D = d; E.reste = d.reste; mises = Object.assign({}, d.mises); deroule(false); },
    'ba-cartes': majD, 'ba-fin': f => { const ok = finAttendue; finAttendue = null; if (ok) ok(f); },
    'ba-refus': () => { if (phase === 'envoi') { phase = 'mise'; commandes(); } }
  };

  Jeux.monte('ba', {
    html: `
      <div class="cz-stage ba-scene"><div class="ba-table"></div><div class="ba-voile" aria-hidden="true"></div>
        <div class="ba-but" role="status"></div><canvas class="ba-carte" aria-label="Carte à soulever avec le doigt"></canvas><div class="ba-doigt" aria-hidden="true">${Kit.icone('main', 30)}<span>Tire le coin</span></div>
        <div class="ba-haut"><div class="ba-perles" role="img"></div><button type="button" class="ba-allure" data-son="bascule" aria-label="Changer la façon de découvrir les cartes"></button></div>
        <div class="tc-resultat" role="status"></div></div>
      <div class="cz-controls"><div class="cz-panel ba-mise"></div></div>
      <div class="cz-cta tc-barre"><p class="ba-aide">Le total le plus proche de 9 gagne. Mise sur Joueur ou sur Banque.</p><div class="tc-rapide"></div><div class="tc-cmd"></div></div>
      <div class="cz-panel tc-carte"><h4>Historique du sabot</h4><div class="ba-comptes"></div><div class="ba-glisse"><div class="ba-route"></div></div></div>
      <details class="tc-pli"><summary>${Kit.icone('regle', 20)}Le baccara en une minute</summary><ul>
        <li><b>Deux mains :</b> Joueur à gauche, Banque à droite. Ce sont juste des noms : tu peux miser sur l'une ou sur l'autre, contre le casino.</li>
        <li><b>Points :</b> l'As vaut 1, les cartes de 2 à 9 leur valeur, le 10 et les figures 0. On ne garde que le dernier chiffre : 7 et 8 font 15, donc 5.</li>
        <li><b>8 ou 9 d'entrée :</b> la donne s'arrête tout de suite.</li>
        <li><b>3e carte du Joueur :</b> il tire de 0 à 5, il garde ses cartes à 6 ou 7.</li>
        <li><b>3e carte de la Banque :</b> si le Joueur n'a pas tiré, même règle. Sinon elle tire toujours de 0 à 2, à 3 sauf si le Joueur a tiré un 8, à 4 s'il a tiré de 2 à 7, à 5 s'il a tiré de 4 à 7, à 6 s'il a tiré 6 ou 7. Tu n'as rien à décider, tout est automatique.</li>
        <li><b>Égalité :</b> les mises sur Joueur et Banque sont rendues.</li>
        <li><b>Paire :</b> les deux premières cartes de la main ont la même valeur, par exemple deux Rois.</li></ul>
        <table class="ba-taux"><tr><th>Case</th><th>Paie</th><th>Retour moyen</th></tr><tr><td>Banque</td><td>0,95 pour 1</td><td>98,94 %</td></tr><tr><td>Joueur</td><td>1 pour 1</td><td>98,76 %</td></tr><tr><td>Paires</td><td>12 pour 1</td><td>97,11 %</td></tr><tr><td>Égalité</td><td>9 pour 1</td><td>95,16 %</td></tr></table></details>
      <details class="tc-pli"><summary>${Kit.icone('bouclier', 20)}Tirage vérifiable</summary><div class="tc-preuve"><p class="ba-sabot"></p><p>L'ordre des 416 cartes est fixé avant la première donne. Voici son empreinte SHA-256 :</p><code class="ba-hash"></code><div class="ba-vieux"></div><p>Change de sabot quand tu veux : la graine de l'ancien est révélée, son SHA-256 doit redonner l'empreinte. Mélange : pour k de 415 à 1, la carte k est échangée avec la carte ⌊HMAC-SHA256(graine, « baccara:k ») × (k + 1)⌋.</p><button type="button" class="tc-b ba-change">Changer de sabot</button></div></details>
      <div class="rank-card card"><h4>Classement en direct <small class="rankMe"></small></h4><div class="rankList"></div></div>`,
    init(e) {
      el = e; allure = ALLURE[memo('baAllure')] ? memo('baAllure') : 'main'; const IMG = '/img/ba/', lieu = (k, v) => { const P = PLAN[v], z = P[k]; return z && { x: z[0], y: z[1] + P.jeton[k], rayon: .2, depart: [z[0] * .6, -2.4], cote: k === 'b' || k === 'pb' ? -1 : 1 }; }, devant = (n, x, y, l) => [{ img: `${IMG}sabot-${n}.webp`, x, y, l }];
      T = TableCartes.cree(q('.ba-table'), { dos: 'ebene', zones: (n, v) => PLAN[v].zones[n] || null, mises: lieu, bascule: 1.05, vues: {
        v: { cadrageY: .62, ratio: 1.44, elevation: 57, focale: 60, cadre: 3, fond: IMG + 'table-v.webp', devant: devant('v', /*SV*/69.797, 0.199, 30.203/*SV*/), carte: PLAN.v.carte, jeton: .27, sabot: [1.02, 1.98, 205], defausse: [-1.16, 2.02, -10], banque: [0, 2.3] },
        h: { cadrageY: .5, ratio: .74, elevation: 54, focale: 60, cadre: 5.2, fond: IMG + 'table-h.webp', devant: devant('h', /*SH*/77.465, 0.000, 21.843/*SH*/), carte: PLAN.h.carte, jeton: .31, sabot: [1.92, 1.80, 212], defausse: [-2.08, 1.80, -14], banque: [0, 2.2] } } });
      MISES.forEach(k => { const b = zonesEl[k] = document.createElement('button'); b.type = 'button'; b.className = 'ba-zone ' + k; b.dataset.son = ''; b.onclick = () => pose(k); }); const d = zonesEl.dit = document.createElement('div'); d.className = 'ba-dit'; d.setAttribute('role', 'status'); placeZones();
      let v = T.vue; new ResizeObserver(() => { if (T.vue && T.vue !== v) { v = T.vue; placeZones(); } }).observe(q('.ba-table'));
      mise = Kit.mise(q('.ba-mise'), { id: 'baMise', defaut: 50, etiquette: 'Valeur du jeton' }); TableCartes.rapide(q('.tc-rapide'), mise);
      const suit = () => q('.tc-rapide').querySelectorAll('[data-v]').forEach(b => b.classList.toggle('on', +b.dataset.v === mise.valeur())); q('.tc-rapide').addEventListener('click', suit); q('.ba-mise').addEventListener('click', suit); q('.ba-mise').addEventListener('input', suit); suit();
      q('.tc-cmd').addEventListener('click', ev => { const b = ev.target.closest('button'); if (!b || b.disabled) return; const a = b.dataset.act; if (a === 'joue') joue(); else if (a === 'rejoue') rejoue(); else if (a === 'efface') efface(); else if (a === 'carte' && main && main.vue) main.vue.retourne(); else if (a === 'tout') { passe = true; if (main && main.vue) main.vue.retourne(); commandes(); } });
      q('.ba-allure').addEventListener('click', () => { const l = Object.keys(ALLURE); allure = l[(l.indexOf(allure) + 1) % 3]; memo('baAllure', allure); if (allure !== 'main' && main) { passe = true; if (main.vue) main.vue.retourne(); } commandes(); czToast(ALLURE[allure][1] + ' : ' + ALLURE[allure][2], 'info', 2200); });
      q('.ba-change').addEventListener('click', () => { if (phase === 'mise') Jeux.envoie('ba-sabot'); });
      Object.keys(recoit).forEach(ev => socket.on(ev, x => { if (ouvert) recoit[ev](x || {}); })); socket.on('connect', () => { if (ouvert) setTimeout(() => Jeux.envoie('ba-entre'), 900); });
    },
    ouvre() { ouvert = true; phase = 'charge'; commandes(); T.mesure(); placeZones(); Jeux.envoie('ba-entre'); if (allure === 'main' && !Kit.calme()) setTimeout(() => Souleve.prepare(q('.ba-carte')), 600); },
    ferme() { ouvert = false; tour++; if (main && main.vue) main.vue.coupe(); if (D) Jeux.envoie('ba-fin'); D = null; main = null; finAttendue = null; attente.clear(); q('.ba-scene').classList.remove('ba-souleve'); Souleve.efface(); T.vide(); },
    sync() { if (phase === 'mise') commandes(); }
  });
  window._ba = { T: () => T, etat: () => ({ phase, D, mises, main, allure, E }) }; // pour les tests
})();
