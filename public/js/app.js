'use strict';
/* ---------- Actions (appelées par les onclick du HTML) ---------- */
const TOKENS_PER_EUR = 100, STAKE_MIN = 0.1, STAKE_MAX = 1e9, STAKE_RANGE = 'minimum 0,10 €'; // mêmes valeurs que le serveur (c'est lui qui a le dernier mot)
const eur = n => (Math.round(n * 100) / 100).toFixed(2).replace('.', ',') + ' €';
function stakeValue() {
  const n = Math.round(parseFloat(String($('stakeInput').value).replace(',', '.')) * 100) / 100;
  return Number.isFinite(n) && n >= STAKE_MIN && n <= STAKE_MAX ? n : null;
}
function onStakeInput() {
  const v = stakeValue();
  $('stakeInput').style.setProperty('--n', Math.max(1, $('stakeInput').value.length)); // la largeur du champ suit le nombre écrit
  $('stakeInfo').textContent = v === null ? `Mise ${STAKE_RANGE}` : `${Math.round(v * TOKENS_PER_EUR).toLocaleString('fr-FR')} jetons`;
  document.querySelectorAll('.sh-stake-chips [data-v]').forEach(b => b.classList.toggle('on', +b.dataset.v === v)); // affichage : jeton choisi en surbrillance
}
function setStake(v) { $('stakeInput').value = v; onStakeInput(); }
function setDuration(v) { $('duration').value = v; document.querySelectorAll('.sh-dur [data-v]').forEach(b => b.classList.toggle('on', +b.dataset.v === v)); }
/* Messages à l'écran (remplacent alert(), bloquant et peu lisible sur téléphone / appli installée) — utilise les toasts de moi.js */
function czToast(msg, cls, ms) {
  if (typeof xpToast !== 'function') return alert(msg); // garde-fou si moi.js n'est pas chargé
  xpToast(`<span>${esc(msg)}</span>`, 'sh-tap ' + (cls || 'err'), ms || 4000);
}
document.addEventListener('click', e => { const t = e.target.closest && e.target.closest('.tst.sh-tap'); if (t) t.remove(); }); // toucher un message le ferme
function copyRoomCode() { const c = S.code; if (!c) return; try { navigator.clipboard.writeText(c); const E = document.querySelectorAll('#roomChipCode, .codePartie'); E.forEach(x => { x.textContent = 'copié'; }); setTimeout(() => E.forEach(x => { x.textContent = S.code || c; }), 1200); } catch (e) {} }
function leaveRoom() { socket.emit('leave-room'); }
socket.on('left-room', () => location.reload());
function createRoom() {
  if (!S.myName) return czToast('Connecte-toi d\'abord !');
  if ($('acFeuille').dataset.genre === 'publique') { Snd.unlock(); return socket.emit('jouer-public', { code: 'neuve', duree: $('duration').value }); }
  const stake = stakeValue(); if (stake === null) return czToast(`Mise invalide : ${STAKE_RANGE}.`);
  Snd.unlock();
  socket.emit('create-room', { duration: $('duration').value, stake, spicy: 0 }); // le mode Épicé se crée depuis l'Espace privé (epice.js)
}
function joinRoom() {
  const roomCode = $('roomCodeInput').value.trim().toUpperCase();
  if (!roomCode) return czToast('Entre le code de la partie.');
  const stake = stakeValue(); if (stake === null) return czToast(`Mise invalide : ${STAKE_RANGE}.`);
  Snd.unlock(); socket.emit('join-room', { roomCode, stake });
}
onStakeInput();
const launchGame = () => socket.emit('launch-game-lobby', { roomCode: S.code, gameName: 'Hub' });
function switchGame(name) {
  startAudio(); // dans un clic : le navigateur autorise le son
  show('game-hub', false);
  socket.emit('join-game-table', { roomCode: S.code });
  if (Jeux.ouvre(name)) return Bus.dit('vue', S.view); // jeu du dossier js/jeux/
  S.view = name === 'Icefield' ? 'ice' : name === 'Just mixed' ? 'jm' : name === 'Chicken Road' ? 'cr'
         : name === 'Arrows X' ? 'ar' : name === 'Roulette' ? 'rl' : name === 'Blackjack' ? 'bj' : name === 'Mines' ? 'mn' : name === 'Plinko' ? 'pk' : name === 'Dés' ? 'dc' : name === 'Hi-Lo' ? 'hl' : name === 'Pile ou Face' ? 'cf' : name === 'Machine à sous' ? 'sl' : name === 'Supernova' ? 'ph' : 'crash';
  if (S.view === 'ice') { show('icefield-screen'); updateIce(); }
  else if (S.view === 'jm') { show('jm-screen'); if (!S.jmCups) buildJm(); }
  else if (S.view === 'cr') { show('cr-screen'); crInit(); }
  else if (S.view === 'ar') { show('ar-screen'); arInit(); }
  else if (S.view === 'rl') { show('rl-screen'); rlInit(); }
  else if (S.view === 'bj') { show('bj-screen'); bjInit(); }
  else if (S.view === 'mn') { show('mn-screen'); mnInit(); }
  else if (S.view === 'pk') { show('pk-screen'); pkInit(); }
  else if (S.view === 'dc') { show('dc-screen'); dcInit(); }
  else if (S.view === 'hl') { show('hl-screen'); hlInit(); }
  else if (S.view === 'cf') { show('cf-screen'); cfInit(); }
  else if (S.view === 'sl') { show('sl-screen'); slInit(); }
  else if (S.view === 'ph') { show('ph-screen'); phInit(); }
  else { show('game-screen'); socket.emit('crash-join', { roomCode: S.code }); startCrashUI(); }
  Bus.dit('vue', S.view);
}
function returnToHub() {
  if (typeof slLeave === "function") try { slLeave(); } catch (e) {}
  if (S.view === 'ph') phLeave();
  if (S.view === 'crash') { socket.emit('crash-leave', { roomCode: S.code }); stopCrashUI(); } // le jeu Crash s'arrête chez toi ET sur le serveur si tu es seul
  S.view = 'hub'; Jeux.ferme();
  show('game-screen', false); show('icefield-screen', false); show('jm-screen', false); show('cr-screen', false); crStop();
  show('ar-screen', false); show('rl-screen', false); show('bj-screen', false); show('mn-screen', false); show('pk-screen', false); show('dc-screen', false); show('hl-screen', false); show('cf-screen', false); show('sl-screen', false); show('ph-screen', false); // Arrows/Roulette/Blackjack : aucun timer client, rien à arrêter
  show('game-hub'); Bus.dit('vue', 'hub');
}
/* ---------- Rendu de l'interface ---------- */
const setH = (el, html) => { if (el && el._h !== html) { el._h = html; el.innerHTML = html; } }; // n'écrit dans le DOM que si ça a changé
function renderPlayers(room) {
  const me = room.players.find(p => p.id === socket.id); S.me = me;
  if (me) {
    S.balance = me.balance; S.slots = me.slots;
    if (window.soldeVers) soldeVers(me.balance); else document.querySelectorAll('.playerBalance').forEach(e => { if (e.textContent != me.balance) e.textContent = me.balance; });
  }
  if (window.salonPeint && !$('lobby').classList.contains('hidden')) salonPeint(room); // la table du salon d'attente (accueil.js)
  if (S.view === 'crash') Crash.joueurs(room, me); // liste des mises et bilan personnel : crash.js
  if (room.status === 'waiting' && me) { show('adminControls', me.isAdmin); show('playerWaitingGame', !me.isAdmin); }
}

