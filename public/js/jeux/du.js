'use strict';
/* =====================================================================
   DUELS — l'écran (règles et tirages : jeux/du.js côté serveur ; scène 3D : js/jeux/du-arene.js)
   Le serveur envoie l'état complet du duel à chaque étape (« du-duel ») avec le temps écoulé depuis son début :
   la scène 3D se cale dessus, joueurs et spectateurs voient donc la même collision au même moment.
   ===================================================================== */
(() => {
  const NOMS = ['Pierre', 'Feuille', 'Ciseaux'], IMG = ['pierre', 'feuille', 'ciseaux'], FAITS = { '0-2': 'La pierre brise les ciseaux', '1-0': 'La feuille enveloppe la pierre', '2-1': 'Les ciseaux coupent la feuille' }, nf = v => Number(v).toLocaleString('fr-FR'), ico = Kit.icone;
  let el, mise, arene = null, arChg = null, L = { defis: [], duels: [] }, D = null, t0 = 0, cle = '', monChoix = null, ouvert = false, attente = [], tic = 0, revanche = null, derSon = -1;
  const O = { jeu: 'pfc', format: 3, cote: 0, vers: '' }; try { Object.assign(O, JSON.parse(localStorage.getItem('duOptions') || '{}'), { vers: '' }); } catch (e) {}
  const q = s => el.querySelector(s), qa = s => [...el.querySelectorAll(s)], envoie = (ev, o) => Jeux.envoie(ev, o), moiI = () => D ? D.j.findIndex(x => !x.robot && x.nom === S.myName) : -1;
  const plus = (f, ms) => { const t = setTimeout(() => { attente = attente.filter(x => x !== t); if (ouvert) f(); }, Math.max(0, ms)); attente.push(t); }, rien = () => { attente.forEach(clearTimeout); attente = []; };
  const avatar = (j, t) => j.robot ? `<span class="du-robot" style="--t:${t}px"><img src="/img/du/robot.webp" alt=""></span>` : avHTML(j.nom, j.cos, t), leger = () => document.documentElement.classList.contains('leger');

  const html = `
  <section class="cz-stage du-scene" data-etat="accueil">
    <canvas class="du-gl" aria-hidden="true"></canvas>
    <div class="du-plat" aria-hidden="true"><img src="/img/du/pierre.webp" alt=""><img src="/img/du/ciseaux.webp" alt=""><img src="/img/du/feuille.webp" alt=""></div>
    <div class="du-titre"><h3>Duels</h3><p></p></div>
    <header class="du-tete"><div class="du-j g"></div><div class="du-mil"><b></b><small></small></div><div class="du-j d"></div></header>
    <div class="du-compte" role="timer"><svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="45"/><circle class="t" cx="50" cy="50" r="45"/></svg><b></b></div>
    <div class="du-etiq g"></div><div class="du-etiq d"></div>
    <div class="du-dit" role="status"><strong></strong><span></span></div>
  </section>
  <div class="cz-controls">
    <div class="du-accueil">
      <div class="du-liste"></div>
      <div class="cz-panel du-reg">
        <div class="cz-seg du-jeux" role="group" aria-label="Jeu"><button type="button" data-jeu="pfc">Pierre, feuille, ciseaux</button><button type="button" data-jeu="pf">Pile ou face</button></div>
        <div class="cz-seg du-cote" role="group" aria-label="Ton côté"><button type="button" data-cote="0">Je prends pile</button><button type="button" data-cote="1">Je prends face</button></div>
        <div class="cz-seg du-format" role="group" aria-label="Format"><button type="button" data-format="1">1 manche</button><button type="button" data-format="3">Au meilleur de 3</button><button type="button" data-format="5">de 5</button></div>
        <div class="du-contre" role="group" aria-label="Adversaire"></div>
        <div class="du-mise"></div>
      </div>
    </div>
    <div class="du-main" role="group" aria-label="Ton choix">${[0, 1, 2].map(i => `<button type="button" data-c="${i}" data-son=""><img src="/img/du/${IMG[i]}.webp" alt=""><span>${NOMS[i]}</span></button>`).join('')}</div>
  </div>
  <div class="cz-cta du-cta"><button type="button" class="cz-btn cz-btn--gold cz-btn--xl cz-btn--block du-go"></button><button type="button" class="cz-btn cz-btn--ghost cz-btn--xl du-non"></button></div>
  <details class="ja-fair du-equite"><summary>Tirage vérifiable</summary><div class="ja-proof"></div></details>
  <div class="rank-card card"><h4>Classement en direct <small class="rankMe"></small></h4><div class="rankList"></div></div>`;

  /* ---------- La scène 3D (ou les photos en mode léger) ---------- */
  const script = src => new Promise((ok, ko) => { const s = document.createElement('script'); s.src = src + (document.querySelector('script[src*="/js/jeux/du.js"]').src.split('?')[1] ? '?' + document.querySelector('script[src*="/js/jeux/du.js"]').src.split('?')[1] : ''); s.onload = ok; s.onerror = ko; document.head.append(s); });
  function lanceArene() {
    if (leger()) { if (arene) arene.stop(); return q('.du-scene').classList.remove('vif'); }
    if (arene && arene.R.perdu) { arene = null; arChg = null; } if (arene) { arene.go(); q('.du-scene').classList.toggle('vif', arene.pret); return; } if (arChg) return;
    arChg = (window.DuAreneOk ? Promise.resolve() : script('/js/jeux/du-arene.js').then(() => { window.DuAreneOk = 1; })).then(() => { arene = DuArene.monte(q('.du-gl'), { moment }); if (!arene) return; scene(); return arene.charge.then(() => { if (ouvert && !leger()) { arene.go(); setTimeout(() => { if (arene && !leger()) q('.du-scene').classList.add('vif'); }, 120); } }); }).catch(() => { arene = null; });
  }
  const scene = () => { if (arene) arene.mets(D ? { mode: 'duel', id: D.id, jeu: D.jeu, phase: D.phase, manche: D.manche, t0, pret: D.j.map((x, i) => x.robot ? D.j[1 - i].pret : x.pret), choix: D.choix, g: D.phase === 'fin' && D.resultat ? D.resultat.g : D.gagnant, avant: avantFace(), duree: D.gagnant < 0 ? 4.3 : 5.2 } : { mode: 'vitrine', jeu: O.jeu }); };
  const avantFace = () => { const h = D.hist; return h.length ? h[h.length - 1].c[0] : null; };
  function moment(n) { // sons calés sur l'image
    const j = (s, o) => Sons.joue(s, o);
    ({ rev: () => j('pfc_tension'), revele: () => j('pfc_revele'), casse: () => { j('explosion', { v: .55, vitesse: 1.15 }); j('piece_tombe', { v: .8, vitesse: .72 }); j('piece_tombe', { v: .4, vitesse: .55, delai: .5 }); }, coupe: () => { j('ticket_dechire', { v: 1, vitesse: .8 }); j('ticket_dechire', { v: .8, vitesse: .95, delai: .55 }); }, enveloppe: () => { j('ticket_dechire', { v: .7, vitesse: .6 }); j('whoosh_leger', { v: .8, vitesse: .7 }); j('jeton_pose', { v: .5, vitesse: .5, delai: 1.1 }); },
      nul0: () => j('explosion', { v: .32, vitesse: 1.7 }), nul1: () => j('carte_pose', { v: 1, vitesse: .8 }), nul2: () => j('piece_tombe', { v: .7, vitesse: 1.35 }), lancee: () => j('piece_lancee', { vitesse: .8 }), tombe: () => j('piece_tombe', { v: 1 }) }[n] || (() => {}))();
  }

  /* ---------- Accueil : proposer ou relever un défi ---------- */
  function accueil() {
    if (D) return; const sc = q('.du-scene'), room = Jeux.room(), moi = Jeux.moi(), autres = room ? room.players.filter(p => p !== moi) : []; sc.dataset.etat = 'accueil'; el.dataset.etat = 'accueil'; el.dataset.duel = O.jeu; delete el.dataset.phase; delete el.dataset.role;
    if (O.vers && O.vers !== '#robot' && !autres.some(p => p.name === O.vers)) O.vers = ''; if (!autres.length) O.vers = '#robot';
    [['jeu', O.jeu], ['cote', O.cote], ['format', O.format]].forEach(([k, v]) => qa(`[data-${k}]`).forEach(b => { const on = b.dataset[k] === String(v); if (b.classList.contains('on') !== on) b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); }));
    q('.du-cote').hidden = O.jeu !== 'pf'; q('.du-titre p').textContent = O.jeu === 'pf' ? 'Un côté chacun, la pièce décide' : 'Choisis en secret, le choc fait le reste';
    const puce = (v, ic, n, s) => `<button type="button" data-vers="${esc(v)}" aria-pressed="${O.vers === v}">${ic}<span>${n}</span>${s ? `<small>${s}</small>` : ''}</button>`;
    setH(q('.du-contre'), (autres.length ? puce('', `<i class="du-tous">${ico('amis', 24)}</i>`, 'Toute la table') : '') + autres.map(p => puce(p.name, avHTML(p.name, p.cos, 40), nm(p.name), p.connected === false ? 'absent' : p.x.du && p.x.du.q ? 'en duel' : '')).join('') + puce('#robot', avatar({ robot: 1 }, 40), 'Robot'));
    const mien = L.defis.find(d => d.de === S.myName), visibles = L.defis.filter(d => d !== mien && (!d.vers || d.vers === S.myName)), cos = n => (room && room.players.find(p => p.name === n) || {}).cos;
    const texte = d => `${d.jeu === 'pf' ? `Pile ou face${d.cote ? ', tu aurais pile' : ', tu aurais face'}` : 'Pierre-feuille-ciseaux'}, ${DuelAppel.FORMAT[d.format]}`;
    setH(q('.du-liste'), visibles.map(d => `<div class="du-defi">${avHTML(d.de, cos(d.de), 46)}<p><b>${nm(d.de)} propose ${nf(d.mise)} ${ico('jeton')}</b>${texte(d)}</p><button type="button" class="cz-btn cz-btn--gold" data-accepte="${d.id}"${S.balance < d.mise ? ' disabled' : ''}>${S.balance < d.mise ? 'Trop cher' : 'Accepter'}</button></div>`).join('') +
      L.duels.filter(d => !d.noms.includes(S.myName)).map(d => `<div class="du-defi vu">${ico(d.jeu === 'pf' ? 'pile' : 'ciseaux', 26)}<p><b>${nm(d.noms[0])} ${d.score[0]} – ${d.score[1]} ${nm(d.noms[1])}</b>Duel en cours, ${nf(d.mise)} jetons</p><button type="button" class="cz-btn cz-btn--ghost" data-regarde="${d.id}">Regarder</button></div>`).join(''));
    const go = q('.du-go'), non = q('.du-non'), v = mise.valeur(); non.hidden = !mien; go.disabled = false; mise.actif(!mien); q('.du-reg').classList.toggle('attend', !!mien); go.dataset.a = 'defie';
    if (mien) { go.disabled = true; go.dataset.a = ''; go.innerHTML = `<span>${mien.vers ? `Défi envoyé à ${esc(mien.vers)}` : 'Défi lancé'}</span><small>${nf(mien.mise)} jetons bloqués, encore <b class="du-reste"></b></small>`; non.textContent = 'Annuler'; non.dataset.a = 'annule'; el._fin = performance.now() + mien.reste - (performance.now() - (L.t || 0)); }
    else { const m = O.vers === '#robot' ? Math.floor(v * 1.97) : v * 2; go.innerHTML = `<span>${O.vers === '#robot' ? 'Affronter le robot' : O.vers ? `Défier ${esc(O.vers)}` : 'Défier la table'}</span><small>Le gagnant prend ${nf(m)}</small>`; }
  }
  const garde = () => { try { localStorage.setItem('duOptions', JSON.stringify({ jeu: O.jeu, format: O.format, cote: O.cote })); } catch (e) {} };

  /* ---------- Duel ---------- */
  function recoit(v) {
    if (!ouvert) return; const k = v.id + v.phase + v.manche + '.' + v.essai, neuf = k !== cle; if (!D || D.id !== v.id) { monChoix = null; revanche = null; }
    if (neuf || Math.abs(performance.now() - v.depuis - t0) > 400) t0 = performance.now() - v.depuis; D = v; v.finA = performance.now() + v.reste; if (neuf) { cle = k; rien(); if (v.phase === 'choix') { monChoix = null; derSon = -1; } degage(); plus(degage, 900); } peint(neuf);
  }
  // en plein duel, le tutoriel ne doit jamais cacher les 8 secondes du choix (il reste accessible par « ? »)
  function degage() { const on = ouvert && !!D && moiI() >= 0 && D.phase !== 'fin'; document.documentElement.classList.toggle('du-direct', on); if (on && typeof Tuto !== 'undefined') Tuto.ferme(); }
  const passe = () => (performance.now() - t0) / 1000;
  function joueur(i) {
    const j = D.j[i], sc = D.phase === 'revele' ? D.score[i] : D.score[i], etat = j.absent ? 'Connexion perdue' : D.jeu === 'pf' ? (j.cote ? 'Face' : 'Pile') : D.phase === 'choix' ? (j.pret ? 'A choisi' : 'Réfléchit') : '';
    return `<div class="du-av${j.absent ? ' off' : ''}">${avatar(j, 54)}</div><div class="du-qui"><b>${j.robot ? 'Robot' : nm(j.nom)}</b><span class="du-pts">${Array.from({ length: D.but }, (_, k) => `<i class="${k < sc ? 'on' : ''}"></i>`).join('')}</span><small class="${j.pret && D.phase === 'choix' ? 'ok' : ''}">${etat}</small></div>`;
  }
  function dit(a, b, cl = '') { const d = q('.du-dit'); d.className = 'du-dit ' + cl; d.firstElementChild.innerHTML = a; d.lastElementChild.innerHTML = b || ''; void d.offsetWidth; if (a || b) d.classList.add('vu'); }
  function etiq(on) { const [g, d] = qa('.du-etiq'); if (on && D.choix && D.jeu === 'pfc') { g.textContent = NOMS[D.choix[0]]; d.textContent = NOMS[D.choix[1]]; } g.classList.toggle('vu', !!on); d.classList.toggle('vu', !!on); }
  function plat() { // mode léger : les photos remplacent la scène
    const b = q('.du-plat'); if (D.jeu === 'pf') return setH(b, `<i class="du-pp" style="transform:rotateX(${(D.choix && (D.phase !== 'revele' || passe() > .1) ? D.choix[0] : avantFace() || 0) * 180 + (D.phase === 'revele' ? 720 : 0)}deg)"><img src="${Skins.photo('pile')}" alt=""><img src="${Skins.photo('face')}" alt=""></i>`);
    const c = D.choix, vu = c && passe() >= 1.4; setH(b, [0, 1].map(i => `<img class="${vu ? D.gagnant === i ? 'gagne' : D.gagnant < 0 ? '' : 'perd' : 'cache'}" src="/img/du/${vu ? IMG[c[i]] : 'pierre'}.webp" alt="">`).join('')); b.classList.add('deux');
  }
  function peint(neuf) {
    const m = moiI(), sc = q('.du-scene'), r = passe(), P = D.phase; sc.dataset.etat = P; sc.dataset.jeu = D.jeu; el.dataset.etat = 'duel'; el.dataset.phase = P; el.dataset.duel = D.jeu; el.dataset.role = m < 0 ? 'vu' : 'joue'; scene(); if (!sc.classList.contains('vif') || leger()) { plat(); if (P === 'revele') plus(plat, 1450 - r * 1000); }
    q('.du-j.g').innerHTML = joueur(0); q('.du-j.d').innerHTML = joueur(1); q('.du-mil b').textContent = P === 'fin' ? 'Terminé' : D.format > 1 ? 'Manche ' + D.manche : 'Une manche'; q('.du-mil small').innerHTML = `${nf(D.mise * (D.robot ? 1 : 2))} ${ico('jeton')}`;
    q('.du-compte').classList.toggle('vu', P === 'choix'); qa('.du-main button').forEach(b => { b.classList.toggle('pris', monChoix === +b.dataset.c); b.disabled = P !== 'choix' || monChoix !== null; });
    const go = q('.du-go'), non = q('.du-non'); go.disabled = false; non.hidden = true;
    if (neuf && P === 'entree') { etiq(false); dit(`${esc(D.j[0].nom)}<em>contre</em>${esc(D.j[1].nom)}`, D.jeu === 'pf' ? `${esc(D.j[0].nom)} a ${D.j[0].cote ? 'face' : 'pile'}` : 'Au même signal, sans tricher', 'face'); Sons.joue('gong_debut', { v: .8 }); }
    if (P === 'choix') { if (neuf) { etiq(false); dit(''); Sons.charge('mines', 'ticket'); } if (D.j.some(x => x.absent)) dit('', 'Connexion perdue, on attend un instant'); go.dataset.a = ''; }
    if (P === 'revele' && neuf) {
      if (D.jeu === 'pf') { dit(''); const imp = (avantFace() === null ? .62 : .30) + 1.35 + .2; plus(() => { const f = D.choix[0], g = D.gagnant; dit(f ? 'Face' : 'Pile', `Manche pour ${esc(D.j[g].nom)}`, m < 0 ? '' : g === m ? 'oui' : 'non'); D.score = D.score.map((x, i) => x + (i === g ? 1 : 0)); q('.du-j.g').innerHTML = joueur(0); q('.du-j.d').innerHTML = joueur(1); son(g === m, m); }, (imp - r) * 1000); }
      else { dit(''); plus(() => etiq(true), (1.62 - r) * 1000); plus(() => { const [a, b] = D.choix, g = D.gagnant; etiq(false); if (g < 0) { dit('Égalité', 'On rejoue la manche'); return; } dit(FAITS[`${D.choix[g]}-${D.choix[1 - g]}`], `Manche pour ${esc(D.j[g].nom)}`, m < 0 ? 'phrase' : 'phrase ' + (g === m ? 'oui' : 'non')); D.score = D.score.map((x, i) => x + (i === g ? 1 : 0)); q('.du-j.g').innerHTML = joueur(0); q('.du-j.d').innerHTML = joueur(1); son(g === m, m); }, (3.55 - r) * 1000); }
    }
    if (P === 'fin') { etiq(false); fin(neuf, m); }
    else if (m < 0) { go.dataset.a = 'quitte'; go.innerHTML = '<span>Arrêter de regarder</span>'; } equite();
  }
  function son(g, m) { if (m >= 0 && D.phase === 'revele') Sons.joue(g ? 'gain_petit' : 'perte', { v: .7 }); }
  function fin(neuf, m) {
    const R = D.resultat, go = q('.du-go'), non = q('.du-non'), g = R.g, v = g >= 0 && D.j[g]; go.disabled = false; non.hidden = false; non.textContent = 'Retour'; non.dataset.a = 'quitte';
    if (g < 0) dit('Duel annulé', 'Les mises sont rendues'); else if (neuf) { const net = R.gain - D.mise, gagne = g === m; dit(gagne ? 'Tu gagnes' : `${v.nom === 'Robot' ? 'Le robot' : esc(v.nom)} gagne`, R.forfait ? 'Par forfait' : m < 0 ? `${nf(R.gain)} ${ico('jeton')}` : gagne ? `+${nf(net)} ${ico('jeton')}` : `Tu perds ${nf(D.mise)}`, 'final ' + (m < 0 ? '' : gagne ? 'oui' : 'non')); if (gagne) { Sons.joue('gain_moyen'); Kit.pieces(q('.du-scene'), null, 16); } else if (m >= 0) Sons.joue('perte'); }
    if (m < 0) { go.dataset.a = 'quitte'; go.innerHTML = '<span>Retour aux duels</span>'; non.hidden = true; return; }
    const lui = revanche && revanche.de !== S.myName, moiR = revanche && revanche.de === S.myName; go.dataset.a = 'revanche'; go.disabled = !!moiR; go.innerHTML = `<span>${lui ? 'Accepter' : moiR ? 'Proposée' : 'Revanche'}</span><small>${moiR ? 'En attente de la réponse' : lui ? 'Revanche, ' + nf(D.mise) + ' jetons' : nf(D.mise) + ' jetons, mêmes règles'}</small>`;
  }
  function equite() {
    const p = D.preuves, C = ['pierre', 'feuille', 'ciseaux']; q('.du-equite .ja-proof').innerHTML = `${D.jeu === 'pf' || D.robot ? `Empreinte de la graine, publiée avant le duel : <code>${esc(D.hash)}</code><br>` : ''}${D.graine && (D.jeu === 'pf' || D.robot) ? `Graine révélée : <code>${esc(D.graine)}</code><br>` : ''}${D.jeu === 'pfc' && D.phase === 'choix' ? D.j.filter(x => x.sceau).map(x => `Choix scellé de ${esc(x.nom)} : <code>${esc(x.sceau)}</code><br>`).join('') : ''}` +
      (p && p.length ? p.map((m, i) => m.map((x, k) => `Manche jouée ${i + 1}, ${esc(D.j[k].nom)} : ${C[x.c]}. SHA-256 de « ${x.c}:${esc(x.sel)} » = <code>${esc(x.sceau)}</code>`).join('<br>')).join('<br>') : '') + (D.robot ? '<br>Contre le robot, chaque manche décidée se joue à 1 chance sur 2 et le duel paie ×1,97 : 98,5 % rendus.' : '<br>Entre joueurs, le gagnant prend les deux mises, sans commission.');
  }
  function quitte() { D = null; degage(); cle = ''; monChoix = null; rien(); etiq(false); dit(''); q('.du-compte').classList.remove('vu'); q('.du-equite .ja-proof').textContent = ''; const b = q('.du-plat'); b.classList.remove('deux'); setH(b, ['pierre', 'ciseaux', 'feuille'].map(x => `<img src="/img/du/${x}.webp" alt="">`).join('')); envoie('du-regarde', { id: null }); scene(); accueil(); }
  function choisit(c) { if (!D || D.phase !== 'choix' || monChoix !== null || moiI() < 0) return; monChoix = c; Sons.joue('jeton_pose', { v: .9, vitesse: .8 }); if (navigator.vibrate) try { navigator.vibrate(12); } catch (e) {} envoie('du-choisir', { id: D.id, c }); qa('.du-main button').forEach(b => { b.classList.toggle('pris', +b.dataset.c === c); b.disabled = true; }); }
  function seconde() { // compte à rebours, minuterie du défi
    if (!ouvert) return; const now = performance.now(); if (D && D.phase === 'choix') { const s = Math.max(0, D.finA - now), n = Math.ceil(s / 1000); q('.du-compte b').textContent = n; q('.du-compte .t').style.strokeDashoffset = 283 * (1 - Math.min(1, s / 8000)); q('.du-compte').classList.toggle('presse', n <= 3); if (n !== derSon && n <= 3 && n > 0 && monChoix === null && moiI() >= 0) { derSon = n; Sons.joue('tic', { v: .8 }); } }
    const r = q('.du-reste'); if (r && el._fin) r.textContent = Math.max(0, Math.ceil((el._fin - now) / 1000)) + ' s';
  }

  function action(a) {
    if (a === 'defie') { const v = mise.valeur(); if (!v) return czToast('Entre une mise valide.'); if (v > S.balance) return czToast('Pas assez de jetons.'); const o = { jeu: O.jeu, format: O.format, cote: O.cote, mise: v }; envoie(O.vers === '#robot' ? 'du-robot' : 'du-defier', O.vers && O.vers !== '#robot' ? Object.assign(o, { vers: O.vers }) : o); }
    else if (a === 'annule') envoie('du-annuler'); else if (a === 'quitte') quitte(); else if (a === 'revanche') envoie('du-revanche', { id: D.id });
  }
  Sons.banque('du', ['pfc', 'piece', 'mines', 'ticket']);
  socket.on('du-liste', l => { L = l; L.t = performance.now(); if (ouvert && !D) accueil(); if (ouvert && D && D.phase === 'fin' && revanche && !l.defis.some(d => d.id === revanche.defi)) { revanche = null; fin(false, moiI()); } });
  socket.on('du-duel', recoit);
  socket.on('du-moi', d => { if (D && D.id === d.id && D.phase === 'choix') { monChoix = d.c; qa('.du-main button').forEach(b => { b.classList.toggle('pris', +b.dataset.c === d.c); b.disabled = true; }); } });
  socket.on('du-hasard', d => { if (ouvert) czToast(`Temps écoulé : ${NOMS[d.c].toLowerCase()} choisi au hasard.`, 'ok', 2600); });
  socket.on('du-revanche', d => { if (D && D.id === d.id) { revanche = d; if (d.de !== S.myName) Sons.joue('invitation'); if (D.phase === 'fin') fin(false, moiI()); } });
  socket.on('connect', () => { if (ouvert) setTimeout(() => { if (ouvert) envoie('du-entre'); }, 700); });
  Bus.sur('leger', () => { if (ouvert) { lanceArene(); if (D) peint(false); } }); Bus.sur('toile-perdue', () => { if (ouvert) lanceArene(); });

  Jeux.monte('du', {
    html,
    init(e) {
      el = e; mise = Kit.mise(q('.du-mise'), { id: 'duMise', defaut: 50, onChange: accueil });
      el.addEventListener('click', e => {
        const b = e.target.closest('button'); if (!b || b.disabled) return; const s = b.dataset;
        if (s.c !== undefined) return choisit(+s.c); if (s.accepte) return envoie('du-accepter', { id: s.accepte }); if (s.regarde) return envoie('du-regarde', { id: s.regarde });
        if (s.jeu) { if (O.jeu !== s.jeu) { O.jeu = s.jeu; garde(); accueil(); scene(); } } else if (s.cote) { O.cote = +s.cote; garde(); accueil(); } else if (s.format) { O.format = +s.format; garde(); accueil(); } else if (s.vers !== undefined) { O.vers = s.vers; accueil(); } else if (b.closest('.du-cta') && s.a) action(s.a);
      });
    },
    ouvre() { ouvert = true; D = null; cle = ''; quitteMuet(); envoie('du-entre'); lanceArene(); clearInterval(tic); tic = setInterval(seconde, 200); },
    ferme() { ouvert = false; degage(); rien(); clearInterval(tic); if (arene) arene.stop(); envoie('du-sort'); D = null; },
    sync() { if (!D) accueil(); }
  });
  function quitteMuet() { etiq(false); dit(''); q('.du-compte').classList.remove('vu'); scene(); accueil(); }
})();
