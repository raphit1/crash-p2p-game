'use strict';
/* =====================================================================
   PIECE3D.JS — petit moteur 3D réaliste (WebGL2, sans bibliothèque) et la grande pièce d'or
   Partagé par Pile ou face (jeux2.js) et par les Duels (jeux/du.js). Rien n'est créé tant qu'un jeu ne l'ouvre pas.

   Rendu3D.cree(canvas, decor) → moteur, ou null si le téléphone ne sait pas faire (on montre alors des photos)
     .image(url)                      → texture « 4 en 1 » : l'image grise contient normales x | y, creux | teinte
     .maille({ p, n, t, u, i }, vif)  → objet (positions, normales, tangentes, uv + creux + matière, triangles)
     .texture(url|image|canvas|[r,v,b]) → texture couleur ordinaire (Promise)
     .rend(vue)                       → dessine : { cam, objets:[{ m, type, M, tex }], ombres, flou, grains… }
       type 5 = matière libre (boutique) : tex[0] couleur, tex[1] matière (rouge relief, vert rugosité, bleu métal),
                mat:[vernis, lueur, force du relief, lustre du velours], mat2:[irisation, répétition du motif, 0, 0]
       type 0 = pièce : metal: Piece3D.METAUX.xxx (sinon l'or)
   Lumières : panneaux de studio analytiques, reflétés nets ou flous selon la rugosité → métal crédible sans image lourde.
   Repère : x à droite, y vers le fond, z vers le haut. Le sol est à z = 0.

   Piece3D.monte(canvas, options)     → la pièce posée sur son marbre : .lance() .resultat(0 pile | 1 face) .pose(c) .go() .stop()
   Piece3D.trajet({ de, vers, … })    → la physique du lancer seule : position et rotation à chaque instant
   ===================================================================== */