// La phase de jeu vient du serveur : un joueur qui arrive en cours de manche est synchronisé
function sync(room) {
  if (['betting', 'playing', 'crashed'].includes(room.status) && S.phase !== 'ended') S.phase = room.status;
  if (room.currentHash) $('currentHashDisplay').textContent = room.currentHash;
  if (!S.tic && room.timeRemaining >= 0) chrono(room.timeRemaining); // tant que personne n'a ouvert de jeu, le temps ne descend pas : on montre la durée choisie au lieu de « --:-- »
  renderPlayers(room); renderRank(room); if (S.view === 'crash') renderButtons(); if (room.history) renderHistory(room.history);
  const me = room.players.find(p => p.id === socket.id);
  S.iceState = me ? me.iceState : null;
  updateIce();
  S.crState = me ? me.cr : null;
  S.vip = new Set(room.players.filter(p => p.vip).map(p => p.name));
  S.mnState = me ? me.mn : null; if (S.view === 'mn') mnPaint();
  crSync();
  S.arState = me ? me.ar : null;
  arSync();
  S.rlBets = me && me.rl ? me.rl.bets : [];
  if (S.view === 'rl') rlRenderChips(); // pas à pas : sur les autres écrans, rien ne touche le tapis (les écouteurs restent intacts)
  S.meBj = me ? me.bj : null;
  bjSync(me ? me.bj : null);
  document.documentElement.classList.toggle('publique', !!room.publique);
  renderStopBar(room);
  Jeux.sync(room);
  // Après un rechargement de page en pleine partie : on revient directement au jeu concerné (sinon la mise reste bloquée sans qu'on le sache)
  if (!S.resumeChecked && me && S.view === 'hub') {
    S.resumeChecked = true;
    const g = me.slots.some(x => (x.bet > 0 && !x.cashed) || x.next > 0) ? 'Crash Out' : me.mn && me.mn.active ? 'Mines' : me.cr && me.cr.active ? 'Chicken Road' : me.hl && me.hl.active ? 'Hi-Lo'
      : me.iceState && me.iceState.active ? 'Icefield' : me.jm && me.jm.active ? 'Just mixed' : me.ar && me.ar.active ? 'Arrows X' : me.bj && ['player', 'insurance'].includes(me.bj.phase) ? 'Blackjack'
      : me.rl && me.rl.bets && me.rl.bets.length ? 'Roulette' : (CATALOGUE.find(j => { const x = me.x && me.x[j.id]; return x && (x.reprise || (j.id === 'bt' && x.j) || ((j.id === 'rd' || j.id === 'ch') && x.t > 0) || (j.id === 'gr' && x.n > 0)); }) || {}).nom || null; // x.<id>.reprise = ce jeu veut être rouvert ; sinon : une main, des paris ou des tickets en cours
    if (g) { S.repris = true; switchGame(g); czToast('Partie en cours reprise : ' + ((Jeux.parNom(g) || {}).titre || g), 'ok'); }
  }
}

