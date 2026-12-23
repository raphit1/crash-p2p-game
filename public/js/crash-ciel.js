'use strict';
/* =====================================================================
   CRASH-CIEL.JS — le ciel et l'avion du Crash (WebGL 2). Aucune règle de jeu ici, voir crash.js.
   L'image est faite en deux temps :
   1. le décor, dans une petite image (finesse réglable) : table d'atmosphère calculée d'après la vraie physique du ciel,
      soleil, étoiles, ville de nuit, piste mouillée, mer de nuages et cumulus éclairés en direct, courbure de la Terre ;
   2. l'écran : décor (déformé par la chaleur des réacteurs et l'onde de choc), traînée, avion en 3D, flammes, voiles de nuage.
   CielCrash.cree(canvas, { avion }) → Promise d'un objet { rends(etat), avion(id), taille(w, h), detruit(), ips } ou null (pas de WebGL 2)
   « p » est l'étape de la montée, de 0 (piste) à 1 (espace) ; ETAPES donne l'altitude et la lumière de chaque étape.
   ===================================================================== */
const CielCrash = (() => {
  const RAC = '/img/crash/', P = [0, .15, .30, .38, .46, .55, .66, .76, .84, .93, 1];
  const ETAPES = { // une valeur par étape de P
    mult: [1, 1.3, 1.6, 1.85, 2.2, 3, 5, 10, 20, 50, 100], alt: [3, 250, 1200, 2200, 3300, 5500, 9500, 18000, 40000, 150000, 400000],
    hor: [.285, .30, .33, .345, .36, .36, .35, .335, .315, .29, .27], courbe: [0, 0, 0, 0, 0, .004, .018, .045, .085, .135, .17],
    solEl: [-4.4, -3.4, -1.6, -.2, 1.5, 2.2, 2.7, 2.9, 2.8, 2.6, 2.4], // hauteur du soleil au-dessus de l'horizon (degrés)
    sol: [[1.6, .5, .2], [1.6, .5, .2], [2, .7, .26], [2.6, 1, .36], [4, 1.9, .75], [4.6, 2.5, 1.15], [5, 3.1, 1.6], [5.4, 3.9, 2.4], [6, 5, 3.8], [6.6, 6.1, 5.4], [7, 6.7, 6.2]],
    nuage: [[.16, .045, .042], [.24, .072, .050], [.60, .19, .09], [1.0, .38, .17], [1.75, .84, .41], [2.0, 1.08, .60], [2.0, 1.24, .80], [1.7, 1.30, 1.04], [1.15, 1.06, 1.02], [.82, .84, .90], [.66, .70, .78]],
    amb: [.85, .85, .9, .95, .9, .8, .8, .8, .7, .5, .35], bas: [[.030, .018, .010], [.050, .028, .014], [.05, .04, .05], [.16, .13, .15], [.40, .27, .22], [.42, .30, .27], [.34, .28, .30], [.22, .20, .26], [.16, .21, .34], [.16, .25, .46], [.15, .25, .48]],
    etoiles: [.10, .06, .02, 0, 0, 0, .04, .30, .80, 1, 1], clef: [.95, .95, .95, 1, 1, 1, 1.1, 1.3, 1.9, 2.4, 2.5]
  };
  const lit = (t, p) => { let i = 0; while (i < P.length - 2 && p > P[i + 1]) i++; const k = Math.max(0, Math.min(1, (p - P[i]) / (P[i + 1] - P[i]))), a = t[i], b = t[i + 1]; return Array.isArray(a) ? a.map((v, j) => v + (b[j] - v) * k) : a + (b - a) * k; };
  const LOGA = ETAPES.alt.map(Math.log), LOGM = ETAPES.mult.map(Math.log);
  const altitude = p => Math.exp(lit(LOGA, p));
  const etape = m => { const l = Math.log(Math.max(1, m)); for (let i = 0; i < P.length - 1; i++) if (l < LOGM[i + 1]) return P[i] + (P[i + 1] - P[i]) * (l - LOGM[i]) / (LOGM[i + 1] - LOGM[i]); return 1; };
  const DIST = [62000, 35000, 19500, 10800, 5600, 2700], DEC = [.13, .62, .37, .81, .05, .52]; // les six rangées de cumulus, de la plus loin à la plus proche
  const F = 1.25; // focale, en hauteurs d'écran (champ de 44°)

  /* ----------------------------------------------------------------- shaders */
  const COMMUN = `#version 300 es
precision highp float;precision highp sampler2D;
uniform sampler2D uAir;uniform float uP;
vec3 dec(vec3 c){return pow(c,vec3(2.4))*3.;}
float lv(float a){return .5-.5*sign(a)*sqrt(min(abs(a),1.5707)/1.5707);}
vec3 air(float t,float a){return texture(uAir,vec2((t*64.+.5+clamp(uP,0.,1.)*63.)/256.,lv(a))).rgb;}
vec3 ton(vec3 x){x=max(x,0.);x=(x*(2.51*x+.03))/(x*(2.43*x+.59)+.14);return pow(clamp(x,0.,1.),vec3(1./2.2));}
float al(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}`;
  const VS_FOND = COMMUN + `
in vec2 a;uniform float uAmbG;flat out vec3 vHor,vAmb,vCirr;
void main(){gl_Position=vec4(a,0.,1.);vHor=dec(air(0.,.012));vAmb=(dec(air(0.,.75))*.9+dec(air(1.,.45))*.75)*uAmbG;vCirr=dec(air(0.,.045));}`;
  const FS_FOND = COMMUN + `
uniform sampler2D uBande,uNappe,uVille,uTours;
uniform vec2 uR;uniform float uH,uK,uDd,uAlt,uT,uDens,uEto,uOff[6],uDis[6],uLod[6],uPds[6],uBan,uNap,uVil,uTou,uPis,uX,uFlou,uCir,uSombre;
uniform vec3 uSol,uSoc,uNuC;uniform vec2 uOffV,uOffC;uniform vec4 uEch,uOffN;
flat in vec3 vHor,vAmb,vCirr;out vec4 o;
const float F=${F.toFixed(3)};
vec3 mie(float a,vec2 ds){float cs=cos(min(length(ds),3.));return dec(air(2.,a))*min(.04296*(1.+cs*cs)/(2.64*pow(1.64-1.6*cs,1.5)),3.2)*.6;}
vec4 tours(float x,float a,float lod){float v=(uAlt-3.+1500.*a)/312.;if(v<=.004||v>=.996)return vec4(0.);vec4 t=textureLod(uTours,vec2(x/F*1500./2130.+uX/2130.,1.-v),lod);t.rgb=pow(t.rgb,vec3(2.2));return t;}
void main(){
  vec2 q=gl_FragCoord.xy/uR.y;float x=q.x-.5*uR.x/uR.y,y=q.y-(uH-uK*x*x),a=y/F;vec2 ds=vec2(x/F-uSol.x,a-uSol.y);
  vec3 brume=dec(air(0.,a)),c=brume+mie(a,ds);float ls=length(ds);
  if(y>-.004){
    if(uEto>.01){vec2 g=q*64.,i=floor(g);float h=al(i),h2=al(i+17.3),h3=al(i+41.7);vec2 e=fract(g)-.2-.6*vec2(h2,h3);float m=pow(h,26.);float br=m*exp(-dot(e,e)*(520.-420.*m))*1.6*(.75+.25*sin(uT*(1.+3.*h2)+h*40.));
      vec2 g2=q*150.,i2=floor(g2);float k=al(i2+3.);vec2 e2=fract(g2)-.5;br+=pow(k,44.)*exp(-dot(e2,e2)*30.)*.30;c+=mix(vec3(1.,.82,.66),vec3(.72,.84,1.),h3)*br*uEto*2.6*smoothstep(.0,.16,a);
      vec2 w=mat2(.8,.6,-.6,.8)*(q-vec2(.35,.75));float vl=exp(-w.y*w.y*22.);if(vl>.02){float n=textureLod(uNappe,w*vec2(.30,.42)+.3,4.5).g*.6+textureLod(uNappe,w*vec2(.9,1.2)+.1,3.5).g*.4;c+=mix(vec3(.30,.38,.80),vec3(.85,.62,.60),n*n)*vl*n*n*.028*uEto*smoothstep(.05,.3,a);}}
    float dd=ls/uSol.z;c+=uSoc*(smoothstep(1.08,.86,dd)*7.+.34*exp(-dd*.75)+.030*exp(-dd*.13));if(uP>.7){float an=atan(ds.y,ds.x);c+=uSoc*smoothstep(.7,1.,uP)*.34*(pow(abs(cos(an*2.+.9)),420.)+.5*pow(abs(cos(an*2.+2.0)),700.))*exp(-dd*.42);}
    if(uCir>.01&&a>.012){float d=(11500.-uAlt)/a;vec2 w=vec2(x/F*d,d);vec2 wc=vec2(w.x*.9+w.y*.30,w.y*.30-w.x*.16);vec3 n=texture(uNappe,wc/46000.+uOffC,1.6).rgb,n2=texture(uNappe,wc.yx*vec2(1.,.45)/9000.+uOffC*3.).rgb;float dn=smoothstep(.50,1.45,n.b*n.g+(n2.g-.72)*.55)*smoothstep(.012,.09,a)*smoothstep(.75,.18,a);c=mix(c,vCirr*(.34+.62*n.r)+uNuC*.34*n.r,dn*uCir*.78);}
  }
  if(y<0.){
    float t=max(-a,.0004),st=t+uDd,iv=2./(st+sqrt(max(st*st-uDd*uDd,0.)));vec3 tr=air(3.,a),s=mix(vec3(.0016,.0021,.0036),vec3(.010,.036,.095),smoothstep(.62,.92,uP));float D=uAlt*iv;
    if(uVil>.01){vec2 w=vec2(x/F*D,D);vec3 v=texture(uVille,w/3400.+uOffV,-1.).rgb,v2=texture(uVille,w.yx/8900.+uOffV.yx*.382,-.7).rgb;v*=mix(vec3(1.),.35+1.9*texture(uVille,w/310.+.3).rgb,smoothstep(1500.,300.,D));s+=(pow(v,vec3(2.5))*(.45+3.2*v2.g*v2.g)*2.1+pow(v2,vec3(2.6))*.5)*uVil*smoothstep(110.,420.,D);}
    if(uPis>.01&&D<460.){
      float X=x/F*D+uX;vec3 n=texture(uNappe,vec2(X*.6,D)/41.).rgb,n2=texture(uNappe,vec2(X,D*1.7)/7.).rgb;
      float pis=smoothstep(26.,27.,D)*smoothstep(79.,78.,D),mou=mix(.10,.62,smoothstep(.45,.95,n.g))*mix(.35,1.,pis);
      vec3 rf=brume*0.+dec(air(0.,t*1.02))+mie(t,vec2(ds.x,t-uSol.y));vec4 tt=tours(x+(n2.g-.5)*.010,t*1.06,3.2);rf=mix(rf,tt.rgb*2.6+vHor*.03,tt.a);
      vec3 b=mix(vec3(.0030,.0036,.0030),vec3(.0105,.0110,.0135)*(.75+.5*n2.g),pis);
      float lg=smoothstep(.55,.35,abs(D-52.5))*smoothstep(.30,.31,abs(fract(X/50.)-.5)+.0)*pis+smoothstep(.5,.3,abs(D-30.))+smoothstep(.5,.3,abs(D-75.));b+=vec3(.055,.055,.060)*lg*(.4+.6*n2.g);
      s=mix(s,b+rf*mou*(.30+.45*pow(1.-min(t,1.),6.)),uPis*smoothstep(460.,150.,D));
    }
    c*=mix(1.,.38+.62*smoothstep(.16,.0,t),smoothstep(.70,.95,uP));brume=mix(brume,c,smoothstep(.70,.95,uP));c=s*mix(vec3(1.),tr,step(30.,D))+c;
    if(uNap>.01){float Dn=max(uAlt-2500.,60.)*iv;vec2 w=vec2(x/F*Dn,Dn);vec3 n=mix(texture(uNappe,w/uEch.x+uOffN.xy).rgb,texture(uNappe,w/uEch.y+uOffN.zw).rgb,uEch.z);n=pow(n,vec3(1.4));
      vec3 cn=uNuC*n.r*1.05+vAmb*n.g;float esp=smoothstep(.72,.95,uP);float cov=clamp(mix(n.b*uEch.w,(n.b*n.g-.42)*1.9,esp),0.,1.);cn*=mix(vec3(1.),mix(vec3(.20,.25,.36),vec3(1.),smoothstep(.55,.02,t)),esp);vec3 trn=mix(tr,vec3(1.),mix(.45,.80,esp));if(uP>.84){vec3 v=texture(uVille,w/uEch.y*3.1+uOffN.zw*3.1).rgb;c+=pow(v,vec3(2.6))*vec3(1.,.72,.42)*(uP-.84)*4.5*(1.-cov)*tr;}
      c=mix(c,cn*trn+brume,cov*uNap);}
  }
  if(uTou>.01){vec4 t=tours(x,a,uLod[5]*0.+.35);c=mix(c,t.rgb*1.5+vHor*mix(.10,.035,clamp((uAlt-3.+1500.*a)/200.,0.,1.)),t.a*uTou);}
  if(uBan>.01)for(int i=0;i<6;i++){float D=uDis[i],v=(uAlt+D*a-1650.)/1760.;if(v<=0.||v>=1.)continue;float pair=float(i-(i/2)*2);
    vec3 n=textureLod(uBande,vec2(x/F*D/10240.+uOff[i],(1.-clamp(v,.004,.996))*.5+.5*pair),uLod[i]).rgb;n=pow(n,vec3(1.4));
    float A=n.b*smoothstep(0.,mix(.62,.20,smoothstep(1200.,2300.,uAlt)),v)*uPds[i];if(A<.004)continue;vec3 cn=uNuC*n.r*.95+vAmb*n.g*.95;cn+=uSoc*.10*n.r*n.r*exp(-ls*6.);c=mix(c,mix(vHor*.85+mie(a,ds)*.6,cn,exp(-D/46000.)),A*uBan);}
  if(uPis>.01){ // feux de piste, avec leur reflet sur le bitume mouillé
    for(int i=0;i<4;i++){float z=i==0?28.5:i==1?77.:i==2?128.:210.,pas=i<2?30.:i==2?24.:46.,yl=-(uAlt-.35)/z,X=(x/F*z+uX)/pas+float(i)*.37,dx=(fract(X)-.5)*pas/z,dy=a-yl;vec3 k=i<2?vec3(1.,.80,.50):i==2?vec3(.12,.34,1.):vec3(1.,.42,.10);
      float s0=i==0?.0052:i==1?.0030:.0020,sx=s0+uFlou/z,e=s0/sx;float g=exp(-dx*dx/(sx*sx)-dy*dy/(s0*s0))*3.2+exp(-dx*dx/(sx*sx*14.)-dy*dy/(s0*s0*14.))*.42;float rx=sx*1.25;if(dy<0.)g+=exp(-dx*dx/(rx*rx)+dy*(i==0?16.:26.))*.42*smoothstep(0.,-.004,dy);
      c+=k*g*e*uPis*(i<2?1.:.7);}
  }
  if(uDens>.004){float n=textureLod(uBande,vec2(q.x*.16+uT*.55,q.y*.20+.72),2.).g,n2=textureLod(uBande,vec2(q.x*.30+uT*1.2,q.y*.33+.16),2.).g;vec3 f=mix(vAmb*.75,uNuC*.42+vAmb*.55,clamp(q.y*.7+n*.5,0.,1.));c=mix(c,f*(.70+.45*n),clamp(uDens*(.62+.6*n2),0.,1.));}
  c*=1.-uSombre*.62;c=ton(c);float g=al(gl_FragCoord.xy+fract(uT)*61.);o=vec4(c+(g-.5)/170.,1.);
}`;
  const VS_ECR = `#version 300 es
in vec2 a;out vec2 u;void main(){u=a*.5+.5;gl_Position=vec4(a,0.,1.);}`;
  const FS_ECR = `#version 300 es
precision highp float;uniform sampler2D uFond,uNappe;uniform vec2 uR;uniform float uT;uniform vec4 uChaud,uOnde;uniform vec2 uChd;in vec2 u;out vec4 o;
void main(){vec2 k=vec2(uR.x/uR.y,1.),q=u*k,d=vec2(0.);
  if(uChaud.z>0.){vec2 r=q-uChaud.xy;float l=dot(r,uChd),w=abs(dot(r,vec2(-uChd.y,uChd.x)));float m=smoothstep(0.,.02,l)*smoothstep(uChaud.z,0.,l)*smoothstep(.035+l*.16,0.,w);if(m>0.){vec2 n=texture(uNappe,vec2(l*2.2-uT*1.9,w*5.+uT*.3)).rg+texture(uNappe,vec2(l*4.7-uT*3.1,w*9.)).gr-1.2;d+=n*m*uChaud.w;}}
  float li=0.;if(uOnde.w>0.){vec2 r=q-uOnde.xy;r.y*=1.25;float l=length(r),e=(l-uOnde.z)/(.03+uOnde.z*.10);float b=exp(-e*e);d-=r/max(l,.001)*b*uOnde.w*.055;li=b*uOnde.w*.13;}
  vec3 c=texture(uFond,(q+d)/k).rgb;c+=li;vec2 v=u-.5;c*=1.-dot(v,v)*.42;o=vec4(c,1.);}`;
  // avion : métal, laque et verre qui reflètent le vrai ciel de l'étape en cours
  const MAT = { // couleur (linéaire), métal, rugosité, vernis, lumière
    noir: [.0052, .0058, .0085, 0, .34, 1, 0], or: [1, .62, .22, 1, .17, 0, 0], acier: [.52, .53, .56, 1, .26, 0, 0], vitre: [.004, .006, .009, 0, .05, 1, 0], hublot: [1, .56, .22, 0, .3, .5, 2.1], joint: [.003, .003, .004, 0, .5, 0, 0], sombre: [.012, .012, .014, .4, .5, 0, 0], pneu: [.012, .012, .013, 0, .7, 0, 0],
    feu: [1, .32, .08, 0, .6, 0, 3], feu_g: [1, .03, .02, 0, .5, 0, 4], feu_d: [.03, 1, .20, 0, .5, 0, 4], feu_b: [1, 1, 1, 0, .5, 0, 4], cuivre: [.96, .45, .26, 1, .17, 0, 0], cuivre2: [.40, .15, .08, 1, .32, 0, 0], creme: [.70, .60, .42, 0, .3, .7, 0], laiton: [.90, .62, .26, 1, .2, 0, 0],
    furtif: [.020, .021, .025, .3, .42, .12, 0], furtif2: [.060, .062, .070, .4, .36, .1, 0], ambre: [.42, .18, .03, .85, .07, 1, 0], lueur: [1, .42, .10, 0, .5, 0, 2.2], blanc: [.72, .72, .70, 0, .36, .4, 0], tuile: [.018, .018, .021, 0, .46, .1, 0], rouge: [.45, .035, .014, 0, .3, .7, 0], cuir: [.10, .03, .012, 0, .5, 0, 0], chrome: [.8, .81, .83, 1, .06, 0, 0]
  };
  const VS_AVI = `#version 300 es
in vec3 aP,aN;in float aA;in float aM;uniform mat3 uM;uniform vec3 uPos;uniform vec2 uAsp;uniform float uE,uTr,uHel;uniform vec3 uPiv;out vec3 vN;out float vA;flat out int vM;out vec3 vP;
void main(){vec3 p=aP*uE,n=aN;if(uHel!=0.){float c=cos(uHel),s=sin(uHel);mat2 r=mat2(c,s,-s,c);p.yz=r*(p.yz-uPiv.yz)+uPiv.yz;n.yz=r*n.yz;}p.z+=(1.-uTr)*.17;vP=p;vec3 v=uM*vec3(p.x,p.z,-p.y);vN=uM*vec3(n.x,n.z,-n.y);vA=aA;vM=int(aM+.5);
  float k=1./(1.-v.z*.11);vec2 s=uPos.xy+v.xy*uPos.z*k;gl_Position=vec4(s*uAsp*2.-1.,-v.z*.35,1.);}`;
  const FS_AVI = COMMUN + `
uniform vec4 uMc[25],uMr[25];uniform vec3 uSoc,uBas,uL,uCl;uniform vec4 uBrume;uniform float uClef,uGaz,uCli,uAlpha,uFlip;in vec3 vN,vP;in float vA;flat in int vM;out vec4 o;
vec3 env(vec3 d,float ro,float kl){float a=asin(clamp(d.y,-1.,1.)),k=smoothstep(-.75,.85,dot(normalize(d.xz+1e-4),vec2(.58,-.81))),w=.02+ro*.55;vec3 e=vec3(0.);for(int i=0;i<3;i++){float b=a+float(i-1)*w;e+=mix(dec(air(1.,b)),dec(air(0.,b)),k)*(i==1?.5:.25);}
  e+=uBas*smoothstep(.05+ro*.3,-.06-ro*.3,a);float l=.05+ro*.30;float s=smoothstep(.46-l,.46+l,d.y)*smoothstep(.80+l,.80-l,d.y)*smoothstep(-.6,.3,d.z)*(.55+.45*smoothstep(-.7,.6,d.x));float s2=smoothstep(.09+l,.0,abs(d.y+.34))*smoothstep(-.1,.6,d.z)*.12;return e+uCl*(s+s2)*uClef*kl/(1.+ro*1.1);}
void main(){vec4 C=uMc[vM],Q=uMr[vM];vec3 n=normalize(vN);if(n.z<0.)n=-n;vec3 r=reflect(vec3(0.,0.,-1.),n);float nv=max(n.z,.001),ro=Q.x,ao=vA;
  vec3 f0=mix(vec3(.045),C.rgb,C.a),fr=f0+(max(vec3(1.-ro),f0)-f0)*pow(1.-nv,5.);float so=clamp(ao*1.15,0.,1.);
  float nl=max(dot(n,uL),0.);vec3 h=normalize(uL+vec3(0.,0.,1.));float nh=max(dot(n,h),0.),a2=ro*ro*ro*ro+.0004,dn=nh*nh*(a2-1.)+1.,sp=min(a2/(3.1416*dn*dn),40.)*.25;
  vec3 dif=C.rgb*(1.-C.a)*(env(n,1.,1.)*.9*ao+uSoc*.16*nl*ao);vec3 c=dif+env(r,ro,mix(3.5,1.,C.a))*fr*so+uSoc*sp*fr*nl*ao*.9;
  if(Q.y>0.){float fc=(.045+.955*pow(1.-nv,5.))*Q.y;float a3=.0012,d3=nh*nh*(a3-1.)+1.;c=c*(1.-fc)+env(r,.02,6.5)*fc*so+uSoc*min(a3/(3.1416*d3*d3),60.)*fc*nl*.5;}
  float em=Q.z;if(vM==8||vM==19)em*=.25+uGaz*1.6;if(vM>=9&&vM<=11)em*=uCli;if(vM!=8&&vM!=19||em>0.)c+=C.rgb*em*step(.001,em)*(vM==4?.75+.25*nv:1.);
  c=mix(c,uBrume.rgb,uBrume.a);if(uFlip<0.){c*=.55;}o=vec4(ton(c),1.)*uAlpha;}`;
  // lumières et flammes : petits rectangles orientés, additionnés à l'image
  const VS_LUM = `#version 300 es
in vec2 a;in vec4 iA,iB,iC;uniform vec2 uAsp;out vec2 u;flat out vec4 vB,vC;void main(){u=a;vB=iB;vC=iC;vec2 d=iA.zw;vec2 q=iC.x>.5?iA.xy+d*(a.x*.5+.5)+vec2(-d.y,d.x)/max(length(d),1e-5)*a.y*iC.y:iA.xy+vec2(a.x*iA.z,a.y*iA.w);gl_Position=vec4(q*uAsp*2.-1.,0.,1.);}`;
  const FS_LUM = `#version 300 es
precision highp float;uniform sampler2D uNappe;uniform float uT;in vec2 u;flat in vec4 vB,vC;out vec4 o;
void main(){float ty=vC.x;vec3 c;float al=0.;
  if(ty<.5){float r=length(u);float g=pow(max(0.,1.-r),2.4)*.55+exp(-r*r*46.);c=vB.rgb*g*vB.a;}
  else if(ty<1.5){float x=u.x*.5+.5;float n=texture(uNappe,vec2(x*.55-uT*2.6+vC.w,u.y*.16+vC.w)).g+texture(uNappe,vec2(x*1.3-uT*4.4,u.y*.3+vC.w*2.)).r*.6-.85;float w=mix(.62,.10,pow(x,.75))+n*.16*x;float y=abs(u.y)/max(w,.02);float b=smoothstep(1.,.15,y)*pow(1.-x,1.25)*smoothstep(0.,.03,x);float k=exp(-y*y*3.5)*smoothstep(.75,0.,x);
    float di=vC.z>0.?pow(.5+.5*cos(x*vC.z*6.283-1.2),3.)*exp(-y*y*6.)*smoothstep(.85,.1,x):0.;c=vB.rgb*b*1.1+mix(vec3(.5,.62,1.),vec3(1.,.95,.88),k)*k*.9+vec3(1.,.9,.75)*di*.9;c*=vB.a;}
  else{float r=length(u);float an=atan(u.y,u.x);float b=pow(.5+.5*cos(an*3.+vC.z),6.);c=vB.rgb*(smoothstep(1.,.96,r)*smoothstep(.12,.2,r)*(.10+.22*b)+smoothstep(.03,.0,abs(r-.965))*.25)*vB.a;al=smoothstep(1.,.96,r)*.10*vB.a;}
  c=1.-exp(-c*1.2);o=vec4(c,al);}`;
  // traînée : vapeur + trait de lumière + voile sous la courbe
  const VS_TRA = `#version 300 es
in vec4 a;uniform vec2 uAsp;out vec2 u;out float vL;void main(){u=a.zw;vL=a.x;gl_Position=vec4(a.xy*uAsp*2.-1.,0.,1.);}`;
  const FS_TRA = `#version 300 es
precision highp float;uniform sampler2D uNappe;uniform float uMode,uT,uA,uDef;uniform vec3 uC,uC2;in vec2 u;in float vL;out vec4 o;
void main(){float k=u.x,s=abs(u.y);if(uMode<.5){float n=texture(uNappe,vec2(vL*1.1+uDef*.9,u.y*.13+.37)).g*.75+texture(uNappe,vec2(vL*2.9+uDef*1.7,u.y*.22+.1)).g*.45;float d=smoothstep(1.,.05,s+(1.-n)*.75*(1.2-k))*mix(.10,.95,k*k)*smoothstep(1.,.985,k);o=vec4(mix(uC2,uC,.5-.5*u.y*sign(1.)+.1),1.)*d*uA;}
  else if(uMode<1.5){float g=exp(-s*s*60.)*1.25+exp(-s*s*7.)*.34;float f=mix(.16,1.,pow(k,1.6));vec3 c=mix(uC,vec3(1.),exp(-s*s*90.)*(.35+.6*k*k*k))*g*f;o=vec4(c,0.)*uA;}
  else{o=vec4(uC,0.)*(1.-u.y)*(1.-u.y)*mix(.03,.20,k)*smoothstep(1.,.93,k)*uA;}}`;
  const VS_VOI = VS_ECR, FS_VOI = `#version 300 es
precision highp float;uniform sampler2D uBande;uniform float uT,uA;uniform vec3 uC,uC2;uniform vec2 uR;in vec2 u;out vec4 o;
void main(){vec2 q=u*vec2(uR.x/uR.y,1.);vec3 n=textureLod(uBande,vec2(q.x*.13+uT*1.05,q.y*.30+.10),1.5).rgb,m=textureLod(uBande,vec2(q.x*.07+uT*1.9+.4,q.y*.24+.62),2.).rgb;float d=clamp(n.b*n.g*.9*smoothstep(0.,.35,u.y)*smoothstep(1.,.6,u.y)+m.b*m.g*.6-.18,0.,1.)*uA;vec3 c=uC*(n.r*.7+m.r*.5)+uC2*n.g;c=max(c,0.);c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14);o=vec4(pow(clamp(c,0.,1.),vec3(1./2.2)),1.)*d;}`;

  /* ----------------------------------------------------------------- chargement */
  const image = f => new Promise((ok, ko) => { const i = new Image(); i.onload = () => (i.decode ? i.decode().catch(() => {}) : Promise.resolve()).then(() => ok(i)); i.onerror = () => ko(new Error('image ' + f)); i.src = f; });
  let imgs = null; const images = () => imgs || (imgs = Promise.all(['air', 'bandes', 'nappe', 'ville', 'tours'].map(n => image(RAC + 'ciel/' + n + '.webp'))).catch(e => { imgs = null; throw e; }));
  const modeles = {};
  async function modele(url) { // maillage compact : voir studio/crash/avions/export.py
    const r = await fetch(url); if (!r.ok) throw new Error(url); const b = await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), o = new Uint8Array(b), n = new DataView(b).getUint32(0, true), t = JSON.parse(new TextDecoder().decode(o.subarray(4, 4 + n)));
    let k = 4 + n; const V = t.v, dz = m => { const s = new Int32Array(m); for (let i = 0; i < m; i++) { const z = o[k + i] | o[k + m + i] << 8; s[i] = (z >>> 1) ^ -(z & 1); } k += 2 * m; return s; }, d8 = m => { const s = new Int8Array(m); let a = 0; for (let i = 0; i < m; i++) { a = (a + o[k + i]) & 255; s[i] = a; } k += m; return s; };
    const s = new ArrayBuffer(V * 12), i16 = new Int16Array(s), i8 = new Int8Array(s), u8 = new Uint8Array(s); // position (3 × 16 bits), normale (3 × 8), occlusion, matière
    for (let c = 0; c < 3; c++) { const d = dz(V); let a = 0; for (let i = 0; i < V; i++) i16[i * 6 + c] = a += d[i]; }
    for (let c = 0; c < 3; c++) { const d = d8(V); for (let i = 0; i < V; i++) i8[i * 12 + 6 + c] = d[i]; }
    { const d = d8(V); for (let i = 0; i < V; i++) u8[i * 12 + 9] = d[i]; } for (let i = 0; i < V; i++) u8[i * 12 + 10] = o[k + i]; k += V;
    const d = dz(t.i), ix = new Uint16Array(t.i); let a = 0; for (let i = 0; i < t.i; i++) ix[i] = a += d[i];
    return Object.assign(t, { sommets: s, index: ix });
  }
  const charge = (id, fin) => { const s = SKINS_CRASH.find(x => x.id === id) || SKINS_CRASH[0], f = !fin && s.vol || s.modele; return modeles[f] || (modeles[f] = modele(f).catch(e => { delete modeles[f]; throw e; })); };

  /* ----------------------------------------------------------------- le peintre */
  async function cree(cv, opt = {}) {
    if (typeof DecompressionStream === 'undefined') return null;
    const gl = cv.getContext('webgl2', { alpha: !!opt.vitrine, premultipliedAlpha: true, antialias: true, depth: true, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: !!opt.garde }); if (!gl) return null;
    const [im] = await Promise.all([images(), charge(opt.avion || 'jet', opt.vitrine)]); if (gl.isContextLost()) return null;
    const sh = (ty, s) => { const x = gl.createShader(ty); gl.shaderSource(x, s); gl.compileShader(x); return x; };
    const prog = (v, f, att) => { const p = gl.createProgram(), a = sh(gl.VERTEX_SHADER, v), b = sh(gl.FRAGMENT_SHADER, f); gl.attachShader(p, a); gl.attachShader(p, b); att.forEach((n, i) => gl.bindAttribLocation(p, i, n)); gl.linkProgram(p); return { p, a, b, u: {} }; };
    const PR = { fond: prog(VS_FOND, FS_FOND, ['a']), ecr: prog(VS_ECR, FS_ECR, ['a']), avi: prog(VS_AVI, FS_AVI, ['aP', 'aN', 'aA', 'aM']), lum: prog(VS_LUM, FS_LUM, ['a', 'iA', 'iB', 'iC']), tra: prog(VS_TRA, FS_TRA, ['a']), voi: prog(VS_VOI, FS_VOI, ['a']) };
    if (!opt.presse) await new Promise(r => setTimeout(r, 30)); // laisse le pilote compiler en parallèle, l'écran ne se fige pas
    for (const k in PR) { const q = PR[k]; if (!gl.getProgramParameter(q.p, gl.LINK_STATUS)) { console.warn('ciel', k, gl.getShaderInfoLog(q.a), gl.getShaderInfoLog(q.b), gl.getProgramInfoLog(q.p)); return null; } const n = gl.getProgramParameter(q.p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(q.p, i).name; q.u[a.replace('[0]', '')] = gl.getUniformLocation(q.p, a); } gl.useProgram(q.p); ['uAir', 'uBande', 'uNappe', 'uVille', 'uTours', 'uFond'].forEach((s, i) => { if (q.u[s]) gl.uniform1i(q.u[s], i); }); }
    // textures
    const aniso = gl.getExtension('EXT_texture_filter_anisotropic'), TX = im.map((x, i) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); gl.texImage2D(gl.TEXTURE_2D, 0, i === 4 ? gl.RGBA : gl.RGB, i === 4 ? gl.RGBA : gl.RGB, gl.UNSIGNED_BYTE, x);
      const S = i === 0 ? gl.CLAMP_TO_EDGE : gl.REPEAT; gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, S); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, i === 2 || i === 3 ? gl.REPEAT : gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, i ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); if (i) gl.generateMipmap(gl.TEXTURE_2D); if (aniso && (i === 2 || i === 3)) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 6); return t; });
    // géométries
    const vao = f => { const v = gl.createVertexArray(); gl.bindVertexArray(v); f(); gl.bindVertexArray(null); return v; }, tamp = (d, t = gl.ARRAY_BUFFER, u = gl.STATIC_DRAW) => { const b = gl.createBuffer(); gl.bindBuffer(t, b); gl.bufferData(t, d, u); return b; };
    const quad = tamp(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1])), attr = (i, n, ty, no, st, o, div) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, ty, no, st, o); if (div) gl.vertexAttribDivisor(i, div); };
    const VQ = vao(() => { gl.bindBuffer(gl.ARRAY_BUFFER, quad); attr(0, 2, gl.FLOAT, false, 0, 0); });
    const LU = new Float32Array(12 * 48); let nl = 0; const bl = tamp(LU.byteLength, gl.ARRAY_BUFFER, gl.DYNAMIC_DRAW), VL = vao(() => { gl.bindBuffer(gl.ARRAY_BUFFER, quad); attr(0, 2, gl.FLOAT, false, 0, 0); gl.bindBuffer(gl.ARRAY_BUFFER, bl); for (let i = 0; i < 3; i++) attr(1 + i, 4, gl.FLOAT, false, 48, i * 16, 1); });
    const TR = new Float32Array(4 * 2 * 72 * 3), bt = tamp(TR.byteLength, gl.ARRAY_BUFFER, gl.DYNAMIC_DRAW), VT = vao(() => { gl.bindBuffer(gl.ARRAY_BUFFER, bt); attr(0, 4, gl.FLOAT, false, 0, 0); });
    let fbo = null, ft = null, fw = 0, fh = 0, W = 1, H = 1, dpr = 1, ech = opt.ech || 1.25, nette = opt.dprMax || 2, mort = false, AV = null, avId = '', demande = 0;
    const mc = new Float32Array(100), mr = new Float32Array(100);
    const it = { ips: 60, perdu: false };
    function pose(id, m) { // envoie le maillage à la carte graphique
      const s = SKINS_CRASH.find(x => x.id === id) || SKINS_CRASH[0]; if (AV) { gl.deleteBuffer(AV.b); gl.deleteBuffer(AV.i); gl.deleteVertexArray(AV.v); } let b, i;
      const v = vao(() => { b = tamp(m.sommets); attr(0, 3, gl.SHORT, true, 12, 0); attr(1, 3, gl.BYTE, true, 12, 6); attr(2, 1, gl.UNSIGNED_BYTE, true, 12, 9); attr(3, 1, gl.UNSIGNED_BYTE, false, 12, 10); i = tamp(m.index, gl.ELEMENT_ARRAY_BUFFER); }); AV = { m, v, b, i, s }; avId = s.id;
      m.mats.forEach((n, k) => { const c = MAT[n]; mc.set(c.slice(0, 4), k * 4); mr.set([c[4], c[5], c[6], 0], k * 4); }); gl.useProgram(PR.avi.p); gl.uniform4fv(PR.avi.u.uMc, mc); gl.uniform4fv(PR.avi.u.uMr, mr);
    }
    pose(opt.avion || 'jet', await charge(opt.avion || 'jet', opt.vitrine));
    it.avion = id => { const n = ++demande; if (id === avId) return Promise.resolve(); return charge(id, opt.vitrine).then(m => { if (n === demande && !mort) pose(id, m); }).catch(() => {}); };
    it.taille = (w, h) => {
      dpr = Math.min(nette, devicePixelRatio || 1); const cw = Math.max(2, Math.round(w * dpr)), ch = Math.max(2, Math.round(h * dpr)); W = w; H = h; if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; } if (opt.vitrine) return;
      const e = Math.min(ech, dpr), a = Math.max(2, Math.round(w * e)), b = Math.max(2, Math.round(h * e)); if (a === fw && b === fh) return; fw = a; fh = b; if (!fbo) { fbo = gl.createFramebuffer(); ft = gl.createTexture(); } gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, ft); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, fw, fh, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach(([k, v]) => gl.texParameteri(gl.TEXTURE_2D, k, v)); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, ft, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    };
    const lum = (x, y, dx, dy, c, a, ty = 0, b = 0, z = 0, w = 0) => { if (nl < 48) { LU.set([x, y, dx, dy, c[0], c[1], c[2], a, ty, b, z, w], nl * 12); nl++; } };
    const M3 = new Float32Array(9), mod1 = v => v - Math.floor(v);
    function matrice(ang, lacet, roulis, tang) { // ordre : roulis (axe de l'avion), tangage léger, lacet, puis inclinaison à l'écran
      const cr = Math.cos(roulis), sr = Math.sin(roulis), cy = Math.cos(lacet), sy = Math.sin(lacet), cp = Math.cos(ang), sp = Math.sin(ang), ct = Math.cos(tang), st = Math.sin(tang);
      const mul = (A, B) => { const R = new Array(9); for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) R[c * 3 + r] = A[r] * B[c * 3] + A[3 + r] * B[c * 3 + 1] + A[6 + r] * B[c * 3 + 2]; return R; };
      M3.set(mul([1, 0, 0, 0, ct, st, 0, -st, ct], mul([cp, sp, 0, -sp, cp, 0, 0, 0, 1], mul([cy, 0, -sy, 0, 1, 0, sy, 0, cy], [1, 0, 0, 0, cr, sr, 0, -sr, cr])))); return M3; // la vue plonge un peu (tang) après tout le reste
    }
    const tour = (p, pos, z) => { const x = p[0], y = p[2], w = -p[1], vx = M3[0] * x + M3[3] * y + M3[6] * w, vy = M3[1] * x + M3[4] * y + M3[7] * w, vz = M3[2] * x + M3[5] * y + M3[8] * w, k = 1 / (1 - vz * .11); return [pos[0] + vx * z * k, pos[1] + vy * z * k, vz]; };
    function peintAvion(e, A, flip) {
      const q = PR.avi, m = AV.m; gl.useProgram(q.p); gl.uniformMatrix3fv(q.u.uM, false, M3); gl.uniform3f(q.u.uPos, A.x, A.y, A.z); gl.uniform2f(q.u.uAsp, H / W, 1); gl.uniform1f(q.u.uE, m.e); gl.uniform1f(q.u.uP, e.p); gl.uniform3fv(q.u.uSoc, e._soc); gl.uniform3fv(q.u.uBas, e._bas); gl.uniform3f(q.u.uCl, 1, .97, .93); gl.uniform1f(q.u.uClef, e._clef);
      const l = [.70, .34 + (e.p > .4 ? .06 : 0), -.42], n = Math.hypot(...l); gl.uniform3f(q.u.uL, l[0] / n, l[1] / n, l[2] / n); gl.uniform1f(q.u.uGaz, A.gaz); gl.uniform1f(q.u.uCli, e._cli); gl.uniform1f(q.u.uAlpha, A.alpha == null ? 1 : A.alpha); gl.uniform1f(q.u.uFlip, flip ? -1 : 1); gl.uniform4f(q.u.uBrume, ...e._brume); gl.bindVertexArray(AV.v);
      gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      if (A.alpha != null && A.alpha < .01) { gl.disable(gl.DEPTH_TEST); return; } const g = m.g, dr = (k, tr, h) => { if (!g[k][1]) return; gl.uniform1f(q.u.uTr, tr); gl.uniform1f(q.u.uHel, h || 0); gl.drawElements(gl.TRIANGLES, g[k][1], gl.UNSIGNED_SHORT, g[k][0] * 2); };
      dr(0, 1); dr(1, 1); if (A.train > .02) dr(2, A.train); if (g[3][1]) { gl.uniform3fv(q.u.uPiv, m.pivot); dr(3, 1, A.helice || .3); } gl.disable(gl.DEPTH_TEST);
    }
    /* e : { t, dt, p, alt, camX, vit, dens, sombre, secX, secY, avion:{x,y,taille,ang,lacet,roulis,gaz,train,alpha,helice,plein}, courbe:{pts,n,a}, onde:{x,y,r,f} } — positions en px de la scène, y vers le bas */
    it.rends = e => {
      if (mort || gl.isContextLost()) return false; const as = W / H, p = e.p, alt = e.alt, T = e.t; nl = 0;
      const hor = lit(ETAPES.hor, p) + (e.secY || 0) / H, kd = lit(ETAPES.courbe, p), nua = lit(ETAPES.nuage, p); e._soc = lit(ETAPES.sol, p); e._bas = lit(ETAPES.bas, p); e._clef = lit(ETAPES.clef, p) * (1 - .4 * (e.sombre || 0)); e._cli = .35 + ((T * .8) % 1 < .12 ? 1.6 : 0);
      const sx = as * .30 / F, sy = lit(ETAPES.solEl, p) * Math.PI / 180;
      if (!opt.vitrine && !e.fige) { // ---- 1. décor
        gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, fw, fh); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); const q = PR.fond, u = q.u; gl.useProgram(q.p); gl.bindVertexArray(VQ);
        gl.uniform2f(u.uR, fw, fh); gl.uniform1f(u.uP, p); gl.uniform1f(u.uH, hor); gl.uniform1f(u.uK, kd / (as * as * .25)); gl.uniform1f(u.uAlt, alt); gl.uniform1f(u.uDd, Math.sqrt(2 * alt / 6.36e6) * .8); gl.uniform1f(u.uT, T % 1000); gl.uniform1f(u.uDens, e.dens || 0); gl.uniform1f(u.uEto, lit(ETAPES.etoiles, p)); gl.uniform1f(u.uSombre, e.sombre || 0); gl.uniform1f(u.uAmbG, lit(ETAPES.amb, p));
        gl.uniform3f(u.uSol, sx, sy, .0125 - .004 * p); gl.uniform3fv(u.uSoc, e._soc); gl.uniform3fv(u.uNuC, nua); const X = e.camX;
        gl.uniform1fv(u.uDis, DIST); { const b = Math.max(0, Math.min(1, (alt - 1300) / 900)); gl.uniform1fv(u.uPds, [1, .95, .80, .42, .0, .0].map(w => w + (1 - w) * b)); } gl.uniform1fv(u.uOff, DIST.map((d, i) => mod1(X / 10240 * (1 + 0 * d) + DEC[i]))); gl.uniform1fv(u.uLod, DIST.map(d => Math.max(0, Math.log2(d / (F * fh) / 5))));
        const ss = (a, b, x) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
        gl.uniform1f(u.uBan, 1 - ss(16000, 26000, alt)); gl.uniform1f(u.uNap, ss(2300, 3100, alt)); gl.uniform1f(u.uVil, (1 - ss(2300, 3600, alt)) * 1.5); gl.uniform1f(u.uTou, 1 - ss(350, 1100, alt)); gl.uniform1f(u.uPis, 1 - ss(45, 220, alt)); gl.uniform1f(u.uCir, 1 - ss(7000, 10500, alt)); gl.uniform1f(u.uX, X % 213000); gl.uniform1f(u.uFlou, Math.min(3.2, (e.vit || 0) * .016));
        gl.uniform2f(u.uOffV, mod1(X / 3400), .21); gl.uniform2f(u.uOffC, mod1(X * .6 / 52000), mod1(T * .0006)); const z = Math.max(0, Math.log2(Math.max(1, alt / 11000))), f = z - Math.floor(z), s0 = 30000 * Math.pow(2, Math.floor(z)), s1 = s0 * 2; gl.uniform4f(u.uEch, s0, s1, f, 1.32 - .30 * ss(9000, 60000, alt)); gl.uniform4f(u.uOffN, mod1(X / s0), .37, mod1(X / s1), .61);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      }
      gl.viewport(0, 0, cv.width, cv.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      const a = e.avion, A = Object.assign({}, a, { x: a.x / H, y: 1 - a.y / H, z: a.taille / 2 / H }), G = AV.s.gaz, m = AV.m; matrice(-a.ang * Math.PI / 180 * -1, (a.lacet || 0) * Math.PI / 180, (a.roulis || 0) * Math.PI / 180, (a.vue == null ? .10 : a.vue));
      const so = m.sorties.map(s => ({ q: tour([s[0], s[1], s[2]], [A.x, A.y], A.z), d: tour([s[0] - 1, s[1], s[2]], [A.x, A.y], A.z), r: s[3] })), amb = e._bas, dens = e.dens || 0; e._brume = [nua[0] * .25 + amb[0], nua[1] * .25 + amb[1], nua[2] * .3 + amb[2], Math.min(.55, dens * .5)];
      if (!opt.vitrine) { // ---- 2. écran
        const q = PR.ecr, u = q.u; gl.disable(gl.BLEND); gl.useProgram(q.p); gl.bindVertexArray(VQ); gl.uniform2f(u.uR, cv.width, cv.height); gl.uniform1f(u.uT, T % 600); const s = so[0], dx = s.d[0] - s.q[0], dy = s.d[1] - s.q[1], l = Math.hypot(dx, dy) || 1, g = a.gaz * (a.alpha == null ? 1 : a.alpha); gl.uniform4f(u.uChaud, s.q[0], s.q[1], g > .02 ? A.z * (.7 + g * 1.2) : 0, .0045 + .006 * g); gl.uniform2f(u.uChd, dx / l, dy / l);
        const o = e.onde; gl.uniform4f(u.uOnde, o ? o.x / H : 0, o ? 1 - o.y / H : 0, o ? o.r / H : 0, o ? o.f : 0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        if (e.sol && alt < 90 && a.train > .5) { // sur la piste : ombre de contact et reflet dans le bitume mouillé
          const ys = A.y + m.sol * A.z; gl.enable(gl.SCISSOR_TEST); gl.scissor(0, 0, cv.width, Math.max(0, Math.round((ys - .002) * cv.height))); const B = Object.assign({}, A, { y: 2 * ys - A.y, alpha: .30 * (1 - Math.min(1, alt / 25)), gaz: a.gaz }), sv = M3.slice(); M3[1] *= -1; M3[4] *= -1; M3[7] *= -1; if (B.alpha > .01) { gl.clear(gl.DEPTH_BUFFER_BIT); peintAvion(e, B, true); gl.clear(gl.DEPTH_BUFFER_BIT); } M3.set(sv); gl.disable(gl.SCISSOR_TEST);
        }
        if (e.courbe && e.courbe.n > 1 && e.courbe.a > .01) traine(e, nua);
      }
      // flammes derrière l'avion
      const al = a.alpha == null ? 1 : a.alpha, gz = a.gaz * al; if (gz > .02) so.slice().sort((x, y) => x.q[2] - y.q[2]).forEach((s, i) => { const L = G.l * (.25 + 1.25 * a.gaz * a.gaz) * (1 + .06 * Math.sin(T * 61 + i * 2)), dx = (s.d[0] - s.q[0]) * L, dy = (s.d[1] - s.q[1]) * L; if (!G.helice || a.gaz > .9) lum(s.q[0], s.q[1], dx, dy, G.c, gz * (G.helice ? .5 : 1), 1, s.r * A.z * 1.5, a.gaz > .6 ? 4 + a.gaz * 3 : 0, i * .37); lum(s.q[0] + dx * .06, s.q[1] + dy * .06, A.z * .20 * (.6 + a.gaz), A.z * .20 * (.6 + a.gaz), G.c, .34 * gz); });
      lumieres(); nl = 0; peintAvion(e, A, false);
      // feux de navigation, disque d'hélice, éclat des tuyères
      const fl = e._cli > 1 ? 1 : .25; if (al > .1) { const nav = m.g[1][1] ? navs(m) : []; nav.forEach(n => { const q = tour(n.p, [A.x, A.y], A.z); if (n.k === 'feu_b' || q[2] > -.05) lum(q[0], q[1], A.z * (n.k === 'feu_b' ? .26 : .17) * (.4 + fl * .6), A.z * (n.k === 'feu_b' ? .26 : .17) * (.4 + fl * .6), MAT[n.k], .9 * fl * al); }); }
      if (m.g[3][1] && a.helice) { const q = tour(m.pivot, [A.x, A.y], A.z), nx = Math.abs(M3[0]); lum(q[0], q[1], .378 * A.z * Math.sqrt(Math.max(.02, 1 - nx * nx)), .378 * A.z, [.9, .8, .68], .8 * al, 2, 0, a.helice); }
      lumieres();
      if (!opt.vitrine && dens > .02) { const q = PR.voi, u = q.u; gl.useProgram(q.p); gl.bindVertexArray(VQ); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.uniform1f(u.uT, (T * .55) % 100); gl.uniform1f(u.uA, Math.min(.85, dens * .95)); gl.uniform2f(u.uR, cv.width, cv.height); gl.uniform3f(u.uC, nua[0] * .7, nua[1] * .7, nua[2] * .7); gl.uniform3f(u.uC2, amb[0] * .8 + .05, amb[1] * .8 + .05, amb[2] * .8 + .07); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
      gl.bindVertexArray(null); return true;
    };
    const navs = m => m._nav || (m._nav = (() => { const i16 = new Int16Array(m.sommets), u8 = new Uint8Array(m.sommets), S = {}; for (let k = m.g[1][0]; k < m.g[1][0] + m.g[1][1]; k++) { const i = m.index[k], n = m.mats[u8[i * 12 + 10]], s = S[n] || (S[n] = [0, 0, 0, 0]); for (let c = 0; c < 3; c++) s[c] += i16[i * 6 + c] / 32767 * m.e; s[3]++; } return Object.keys(S).map(k => ({ k, p: S[k].slice(0, 3).map(v => v / S[k][3]) })); })());
    function lumieres() { if (!nl) return; const q = PR.lum; gl.useProgram(q.p); gl.bindVertexArray(VL); gl.bindBuffer(gl.ARRAY_BUFFER, bl); gl.bufferSubData(gl.ARRAY_BUFFER, 0, LU, 0, nl * 12); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.uniform2f(q.u.uAsp, H / W, 1); gl.uniform1f(q.u.uT, it._t = (it._t || 0) + .016); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, nl); nl = 0; }
    function traine(e, nua) {
      const c = e.courbe, n = Math.min(72, c.n), q = PR.tra, u = q.u, pts = c.pts, X = i => pts[i * 2] / H, Y = i => 1 - pts[i * 2 + 1] / H; let k = 0;
      const ruban = (l0, l1) => { const d = k / 8; for (let i = 0; i < n; i++) { const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1); let tx = X(b) - X(a), ty = Y(b) - Y(a); const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l; const f = i / (n - 1), w = l0 + (l1 - l0) * f; TR.set([X(i) - ty * w, Y(i) + tx * w, f, 1, X(i) + ty * w, Y(i) - tx * w, f, -1], k); k += 8; } return d; };
      const r0 = ruban(.052, .006), r1 = ruban(.020, .024), r2 = k / 8; for (let i = 0; i < n; i++) { const f = i / (n - 1); TR.set([X(i), Y(i), f, 0, X(i), Y(i) - .34, f, 1], k); k += 8; }
      gl.useProgram(q.p); gl.bindVertexArray(VT); gl.bindBuffer(gl.ARRAY_BUFFER, bt); gl.bufferSubData(gl.ARRAY_BUFFER, 0, TR, 0, k); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.uniform2f(u.uAsp, H / W, 1); gl.uniform1f(u.uT, e.t % 600); gl.uniform1f(u.uDef, (e.t * .22) % 50);
      const tr = (mode, d, a, c1, c2) => { if (a <= .01) return; gl.uniform1f(u.uMode, mode); gl.uniform1f(u.uA, a); gl.uniform3fv(u.uC, c1); if (c2) gl.uniform3fv(u.uC2, c2); gl.drawArrays(gl.TRIANGLE_STRIP, d * 2, n * 2); }, cl = v => Math.max(0, Math.min(1, v)), g = v => Math.pow(v / (1 + v), 1 / 2.2);
      const vap = cl((e.alt - 120) / 900) * cl((90000 - e.alt) / 60000) * (1 - (e.dens || 0)); tr(2, r2, c.a * .75, c.c); tr(0, r0, vap * .62 * c.a, [g(nua[0] * 1.2 + .12), g(nua[1] * 1.2 + .12), g(nua[2] * 1.2 + .14)], [g(nua[0] * .3 + .05), g(nua[1] * .3 + .06), g(nua[2] * .4 + .10)]); tr(1, r1, c.a, c.c);
    }
    it.finesse = v => { if (v != null && v !== ech) { ech = v; it.taille(W, H); } return ech; };
    it.nettete = v => { if (v != null && v !== nette) { nette = v; it.taille(W, H); } return nette; };
    it.detruit = () => { mort = true; const x = gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); };
    cv.addEventListener('webglcontextlost', ev => { ev.preventDefault(); it.perdu = true; });
    it.hauteurSol = () => AV.m.sol; it.gaz = () => AV.s.gaz; it.id = () => avId; it.gl = gl; return it;
  }
  return { cree, etape, altitude, lit, ETAPES, P };
})();