const Rendu3D = (() => {
  /* ---------- Petits calculs ---------- */
  const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[r + 4] * b[c * 4 + 1] + a[r + 8] * b[c * 4 + 2] + a[r + 12] * b[c * 4 + 3]; return o; };
  const id = () => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  const place = (x, y, z, e = 1) => new Float32Array([e, 0, 0, 0, 0, e, 0, 0, 0, 0, e, 0, x, y, z, 1]);
  const tourne = (x, y, z, a) => { const l = Math.hypot(x, y, z) || 1, c = Math.cos(a), s = Math.sin(a), k = 1 - c; x /= l; y /= l; z /= l; return new Float32Array([x * x * k + c, y * x * k + z * s, z * x * k - y * s, 0, x * y * k - z * s, y * y * k + c, z * y * k + x * s, 0, x * z * k + y * s, y * z * k - x * s, z * z * k + c, 0, 0, 0, 0, 1]); };
  const suite = (...m) => m.reduce(mul);
  const norme = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); }, crois = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], scal = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  function camera({ oeil, vise, champ, dx = 0, dy = 0, penche = 0 }, rap) { // champ = angle vertical en degrés ; dx, dy = décalage de l'image (−1…1)
    const f = norme([vise[0] - oeil[0], vise[1] - oeil[1], vise[2] - oeil[2]]); let s = norme(crois(f, [Math.sin(penche), 0, Math.cos(penche)])); const u = crois(s, f), k = 1 / Math.tan(champ * Math.PI / 360), n = .1, l = 60;
    const V = new Float32Array([s[0], u[0], -f[0], 0, s[1], u[1], -f[1], 0, s[2], u[2], -f[2], 0, -scal(s, oeil), -scal(u, oeil), scal(f, oeil), 1]);
    return mul(new Float32Array([k / rap, 0, 0, 0, 0, k, 0, 0, -dx, -dy, (l + n) / (n - l), -1, 0, 0, 2 * l * n / (n - l), 0]), V);
  }

  /* ---------- Lumières : [azimut, hauteur, demi-largeur, demi-hauteur, r, v, b, force] ; azimut 0 = côté joueur, 90 = droite ---------- */
  const NL = 6;
  function lampes(L) {
    const d = new Float32Array(NL * 3), x = new Float32Array(NL * 3), y = new Float32Array(NL * 3), c = new Float32Array(NL * 4);
    L.slice(0, NL).forEach(([az, h, lw, lh, r, v, b, f], i) => { const a = az * Math.PI / 180, e = h * Math.PI / 180, D = [Math.sin(a) * Math.cos(e), -Math.cos(a) * Math.cos(e), Math.sin(e)], X = norme(Math.abs(D[2]) > .99 ? [1, 0, 0] : crois([0, 0, 1], D)), Y = crois(D, X); D.forEach((q, k) => { d[i * 3 + k] = q; x[i * 3 + k] = X[k] / lw; y[i * 3 + k] = Y[k] / lh; }); c.set([r * f, v * f, b * f, lw * lh], i * 4); });
    return { d, x, y, c };
  }

  const COMMUN = `#version 300 es
  precision highp float; precision highp int;
  uniform vec3 Ld[${NL}],Lx[${NL}],Ly[${NL}]; uniform vec4 Lc[${NL}]; uniform vec3 uHaut,uBas,uOeil; uniform float uExpo,uT,uNoir; uniform vec4 uGlow1,uGlow2; uniform vec3 uGc1,uGc2;
  // ce que « voit » une surface dans la direction d, avec un reflet étalé de r
  vec3 env(vec3 d,float r){ float a=r*r; vec3 c=mix(uBas,uHaut,smoothstep(-.25-a,.35+a,d.z)); for(int i=0;i<${NL};i++){ float k=dot(d,Ld[i]); if(k<=.02)continue; vec2 p=vec2(dot(d,Lx[i]),dot(d,Ly[i]))/k, s=.22+a*2.6*vec2(length(Lx[i]),length(Ly[i])); vec2 w=smoothstep(1.+s,1.-s,abs(p)); c+=Lc[i].rgb*w.x*w.y/(max(vec2(1.),s).x*max(vec2(1.),s).y)*smoothstep(.02,.2,k); } return c*uNoir; }
  vec3 dif(vec3 n){ vec3 c=mix(uBas,uHaut,n.z*.5+.5); for(int i=0;i<${NL};i++){ float k=(dot(n,Ld[i])+.22)/1.22; c+=Lc[i].rgb*Lc[i].a*max(k,0.)*1.05; } return c*uNoir; }
  float hh(vec3 p){p=fract(p*.3183099+vec3(.1,.17,.13));p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
  float bruit(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(hh(i),hh(i+vec3(1,0,0)),f.x),mix(hh(i+vec3(0,1,0)),hh(i+vec3(1,1,0)),f.x),f.y),mix(mix(hh(i+vec3(0,0,1)),hh(i+vec3(1,0,1)),f.x),mix(hh(i+vec3(0,1,1)),hh(i+vec3(1,1,1)),f.x),f.y),f.z);}
  vec3 pellicule(vec3 c){ c*=uExpo; c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14); return pow(clamp(c,0.,1.),vec3(1./2.2)); }
  `;
  const VS = `#version 300 es
  layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec3 aT; layout(location=3) in vec4 aU;
  uniform mat4 uVP,uM; uniform float uMir; out vec3 vP,vN,vT,vL; out vec4 vU;
  void main(){ vec4 w=uM*vec4(aP,1.); mat3 m=mat3(uM); vN=m*aN; vT=m*aT; vL=aP; vU=aU; vP=w.xyz; w.z*=uMir; gl_Position=uVP*w; }`;
  const FS = COMMUN + `
  in vec3 vP,vN,vT,vL; in vec4 vU; out vec4 o; uniform int uType; uniform mat4 uM; uniform sampler2D uA,uB; uniform float uLod,uMir,uLueur,uFond; uniform vec2 uCoupe; uniform vec3 uF0,uF1; uniform vec4 uMx,uMa,uMb;
  vec2 octa(vec3 d){ d/=abs(d.x)+abs(d.y)+abs(d.z); vec2 u=d.z>=0.?d.xy:(1.-abs(d.yx))*vec2(d.x>=0.?1.:-1.,d.y>=0.?1.:-1.); return vec2(u.x*.5+.5,.5-u.y*.5); }
  float lisse(vec3 n,float r){ vec3 a=dFdx(n),b=dFdy(n); float r2=r*r; return sqrt(sqrt(clamp(r2*r2+min(.6*(dot(a,a)+dot(b,b)),.20),0.,1.))); } // relief plus fin que le pixel : le reflet s'étale au lieu de scintiller
  void main(){
    if(vP.z<-.002)discard; // rien ne se voit sous le sol : les objets peuvent en sortir comme d'une eau noire
    vec3 V=normalize(uOeil-vP),N=normalize(vN),c; float ao=1.;
    if(uType==0){ // or : faces gravées, tranche cannelée
      vec3 F0=uF0; float r=.2,h=.5,pierre=0.; vec3 T=normalize(vT);
      if(vU.w<1.5){ vec3 B=cross(N,T); vec2 uv=vU.xy; vec3 vt=vec3(dot(V,T),dot(V,B),dot(V,N)); vec4 q=vU.w<.5?texture(uA,uv):texture(uB,uv); uv+=vt.xy/max(vt.z,.35)*(q.a-.35)*.024; q=vU.w<.5?texture(uA,uv):texture(uB,uv);
        vec2 n=q.xy*2.-1.; ao=q.z; h=q.a; N=normalize(T*n.x*.80+B*n.y*.80+N*sqrt(max(.05,1.-dot(n,n)))); r=mix(.29,.16,smoothstep(.05,.45,h))+.03*bruit(vec3(vU.xy*9.,1.)); }
      else { float a=vU.x*942.478,w=fwidth(a); float f=1.-smoothstep(.8,2.6,w); N=normalize(N+T*sin(a)*.62*f*(1.-smoothstep(.70,.86,abs(vU.y)))); ao=mix(.72,.55+.45*cos(a),f*.8); r=.26+(1.-f)*.12; }
      if(uMx.w>0.&&vU.w<1.5){ float hi=smoothstep(uMx.w*.45,uMx.w,h); F0=mix(uF1,F0,hi); pierre=(1.-uMx.y)*(1.-hi); r=mix(r,.13,pierre); }
      if(uMx.z>1.5){ float t=length(vL.xy)*.78+(bruit(vL*2.3+4.)-.5)*.55; vec3 b=mix(vec3(.045,.11,.46),vec3(.24,.07,.42),smoothstep(.50,.80,t)); b=mix(b,vec3(.78,.44,.15),smoothstep(.86,1.04,t)); F0=mix(b,vec3(.56,.60,.70),smoothstep(.52,.92,h)*.55); } // acier passé à la flamme
      else if(uMx.z>.5){ float w=0.; for(int i=0;i<3;i++){ float an=float(i)*1.0472+.35; vec2 p=mat2(cos(an),sin(an),-sin(an),cos(an))*vL.xy*7.5; float l=floor(p.y),b=step(.50,bruit(vec3(l*7.3+float(i)*31.,p.x*.33,float(i)*5.)))*(1.-smoothstep(.30,.42,abs(fract(p.y)-.5))); w=max(w,b*(.55+.45*bruit(vec3(l*3.1,float(i)*9.,2.)))); } F0*=mix(.42,1.12,w); r+=.13*(1.-w); } // fer météorique : cristaux croisés
      r=lisse(N,r+uMx.x); vec3 R=reflect(-V,N); float nv=max(dot(N,V),0.); vec3 Fz=mix(F0,vec3(.018),pierre),F=Fz+(1.-Fz)*pow(1.-nv,5.);
      float occ=clamp(pow(ao,1.7)+.02,0.,1.); vec3 e=env(R,r)*.80+env(R,r+.34)*.20; // un éclat net + un voile satiné
      c=e*F*occ+F0*F0*dif(N)*.10*ao+F0*F0*F0*vec3(.20,.13,.07)*(1.-ao)*.55*uNoir+uF1*dif(N)*pierre*ao+F*(1.-pierre)*vec3(1.,.93,.84)*uMa.y*pow(max(dot(R,V),0.),2.)*occ;
    } else if(uType==5){ // matière libre : couleur, relief, rugosité, métal
      vec2 uv=vU.xy*uMb.y; vec3 T=normalize(vT-N*dot(N,vT)),B=cross(N,T),Nl=N; vec4 q=texture(uB,uv); vec2 e=1./vec2(textureSize(uB,0)); float hx=texture(uB,uv+vec2(e.x,0.)).r-texture(uB,uv-vec2(e.x,0.)).r,hy=texture(uB,uv+vec2(0.,e.y)).r-texture(uB,uv-vec2(0.,e.y)).r;
      N=normalize(N+(-T*hx+B*hy)*uMa.z); vec3 cc=texture(uA,uv).rgb,al=pow(cc,vec3(2.2)); float mt=smoothstep(.06,.94,q.b),nv=max(dot(N,V),0.),ncv=max(dot(Nl,V),0.); ao=vU.z*clamp(1.-abs(hx)*uMa.z*.10-abs(hy)*uMa.z*.10,.4,1.);
      if(uMb.x>0.){ vec3 ir=.5+.5*cos(6.2832*(nv*1.35+bruit(vL*1.6)*.55+vec3(.0,.33,.62))); al=mix(al,al*(.35+1.5*ir)+ir*.10*mt,uMb.x*max(mt,.35)); } // reflets d'huile
      vec3 F0=mix(vec3(.035),al,mt),R=reflect(-V,N),Rn=reflect(-V,Nl),F=F0+(1.-F0)*pow(1.-nv,5.)*(1.-.6*q.g); float r=lisse(N,max(.06,q.g));
      c=al*(1.-mt)*dif(N)*.92*ao+(env(R,r)*.82+env(R,r+.3)*.18)*F*ao; float cf=(.04+.96*pow(1.-ncv,5.))*uMa.x*(1.-mt*.6); c=c*(1.-cf)+env(Rn,.07)*cf*1.1;
      c+=F*mt*vec3(1.,.93,.84)*uNoir*.46*pow(max(dot(R,V),0.),2.2)*ao; // grande toile claire autour de l'objectif : un métal de face n'est jamais noir
      c+=al*uMa.y*smoothstep(.30,.80,max(cc.r,max(cc.g,cc.b)))*(1.-mt)*2.4; c+=al*pow(1.-nv,2.5)*uMa.w*dif(N)*1.6;
    } else if(uType==1){ // basalte bulleux
      vec3 d=normalize(vL),t=normalize(vec3(-d.y,d.x,0.)),b=cross(d,t); vec4 q=textureLod(uA,octa(d),uLod); vec2 n=q.xy*2.-1.; vec3 m=t*n.x+b*n.y+d*sqrt(max(.04,1.-dot(n,n))); float g=bruit(vL*46.),g2=bruit(vL*92.); m+=.16*(vec3(g,g2,bruit(vL*46.+9.))-.5); N=normalize(mat3(uM)*m); ao=q.z;
      vec3 al=mix(vec3(.030,.027,.027),vec3(.155,.138,.125),q.a*q.a*1.6)*(.75+.5*g); al=mix(al,vec3(.27,.25,.23),smoothstep(.80,.95,g2)*.45); vec3 R=reflect(-V,N); float nv=max(dot(N,V),0.),F=.035+.5*pow(1.-nv,5.); float s=ao*ao;
      c=al*dif(N)*mix(ao*.75,1.,ao)+env(R,.52+.25*g)*F*s*1.5; c+=uLueur*vec3(1.,.24,.04)*pow(1.-ao,2.4)*2.2;
    } else if(uType==2){ // papier froissé
      if(dot(N,V)<0.)N=-N; vec3 T=normalize(vT-N*dot(N,vT)),B=normalize(cross(N,T)); vec4 q=texture(uA,vU.xy); vec2 n=q.xy*2.-1.; N=normalize(N+(T*n.x+B*n.y)*1.7); ao=q.z*vU.z;
      vec3 al=vec3(.80,.755,.675)*(.50+.55*q.a); al*=al; vec3 R=reflect(-V,N); float nv=max(dot(N,V),0.); c=al*(dif(N)*.92*ao+dif(-N)*vec3(1.,.84,.62)*.20)+env(R,.62)*(.028+.25*pow(1.-nv,5.))*ao;
    } else if(uType==4){ // obsidienne : le choix scellé ; elle éclate en braises quand on la dissout
      float k=bruit(vL*3.2)*.6+bruit(vL*8.+3.)*.28+bruit(vL*21.)*.12, lim=uLueur*1.02; if(uLueur>0.&&k<lim)discard; N=normalize(N+(bruit(vL*2.3+uT*.12)-.5)*.10); vec3 R=reflect(-V,N); float nv=max(dot(N,V),0.),F=.05+.95*pow(1.-nv,5.); c=vec3(.0016)+env(R,.10)*F*1.25+env(R,.42)*.010; if(uLueur>0.)c+=vec3(1.,.55,.20)*smoothstep(lim+.075,lim,k)*2.6+vec3(1.,.9,.7)*smoothstep(lim+.02,lim,k)*2.;
    } else { // acier : lames meulées en travers, anneaux satinés
      ao=vU.z; float lame=step(vU.w,.5); vec3 l=vL; float s1=bruit(vec3(l.x*6.,l.y*150.,l.z*9.)),s2=bruit(vec3(l.x*70.,l.y*12.,l.z*50.)),fn=1.-smoothstep(.25,.9,fwidth(l.y)*150.); vec3 t=normalize(mat3(uM)*vec3(0.,1.,0.)); float k=mix((s2-.5)*.05,(s1-.5)*.10,lame)*fn; N=normalize(N+t*k+(bruit(vL*14.)-.5)*.05);
      vec3 F0=mix(vec3(.50,.515,.535),vec3(.64,.65,.67),lame); if(vU.w>.55)F0=vec3(.80,.62,.38); vec3 R=reflect(-V,N),t2=t*.16*lame; float r=lisse(N,mix(.24,.17,lame)),nv=max(dot(N,V),0.); vec3 F=F0+(1.-F0)*pow(1.-nv,5.);
      vec3 e=env(R,r)*.5+env(normalize(R+t2),r+.05)*.25+env(normalize(R-t2),r+.05)*.25; c=e*F*mix(ao*ao,1.,ao)+F0*dif(N)*.13*ao; float g=bruit(vL*30.); c*=.92+.10*g;
    }
    if(uMir<0.){ c=sqrt(clamp(c/6.,0.,1.)); float f=exp(-max(vP.z,0.)*uFond); o=vec4(c*f,f); return; }
    o=vec4(pellicule(c),1.);
  }`;
  const PLEIN = `#version 300 es
  out vec2 q; void main(){ vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.); q=p*.5+.5; gl_Position=vec4(p,.99999,1.); }`;
  // décor : sol poli + fond, dessinés d'un seul trait en plein écran (le sol est un plan exact, aucun maillage)
  const SOL = COMMUN + `
  in vec2 q; out vec4 o; uniform mat4 uInv; uniform sampler2D uRef,uTex; uniform vec4 uOc[6],uOn[6]; uniform vec3 uCle; uniform int uDecor; uniform float uAnneau,uOnde,uOf,uSolE; uniform vec2 uPx;
  float ombre(vec3 p,vec3 L,float dur){ float s=1.; for(int i=0;i<6;i++){ if(uOc[i].w<=0.)continue; vec3 n=uOn[i].xyz; float dn=dot(L,n); if(abs(dn)<.12)dn=dn<0.?-.12:.12; float t=dot(uOc[i].xyz-p,n)/dn; if(t<0.)continue; vec3 h=p+L*t-uOc[i].xyz; float R=uOc[i].w,w=.03+dur*t; s*=1.-uOn[i].w*smoothstep(R+w,R-w,length(h))*min(1.,R*R/(w*w*1.4)); } return s; }
  float contact(vec3 p){ float s=1.; for(int i=0;i<6;i++){ if(uOc[i].w<=0.)continue; vec3 d=uOc[i].xyz-p; float R=uOc[i].w,l=dot(d,d); s*=1.-uOn[i].w*clamp(R*R*1.15*max(d.z+.04,0.)/sqrt(l+.01)/(l+R*R*.35),0.,.97); } return s; }
  vec3 fond(vec3 d){ // brume éclairée par les deux projecteurs
    float h=d.z; vec3 c=mix(uBas*.8,uHaut*.55,smoothstep(-.05,.6,h)); vec2 a=vec2(d.x/max(.2,d.y),h/max(.2,d.y)); float n=bruit(vec3(a*2.6+uT*vec2(.03,.01),uT*.05))*.6+bruit(vec3(a*6.-uT*vec2(.02,.0),uT*.07+4.))*.4;
    vec2 g=(a-uGlow1.xy)*uGlow1.zw; c+=uGc1*exp(-dot(g,g))*(.55+.75*n); g=(a-uGlow2.xy)*uGlow2.zw; c+=uGc2*exp(-dot(g,g))*(.55+.75*n); return c*uNoir; }
  void main(){
    vec4 A=uInv*vec4(q*2.-1.,-1.,1.),B=uInv*vec4(q*2.-1.,1.,1.); vec3 d=normalize(B.xyz/B.w-A.xyz/A.w); vec3 c;
    if(d.z>-.002)c=fond(d); else {
      float t=-uOeil.z/d.z; vec3 p=uOeil+d*t; float D=length(p.xy); vec3 n=vec3(0.,0.,1.),al; float ru,f0=.045,tr=0.;
      if(uDecor==0){ // marbre noir poli, veiné d'or
        vec2 u=p.xy*.17+vec2(.42,.55); vec3 m=texture(uTex,u).rgb; m=pow(m,vec3(2.2)); vec3 m2=pow(texture(uTex,u.yx*2.3+.3).rgb,vec3(2.2)); al=m*1.5+m2*.18+vec3(.0035,.0032,.0034); tr=smoothstep(.02,.22,m.r); ru=.06+.10*tr; f0=mix(.05,.42,tr); }
      else { // arène : pierre sombre lissée, cercle d'acier incrusté
        float g=bruit(vec3(p.xy*1.7,2.)),g2=bruit(vec3(p.xy*7.,5.)),g3=bruit(vec3(p.xy*38.,8.)); al=vec3(.0085,.009,.011)*(.7+.5*g+.25*g3); ru=.10+.10*g*g2+.03*g3; f0=.075;
        float w=fwidth(D)*1.2+.002; for(int i=0;i<2;i++){ float R0=uAnneau*(i==0?1.:1.045),e=i==0?.030:.006; float k=1.-smoothstep(e-w*.5,e+w,abs(D-R0)); al=mix(al,vec3(.05,.052,.058),k); f0=mix(f0,.62,k); ru=mix(ru,.24+.1*g3,k); }
        float an=atan(p.y,p.x)*12./6.2832; float jt=(1.-smoothstep(.004,.012+w,abs(fract(an)-.5)*D*.52))*step(uAnneau*1.045,D); al*=1.-.75*jt; f0*=1.-.7*jt; n=normalize(n+.018*vec3(g3-.5,bruit(vec3(p.xy*38.,18.))-.5,0.)); }
      float on=0.; if(uOnde>0.){ float r0=uOnde*5.2,k=D-r0; on=exp(-k*k*26.)*exp(-uOnde*4.5); n=normalize(n+vec3(normalize(p.xy+1e-4)*on*.16*sin(k*18.),0.)); }
      vec3 V=-d,R=reflect(d,n); float nv=max(dot(n,V),0.),F=f0+(1.-f0)*pow(1.-nv,5.)*(1.-ru); float s=ombre(p,uCle,.16),k=contact(p);
      vec3 e=env(R,ru)*uSolE; vec4 rf=vec4(0.); float lod=clamp(log2(1.+ru*uOf),0.,5.); vec2 st=q+n.xy*.22; float et=.8*exp2(lod); for(int i=0;i<5;i++){ vec2 z=i==0?vec2(0.):vec2(i<3?float(i)*2.-3.:0.,i<3?0.:float(i)*2.-7.); rf+=textureLod(uRef,st+z*uPx*et,lod)*(i==0?.36:.16); }
      vec3 rc=rf.rgb*rf.rgb/max(rf.a*rf.a,1e-3)*6.; e=mix(e,rc,clamp(rf.a,0.,1.));
      c=al*dif(n)*mix(.25,1.,s)*k+e*F*mix(.35,1.,k)+al*rc*rf.a*.25; c+=(uGc1+uGc2)*on*.10;
      vec3 dh=normalize(vec3(d.xy,.0)); c=mix(c,fond(dh),smoothstep(4.5,15.,D)*.92);
    }
    o=vec4(pellicule(c),1.); vec2 v=q-.5; o.rgb*=1.-dot(v,v)*.55; o.rgb+=(hh(vec3(gl_FragCoord.xy,uT))-.5)*.012;
  }`;
  const COPIE = `#version 300 es
  precision highp float; in vec2 q; out vec4 o; uniform sampler2D uA; uniform float uK; uniform int uQ; void main(){ if(uQ==1){ vec2 u=vec2(q.x,1.-q.y)*.5; o=vec4(texture(uA,u).r,texture(uA,u+vec2(.5,0.)).r,texture(uA,u+vec2(0.,.5)).r,texture(uA,u+vec2(.5)).r); } else o=texture(uA,q)*uK; }`;
  const GV = `#version 300 es
  layout(location=0) in vec4 aA; layout(location=1) in vec4 aB; layout(location=2) in vec4 aC; uniform mat4 uVP; uniform vec2 uR; out vec4 vC; out vec2 vU;
  void main(){ vec4 a=uVP*vec4(aA.xyz,1.),b=uVP*vec4(aB.xyz,1.); int k=gl_VertexID%6; vec2 c=vec2((k==1||k==3||k==4)?1.:-1.,(k==2||k==3||k==5)?1.:-1.); vec2 s=(b.xy/b.w-a.xy/a.w)*uR; float l=length(s); vec2 d=l>.5?s/l:vec2(1.,0.),n=vec2(-d.y,d.x); vec4 p=c.x<0.?a:b; float r=aA.w*uR.y/p.w; p.xy+=(d*c.x*r+n*c.y*r)/uR*p.w; vU=c; vC=aC; gl_Position=p; }`;
  const GF = `#version 300 es
  precision highp float; in vec4 vC; in vec2 vU; out vec4 o; void main(){ float d=dot(vU,vU); float a=exp(-d*3.2)-.04; if(a<=0.)discard; o=vec4(vC.rgb*a,vC.a*a); }`;

  function cree(cv, decor) {
    const gl = cv.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' }); if (!gl) return null;
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o; };
    const prog = (v, f) => { const p = gl.createProgram(), a = sh(gl.VERTEX_SHADER, v), b = sh(gl.FRAGMENT_SHADER, f); gl.attachShader(p, a); gl.attachShader(p, b); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getShaderInfoLog(a) || gl.getShaderInfoLog(b) || gl.getProgramInfoLog(p)); const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const x = gl.getActiveUniform(p, i).name.replace('[0]', ''); u[x] = gl.getUniformLocation(p, x); } return { p, u }; };
    let P; try { P = { obj: prog(VS, FS), sol: prog(PLEIN, SOL), copie: prog(PLEIN, COPIE), grain: prog(GV, GF) }; } catch (e) { console.warn('3D :', e.message); return null; }
    const vide = gl.createVertexArray(), noir = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, noir); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([128, 128, 255, 128])); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    const ani = gl.getExtension('EXT_texture_filter_anisotropic'), multi = Math.min(4, gl.getParameter(gl.MAX_SAMPLES) || 0); let W = 0, H = 0, C = {}, perdu = false, L = lampes(decor.lampes), ech = 1;
    cv.addEventListener('webglcontextlost', e => { e.preventDefault(); perdu = true; cv.dataset.perdue = 1; const dit = () => { if (document.hidden) document.addEventListener('visibilitychange', dit, { once: true }); else Bus.dit('toile-perdue'); }; setTimeout(dit); }); // scène reprise par le téléphone : le jeu ouvert la refait dès qu'il est visible
    const tex = (w, h, fi) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); [[gl.TEXTURE_MIN_FILTER, fi || gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach(([a, b]) => gl.texParameteri(gl.TEXTURE_2D, a, b)); return t; };
    const cadre = t => { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return f; };
    const prof = (w, h, n) => { const r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r); if (n) gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, gl.DEPTH_COMPONENT24, w, h); else gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, r); return r; };
    function taille() {
      const d = Math.min(2, devicePixelRatio || 1) * ech, w = Math.max(2, Math.round(cv.clientWidth * d)), h = Math.max(2, Math.round(cv.clientHeight * d)); if (w === W && h === H) return; W = cv.width = w; H = cv.height = h;
      Object.values(C).forEach(x => { if (x instanceof WebGLTexture) gl.deleteTexture(x); else if (x instanceof WebGLFramebuffer) gl.deleteFramebuffer(x); else if (x instanceof WebGLRenderbuffer) gl.deleteRenderbuffer(x); }); C = {};
      C.rw = Math.max(2, W >> 1); C.rh = Math.max(2, H >> 1); C.rt = tex(C.rw, C.rh, gl.LINEAR_MIPMAP_LINEAR); C.rf = cadre(C.rt); C.rd = prof(C.rw, C.rh);
      C.ot = tex(W, H); C.of = cadre(C.ot); C.at = tex(W, H); C.af = cadre(C.at);
      C.mf = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, C.mf); C.mc = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, C.mc); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, multi, gl.RGBA8, W, H); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, C.mc); C.md = prof(W, H, multi);
    }
    const quoi = f => new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = f; });
    async function image(f, brute) { // brute = image couleur répétée (marbre) ; sinon on regroupe les 4 cartes grises en une texture
      const im = await quoi(f); if (perdu) return noir; const t = gl.createTexture(); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, im);
      const fin = (x, rep) => { gl.bindTexture(gl.TEXTURE_2D, x); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, rep); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, rep); if (ani) gl.texParameteri(gl.TEXTURE_2D, ani.TEXTURE_MAX_ANISOTROPY_EXT, 8); return x; };
      if (brute) return fin(t, gl.MIRRORED_REPEAT);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST); const n = im.naturalWidth >> 1, r = tex(n, n, gl.LINEAR_MIPMAP_LINEAR), c = cadre(r); gl.viewport(0, 0, n, n); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
      gl.useProgram(P.copie.p); gl.uniform1i(P.copie.u.uQ, 1); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(P.copie.u.uA, 0); gl.bindVertexArray(vide); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(c); gl.deleteTexture(t); return fin(r, gl.CLAMP_TO_EDGE);
    }
    async function texture(s) {
      let im = s; if (typeof s === 'string') im = await quoi(s); else if (Array.isArray(s)) { im = document.createElement('canvas'); im.width = im.height = 4; const x = im.getContext('2d'); x.fillStyle = `rgb(${s.map(v => Math.round(v * 255)).join(' ')})`; x.fillRect(0, 0, 4, 4); }
      if (perdu) return noir; const t = gl.createTexture(); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, im); gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); if (ani) gl.texParameteri(gl.TEXTURE_2D, ani.TEXTURE_MAX_ANISOTROPY_EXT, 8); return t;
    }
    function maille(g, vif) {
      const v = gl.createVertexArray(), b = {}; gl.bindVertexArray(v); [['p', 0, 3], ['n', 1, 3], ['t', 2, 3], ['u', 3, 4]].forEach(([k, l, n]) => { const d = g[k] || new Float32Array(g.p.length / 3 * n); b[k] = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b[k]); gl.bufferData(gl.ARRAY_BUFFER, d, vif && k !== 'u' ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, 0, 0); });
      const i = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, i); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, g.i, gl.STATIC_DRAW); gl.bindVertexArray(null);
      return { v, n: g.i.length, change(q) { for (const k in q) { gl.bindBuffer(gl.ARRAY_BUFFER, b[k]); gl.bufferSubData(gl.ARRAY_BUFFER, 0, q[k]); } } };
    }
    const met = (u, k, v) => { if (!u[k]) return; if (typeof v === 'number') gl.uniform1f(u[k], v); else if (v.length === 2) gl.uniform2fv(u[k], v); else if (v.length === 3) gl.uniform3fv(u[k], v); else if (v.length === 4) gl.uniform4fv(u[k], v); else gl.uniformMatrix4fv(u[k], false, v); };
    function commun(p, v, VP) {
      gl.useProgram(p.p); const u = p.u, D = decor; if (u.Ld) { gl.uniform3fv(u.Ld, L.d); gl.uniform3fv(u.Lx, L.x); gl.uniform3fv(u.Ly, L.y); gl.uniform4fv(u.Lc, L.c); }
      met(u, 'uHaut', D.haut); met(u, 'uBas', D.bas); met(u, 'uOeil', v.cam.oeil); met(u, 'uExpo', (D.expo || 1) * (v.expo == null ? 1 : v.expo)); met(u, 'uT', (v.t || 0) % 1000); met(u, 'uNoir', v.noir == null ? 1 : v.noir); met(u, 'uVP', VP);
      met(u, 'uGlow1', D.brume1 || [0, 0, 1, 1]); met(u, 'uGlow2', D.brume2 || [0, 0, 1, 1]); met(u, 'uGc1', D.teinte1 || [0, 0, 0]); met(u, 'uGc2', D.teinte2 || [0, 0, 0]); return u;
    }
    function objets(v, VP, mir, l) {
      const u = commun(P.obj, v, VP); met(u, 'uMir', mir); met(u, 'uFond', decor.attenue == null ? .5 : decor.attenue); gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.uniform1i(u.uA, 0); gl.uniform1i(u.uB, 1);
      if (v.noirObj != null) met(u, 'uNoir', v.noirObj);
      for (const o of l) { if (!o || o.cache) continue; met(u, 'uM', o.M); gl.uniform1i(u.uType, o.type); met(u, 'uLod', (o.lod || 0) + (mir < 0 ? 1 : 0)); met(u, 'uLueur', o.lueur || 0); if (!o.type) { const k = o.metal || Piece3D.metal(); met(u, 'uF0', k.f0); met(u, 'uF1', k.f1 || k.f0); met(u, 'uMx', k.x || [0, 1, 0, 0]); met(u, 'uMa', o.mat || [0, 0, 0, 0]); } else if (o.type === 5) { met(u, 'uMa', o.mat || [0, 0, 1, 0]); met(u, 'uMb', o.mat2 || [0, 1, 0, 0]); } gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, (o.tex && o.tex[0]) || noir); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, (o.tex && o.tex[1]) || noir); gl.bindVertexArray(o.m.v); gl.drawElements(gl.TRIANGLES, o.m.n, gl.UNSIGNED_SHORT, 0); }
    }
    const plein = (t, k, cible) => { gl.bindFramebuffer(gl.FRAMEBUFFER, cible); gl.useProgram(P.copie.p); gl.uniform1i(P.copie.u.uQ, 0); gl.uniform1f(P.copie.u.uK, k); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(P.copie.u.uA, 0); gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.bindVertexArray(vide); gl.drawArrays(gl.TRIANGLES, 0, 3); };
    const inverse = m => { const [a, b, c, d, e, f, g, h, i, j, k, l, n, o, p, q] = m, A = a * f - b * e, B = a * g - c * e, C_ = a * h - d * e, D = b * g - c * f, E = b * h - d * f, F = c * h - d * g, G = i * o - j * n, I = i * p - k * n, J = i * q - l * n, K = j * p - k * o, M = j * q - l * o, N = k * q - l * p, z = 1 / (A * N - B * M + C_ * K + D * J - E * I + F * G); return new Float32Array([(f * N - g * M + h * K) * z, (c * M - b * N - d * K) * z, (o * F - p * E + q * D) * z, (k * E - j * F - l * D) * z, (g * J - e * N - h * I) * z, (a * N - c * J + d * I) * z, (p * C_ - n * F - q * B) * z, (i * F - k * C_ + l * B) * z, (e * M - f * J + h * G) * z, (b * J - a * M - d * G) * z, (n * E - o * C_ + q * A) * z, (j * C_ - i * E - l * A) * z, (f * I - e * K - g * G) * z, (a * K - b * I + c * G) * z, (o * B - n * D - p * A) * z, (i * D - j * B + k * A) * z]); };
    let gb = null, gv = null;
    function grains(l, VP) { // étincelles et poussières : traits lumineux ; [x,y,z, x2,y2,z2, rayon, r,v,b, opacité]  opacité 0 = lumière pure
      if (!l || !l.length) return; const n = Math.min(1200, l.length), d = new Float32Array(n * 72); let k = 0; for (let i = 0; i < n; i++) { const g = l[i]; for (let j = 0; j < 6; j++) { d.set([g[0], g[1], g[2], g[6], g[3], g[4], g[5], 0, g[7], g[8], g[9], g[10]], k); k += 12; } }
      if (!gb) { gb = gl.createBuffer(); gv = gl.createVertexArray(); gl.bindVertexArray(gv); gl.bindBuffer(gl.ARRAY_BUFFER, gb); [0, 1, 2].forEach(a => { gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 4, gl.FLOAT, false, 48, a * 16); }); }
      gl.bindBuffer(gl.ARRAY_BUFFER, gb); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STREAM_DRAW); gl.useProgram(P.grain.p); met(P.grain.u, 'uVP', VP); met(P.grain.u, 'uR', [W, H]); gl.bindVertexArray(gv); gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.drawArrays(gl.TRIANGLES, 0, n * 6);
    }
    /** v = { cam, t, objets | pose(k 0…1) → objets, flou: n images par pose, ombres:[{c:[x,y,z], r, n:[x,y,z], f}], grains, expo, noir, onde } */
    function rend(v) {
      if (perdu) return; taille(); const VP = camera(v.cam, W / H), l = v.pose ? v.pose(.5) : v.objets; gl.disable(gl.CULL_FACE);
      gl.bindFramebuffer(gl.FRAMEBUFFER, C.rf); gl.viewport(0, 0, C.rw, C.rh); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); objets(v, VP, -1, l); gl.bindTexture(gl.TEXTURE_2D, C.rt); gl.generateMipmap(gl.TEXTURE_2D);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); const u = commun(P.sol, v, VP), oc = new Float32Array(24), on = new Float32Array(24); (v.ombres || []).slice(0, 6).forEach((o, i) => { oc.set([...o.c, o.r], i * 4); on.set([...(o.n || decor.cle), o.f == null ? 1 : o.f], i * 4); });
      met(u, 'uInv', inverse(VP)); gl.uniform4fv(u.uOc, oc); gl.uniform4fv(u.uOn, on); met(u, 'uCle', norme(decor.cle)); gl.uniform1i(u.uDecor, decor.sol | 0); met(u, 'uAnneau', decor.anneau || 2.4); met(u, 'uOnde', v.onde || 0); met(u, 'uSolE', decor.poli == null ? 1 : decor.poli); met(u, 'uOf', H * .05); met(u, 'uPx', [1 / C.rw, 1 / C.rh]);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, C.rt); gl.uniform1i(u.uRef, 0); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, R.dalle || noir); gl.uniform1i(u.uTex, 1); gl.bindVertexArray(vide); gl.drawArrays(gl.TRIANGLES, 0, 3);
      const n = v.pose ? Math.max(1, v.flou || 1) : 1; if (n > 1) { gl.bindFramebuffer(gl.FRAMEBUFFER, C.af); gl.clear(gl.COLOR_BUFFER_BIT); }
      for (let i = 0; i < n; i++) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, C.mf); gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); objets(v, VP, 1, n > 1 ? v.pose((i + .5) / n) : l);
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, C.mf); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, C.of); gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT, gl.NEAREST);
        if (n > 1) { gl.blendFunc(gl.ONE, gl.ONE); plein(C.ot, 1 / n, C.af); }
      }
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); plein(n > 1 ? C.at : C.ot, 1, null); grains(v.grains, VP);
    }
    const R = { gl, image, texture, maille, rend, dalle: null, lampes: l => { L = lampes(l); }, finesse: k => { ech = k; }, get finesse_() { return ech; }, get perdu() { return perdu; }, camera: c => camera(c, (W || 1) / (H || 1)),
      ferme() { const x = gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); } };
    return R;
  }
  const possible = () => { if (document.documentElement.classList.contains('leger')) return false; try { const g = document.createElement('canvas').getContext('webgl2'), x = g && g.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); return !!g; } catch (e) { return false; } };
  return { cree, possible: (() => { let m = null; return () => { if (document.documentElement.classList.contains('leger')) return false; if (m === null) m = possible(); return m; }; })(), mul, id, place, tourne, suite };
})();

