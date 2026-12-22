'use strict';
/* =====================================================================
   SONS.JS — tous les sons et musiques du casino (vrais échantillons, aucun « bip »)

   POUR JOUER UN SON
     Sons.joue('jeton_pose')                       une variante au hasard, jamais deux fois la même de suite
     Sons.joue('piece', { v: .6, vitesse: 1.1, pan: -.5, delai: .2 })
         v       volume (1 = normal)            vitesse  lecture plus rapide = plus aigu (1 = normal)
         pan     -1 gauche … 1 droite           delai    secondes avant de partir
         demi    décalage en demi-tons          hauteur  0 … 1 : note juste choisie dans une gamme (sons marqués ♪)
         variante  n° précis (0, 1, 2…)
       → renvoie { stop(fonduMs) } ou null. On peut l'appeler sans précaution : son inconnu, pas chargé ou onglet caché = silence.
     const b = Sons.boucle('moteur', { v: .5, vitesse: 1 });   b.vitesse(1.4); b.volume(.8); b.stop(400);
       → démarre tout seul dès que la banque est chargée. TOUJOURS appeler stop() dans ferme() du jeu.

   BANQUES : « commun » puis « fete » sont chargées au premier clic. Celle d'un jeu se charge toute seule quand son écran s'ouvre
     (data-monde = identifiant du jeu, voir JEUX plus bas). Sinon : Sons.charge('chevaux', 'podium') → Promise.
     Ajouter la banque d'un jeu à soi :
       Sons.banque('rd', ['roulette', 'poker'])                       ce jeu utilise ces banques
       Sons.banque('rd', { ding: [0.10, 0.45, 0.60, 0.40] }, '/sons/rd.mp3')   fichier à soi : [début, durée, début, durée…] une paire par variante

   AIDES TOUTES PRÊTES
     Sons.picot(h, { pan })      Plinko : note de picot, h = 0 (bas du plateau) … 1 (haut)
     Sons.moteur()               Crash : moteur d'avion → { mult(x), stop() } ; la vitesse suit le multiplicateur x
     Sons.sprint(45)             dernières secondes : battement de cœur + tension qui monte → { stop() }
     Sons.musique('duel')        impose une ambiance (salon · tension · cosmos · duel) ; null = celle de l'écran ouvert.
                                 En temps normal ne rien faire : la musique change toute seule, en fondu, avec l'écran.
     Boutons : tout <button> fait déjà « clic » si rien d'autre ne sonne. data-son="ouvre" pour un autre son, data-son="" pour aucun.
     Sons.journal                les 100 derniers sons joués (pour les tests)

   LISTE DES SONS (♪ = musical, ne change pas de hauteur au hasard · ∞ = boucle, à lancer avec Sons.boucle)
   DOC>
   [commun]
     jeton_pose (un jeton posé) · jetons_pile (petite pile posée) · jetons_ramasse (jetons ratissés, encaissés) · carte_glisse (carte distribuée, glissée) ·
     carte_pose (carte posée, tapis) · carte_retourne (carte retournée, claquement) · melange (paquet mélangé) · piece (pièce d'or) · clic (bouton, bois feutré) ·
     bascule (interrupteur, onglet) · ouvre♪ (panneau qui s'ouvre) · ferme♪ (panneau qui se ferme) · tic (minuterie, bois) · compte_rebours♪ (3, 2, 1) ·
     refus (action refusée, sourd) · notification♪ (deux notes douces) · message♪ (message reçu, bulle) · invitation♪ (ami qui invite) · whoosh_leger (passage d'air) ·
     whoosh_grave (grand mouvement grave) · gong_debut♪ (début de manche) · gain_petit♪ (gain, vibraphone) · gain_moyen♪ (joli gain, harpe) ·
     perte♪ (perdu, très discret)
   [fete]
     pieces_pluie (pluie de pièces) · gain_gros♪ (gros gain, orchestre) · gain_enorme♪ (montée orchestrale, sommet) · applaudissements♪ (salle qui applaudit) ·
     roulement_tambour (suspense, caisse claire)
   <DOC
   Les anciens noms (sound('bet'), sound('win')…) marchent toujours : table ANCIENS plus bas.
   Fabrication : studio hors ligne (48 kHz), crédits et licences dans /sons/CREDITS.txt.
   ===================================================================== */
