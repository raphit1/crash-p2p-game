'use strict';
/* =====================================================================
   ACCUEIL.JS — connexion, accueil et salon d'attente (affichage seulement)
   1. html[data-ecran] : connexion · accueil · salon · menu · jeu (le CSS s'en sert)
   2. connexion : un seul bouton principal, « Créer un compte » change son rôle
   3. accueil : feuille « Créer / Rejoindre »
   4. salon d'attente : la table, les fauteuils, le pot qui grossit
   Les actions (createRoom, joinRoom, authSubmit…) restent dans app.js.
   ===================================================================== */
(() => {
  const root = document.documentElement;
  /* ---------- 1. quel écran ? ---------- */
  const ecran = () => {
    const vu = id => !$(id).classList.contains('hidden');
    const e = vu('auth-screen') ? (vu('loginCard') ? 'connexion' : 'accueil') : vu('lobby') ? 'salon' : vu('game-hub') ? 'menu' : 'jeu';
    if (root.dataset.ecran === e) return; root.dataset.ecran = e; if (e !== 'accueil') ferme(); scrollTo(0, 0);
  };
  const ob = new MutationObserver(ecran); ['auth-screen', 'loginCard', 'lobby', 'game-hub'].forEach(id => ob.observe($(id), { attributes: true, attributeFilter: ['class'] }));

  /* ---------- 2. connexion ---------- */
  const carte = $('loginCard'), oeil = $('acOeil');
  const mode = m => { carte.dataset.mode = m; const c = m === 'register'; $('acTitre').textContent = c ? 'Prends ta place' : 'Entre au salon'; $('acEntrer').textContent = c ? 'Créer mon compte' : 'Entrer'; $('acQuestion').textContent = c ? 'Déjà un compte ?' : 'Première visite ?'; $('acMode').textContent = c ? 'Se connecter' : 'Créer un compte'; $('authPass').autocomplete = c ? 'new-password' : 'current-password'; $('authPass').placeholder = c ? '6 caractères minimum' : ''; };
  window.modeConnexion = mode;
  $('acMode').onclick = () => { mode(carte.dataset.mode === 'login' ? 'register' : 'login'); $('authUser').focus(); };
  const oeille = v => { $('authPass').type = v ? 'text' : 'password'; oeil.innerHTML = Kit.icone(v ? 'oeil-barre' : 'oeil', 22); oeil.setAttribute('aria-pressed', v); };
  oeil.onclick = () => oeille($('authPass').type === 'password'); oeille(false);
  // déjà connu sur cet appareil : on attend la réponse du serveur sans montrer la connexion une demi-seconde
  if (getTok()) { root.classList.add('ac-attente'); const fin = () => root.classList.remove('ac-attente'); ['auth-ok', 'auth-invalid', 'auth-error'].forEach(e => socket.on(e, fin)); setTimeout(fin, 6000); }

  /* ---------- 3. accueil ---------- */
  const f = $('acFeuille'), grand = matchMedia('(min-width: 1000px)');
  const choisit = m => { f.dataset.mode = m; $('acFTitre').textContent = m === 'creer' ? 'Nouvelle partie' : 'Rejoindre une partie'; f.querySelectorAll('.ac-onglets button').forEach(b => { b.classList.toggle('on', b.dataset.ac === m); b.setAttribute('aria-pressed', b.dataset.ac === m); }); };
  function ouvre(m) { choisit(m); f.classList.add('on'); document.body.classList.toggle('ac-ouvert', !grand.matches); if (m === 'rejoindre') setTimeout(() => $('roomCodeInput').focus({ preventScroll: true }), grand.matches ? 0 : 380); }
  function ferme() { f.classList.remove('on'); document.body.classList.remove('ac-ouvert'); }
  $('roomCards').addEventListener('click', e => { const b = e.target.closest('[data-ac]'); if (!b) return; b.dataset.ac === 'ferme' ? ferme() : ouvre(b.dataset.ac); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && f.classList.contains('on')) ferme(); });
  f.querySelector('.ac-fermer').innerHTML = Kit.icone('fermer', 22);
  // la feuille se tire vers le bas pour se fermer
  const cr = f.querySelector('.ac-carte'); let y0 = null, dy = 0;
  cr.addEventListener('touchstart', e => { y0 = !grand.matches && !e.target.closest('button,input,label') && cr.scrollTop <= 0 ? e.touches[0].clientY : null; dy = 0; }, { passive: true });
  cr.addEventListener('touchmove', e => { if (y0 === null) return; dy = Math.max(0, e.touches[0].clientY - y0); cr.style.transition = 'none'; cr.style.transform = `translateY(${dy}px)`; }, { passive: true });
  const lache = () => { if (y0 === null) return; y0 = null; cr.style.transition = cr.style.transform = ''; if (dy > 90) ferme(); }; cr.addEventListener('touchend', lache); cr.addEventListener('touchcancel', lache);
  // jetons de mise : de vraies photos
  $('acJetons').innerHTML = [[5, 500], [10, 1000], [20, 100], [50, 5000]].map(([v, c]) => `<button type="button" class="ac-jeton" data-v="${v}" aria-label="Miser ${v} euros">${Kit.jeton(c, null, { texte: v + ' €' })}</button>`).join('');
  $('acJetons').addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (b) { setStake(+b.dataset.v); Sons.joue('jeton_pose', { v: .7 }); } });
  onStakeInput();
  // le code s'écrit dans quatre cases
  const code = $('roomCodeInput'), cases = [...f.querySelectorAll('.ac-cases i')];
  const lettres = () => { const v = code.value.toUpperCase().replace(/^CRASH-?/, '').replace(/[^A-Z0-9]/g, ''); if (code.value !== v) code.value = v; cases.forEach((c, i) => { c.textContent = v[i] || ''; c.classList.toggle('la', i === Math.min(v.length, 3)); }); };
  code.addEventListener('input', lettres); lettres();
  // qui suis-je
  socket.on('me-data', d => { $('acMoiAv').innerHTML = avHTML(d.name, d.cos, 42); $('acMoiNiv').textContent = 'Niveau ' + d.info.level; });
  socket.on('auth-ok', d => { if (!$('acMoiAv').innerHTML) $('acMoiAv').innerHTML = avHTML(d.name, d.cos || null, 42); });

  f.querySelector('.ac-genre').addEventListener('click', e => { const b = e.target.closest('[data-g]'); if (!b) return; f.dataset.genre = b.dataset.g; f.querySelectorAll('.ac-genre button').forEach(x => x.classList.toggle('on', x === b)); });
  // parties publiques : un bouton pour jouer tout de suite, et les tables où il reste de la place
  const zone = $('acPublic');
  zone.innerHTML = `<button type="button" class="cz-btn cz-btn--gold cz-btn--xl cz-btn--block pb-go" data-t=""><span>Jouer en public<small id="pbDit">Sans code, tout le monde peut entrer</small></span></button><h3 class="pb-titre">Tables ouvertes</h3><div class="pb-tables" id="pbTables"></div>`;
  zone.addEventListener('click', e => { const b = e.target.closest('[data-t]'); if (!b) return; if (!S.myName) return czToast('Connecte-toi d\'abord !'); Snd.unlock(); socket.emit('jouer-public', { code: b.dataset.t }); });
  const demande = () => { if (S.myName && !S.code && !document.hidden && root.dataset.ecran === 'accueil') socket.emit('publiques'); }; setInterval(demande, 5000); socket.on('no-room', () => setTimeout(demande, 200)); socket.on('auth-ok', () => setTimeout(demande, 400));
  socket.on('publiques', d => {
    $('pbDit').textContent = d.j ? `${d.j} joueur${d.j > 1 ? 's' : ''} en ce moment` : 'Sans code, tout le monde peut entrer';
    zone.classList.toggle('vide', !d.t.length); setH($('pbTables'), d.t.map(t => `<button type="button" class="pb-t" data-t="${esc(t.code)}"><span class="pb-av">${t.cos.map(c => avHTML(c.n, c.cos, 28)).join('')}</span><span><b>${t.n} sur ${t.max}</b><small>${Math.ceil(t.reste / 60)} min</small></span></button>`).join(''));
  });

  /* ---------- 4. salon d'attente ---------- */
  // centre de chaque fauteuil dans l'image de la table (en %, donné par le rendu 3D) ; 0 = devant, c'est toi
  const SIEGES = [[50.0, 80.8], [78.8, 69.5], [86.8, 46.1], [73.7, 25.2], [50.0, 16.2], [26.3, 25.2], [13.2, 46.1], [21.2, 69.5]], ORDRE = [4, 2, 6, 3, 5, 1, 7];
  const TAS = [[50, 45, 1], [40.5, 46.5, .97], [59.5, 46, .98], [45.5, 51.5, 1.02], [55.5, 52, 1.02], [50, 38.5, .92], [40, 40, .92], [60, 39.5, .93]]; // places des piles au centre
  const coupure = e => (e >= 50 ? 5000 : e >= 20 ? 100 : e >= 10 ? 1000 : e >= 5 ? 500 : 50); // mêmes jetons que le choix de la mise à l'accueil
  let assis = {}, vus = new Set(), total = 0;
  function place(room) { // chacun garde son fauteuil tant qu'il est là
    const moi = room.players.find(p => p.id === socket.id), noms = new Set(room.players.map(p => p.name)); for (const n in assis) if (!noms.has(n)) delete assis[n];
    if (moi) { for (const n in assis) if (assis[n] === 0 && n !== moi.name) delete assis[n]; assis[moi.name] = 0; }
    room.players.forEach(p => { if (assis[p.name] === undefined) { const l = ORDRE.find(i => !Object.values(assis).includes(i)); if (l !== undefined) assis[p.name] = l; } });
  }
  window.salonPeint = room => {
    place(room); const debout = room.players.filter(p => assis[p.name] === undefined), libres = ORDRE.filter(i => !Object.values(assis).includes(i));
    setH($('playersList'), room.players.filter(p => assis[p.name] !== undefined).map(p => { const i = assis[p.name], [x, y] = SIEGES[i];
      return `<li class="sa-siege${p.connected === false ? ' off' : ''}${i === 0 ? ' moi' : ''}${vus.has(p.name) ? '' : ' neuf'}" data-n="${esc(p.name)}" style="left:${x}%;top:${y}%"><span class="sa-av">${avHTML(p.name, p.cos, 54)}${p.isAdmin ? `<i class="sa-hote" title="Hôte de la partie">${Kit.icone('couronne', 15)}</i>` : ''}</span><b>${nm(p.name)}</b><small>${p.connected === false ? 'Absent' : eur(p.stake || 0).replace(',00', '')}</small></li>`; }).join('')
      + libres.map(i => `<li class="sa-libre" style="left:${SIEGES[i][0]}%;top:${SIEGES[i][1]}%"><button type="button" onclick="Amis.ouvre()" aria-label="Fauteuil libre : inviter un ami">${Kit.icone('plus', 20)}</button></li>`).join('')
      + (debout.length ? `<li class="sa-plus">et ${debout.length} autre${debout.length > 1 ? 's' : ''} : ${debout.map(p => esc(p.name)).join(', ')}</li>` : ''));
    // le pot : une pile par joueur, plus haute quand la mise est plus grosse
    const pot = $('saPot'), l = room.players.slice(0, 8), t = room.players.reduce((a, p) => a + (p.stake || 0), 0);
    const cle = l.map(p => p.name + p.stake).join('|'); if (pot.dataset.cle !== cle) {
      pot.dataset.cle = cle; const ordre = l.map((p, i) => [p, TAS[i]]).sort((a, b) => a[1][1] - b[1][1]);
      pot.innerHTML = ordre.map(([p, [x, y, k]]) => `<img src="/img/salon/pile-${coupure(p.stake || 0)}.webp" alt="" class="${vus.has(p.name) ? '' : 'neuf'}" style="left:${x}%;top:${y}%;--k:${k}">`).join('');
      if (l.some(p => !vus.has(p.name))) setTimeout(() => Sons.joue('jetons_pile', { v: .7 }), 420);
    }
    if (t !== total) { Kit.compte($('potTotal'), total, t, 700, { suffixe: ' €' }); total = t; if (t % 1) setTimeout(() => { if (total === t) $('potTotal').textContent = eur(t); }, 760); }
    l.forEach(p => vus.add(p.name));
    const h = room.players.find(p => p.isAdmin); $('saAttente').textContent = h ? `${h.name} va lancer la partie` : 'La partie va commencer';
  };
  $('saCode').onclick = () => { if (!S.code) return; copyRoomCode(); $('saCopie').textContent = 'Copié'; Sons.joue('piece', { v: .4 }); setTimeout(() => { $('saCopie').textContent = 'Toucher pour copier'; }, 1500); };
  ecran();
})();
