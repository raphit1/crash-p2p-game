'use strict';
/* =====================================================================
   TABLE-CARTES.JS — une vraie table de cartes en 3D (blackjack solo, blackjack entre amis, baccara, Hi-Lo…)
   Styles : css/table-cartes.css (préfixe « tc- »). Chargé dans index.html juste après kit.js.

   PRINCIPE
     Le décor (tapis, rail, sabot) est une image rendue dans Blender. Par-dessus, un plan CSS 3D reprend EXACTEMENT la même caméra :
     une carte placée en (x, y) tombe donc au bon endroit du tapis, avec la bonne perspective, et peut se soulever (z).
     Repère = celui de Blender : x vers la droite, y vers le fond, (0, 0) = centre de l'image, 1 = 1 unité Blender.
     Angles en degrés, sens des aiguilles d'une montre. Cartes : r 0 = As … 12 = Roi, c 0 pique 1 cœur 2 carreau 3 trèfle (comme Kit).

   CRÉER
     const t = TableCartes.cree(el, {               // el : un bloc vide ; il doit avoir une hauteur (CSS)
       dos: 'nuit',                                  // dos des cartes : bordeaux · nuit · ebene (remplacé par le dos équipé du joueur, voir skins.js)
       jetons: nom => '--sj:…',                      // facultatif : série de jetons de cet emplacement (Skins.jetons(pseudo))
       vues: {                                       // v = haut (téléphone), h = large (ordinateur) ; une seule suffit
         v: { ratio: 1.25,                           // hauteur / largeur de l'image
              elevation: 62, focale: 60, cadre: 3,   // LES MÊMES valeurs que scene(...) / camera(...) dans Blender, vise=(0,0,0)
              fond: '/img/ba/table-v.webp',          // sans fond : feutre du kit teinté par --f1 / --f2
              devant: [{ img: '/img/ba/sabot-v.webp', x: 62, y: 3, l: 30 }],   // images posées DEVANT les cartes (sabot…) en % de l'image
              carte: .5, jeton: .26,                 // largeur d'une carte, diamètre d'un jeton (unités)
              sabot: [1.1, 1.2, 210],                // départ des cartes, bien caché sous l'image du sabot : x, y, direction de sortie (0 = vers le fond, 90 = droite, 180 = vers nous)
              defausse: [-1.2, 1.2], banque: [0, 1.4],
              zones: { joueur: { x: 0, y: -.8 }, banque: { x: 0, y: .6, pas: [.5, 0] } },   // ou zones: nom => ({…}) si ça bouge
              mises: { joueur: { x: .7, y: -.8 } } } }   // emplacements de jetons ; ou une fonction
     });
     Zone : { x, y, angle: 0, taille: 1, pas: [.36, 0] (décalage entre cartes, en largeurs de carte), serre: 5 (au-delà, les cartes se resserrent),
              eventail: 0 (degrés d'écart entre deux cartes), centre: true, niveau: 0 (1, 2… = par-dessus les autres mains), total: [dx, dy] (place de la pastille, en largeurs de carte) }

   CARTES (tout renvoie une Promise résolue quand c'est posé ; sons compris)
     t.distribue([{ zone: 'joueur', r: 0, c: 1 }, { zone: 'banque' }], { pas: 320 })
         une par une depuis le sabot. Sans r/c = face cachée. travers: true = carte posée en travers (double). reste: true = garde la face cachée connue
     t.revele('banque', 1, r, c)          retourne sur place la carte n° 1
     t.regarde('banque', 1)               le croupier soulève un coin
     t.glisse('joueur', 1, 'joueur2')     déplace une carte d'une main à l'autre (séparer)
     t.range('joueur')                    remet la main à sa place (si la fonction zones a changé d'avis) ; t.replace() : idem, tout de suite, pour jetons et pastilles
     t.renomme('m1', 'm2')                change le nom d'une main, avec ses jetons et sa pastille
     t.ramasse(['joueur', 'banque'])      tout part à la défausse (sans argument : tout le tapis)
     t.fixe('joueur', [{ r, c }, null])   pose tout de suite, sans animation (retour en cours de partie)
     t.cartes('joueur')                   → [{ r, c } | null, …] ce qui est affiché
   JETONS
     t.mise('joueur', 150, { de: 'joueur' | 'banque' | [x, y] })     pose ou complète la pile (le montant est le NOUVEAU total)
     t.paie('joueur', 150)                le croupier pose le gain à côté, puis t.encaisse('joueur') fait partir tout vers le joueur
     t.prend('joueur')                    le croupier ramasse la mise
     t.fixeMise('joueur', 150)            sans animation (0 = enlève) ;  t.montant('joueur') → montant affiché ;  t.tas() → noms des piles posées
     Emplacement de jetons : { x, y, rayon (halo et anneau de temps), depart: [x, y] (d'où viennent et où repartent les jetons du joueur) }
   HABILLAGE
     t.pastille('joueur', '18', 'actif')  total de la main ; état : '' actif gagne perd egal fort ; null = enlève
     t.halo('joueur', true)               lumière au sol sur un emplacement de mise ;  t.chrono('joueur', resteMs, totalMs) anneau qui se vide ; t.chrono('joueur', 0) l'enlève
     t.ancre(el, x, y, { dx, dy, z })     colle n'importe quel élément HTML à un point du tapis (suit la taille et la caméra)
     t.sol(el, x, y, angle)               couche un élément HTML à plat sur le tapis (dans le plan 3D)
     t.projette(x, y, z)                  → { x, y, s } en pixels dans la scène (s = échelle due à la perspective)
     t.camera(x, y, zoom, ms)             glisse vers un point ; t.camera() revient au plan large
   ORDRE
     t.file(async () => { … })            met à la suite : idéal pour enchaîner les messages du serveur. t.presse(true) = tout instantané (retard à rattraper)
     t.vide()  t.detruit()  t.vue → 'v' | 'h'
   PETITS ÉCRANS : TableCartes.rapide(el, mise) remplit <div class="tc-rapide"> de jetons sous le pouce ; visible si l'écran du jeu a la classe « a-miser ».
   Mode léger / animations réduites : géré tout seul (glissés courts, pas de vol ni de retournement).
   ===================================================================== */