// Classement commun : trié sur le % de gain vs argent de départ (fortune = solde + mises en jeu, pour qu'il ne saute pas à chaque mise)
function renderRank(room) {
  const eq = p => p.balance + (p.enJeu || 0); // fortune = solde + tout ce qui est misé (calculé par le serveur)
  const pct = p => { const st = p.initialBalance || 1000; return (eq(p) - st) / st * 100; };
  const fmtPct = v => { const a = Math.abs(v); if (a < .05) return '0 %'; const t = a >= 100000 ? new Intl.NumberFormat('fr-FR', { notation: 'compact', maximumFractionDigits: 1 }).format(v) : v.toLocaleString('fr-FR', { maximumFractionDigits: a >= 100 ? 0 : 1 }); return (v >= 0 ? '+' : '') + t + ' %'; };
  const rows = [...room.players].sort((a, b) => pct(b) - pct(a));
  const mine = rows.findIndex(p => p.id === socket.id);
  const jeu = p => { const v = p.x && p.x.hub && p.x.hub.v; return p.connected === false ? 'Absent' : v && typeof Hub !== 'undefined' ? Hub.nom(v) : ''; };
  const html = rows.map((p, i) => {
    const pr = eq(p) - (p.initialBalance || 1000), j = jeu(p); // data-n : les réactions s'en servent pour savoir à qui on envoie
    return `<div class="rank-row${p.id === socket.id ? ' me' : ''}${p.connected === false ? ' off' : ''}" data-n="${esc(p.name)}"><b class="rk-p p${i + 1}">${i + 1}</b><span class="rk-a">${avHTML(p.name, p.cos, 30)}</span><span class="rk-n"><b>${nm(p.name)}</b>${j ? `<small>${esc(j)}</small>` : ''}</span><span class="rk-v"><b>${fmtN(eq(p))}</b><small class="${pr > 0 ? 'text-green' : pr < 0 ? 'text-red' : ''}" title="${pr >= 0 ? '+' : ''}${fmtN(pr)} jetons">${fmtPct(pct(p))}</small></span></div>`;
  }).join('');
  document.querySelectorAll('.rankList').forEach(e => setH(e, html));
  document.querySelectorAll('.rankMe').forEach(e => e.textContent = mine >= 0 && rows.length > 1 ? `Tu es ${mine ? mine + 1 + 'e' : '1er'} sur ${rows.length}` : '');
}
function enterLobby(room) {
  S.code = room.code; sideVis();
  show('auth-screen', false); show('lobby');
  $('displayCode').textContent = room.code; document.querySelectorAll('#roomChipCode, .codePartie').forEach(x => { x.textContent = room.code; }); $('roomChip').style.display = 'flex'; $('admGear').style.display = (S.isAdmin || S.admCodeMode) ? 'block' : 'none';
  sync(room);
}

