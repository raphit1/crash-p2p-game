'use strict';
/* =====================================================================
   AMIS.JS — liste d'amis, présence en direct, invitations, lien et QR code
   1. outils (icônes, dialogue avec le serveur)
   2. lien d'invitation « /?room=ABCD » et entrée dans une room en un appui
   3. panneau Amis            4. cartes qui descendent en haut de l'écran
   5. accueil (#amisAccueil)  6. salon d'attente (#salonInviter) et QR code en grand
   Serveur : jeux/amis.js. Une partie privée n'est jamais nommée : le serveur ne nous le dit même pas.
   ===================================================================== */
const Amis = (() => {
  /* ---------- 1. outils ---------- */
  const TRAITS = {
    amis: '<circle cx="9" cy="8" r="3.6"/><path d="M2.6 19.4c.5-3.6 3-5.6 6.4-5.6s5.9 2 6.4 5.6"/><path d="M15.6 4.9a3.3 3.3 0 0 1 0 6.2M17.6 14.3c2.2.7 3.5 2.4 3.8 5.1"/>',
    ajoute: '<circle cx="10" cy="8" r="3.6"/><path d="M3.6 19.4c.5-3.6 3-5.6 6.4-5.6 1.5 0 2.8.4 3.9 1.1"/><path d="M18 14.5v6M15 17.5h6"/>',
    ferme: '<path d="M6 6l12 12M18 6L6 18"/>', oui: '<path d="M5 12.6l4.6 4.6L19.2 7.4"/>',
    partage: '<path d="M12 15V3.8M8 7.4l4-3.9 4 3.9"/><path d="M7 11H5.5v9h13v-9H17"/>',
    lien: '<path d="M10 14a4.3 4.3 0 0 0 6.3.4l2.7-2.7a4.3 4.3 0 0 0-6.1-6.1l-1.4 1.4"/><path d="M14 10a4.3 4.3 0 0 0-6.3-.4L5 12.3a4.3 4.3 0 0 0 6.1 6.1l1.4-1.4"/>',
    cloche: '<path d="M6.5 10a5.5 5.5 0 0 1 11 0c0 5.2 2 6.4 2 6.4h-15s2-1.2 2-6.4"/><path d="M10 19.6a2.2 2.2 0 0 0 4 0"/>',
    options: '<circle cx="5.5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="18.5" cy="12" r="1.3"/>',
    suite: '<path d="M9.5 6l6 6-6 6"/>',
    qr: '<rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><path d="M14 14h2.5v2.5M20 14v6h-3.5M14 20v-1"/>'
  };
  const KIT = { amis: 'amis', ajoute: 'inviter', ferme: 'fermer', oui: 'coche', partage: 'partager', lien: 'lien', cloche: 'cloche', suite: 'droite', qr: 'qr' }; // mêmes dessins que le reste du jeu dès que le kit est là
  const ic = n => (typeof Kit !== 'undefined' && KIT[n] && (Kit.icones || []).includes(KIT[n]) ? `<i class="am-ic">${Kit.icone(KIT[n], 22)}</i>` : `<svg class="am-ic" viewBox="0 0 24 24" aria-hidden="true">${TRAITS[n]}</svg>`);
  const dem = (ev, x) => new Promise(ok => socket.emit(ev, x || {}, ok)); // question → réponse du serveur
  const joueSon = (n, o) => { if (window.Sons || typeof Sons !== 'undefined') try { Sons.joue(n, o); } catch (e) { /* silence */ } };
  const garde = { lit: k => { try { return JSON.parse(sessionStorage.getItem(k)); } catch (e) { return null; } }, met: (k, v) => { try { v ? sessionStorage.setItem(k, JSON.stringify(v)) : sessionStorage.removeItem(k); } catch (e) { /* navigation privée */ } } };
  const E = (cls, html, tag = 'div') => { const e = document.createElement(tag); e.className = cls; e.innerHTML = html || ''; return e; };
  const enRoom = () => !!S.code && S.phase !== 'ended';
  const salleOuverte = () => enRoom() && Jeux.room() && Jeux.room().status === 'waiting';
  const pl = (n, m) => `${n} ${m}${n > 1 ? 's' : ''}`;
  const minutes = s => { const m = Math.floor(s / 60), r = s % 60; return r ? `${m} min ${String(r).padStart(2, '0')}` : `${m} min`; };
  const euros = v => (Math.round(v * 100) % 100 ? eur(v) : Math.round(v).toLocaleString('fr-FR') + ' €');
  const adresse = () => `${location.origin}/?room=${S.code}`;
  let V = { amis: [], recues: [], envoyees: [], idees: [], invits: [] }, ouvert = false, detail = null, vueQr = '';

  function depuis(t) {
    if (!t) return 'Hors ligne';
    const m = Math.floor((Date.now() - t) / 60000), h = Math.floor(m / 60), j = Math.floor(h / 24);
    if (m < 1) return 'Hors ligne à l\'instant';
    if (m < 60) return `Hors ligne depuis ${m} min`;
    if (h < 24) return `Hors ligne depuis ${h} h`;
    return j === 1 ? 'Hors ligne depuis hier' : j < 30 ? `Hors ligne depuis ${j} jours` : 'Hors ligne depuis le ' + new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
  }
  const jeu = id => { const j = id && Jeux.parId(id); return j && j.titre; };
  const etat = a => a.e === 'hors' ? depuis(a.vu) : a.e === 'ligne' ? 'En ligne' : a.e === 'avec' ? 'Dans ta partie' : a.e === 'salon' ? 'Dans un salon d\'attente' : jeu(a.j) ? 'Joue à ' + jeu(a.j) : 'En partie';
  const ORDRE = { salon: 0, avec: 1, ligne: 2, jeu: 3, hors: 4 };
  const tries = () => V.amis.slice().sort((a, b) => (b.r ? 1 : 0) - (a.r ? 1 : 0) || ORDRE[a.e] - ORDRE[b.e] || (b.vu || 0) - (a.vu || 0) || a.n.localeCompare(b.n, 'fr'));
  const enLigne = () => V.amis.filter(a => a.e !== 'hors');
  const invitables = () => V.amis.filter(a => a.e !== 'hors' && a.e !== 'avec');
  const face = (a, t = 44) => `<span class="am-face">${avHTML(a.n, a.cos, t)}${a.e ? `<i class="am-point ${a.e}"></i>` : ''}</span>`;

  /* ---------- 2. rejoindre une room (lien, ami, invitation) ---------- */
  // Le lien est retenu pour cet onglet (il survit à la connexion ou à un rechargement), puis retiré de l'adresse.
  (() => {
    const q = new URLSearchParams(location.search), c = (q.get('room') || '').toUpperCase().replace(/^CRASH-/, '').replace(/[^A-Z0-9]/g, '').slice(0, 8);
    if (!q.has('room')) return;
    q.delete('room'); const r = q.toString(); history.replaceState(null, '', location.pathname + (r ? '?' + r : '') + location.hash);
    if (c) garde.met('amEntree', { code: c });
  })();
  function entre(code, mise) { // la room est choisie et la mise validée : on y va
    Snd.unlock(); fermeFeuille(); ferme();
    if (salleOuverte()) { garde.met('amEntree', { code, mise, auto: true }); return socket.emit('leave-room'); } // on quitte son salon ; la page se recharge puis entre toute seule
    socket.emit('join-room', { roomCode: code, stake: mise });
  }
  socket.on('joined-success', () => { garde.met('amEntree', null); fermeFeuille(); if (S.phase === 'ended') location.reload(); }); // depuis l'écran de fin : on repart d'une page propre
  // Réseau lent : si la connexion s'ouvre avant que app.js soit chargé, son écouteur « connect » arrive trop tard et le joueur,
  // pourtant reconnu, reste devant la carte de connexion. On renvoie alors sa session (à déplacer dans app.js un jour).
  document.addEventListener('DOMContentLoaded', () => setTimeout(() => { if (socket.connected && !S.wasConnected) { S.wasConnected = true; const t = getTok(); if (t) socket.emit('auth-token', { token: t }); } }));
  // Après la connexion : le serveur dit « no-room » (libre) ou « resumed » (déjà dans une room)
  socket.on('no-room', () => traite()); socket.on('game-session-ended', () => setTimeout(() => { if (garde.lit('amEntree')) traite(); else rappelle(); }, 2600));
  async function traite() {
    const x = garde.lit('amEntree'); if (!x || !S.myName) return;
    garde.met('amEntree', null); if (bandeau) { bandeau.remove(); bandeau = null; }
    if (x.auto) return socket.emit('join-room', { roomCode: x.code, stake: x.mise });
    feuille(await dem('am-salon', { code: x.code }));
  }
  socket.on('resumed', d => { const x = garde.lit('amEntree'); if (!x) return; garde.met('amEntree', null); if (x.code !== d.room.code && !x.auto) feuille({ err: 'Tu es déjà dans une partie. Termine-la, puis ouvre à nouveau le lien.' }); });
  // Pas encore connecté : on dit qui invite, au-dessus de la carte de connexion
  let bandeau = null;
  const annonce = async () => {
    const x = garde.lit('amEntree'); if (!x || x.auto || bandeau || S.myName || getTok()) return;
    const r = await dem('am-salon', { code: x.code }); if (S.myName || bandeau) return;
    bandeau = E('am-bandeau', r.err ? `<p>${esc(r.err)}</p>` : `${avHTML(r.nom, null, 44)}<p><b>${esc(r.nom)}</b> t'invite dans sa partie.<br>Connecte-toi ou crée un compte : tu la rejoins juste après.</p>`);
    if (r.err) { bandeau.classList.add('non'); garde.met('amEntree', null); } $('auth-screen').prepend(bandeau); if (!r.err && $('loginCard').dataset.mode === 'login' && !$('authUser').value) window.modeConnexion('register'); // invité par un lien sur un appareil inconnu : presque toujours un nouveau joueur
  };
  if (socket.connected) annonce(); socket.on('connect', annonce);
  socket.on('auth-ok', () => { if (bandeau) { bandeau.remove(); bandeau = null; } });

  // Feuille « Rejoindre » : qui, combien de temps, avec qui, et la mise déjà remplie
  let feuilleEl = null;
  function fermeFeuille() { if (!feuilleEl) return; const f = feuilleEl; feuilleEl = null; f.classList.remove('on'); setTimeout(() => f.remove(), 320); }
  function feuille(r) {
    fermeFeuille(); if (!r) return; if (r.dedans) return czToast('Tu es déjà dans cette partie.', 'ok');
    const bloque = r.occupe && !r.attente, f = feuilleEl = E('am-voile', '');
    let h;
    if (r.err || bloque) h = `<h3>${bloque ? 'Tu es déjà en partie' : 'Impossible de rejoindre'}</h3><p class="am-texte">${bloque ? `Finis ta session, puis rejoins ${esc(r.n)} depuis ta liste d'amis.` : esc(r.err)}</p><button class="cz-btn cz-btn--gold cz-btn--xl cz-btn--block" data-f="non">D'accord</button>`;
    else {
      const infos = [r.duree && (r.reste != null ? `En cours, reste ${minutes(r.reste)}` : `Session de ${minutes(r.duree)}`), r.nb && pl(r.nb, 'joueur')].filter(Boolean).join(' · ');
      h = `<div class="am-qui">${avHTML(r.n, r.cos, 72)}</div><h3>Rejoindre la partie de ${nm(r.n)}</h3>${infos ? `<p class="am-texte">${infos}</p>` : ''}
        ${r.joueurs && r.joueurs.length > 1 ? `<div class="am-tas">${r.joueurs.map(j => avHTML(j.n, j.cos, 34)).join('')}</div>` : ''}
        <label class="am-mise"><span>Ta mise d'entrée</span><span class="am-champ"><input type="text" inputmode="decimal" maxlength="9" value="${String(r.mise).replace('.', ',')}" aria-label="Ta mise d'entrée en euros"><i>€</i></span></label><p class="am-jetons"></p>
        <button class="cz-btn cz-btn--gold cz-btn--xl cz-btn--block" data-f="oui">${r.attente ? 'Quitter mon salon et rejoindre' : 'Rejoindre'}</button><button class="cz-btn cz-btn--ghost cz-btn--block" data-f="non">Plus tard</button>`;
    }
    f.innerHTML = `<div class="am-feuille" role="dialog" aria-modal="true" aria-label="Rejoindre une partie">${h}</div>`; document.body.appendChild(f);
    const i = f.querySelector('input'), mise = () => { const v = Math.round(parseFloat(i.value.replace(/\s/g, '').replace(',', '.')) * 100) / 100; return v >= STAKE_MIN && v <= STAKE_MAX ? v : null; };
    const calc = () => { const v = mise(), j = f.querySelector('.am-jetons'); j.textContent = v === null ? 'Mise minimum : 0,10 €' : `Soit ${Math.round(v * TOKENS_PER_EUR).toLocaleString('fr-FR')} jetons au départ`; j.classList.toggle('non', v === null); f.querySelector('[data-f=oui]').disabled = v === null; };
    if (i) { i.addEventListener('input', calc); i.addEventListener('keydown', e => { if (e.key === 'Enter' && mise() !== null) entre(r.code, mise()); }); calc(); }
    f.addEventListener('click', e => { const b = e.target.closest('[data-f]'); if (b && b.dataset.f === 'oui') return entre(r.code, mise()); if (b || e.target === f) fermeFeuille(); });
    requestAnimationFrame(() => requestAnimationFrame(() => f.classList.add('on')));
  }

  /* ---------- 3. panneau Amis ---------- */
  const pan = E('am-voile am-pan', `<div class="am-tiroir" role="dialog" aria-modal="true" aria-label="Amis">
    <header><div><h2>Amis</h2><p id="amCompte"></p></div><button class="am-rond" data-a="ferme" aria-label="Fermer">${ic('ferme')}</button></header>
    <div class="am-corps"><div id="amSalle"></div>
      <form id="amAjout" autocomplete="off"><input id="amPseudo" type="text" maxlength="20" placeholder="Pseudo d'un ami" aria-label="Pseudo d'un ami" autocapitalize="off" autocomplete="off" spellcheck="false"><button class="am-b plein" type="submit">Ajouter</button></form><p id="amMsg" role="status"></p>
      <div id="amListes"></div><div id="amNotif"></div></div></div>`);
  document.body.appendChild(pan);
  function ouvre() { ouvert = true; detail = null; message(''); peint(); pan.classList.add('on'); document.body.classList.add('am-ouvert'); joueSon('ouvre', { v: .6 }); socket.emit('am-get'); setTimeout(() => { if (ouvert) pan.querySelector('.am-rond').focus({ preventScroll: true }); }, 60); }
  function ferme() { if (!ouvert) return; ouvert = false; pan.classList.remove('on'); document.body.classList.remove('am-ouvert'); }
  const message = (t, mal) => { const m = $('amMsg'); m.textContent = t || ''; m.className = mal ? 'non' : ''; };
  const invite = a => a.i === 'envoyee' ? `<span class="am-etiq">${ic('oui')} Invité</span>` : `<button class="am-b" data-a="invite" data-n="${esc(a.n)}">${a.i === 'tard' ? 'Relancer' : 'Inviter'}</button>`;
  function action(a) {
    if (a.r) return `<button class="am-b plein" data-a="rejoint" data-n="${esc(a.n)}">Rejoindre</button>`;
    if (enRoom() && a.e !== 'hors' && a.e !== 'avec') return invite(a);
    return '';
  }
  const ligne = a => `<li class="am-li${a.e === 'hors' ? ' hors' : ''}${detail === a.n ? ' det' : ''}">${face(a)}<div class="am-txt"><b>${nm(a.n)}</b><small>${a.i === 'tard' ? 'Viendra plus tard' : etat(a)}</small></div>${action(a)}<button class="am-rond" data-a="detail" data-n="${esc(a.n)}" aria-label="Options pour ${esc(a.n)}" aria-expanded="${detail === a.n}">${ic('options')}</button>
    ${detail === a.n ? `<div class="am-det"><button class="am-b" data-a="profil" data-n="${esc(a.n)}">Voir son profil</button><button class="am-b rouge" data-a="retire" data-n="${esc(a.n)}">Retirer de mes amis</button></div>` : ''}</li>`;
  const bloc = (titre, lis) => (lis ? `<h3>${titre}</h3><ul>${lis}</ul>` : '');
  function peint() {
    if (!ouvert) return;
    const on = enLigne().length, L = tries();
    $('amCompte').textContent = V.amis.length ? `${on ? pl(on, 'ami') + ' en ligne' : 'Personne en ligne'} sur ${V.amis.length}` : 'Joue avec tes amis sans taper de code';
    setH($('amSalle'), enRoom() ? `<div class="am-salle"><button class="am-qr" data-a="qr" aria-label="Agrandir le QR code">${qr()}</button><div><b>Ta partie</b><p>Fais scanner ce code ou envoie le lien.</p><button class="am-b" data-a="partage">${ic('partage')} Partager le lien</button></div>${invitables().filter(a => a.i !== 'envoyee').length > 1 ? `<button class="cz-btn cz-btn--gold cz-btn--block" data-a="tous">Inviter tous les amis en ligne</button>` : ''}</div>` : '');
    setH($('amListes'),
      bloc('Ils t\'invitent', V.invits.map(i => `<li class="am-li">${face(i)}<div class="am-txt"><b>${nm(i.n)}</b><small>t'invite dans sa partie</small></div><button class="am-b plein" data-a="invit" data-id="${i.id}">${enRoom() && !salleOuverte() ? 'Voir' : 'Rejoindre'}</button><button class="am-rond" data-a="oublie" data-id="${i.id}" aria-label="Ignorer">${ic('ferme')}</button></li>`).join('')) +
      bloc(V.recues.length > 1 ? 'Demandes reçues' : 'Demande reçue', V.recues.map(a => `<li class="am-li">${face(a)}<div class="am-txt"><b>${nm(a.n)}</b><small>veut être ton ami</small></div><button class="am-b plein" data-a="oui" data-n="${esc(a.n)}">Accepter</button><button class="am-rond" data-a="non" data-n="${esc(a.n)}" aria-label="Refuser ${esc(a.n)}">${ic('ferme')}</button></li>`).join('')) +
      (L.length ? bloc('Mes amis', L.map(ligne).join('')) : V.recues.length ? '' : `<div class="am-vide">${ic('amis')}<p>Ajoute le pseudo d'un ami. Vous verrez quand l'autre est là, et vous pourrez vous rejoindre en un appui.</p></div>`) +
      bloc('Joueurs récents', V.idees.map(a => `<li class="am-li">${face(a)}<div class="am-txt"><b>${nm(a.n)}</b><small>${a.ici ? 'Dans ta partie' : 'Vous avez joué ensemble'}</small></div><button class="am-b" data-a="ajoute" data-n="${esc(a.n)}">${ic('ajoute')} Ajouter</button></li>`).join('')) +
      bloc('Demandes envoyées', V.envoyees.map(a => `<li class="am-li">${face(a)}<div class="am-txt"><b>${nm(a.n)}</b><small>N'a pas encore répondu</small></div><button class="am-b" data-a="annule" data-n="${esc(a.n)}">Annuler</button></li>`).join('')));
    setH($('amNotif'), notifPossible() ? `<label class="am-notif">${ic('cloche')}<span><b>Notifications</b><small>${Notification.permission === 'denied' ? 'Bloquées dans les réglages de ton navigateur' : 'Me prévenir quand le jeu est ouvert en arrière-plan'}</small></span><input type="checkbox" ${notifOn() ? 'checked' : ''} ${Notification.permission === 'denied' ? 'disabled' : ''}><i></i></label>` : '');
  }
  const dit = r => { message(r.err || r.msg || '', !!r.err); return !r.err; };
  $('amAjout').addEventListener('submit', async e => {
    e.preventDefault(); const i = $('amPseudo'), nom = i.value.trim(); if (!nom) return message('Écris le pseudo de ton ami.', true);
    if (dit(await dem('am-demande', { nom }))) { i.value = ''; i.blur(); } });
  pan.addEventListener('click', async e => {
    if (e.target === pan) return ferme();
    const b = e.target.closest('[data-a]'); if (!b) return; const a = b.dataset.a, nom = b.dataset.n;
    if (a === 'ferme') ferme(); else if (a === 'detail') { detail = detail === nom ? null : nom; peint(); }
    else if (a === 'profil') { ferme(); if (!chOpen || sideTab !== 'gen') sideToggle('gen'); genView = nom; genProf = null; genOpen(); }
    else fait(a, b);
  });
  // actions communes au panneau, à l'accueil, au salon et aux cartes
  async function fait(a, b) {
    const nom = b.dataset.n, id = b.dataset.id;
    if (a === 'invite') { b.disabled = true; const r = await dem('am-invite', { nom }); if (r.err) { b.disabled = false; czToast(r.err); } }
    else if (a === 'tous') { b.disabled = true; const r = await dem('am-invite', { tous: true }); b.disabled = false; if (r.err) czToast(r.err); else b.textContent = `${pl(r.n, 'invitation')} envoyée${r.n > 1 ? 's' : ''}`; }
    else if (a === 'rejoint') feuille(await dem('am-salon', { nom }));
    else if (a === 'invit') { ferme(); feuille(await dem('am-salon', { id })); }
    else if (a === 'oublie') dem('am-oublie', { id });
    else if (a === 'oui' || a === 'non') dit(await dem('am-repond', { nom, oui: a === 'oui' }));
    else if (a === 'ajoute') dit(await dem('am-demande', { nom }));
    else if (a === 'annule') { await dem('am-retire', { nom }); message(''); }
    else if (a === 'retire') { if (b.dataset.sur) { await dem('am-retire', { nom }); detail = null; message(`${nom} n'est plus dans tes amis.`); } else { b.dataset.sur = 1; b.textContent = 'Confirmer'; } }
    else if (a === 'partage') partage(b); else if (a === 'copie') copie(b); else if (a === 'qr') grandQr(); else if (a === 'ouvre') ouvre();
  }

  /* ---------- 4. cartes en haut de l'écran : invitation, demande, réponse ---------- */
  const pile = E('', ''); pile.id = 'amCartes'; pile.setAttribute('aria-live', 'polite'); document.body.appendChild(pile);
  function carte(cle, x, texte, boutons, duree) {
    const vieux = pile.querySelector(`[data-cle="${cle}"]`); if (vieux) vieux.remove(); while (pile.children.length > 1) pile.firstChild.remove();
    const c = E('am-carte', `<div class="am-carte-h">${avHTML(x.n, x.cos, 46)}<div class="am-txt"><b>${nm(x.n)}</b><small>${texte}</small></div></div>${boutons ? `<div class="am-carte-b">${boutons}</div>` : ''}`); c.dataset.cle = cle;
    pile.appendChild(c); requestAnimationFrame(() => requestAnimationFrame(() => c.classList.add('on')));
    const part = () => { clearTimeout(c.t); c.classList.remove('on'); setTimeout(() => c.remove(), 350); }; c.enleve = part; c.t = setTimeout(part, duree); return c;
  }
  pile.addEventListener('click', async e => {
    const c = e.target.closest('.am-carte'), b = e.target.closest('[data-c]'); if (!c) return; if (!b) { if (!c.querySelector('.am-carte-b')) c.enleve(); return; }
    const a = b.dataset.c; c.enleve();
    if (a === 'entre') { const r = await dem('am-salon', { id: b.dataset.id }); r.err || r.occupe || r.dedans ? feuille(r) : entre(r.code, r.mise); }
    else if (a === 'mise') feuille(await dem('am-salon', { id: b.dataset.id }));
    else if (a === 'tard') dem('am-tard', { id: b.dataset.id });
    else if (a === 'oui') dem('am-repond', { nom: b.dataset.n, oui: true });
  });
  function invitation(i) {
    const bloque = i.occupe && !i.attente, infos = i.duree ? (i.lance ? 'Partie en cours' : `Session de ${minutes(i.duree)}`) : '';
    carte('inv-' + i.n, i, 't\'invite dans sa partie' + (bloque ? '<br>Tu pourras la rejoindre à la fin de ta session.' : infos ? `<br>${infos}` : ''),
      bloque ? '<button class="am-b" data-c="ok">D\'accord</button>' : `<button class="am-b" data-c="tard" data-id="${i.id}">Plus tard</button><button class="am-b" data-c="mise" data-id="${i.id}">Mise ${euros(i.mise)}</button><button class="am-b plein" data-c="${i.occupe ? 'mise' : 'entre'}" data-id="${i.id}">Rejoindre</button>`, bloque ? 9000 : 25000);
  }
  socket.on('am-invitation', i => { invitation(i); joueSon('invitation'); alerte(`${i.n} t'invite dans sa partie`, 'Touche pour ouvrir le jeu.'); });
  // la session est finie : une invitation reçue pendant qu'on jouait est encore valable ?
  function rappelle() { const i = V.invits[0]; if (i) { invitation(i); joueSon('invitation'); } }
  socket.on('am-note', x => {
    if (x.type === 'demande') { if (!ouvert) carte('dem-' + x.n, x, 'veut être ton ami', `<button class="am-b" data-c="ok">Plus tard</button><button class="am-b plein" data-c="oui" data-n="${esc(x.n)}">Accepter</button>`, 14000); joueSon('notification'); alerte(`${x.n} veut être ton ami`); }
    else if (x.type === 'accepte') { carte('acc-' + x.n, x, 'est maintenant ton ami', '', 4500); joueSon('notification'); }
    else if (x.type === 'tard') carte('tard-' + x.n, x, 'viendra plus tard', '', 4000);
  });
  // notifications du navigateur : jamais demandées d'office, seulement si le joueur touche l'interrupteur
  const notifPossible = () => 'Notification' in window && window.isSecureContext;
  const notifOn = () => { try { return notifPossible() && Notification.permission === 'granted' && localStorage.getItem('amNotif') === '1'; } catch (e) { return false; } };
  pan.addEventListener('change', async e => {
    if (!e.target.closest('.am-notif')) return; let oui = e.target.checked;
    if (oui && Notification.permission !== 'granted') oui = await Notification.requestPermission() === 'granted';
    try { localStorage.setItem('amNotif', oui ? '1' : '0'); } catch (x) { /* navigation privée */ } $('amNotif')._h = ''; peint();
  });
  async function alerte(titre, corps) {
    if (!document.hidden || !notifOn()) return; const o = { body: corps || '', icon: '/icons/crash-icon-192.png', tag: titre };
    try { const sw = navigator.serviceWorker && await navigator.serviceWorker.getRegistration(); if (sw) return sw.showNotification(titre, o); const n = new Notification(titre, o); n.onclick = () => { window.focus(); n.close(); }; } catch (e) { /* refusé par le navigateur */ }
  }

  /* ---------- 5. accueil ---------- */
  function accueil() {
    const on = enLigne(), libres = V.amis.filter(a => a.r).slice(0, 2), att = V.recues.length + V.invits.length;
    const etroit = innerWidth >= 1000 || innerHeight <= 720; // ordinateur ou petit téléphone : Amis et Boutique côte à côte, une dizaine de lettres seulement
    const quoi = V.recues.length ? `<b>${esc(V.recues[0].n)}</b> veut être ton ami` : on.length === 1 && !libres.length && !V.invits.length ? `<b>${esc(on[0].n)}</b> · ${etat(on[0]).replace(/^./, c => c.toLowerCase())}` : on.length ? `<b>${pl(on.length, 'ami')}</b> en ligne` : V.amis.length ? (etroit ? 'Hors ligne' : 'Personne en ligne pour le moment') : etroit ? 'Invite-les' : 'Ajoute-les pour jouer ensemble';
    const visages = (V.recues.length ? V.recues : on.length ? on : V.amis).slice(0, 3);
    setH($('amisAccueil'), `<button class="am-porte" data-a="ouvre" data-son="">${visages.length ? `<span class="am-tas">${visages.map(a => face(a, 38)).join('')}</span>` : `<span class="am-rond">${ic('amis')}</span>`}<span class="am-txt"><strong>Amis</strong><small>${quoi}</small></span>${att ? `<em class="am-badge">${att}</em>` : ''}${ic('suite')}</button>` +
      V.invits.slice(0, 1).map(i => `<div class="am-li am-invit">${face(i)}<div class="am-txt"><b>${nm(i.n)}</b><small>t'invite dans sa partie</small></div><button class="am-b plein" data-a="invit" data-id="${i.id}">Rejoindre</button></div>`).join('') +
      libres.filter(a => !V.invits.some(i => i.n === a.n)).map(a => `<div class="am-li am-invit">${face(a)}<div class="am-txt"><b>${nm(a.n)}</b><small>${etat(a)}</small></div><button class="am-b plein" data-a="rejoint" data-n="${esc(a.n)}">Rejoindre</button></div>`).join(''));
  }

  /* ---------- 6. salon d'attente, lien et QR code ---------- */
  let qrCode = ''; const qr = () => { if (qrCode !== S.code) { qrCode = S.code; vueQr = QR.svg(adresse()); } return vueQr; };
  function salon() {
    if (!enRoom()) return; const L = invitables().sort((a, b) => ORDRE[a.e] - ORDRE[b.e]);
    setH($('salonInviter'), `<h4 class="sh-h">Invite tes amis</h4><div class="am-salle"><button class="am-qr" data-a="qr" aria-label="Agrandir le QR code">${qr()}</button><div><p>Fais scanner ce code avec l'appareil photo, ou envoie le lien.</p><div class="am-deux"><button class="am-b" data-a="partage">${ic('partage')} Partager</button><button class="am-b" data-a="copie">${ic('lien')} Copier</button></div></div></div>
      ${L.length ? `<ul class="am-rang">${L.map(a => `<li><button data-a="invite" data-n="${esc(a.n)}" ${a.i === 'envoyee' ? 'disabled' : ''}>${face(a, 48)}<b>${esc(a.n)}</b><small>${a.i === 'envoyee' ? 'Invité' : a.i === 'tard' ? 'Plus tard' : 'Inviter'}</small></button></li>`).join('')}</ul>${L.filter(a => a.i !== 'envoyee').length > 1 ? '<button class="cz-btn cz-btn--ghost cz-btn--block" data-a="tous">Inviter tous les amis en ligne</button>' : ''}` : `<button class="am-lien" data-a="ouvre" data-son="">${V.amis.length ? 'Aucun ami en ligne pour le moment' : 'Ajouter des amis'} ${ic('suite')}</button>`}`);
  }
  for (const id of ['amisAccueil', 'salonInviter']) $(id).addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b) fait(b.dataset.a, b); });
  function valide(b, t) { if (!b) return czToast(t, 'ok'); const h = b.innerHTML; if (b.dataset.t) return; b.dataset.t = 1; b.innerHTML = `${ic('oui')} ${t}`; setTimeout(() => { b.innerHTML = h; delete b.dataset.t; }, 1600); }
  async function copie(b) {
    try { await navigator.clipboard.writeText(adresse()); }
    catch (e) { const t = E('', '', 'textarea'); t.value = adresse(); t.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(t); t.select(); try { document.execCommand('copy'); } catch (x) { /* rien */ } t.remove(); }
    valide(b, 'Lien copié');
  }
  async function partage(b) {
    if (navigator.share) try { return await navigator.share({ title: 'Crash P2P Arena', text: 'Rejoins ma partie !', url: adresse() }); } catch (e) { if (e.name === 'AbortError') return; }
    copie(b);
  }
  function grandQr() {
    const v = E('am-voile am-grand', `<div role="dialog" aria-modal="true" aria-label="QR code de la partie"><div class="am-qr">${qr()}</div><p>Ouvre l'appareil photo de ton téléphone et vise ce code.</p><b>${esc(S.code)}</b><small>Touche l'écran pour fermer</small></div>`);
    document.body.appendChild(v); requestAnimationFrame(() => requestAnimationFrame(() => v.classList.add('on'))); v.addEventListener('click', () => { v.classList.remove('on'); setTimeout(() => v.remove(), 320); });
  }
  document.addEventListener('keydown', e => { if (e.key !== 'Escape') return; const g = document.querySelector('.am-grand'); if (g) g.click(); else if (feuilleEl) fermeFeuille(); else if (ouvert) ferme(); });

  /* ---------- mise à jour ---------- */
  const bouton = $('amisBtn'); bouton.innerHTML = `${ic('amis')}<b class="hidden"></b>`; bouton.addEventListener('click', () => (ouvert ? ferme() : ouvre()));
  function tout() {
    const n = V.recues.length + V.invits.length, b = bouton.querySelector('b'); b.textContent = n; b.classList.toggle('hidden', !n);
    pile.querySelectorAll('.am-carte[data-cle^="inv-"]').forEach(c => { if (!V.invits.some(i => 'inv-' + i.n === c.dataset.cle)) c.enleve(); }); // room fermée : la carte s'en va
    pile.querySelectorAll('.am-carte[data-cle^="dem-"]').forEach(c => { if (!V.recues.some(a => 'dem-' + a.n === c.dataset.cle)) c.enleve(); });
    accueil(); salon(); peint();
  }
  socket.on('am-etat', v => { V = v; tout(); });
  socket.on('auth-ok', () => { socket.emit('am-get'); socket.emit('am-vue', { vue: S.view }); });
  Bus.sur('vue', id => socket.emit('am-vue', { vue: id }));
  let codeVu = null; Bus.sur('room', () => { const c = S.code + S.phase; if (c !== codeVu) { codeVu = c; salon(); peint(); } });
  setInterval(() => { if (ouvert) peint(); }, 30000); // « hors ligne depuis 5 min » reste juste
  return { ouvre, ferme, vue: () => V, icone: ic };
})();
