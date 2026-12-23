/* =====================================================================
   PHENIX-ASTRES.JS — les symboles bonus vivants (WebGL)
   Chaque bonus est un vrai astre calculé image par image, posé sous la case :
   0 soleil · 1 géante rouge (mystère) · 2 supernova bleue (mystère jackpot)
   3 trou noir (le vortex) · 4, 5, 6 étoiles MINI, MINOR, MAJOR · 7 flammes d'un symbole gagnant
   Leur couronne déborde de la case. Sans WebGL, les images fixes prennent le relais.
   ===================================================================== */
const PH_GLSL = `precision highp float;uniform float K,T,S,F,O;varying vec2 u;
float h(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float n(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fb(vec3 p){float a=.54,s=0.;for(int i=0;i<4;i++){s+=a*n(p);p=p*2.07+3.1;a*=.5;}return s;}
float f2(vec3 p){return .62*n(p)+.38*n(p*2.2+4.);}
// étoile : surface en fusion + couronne de flammes. a sombre, b moyen, c clair, d blanc chaud, e couronne
vec4 etoile(vec3 a,vec3 b,vec3 c,vec3 d,vec3 e,float feu){float r=length(u),t=T*.55;vec2 q=u/max(r,1e-3);float k=max(r-1.,0.);vec3 col=vec3(0.);float al=0.;
  float w=f2(vec3(q*2.4,S+t*.35)),l=fb(vec3(q*(3.2+w*1.6),S+r*1.9-t*1.5));float fl=smoothstep(.30,.95,l+.34-k*(1.75-.6*feu));float ha=exp(-k*4.6);
  col=mix(e,c,clamp(fl*1.1-k*1.1,0.,1.))*(fl*1.5)+e*ha*.95;col+=d*exp(-k*20.)*.9;al=clamp(fl*.95+ha*.85,0.,1.);float bord=smoothstep(2.05,1.35,r);col*=bord;al*=bord;
  if(r<1.02){float z=sqrt(max(0.,1.-r*r));vec3 p=vec3(u,z);float A=t*.25+S;p.xz=mat2(cos(A),-sin(A),sin(A),cos(A))*p.xz;float g=f2(p*2.5+S+t*.15);float m=fb(p*3.1+vec3(g*2.2,g*1.7-t*.12,S));float gr=n(p*15.+g*4.+t*.4);float v=m*.95+gr*.16;
    vec3 s=mix(a,b,smoothstep(.26,.52,v));s=mix(s,c,smoothstep(.48,.70,v));s=mix(s,d,smoothstep(.68,.90,v));s*=.62+.62*pow(z,.5);s+=e*pow(1.-z,2.6)*1.2+d*pow(1.-z,7.)*.7;float m2=smoothstep(1.02,.985,r);col=mix(col,s,m2);al=max(al,m2);}
  return vec4(col,al);}
// sphère d'énergie : verre sombre, arcs électriques qui partent d'un cœur qui explose
vec4 plasma(vec3 a,vec3 b,vec3 c,vec3 d){float r=length(u),t=T;vec2 q=u/max(r,1e-3);float k=max(r-1.,0.);float ha=exp(-k*5.)*(.65+.35*sin(t*2.2+S));vec3 col=b*ha*1.1;float al=ha*.85*smoothstep(1.9,1.2,r);col*=smoothstep(1.9,1.2,r);
  if(r<1.02){float z=sqrt(max(0.,1.-r*r));vec3 p=vec3(u,z);float g=fb(p*2.3+vec3(S,t*.25,-t*.18));vec3 s=mix(a,b*.55,smoothstep(.38,.85,g))*(.40+.75*r);
    float arcs=0.;for(int i=0;i<3;i++){float fi=float(i);float x=f2(vec3(q*(1.7+fi*.9),r*(1.6+fi)-t*(.9+.35*fi)+S+fi*9.));arcs+=pow(1.-abs(x*2.-1.),13.+fi*7.)*(1.25-fi*.25);}s+=(b*1.5+c*.38)*arcs*(1.1-.5*r);
    float bt=1.+.16*sin(t*3.+S);float ex=exp(-r*(5.2/bt)),ry=pow(.5+.5*sin(atan(u.y,u.x)*7.+f2(vec3(q*2.,t))*5.+t*.7),7.);s+=d*ex*1.7+mix(b*1.4,d,.35)*ry*exp(-r*3.2)*.65;
    s+=b*pow(1.-z,2.2)*1.3+c*pow(1.-z,6.)*.9;vec2 y=u-vec2(-.36,.46);s+=vec3(1.)*exp(-dot(y*vec2(1.,1.9),y*vec2(1.,1.9))*17.)*.62;y=u-vec2(.30,-.72);s+=c*exp(-dot(y*vec2(.9,3.),y*vec2(.9,3.))*12.)*.35;
    float m=smoothstep(1.02,.985,r);col=mix(col,s,m);al=max(al,m);}
  return vec4(col,al);}
// trou noir vu de trois quarts : disque d'accrétion en spirale, anneau de photons, un côté plus brillant (effet Doppler)
vec4 trou(){vec2 p=mat2(.94,-.34,.34,.94)*u;vec2 q=vec2(p.x,p.y/.66);float R=length(q),r=length(p),t=T;float an=atan(q.y,q.x),lg=log(max(R,.05));float ar=an+lg*2.7+t*(1.5+.7/max(R,.3));
  vec2 cs=vec2(cos(ar),sin(ar));float g=fb(vec3(cs*2.4,lg*3.2+t*.55+S)),br=.5+.5*cos(ar*2.+g*3.4),fin=n(vec3(cs*7.,lg*9.+t*1.1));float ds=smoothstep(.40,.56,R)*smoothstep(1.95,.75,R);
  float I=ds*(.16+1.35*pow(br,1.9)*g*1.7+.26*fin*g);I*=1.05+.75*q.x/max(R,.3);I*=mix(1.65,.75,smoothstep(.5,1.6,R));
  vec3 col=mix(vec3(.55,.05,.02),vec3(1.,.38,.06),smoothstep(.10,.55,I));col=mix(col,vec3(1.,.80,.42),smoothstep(.45,1.0,I));col=mix(col,vec3(1.,.97,.90),smoothstep(.95,1.7,I));col=mix(col,vec3(.50,.30,1.),smoothstep(1.05,1.8,R)*.55)*I*1.55;float al=clamp(I*1.5,0.,1.);
  float an2=exp(-pow((R-.475)*17.,2.));col+=vec3(1.,.90,.70)*an2*1.5;al=max(al,an2);float nr=smoothstep(.46,.41,R);col=mix(col,vec3(.004,.001,.006),nr);al=max(al,nr);float om=smoothstep(1.7,.6,R)*.72;return vec4(col,max(al,om));}
void main(){vec4 c;
  if(K<.5)c=etoile(vec3(.50,.07,.00),vec3(1.,.36,.02),vec3(1.,.74,.16),vec3(1.,.97,.78),vec3(1.,.40,.05),1.);
  else if(K<1.5)c=plasma(vec3(.13,.00,.02),vec3(.95,.05,.12),vec3(1.,.50,.40),vec3(1.,.93,.80));
  else if(K<2.5)c=plasma(vec3(.01,.01,.15),vec3(.18,.20,1.),vec3(.56,.74,1.),vec3(1.,.90,.66));
  else if(K<3.5)c=trou();
  else if(K<4.5)c=etoile(vec3(.00,.13,.07),vec3(.02,.46,.24),vec3(.22,.88,.50),vec3(.85,1.,.86),vec3(.06,.80,.42),.4);
  else if(K<5.5)c=etoile(vec3(.02,.08,.30),vec3(.08,.28,.82),vec3(.36,.66,1.),vec3(.90,.97,1.),vec3(.14,.44,1.),.5);
  else c=etoile(vec3(.22,.00,.20),vec3(.68,.05,.55),vec3(1.,.42,.85),vec3(1.,.92,.96),vec3(.95,.12,.75),.7);
  if(K>6.5){float r=length(u*vec2(1.,.92)+vec2(0.,.10)),t=T*1.1;vec2 q=u/max(r,1e-3);float l=fb(vec3(u.x*1.7,u.y*1.25-t*1.9,S+t*.3)),m=fb(vec3(u.x*3.6,u.y*2.6-t*3.1,S+7.));float v=smoothstep(.0,.62,l*1.05+m*.35-abs(r-.72)*.80-max(u.y-.9,0.)*.5-.24);vec3 f=mix(vec3(.85,.09,.0),vec3(1.,.50,.06),smoothstep(.2,.6,v));f=mix(f,vec3(1.,.92,.55),smoothstep(.55,1.,v));c=vec4(f*v*1.6,v*.9);}
  c.rgb=1.-exp(-c.rgb*1.45);float r=length(u);float f=F*exp(-r*r*.9);c.rgb+=vec3(1.,.93,.80)*f;c.a=max(c.a,min(1.,f));c.rgb=min(c.rgb,vec3(1.));float bd=smoothstep(2.1,1.9,max(abs(u.x),abs(u.y)));gl_FragColor=vec4(c.rgb*mix(c.a,1.,.35),c.a)*O*bd;}`;