/* ---------- Événements serveur ---------- */
socket.on('room-created', d => enterLobby(d.room));
socket.on('joined-success', enterLobby);
socket.on('update-room', sync);
socket.on('error-message', m => {
  czToast(m);
  if (S.jmPhase === 'starting') S.jmPhase = 'idle';
  // Aucun jeu ne doit rester bloqué si le serveur refuse une action : on libère les verrous et on resynchronise.
  S.arBusy = false; S.rlBusy = false; S.bjBusy = false;
  if (S.crWait) { S.crWait = false; crSync(); }
  if (S.view === 'ar') arControls();
  if (S.view === 'rl') rlRenderChips();
  if (S.view === 'bj') bjPaint(S.meBj || null);
});

socket.on('navigate-to-game', d => { show('lobby', false); show('game-hub'); if (d && d.room) renderStopBar(d.room); });

const chrono = t => { const m = Math.floor(t / 60), s = t % 60; document.querySelectorAll('.sessionTimerDisplay').forEach(e => e.textContent = `${m}:${s < 10 ? '0' : ''}${s}`); };
socket.on('timer-update', d => { S.tic = true; chrono(d.timeRemaining); });

// Les événements du Crash (manche, multiplicateur, encaissement) sont dans crash.js
socket.on('game-session-ended', d => {
  const vivant = !!S.code && S.phase !== 'ended'; // vrai si on vivait la partie (faux après une actualisation : résultats directs, sans cérémonie)
  S.phase = 'ended'; S.code = S.code || d.code || null; S.fin = d; Snd.stopMusic(); document.documentElement.classList.toggle('publique', !!d.publique); if (d.publique) $('rematchBtn').querySelector('small').textContent = 'Une autre table publique, tout de suite';
  Fin.partie(d, vivant); // podium par-dessus les résultats (final.js)
  finResultats(d);
  sideVis(); S.endData = d.charts || null; S.endSel = null; endCharts();
  $('rematchBtn').disabled = false; $('rematchBtn').innerHTML = REJOUER; $('rematchInfo').textContent = '';
  show('gameOverModal');
});
const REJOUER = '<span><b>Continuer</b><small>Nouvelle partie avec les mêmes joueurs</small></span>';
// écran de résultats : vainqueur, pot, classement, dettes
function finResultats(d) {
  const lb = d.leaderboard, seul = lb.length < 2, g = lb[0], moi = lb.findIndex(p => p.name === S.myName), m = lb[moi], signeE = n => (n > 0 ? '+' : '') + eur(n), pct = p => fmtPctG(p.performance * 100), cl = n => n >= 0 ? 'text-green' : 'text-red';
  const egal = !seul && lb.every(p => p.netCents === g.netCents && p.finalBalance === g.finalBalance);
  $('endTitre').innerHTML = seul ? 'Partie terminée' : egal ? 'Égalité parfaite' : g === m ? 'Tu remportes la partie' : `${nm(g.name)} remporte la partie`;
  $('endMoi').innerHTML = m ? `${seul ? '' : '<small>Ton résultat</small>'}<b class="${cl(seul ? m.performance : m.net)}">${seul ? pct(m) : signeE(m.net)}</b><span>${seul ? `Tu finis avec ${fmtN(m.finalBalance)} jetons` : `${moi + 1}<sup>${moi ? 'e' : 'er'}</sup> sur ${lb.length}, ${pct(m)}`}</span>` : '';
  // pot : ce que chacun récupère
  $('finalPot').textContent = eur(d.pot); const tot = lb.reduce((a, p) => a + p.payout, 0) || 1;
  $('finalPart').innerHTML = `<div class="fi-barre">${lb.filter(p => p.payout > 0).map(p => `<i style="flex:${p.payout / tot};background:${Fin.teinte(d, p.name)}" title="${esc(p.name)} : ${eur(p.payout)}"></i>`).join('')}</div><div class="fi-leg">${lb.map(p => `<span><i style="background:${Fin.teinte(d, p.name)}"></i>${esc(p.name)} <b>${eur(p.payout)}</b></span>`).join('')}</div>`;
  const mx = Math.max(.01, ...lb.map(p => Math.abs(p.performance)));
  $('finalLeaderboardList').innerHTML = lb.map((p, i) => {
    const gl = p.finalBalance - p.initialBalance, st = p.stats || {}, tr = ['or', 'argent', 'bronze'][i];
    return `<div class="sh-end-row${i === 0 ? ' first' : ''}${p === m ? ' moi' : ''}"><span class="fi-rg">${tr ? `<img src="/img/final/${tr}.webp" alt="${i + 1}">` : i + 1}</span>${Fin.avatar(d, p.name, 44)}
      <span class="fi-q"><b>${nm(p.name)}</b><small>Mise ${eur(p.stake)}, reçoit <strong>${eur(p.payout)}</strong></small></span>
      <span class="fi-g"><b class="${cl(p.net)}">${signeE(p.net)}</b><small class="${cl(p.performance)}">${pct(p)}</small></span>
      <span class="fi-perf"><i class="${p.performance >= 0 ? 'p' : 'm'}" style="width:${Math.max(1, Math.abs(p.performance) / mx * 50)}%"></i></span>
      <span class="fi-d">${gl >= 0 ? 'A gagné' : 'A perdu'} ${fmtN(Math.abs(gl))} jetons (finit à ${fmtN(p.finalBalance)}). ${st.gamesPlayed || 0} partie${st.gamesPlayed > 1 ? 's' : ''}, ${st.wins || 0} gagnée${st.wins > 1 ? 's' : ''}.</span></div>`;
  }).join('');
  $('finalTransfers').innerHTML = d.transfers.length
    ? d.transfers.map(t => `<div class="fi-tr">${Fin.avatar(d, t.from, 34)}<span><b>${esc(t.from)}</b><small>doit à ${esc(t.to)}</small></span><strong>${eur(t.amount)}</strong>${Fin.IC.fleche}${Fin.avatar(d, t.to, 34)}</div>`).join('')
    : `<p class="fi-rien">${seul ? 'Tu jouais seul : rien à régler.' : 'Personne ne doit rien à personne.'}</p>`;
}
function endCharts() {
  const box = $('finalCharts'); if (!box) return; const d = S.endData;
  if (!d || !d.players.length) { box.innerHTML = ''; return; }
  const pls = d.players, sel = S.endSel ? pls.find(p => p.name === S.endSel) : null;
  let h = '<h4 class="sh-h">Évolution des fortunes</h4>';
  if (!sel) {
    h += chSvg(pls.map((p, i) => ({ name: p.name, color: Fin.teinte(S.fin, p.name), pts: chSeries(p, d.t) })), false);
    h += '<div class="ch-sub" style="margin-top:6px">Touche un joueur pour voir son graphique et ses paris</div>';
    h += pls.map((p, i) => ({ p, i, pc: pctOf(p.eq, p.initial) })).sort((a, b) => b.pc - a.pc).map(({ p, i, pc }) =>
      `<div class="ch-pl" data-n="${esc(p.name)}"><i style="background:${Fin.teinte(S.fin, p.name)};box-shadow:0 0 8px ${Fin.teinte(S.fin, p.name)}"></i><span class="n">${nm(p.name)}</span><span class="v"><span class="${pc >= 0 ? 'text-green' : 'text-red'}">${fmtPctG(pc)}</span><small>${p.eq - p.initial >= 0 ? '+' : '−'}${fmtN(Math.abs(p.eq - p.initial))} jetons · ${fmtN(p.eq)} jetons</small></span></div>`).join('');
  } else {
    const i = pls.indexOf(sel), pc = pctOf(sel.eq, sel.initial), ser = chSeries(sel, d.t), ys = ser.map(q => q[1]), best = Math.max(...ys), worst = Math.min(...ys), gl = sel.eq - sel.initial;
    h += `<button class="ch-back" style="width:auto;margin:0 0 8px;padding:4px 12px;font-size:12px;border-radius:999px;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.14);color:#f0dcae;cursor:pointer" data-back="1">← Tous les joueurs</button> <b>${nm(sel.name)}</b>`;
    h += chSvg([{ name: sel.name, color: Fin.teinte(S.fin, sel.name), pts: ser }], true);
    h += `<div class="ch-tiles"><div class="ch-tile"><b>${fmtN(sel.eq)} jetons</b><span>Final</span></div><div class="ch-tile"><b class="${gl >= 0 ? 'text-green' : 'text-red'}">${gl >= 0 ? '+' : '−'}${fmtN(Math.abs(gl))} jetons</b><span>${gl >= 0 ? 'Gagné' : 'Perdu'}</span></div><div class="ch-tile"><b class="${pc >= 0 ? 'text-green' : 'text-red'}">${fmtPctG(pc)}</b><span>Évolution</span></div><div class="ch-tile"><b class="text-green">${fmtPctG(best)}</b><span>Pic</span></div><div class="ch-tile"><b class="text-red">${fmtPctG(worst)}</b><span>Plus bas</span></div><div class="ch-tile"><b>${(sel.stats && sel.stats.wins) || 0}/${(sel.stats && sel.stats.gamesPlayed) || 0}</b><span>Victoires</span></div></div>`;
    h += '<div class="ch-sub">Ses paris (récents en premier)</div><div style="max-height:220px;overflow-y:auto">' + (sel.bets.length ? sel.bets.map(feedRowHtml).join('') : '<div class="feed-empty">Aucun pari</div>') + '</div>';
  }
  box.innerHTML = h;
}
$('finalCharts').addEventListener('click', e => { if (e.target.closest('[data-back]')) { S.endSel = null; endCharts(); return; } const r = e.target.closest('.ch-pl'); if (r) { S.endSel = r.dataset.n; endCharts(); } });
function rematch() { $('rematchBtn').disabled = true; $('rematchBtn').textContent = 'Création de la nouvelle partie…'; socket.emit('rematch', { roomCode: S.code }); }
socket.on('rematch-go', () => location.reload()); // au rechargement, le compte est remis dans la nouvelle room (salon d'attente)
socket.on('rematch-info', d => {
  const el = $('rematchInfo'); if (!el) return;
  el.innerHTML = d && d.code ? `Déjà partis sur la nouvelle partie : ${d.names.map(nm).join(', ')}.<br>Choisis « Continuer » pour les rejoindre (code <b>${esc(d.code)}</b>).` : '';
});
socket.on('error-message', () => { const b = $('rematchBtn'); if (b && b.disabled && S.phase === 'ended') { b.disabled = false; b.innerHTML = REJOUER; } });

