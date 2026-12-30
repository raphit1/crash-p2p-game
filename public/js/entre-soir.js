'use strict';
/* =====================================================================
   ENTRE-SOIR.JS — l'écran d'« Action ou vérité » (av) et de « Crash à gages » (cg). Règles : /entre-soir.js côté serveur.
   Appelé par entre.js : EntreSoir({ … }) → { VUES, clic, peint, retard, feuille, options, est }
   Du texte et une ambiance : la lueur de l'écran suit la température, un cœur bat pendant les défis, le ciel du Crash pour le vol.
   ===================================================================== */
const EntreSoir = ({ el, q, NIV, bout, av, attente, papier, son, rep, etat }) => {
  const est = m => m === 'av' || m === 'cg', T = t => esc(t).replace(/« /g, '«&nbsp;').replace(/ ([»?!:;])/g, '&nbsp;$1'), et = L => L.map(esc).join(' et '), fx = x => `×${x.toFixed(2).replace('.', ',')}`, CL = [0, 1, 2, 4, 5];
  let pris = new Set(), carteG = 'a', prf = null, avec = new Set(), attente_ = 0, vol = null, coeur = null, sonne = 0, okAge = false;
  const lueur = document.createElement('div'); lueur.className = 'so-lueur'; el.prepend(lueur);
  const degres = c => (36.8 + c * .85).toFixed(1).replace('.', ',') + '°';
  const jauge = d => `<div class="en-temp so-temp c${CL[d.niv]}" id="enTemp" role="img" aria-label="Température : ${degres(d.chaud)}, niveau ${NIV[d.niv][0]}"><div><span>${NIV[d.niv][0]}</span><b>${degres(d.chaud)}</b></div><i><u style="--t:${d.chaud / 5}"></u><s style="--t:${d.chaud / 5}"></s></i></div>${d.mot ? `<p class="so-mot">${T(d.mot)}</p>` : ''}`;
  const secret = d => (d.part ? `<div class="so-secret"><div role="group" aria-label="En secret"><button type="button" class="${d.doux ? 'on' : ''}" aria-pressed="${!!d.doux}" data-a="sodoux">Doucement</button><button type="button" class="plus${d.plus ? ' on' : ''}" aria-pressed="${!!d.plus}" data-a="soplus">Plus chaud</button></div><small>${d.plus ? (d.deux ? 'Ça ne montera que si l\'autre appuie aussi.' : 'Ça ne montera que si tout le monde appuie.') : d.doux ? 'On redescendra au prochain tour, sans dire pourquoi.' : 'En secret. Personne ne sait que tu appuies.'}</small></div>` : '');
  const tete = (v, t) => [t || (v.mode === 'cg' ? 'Crash à gages' : 'Action ou vérité'), `${v.d.i} sur ${v.d.total}`], gens = (v, n) => v.j.find(p => p.n === n) || { n };
  const resultat = (d, court) => { if (!d.vol) return ''; const m = Math.max(...d.vol.p.map(p => p.x), 1.01), a = d.vol.p[0]; return `<div class="so-res"><h2>${d.vol.sort === 'chute' ? ('L\'avion est tombé avec vous.') : d.vol.sort === 'ensemble' ? 'Vous avez sauté en même temps.' : `${esc(a.n)} a sauté le plus haut.`}</h2>${court ? '' : d.vol.p.map(p => `<div class="${p.x ? '' : 'rate'}">${av(p, 34)}<b>${esc(p.n)}</b><i style="--l:${p.x ? Math.max(.06, Math.log(p.x) / Math.log(m)) : 0}"></i><em>${p.x ? fx(p.x) : 'Tombé'}</em></div>`).join('')}<small>L'avion est tombé à ${fx(d.vol.chute)}.</small></div>`; };

  const ligne = d => (d.vol ? `<p class="so-ligne">${d.vol.p.map(p => `<span>${esc(p.n)} <b>${p.x ? fx(p.x) : 'tombé'}</b></span>`).join('')}</p>` : '');

  const VUES = {
    profil(v) {
      const d = v.d; if (d.rep) return { t: tete(v).slice(0, 1).concat(''), c: '<div class="en-q"><h2>C\'est noté</h2></div>' + attente('On attend les autres.') }; if (!prf) prf = (d.prof || {}).g || '';
      return { t: tete(v).slice(0, 1).concat(''), c: `<div class="en-q"><h2>Avant de commencer</h2></div><h3>Tu es</h3><div class="en-prof" role="group">${[['f', 'Une femme'], ['h', 'Un homme'], ['n', 'Autre, ou je ne dis pas']].map(([x, t]) => `<button type="button" class="${prf === x ? 'on' : ''}" aria-pressed="${prf === x}" data-a="soprof" data-v="${x}">${t}</button>`).join('')}</div>${d.avec ? `<h3>Avec qui tu es à l'aise pour les cartes à deux ?</h3><p class="en-petit">C'est secret. Une carte ne vous réunit que si le choix est réciproque.</p><div class="so-avec">${d.avec.map(p => `<button type="button" class="${avec.has(p.n) ? 'on' : ''}" aria-pressed="${avec.has(p.n)}" data-a="soavec" data-n="${esc(p.n)}">${av(p, 40, 1)}<b>${esc(p.n)}</b></button>`).join('')}</div>` : ''}<p class="en-petit">Tu peux passer, changer de carte ou refuser à tout moment. Rien n'est enregistré.</p>`, b: bout('Commencer', 'soprofok', 'or', prf ? '' : ' disabled') };
    },
    av(v) {
      const d = v.d; if (!d.moiSujet) return { t: tete(v), c: jauge(d) + `<div class="so-tour">${av(gens(v, d.sujet), 92)}<h2>Au tour de ${esc(d.sujet)}</h2><p>Action ou vérité ?</p></div>`, b: secret(d) };
      return { t: tete(v), c: jauge(d) + `<div class="en-q"><h2>Action ou vérité ?</h2></div><div class="so-choix"><button type="button" class="ver" data-a="soav" data-v="v"${d.bloque ? ' disabled' : ''}><b>Vérité</b><small>${d.bloque ? 'Deux de suite, ça suffit' : 'Tu réponds à voix haute'}</small></button><button type="button" class="act" data-a="soav" data-v="a"><b>Action</b><small>Tu le fais, là</small></button></div>${d.bloque ? '' : bout('Laisse le hasard choisir', 'soav', 'lien', ' data-v="h"')}`, b: secret(d) };
    },
    carte(v) {
      const d = v.d, moi = d.paire ? d.moiPaire : d.moiSujet, quoi = d.g === 'v' ? 'Vérité' : d.g === 'e' ? 'À faire ensemble' : v.mode === 'cg' ? 'Gage' : 'Action', haut = d.miroir ? `La question que ${esc(d.miroir)} vient d'avoir` : d.choisi ? `${esc(d.choisi)} a choisi ce gage` : d.perso ? 'Une carte écrite à cette table' : '';
      const c = jauge(d) + (d.paire ? resultat(d, 1) : ligne(d)) + `<div class="so-qui">${d.paire ? (d.deux ? 'Vous deux' : et(d.paire)) : moi ? 'À toi' : esc(d.sujet)}<span>${quoi}</span></div>` + papier(T(d.t), 'so-carte', haut ? `<small>${haut}</small>` : '') + (d.sec ? (d.chrono ? `<div class="so-chrono" id="soChrono"><i></i><b>${d.sec}</b></div>` : moi ? `<div class="so-lance">${bout(`Lancer les ${d.sec} secondes`, 'sochrono')}</div>` : `<p class="en-petit centre">Défi de ${d.sec} secondes.</p>`) : '');
      if (d.rep) return { t: tete(v), c: c + attente(d.rep.passe ? 'Tu passes.' : 'C\'est noté. On attend l\'autre.'), b: secret(d) };
      if (moi) return { t: tete(v), c, b: secret(d) + `<div class="en-apres">${bout(d.g === 'v' ? 'J\'ai répondu' : 'C\'est fait', 'sofait', 'or')}<div>${d.change ? '' : bout('Une autre carte', 'soautre', 'lien')}${bout('Je passe', 'passe', 'lien')}</div></div>` };
      return { t: tete(v), c: c + (d.moiX ? `<p class="so-x">Cette carte te concerne.</p>${bout('Je préfère une autre carte', 'sorefus', 'lien')}` : attente(d.g === 'v' ? 'Écoute bien sa réponse.' : 'Regarde, et dis ce que tu en penses en secret.')), b: secret(d) + (v.hote && !d.deux ? bout('Passer à la suite', 'suite', 'lien') : '') };
    },
    eclair(v) {
      const d = v.d, f = d.rep, x = d.chaud > 2 ? ' chaude' : ''; return { t: ['Entre deux', ''], c: jauge(d).replace(/<p class="so-mot">.*<\/p>/, '') + `<div class="en-q"><small>Sans réfléchir</small><h2>${T(d.q)}</h2></div><div class="en-rep so-ecl${x}">${d.c.map((t, i) => `<button type="button" class="${f && f.v === i ? 'on' : ''}" data-a="soecl" data-v="${i}"${f ? ' disabled' : ''}>${T(t)}</button>`).join('')}</div>${f ? attente('C\'est noté. On attend l\'autre.'.replace('l\'autre', d.deux ? 'l\'autre' : 'les autres')) : `<p class="en-petit centre">${d.deux ? 'L\'autre répond aussi. À la fin, vous ne verrez que les fois où ça collait.' : 'Réponses anonymes : on ne verra que le total.'}</p>`}`, b: f ? '' : bout('Je garde ça pour moi', 'passe', 'lien') };
    },
    palier(v) {
      const d = v.d, n = NIV[d.vers], ad = d.vers > 1 && !d.ok18; if (d.rep) return { t: tete(v), c: '<div class="en-fin haut"><h2>C\'est noté</h2></div>' + attente('On attend l\'autre.') };
      return { t: tete(v), c: jauge(d).replace(/<p class="so-mot">.*<\/p>/, '') + `<div class="en-fin haut"><small>Vous avez appuyé en même temps</small><h2>On passe à <span style="color:${n[1]}">${n[0]}</span> ?</h2><p>${n[2]} Il faut deux oui. Sinon on continue comme avant, sans dire qui a dit non.</p></div>${ad ? `<label class="en-case"><input type="checkbox" data-c="18so"${okAge ? ' checked' : ''}><span>J'ai 18 ans ou plus, et je suis d'accord pour des cartes ${d.vers > 2 ? 'sexuelles' : 'intimes'}.</span></label>` : ''}<div class="en-rep"><button type="button" class="chaud" data-a="sopalier" data-v="1"${ad && !okAge ? ' disabled' : ''}>Oui</button><button type="button" data-a="sopalier" data-v="0">On reste là</button></div>` };
    },
    vol(v) {
      const d = v.d; return { t: tete(v), c: `<div class="so-vol" id="soVol"><div class="so-ciel">${[0, 1, 2, 3].map(i => `<img src="/img/crash/ciel-${i}.webp" alt="">`).join('')}</div><div class="so-zones">${d.zones.map((z, i) => `<span data-z="${i}" style="--c:${NIV[z][1]}">${d.zones[0] === d.zones[2] ? ['Bas', 'Haut', 'Très haut'][i] : `Gage ${NIV[z][0]}`}</span>`).join('')}</div><img class="so-avion" src="/img/crash/avions/jet.webp" alt=""><img class="so-para" src="/img/crash/parachute.webp" alt=""><div class="so-mult"><b>×1,00</b><small></small></div></div>`, b: d.part ? `<button type="button" class="en-b or so-saut" data-a="sosaut" disabled>Sauter</button><p class="en-petit centre">Personne ne voit quand tu sautes. Le plus haut choisit le gage de l'autre.</p>` : attente('Tu regardes ce vol.') };
    },
    choisis(v) {
      const d = v.d, n = NIV[d.nivG]; if (!d.moiGagne) return { t: tete(v), c: jauge(d) + resultat(d) + attente(d.moiSujet ? `${esc(d.gagne)} choisit ton gage, niveau ${n[0]}.` : `${esc(d.gagne)} choisit le gage de ${esc(d.sujet)}.`), b: secret(d) + (v.hote && !d.deux ? bout('Passer à la suite', 'suite', 'lien') : '') };
      return { t: tete(v), c: jauge(d) + ligne(d) + `<div class="en-q petit"><small>Niveau ${n[0]}. ${esc(d.sujet)} ne voit que celui que tu donnes.</small><h2>Tu as sauté le plus haut. Choisis son gage.</h2></div><div class="en-cartes">${d.main.map((c, i) => `<button type="button" class="en-papier so-main" style="--i:${i}" data-a="sogage" data-v="${i}"><p>${T(c.t)}</p>${c.sec ? `<small>${c.sec} secondes</small>` : c.perso ? '<small>Une carte écrite à cette table</small>' : ''}</button>`).join('')}</div>`, b: secret(d) };
    },
    refaire(v) {
      const d = v.d; if (d.rep) return { t: ['Avant de finir', ''], c: '<div class="en-q"><h2>C\'est noté</h2></div>' + attente('On attend l\'autre.') };
      return { t: ['Avant de finir', ''], c: `<div class="en-q"><h2>Tu referais quoi ?</h2></div><p class="en-dit">Choisis en secret. Vous ne verrez que vos choix communs.</p><div class="so-refaire">${d.l.map((x, i) => `<button type="button" class="${pris.has(i) ? 'on' : ''}" aria-pressed="${pris.has(i)}" data-a="sopris" data-i="${i}"><span>${T(x.t)}</span>${x.qui ? `<small>${esc(x.qui)}</small>` : ''}</button>`).join('')}</div>`, b: bout(pris.size ? 'Valider' : 'Rien de tout ça', 'sorefaire', 'or') };
    },
    souvenir(v) {
      const d = v.d, l = (t, dit, L) => (L && L.length ? `<h3 class="sc-t">${t}</h3><p class="en-petit">${dit}</p><div class="sc-l">${L.join('')}</div>` : ''), lui = (v.j.find(p => p.n !== S.myName) || {}).n || 'L\'autre', carte = x => `<div style="--c:#ffb46a">${x.qui ? `<small>${esc(x.qui)}</small>` : ''}<b>${T(x.t)}</b></div>`, k = Math.min(4, Math.floor(d.maxi));
      return { t: ['', ''], c: `<div class="so-fin"><h2>${T(d.titre[0])}</h2><p>${T(d.titre[1])}</p></div><div class="so-bilan"><div><b style="color:${NIV[k][1]}">${degres(d.maxi)}</b><small>au plus chaud</small></div><div><b>${d.faits}</b><small>${d.faits > 1 ? 'cartes faites' : 'carte faite'}</small></div><div><b>${d.ensemble}</b><small>fois d'accord pour monter</small></div></div>${d.piste ? `<p class="sc-piste"><small>Ce qui vous réussit le mieux</small><b>${esc(d.piste[0].toUpperCase() + d.piste.slice(1))}</b></p>` : ''}${l('À refaire', d.deux ? 'Vous l\'avez choisi chacun de votre côté.' : '', (d.communs || []).map(carte))}${l('Quand vous vouliez plus, ensemble', 'Vous avez appuyé sur « Plus chaud » pendant la même carte.', (d.plusL || []).map(carte))}${l(d.deux ? 'Là où ça collait' : 'Tous d\'accord', !d.deux ? 'Les petites questions où tout le monde a répondu pareil.' : 'Vos réponses secrètes identiques, ou qui se complètent. Le reste, vous ne le saurez pas.', (d.eclairs || []).map(e => `<div${e.complet ? ' style="--c:#c79bff"' : ''}><small>${T(e.q)}</small>${e.complet ? `<p><i>Toi</i><b>${T(e.moi)}</b></p><p><i>${esc(lui)}</i><b>${T(e.lui)}</b></p>` : `<b>${T(e.moi)}</b>`}</div>`))}<p class="en-petit centre">Rien n'est enregistré. Quand vous quittez cet écran, tout disparaît.</p>`, b: v.hote || d.deux ? bout('Revenir à la table', 'suite', 'or') : attente('L\'hôte peut relancer une partie.') };
    }
  };

  /* ---------- le vol : une seule boucle, le multiplicateur se calcule sur l'heure du serveur ---------- */
  function decolle(d, recu) {
    const b = $('soVol'); if (!b) return; const id = vol = { d, t0: recu - d.depuis, saute: d.saute, son: null, bip: 9 }, I = [...b.querySelectorAll('.so-ciel img')], A = b.querySelector('.so-avion'), M = b.querySelector('.so-mult b'), P = b.querySelector('.so-mult small'), Z = [...b.querySelectorAll('.so-zones span')], para = b.querySelector('.so-para'), calme = Kit.calme(); let z0 = -1, para0 = 0;
    const pas = () => {
      if (vol !== id || !b.isConnected) return arrete(id); requestAnimationFrame(pas); const ms = Date.now() - id.t0, bt = q('.so-saut');
      if (id.tombe) { const u = Math.min(1, (Date.now() - id.tombe) / 1300); A.style.transform = `translate(${u * 26}%, ${u * u * 210}%) rotate(${u * 62}deg)`; return; }
      if (id.fini) return; if (ms < 0) { const n = Math.ceil(-ms / 1000); if (n !== id.bip) { id.bip = n; M.textContent = n; P.textContent = 'Décollage'; son('tic', { v: .6 }); } return; }
      if (id.bip) { id.bip = 0; if (ms < 1500) son('decollage', { v: .5 }); id.son = Sons.moteur(); }
      const x = Math.exp(d.k * ms / 1000), h = Math.log(x) / Math.log(14); id.x = x; if (id.son) id.son.mult(x); if (!id.saute) { M.textContent = fx(x); P.textContent = ''; } if (bt && bt.disabled !== !!id.saute) bt.disabled = !!id.saute;
      const c = Math.min(3, h * 3.6); I.forEach((im, i) => { im.style.opacity = i ? Math.max(0, Math.min(1, (c - i + 1) * 1.3)) : 1; if (!calme) im.style.transform = `scale(1.16) translateY(${(c - i) * 4}%)`; });
      A.style.transform = `translate(${-18 + Math.min(1, h * 1.3) * 22}%, ${30 - Math.min(1, h * 1.3) * 62 + (calme ? 0 : Math.sin(ms / 420) * 1.6)}%) rotate(${-13 + (calme ? 0 : Math.sin(ms / 640) * 1.2)}deg)`;
      const z = d.seuils.filter(s => x >= s).length - 1; if (z !== z0) { Z.forEach((e, i) => e.classList.toggle('on', i === z)); if (z0 >= 0) son('palier', { v: .5 }); z0 = z; b.style.setProperty('--c', NIV[d.zones[z]][1]); }
      if (id.saute && !para0) { para0 = Date.now(); para.classList.add('on'); M.textContent = fx(id.saute); P.textContent = d.n > 2 ? 'Tu as sauté. Les autres volent peut-être encore.' : 'Tu as sauté. L\'autre vole peut-être encore.'; if (id.son && !id.muet) { id.muet = 1; son('whoosh_leger', { v: .7 }); } }
    }; pas();
  }
  const arrete = id => { if (id && id.son) { id.son.stop(300); id.son = null; } };
  // l'avion tombe à l'écran avant que le résultat arrive
  function retard(avant, v) { if (!avant || !avant.d || avant.phase !== 'vol' || !vol || !v.d || !v.d.vol || !q('#soVol')) return 0; const tous = v.d.vol.p.every(p => p.x); arrete(vol); vol.fini = 1; if (!tous) { vol.tombe = Date.now(); q('#soVol').classList.add('tombe'); if (!vol.saute) { q('#soVol .so-mult b').textContent = fx(v.d.vol.chute); q('#soVol .so-mult small').textContent = 'L\'avion tombe'; } son('envol', { v: .6 }); if (navigator.vibrate && !Kit.calme()) navigator.vibrate(90); } else son('gain_petit', { v: .6 }); const b = q('.so-saut'); if (b) b.disabled = true; return attente_ = tous ? 700 : 1500; }

  /* ---------- à chaque peinture ---------- */
  let charge = false;
  function peint(v, neuf, recu) {
    if (v && est(v.mode) && !charge) { charge = true; Sons.charge('crash', 'sprint'); }
    const ici = v && est(v.mode) && v.d && v.phase !== 'salon', d = ici && v.d, c = ici && v.phase !== 'profil' ? (v.phase === 'souvenir' ? d.maxi : d.chaud) : 0; el.classList.toggle('soir', !!ici); el.classList.toggle('envol', !!ici && v.phase === 'vol'); if (ici) { lueur.style.setProperty('--h', (c / 5).toFixed(3)); lueur.style.setProperty('--c', NIV[Math.min(4, Math.floor(c))][1]); lueur.style.setProperty('--b', `${(2.6 - c * .32).toFixed(2)}s`); }
    if (!ici) { arrete(vol); vol = null; bat(false); return; } if (neuf) { sonne = 0; if (v.phase !== 'refaire') pris = new Set(); }
    if (v.phase === 'vol') { if (neuf || !vol || vol.d.tour !== d.tour) { arrete(vol); decolle(d, recu); } else if (d.saute) vol.saute = d.saute; } else { arrete(vol); vol = null; }
    fin = d.chrono && v.phase === 'carte' ? recu + d.chrono.reste : 0; if (fin) duree = d.chrono.sec; bat(!!fin && fin > Date.now()); if (neuf && ['carte', 'eclair', 'av', 'choisis'].includes(v.phase)) son(v.phase === 'carte' ? 'carte_retourne' : 'carte_glisse', { v: .6 }); if (neuf && v.phase === 'souvenir') son('fanfare', { v: .4 }); tique();
  }
  let fin = 0, duree = 0; const bat = on => { if (on && !coeur) { coeur = Sons.boucle('coeur', { v: .5, debut: 0 }); } else if (!on && coeur) { coeur.stop(500); coeur = null; } };
  function tique() { const c = $('soChrono'); if (!c) return; const r = Math.max(0, fin - Date.now()) / 1000, n = Math.min(duree, Math.ceil(r)); c.style.setProperty('--r', Math.min(1, r / duree)); c.lastChild.textContent = r > 0 ? n : 'Stop'; c.classList.toggle('fini', r <= 0); if (r <= 0 && !sonne) { sonne = 1; bat(false); son('cloche_fin', { v: .8 }); if (navigator.vibrate) navigator.vibrate([80, 60, 160]); } }
  setInterval(tique, 200);

  /* ---------- gestes ---------- */
  function clic(a, D) {
    const v = etat(), brut = o => socket.emit('en-rep', o), refait = () => { son('clic'); return 1; };
    if (a === 'soplus' || a === 'sodoux') { son('tic', { v: .5 }); if (navigator.vibrate) navigator.vibrate(15); brut(a === 'soplus' ? { plus: 1 } : { doux: 1 }); return 2; }
    if (a === 'soprof') { prf = D.v; return refait(); } if (a === 'soavec') { if (!avec.delete(D.n)) avec.add(D.n); return refait(); } if (a === 'soprofok') { rep({ g: prf, avec: [...avec] }); prf = null; return 2; }
    if (a === 'soav' || a === 'soecl' || a === 'sogage') { rep({ v: a === 'soav' ? D.v : +D.v }); return 2; } if (a === 'sopalier') { rep({ v: +D.v, ok18: okAge }); return 2; } if (a === 'sofait') { rep({ v: 1 }); return 2; }
    if (a === 'soautre' || a === 'sorefus') { son('carte_glisse', { v: .7 }); brut(a === 'soautre' ? { autre: 1 } : { refus: 1 }); return 2; } if (a === 'sochrono') { son('tic', { v: .6 }); brut({ chrono: 1 }); return 2; }
    if (a === 'sosaut') { if (!vol || vol.saute || !vol.x) return 2; vol.saute = Math.floor(vol.x * 100) / 100; brut({ saut: vol.saute }); return 2; }
    if (a === 'sopris') { const i = +D.i; if (!pris.delete(i)) pris.add(i); return refait(); } if (a === 'sorefaire') { rep({ l: [...pris] }); return 2; }
    if (a === 'soregle') { socket.emit('en-regle', { [D.n]: D.v }); son('clic'); return 2; } if (a === 'sogenre') { carteG = D.v; const t = $('soTexte'), x = t ? t.value : ''; setTimeout(() => { if ($('soTexte')) { $('soTexte').value = x; $('soTexte').focus(); } }); return 3; }
    if (a === 'soajoute') { const t = $('soTexte').value.trim(); if (t.length < 6) { czToast('Ta carte est trop courte.'); return 2; } socket.emit('en-perso', { g: carteG, t }); czToast('Ta carte est dans le paquet.', 'info'); $('soTexte').value = ''; $('soTexte').focus(); void v; return 2; } return 0;
  }
  el.addEventListener('input', e => { if (e.target.dataset.c === '18so') { okAge = e.target.checked; el.dispatchEvent(new Event('so-peint')); } });
  /* ---------- salon : réglages et cartes à soi ---------- */
  const paire = (n, val, L, h) => `<div class="so-regle" role="group">${L.map(([x, t, s]) => `<button type="button" class="${val === x ? 'on' : ''}" aria-pressed="${val === x}" data-a="soregle" data-n="${n}" data-v="${x}"${h ? '' : ' disabled'}><b>${t}</b><small>${s}</small></button>`).join('')}</div>`;
  const options = v => (est(v.mode) ? paire('lieu', v.lieu, [['ici', 'Ensemble', 'Dans la même pièce'], ['loin', 'À distance', 'En appel, chacun chez soi']], v.hote) + (v.niv ? paire('depart', v.depart, [['doux', 'Ça monte', 'On part tranquille'], ['direct', 'Direct', `Tout de suite ${NIV[v.niv][0]}`]], v.hote) : '') : '');
  const feuille = v => `<h3>Écrire vos cartes</h3><p>${v.mode === 'cg' ? 'Elles sortent dans les gages, une fois que ça a commencé à chauffer.' : 'Elles sortent une fois que ça a commencé à chauffer.'} Tu ne tomberas pas sur les tiennes. ${v.cartes ? `<b>${v.cartes > 1 ? `${v.cartes} cartes` : '1 carte'}</b> dans le paquet.` : ''}</p><div class="en-vf" role="group" aria-label="Type de carte"><button type="button" class="${carteG === 'a' ? 'on' : ''}" data-a="sogenre" data-v="a">${v.mode === 'cg' ? 'Un gage' : 'Une action'}</button>${v.mode === 'cg' ? '' : `<button type="button" class="${carteG === 'v' ? 'on' : ''}" data-a="sogenre" data-v="v">Une vérité</button>`}</div><textarea id="soTexte" maxlength="140" rows="3" aria-label="Ta carte" placeholder="${carteG === 'v' && v.mode !== 'cg' ? 'Raconte la fois où…' : 'Embrasse-moi…'}"></textarea>${bout('Ajouter au paquet', 'soajoute', 'or')}`;
  return { est, VUES, clic, peint, retard, options, feuille, ouvre: v => { if (v.mode === 'cg') carteG = 'a'; } };
};