const Sons = (() => {
  // écrit par l'atelier : banque → fichier et position de chaque variante [début, durée, début, durée…]
  const BANQUES = /*MANIFESTE>*/{
    "commun": {"f":"commun.mp3?v=886991","s":{"jeton_pose":[0.15,0.2531,0.4381,0.25346,0.72656,0.24329,1.00485,0.2801],"jetons_pile":[1.31996,0.53129,1.88625,0.50846,2.42971,0.476],"jetons_ramasse":[2.94071,0.97927,3.95498,1.0334],"carte_glisse":[5.02337,0.25619,5.31456,0.23704,5.5866,0.27313,5.89473,0.2471],"carte_pose":[6.17683,0.2561,6.46794,0.25958,6.76252,0.26244],"carte_retourne":[7.05996,0.39446,7.48942,0.33729,7.86171,0.22],"melange":[8.11671,1.32321,9.47492,1.84227],"piece":[11.35219,0.73188,12.11906,0.64517,12.79923,0.65692],"clic":[13.49115,0.09,13.61615,0.09,13.74115,0.09,13.86615,0.09],"bascule":[13.99115,0.18183,14.20798,0.20187],"ouvre":[14.44485,0.72831,15.20817,0.76996],"ferme":[16.01312,0.72906,16.77719,0.72294],"tic":[17.53513,0.27908,17.84921,0.26887],"compte_rebours":[18.15308,0.70275],"refus":[18.89083,0.2095,19.13533,0.2026],"notification":[19.37294,1.45,20.85794,1.45],"message":[22.34294,0.70842,23.08635,0.6685],"invitation":[23.78985,1.9],"whoosh_leger":[25.72485,0.47615,26.236,0.29927,26.57027,0.27298],"whoosh_grave":[26.87825,1.10371,28.01696,1.41115],"gong_debut":[29.4631,2.0],"gain_petit":[31.4981,1.25,32.7831,1.25,34.0681,1.25],"gain_moyen":[35.3531,2.1,37.4881,2.1],"perte":[39.6231,1.05,40.7081,1.05,41.7931,1.05]},"l":["ouvre","ferme","notification","message","invitation","whoosh_leger","whoosh_grave","gong_debut","gain_petit","gain_moyen","perte"],"n":["ouvre","ferme","compte_rebours","notification","message","invitation","gong_debut","gain_petit","gain_moyen","perte"]},
    "fete": {"f":"fete.mp3?v=fa40d8","s":{"pieces_pluie":[0.15,1.88002,2.06502,2.09702],"gain_gros":[4.19704,3.0,7.23204,3.0],"gain_enorme":[10.26704,4.9995],"applaudissements":[15.30154,3.8],"roulement_tambour":[19.13654,2.98704]},"l":["pieces_pluie","gain_gros","gain_enorme","applaudissements","roulement_tambour"],"n":["gain_gros","gain_enorme","applaudissements"]}
  }/*<MANIFESTE*/;
  // banques et ambiance de chaque écran
  const JEUX = {
    crash: ['crash'], rd: ['roulette'], rl: ['roulette'], ch: ['chevaux'], pd: ['plinko'], pk: ['plinko'], po: ['poker'], du: ['pfc', 'piece'], ph: ['supernova'], sl: ['loup'],
    gr: ['ticket'], ke: ['keno'], mn: ['mines'], dc: ['des'], cf: ['piece'], ice: ['glace'], cr: ['route'], ar: ['arc'], jm: ['gobelets']
  };
  const AMBIANCE = { crash: 'tension', mn: 'tension', ice: 'tension', cr: 'tension', dc: 'tension', pk: 'tension', cf: 'tension', ar: 'tension', sl: 'cosmos', ph: 'cosmos', ke: 'cosmos', rd: 'duel', ch: 'duel', pd: 'duel', bt: 'duel', po: 'duel', du: 'duel' };
  const MARQUE = .05, VOIX = 24, PAR_SON = 6, BASE = (document.currentScript && document.currentScript.src || '/js/').replace(/js\/[^/]*$/, 'sons/');
  const GAMME = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24]; // pentatonique majeure : tout sonne juste ensemble
  const FORTS = { gain_gros: 2.2, gain_enorme: 4.2, fanfare: 4.5, applaudissements: 2.6, jackpot: 4 };
  const sons = {}, lots = {}, dernier = {}, passe = {}, voix = [], journal = [];
  let pret = false, quand = 0;

  const ctx = () => Snd.ac(), vivant = () => { const c = ctx(); if (!c || document.hidden) return null; if (c.state === 'running') return c; c.resume(); return null; };
  const lisse = (p, v, ms = 80) => { const c = ctx(); if (c) p.setTargetAtTime(v, c.currentTime, Math.max(.005, ms / 3000)); };
  const plante = (id, d) => Object.keys(d.s).forEach(n => { sons[n] = { id, n, p: d.s[n], v: (d.v && d.v[n]) || 1, note: !!(d.n && d.n.includes(n)), boucle: !!(d.b && d.b.includes(n)), large: !!(d.l && d.l.includes(n)), buf: null }; });
  Object.keys(BANQUES).forEach(id => plante(id, BANQUES[id]));

  /* ----- chargement ----- */
  const url = f => /^(\/|https?:)/.test(f) ? f : BASE + f;
  function octets(id) { // télécharge le fichier (sans le décoder)
    const l = lots[id] = lots[id] || {};
    return l.oct = l.oct || fetch(url(BANQUES[id].f)).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).catch(() => { l.oct = null; return null; });
  }
  const decode = b => new Promise((ok, ko) => { const p = ctx().decodeAudioData(b, ok, ko); if (p && p.catch) p.catch(ko); });
  // les encodeurs ajoutent un petit silence au début : on retrouve la vraie position grâce au « top » placé à 50 ms
  function recale(buf) { const d = buf.getChannelData(0), n = Math.min(d.length, Math.floor(buf.sampleRate * .14)); let m = 0, k = 0; for (let i = 0; i < n; i++) { const a = Math.abs(d[i]); if (a > m) { m = a; k = i; } } return m > .2 ? k / buf.sampleRate - MARQUE : 0; }
  function tranche(buf, t, l, large, boucle) {
    const sr = buf.sampleRate, i = Math.max(0, Math.round(t * sr)), n = Math.min(buf.length - i, Math.round(l * sr)), ch = large ? Math.min(2, buf.numberOfChannels) : 1, r = ctx().createBuffer(ch, Math.max(1, n), sr);
    for (let c = 0; c < ch; c++) {
      const s = buf.getChannelData(c), d = r.getChannelData(c); d.set(s.subarray(i, i + n));
      if (boucle) { const f = Math.min(n, Math.round(.012 * sr)); for (let k = 0; k < f; k++) { const w = k / f, x = s[i + n + k]; if (x !== undefined) d[k] = d[k] * w + x * (1 - w); } } // raccord inaudible : la suite naturelle de la fin rejoint le début
      else { const f = Math.min(n, 48); for (let k = 0; k < f; k++) d[k] *= k / f; }
    }
    return r;
  }
  function banqueCharge(id) {
    if (!BANQUES[id]) return Promise.resolve(false); const l = lots[id] = lots[id] || {}; if (l.pret) return Promise.resolve(true); if (l.pause > performance.now()) return Promise.resolve(false);
    return l.att = l.att || octets(id).then(async o => {
      l.oct = null; if (!o || !ctx()) throw 0; const b = await decode(o), dec = recale(b);
      for (const n in BANQUES[id].s) { const s = sons[n]; if (s.id !== id) continue; s.buf = []; for (let i = 0; i < s.p.length; i += 2) s.buf.push(tranche(b, s.p[i] + dec, s.p[i + 1], s.large, s.boucle)); }
      l.pret = true; l.att = null; return true;
    }).catch(() => { l.att = null; l.pause = performance.now() + 8000; return false; }); // fichier absent ou réseau coupé : silence, nouvel essai dans 8 s
  }
  const charge = (...ids) => Promise.all(ids.flat().flatMap(i => BANQUES[i] ? [i] : JEUX[i] || []).map(banqueCharge));

  /* ----- lecture ----- */
  function coupe(o, ms = 30) { const c = ctx(); if (!c || o.fini) return; o.fini = true; const t = c.currentTime; try { o.g.gain.cancelScheduledValues(t); o.g.gain.setTargetAtTime(0, t, ms / 3000); o.src.stop(t + ms / 1000 + .05); } catch (e) {} }
  function branche(buf, s, o, bus) {
    const c = ctx(), src = c.createBufferSource(), g = c.createGain(); src.buffer = buf; src.connect(g); let fin = g;
    if (o.pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, o.pan)); g.connect(p); fin = p; }
    fin.connect(bus); const x = { src, g, n: s.n, t: c.currentTime, fini: false };
    src.onended = () => { x.fini = true; const i = voix.indexOf(x); if (i >= 0) voix.splice(i, 1); try { fin.disconnect(); g.disconnect(); } catch (e) {} }; return x;
  }
  const allure = (s, o) => (o.vitesse || 1) * Math.pow(2, (o.demi || 0) / 12) * (o.hauteur != null ? Math.pow(2, GAMME[Math.round(Math.max(0, Math.min(1, o.hauteur)) * (GAMME.length - 1))] / 12) : 1);
  function joue(nom, o = {}) {
    quand = performance.now(); journal.push(nom); if (journal.length > 100) journal.shift();
    const s = sons[nom], c = vivant(); if (!s || !c) return null;
    if (!s.buf) { // pas encore là : on charge, et on joue quand même si ça arrive tout de suite
      const t0 = performance.now(); banqueCharge(s.id).then(ok => { if (ok && performance.now() - t0 < 260) lance(s, o); }); return null;
    }
    return lance(s, o);
  }
  function lance(s, o) {
    const c = vivant(); if (!c) return null; const t = c.currentTime, d = o.delai || 0;
    if (!d && passe[s.n] && t - passe[s.n] < .016) return null; if (!d) passe[s.n] = t; // même son au même instant : une seule fois
    const k = s.buf.length; let i = o.variante != null ? o.variante % k : Math.floor(Math.random() * k); if (o.variante == null && k > 1 && i === dernier[s.n]) i = (i + 1 + Math.floor(Math.random() * (k - 1))) % k; dernier[s.n] = i;
    const memes = voix.filter(v => v.n === s.n && !v.fini); if (memes.length >= PAR_SON) coupe(memes[0]); if (voix.length >= VOIX) { const v = voix.find(x => !x.fini); if (v) coupe(v); }
    const x = branche(s.buf[i], s, o, Snd.out()); x.g.gain.value = (o.v == null ? 1 : o.v) * s.v; x.src.playbackRate.value = allure(s, o) * (s.note ? 1 : .975 + Math.random() * .05); // l'objet réel ne sonne jamais deux fois pareil
    x.src.start(t + d); voix.push(x); if (FORTS[s.n] && (o.v == null || o.v > .4)) Snd.baisse(FORTS[s.n]);
    return { stop: ms => coupe(x, ms) };
  }
  function boucle(nom, o = {}) {
    const s = sons[nom], e = { v: o.v == null ? 1 : o.v, r: allure({}, o), mort: false, x: null };
    const va = () => {
      const c = ctx(); if (e.mort || !c || !s || !s.buf) return; const x = e.x = branche(s.buf[0], s, o, o.bus === 'musique' ? Snd.mus() : Snd.out()); x.src.loop = true; x.src.playbackRate.value = e.r;
      x.g.gain.value = 0; x.g.gain.setTargetAtTime(e.v * s.v, c.currentTime, (o.fondu == null ? 120 : o.fondu) / 3000); x.src.start(c.currentTime, Math.random() * s.buf[0].duration * (o.debut === 0 ? 0 : 1));
    };
    journal.push('∞' + nom); if (s) { if (s.buf) va(); else banqueCharge(s.id).then(ok => { if (ok) va(); }); }
    return {
      vitesse(r, ms) { e.r = r; if (e.x) lisse(e.x.src.playbackRate, r, ms); }, volume(v, ms) { e.v = v; if (e.x) lisse(e.x.g.gain, v * s.v, ms); },
      stop(ms = 250) { if (e.mort) return; e.mort = true; if (e.x) coupe(e.x, ms); }, get actif() { return !!e.x && !e.mort; }
    };
  }

  /* ----- musique : quatre ambiances en fondu enchaîné ----- */
  let voulue = null, imposee = null, jouee = null, permis = false; const garde = new Map();
  const ecran = () => document.documentElement.dataset.monde || 'salon', choix = () => imposee || AMBIANCE[ecran()] || 'salon';
  async function morceau(nom) { // décodé à la demande ; on ne garde en mémoire que les deux derniers
    if (garde.has(nom)) return garde.get(nom); const d = BANQUES['musique_' + nom]; if (!d) return null;
    const o = await octets('musique_' + nom); lots['musique_' + nom].oct = null; if (!o || !ctx()) return null; const b = await decode(o), p = d.s['musique_' + nom], r = tranche(b, p[0] + recale(b), p[1], true, true);
    garde.set(nom, r); for (const k of garde.keys()) { if (garde.size <= 2) break; if (k !== nom && (!jouee || k !== jouee.nom)) garde.delete(k); } return r;
  }
  function eteint(ms) { if (!jouee) return; const j = jouee; jouee = null; coupe(j.x, ms); }
  async function joueMusique() {
    const nom = permis ? choix() : null; if (nom === voulue) return; voulue = nom; if (!nom) return eteint(1200);
    if (jouee && jouee.nom === nom) return; const b = await morceau(nom).catch(() => null); if (voulue !== nom) return; if (!b) { voulue = null; return; }
    eteint(2600); const c = ctx(), x = branche(b, { n: 'musique' }, {}, Snd.mus()); x.src.loop = true; x.g.gain.value = 0; x.g.gain.setTargetAtTime(1, c.currentTime + .05, .75); x.src.start(c.currentTime + .05); jouee = { nom, x };
  }

  /* ----- aides ----- */
  function moteur() { // moteur d'avion : régime et volume suivent le multiplicateur
    const b = boucle('moteur', { v: .0, vitesse: .82, debut: 0 }); b.volume(.5, 1400); b.vitesse(1, 1800);
    return { mult(x) { const k = Math.log2(Math.max(1, x)); b.vitesse(1 + Math.min(.95, k * .17), 260); b.volume(Math.min(.95, .5 + k * .07), 300); }, stop: ms => b.stop(ms == null ? 160 : ms) };
  }
  function sprint(duree = 45) { // la tension monte jusqu'à la dernière seconde
    const t0 = performance.now(), k = boucle('coeur', { v: .35, debut: 0 }), n = boucle('sprint_tension', { v: .0, debut: 0 }); let fin = false;
    const h = setInterval(() => { const u = Math.min(1, (performance.now() - t0) / 1000 / duree); k.volume(.35 + .6 * u, 900); k.vitesse(1 + .42 * u * u, 900); n.volume(.12 + .85 * Math.pow(u, 1.4), 900); if (u >= 1) stop(900); }, 500);
    function stop(ms = 500) { if (fin) return; fin = true; clearInterval(h); k.stop(ms); n.stop(ms); }
    return { stop };
  }
  const picot = (h, o = {}) => joue('picot', Object.assign({ v: .55, hauteur: h }, o));

  /* ----- anciens noms (sound('…')) : tout passe par les nouveaux échantillons ----- */
  let pilote = null;
  const vue = () => typeof S === 'undefined' ? '' : S.view, moteurAuto = () => {
    if (pilote) return; const m = moteur(); pilote = setInterval(() => { if (S.phase === 'playing' && S.view === 'crash') return m.mult(S.shown || 1); clearInterval(pilote); pilote = null; m.stop(220); }, 110);
  };
  const ANCIENS = {
    pkpeg: () => picot(typeof S !== 'undefined' && S.pkNote != null ? S.pkNote : Math.random(), { v: .4 }), pkland: () => joue('case_plinko', { demi: 7 * ((typeof S !== 'undefined' && S.pkNote) || 0) }), pkdrop: 'bille_lachee',
    mngem: 'gemme', mnboom: 'explosion', dice: 'des_roule', dclose: 'perte', coin: 'piece_lancee', card: 'carte_retourne', cardDeal: 'carte_glisse', cardLand: 'carte_pose', cardFlip: 'carte_retourne',
    bet: 'jeton_pose', cancel: 'jetons_ramasse', tick: 'tic', start: 'gong_debut', takeoff: () => { joue('decollage'); moteurAuto(); }, flyoff: 'envol', milestone: 'palier', crash: 'choc',
    win: () => joue(typeof S !== 'undefined' && S.phase === 'ended' ? 'fanfare' : vue() === 'hub' ? 'gain_moyen' : 'gain_petit'), miss: () => { if (vue() === 'ar') joue('fleche_rate'); joue('perte', { delai: vue() === 'ar' ? .12 : 0 }); },
    iceJump: 'pas_glace', iceStep: 'glace_craque', iceLose: 'glace_rompt', slide: 'gobelet_glisse', lift: () => joue(vue() === 'ar' ? 'arc_tend' : 'gobelet_souleve'), twang: 'arc_tir',
    tap: () => joue(vue() === 'ar' ? 'fleche_impact' : 'gobelet_pose'), pop: () => joue(vue() === 'rl' ? 'bille_tombe' : vue() === 'jm' ? 'bille_pose' : 'jeton_pose'), rltick: 'roue_tic',
    cluck: 'poule', zoom: 'voiture_passe', hit: () => { joue('voiture_passe', { vitesse: 1.25, v: .7 }); joue('choc', { delai: .3 }); }
  };
  const ancien = n => { const a = ANCIENS[n]; return typeof a === 'function' ? a() : joue(a || n); };

  /* ----- vie de la page ----- */
  function selonEcran() { const e = ecran(); if (pret && JEUX[e]) charge(e); joueMusique(); }
  new MutationObserver(() => { imposee = null; selonEcran(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-monde'] });
  const geste = () => { const c = ctx(); if (!pret || !c || c.state !== 'running') Snd.unlock(); }; // premier geste, ou retour d'un appel sur iPhone
  ['pointerup', 'touchend', 'keydown', 'click'].forEach(e => document.addEventListener(e, geste, { capture: true, passive: true }));
  addEventListener('load', () => setTimeout(() => octets('commun'), 300)); // téléchargé d'avance : prêt dès le premier clic
  // tous les boutons répondent, sauf si leur action fait déjà un bruit
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('button, [role="button"], [role="tab"], .cz-btn, [data-son]'); if (!b || b.disabled) return; const n = b.dataset.son === undefined ? 'clic' : b.dataset.son, t = quand;
    if (n) setTimeout(() => { if (quand === t) joue(n); }, 0);
  }, true);
  document.addEventListener('change', e => { if (e.target.type === 'checkbox' || e.target.type === 'radio') joue('bascule'); }, true);

  return {
    joue, boucle, charge, picot, moteur, sprint, ancien, journal,
    banque(id, def, f) { if (Array.isArray(def)) JEUX[id] = def; else { BANQUES[id] = { f: f || id + '.mp3', s: def }; delete lots[id]; plante(id, BANQUES[id]); JEUX[id] = [...new Set([...(JEUX[id] || []), id])]; } return pret && ecran() === id ? charge(id) : Promise.resolve(true); },
    musique(a) { imposee = a || null; joueMusique(); }, ambiance: (id, a) => { AMBIANCE[id] = a; joueMusique(); },
    existe: n => !!sons[n], noms: () => Object.keys(sons), etat: () => ({ pret, voix: voix.length, chargees: Object.keys(lots).filter(i => lots[i].pret), musique: jouee && jouee.nom, voulue, memoires: Object.values(sons).reduce((a, s) => a + (s.buf || []).reduce((x, b) => x + b.length * b.numberOfChannels * 4, 0), 0) + [...garde.values()].reduce((a, b) => a + b.length * b.numberOfChannels * 4, 0) }),
    _pret() { if (pret) return; pret = true; banqueCharge('commun').then(() => banqueCharge('fete')); selonEcran(); }, _musique(ok) { permis = ok; joueMusique(); }
  };
})();