/* ---------- La grande pièce d'or ---------- */
const Piece3D = (() => {
  const EP = .15, PI = Math.PI, { place, tourne, suite, id } = Rendu3D, doux = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); }, sort = t => 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 3);
  const D = { vol: 1.18, saut: .30, fin: 2.35 }; // secondes : impact, deuxième rebond, immobile
  function maille(R) {
    const p = [], n = [], t = [], u = [], ix = [], N = 128, pt = (P, No, T, U) => { p.push(...P); n.push(...No); t.push(...T); u.push(...U); return p.length / 3 - 1; };
    [1, -1].forEach((s, f) => { const c = pt([0, 0, s * EP / 2], [0, 0, s], [1, 0, 0], [.5, .5, 1, f]), a = []; for (let i = 0; i <= N; i++) { const q = i / N * 2 * PI, x = Math.cos(q), y = Math.sin(q); a.push(pt([x * .986, y * .986, s * EP / 2], [0, 0, s], [1, 0, 0], [x * .496 + .5, y * s * .496 + .5, 1, f])); } for (let i = 0; i < N; i++) ix.push(c, a[i], a[i + 1]); });
    const pr = [[.986, 1, .6, .8], [1, .86, .92, .38], [1, .72, 1, 0], [1, -.72, 1, 0], [1, -.86, .92, -.38], [.986, -1, .6, -.8]], M = 192; let av = null;
    pr.forEach(([r, h, nr, nz]) => { const a = []; for (let i = 0; i <= M; i++) { const q = i / M * 2 * PI, x = Math.cos(q), y = Math.sin(q); a.push(pt([x * r, y * r, h * EP / 2], [x * nr, y * nr, nz], [-y, x, 0], [i / M, h, 1, 2])); } if (av) for (let i = 0; i < M; i++) ix.push(av[i], a[i], a[i + 1], av[i], a[i + 1], av[i + 1]); av = a; });
    return R.maille({ p: new Float32Array(p), n: new Float32Array(n), t: new Float32Array(t), u: new Float32Array(u), i: new Uint16Array(ix) });
  }
  // métaux de la boutique : f0 couleur du métal, f1 couleur des creux, x = [rugosité en plus, creux en métal 1 / en pierre 0, motif (1 météorite, 2 acier bleui), hauteur où finissent les creux], g = gravure (1 : la reine et les lauriers)
  const METAUX = {
    or: { f0: [1, .705, .285] }, argent: { f0: [.90, .905, .92], f1: [.52, .525, .55], x: [.02, 1, 0, .16], g: 1 }, bronze: { f0: [.66, .36, .17], f1: [.075, .055, .04], x: [.10, 1, 0, .34], g: 1 },
    bleui: { f0: [.05, .11, .46], x: [-.03, 1, 2, 0] }, onyx: { f0: [1, .70, .30], f1: [.006, .006, .008], x: [0, 0, 0, .30] }, meteore: { f0: [.74, .75, .78], f1: [.42, .42, .45], x: [.03, 1, 1, .20], g: 1 },
    orrosep: { f0: [1, .56, .42] }, emeraude: { f0: [1, .70, .30], f1: [.004, .16, .065], x: [-.04, 0, 0, .30] }, rubis: { f0: [1, .70, .30], f1: [.26, .004, .018], x: [-.04, 0, 0, .30] }
  };
  const metal = id => METAUX[id || (typeof Skins !== 'undefined' && Skins ? Skins.mien('piece') : 'or')] || METAUX.or;
  const textures = (R, id) => { const g = metal(id).g ? '/img/skins/pieces/g-' : '/img/cf/g-'; return Promise.all([R.image(g + 'pile.webp'), R.image(g + 'face.webp')]); };
  /** position et rotation à l'instant t (s). de, vers : 0 pile, 1 face ; tours : nombre de demi-tours ; haut : hauteur du lancer */
  function trajet({ de = 0, vers = 0, tours = 11, haut = 2.7, phi = .22, lacet = 0, lacet0 = 0, vol = D.vol }) {
    const k = tours + ((tours & 1) === (de ^ vers) ? 0 : 1), delta = .52, y1 = lacet - ((k & 1) ? 2 * phi : 0), base = de ? tourne(1, 0, 0, PI) : id(), ax = Math.cos(phi), ay = Math.sin(phi), zi = Math.sin(delta) + EP / 2 * Math.cos(delta), fini = suite(tourne(ax, ay, 0, k * PI), base);
    const pose = t => {
      if (t <= 0) return { M: suite(place(0, 0, EP / 2), tourne(0, 0, 1, lacet0), base), z: EP / 2, v: 0, incl: 0 };
      if (t < vol) { // en l'air : ralenti léger au sommet
        const u = t / vol, s = u + .055 * Math.sin(2 * PI * u), z = EP / 2 + (zi - EP / 2) * s + 4 * haut * s * (1 - s), a = (k * PI - delta) * (s * .94 + .06 * doux(s)); return { M: suite(place(0, 0, z), tourne(0, 0, 1, lacet0 + (y1 - lacet0) * s), tourne(ax, ay, 0, a), base), z, v: (k * PI) / vol * (1 + .35 * Math.cos(2 * PI * u)), incl: a % PI };
      }
      const q = t - vol, r = Math.max(0, 1 - q / (D.fin - D.vol)), th = delta * Math.pow(r, .62) * (.30 + .70 * Math.exp(-q * 5.2)) * (q < D.saut ? 1 - .35 * Math.sin(PI * q / D.saut) : 1), psi = phi + PI + 9.5 * q + 17 * q * q; // roule sur sa tranche, de plus en plus vite et de plus en plus bas
      let z = Math.sin(th) + EP / 2 * Math.cos(th); if (q < D.saut) { const s = q / D.saut; z += .30 * 4 * s * (1 - s); } else if (q < D.saut + .15) { const s = (q - D.saut) / .15; z += .055 * 4 * s * (1 - s); }
      return { M: suite(place(0, 0, z), tourne(0, 0, 1, y1), tourne(Math.cos(psi), Math.sin(psi), 0, th), fini), z, v: r > 0 ? 6 : 0, incl: th };
    };
    return { pose, vol, fin: vol + D.fin - D.vol };
  }
  const ombre = (M, z) => ({ c: [M[12], M[13], M[14]], r: 1, n: [M[8], M[9], M[10]], f: 1 });

  /* La scène de Pile ou face : marbre noir, trois panneaux de lumière chaude */
  const LAMPES = b => [[-34 + b, 58, .62, .34, 1, .90, .76, 2.6], [64, 30, .22, .75, 1, .80, .58, 1.7], [-88, 24, .20, .80, .92, .95, 1, 1.5], [172, 34, .95, .20, 1, .93, .82, 3.2], [158 + b * 1.7, 66, .30, .22, 1, .95, .84, 1.7], [140, 62, .22, .22, 1, .86, .66, 1.1]];
  const DECOR = { lampes: LAMPES(0), haut: [.050, .044, .038], bas: [.012, .010, .009], expo: 1.02, cle: [-.45, -.30, .84], sol: 0, poli: .20, attenue: .28, brume1: [-.25, .06, 1.5, 2.6], teinte1: [.050, .029, .012], brume2: [.75, .02, 1.6, 2.8], teinte2: [.018, .012, .008] };
  function monte(cv, o = {}) {
    if (cv.dataset.perdue) cv = toileNeuve(cv); const R = Rendu3D.possible() ? Rendu3D.cree(cv, DECOR) : null; if (!R) return null;
    let m = null, tex = null, on = false, raf = 0, der = 0, face = 0, lac = -.06, lance = null, t0 = 0, tl = 0, attendu = null, cam = 0, lent = 16, nb = 0, pret = false;
    const charge = Promise.all([textures(R), R.image('/img/kit/marbre.webp', true)]).then(([t, d]) => { tex = t; R.dalle = d; m = maille(R); pret = true; if (o.pret) o.pret(); });
    if (typeof Bus !== 'undefined') Bus.sur('skins', () => { if (!o.fixe && !R.perdu) textures(R).then(t => { tex = t; }).catch(() => {}); });
    const PRES = { oeil: [0, -2.75, 6.2], vise: [0, .0, 0], champ: 22.5 }, LOIN = { oeil: [0, -6.4, 4.5], vise: [0, .2, 1.05], champ: 33 }, mix = (a, b, k) => a + (b - a) * k, mv = (a, b, k) => a.map((x, i) => mix(x, b[i], k));
    function dessine(t) {
      const rap = cv.clientWidth / Math.max(1, cv.clientHeight), sec = t / 1000; let P = null, z = EP / 2, v = 0;
      if (lance) { P = lance.pose(tl); z = P.z; v = P.v; }
      const vise = lance ? tl < lance.vol ? doux(tl / .38) : 1 - doux((tl - lance.vol - .05) / .95) : 0; cam = vise; const recul = Math.max(1, 1.28 / rap), sw = Math.sin(sec * .37) * .10;
      const oe = mv(PRES.oeil, LOIN.oeil, cam).map(x => x * recul), vi = mv(PRES.vise, LOIN.vise, cam); vi[2] += cam * (z - EP / 2) * .36; oe[0] += sw; oe[2] += cam * (z - EP / 2) * .10; const sec_ = lance && tl > lance.vol && tl < lance.vol + .3 ? Math.sin((tl - lance.vol) * 70) * .035 * (1 - (tl - lance.vol) / .3) : 0; vi[2] += sec_;
      R.lampes(LAMPES(Math.sin(sec * .5) * 16)); const pose = k => [{ m, type: 0, tex, M: (lance ? lance.pose(tl + (k - .5) * .011).M : repos()) }], C = lance ? P.M : repos();
      R.rend({ cam: { oeil: oe, vise: vi, champ: mix(PRES.champ, LOIN.champ, cam), dy: o.dy || 0 }, t: sec, pose, flou: v > 12 ? 7 : v > 0 ? 3 : 1, ombres: [ombre(C, z)] });
    }
    const repos = () => suite(place(0, 0, EP / 2), tourne(0, 0, 1, lac), face ? tourne(1, 0, 0, PI) : id());
    function boucle(t) {
      if (!on) return; raf = requestAnimationFrame(boucle); if (document.hidden || !pret) return; const dt = Math.min(60, t - der); if (dt < (lance ? 9 : 30)) return; der = t;
      nb++; if (lance && nb > 4) { lent = lent * .9 + dt * .1; if (nb % 30 === 0 && lent > 27 && R.finesse_ > .45) { R.finesse(R.finesse_ * .8); lent = 18; } }
      if (lance) { // tant que le résultat n'est pas arrivé, la pièce flotte au sommet
        const i0 = tl, lim = lance.vol * .52; tl += dt / 1000 * (attendu === null && tl > lim * .55 ? Math.max(.02, 1 - (tl - lim * .55) / (lim * .45)) : 1);
        if (i0 < lance.vol && tl >= lance.vol) { if (o.impact) o.impact(attendu); } if (tl >= lance.fin) { face = attendu; lac = lance.lac; lance = null; if (o.fini) o.fini(face); }
      }
      dessine(t);
    }
    const neuf = vers => { const lacet = (Math.random() - .5) * .16; lance = trajet({ de: face, vers, tours: 10 + (Math.random() * 3 | 0), haut: 2.5 + Math.random() * .4, phi: (Math.random() < .5 ? -1 : 1) * (.12 + Math.random() * .22), lacet, lacet0: lac }); lance.lac = lacet; };
    return {
      R, charge, get pret() { return pret && !R.perdu; }, get envol() { return !!lance && tl < lance.vol; },
      lance() { if (lance) { if (attendu !== null) { face = attendu; lac = lance.lac; } } neuf(face); attendu = null; tl = 0; nb = 0; },
      resultat(c) { attendu = c; if (!lance) return; const de = face, l = lance.lac, x = trajet({ de, vers: c, tours: 10 + (Math.random() * 3 | 0), haut: 2.7, phi: .2, lacet: l, lacet0: lac }); // même instant, nouvelle fin : on remplace pendant que la pièce tourne trop vite pour être lue
        x.lac = l; lance = x; },
      pose(c) { face = c; lance = null; }, fige(c, t, de = 0) { face = de; lance = trajet({ de, vers: c, lacet: -.06 }); lance.lac = -.06; attendu = c; tl = t; on = false; dessine(3000); }, // pour les captures d'écran
      go() { if (on) return; on = true; der = performance.now(); raf = requestAnimationFrame(boucle); }, stop() { on = false; cancelAnimationFrame(raf); if (lance) { face = attendu == null ? face : attendu; lance = null; } }
    };
  }
  return { monte, maille, textures, trajet, ombre, metal, METAUX, EP, DUREE: D };
})();