// Connexion / reprise : le jeton de session est gardé dans le navigateur. À chaque (re)connexion on le renvoie au serveur,
// qui nous remet dans notre room (même après un rafraîchissement ou une coupure réseau).
const TOKEN_KEY = 'authToken';
const getTok = () => { try { return localStorage.getItem(TOKEN_KEY); } catch (e) { return null; } };
const setTok = t => { try { t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY); } catch (e) {} };
function authSubmit(mode) {
  const username = $('authUser').value.trim(), password = $('authPass').value;
  if (!username || !password) return czToast('Entre ton pseudo et ton mot de passe !');
  socket.emit(mode === 'register' ? 'auth-register' : 'auth-login', { username, password });
}
function logout() { socket.emit('auth-logout'); setTok(null); location.reload(); }
socket.on('auth-ok', d => {
  document.querySelectorAll('#toasts .tst.err').forEach(t => t.remove()); // « mot de passe trop court » n'a plus lieu d'être une fois entré
  S.myName = d.name; setTok(d.token);
  S.admCodeMode = !!d.adminCode; $('whoami').innerHTML = nm(d.name); $('authPass').value = ''; if (S.isAdmin) $('whoami').innerHTML = nm(d.name);
  if (!S.code) { show('loginCard', false); show('roomCards'); }
  sideVis();
});
socket.on('auth-error', m => czToast(/incorrect/.test(m) && $('loginCard').dataset.mode === 'login' && !$('loginCard').classList.contains('hidden') ? m + ' Première visite ? Touche « Créer un compte ».' : m));
socket.on('auth-invalid', () => { setTok(null); if (S.code) { czToast('Session expirée : reconnecte-toi.'); setTimeout(() => location.reload(), 2200); } });
socket.on('resumed', d => {
  enterLobby(d.room);
  const repris = S.repris; S.repris = false; // une mise était en cours : sync() vient de rouvrir son jeu, on y reste
  if (d.started) { show('lobby', false); if (repris) return; if (S.view !== 'hub') returnToHub(); else show('game-hub'); }
});
socket.on('no-room', () => { if (S.code && S.phase !== 'ended') { czToast('Cette partie n\'existe plus : elle est terminée, ou le serveur a redémarré.'); setTimeout(() => location.reload(), 2600); } });
const reprendre = () => {
  const go = () => { const t = getTok(); if (t) socket.emit('auth-token', { token: t }); S.wasConnected = true; };
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', go, { once: true }) : go(); // on attend que tous les scripts soient prêts à recevoir la réponse
};
socket.on('connect', reprendre);
if (socket.connected) reprendre(); // réseau lent : la liaison s'est ouverte avant le chargement de ce fichier