const PhAstres = (() => {
  let gl, cv, U, grille, raf = 0, on = false, der = 0, ech = 1, lent = 33, nb = 0, perdue = false, pertes = 0; const A = Array(16).fill(null); const t0 = performance.now();
  function init(g) { grille = g; cv = document.createElement('canvas'); cv.className = 'ph-astres'; cv.setAttribute('aria-hidden', 'true'); g.prepend(cv); prepare(); }
  function prepare() {
    const c = cv, g = grille;
    gl = cv.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false }); if (!gl || matchMedia('(prefers-reduced-motion: reduce)').matches) { gl = null; return; }
    try {
      const sh = (ty, s) => { const o = gl.createShader(ty); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; }, p = gl.createProgram();
      gl.attachShader(p, sh(gl.VERTEX_SHADER, 'attribute vec2 a;varying vec2 u;void main(){u=a*2.1;gl_Position=vec4(a,0.,1.);}')); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, PH_GLSL)); gl.linkProgram(p); gl.useProgram(p);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); const a = gl.getAttribLocation(p, 'a'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
      U = {}; ['K', 'T', 'S', 'F', 'O'].forEach(k => { U[k] = gl.getUniformLocation(p, k); }); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    } catch (x) { console.warn('astres', x); gl = null; }
    c.addEventListener('webglcontextlost', () => { if (cv !== c) return; gl = null; g.classList.remove('vif'); perdue = ++pertes < 9; if (on) reprend(); }); // scène reprise par le téléphone : on la refait
    if (gl) g.classList.add('vif');
  }
  const reprend = () => { if (perdue) { perdue = false; cv = toileNeuve(cv); prepare(); } };
  function image(t) {
    if (!on) return; raf = requestAnimationFrame(image); if (document.hidden || !gl || t - der < 31) return; const dt = t - der; der = t;
    if (A.some(Boolean) && ++nb > 10 && dt < 500) { lent = lent * .92 + dt * .08; if (nb % 45 === 0 && lent > 48) { ech *= .75; if (ech < .4) { gl.clear(gl.COLOR_BUFFER_BIT); gl = null; grille.classList.remove('vif'); return; } } } // téléphone trop lent : images fixes
    const d = Math.min(1.6, devicePixelRatio || 1) * ech, W = Math.round(grille.clientWidth * d), H = Math.round(grille.clientHeight * d); if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    const ordre = A.map((a, i) => i).filter(i => A[i]).sort((a, b) => A[a].s - A[b].s); // le plus grand (le vortex ouvert) par-dessus
    for (const i of ordre) {
      const a = A[i], c = grille.children[i + 1]; if (t < a.nait) continue; if (!a.vu) { a.vu = true; if (a.k !== 7) c.classList.add('astre'); }
      a.s += (a.S - a.s) * .16; a.f *= .86; a.o += (a.O - a.o) * .2; const r = c.offsetWidth * .405 * a.s * 2.1 * d, x = (c.offsetLeft + c.offsetWidth / 2) * d, y = H - (c.offsetTop + c.offsetHeight / 2) * d;
      gl.viewport(Math.round(x - r), Math.round(y - r), Math.round(r * 2), Math.round(r * 2)); gl.uniform1f(U.K, a.k); gl.uniform1f(U.T, (t - t0) / 1000); gl.uniform1f(U.S, i * 1.73); gl.uniform1f(U.F, a.f); gl.uniform1f(U.O, a.o); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
  }
  return { init, vif: () => !!gl,
    met(i, k, dans = 0) { const p = A[i]; A[i] = { k, s: p && !dans ? p.s : .55, S: k === 3 ? 1.12 : 1, f: 0, o: 1, O: 1, nait: performance.now() + dans, vu: false }; if (!dans) { grille.children[i + 1].classList.toggle('astre', k !== 7); A[i].vu = true; } }, ote(i) { A[i] = null; grille.children[i + 1].classList.remove('astre'); },
    eclat(i, v = 1.4) { if (A[i]) A[i].f = v; }, taille(i, s) { if (A[i]) A[i].S = s; }, voile(i, o) { if (A[i]) A[i].O = o; },
    go() { if (!Leger.actif()) reprend(); grille.classList.toggle('vif', !!gl && !Leger.actif()); if (on || Leger.actif()) return; on = true; der = 0; nb = 0; lent = 33; raf = requestAnimationFrame(image); }, stop() { on = false; cancelAnimationFrame(raf); } };
})();