const TableCartes = (() => {
  const RAD = Math.PI / 180, VAL = [5000, 1000, 500, 100, 50, 25, 10, 5, 1], IMG = '/img/bj/';
  const attends = ms => new Promise(ok => setTimeout(ok, ms));
  const mele = (a, b, k) => a + (b - a) * k, borne = (v, a, b) => Math.min(b, Math.max(a, v)), doux = k => { k = borne(k, 0, 1); return k * k * k * (k * (k * 6 - 15) + 10); };
  const son = (n, o) => { if (typeof Sons !== 'undefined' && !document.hidden) Sons.joue(n, o); };
  const div = (cl, parent, html) => { const e = document.createElement('div'); e.className = cl; if (html) e.innerHTML = html; if (parent) parent.append(e); return e; };
  const court = v => v >= 1e6 ? (v / 1e6).toLocaleString('fr-FR', { maximumFractionDigits: 1 }) + ' M' : v >= 1e4 ? (v / 1e3).toLocaleString('fr-FR', { maximumFractionDigits: 1 }) + ' k' : Number(v).toLocaleString('fr-FR');

  function cree(racine, o) {
    racine.classList.add('tc'); racine.textContent = '';
    const cam = div('tc-cam', racine), fond = div('tc-fond', cam), couche = div('tc-jetons', cam), persp = div('tc-persp', cam), plan = div('tc-plan', persp), devant = div('tc-devant', cam), html = div('tc-html', cam);
    const mains = new Map(), piles = new Map(), pastilles = new Map(), ancres = new Set(), sols = new Set(), halos = new Map(), chronos = new Map();
    let vue = '', V = null, L = 0, HH = 0, u = 1, P = 1, co = 1, si = 0, presse = false, queue = Promise.resolve(), oeil = null, mort = false;
    const calme = () => presse || document.hidden || (typeof Kit !== 'undefined' && Kit.calme());

    /* ---------- caméra : les mêmes calculs que Blender ---------- */
    const lis = (src, nom) => (typeof src === 'function' ? src(nom, vue) : src && src[nom]) || null;
    const zone = nom => lis(V.zones, nom) || lis(o.zones, nom) || { x: 0, y: 0 };
    const lieuMise = nom => lis(V.mises, nom) || lis(o.mises, nom) || zone(nom);
    function projette(x, y, z = 0) {
      const X = x * u, Y = -y * u, Z = z * u, y2 = Y * co - Z * si, z2 = Y * si + Z * co, s = P / (P - z2);
      return { x: L / 2 + X * s, y: HH / 2 + y2 * s, s };
    }
    function mesure() {
      const w = racine.clientWidth, h = racine.clientHeight; if (!w || !h || mort) return;
      const noms = Object.keys(o.vues), v = noms.length === 1 ? noms[0] : (w / h < (o.bascule || 1.08) ? 'v' : 'h');
      if (v !== vue) {
        vue = v; V = Object.assign({ ratio: 1, elevation: 60, focale: 60, cadre: 3, carte: .5, jeton: .26, sabot: [1, 1, 210], defausse: [-1, 1], banque: [0, 1.2] }, o.vues[v]);
        racine.dataset.vue = v; fond.className = 'tc-fond' + (V.fond ? '' : ' k-feutre'); habille();
        devant.innerHTML = (V.devant || []).map(d => `<img src="${d.img}" alt="" draggable="false" style="left:${d.x}%;top:${d.y}%;width:${d.l}%">`).join('');
      }
      L = Math.max(w, h / V.ratio); HH = L * V.ratio; u = L / V.cadre; P = L * V.focale / 36; co = Math.cos((90 - V.elevation) * RAD); si = Math.sin((90 - V.elevation) * RAD);
      const bx = (w - L) / 2, by = (h - HH) * (V.cadrageY == null ? .5 : V.cadrageY);
      cam.style.cssText = `width:${L}px;height:${HH}px;left:${bx}px;top:${by}px`; cam.dx = bx; cam.dy = by;
      persp.style.perspective = P + 'px'; plan.style.transform = `rotateX(${90 - V.elevation}deg)`; racine.style.setProperty('--tc-c', V.carte * u + 'px'); racine.style.setProperty('--tc-j', V.jeton * u + 'px');
      mains.forEach((m, n) => m.forEach((k, i) => pose(k, place(n, i, m.length, k)))); piles.forEach(placePile); pastilles.forEach(placePastille);
      ancres.forEach(a => placeAncre(a)); sols.forEach(placeSol); halos.forEach((e, n) => placeRond(e, n)); chronos.forEach((e, n) => placeRond(e.el, n)); visee(0);
    }

    function habille() { const f = V && V.fond; if (!f) { fond.style.backgroundImage = ''; return; } if (!fond.style.backgroundImage || !fond._f || fond._f !== f) fond.style.backgroundImage = `url(${f})`; fond._f = f; if (typeof Skins !== 'undefined') Skins.tapis(f).then(u => { if (V && V.fond === f && !mort) fond.style.backgroundImage = `url(${u})`; }); } // tapis de la boutique
    const finTapis = typeof Bus !== 'undefined' ? Bus.sur('skins', habille) : null;

    /* ---------- cartes ---------- */
    const main = nom => { let m = mains.get(nom); if (!m) mains.set(nom, m = []); return m; };
    function place(nom, i, n, k) {
      const z = zone(nom), w = V.carte * (z.taille || 1), p = z.pas || [.36, 0], m = z.serre || 5, f = n > m ? (m - 1) / (n - 1) : 1, d = (z.centre === false ? i : i - (n - 1) / 2) * f, a = (z.angle || 0) * RAD;
      let dx = d * p[0] * w, dy = d * p[1] * w - (z.eventail ? d * d * z.eventail * .011 * w : 0);
      if (k && k.travers) { dx += .17 * w; dy -= .2 * w; } // posée en travers sans cacher les autres
      return { x: z.x + dx * Math.cos(a) + dy * Math.sin(a), y: z.y - dx * Math.sin(a) + dy * Math.cos(a), a: (z.angle || 0) + d * (z.eventail || 0) + (k ? k.jeu : 0) + (k && k.travers ? 90 : 0), t: z.taille || 1, z: 1 + i * .7 + (z.niveau || 0) * 5 };
    }
    const tr = (x, y, z, a, t) => `translate3d(${(x * u).toFixed(2)}px,${(-y * u).toFixed(2)}px,${z.toFixed(2)}px) rotateZ(${a.toFixed(2)}deg)${t === 1 ? '' : ` scale(${t.toFixed(3)})`}`;
    function pose(k, p) { k.p = p; k.el.style.transform = tr(p.x, p.y, p.z, p.a, p.t); }
    const vrai = c => c && c.r !== undefined && c.r !== null;
    function carte(c, ouverte) {
      const el = div('tc-c', plan, '<i class="tc-o"></i><div class="tc-v"></div>'), v = el.lastChild, k = { el, v, o: el.firstChild, r: vrai(c) ? c.r : null, c: vrai(c) ? c.c : null, ouverte: ouverte && vrai(c), jeu: (Math.random() - .5) * 2.4, travers: !!(c && c.travers) };
      if (vrai(c)) v.insertAdjacentHTML('beforeend', Kit.carte(c.r, c.c)); if (!k.ouverte) v.insertAdjacentHTML('beforeend', dos());
      if (!k.ouverte) v.classList.add('tc-dessous'); return k;
    }
    const dos = () => Kit.dos(typeof o.dos === 'function' ? o.dos() : o.dos);
    const sortie = () => { const [x, y, a = 180] = V.sabot; return { x, y, a, dx: Math.sin(a * RAD), dy: Math.cos(a * RAD) }; };
    // Joue une trajectoire échantillonnée : f(k) → { x, y, z (px), a, t, ry, rx, op } pour k de 0 à 1
    function joue(k, f, duree, delai = 0, N = 26) {
      const A = [], B = [], C = [], D = [], w = V.carte * u;
      for (let i = 0; i <= N; i++) {
        const q = f(i / N), h = q.z / w, off = i / N, c = Math.abs(Math.cos((q.ry || 0) * RAD));
        A.push(Object.assign({ offset: off, transform: tr(q.x, q.y, q.z, q.a, q.t) }, q.op === undefined ? null : { opacity: q.op })); // opacité seulement si besoin : elle aplatit la 3D
        B.push({ offset: off, transform: `rotateX(${(q.rx || 0).toFixed(2)}deg) rotateY(${(q.ry || 0).toFixed(2)}deg)` });
        C.push({ offset: off, transform: `translate3d(${(h * w * .10).toFixed(1)}px,${(h * w * .34).toFixed(1)}px,${(-q.z + .4).toFixed(1)}px) scale(${(mele(.16, 1, c) + h * .22).toFixed(3)},${(1 + h * .16).toFixed(3)})`, opacity: (.85 / (1 + h * 2.6)).toFixed(3) });
        D.push({ offset: off, opacity: q.ry === undefined ? 0 : (Math.exp(-Math.pow(((q.ry > 90 ? 180 - q.ry : q.ry) - 34) / 20, 2)) * .75).toFixed(3) });
      }
      const opt = { duration: duree, delay: delai, fill: 'backwards', easing: 'linear' }, l = k.v.querySelector('.tc-l');
      k.el.animate(A, opt); k.v.animate(B, opt); k.o.animate(C, opt); if (l) l.animate(D, opt);
    }
    const glace = k => { if (!k.v.querySelector('.tc-l')) k.v.insertAdjacentHTML('beforeend', '<b class="tc-l"></b><b class="tc-l tc-l2"></b><b class="tc-e"></b>'); };
    // une fois posée, la carte redevient une simple image (moins de calques pour le téléphone)
    function allege(k) { k.v.querySelectorAll('.tc-l,.tc-e').forEach(e => e.remove()); if (k.ouverte) { k.v.querySelectorAll('.k-dos').forEach(e => e.remove()); k.v.classList.remove('tc-dessous'); } k.el.classList.remove('tc-vole'); }
    const pan = x => borne(x / (V.cadre * .5), -1, 1) * .6;

    async function distribue(liste, opt = {}) {
      if (!V || !liste.length) return;
      const pas = calme() ? 60 : opt.pas || 320, S0 = sortie(), vite = calme(), duree = vite ? 200 : opt.duree || 820, w = V.carte;
      const total = {}; mains.forEach((m, n) => { total[n] = m.length; }); liste.forEach(c => { total[c.zone] = (total[c.zone] || 0) + 1; });
      let t = 0;
      liste.forEach((c, n) => {
        const m = main(c.zone), tourne = vrai(c) && !c.reste, k = carte(c, vite && tourne); m.push(k);
        const i = m.length - 1, but = place(c.zone, i, total[c.zone], k), delai = n * pas; t = delai + duree;
        // les cartes déjà là se décalent pour laisser la place
        m.slice(0, i).forEach((v, j) => { const p = place(c.zone, j, total[c.zone], v); if (v.p && (Math.abs(v.p.x - p.x) + Math.abs(v.p.y - p.y)) > .002) { const d = v.p; pose(v, p); if (!vite) v.el.animate([{ transform: tr(d.x, d.y, d.z, d.a, d.t) }, { transform: tr(p.x, p.y, p.z, p.a, p.t) }], { duration: 380, delay: delai + duree * .18, fill: 'backwards', easing: 'cubic-bezier(.3,.8,.3,1)' }); } });
        k.p = but; pose(k, but);
        if (vite) { if (presse || document.hidden) return; k.el.animate([{ transform: tr(mele(but.x, S0.x, .35), mele(but.y, S0.y, .35), but.z, but.a, but.t), opacity: 0 }, { transform: tr(but.x, but.y, but.z, but.a, but.t), opacity: 1 }], { duration: duree, delay: delai, fill: 'backwards', easing: 'ease-out' }); son('carte_glisse', { delai: delai / 1000, v: .7 }); return; }
        if (tourne) k.v.classList.add('tc-dessous'); glace(k); k.el.classList.add('tc-vole');
        const cx = S0.x + S0.dx * w * 2.5, cy = S0.y + S0.dy * w * 2.5, wp = w * u * but.t; let a0 = S0.a - 180; while (a0 - but.a > 90) a0 -= 180; while (a0 - but.a < -90) a0 += 180;
        const spin = (n % 2 ? 1 : -1) * (5 + Math.random() * 7);
        joue(k, q => {
          const e = 1 - Math.pow(1 - q, 2.35), e1 = 1 - e, x = e1 * e1 * S0.x + 2 * e1 * e * cx + e * e * but.x, y = e1 * e1 * S0.y + 2 * e1 * e * cy + e * e * but.y;
          const r = tourne ? doux((q - .36) / .50) : 1, ry = tourne ? 180 * (1 - r) : 180, leve = tourne ? Math.sin(ry * RAD) * wp * .56 : 0;
          return { x, y, z: mele(2.5, but.z, doux((q - .8) / .2)) + leve, a: mele(a0, but.a, e) + spin * Math.sin(e * Math.PI), t: but.t, ry, rx: tourne ? -7 * Math.sin(ry * RAD) : 0};
        }, duree, delai); if (delai) { k.el.style.visibility = 'hidden'; setTimeout(() => { k.el.style.visibility = ''; }, delai + 8); }
        const d = delai / 1000, px = pan(but.x); son('carte_glisse', { delai: d + .01, pan: pan(S0.x), v: .8 }); if (tourne) son('carte_retourne', { delai: d + duree * .00052, pan: px, v: .55 }); son('carte_pose', { delai: d + duree * .00082, pan: px, v: tourne ? .55 : .4 });
        setTimeout(() => { k.ouverte = tourne; if (tourne) k.v.classList.remove('tc-dessous'); allege(k); if (c.quand) c.quand(); }, delai + duree + 24);
      });
      await attends(t + (vite ? 0 : 40));
    }
    async function revele(nom, i, r, c, opt = {}) {
      const k = main(nom)[i]; if (!k || k.ouverte) return; const vite = calme();
      k.v.querySelectorAll('.k-carte:not(.k-dos)').forEach(e => e.remove()); k.v.insertAdjacentHTML('afterbegin', Kit.carte(r, c)); k.r = r; k.c = c; k.ouverte = true;
      if (vite) { k.v.classList.remove('tc-dessous'); allege(k); son('carte_retourne', { v: .6 }); return; }
      glace(k); k.el.classList.add('tc-vole'); k.v.classList.remove('tc-dessous'); const p = k.p, w = V.carte * u * p.t, duree = opt.duree || 720;
      joue(k, q => { const e = doux((q - .06) / .86), ry = 180 * (1 - e), s = Math.sin(ry * RAD); return { x: p.x + s * V.carte * .10, y: p.y, z: p.z + s * w * .60, a: p.a, t: p.t * (1 + s * .03), ry, rx: -9 * s }; }, duree);
      son('carte_retourne', { delai: duree * .00022, pan: pan(p.x), v: .9 }); son('carte_pose', { delai: duree * .00082, pan: pan(p.x), v: .7 });
      await attends(duree + 20); allege(k);
    }
    async function regarde(nom, i) { // le croupier soulève le bord de sa carte cachée et la repose
      const k = main(nom)[i]; if (!k || k.ouverte || calme()) return; const p = k.p, w = V.carte * u * p.t; k.el.classList.add('tc-vole');
      joue(k, q => { const e = q < .35 ? doux(q / .35) : q < .62 ? 1 : 1 - doux((q - .62) / .38), a = 24 * e; return { x: p.x, y: p.y + .05 * e * V.carte, z: p.z + Math.sin(a * RAD) * w * .7, a: p.a, t: p.t, ry: 180, rx: -a }; }, 1000);
      son('carte_glisse', { v: .4, pan: pan(p.x) }); await attends(1010); k.el.classList.remove('tc-vole');
    }
    function va(k, p, duree, delai = 0, haut = .12) { // déplacement simple, légèrement soulevé
      const d = k.p; pose(k, p); if (calme()) return 0; const w = V.carte * u;
      joue(k, q => { const e = q < .5 ? 4 * q * q * q : 1 - Math.pow(-2 * q + 2, 3) / 2; return { x: mele(d.x, p.x, e), y: mele(d.y, p.y, e), z: mele(d.z, p.z, e) + Math.sin(e * Math.PI) * w * haut, a: mele(d.a, p.a, e), t: mele(d.t, p.t, e), ry: k.ouverte ? undefined : 180 }; }, duree, delai, 18); return duree + delai;
    }
    async function range(nom, duree = 460) { const m = main(nom); let t = 0; m.forEach((k, i) => { t = Math.max(t, va(k, place(nom, i, m.length, k), duree)); }); await attends(t); }
    async function glisse(de, i, vers) { const a = main(de), k = a.splice(i, 1)[0]; if (!k) return; main(vers).push(k); son('carte_glisse', { v: .6, pan: pan(k.p.x) }); await Promise.all([range(de), range(vers)]); }
    async function ramasse(noms, opt = {}) {
      const l = noms || [...mains.keys()], [dx, dy, da = 0] = V.defausse, vite = calme(); let n = 0, t = 0;
      l.forEach(nom => {
        const m = mains.get(nom); if (!m) return; mains.delete(nom);
        m.forEach((k, i) => {
          if (vite) return k.el.remove(); const delai = n * 46 + i * 12, d = k.p, p = { x: dx, y: dy, a: da + k.jeu * 2, t: V.tasse || .92, z: 2 + n }; n += i === m.length - 1 ? 1 : .35;
          k.el.classList.add('tc-vole'); const w = V.carte * u;
          joue(k, q => { const e = q < .5 ? 2 * q * q : 1 - Math.pow(-2 * q + 2, 2) / 2; return { x: mele(d.x, p.x, e), y: mele(d.y, p.y, e), z: 4 + n + Math.sin(e * Math.PI) * w * .16, a: mele(d.a, p.a, e), t: mele(d.t, p.t, e), op: q > .86 ? (1 - q) / .14 : 1 }; }, 560, delai, 18);
          t = Math.max(t, delai + 560); setTimeout(() => k.el.remove(), delai + 555);
        });
        pastille(nom, null);
      });
      if (n && !vite) { son('carte_glisse', { v: .8 }); son('carte_glisse', { v: .7, delai: .16, vitesse: .92 }); son('carte_pose', { v: .7, delai: t / 1000 - .06, pan: pan(dx) }); }
      await attends(t);
    }
    function fixe(nom, cartes) { const m = main(nom); m.forEach(k => k.el.remove()); m.length = 0; cartes.forEach(c => m.push(carte(c, vrai(c)))); if (V) m.forEach((k, i) => pose(k, place(nom, i, m.length, k))); }

    /* ---------- jetons : images rendues sous le même angle que la table, empilées ---------- */
    const detail = (n, max) => { const l = []; n = Math.max(1, Math.floor(n)); for (const v of VAL) while (n >= v && l.length < max) { l.push(v); n -= v; } return l; };
    const jetonsHTML = n => detail(n, 9).map((v, i) => `<b style="--v:${8 - VAL.indexOf(v)};--i:${i};--h:${((i * 7919 + v) % 5 - 2) * .012}"></b>`).join('');
    function pile(nom, montant, suite) {
      const el = div('tc-pile', couche, `<i></i><span>${jetonsHTML(montant)}</span>${o.montants === false ? '' : '<em></em>'}`), p = { el, montant, suite: suite || 0 }; if (o.jetons) el.style.cssText = o.jetons(nom) || ''; const em = el.querySelector('em'); if (em) em.textContent = court(montant); return p;
    }
    function placePile(p, nom) { const m = lieuMise(nom.replace(/\+$/, '')), q = projette(m.x + (p.suite ? (m.cote || 1) * V.jeton * 1.12 : 0), m.y + (p.suite ? (m.recul || 0) * V.jeton : 0)); p.q = q; p.el.style.transform = `translate(${q.x.toFixed(1)}px,${q.y.toFixed(1)}px) scale(${q.s.toFixed(3)})`; p.el.style.zIndex = Math.round(q.y); }
    const point = (d, m) => { const [bx, by] = V.banque; if (Array.isArray(d)) return projette(d[0], d[1]); if (d === 'banque') return projette(bx, by); const a = m.depart || [m.x, m.y - 1]; return projette(a[0], a[1]); };
    function bouge(p, de, a, duree, { delai = 0, fondu = 0, arc = .5 } = {}) {
      const w = V.jeton * u, N = 16, K = []; for (let i = 0; i <= N; i++) { const q = i / N, e = 1 - Math.pow(1 - q, 2.6), h = Math.sin(e * Math.PI) * w * arc, op = fondu < 0 ? Math.min(1, (1 - q) * 5) : fondu > 0 ? Math.min(1, q * 6) : 1; K.push({ transform: `translate(${mele(de.x, a.x, e).toFixed(1)}px,${(mele(de.y, a.y, e) - h).toFixed(1)}px) scale(${mele(de.s, a.s, e).toFixed(3)})`, opacity: op }); }
      p.el.animate(K, { duration: duree, delay: delai, fill: fondu < 0 ? 'both' : 'backwards' });
    }
    async function mise(nom, montant, opt = {}) {
      const avant = piles.get(nom), m = lieuMise(nom), plus = montant - (avant ? avant.montant : 0); if (plus <= 0 && avant) return fixeMise(nom, montant);
      if (avant) avant.el.remove(); const p = pile(nom, montant); piles.set(nom, p); placePile(p, nom); const l = [...p.el.querySelectorAll('span > b')], px = pan(m.x);
      if (calme()) { son('jeton_pose', { pan: px }); return; }
      const de = point(opt.de || 'joueur', m), k0 = avant ? Math.min(l.length - 1, avant.el.querySelectorAll('span > b').length) : 0, dx = (de.x - p.q.x) / p.q.s, dy = (de.y - p.q.y) / p.q.s, w = V.jeton * u;
      l.slice(k0).forEach((im, i) => { // chaque jeton arrive l'un après l'autre et tombe sur la pile
        const K = []; for (let n = 0; n <= 14; n++) { const q = n / 14, e = 1 - Math.pow(1 - q, 2.2); K.push({ translate: `${(dx * (1 - e)).toFixed(1)}px ${(dy * (1 - e) - Math.sin(e * Math.PI) * w * .9).toFixed(1)}px`, opacity: Math.min(1, q * 7) }); }
        im.animate(K, { duration: 430, delay: i * 55, fill: 'backwards' }); son('jeton_pose', { delai: .36 + i * .055, pan: px, v: i ? .5 : .85 });
      });
      const em = p.el.querySelector('em'); if (em && !avant) em.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220, delay: 380, fill: 'backwards' });
      await attends(440 + (l.length - k0) * 55);
    }
    async function paie(nom, montant) {
      if (montant <= 0) return; const vieux = piles.get(nom + '+'); if (vieux) vieux.el.remove(); const p = pile(nom, montant, 1), m = lieuMise(nom); p.el.classList.add('tc-gain'); piles.set(nom + '+', p); placePile(p, nom);
      if (calme()) return son('jetons_pile', { pan: pan(m.x) }); bouge(p, point('banque', m), p.q, 620, { fondu: 1 }); son('jetons_pile', { delai: .42, pan: pan(m.x), v: .9 }); await attends(640);
    }
    async function encaisse(nom) {
      const m = lieuMise(nom), l = [nom, nom + '+'].filter(n => piles.has(n)); if (!l.length) return; const v = point('joueur', m);
      l.forEach((n, i) => { const p = piles.get(n); piles.delete(n); if (calme()) return p.el.remove(); bouge(p, p.q, v, 560, { delai: i * 60, fondu: -1, arc: .25 }); setTimeout(() => p.el.remove(), 560 + i * 60); });
      son('jetons_ramasse', { pan: pan(m.x), v: .8 }); await attends(calme() ? 0 : 560);
    }
    async function prend(nom) {
      const p = piles.get(nom); if (!p) return; piles.delete(nom); const m = lieuMise(nom); if (calme()) return p.el.remove(); bouge(p, p.q, point('banque', m), 640, { fondu: -1, arc: .12 }); setTimeout(() => p.el.remove(), 640); son('jetons_ramasse', { pan: pan(m.x) * .5, v: .55 }); await attends(600);
    }
    function fixeMise(nom, montant) { for (const n of [nom, nom + '+']) { const a = piles.get(n); if (a) a.el.remove(); piles.delete(n); } if (montant > 0) { const p = pile(nom, montant); piles.set(nom, p); if (V) placePile(p, nom); } }

    /* ---------- habillage : pastilles, halos, minuterie, ancres ---------- */
    function pastille(nom, texte, etat = '') {
      let p = pastilles.get(nom); if (texte === null || texte === undefined || texte === '') { if (p) { p.el.classList.add('tc-part'); const e = p.el; setTimeout(() => e.remove(), 200); pastilles.delete(nom); } return; }
      if (!p) { p = { el: div('tc-total', html, '<b></b>') }; pastilles.set(nom, p); if (V) placePastille(p, nom); }
      const b = p.el.firstChild; if (b.textContent !== String(texte)) { if (b.textContent && !calme()) b.animate([{ transform: 'translateY(35%)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 260, easing: 'cubic-bezier(.2,.9,.3,1.2)' }); b.textContent = texte; } p.el.dataset.etat = etat;
    }
    function placePastille(p, nom) { const z = zone(nom), w = V.carte * (z.taille || 1), d = z.total || [0, -1.02], a = (z.angle || 0) * RAD, dx = d[0] * w, dy = d[1] * w, q = projette(z.x + dx * Math.cos(a) + dy * Math.sin(a), z.y - dx * Math.sin(a) + dy * Math.cos(a)); p.el.style.left = q.x + 'px'; p.el.style.top = q.y + 'px'; }
    function placeRond(el, nom) { const m = lieuMise(nom); el.style.transform = `translate3d(${m.x * u}px,${-m.y * u}px,.5px)`; el.style.setProperty('--r', (m.rayon || V.jeton * .82) * u + 'px'); }
    function halo(nom, oui) { let e = halos.get(nom); if (!oui) { if (e) { halos.delete(nom); e.classList.remove('on'); setTimeout(() => e.remove(), 400); } return; } if (e) return; e = div('tc-halo', plan); halos.set(nom, e); if (V) placeRond(e, nom); e.offsetWidth; e.classList.add('on'); }
    function chrono(nom, reste, total) {
      const a = chronos.get(nom); if (a) { a.el.remove(); chronos.delete(nom); } if (!(reste > 0)) return;
      const el = div('tc-chrono', plan, '<svg viewBox="-50 -50 100 100"><circle r="46"/><circle r="46" class="b" pathLength="100"/></svg>'), c = el.querySelector('.b'); chronos.set(nom, { el }); if (V) placeRond(el, nom);
      c.animate([{ strokeDashoffset: 100 - 100 * Math.min(1, reste / total) }, { strokeDashoffset: 100 }], { duration: reste, fill: 'forwards' }); setTimeout(() => el.classList.add('vite'), Math.max(0, reste - 5000));
    }
    function placeAncre(a) { const q = projette(a.x, a.y, a.z); a.el.style.left = q.x + a.dx + 'px'; a.el.style.top = q.y + a.dy + 'px'; }
    function ancre(el, x, y, opt = {}) { let a = [...ancres].find(b => b.el === el); if (!a) { a = { el }; ancres.add(a); el.classList.add('tc-ancre'); html.append(el); } Object.assign(a, { x, y, z: 0, dx: 0, dy: 0 }, opt); if (V) placeAncre(a); return el; }
    function detache(el) { ancres.forEach(a => { if (a.el === el) ancres.delete(a); }); sols.forEach(a => { if (a.el === el) sols.delete(a); }); el.remove(); }
    function placeSol(a) { a.el.style.transform = `translate3d(${a.x * u}px,${-a.y * u}px,.3px) rotateZ(${a.a}deg) translate(-50%,-50%)`; a.el.style.setProperty('--u', u + 'px'); }
    function sol(el, x, y, angle = 0) { let a = [...sols].find(b => b.el === el); if (!a) { a = { el }; sols.add(a); el.classList.add('tc-sol'); plan.append(el); } Object.assign(a, { x, y, a: angle }); if (V) placeSol(a); return el; }

    function renomme(de, vers) { for (const [M, s] of [[mains, ''], [piles, ''], [piles, '+'], [pastilles, '']]) if (M.has(de + s)) { M.set(vers + s, M.get(de + s)); M.delete(de + s); } }
    function replace() { if (!V) return; piles.forEach(placePile); pastilles.forEach(placePastille); ancres.forEach(placeAncre); halos.forEach((e, n) => placeRond(e, n)); chronos.forEach((e, n) => placeRond(e.el, n)); }

    /* ---------- mouvement de caméra ---------- */
    function visee(ms) {
      let t = 'none'; if (oeil) { const w = racine.clientWidth, h = racine.clientHeight, z = oeil.zoom, q = projette(oeil.x, oeil.y), tx = borne(w / 2 - cam.dx - q.x * z, w - cam.dx - L * z, -cam.dx), ty = borne(h * (oeil.haut || .5) - cam.dy - q.y * z, h - cam.dy - HH * z, -cam.dy); t = `translate(${tx.toFixed(1)}px,${ty.toFixed(1)}px) scale(${z})`; }
      cam.style.transition = ms && !calme() ? `transform ${ms}ms cubic-bezier(.45,.05,.15,1)` : 'none'; cam.style.transform = t;
    }
    function camera(x, y, zoom = 1.4, ms = 900, haut = .5) { const n = x === undefined || x === null ? null : { x, y, zoom, haut }; if (JSON.stringify(n) === JSON.stringify(oeil)) return; oeil = n; visee(n ? ms : typeof y === 'number' ? y : ms); }

    /* ---------- vie de la table ---------- */
    function vide() { mains.forEach(m => m.forEach(k => k.el.remove())); mains.clear(); piles.forEach(p => p.el.remove()); piles.clear(); [...pastilles.keys()].forEach(n => pastille(n, null)); [...halos.keys()].forEach(n => halo(n, false)); [...chronos.keys()].forEach(n => chrono(n, 0)); }
    const file = f => (queue = queue.then(() => mort ? null : f()).catch(e => console.error('table', e)));
    const obs = new ResizeObserver(mesure); obs.observe(racine); mesure(); Kit.precharge('cartes');
    return { el: racine, html, get vue() { return vue; }, get V() { return V; }, projette, mesure, distribue, revele, regarde, glisse, range, renomme, replace, ramasse, fixe, cartes: n => (mains.get(n) || []).map(k => k.ouverte || k.r !== null ? { r: k.r, c: k.c } : null), zones: () => [...mains.keys()],
      mise, paie, encaisse, prend, fixeMise, montant: n => piles.has(n) ? piles.get(n).montant : 0, tas: () => [...piles.keys()], pastille, halo, chrono, ancre, detache, sol, camera, file, attends, presse(v) { presse = !!v; }, vide, detruit() { mort = true; if (finTapis) finTapis(); obs.disconnect(); vide(); racine.textContent = ''; racine.classList.remove('tc'); } };
  }
  // rangée de jetons sous le pouce, dans la barre du bas (petits écrans) : el = <div class="tc-rapide">, m = contrôle Kit.mise
  function rapide(el, m) {
    el.innerHTML = [10, 50, 100, 500].map(v => `<button type="button" data-v="${v}" aria-label="Miser ${v}">${Kit.jeton(v, 44)}</button>`).join('') + '<button type="button" class="tc-b" data-f=".5" aria-label="Diviser la mise par deux">÷2</button><button type="button" class="tc-b" data-f="2" aria-label="Doubler la mise">×2</button>';
    el.addEventListener('click', e => { const b = e.target.closest('button'); if (b) m.fixe(b.dataset.v ? +b.dataset.v : Math.max(1, Math.min(Math.max(1, S.balance), Math.floor(m.valeur() * b.dataset.f)))); });
  }
  return { cree, attends, rapide };
})();
