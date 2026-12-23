'use strict';
/* =====================================================================
   PLINKO EN DIRECT — un seul plateau pour toute la room (règles et tirages : jeux/pd.js côté serveur)
   Le serveur envoie chaque lancer avec l'heure de départ et la case de chaque bille ; tout le monde voit donc
   les mêmes billes au même moment. Plateau, chute, lumière et commandes : js/plinko-moteur.js.
   ===================================================================== */
(() => {
  const nf = n => Math.round(n).toLocaleString('fr-FR'), signe = n => (n > 0 ? '+' : n < 0 ? '−' : '') + court(Math.abs(n)), court = n => n >= 1e6 ? (n / 1e6).toLocaleString('fr-FR', { maximumFractionDigits: 1 }) + 'M' : n >= 1e4 ? (n / 1e3).toLocaleString('fr-FR', { maximumFractionDigits: 1 }) + 'k' : nf(n);
  let el, scene, P = null, cmd, E = null, decal = 0, best = 1e9, iv = 0, ouvert = false, visages = {}, dernierEntre = 0, vusLots = new Set(), derSec = -1, minuterieFin = 0;
  const q = s => el.querySelector(s), heure = () => Date.now() + decal, moi = () => E && E.joueurs.find(j => j.nom === S.myName);
  const av = (nom, t) => avHTML(nom, visages[String(nom).toLowerCase()] || null, t);

  /* ---------- Horloge du serveur : on garde la mesure la plus rapide ---------- */
  function cale() { best = 1e9; for (let i = 0; i < 4; i++) setTimeout(() => { const a = Date.now(); socket.emit('pd-heure', 0, t => { const b = Date.now(); if (b - a < best) { best = b - a; decal = Math.round(t - (a + b) / 2); } }); }, i * 220); }

  /* ---------- Les joueurs : à qui sont les billes ---------- */
  const ordre = () => E.joueurs.slice().sort((a, b) => (b.n > 0) - (a.n > 0) || b.g - a.g || b.b - a.b || (b.nom === S.myName) - (a.nom === S.myName));
  function joueurs() {
    const L = ordre(), actifs = L.filter(j => j.n).length, bande = q('.pd-bande'), avant = new Map([...bande.children].map(e => [e.dataset.nom, e.getBoundingClientRect()]));
    L.forEach((j, i) => {
      let e = [...bande.children].find(x => x.dataset.nom === j.nom); if (!e) { e = document.createElement('div'); e.dataset.nom = j.nom; e.innerHTML = `${Plinko.bille(j.c, 28, Skins.de(j.nom, 'bille'))}<div><b></b><span></span></div>`; e.style.setProperty('--coul', Plinko.COULEURS[j.c % 8]); bande.append(e); }
      e.className = 'pd-j' + (j.nom === S.myName ? ' moi' : '') + (j.la ? '' : ' parti') + (i === 0 && actifs > 1 && j.n ? ' tete' : ''); const b = e.querySelector('b'), s = e.querySelector('span'); if (b.dataset.v !== String(j.v)) { b.dataset.v = j.v; b.innerHTML = (j.v ? `<i class="pd-v">${Kit.icone('couronne', 13)}</i>` : '') + esc(j.nom); }
      const t = j.n ? signe(j.g) : 'Prêt'; if (s.textContent !== t) s.textContent = t; s.className = j.n ? (j.g >= 0 ? 'plus' : 'moins') : ''; if (bande.children[i] !== e) bande.insertBefore(e, bande.children[i] || null);
    });
    [...bande.children].forEach(e => { if (!L.some(j => j.nom === e.dataset.nom)) return e.remove(); const a = avant.get(e.dataset.nom); if (!a || Kit.calme()) return; const r = e.getBoundingClientRect(), dx = a.left - r.left, dy = a.top - r.top; if (Math.abs(dx) + Math.abs(dy) > 4) e.animate([{ transform: `translate(${dx}px,${dy}px)` }, { transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.32,.72,0,1)' }); });
    q('.pd-table').innerHTML = L.map((j, i) => `<li class="${j.nom === S.myName ? 'moi' : ''}"><em>${j.n ? i + 1 : ''}</em>${Plinko.bille(j.c, 26, Skins.de(j.nom, 'bille'))}${av(j.nom, 32)}<div><b>${nm(j.nom)}${j.v ? `<i class="pd-v" title="Manches gagnées">${Kit.icone('couronne', 15)}${j.v}</i>` : ''}</b><small>${j.n ? `${nf(j.n)} bille${j.n > 1 ? 's' : ''}, plus belle ×${Plinko.texte(j.b)}` : j.la ? 'Pas encore de bille' : 'Parti'}</small></div><strong class="${!j.n ? '' : j.g >= 0 ? 'plus' : 'moins'}">${j.n ? signe(j.g) : ''}</strong></li>`).join('');
    q('.pd-nb').textContent = E.joueurs.filter(j => j.la).length > 1 ? E.joueurs.filter(j => j.la).length + ' joueurs' : 'Tu es seul pour l\'instant';
  }

  /* ---------- Chrono et podium ---------- */
  function tic() {
    if (!E) return; const r = E.fin - heure(), c = q('.pd-chrono'), course = E.phase === 'course', s = Math.max(0, Math.ceil(r / 1000)); c.style.setProperty('--k', course ? Math.max(0, Math.min(1, r / 60000)) : 0);
    if (s === derSec) return; derSec = s; c.querySelector('b').textContent = course ? s : '–'; c.classList.toggle('vite', course && s <= 10); q('.pd-dit').textContent = course ? 'Manche ' + E.n : E.phase === 'pause' ? 'Suite dans ' + s + ' s' : 'En attente';
    if (course && s <= 5 && s > 0) Sons.joue('tic', { v: .25 + (5 - s) * .07 });
  }
  function podium(neuf) {
    const d = E.podium; if (!d) return; const m = d.l.find(x => x.nom === S.myName), seul = !d.gagnant, g = d.l[0], f = q('.pd-fin');
    f.innerHTML = `<div class="pd-carte">${seul ? '' : Kit.image('couronne', 92)}<h3>${seul ? 'Ta manche' : g.nom === S.myName ? 'Tu gagnes la manche' : `${esc(g.nom)} gagne la manche`}</h3>
      ${seul ? `<p class="pd-gros ${g.g >= 0 ? 'plus' : 'moins'}">${signe(g.g)}</p>` : `<ol>${d.l.slice(0, 4).map((x, i) => `<li class="${x.nom === S.myName ? 'moi' : ''}"><em>${i + 1}</em>${Plinko.bille(x.c, 22, Skins.de(x.nom, 'bille'))}<b>${esc(x.nom)}</b><span class="${x.g >= 0 ? 'plus' : 'moins'}">${signe(x.g)}</span></li>`).join('')}</ol>`}
      <p class="pd-beau">Plus belle bille ${Plinko.bille(d.beau.c, 20, Skins.de(d.beau.nom, 'bille'))} <b>×${Plinko.texte(d.beau.b)}</b>${seul ? '' : ` ${esc(d.beau.nom)}`}</p></div>`;
    requestAnimationFrame(() => f.classList.add('vu')); clearTimeout(minuterieFin); minuterieFin = setTimeout(() => f.classList.remove('vu'), Math.max(1500, E.fin - heure() - 1200));
    if (neuf) { Sons.joue('compte_rebours', { v: .4 }); if (!seul) { Sons.joue(g.nom === S.myName ? 'fanfare' : 'gain_moyen', { v: g.nom === S.myName ? .75 : .45, delai: .15 }); if (m && g.nom === S.myName) Sons.joue('applaudissements', { v: .4, delai: .9 }); } }
  }

  /* ---------- Les billes ---------- */
  function lot(d) {
    if (!P || vusLots.has(d.id)) return; vusLots.add(d.id); const m = PlinkoTables.multipliers(E.rangs, d.risque);
    P.lache({ id: d.id, t0: d.t0, pas: d.pas, duree: d.duree, cases: d.cases, mults: d.cases.map(k => m[k]), gains: d.gains, mise: d.mise, c: d.c % 8, s: Skins.de(d.nom, 'bille'), moi: d.nom === S.myName, rangs: E.rangs, risque: d.risque });
  }
  let suite = null; // mon lancer en cours : total affiché au fur et à mesure
  function arrive(b) { if (!b.moi) return; const l = b.lot; if (!suite || suite.id !== l.id) suite = { id: l.id, g: 0, n: 0 }; suite.g += l.gains[b.i]; suite.n++; const tot = l.mise * l.cases.length, fini = suite.n === l.cases.length; q('.pd-lancer').innerHTML = `<span>${l.cases.length > 1 ? `${suite.n} sur ${l.cases.length} billes` : 'Ta bille'}</span><b class="${suite.g >= l.mise * suite.n ? 'plus' : ''}">${nf(suite.g)} ${Kit.icone('jeton')}</b><small>pour ${nf(fini ? tot : l.mise * suite.n)} misés</small>`; }
  const equite = h => { q('.pd-hash').textContent = h || '…'; };

  const recoit = {
    'pd-etat': d => { decal = decal || d.t - Date.now(); E = d; vusLots = new Set(); if (P) P.vide(); d.lots.forEach(lot); equite(d.hash); joueurs(); derSec = -1; tic(); if (d.phase === 'pause') podium(false); else q('.pd-fin').classList.remove('vu'); },
    'pd-joueurs': d => { if (E) { E.joueurs = d.joueurs; joueurs(); } },
    'pd-course': d => { if (!E) return; Object.assign(E, { phase: 'course', n: d.n, debut: d.debut, fin: d.fin, joueurs: d.joueurs, podium: null }); q('.pd-fin').classList.remove('vu'); derSec = -1; joueurs(); tic(); Sons.joue('gong_debut', { v: .3 }); },
    'pd-podium': d => { if (!E) return; Object.assign(E, { phase: 'pause', fin: d.fin, podium: d.podium, joueurs: d.joueurs }); derSec = -1; joueurs(); tic(); podium(true); },
    'pd-lache': d => { if (E) lot(d); },
    'pd-score': d => { if (!E) return; d.s.forEach(([nom, g, b, n]) => { const j = E.joueurs.find(x => x.nom === nom); if (j) Object.assign(j, { g, b, n }); }); joueurs(); },
    'pd-hash': d => equite(d.hash),
    'pd-graine': d => { q('.pd-preuve').innerHTML = `Graine de ton dernier lancer : <code>${esc(d.graine)}</code><br>Son empreinte, connue avant le lancer : <code>${esc(d.hash)}</code><br>Bille j : on prend les 12 premiers bits de HMAC-SHA256(graine, « bille:j ») ; la case est le nombre de 1. Cases : ${d.cases.join(', ')}.`; },
    'pd-ferme': () => { if (!E) return; E.phase = 'repos'; derSec = -1; tic(); }
  };
  function entre() { dernierEntre = performance.now(); Jeux.envoie('pd-entre'); }

  Jeux.monte('pd', {
    html: `
      <div class="cz-stage pl-scene pd-scene">
        <div class="pd-haut"><div class="pd-chrono" role="timer"><svg viewBox="0 0 46 46"><circle cx="23" cy="23" r="20.5"/><circle cx="23" cy="23" r="20.5" pathLength="100"/></svg><b>–</b></div><div class="pd-bande"></div><div class="pd-sous"><span class="pd-dit"></span><div class="pd-lancer"></div></div></div>
        <div class="pl-boite"><div class="pd-fin" aria-live="polite"></div></div>
      </div>
      <div class="cz-controls">
        <div class="cz-panel pl-panneau"><h4>La manche <small class="pd-nb"></small></h4><ul class="pd-table"></ul><p class="pd-regle">Une manche dure 60 secondes. Celui qui a gagné le plus de jetons à la fin est couronné. Seules les billes arrivées à temps comptent.</p></div>
        <details class="pl-equite"><summary>${Kit.icone('cadenas', 20)} Tirage vérifiable</summary><div>Empreinte de ton prochain lancer : <code class="pd-hash"></code><p class="pd-preuve">La graine sera révélée quand ta dernière bille sera arrivée.</p></div></details>
        <div class="rank-card card"><h4>Classement en direct <small class="rankMe"></small></h4><div class="rankList"></div></div>
      </div>
      <div class="cz-cta"></div>`,
    init(e) {
      el = e; scene = q('.pd-scene');
      cmd = Plinko.commandes(q('.cz-cta'), { id: 'pd', change: v => { if (P) P.regle({ risque: v.risque }); }, lance: v => { if (!E) return; Jeux.envoie('pd-lacher', { mise: v.mise, billes: v.billes, risque: v.risque }); if (P) P.lueur(); } });
      Object.keys(recoit).forEach(ev => socket.on(ev, d => { if (ouvert) recoit[ev](d || {}); }));
      socket.on('connect', () => { if (ouvert) { cale(); setTimeout(entre, 700); } });
    },
    ouvre() { ouvert = true; E = null; suite = null; q('.pd-lancer').innerHTML = ''; P = Plinko.cree(q('.pl-boite'), { theme: 'pd', rangs: 12, risque: cmd.v.risque, horloge: heure, arrive }); P.marche(true); cale(); entre(); iv = setInterval(tic, 120); },
    ferme() { ouvert = false; Jeux.envoie('pd-sort'); clearInterval(iv); clearTimeout(minuterieFin); cmd.ferme(); if (P) P.detruit(); P = null; E = null; },
    sync(m, room) { visages = {}; room.players.forEach(p => { visages[String(p.name).toLowerCase()] = p.cos; }); cmd.actualise(); if ((!m.x.pd || !m.x.pd.la || (E && E.phase === 'repos')) && S.phase !== 'ended' && performance.now() - dernierEntre > 2500 && socket.connected) entre(); } // reconnexion : on revient tout seul
  });
  if (location.hostname === 'localhost') window.__pd = () => ({ P, E, decal, moi: moi() });
})();
