'use strict';
/* =====================================================================
   JEUX/GR.JS — les tickets à gratter (écran)
   Le serveur a déjà décidé et payé d'avance chaque ticket : ici on l'imprime, on le gratte et on montre ce qu'il vaut.
     1. Les cinq tickets : où sont les cases, ce qui est écrit dessous
     2. Le support : carton, dorure et couche d'argent en WebGL (ou en dessin simple en mode léger)
     3. Le grattage : le doigt, les copeaux, les cases découvertes
     4. La partie : l'étal, l'achat, l'enchaînement des tickets, les gains
   Toutes les positions sont en « unités de ticket » : 380 de large, 532 de haut.
   ===================================================================== */
(() => {
  const W = 380, H = 532, IMG = '/img/gr/';
  const grille = (x, y, w, h, gx, gy, c, l, r) => Array.from({ length: c * l }, (_, i) => ({ x: x + i % c * (w + gx), y: y + (i / c | 0) * (h + gy), w, h, r }));
  const rond = (x, y, r) => ({ x: x - r, y: y - r, w: 2 * r, h: 2 * r, r });
  const court = n => { n = Math.round(n); const f = (v, u) => (Math.floor(v * 10) / 10).toLocaleString('fr-FR') + ' ' + u; return n < 1e5 ? n.toLocaleString('fr-FR') : n < 1e6 ? f(n / 1e3, 'k') : n < 1e9 ? f(n / 1e6, 'M') : f(n / 1e9, 'Md'); };
  const plein = n => Math.round(n).toLocaleString('fr-FR');

  /* ---------- 1. Les cinq tickets ---------- */
  const LOT_LIGNE = [1, 3, 5, 2, 10, 25, 500, 100], LIGNES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
  const LOT_FLACON = [1, 2, 4, 8, 20, 50, 200, 1000], LOT_MOTS = [1, 5, 25, 250, 5000];
  const TK = {
    ec: { nom: 'Éclipse', phrase: 'Aligne trois soleils', allure: 'Des gains fréquents', gros: 500, encre: [.86, .87, .92], or: [1, .70, .31], fond: '#241a30',
      zones: grille(65, 114, 78, 78, 8, 8, 3, 3, 6), images: ['soleil', 'lune'] },
    fl: { nom: 'Les Flacons', phrase: 'Trois flacons identiques', allure: 'Équilibré', gros: 1000, encre: [.95, .80, .74], or: [1, .60, .43], fond: '#3a1230',
      zones: grille(33, 98, 100, 88, 7, 7, 3, 3, 9), images: [0, 1, 2, 3, 4, 5, 6, 7].map(i => 'fl' + i) },
    ho: { nom: 'L\'Horloger', phrase: 'Retrouve un numéro gagnant', allure: 'Équilibré', gros: 2000, encre: [.80, .86, .95], or: [1, .72, .33], fond: '#0d2347',
      zones: [rond(128, 166, 37), rond(252, 166, 37), ...grille(23, 232, 62, 84, 6, 6, 5, 2, 6)], images: [] },
    co: { nom: 'La Chambre forte', phrase: 'Trois montants, puis le cadran', allure: 'Rare et fort', gros: 2500, encre: [1, .80, .42], or: [1, .70, .28], fond: '#24262b',
      zones: [...grille(26, 326, 104, 64, 8, 8, 3, 2, 6), rond(190, 186, 42)], images: [] },
    ex: { nom: 'L\'Expédition', phrase: 'Douze lettres, six mots à finir', allure: 'Rare et fort', gros: 5000, encre: [.93, .86, .72], or: [1, .70, .31], fond: '#4a371f',
      zones: grille(25, 140, 50, 50, 6, 6, 6, 2, 25), images: [] }
  };
  const ORDRE = ['ec', 'fl', 'ho', 'co', 'ex'];
  const cx = z => z.x + z.w / 2, cy = z => z.y + z.h / 2;
  // boîtes des six mots de L'Expédition : deux colonnes, trois rangées
  const PLACE_MOTS = [[25, 262], [25, 303], [25, 344], [201, 344], [201, 303], [201, 262]], LB = 22, HB = 31;

  // texte centré qui rétrécit s'il dépasse
  function ecrit(c, s, x, y, taille, police, couleur, large = 999, aligne = 'center') {
    c.font = `${taille}px ${police}`; const l = c.measureText(s).width; if (l > large) c.font = `${taille * large / l}px ${police}`;
    c.textAlign = aligne; c.textBaseline = 'middle'; c.fillStyle = couleur; c.fillText(s, x, y);
  }
  const grave = (c, s, x, y, t, p, large) => { ecrit(c, s, x, y + 1.1, t, p, 'rgb(255 226 150 / .75)', large); ecrit(c, s, x, y, t, p, '#3a2206', large); }; // creusé dans l'or
  /** écrit et dessine tout ce qui change d'un ticket à l'autre ; m(x) = montant en jetons pour le multiplicateur x */
  const CONTENU = {
    ec(c, g, m, im) {
      TK.ec.zones.forEach((z, i) => { const s = 76; c.drawImage(im[g.c[i] ? 'soleil' : 'lune'], cx(z) - s / 2, cy(z) - s / 2, s, s); });
      const e = '#2c2036', p = 'GrEc';
      [0, 1, 2].forEach(i => { ecrit(c, m(LOT_LIGNE[i]), 347, 153.5 + 86 * i, 15, p, e, 36); ecrit(c, m(LOT_LIGNE[3 + i]), 104 + 86 * i, 390, 16, p, e, 68); });
      ecrit(c, m(500), 347, 390, 15, p, '#f6dc9c', 36); ecrit(c, m(100), 33, 390, 15, p, '#f6dc9c', 36);
    },
    fl(c, g, m, im) {
      TK.fl.zones.forEach((z, i) => { const s = 84; c.drawImage(im['fl' + g.c[i]], cx(z) - s / 2, z.y + 2, s, s); });
      LOT_FLACON.forEach((l, i) => ecrit(c, m(l), 82 + i % 4 * 84, 420 + (i >> 2) * 55, 15.5, 'GrFl', i === 7 ? '#ffd9b8' : '#f3dccf', 40));
    },
    ho(c, g, m) {
      g.g.forEach((n, i) => ecrit(c, String(n), i ? 252 : 128, 167.5, 38, 'GrHo', '#0a1c3c'));
      g.n.forEach((n, i) => { const z = TK.ho.zones[i + 2]; ecrit(c, String(n), cx(z), z.y + 30, 30, 'GrHo', '#0a1c3c'); ecrit(c, m(g.l[i]), cx(z), z.y + 69, 15, 'GrHo', '#6b4a12', 54); });
    },
    co(c, g, m) {
      g.c.forEach((v, i) => { const z = TK.co.zones[i]; grave(c, m(v), cx(z), cy(z) + .5, 31, 'GrCo', 82); });
      ecrit(c, '×' + g.k, 190, 188, 42, 'GrCo', '#f7d58c');
    },
    ex(c, g, m) {
      g.lettres.forEach((l, i) => { const z = TK.ex.zones[i]; ecrit(c, l, cx(z), cy(z) + 2, 34, 'GrEx', '#2d2015'); });
      g.mots.forEach((mot, k) => { const [x, y] = PLACE_MOTS[k]; [...mot].forEach((l, i) => {
        c.fillStyle = 'rgb(250 238 205 / .82)'; c.strokeStyle = '#4a3620'; c.lineWidth = .7; c.beginPath(); c.rect(x + i * LB, y, LB, HB); c.fill(); c.stroke(); ecrit(c, l, x + i * LB + LB / 2, y + HB / 2 + 1.500, 20, 'GrEx', 'rgb(45 32 21 / .58)');
      }); });
      LOT_MOTS.forEach((l, i) => {
        const x = 21 + i * 68.2, fort = i === 4; c.fillStyle = fort ? '#1d4148' : 'rgb(250 238 205 / .85)'; c.strokeStyle = '#2d2015'; c.lineWidth = .8; c.beginPath(); c.roundRect(x, 392, 65, 48, 5); c.fill(); c.stroke();
        ecrit(c, `${i + 2} mots`, x + 32.5, 406, 14, 'GrEx', fort ? '#e9d6a5' : '#5b4024'); ecrit(c, m(l), x + 32.5, 426, 20, 'GrEx', fort ? '#ffe2a0' : '#2d2015', 58);
      });
    }
  };

  /* ---------- 2. Le support ---------- */
  const IMGS = {}; // images déjà demandées
  const charge = (nom, ext = '.webp') => IMGS[nom] || (IMGS[nom] = new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => { delete IMGS[nom]; ko(new Error('image ' + nom)); }; i.src = IMG + nom + ext; }));
  const POLICES = {};
  const police = t => POLICES[t] || (POLICES[t] = new FontFace('Gr' + t[0].toUpperCase() + t[1], `url(${IMG}p-${t}.woff2)`).load().then(f => { document.fonts.add(f); }).catch(() => {}));
  async function matiere(t) { // tout ce qu'il faut pour imprimer le ticket t
    const L = ['impr-' + t, 'plan-' + t, ...TK[t].images], I = await Promise.all([...L.map(n => charge(n)), police(t)]); const o = {}; L.forEach((n, i) => { o[n] = I[i]; }); return o;
  }
  function imprime(ticket, im) { // l'impression complète du ticket, avec son contenu
    const c = document.createElement('canvas'); c.width = 760; c.height = 1064; const g = c.getContext('2d'); g.drawImage(im['impr-' + ticket.t], 0, 0, 760, 1064); g.scale(2, 2); CONTENU[ticket.t](g, ticket.g, x => court(x * ticket.mise), im); return c;
  }

  const VS = `#version 300 es
  in vec2 a;out vec2 u;out vec2 q;uniform vec4 b;uniform float f;void main(){q=mix(b.xy,b.zw,a);u=q/vec2(${W}.,${H}.);gl_Position=vec4(u.x*2.-1.,f*(u.y*2.-1.),0,1);}`;
  const BRUIT = `float h1(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
  float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}`;
  // pose la couche d'argent sur une case (rectangle arrondi)
  const FS_ZONE = `#version 300 es
  precision highp float;in vec2 u;in vec2 q;out vec4 o;uniform vec4 z;uniform float r;void main(){vec2 d=abs(q-z.xy-z.zw*.5)-z.zw*.5+r;float s=length(max(d,0.))+min(max(d.x,d.y),0.)-r;float a=smoothstep(.7,-.7,s);o=vec4(a,a,0,1);}`;
  // un coup d'ongle : une capsule aux bords en poils, étirés dans le sens du geste
  const FS_TRAIT = `#version 300 es
  precision highp float;in vec2 u;in vec2 q;out vec4 o;uniform vec4 s;uniform vec3 k;${BRUIT}
  void main(){vec2 pa=q-s.xy,ba=s.zw-s.xy;float L=dot(ba,ba),t=L>0.?clamp(dot(pa,ba)/L,0.,1.):0.;float d=length(pa-ba*t);vec2 v=L>.04?normalize(ba):vec2(1,0);
  float poil=n2(vec2(dot(q,vec2(-v.y,v.x))*1.15+k.y*17.,dot(q,v)*.055+k.y*5.)),gr=n2(q*.8+k.y*3.);float a=smoothstep(1.,.66,d/k.x+(poil-.5)*.85+(gr-.5)*.3)*k.z;o=vec4(a,0,0,0);}`;
  const FS = `#version 300 es
  precision highp float;in vec2 u;in vec2 q;out vec4 o;uniform sampler2D tB,tP,tM;uniform vec2 uT;uniform vec3 uL,uA,uO;${BRUIT}
  // la pièce autour du ticket, vue dans le métal : de grandes lampes floues en biais sur un plafond sombre
  float ba(float d,float c,float l){d=(d-c)/l;return exp(-d*d);}
  float env(vec2 r,float b){float d=dot(r,vec2(.80,.60));return .15+.15*smoothstep(.9,-.9,r.y)+1.05*ba(d,-.25,.09+b*.38)+.55*ba(d,.21,.045+b*.30)+.40*ba(d,.52,.03+b*.25)+.35*ba(d,-.66,.05+b*.3);}
  float M(vec2 p){return texture(tM,p).r;}
  void main(){
    vec2 px=1./vec2(${W}.,${H}.),p=(u-.5)*vec2(.62,.87);vec3 b=pow(texture(tB,u).rgb,vec3(2.2));
    float orr=texture(tP,vec2(u.x,clamp(u.y,.002,.998)*.5)).r,enc=texture(tP,vec2(u.x,.5+clamp(u.y,.002,.998)*.5)).r;
    vec4 mk=texture(tM,u);float m=mk.r,zo=mk.g;
    float gl=uL.z*exp(-dot(q-uL.xy,q-uL.xy)/5200.);
    // carton couché : grain très fin, reflet satiné
    vec2 N=uT+(vec2(n2(q*1.9),n2(q*1.9+31.))-.5)*.035;
    vec3 col=b*(.90+.22*env(N*1.3+p,.8)+.12*gl)*.97+.010*env(N*2.+p,.2)+vec3(.012)*gl;
    // dorure à chaud : légèrement en creux, reflets nets
    float ox=texture(tP,vec2(u.x+px.x*.7,u.y*.5)).r-texture(tP,vec2(u.x-px.x*.7,u.y*.5)).r,oy=texture(tP,vec2(u.x,(u.y+px.y*.7)*.5)).r-texture(tP,vec2(u.x,(u.y-px.y*.7)*.5)).r;
    vec2 No=uT+vec2(ox,oy)*.16+(vec2(n2(q*.09),n2(q*.09+9.))-.5)*.05+(vec2(n2(q*2.4),n2(q*2.4+9.))-.5)*.012;float eo=env(No*2.2+p,.12);
    vec3 dor=uO*uO*(.06+1.02*eo+.9*gl)+vec3(1.,.93,.8)*pow(max(eo-.55,0.),2.)*.62;col=mix(col,dor,orr);
    if(zo>.003){
      float e=(n2(q*1.5)-.5)*.62+(n2(q*4.7)-.5)*.38,f=smoothstep(.36,.60,m+e*.8*(1.-abs(m*2.-1.)));
      // traces d'argent restées dans le papier, et ombre portée par l'épaisseur de la couche
      float tr=(1.-f)*zo*(.006+.055*smoothstep(.5,.85,n2(q*.45)*n2(q*1.6+4.)*1.9));vec3 gris=uA*uA*.42;col=mix(col,gris,tr);
      float so=max(M(u-px*vec2(1.1,1.7)),M(u-px*vec2(2.,3.)));col*=1.-.5*(1.-f)*zo*smoothstep(.35,.9,so);
      vec2 g=vec2(M(u+vec2(px.x,0.)*1.1)-M(u-vec2(px.x,0.)*1.1),M(u+vec2(0.,px.y)*1.1)-M(u-vec2(0.,px.y)*1.1));
      vec2 c=floor(q*2.6);vec2 Na=uT+(vec2(h1(c),h1(c+17.))-.5)*.045+(vec2(n2(q*.07),n2(q*.07+7.))-.5)*.05-g*.42;vec2 ra=Na*2.+p;float ea=env(ra,.15);
      float ec=pow(h1(c+3.),22.)*smoothstep(.25,.0,abs(fract(h1(c+5.)+dot(ra,vec2(1.9,2.7)))-.5));
      vec3 me=uA*uA*(.13+1.08*ea+.55*gl)+uA*ec*(.9+1.6*gl);float k=enc*2.;me=mix(me*.20+.006,me,smoothstep(.45,1.,k))*mix(1.,1.18,clamp(k-1.,0.,1.));
      float bord=f*(1.-smoothstep(.55,.97,m));me=mix(me,vec3(.60,.59,.57)*(.5+.6*ea),bord*.55);col=mix(col,me,f);
    }
    col=col/(1.+.16*col)*1.12;o=vec4(pow(clamp(col,0.,1.),vec3(1./2.2)),1.);}`;

  function supportGL(cv) {
    const gl = cv.getContext('webgl2', { alpha: false, antialias: false, premultipliedAlpha: false, powerPreference: 'low-power' }); if (!gl) return null;
    const prog = fs => { const p = gl.createProgram(); [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, fs]].forEach(([t, s]) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); gl.attachShader(p, o); }); gl.bindAttribLocation(p, 0, 'a'); gl.linkProgram(p); const c = {}; return { p, u: n => c[n] || (c[n] = gl.getUniformLocation(p, n)) }; };
    let A, Z, T, tB, tP, tM, fb;
    try { A = prog(FS); Z = prog(FS_ZONE); T = prog(FS_TRAIT); } catch (e) { console.error('Tickets :', e); return null; }
    const v = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, v); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const tex = () => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]].forEach(([k, x]) => gl.texParameteri(gl.TEXTURE_2D, k, x)); return t; };
    tB = tex(); tP = tex(); tM = tex(); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 760, 1064, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tM, 0);
    const rect = (P, x0, y0, x1, y1, f) => { gl.uniform4f(P.u('b'), x0, y0, x1, y1); gl.uniform1f(P.u('f'), f); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); };
    const masque = () => { gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, 760, 1064); gl.enable(gl.BLEND); };
    let enc = [1, 1, 1], or = [1, .7, .3], dernier = '';
    return {
      gl: true, perdu: () => gl.isContextLost(),
      taille(w, h) { cv.width = w; cv.height = h; },
      pose(t, base, plan) {
        enc = TK[t].encre; or = TK[t].or; gl.bindTexture(gl.TEXTURE_2D, tB); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, base);
        if (dernier !== t) { gl.bindTexture(gl.TEXTURE_2D, tP); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, plan); dernier = t; }
        masque(); gl.colorMask(true, true, true, true); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); gl.useProgram(Z.p); gl.blendFunc(gl.ONE, gl.ONE);
        TK[t].zones.forEach(z => { gl.uniform4f(Z.u('z'), z.x, z.y, z.w, z.h); gl.uniform1f(Z.u('r'), z.r); rect(Z, z.x - 2, z.y - 2, z.x + z.w + 2, z.y + z.h + 2, 1); });
      },
      trait(x0, y0, x1, y1, r, gr, force, z) { // z : rester dans cette case
        masque(); if (z) { gl.enable(gl.SCISSOR_TEST); gl.scissor(z.x * 2 - 4, z.y * 2 - 4, z.w * 2 + 8, z.h * 2 + 8); } gl.colorMask(true, false, false, false); gl.useProgram(T.p); gl.blendFunc(gl.ZERO, gl.ONE_MINUS_SRC_COLOR); gl.uniform4f(T.u('s'), x0, y0, x1, y1); gl.uniform3f(T.u('k'), r, gr, force); const m = r * 1.6;
        rect(T, Math.min(x0, x1) - m, Math.min(y0, y1) - m, Math.max(x0, x1) + m, Math.max(y0, y1) + m, 1); gl.colorMask(true, true, true, true); gl.disable(gl.SCISSOR_TEST);
      },
      dessine(o) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, cv.width, cv.height); gl.disable(gl.BLEND); gl.useProgram(A.p);
        [tB, tP, tM].forEach((t, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); }); gl.activeTexture(gl.TEXTURE0); gl.uniform1i(A.u('tB'), 0); gl.uniform1i(A.u('tP'), 1); gl.uniform1i(A.u('tM'), 2);
        gl.uniform2f(A.u('uT'), o.tx, o.ty); gl.uniform3f(A.u('uL'), o.lx, o.ly, o.lf); gl.uniform3f(A.u('uA'), ...enc); gl.uniform3f(A.u('uO'), ...or); rect(A, 0, 0, W, H, -1);
      }
    };
  }
  function support2D(cv) { // mode léger : même ticket, dessiné simplement
    const g = cv.getContext('2d'), f = document.createElement('canvas'), k = f.getContext('2d'); let base = null; f.width = 760; f.height = 1064;
    return {
      taille(w, h) { cv.width = w; cv.height = h; }, perdu: () => false,
      pose(t, b, plan) {
        base = b; k.setTransform(2, 0, 0, 2, 0, 0); k.globalCompositeOperation = 'source-over'; k.clearRect(0, 0, W, H); k.save(); k.beginPath(); TK[t].zones.forEach(z => k.roundRect(z.x, z.y, z.w, z.h, z.r)); k.clip();
        const c = TK[t].encre.map(v => v * 255), d = k.createLinearGradient(0, 90, W, 480); [.62, .92, .70, 1, .66, .88].forEach((v, i) => d.addColorStop(i / 5, `rgb(${c.map(x => x * v | 0)})`)); k.fillStyle = d; k.fillRect(0, 0, W, H);
        k.globalCompositeOperation = 'hard-light'; k.drawImage(plan, 0, plan.height / 2, plan.width, plan.height / 2, 0, 0, W, H); k.restore();
      },
      trait(x0, y0, x1, y1, r, gr, force, z) {
        if (z) { k.clearRect(z.x - 1, z.y - 1, z.w + 2, z.h + 2); return; }
        k.globalCompositeOperation = 'destination-out'; k.lineCap = 'round'; k.strokeStyle = '#000'; const a = Math.atan2(y1 - y0, x1 - x0) + Math.PI / 2, n = Math.ceil(r / 1.6);
        for (let i = -n; i <= n; i++) { const v = i / n; if (Math.abs(v) > .7 && Math.random() < .5) continue; const d = v * r; k.lineWidth = 2.6 + Math.random(); k.beginPath(); k.moveTo(x0 + Math.cos(a) * d, y0 + Math.sin(a) * d); k.lineTo(x1 + Math.cos(a) * d + .1, y1 + Math.sin(a) * d); k.stroke(); }
      },
      dessine() { if (!base) return; g.drawImage(base, 0, 0, cv.width, cv.height); g.drawImage(f, 0, 0, cv.width, cv.height); }
    };
  }

  /* ---------- 3. Le grattage ---------- */
  const J = { ouvert: false, phase: 'etal', choix: 0, pos: 0, nb: 1, lot: null, k: 0, res: [], tk: null, faites: null, zones: [], doigt: null, tx: 0, ty: 0, vx: 0, vy: 0, lx: 190, ly: 180, lf: 0, vit: 0, copeaux: [], raf: 0, sale: true, son: null, gen: 0, tables: null, hash: '', enCours: null, preuve: null, hist: [], anime: false, occupe: false, vite: false, gagne: false };
  let el, sup, m; const q = s => el.querySelector(s), son = (n, o) => { try { return Sons.joue(n, o); } catch (e) { return null; } }, calme = () => Kit.calme(), leger = () => document.documentElement.classList.contains('leger');
  const dors = ms => new Promise(r => setTimeout(r, ms));
  const GLISSE = 'cubic-bezier(.32,.72,0,1)';

  function choisitSupport() { // WebGL si possible, sinon dessin simple ; le mode léger peut changer entre deux parties
    const veut = !leger(); if (sup && !!sup.gl === (veut && !J.sansGL) && !sup.perdu()) return;
    const neuf = q('.gr-toile').cloneNode(false); q('.gr-toile').replaceWith(neuf); sup = veut && !J.sansGL ? supportGL(neuf) : null; if (!sup) { if (veut) J.sansGL = true; const n2 = neuf.cloneNode(false); neuf.replaceWith(n2); sup = support2D(n2); }
    J.dim = null;
  }
  function mesure() { // le ticket prend toute la place disponible
    const b = q('.gr-table'), w0 = b.clientWidth, h0 = b.clientHeight; if (!w0 || !h0) return;
    const w = Math.round(Math.max(236, Math.min((h0 - 112) / 1.4, w0 - 20, 470))), h = Math.round(w * 1.4), cle = w0 + 'x' + h0; if (J.dim === cle) return; J.dim = cle; J.w = w; J.u = w / W;
    el.style.setProperty('--w', w + 'px'); el.style.setProperty('--u', (w / W).toFixed(4) + 'px'); const d = Math.min(2, devicePixelRatio || 1); sup.taille(Math.min(860, Math.round(w * d)), Math.min(1204, Math.round(h * d)));
    const c = q('.gr-copeaux'), dc = Math.min(1.5, devicePixelRatio || 1); c.width = w0 * dc; c.height = h0 * dc; c.k = dc; J.sale = true;
  }
  const pt = e => { const r = J.rect || (J.rect = q('.gr-toile').getBoundingClientRect()); return [(e.clientX - r.left) / r.width * W, (e.clientY - r.top) / r.height * H]; };
  const zoneDe = (x, y) => J.zones.find(z => x > z.x - 8 && x < z.x + z.w + 8 && y > z.y - 8 && y < z.y + z.h + 8);

  function prepareZones() { // chaque case est suivie par un petit quadrillage : 60 % des points touchés = découverte
    J.zones = TK[J.tk.t].zones.map((z, i) => { const P = [], n = 7; for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) { const x = z.x + z.w * (a + .5) / n, y = z.y + z.h * (b + .5) / n; if (Math.hypot(Math.max(0, Math.abs(x - cx(z)) - z.w / 2 + z.r), Math.max(0, Math.abs(y - cy(z)) - z.h / 2 + z.r)) <= z.r) P.push([x, y, 0]); } return Object.assign({ i, P, n: 0, ok: false }, z); });
  }
  const RAYON = 12.5;
  function gratte(x0, y0, x1, y1, r = RAYON, force = .92, muet) {
    sup.trait(x0, y0, x1, y1, r, J.graineTrait, force); J.sale = true; let touche = 0;
    const dx = x1 - x0, dy = y1 - y0, L = dx * dx + dy * dy, R2 = r * r * .8;
    for (const z of J.zones) {
      if (z.ok || Math.max(x0, x1) + r < z.x || Math.min(x0, x1) - r > z.x + z.w || Math.max(y0, y1) + r < z.y || Math.min(y0, y1) - r > z.y + z.h) continue;
      for (const p of z.P) { if (p[2]) continue; const t = L ? Math.max(0, Math.min(1, ((p[0] - x0) * dx + (p[1] - y0) * dy) / L)) : 0, a = p[0] - x0 - dx * t, b = p[1] - y0 - dy * t; if (a * a + b * b < R2) { p[2] = 1; z.n++; touche++; } }
      if (!muet && z.n >= z.P.length * .6) finitZone(z);
    }
    if (touche) copeaux(x1, y1, dx, dy, Math.min(7, 1 + touche + Math.sqrt(L) * .12)); return touche;
  }
  function finitZone(z) { // le reste de la case se décolle tout seul
    if (z.ok) return; z.ok = true; const g = J.gen, n = Math.ceil(z.h / 15), dur = calme() ? 0 : 150, t0 = performance.now(); let fait = 0;
    const pas = t => { if (g !== J.gen) return; const vise = dur ? Math.min(n, Math.ceil((t - t0) / dur * n)) : n; while (fait < vise) { const y = z.y + (fait + .5) * z.h / n; for (let k = 0; k < 2; k++) sup.trait(z.x - 6, y, z.x + z.w + 6, y, 15, (z.i * 7 + fait) % 50 / 50, 1, sup.gl && z); fait++; } J.sale = true; if (fait < n) requestAnimationFrame(pas); else sup.trait(cx(z), cy(z), cx(z), cy(z), Math.hypot(z.w, z.h), .3, 1, z); };
    pas(t0 + 1); copeaux(cx(z), cy(z), 0, 0, 9, z); retiens(); revele(z);
  }
  // les cases déjà grattées survivent à une actualisation de la page
  const cleTk = () => 'gr-' + J.tk.id, retiens = () => { try { localStorage.setItem(cleTk(), J.zones.map(z => (z.ok ? 1 : 0)).join('')); } catch (e) {} };

  /* copeaux : petits rubans d'argent enroulés qui sautent et tombent */
  function copeaux(x, y, dx, dy, n, z) {
    if (calme() || J.copeaux.length > 150) return; const c = TK[J.tk.t].encre, O = J.origine || (J.origine = (() => { const a = q('.gr-table').getBoundingClientRect(), b = q('.gr-toile').getBoundingClientRect(); return [b.left - a.left, b.top - a.top]; })()), v = Math.hypot(dx, dy) || 1;
    for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, sx = z ? x + (Math.random() - .5) * z.w : x + Math.cos(a) * 9, sy = z ? y + (Math.random() - .5) * z.h : y + Math.sin(a) * 9;
      J.copeaux.push({ x: O[0] + sx * J.u, y: O[1] + sy * J.u, vx: dx / v * 60 + (Math.random() - .5) * 150, vy: dy / v * 40 - 40 - Math.random() * 110, a, va: (Math.random() - .5) * 16, f: Math.random() * 6.283, vf: 7 + Math.random() * 14, l: 1.6 + Math.random() * Math.random() * 6.5, e: .7 + Math.random() * 1.5, c, t: 0 }); }
  }
  function dessineCopeaux(dt) {
    const c = q('.gr-copeaux'), g = c.getContext('2d'), k = c.k || 1, h = c.height / k; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height);
    J.copeaux = J.copeaux.filter(p => p.y < h + 12 && p.t < 3);
    for (const p of J.copeaux) {
      p.t += dt; p.vy += 760 * dt; p.vx *= 1 - 1.7 * dt; p.vy *= 1 - 1.5 * dt; p.x += (p.vx + Math.sin(p.f) * 26) * dt; p.y += p.vy * dt; p.a += p.va * dt; p.f += p.vf * dt;
      const s = Math.sin(p.f), ec = Math.abs(s) * .85 + .15, L = s > 0 ? .55 + .6 * s * s : .28; g.setTransform(k * Math.cos(p.a), k * Math.sin(p.a), -k * Math.sin(p.a) * ec, k * Math.cos(p.a) * ec, p.x * k, p.y * k);
      g.fillStyle = `rgb(${p.c.map(v => Math.min(255, v * v * 255 * L + 18) | 0)})`; g.beginPath(); g.moveTo(-p.l, -p.e); g.quadraticCurveTo(0, -p.e * 2.4, p.l, -p.e * .4); g.lineTo(p.l * .8, p.e); g.quadraticCurveTo(0, -p.e * .3, -p.l, p.e * .7); g.fill();
    }
  }

  /* la boucle d'affichage : lumière, inclinaison, copeaux, son du geste */
  let avant = 0;
  function boucle(t) {
    J.raf = requestAnimationFrame(boucle); const dt = Math.min(.05, (t - avant) / 1000 || .016); avant = t; if (J.phase !== 'gratte' || document.hidden) return;
    const c = calme(), D = J.doigt, bx = c ? 0 : Math.sin(t / 2300) * .045 + (J.gx || 0), by = c ? 0 : Math.cos(t / 3100) * .035 + (J.gy || 0);
    const vx = D ? (D.x / W - .5) * .15 : bx, vy = D ? (D.y / H - .5) * .13 : by, r = 1 - Math.exp(-dt * 7), ax = J.tx, ay = J.ty; J.tx += (vx - J.tx) * r; J.ty += (vy - J.ty) * r;
    J.lf += ((D ? 1 : 0) - J.lf) * (1 - Math.exp(-dt * 9)); if (D) { J.lx += (D.x - J.lx) * Math.min(1, dt * 22); J.ly += (D.y - J.ly) * Math.min(1, dt * 22); }
    if (!c && !J.anime) q('.gr-incline').style.transform = `rotateX(${(-J.ty * 62).toFixed(2)}deg) rotateY(${(J.tx * 62).toFixed(2)}deg)`;
    J.tic = (J.tic || 0) + 1; if (J.sale || J.lf > .02 || (!c && Math.abs(J.tx - ax) + Math.abs(J.ty - ay) > .00012 && J.tic % 2 === 0)) { sup.dessine({ tx: J.tx, ty: J.ty, lx: J.lx, ly: J.ly, lf: J.lf }); J.sale = false; }
    if (J.copeaux.length || J.reste) { J.reste = J.copeaux.length; dessineCopeaux(dt); }
    J.vit *= Math.exp(-dt * 11); if (J.son) { const v = Math.min(1, J.vit / 520); if (Math.abs(v - (J.volSon || 0)) > .02) { J.son.volume(v * .95, 40); J.son.vitesse(.86 + v * .34); J.volSon = v; } }
  }
  const demarre = () => { if (!J.raf) { avant = performance.now(); J.raf = requestAnimationFrame(boucle); } }, arrete = () => { cancelAnimationFrame(J.raf); J.raf = 0; };

  function branche() { // le doigt (ou la souris) sur le ticket
    const p = q('.gr-porte'), piece = q('.gr-piece'); let actif = null;
    const place = e => { const r = J.boite || (J.boite = q('.gr-table').getBoundingClientRect()); piece.style.transform = `translate(${e.clientX - r.left}px, ${e.clientY - r.top}px) translate(-24%, -80%) rotate(${J.doigt ? -16 : -8}deg)`; };
    const bouge = e => {
      if (e.pointerType === 'mouse') { piece.classList.toggle('la', J.phase === 'gratte' && !J.occupe); place(e); }
      if (actif !== e.pointerId || !J.doigt) return; const L = e.getCoalescedEvents ? e.getCoalescedEvents() : []; if (!L.length) L.push(e);
      for (const x of L) { const [a, b] = pt(x), d = J.doigt, dist = Math.hypot(a - d.x, b - d.y); if (dist < .8) continue; const n = gratte(d.x, d.y, a, b), dt = Math.max(4, x.timeStamp - d.t); if (n || surArgent(a, b)) J.vit = Math.max(J.vit, dist / dt * 1000); d.x = a; d.y = b; d.t = x.timeStamp; }
    };
    const lache = e => { if (actif === e.pointerId) { actif = null; J.doigt = null; } };
    p.addEventListener('pointerdown', e => {
      if (J.phase !== 'gratte' || J.occupe || !J.tk || J.fini || (e.pointerType === 'mouse' && e.button)) return; J.rect = J.origine = J.boite = null; e.preventDefault(); try { p.setPointerCapture(e.pointerId); } catch (x) {}
      const [x, y] = pt(e); actif = e.pointerId; J.graineTrait = Math.random(); J.doigt = { x, y, t: e.timeStamp }; J.lx = x; J.ly = y; gratte(x, y, x + .5, y + .5); if (e.pointerType === 'mouse') place(e); q('.gr-astuce').classList.add('parti'); lanceSon();
    });
    p.addEventListener('pointermove', bouge); p.addEventListener('pointerup', lache); p.addEventListener('pointercancel', lache); p.addEventListener('pointerleave', () => piece.classList.remove('la'));
    p.addEventListener('contextmenu', e => e.preventDefault());
    addEventListener('deviceorientation', e => { if (!J.ouvert || e.beta == null) return; J.gx = Math.max(-.1, Math.min(.1, (e.gamma || 0) / 260)); const b = e.beta - 42; J.gy = Math.max(-.08, Math.min(.08, b / 380)); });
    addEventListener('resize', () => { if (J.ouvert) { J.dim = J.rect = J.origine = J.boite = null; mesure(); rangeEtal(); } });
    addEventListener('scroll', () => { J.rect = J.origine = J.boite = null; }, { passive: true });
  }
  const surArgent = (x, y) => { const z = zoneDe(x, y); return z && !z.ok; };
  function lanceSon() { if (!J.son) try { J.son = Sons.boucle('grattage', { v: 0 }); J.volSon = 0; } catch (e) {} }
  function coupeSon() { if (J.son) { J.son.stop(120); J.son = null; } }

  /* ---------- Ce qui se passe quand une case est découverte ---------- */
  const fx = (x, y, w, h, r, classe, html = '', d = 0) => { const e = document.createElement('div'); e.className = 'gr-e ' + classe; e.style.cssText = `--x:${x};--y:${y};--l:${w};--h:${h};--r:${r};--d:${d}ms`; e.innerHTML = html; q('.gr-fx').append(e); return e; };
  const entoure = (z, d = 0) => fx(z.x, z.y, z.w, z.h, z.r, 'gr-anneau', '', d);
  function revele(z) {
    const t = J.tk, g = t.g, ok = i => J.zones[i].ok; J.nRev = (J.nRev || 0) + 1; if (!J.muet) son('ticket_revele', { v: .55, demi: [0, 2, 4, 5, 7, 9, 11, 12][Math.min(7, J.nRev - 1)] }); if (navigator.vibrate && !J.auto) try { navigator.vibrate(7); } catch (e) {}
    const bravo = () => { if (!J.bravo) { J.bravo = true; son('gemme', { v: .7 }); } };
    if (t.t === 'ec') LIGNES.forEach((l, k) => {
      if (J.vus.has(k) || !l.every(i => ok(i) && g.c[i])) return; J.vus.add(k); bravo(); l.forEach((i, n) => { const c = J.zones[i]; entoure(c, n * 90); fx(c.x, c.y, c.w, c.h, c.r, 'gr-saute', `<img src="${IMG}soleil.webp" alt="">`, n * 90); });
      const lots = [[326, 140, 42, 26], [326, 226, 42, 26], [326, 312, 42, 26], [65, 377, 78, 25], [151, 377, 78, 25], [237, 377, 78, 25], [326, 377, 42, 25], [12, 377, 42, 25]][k]; fx(...lots, 5, 'gr-anneau gr-lot', '', 330);
    });
    if (t.t === 'fl') { const s = g.c[z.i], M = J.zones.filter(c => c.ok && g.c[c.i] === s); if (M.length === 3) { bravo(); M.forEach((c, n) => { entoure(c, n * 90); fx(c.x, c.y, c.w, c.h, c.r, 'gr-saute', `<img src="${IMG}fl${s}.webp" alt="">`, n * 90); }); fx(24 + s % 4 * 84, 394 + (s >> 2) * 55, 80, 50, 8, 'gr-anneau gr-lot', '', 330); } }
    if (t.t === 'ho') g.n.forEach((n, i) => { const k = g.g.indexOf(n); if (k < 0 || J.vus.has(i) || !ok(i + 2) || !ok(k)) return; J.vus.add(i); bravo(); entoure(J.zones[k]); entoure(J.zones[i + 2], 140); });
    if (t.t === 'co') { const n = {}; J.zones.forEach(c => { if (c.ok && c.i < 6) (n[g.c[c.i]] = n[g.c[c.i]] || []).push(c); }); const M = Object.values(n).find(x => x.length === 3); if (M && !J.vus.has('m')) { J.vus.add('m'); bravo(); M.forEach((c, k) => entoure(c, k * 90)); } if (M && ok(6) && !J.vus.has('k')) { J.vus.add('k'); entoure(J.zones[6], 260); } }
    if (t.t === 'ex') {
      const l = g.lettres[z.i]; g.mots.forEach((mot, k) => { const [x, y] = PLACE_MOTS[k]; [...mot].forEach((c, i) => { if (c === l) fx(x + i * LB, y, LB, HB, 0, 'gr-lettre', l, i * 28); }); if (!J.vus.has(k) && [...mot].every(c => g.lettres.includes(c) && ok(g.lettres.indexOf(c)))) { J.vus.add(k); fx(x, y, mot.length * LB, HB, 3, 'gr-anneau', '', 260); son('gemme', { v: .5, demi: J.vus.size * 2 }); q('.gr-fx').querySelectorAll('.gr-lot').forEach(e => e.remove()); if (J.vus.size >= 2) fx(21 + (J.vus.size - 2) * 68.2, 392, 65, 48, 5, 'gr-anneau gr-lot', '', 200); } });
    }
    if (J.zones.every(c => c.ok)) finitTicket();
  }

  /* ---------- 4. La partie ---------- */
  const mise = () => m.valeur(), choix = () => ORDRE[J.choix], prix = () => mise() * J.nb;
  const envoie = (ev, o) => Jeux.envoie('gr-' + ev, o || {});
  function phase(p) { J.phase = p; el.dataset.phase = p; if (p === 'gratte') { demarre(); if (scrollY > 4) scrollTo(0, 0); } else { arrete(); coupeSon(); J.copeaux = []; q('.gr-piece').classList.remove('la'); } bouton(); }
  function bouton() {
    const b = q('.gr-b1'), s = q('.gr-b2'), n = J.nb, met = (e, h, off) => { if (e.dataset.h !== h) { e.dataset.h = h; e.innerHTML = h; } e.disabled = !!off; };
    s.dataset.garde = 'non'; b.dataset.garde = J.phase === 'gratte' && J.fini && J.k >= J.lot.length - 1 ? 'oui' : 'non'; // seul le rachat est protégé des appuis trop rapides (garde-tap.js)
    if (J.phase === 'etal') { const p = prix(), trop = p > S.balance || !mise(); met(b, `<span>${n > 1 ? `Acheter ${n} tickets` : 'Acheter ce ticket'}</span><small>${mise() ? Kit.montant(p) : 'Choisis un prix'}</small>`, trop || J.occupe); s.classList.add('hidden'); return; }
    const reste = J.lot ? J.lot.length - J.k - 1 : 0; s.classList.remove('hidden');
    if (!J.fini) { met(b, '<span>Tout gratter</span>', J.occupe); if (reste > 0) met(s, `<span>Ouvrir les ${reste + 1}</span>`, J.occupe); else s.classList.add('hidden'); }
    else if (reste > 0) { met(b, `<span>Ticket suivant</span><small>encore ${reste}</small>`, J.occupe); met(s, `<span>Ouvrir les ${reste}</span>`, J.occupe); }
    else { const p = J.tk.mise * J.lot.length; met(b, `<span>${J.lot.length > 1 ? `Racheter ${J.lot.length} tickets` : 'Encore un'}</span><small>${Kit.montant(p)}</small>`, J.occupe || p > S.balance); met(s, '<span>Changer</span>', J.occupe); }
  }
  function etalTexte() {
    const t = choix(), T = TK[t], tb = J.tables && J.tables[t]; q('.gr-nom').textContent = T.nom; q('.gr-phrase').textContent = T.phrase; document.documentElement.dataset.ticket = t;
    const p = tb ? tb.lots.reduce((a, l) => a + l[1], 0) : 0; q('.gr-infos').innerHTML = `<span>Gros lot <b>×${plein(T.gros)}</b></span><span>${T.allure}</span>` + (p ? `<span>1 sur ${(1e6 / p).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} gagne</span>` : '');
    el.querySelectorAll('.gr-points i').forEach((e, i) => e.classList.toggle('on', i === J.choix)); lots();
  }
  function lots() {
    const t = J.phase === 'etal' || !J.tk ? choix() : J.tk.t, tb = J.tables && J.tables[t]; if (!tb) return; const v = mise() || 0, dit = n => (n < 1e4 ? plein(n) : n < 1e6 ? plein(Math.round(n / 100) * 100) : plein(n));
    q('.gr-lots').innerHTML = tb.lots.slice().reverse().map(([x, p], i) => `<li${i ? '' : ' class="gros"'}><b>×${plein(x)}</b><span>${v ? Kit.montant(x * v) : ''}</span><small>1 ticket sur ${dit(Math.round(1e6 / p) || 1).replace(/^1$/, '1')}</small></li>`).join('');
    q('.gr-rtp').textContent = `Sur un très grand nombre de tickets, ${(tb.rtp * 100).toLocaleString('fr-FR', { maximumFractionDigits: 2 })} % du prix revient aux joueurs.`;
  }
  function rangeEtal(duree) { // présentoir : les tickets tournent autour de celui du milieu
    const L = el.querySelectorAll('.gr-carte'), w = q('.gr-etal').clientWidth, c = L[0].offsetWidth || 200, pas = Math.min(c * .74, w * .36); L.forEach((e, i) => { const d = i - J.pos, a = Math.abs(d), s = Math.sign(d); e.style.transitionDuration = duree === 0 ? '0s' : ''; e.style.transform = `translate(-50%, 0) translateX(${(s * (Math.min(a, 1) * pas + Math.max(0, a - 1) * pas * .55)).toFixed(1)}px) translateZ(${(-Math.min(a, 3) * 90).toFixed(1)}px) rotateY(${(-Math.max(-1, Math.min(1, d)) * 34).toFixed(1)}deg)`; e.style.zIndex = 20 - Math.round(a * 4); e.style.setProperty('--n', Math.min(1, a * .55).toFixed(3)); e.classList.toggle('on', i === J.choix); });
  }
  function vers(i) { i = Math.max(0, Math.min(4, i)); if (i !== J.choix) son('carte_glisse', { v: .5 }); J.choix = i; J.pos = i; rangeEtal(); etalTexte(); try { localStorage.setItem('gr-choix', ORDRE[i]); } catch (e) {} matiere(ORDRE[i]).catch(() => {}); }
  function brancheEtal() {
    const z = q('.gr-etal'); let d = null;
    z.addEventListener('pointerdown', e => { d = { x: e.clientX, p: J.pos, t: performance.now(), b: 0, c: e.target.closest('.gr-carte') }; try { z.setPointerCapture(e.pointerId); } catch (x) {} });
    z.addEventListener('pointermove', e => { if (!d) return; const dx = e.clientX - d.x; d.b = Math.max(d.b, Math.abs(dx)); if (d.b < 6) return; J.pos = Math.max(-.35, Math.min(4.35, d.p - dx / 150)); rangeEtal(0); });
    const fin = e => { if (!d) return; const D = d; d = null; const dx = e.clientX - D.x, v = dx / Math.max(1, performance.now() - D.t); if (D.b < 6) { if (D.c && e.type === 'pointerup') { const i = +D.c.dataset.i; if (i === J.choix) achete(); else vers(i); } return; } vers(Math.round(J.pos - (Math.abs(v) > .35 ? Math.sign(v) * .5 : 0))); };
    z.addEventListener('pointerup', fin); z.addEventListener('pointercancel', fin);
    z.addEventListener('keydown', e => { if (e.key === 'ArrowLeft') vers(J.choix - 1); if (e.key === 'ArrowRight') vers(J.choix + 1); });
  }

  function achete(t, prixU, nb) {
    if (J.occupe) return; t = t || choix(); prixU = prixU || mise(); nb = nb || J.nb; if (!prixU) return czToast('Choisis un prix.'); if (prixU * nb > S.balance) { son('refus'); return czToast('Tu n\'as pas assez de jetons.'); }
    J.occupe = true; J.gen++; bouton(); son('clic'); envoie('achete', { t, mise: prixU, nb }); clearTimeout(J.garde); J.garde = setTimeout(() => { if (J.occupe && J.attend) { J.occupe = J.attend = false; bouton(); } }, 5000); J.attend = true;
  }
  async function recoit(L, reprise) { // les tickets arrivent du serveur
    J.attend = false; clearTimeout(J.garde); J.lot = L; J.k = 0; J.res = L.map(() => null); J.vite = false; choisitSupport(); phase('gratte'); await presente(0, reprise);
  }
  const pastilles = () => { q('.gr-suite').innerHTML = J.lot && J.lot.length > 1 ? J.lot.map((t, i) => `<i class="${J.res[i] == null ? (i === J.k ? 'la' : '') : J.res[i] > 0 ? 'or' : 'non'}"></i>`).join('') : ''; };
  const dit = (h, classe = '') => { const e = q('.gr-dit'); e.className = 'gr-dit ' + classe; e.innerHTML = h; };

  async function presente(k, reprise) { // un ticket sort de la fente et vient se poser
    const g = ++J.gen, t = J.lot[k]; J.k = k; J.tk = t; J.fini = false; J.bravo = false; J.muet = false; J.nRev = 0; J.vus = new Set(); J.occupe = true; J.doigt = null; J.copeaux = []; J.graineTrait = Math.random();
    bouton(); pastilles(); lots(); el.style.setProperty('--fond', TK[t.t].fond); document.documentElement.dataset.ticket = t.t; q('.gr-fx').innerHTML = ''; q('.gr-astuce').classList.add('parti'); dit('');
    let im; try { im = await matiere(t.t); } catch (e) { if (g !== J.gen) return; czToast('Une image n\'a pas pu se charger, réessaie.'); J.occupe = false; return retourEtal(); } if (g !== J.gen) return;
    mesure(); prepareZones(); sup.pose(t.t, imprime(t, im), im['plan-' + t.t]); q('.gr-serie').className = 'gr-serie s-' + t.t; q('.gr-serie').textContent = 'N° ' + String(t.serie).replace(/(\d{3})$/, ' $1') + '-' + String(t.i + 1).padStart(2, '0');
    let avantRef = ''; try { avantRef = localStorage.getItem(cleTk()) || ''; } catch (e) {} J.muet = true; J.zones.forEach((z, i) => { if (avantRef[i] === '1') { z.ok = true; sup.trait(cx(z), cy(z), cx(z), cy(z), Math.hypot(z.w, z.h), .3, 1, z); } });
    J.tx = 0; J.ty = .05; sup.dessine({ tx: J.tx, ty: J.ty, lx: 0, ly: 0, lf: 0 }); J.sale = true; await sortie(J.vite || reprise);
    if (g !== J.gen) return; J.rect = J.origine = J.boite = null; J.occupe = false; const vues = J.zones.filter(z => z.ok); if (vues.length) vues.forEach(z => { if (!J.fini) revele(z); }); J.muet = false; bouton();
    if (!J.fini && !J.vite) { q('.gr-astuce').classList.toggle('parti', vues.length > 0 || J.dejaGratte); dit(`<small>${TK[t.t].phrase}</small>`); }
  }
  async function sortie(vite) {
    const b = q('.gr-bouge'), v = q('.gr-voie'); J.anime = true; q('.gr-incline').style.transform = ''; b.getAnimations().forEach(a => a.cancel());
    if (calme()) { await b.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180 }).finished.catch(() => {}); J.anime = false; return; }
    if (vite) { son('carte_glisse', { v: .45 }); await b.animate([{ transform: 'translateY(-70%) rotateX(38deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 260, easing: GLISSE }).finished.catch(() => {}); J.anime = false; return; }
    v.classList.add('coupe'); el.classList.add('gr-imprime'); son('carte_glisse', { v: .6, vitesse: .7 }); [120, 300, 470].forEach(d => son('bascule', { v: .28, delai: d / 1000, vitesse: .8 }));
    await b.animate([{ transform: 'translateY(calc(-100% - 40px))' }, { transform: 'translateY(-78%)', offset: .24, easing: 'ease-out' }, { transform: 'translateY(-76%)', offset: .32 }, { transform: 'translateY(-46%)', offset: .54, easing: 'ease-out' }, { transform: 'translateY(-44%)', offset: .62 }, { transform: 'translateY(-14%)', offset: .9, easing: 'ease-out' }, { transform: 'translateY(-12.500%)' }], { duration: 640, easing: 'ease-in-out', fill: 'forwards' }).finished.catch(() => {});
    v.classList.remove('coupe'); son('ticket_dechire', { v: .7 }); await b.animate([{ transform: 'translateY(-12.500%)' }, { transform: 'translateY(-9%) rotateX(-20deg) rotateZ(-1.600deg)', offset: .3, easing: 'ease-out' }, { transform: 'none' }], { duration: 430, easing: GLISSE }).finished.catch(() => {});
    b.getAnimations().forEach(a => a.cancel()); el.classList.remove('gr-imprime'); J.anime = false;
  }
  async function depart(gagne) { // le ticket gratté quitte la table : vers le solde s'il gagne, sur le côté sinon
    J.anime = true; const b = q('.gr-bouge'), d = calme() ? 120 : J.vite ? 240 : 330; q('.gr-incline').style.transform = '';
    if (!calme()) son('whoosh_leger', { v: .35 }); await b.animate([{ transform: 'none', opacity: 1 }, gagne ? { transform: 'translate(34%, -86%) scale(.34) rotateZ(7deg)', opacity: 0 } : { transform: 'translate(-92%, 24%) rotateZ(-15deg)', opacity: 0 }], { duration: d, easing: 'cubic-bezier(.5,0,.9,.4)', fill: 'forwards' }).finished.catch(() => {}); J.anime = false;
  }

  function finitTicket() { // toutes les cases sont découvertes : on règle et on montre le résultat
    if (J.fini) return; J.fini = true; J.doigt = null; J.dejaGratte = true; const t = J.tk; J.res[J.k] = t.gain; pastilles(); try { localStorage.removeItem(cleTk()); } catch (e) {} envoie('gratte', { ids: [t.id] });
    if (t.gain > 0) {
      dit('<span>Gagné</span> <b>0</b>' + Kit.icone('jeton'), 'gain'); Kit.compte(q('.gr-dit b'), 0, t.gain, Math.min(1500, 420 + t.mult * 14)); q('.gr-incline').classList.add('beau'); setTimeout(() => q('.gr-incline').classList.remove('beau'), 1500);
      if (!J.vite) { son(t.mult < 3 ? 'gain_petit' : t.mult < 10 ? 'gain_moyen' : t.mult < 50 ? 'gain_gros' : 'gain_enorme', { delai: .12 }); if (t.mult >= 2) Kit.pieces(q('.gr-dit'), null, Math.min(24, 5 + Math.round(Math.log2(t.mult) * 3))); if (t.mult >= 50) grandGain(t.gain, t.mult); }
    } else { dit('Pas de lot cette fois', 'rien'); if (!J.vite) son('perte', { v: .7 }); }
    if (!J.vite && J.k === J.lot.length - 1 && J.lot.length > 1) bilan(); bouton();
  }
  function bilan() { const g = J.res.reduce((a, x) => a + (x || 0), 0), p = J.tk.mise * J.lot.length, n = J.res.filter(x => x > 0).length; dit(`<span>${n ? `${n} ticket${n > 1 ? 's' : ''} gagnant${n > 1 ? 's' : ''} :` : 'Aucun gagnant'}</span> ${g ? `<b>${plein(g)}</b>${Kit.icone('jeton')}` : ''}<small>pour ${plein(p)} joués</small>`, g > p ? 'gain' : g ? '' : 'rien'); }
  function grandGain(gain, mult) { // le grand moment : la salle s'éteint, le montant s'allume
    const e = q('.gr-grand'); e.innerHTML = `<div><small>${TK[J.tk.t].nom}, ×${plein(mult)}</small><b>0</b><span>jetons</span></div>`; e.classList.add('on'); Kit.compte(e.querySelector('b'), 0, gain, 1900); son('pieces_pluie', { delai: .5, v: .8 }); const g = J.gen; clearTimeout(J.tGrand); J.tGrand = setTimeout(() => { if (g === J.gen || true) e.classList.remove('on'); }, 4200);
  }

  async function toutGratter(rapide) { // la pièce passe toute seule sur les cases restantes
    if (J.occupe || J.fini) return; const g = J.gen; J.occupe = J.auto = true; bouton(); q('.gr-astuce').classList.add('parti'); lanceSon();
    const Z = J.zones.filter(z => !z.ok), piece = q('.gr-piece'), r = q('.gr-table').getBoundingClientRect(), k = q('.gr-toile').getBoundingClientRect(); J.origine = null;
    if (calme()) { for (const z of Z) { if (g !== J.gen) break; gratteTout(z); await dors(35); } }
    else {
      const T = rapide ? 420 / Z.length : Math.max(80, Math.min(170, 1500 / Z.length)); piece.classList.add('la');
      for (const z of Z) {
        if (g !== J.gen) break; if (z.ok) continue; J.graineTrait = Math.random(); const n = 5, P = []; for (let i = 0; i <= n; i++) P.push([z.x + (i % 2 ? z.w * .94 : z.w * .06), z.y + z.h * (.08 + .84 * i / n)]);
        const t0 = performance.now(); let a = P[0], s = 0; await new Promise(ok => { const pas = t => { if (g !== J.gen || z.ok) return ok(); const v = Math.min(1, (t - t0) / T) * n; while (s < Math.min(n, Math.ceil(v))) { const f = Math.min(1, v - s), b = [P[s][0] + (P[s + 1][0] - P[s][0]) * f, P[s][1] + (P[s + 1][1] - P[s][1]) * f]; J.doigt = { x: b[0], y: b[1] }; J.vit = 480; gratte(a[0], a[1], b[0], b[1], 13); a = b; if (f < 1) break; s++; a = P[s]; }
          piece.style.transform = `translate(${k.left - r.left + a[0] * J.u}px, ${k.top - r.top + a[1] * J.u}px) translate(-24%, -80%) rotate(-16deg)`; if (v >= n) { gratteTout(z); return ok(); } requestAnimationFrame(pas); }; requestAnimationFrame(pas); });
      }
    }
    if (g === J.gen) { J.occupe = J.auto = false; J.doigt = null; piece.classList.remove('la'); bouton(); }
  }
  const gratteTout = z => { if (!z.ok) { z.P.forEach(p => { p[2] = 1; }); z.n = z.P.length; finitZone(z); } };

  async function suivant() { if (J.occupe) return; J.occupe = true; bouton(); const g = J.gen; await depart(J.res[J.k] > 0); if (g !== J.gen) return; q('.gr-grand').classList.remove('on'); await presente(J.k + 1); }
  async function toutOuvrir() { // enchaîne tous les tickets restants, très vite ; un appui sur le bouton suffit pour l'arrêter
    if (J.occupe) return; J.vite = true; J.muet = false;
    while (J.vite && J.phase === 'gratte') {
      if (!J.fini) { await toutGratter(true); if (!J.vite || J.phase !== 'gratte') return; await dors(J.res[J.k] > 0 ? 520 : 170); }
      if (J.k >= J.lot.length - 1) break; const g = J.gen; J.occupe = true; bouton(); const bon = J.res[J.k] > 0; if (bon) son('piece', { v: .5 }); await depart(bon); if (g !== J.gen || !J.vite) return; await presente(J.k + 1);
    }
    J.vite = false; if (J.phase !== 'gratte' || !J.lot) return; const g = J.res.reduce((a, x) => a + (x || 0), 0), p = J.tk.mise * J.lot.length, x = g / p; bilan(); bouton();
    if (g > p) { son(x < 3 ? 'gain_petit' : x < 10 ? 'gain_moyen' : 'gain_gros'); Kit.pieces(q('.gr-dit'), null, 14); } else if (!g) son('perte'); const beau = Math.max(...J.lot.map(t => t.mult)); if (beau >= 50) { son('gain_enorme'); grandGain(beau * J.tk.mise, beau); }
  }
  function retourEtal() { J.gen++; J.occupe = false; J.vite = false; J.lot = null; J.tk = null; J.fini = false; q('.gr-grand').classList.remove('on'); phase('etal'); etalTexte(); requestAnimationFrame(() => rangeEtal(0)); }

  function historique() { q('.gr-hist').innerHTML = J.hist.length ? J.hist.slice(0, 14).map(h => `<span class="${h.mult ? 'g' : ''}"><img src="${IMG}carte-${h.t}.webp" alt="${TK[h.t].nom}">${h.mult ? '×' + plein(h.mult) : 'rien'}</span>`).join('') : '<p>Tes derniers tickets s\'afficheront ici.</p>'; }
  function equite() {
    const p = J.preuve; q('.gr-equite').innerHTML = `<p>Le contenu des tickets est fixé avant l'achat. L'empreinte ci-dessous est le scellé de la prochaine série ; la clé qui l'ouvre est donnée quand tu as tout gratté.</p><dl><dt>Prochaine série, empreinte</dt><dd>${J.hash || '…'}</dd>${J.enCours ? `<dt>Série en main (${J.enCours.nb}), empreinte</dt><dd>${J.enCours.hash}</dd>` : ''}${p ? `<dt>Dernière série (${p.nb}), empreinte</dt><dd>${p.hash}</dd><dt>Sa clé</dt><dd>${p.graine}</dd><dt>Nombres tirés sur un million</dt><dd>${p.tirages.map(plein).join(' · ')}</dd>` : ''}</dl><p>Pour vérifier : SHA-256 de la clé redonne l'empreinte. Le nombre du ticket n vient de HMAC-SHA256(clé, « ticket:n ») en comptant à partir de 0, et se lit dans la table des lots en partant du plus petit.</p>`;
  }

  /* ---------- Branchements ---------- */
  socket.on('gr-etat', o => { J.tables = o.tables; J.hash = o.hash; J.enCours = o.enCours; J.preuve = o.preuve; J.hist = o.hist || []; if (!el) return; etalTexte(); historique(); equite(); if (J.ouvert && o.tickets.length && (J.phase === 'etal' || !J.lot)) { J.occupe = true; recoit(o.tickets, true); } else if (J.ouvert && J.phase === 'gratte' && !o.tickets.length && !J.fini) retourEtal(); });
  socket.on('gr-tickets', o => { J.hash = o.hash; J.enCours = o.enCours; if (el && J.ouvert) { equite(); recoit(o.tickets); } });
  socket.on('gr-refus', () => { J.occupe = J.attend = false; if (el) { son('refus'); bouton(); } });
  socket.on('gr-regle', o => { if (o.preuve) { J.preuve = o.preuve; J.enCours = null; } if (J.lot) o.ids.forEach(id => { const t = J.lot.find(x => x.id === id); if (t && !t.vu) { t.vu = true; J.hist.unshift({ t: t.t, mise: t.mise, mult: t.mult }); } }); if (el) { historique(); equite(); } if (o.auto && J.ouvert && J.lot) { czToast(o.gain ? `Tickets restants encaissés : ${plein(o.gain)} jetons.` : 'Tes tickets restants ont été ouverts.'); retourEtal(); } });

  Jeux.monte('gr', {
    html: `
    <section class="cz-stage gr-scene">
      <div class="gr-fond"></div>
      <div class="gr-etal" tabindex="0" aria-label="Choix du ticket">${ORDRE.map((t, i) => `<div class="gr-carte" data-i="${i}"><img src="${IMG}carte-${t}.webp" alt="${TK[t].nom}" draggable="false"></div>`).join('')}</div>
      <div class="gr-fiche"><h3 class="gr-nom"></h3><p class="gr-phrase"></p><div class="gr-infos"></div><div class="gr-points">${ORDRE.map(() => '<i></i>').join('')}</div></div>
      <div class="gr-table">
        <div class="gr-voie"><div class="gr-porte"><div class="gr-bouge"><div class="gr-incline"><div class="gr-ombre"></div><div class="gr-tranche"></div><div class="gr-tranche b"></div><div class="gr-forme"><canvas class="gr-toile"></canvas><span class="gr-serie"></span><div class="gr-lueur"></div></div><div class="gr-fx"></div></div></div></div></div>
        <img class="gr-fente" src="${IMG}fente.webp" alt="" draggable="false">
        <div class="gr-astuce"><span>${Kit.icone('main')} Gratte avec ${matchMedia('(pointer: coarse)').matches ? 'le doigt' : 'la pièce'}</span></div>
        <canvas class="gr-copeaux"></canvas><img class="gr-piece" src="/img/kit/piece-pile.webp" alt="" draggable="false">
        <div class="gr-pied"><div class="gr-suite"></div><div class="gr-dit" role="status" aria-live="polite"></div></div>
        <div class="gr-grand"></div>
      </div>
    </section>
    <div class="cz-controls">
      <div class="cz-panel gr-achat"><div id="grMise"></div><div class="cz-seg gr-nb" role="group" aria-label="Nombre de tickets">${[1, 5, 10].map(n => `<button type="button" data-n="${n}"${n === 1 ? ' class="on"' : ''}>${n === 1 ? '1 ticket' : n + ' tickets'}</button>`).join('')}</div></div>
    </div>
    <div class="cz-cta gr-cta"><button type="button" class="cz-btn cz-btn--ghost cz-btn--xl gr-b2 hidden"></button><button type="button" class="cz-btn cz-btn--gold cz-btn--xl gr-b1"></button></div>
    <div class="cz-panel card gr-panneau"><h4>Les lots de ce ticket</h4><ul class="gr-lots"></ul><p class="gr-rtp"></p></div>
    <div class="cz-panel card gr-panneau"><h4>Tes derniers tickets</h4><div class="gr-hist"></div></div>
    <details class="ja-fair"><summary>${Kit.icone('cadenas')} Équité</summary><div class="gr-equite"></div></details>
    <div class="rank-card card"><h4>Classement en direct <small class="rankMe"></small></h4><div class="rankList"></div></div>`,
    init(e) {
      el = e; m = Kit.mise(q('#grMise'), { id: 'grPrix', defaut: 10, etiquette: 'Prix du ticket', onChange() { bouton(); lots(); } });
      try { const c = ORDRE.indexOf(localStorage.getItem('gr-choix')); if (c >= 0) J.choix = J.pos = c; } catch (x) {}
      q('.gr-nb').addEventListener('click', x => { const b = x.target.closest('button'); if (!b) return; J.nb = +b.dataset.n; q('.gr-nb').querySelectorAll('button').forEach(o => o.classList.toggle('on', o === b)); bouton(); });
      q('.gr-b1').onclick = () => { if (J.phase === 'etal') achete(); else if (!J.fini) toutGratter(); else if (J.k < J.lot.length - 1) suivant(); else { const t = J.tk, n = J.lot.length; if (t.mise * n > S.balance) return czToast('Tu n\'as pas assez de jetons.'); J.occupe = true; bouton(); const g = J.gen; q('.gr-grand').classList.remove('on'); depart(J.res[J.k] > 0).then(() => { if (g !== J.gen) return; J.occupe = false; achete(t.t, t.mise, n); }); } };
      q('.gr-b2').onclick = () => { if (J.fini && J.k >= J.lot.length - 1) retourEtal(); else toutOuvrir(); };
      q('.gr-grand').onclick = () => q('.gr-grand').classList.remove('on');
      branche(); brancheEtal(); historique();
    },
    ouvre() {
      J.ouvert = true; J.lot = null; J.tk = null; J.fini = false; J.occupe = false; J.vite = false; J.gen++; phase('etal'); choisitSupport(); etalTexte(); envoie('etat'); matiere(choix()).catch(() => {}); requestAnimationFrame(() => { rangeEtal(0); mesure(); });
    },
    ferme() { J.ouvert = false; J.vite = false; J.gen++; J.doigt = null; arrete(); coupeSon(); clearTimeout(J.garde); q('.gr-grand').classList.remove('on'); delete document.documentElement.dataset.ticket; },
    sync() { if (J.ouvert) bouton(); },
    /** fabrique l'image d'un ticket neuf pour l'étal (utilisé par l'atelier, pas par le jeu) */
    async vignette(t, g, mise_, traits) { const im = await matiere(t), c = document.createElement('canvas'); c.width = 760; c.height = 1064; const s = supportGL(c); s.pose(t, imprime({ t, mise: mise_ || 50, g }, im), im['plan-' + t]); (traits || []).forEach(x => s.trait(...x)); s.dessine({ tx: .02, ty: .03, lx: 0, ly: 0, lf: 0 }); return c.toDataURL('image/png'); }
  });
})();
