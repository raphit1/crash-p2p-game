'use strict';
/* =====================================================================
   DUEL-APPEL.JS — les défis te trouvent partout : une petite carte en haut de l'écran, même en plein jeu.
   Toujours chargé (léger) ; le jeu lui-même (js/jeux/du.js) ne se charge qu'à son ouverture.
   Lit room.players[i].x.du (voir jeux/du.js côté serveur) : { d: son défi ouvert, q: son duel en cours }.
   ===================================================================== */
const DuelAppel = (() => {
  const vus = new Set(), cartes = new Map(); let moiDuel = null, repris = '';
  const st = document.createElement('style'); st.textContent = `
#duAppels{position:fixed;top:calc(10px + var(--cz-safe-t, 0px));left:50%;z-index:10061;width:min(calc(100vw - 20px),400px);transform:translateX(-50%);display:flex;flex-direction:column;gap:8px;pointer-events:none}
.dua{position:relative;overflow:hidden;pointer-events:auto;padding:12px;border-radius:24px;color:#fff;text-align:left;background:linear-gradient(180deg,rgb(38 42 50/.97),rgb(14 15 19/.98));box-shadow:0 24px 50px -12px rgb(0 0 0/.8),inset 0 0 0 1px rgb(255 255 255/.13);animation:duaEntre .6s var(--ressort)}
@keyframes duaEntre{from{transform:translateY(-130%);opacity:0}}
.dua.part{transform:translateY(-130%);opacity:0;transition:transform .35s var(--glisse),opacity .25s}
.dua-h{display:flex;align-items:center;gap:12px}.dua-h .avl{display:none}.dua-h p{flex:1;min-width:0;margin:0;font:450 14px/1.35 var(--cz-font);color:rgb(226 232 242/.8)}.dua-h p b{display:block;font:650 16px/1.25 var(--cz-font);color:#fff;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dua-h img{width:46px;height:46px;object-fit:contain;flex:none}
.dua-b{display:grid;grid-template-columns:1fr 1.5fr;gap:8px;margin-top:11px}.dua-b button{width:auto;min-height:46px;margin:0;padding:0 12px;border:0;border-radius:99px;font:650 15px/1 var(--cz-font);color:#fff;background:rgb(255 255 255/.12);box-shadow:none;cursor:pointer;transition:transform .4s var(--ressort)}.dua-b button:active{transform:scale(.95)}
.dua-b .oui{background:linear-gradient(180deg,#fbfcff,#c9d1de);color:#12151b}.dua-b button:disabled{opacity:.5}.dua-b button:focus-visible{outline:3px solid #fff;outline-offset:2px}
.dua>i{position:absolute;left:0;bottom:0;height:3px;width:100%;background:linear-gradient(90deg,#ff8a3c,#5aa2ff);transform-origin:left;animation:duaTemps linear forwards}@keyframes duaTemps{to{transform:scaleX(0)}}
@media (prefers-reduced-motion:reduce){.dua{animation:none}}`; document.head.append(st);
  // les cartes d'amis (amis.js) et celles des duels partagent la même pile quand elle existe : jamais l'une sur l'autre
  const pile = () => $('amCartes') || $('duAppels') || (() => { const e = document.createElement('div'); e.id = 'duAppels'; e.setAttribute('aria-live', 'polite'); document.body.append(e); return e; })();
  const nf = v => Number(v).toLocaleString('fr-FR'), FORMAT = { 1: 'en une manche', 3: 'au meilleur de 3', 5: 'au meilleur de 5' };
  function enleve(k) { const c = cartes.get(k); if (!c) return; cartes.delete(k); clearTimeout(c._t); c.classList.add('part'); setTimeout(() => c.remove(), 360); }
  function carte(k, html, ms, clic) { enleve(k); const c = document.createElement('div'); c.className = 'dua'; c.innerHTML = html + `<i style="animation-duration:${ms}ms"></i>`; c.onclick = e => { const b = e.target.closest('button'); if (b) clic(b.dataset.a, b); }; pile().append(c); cartes.set(k, c); c._t = setTimeout(() => enleve(k), ms); return c; }
  /** ouvre l'écran des duels, où que l'on soit */
  function va() { if (S.view === 'du') return; if (S.view !== 'hub') { returnToHub(); setTimeout(() => switchGame('Duels'), 80); } else switchGame('Duels'); }
  function appel(d, p) {
    const pour = d.vers === S.myName, court = S.balance < d.mise; vus.add(d.id); Sons.joue(pour ? 'invitation' : 'notification', { v: pour ? 1 : .7 });
    carte(d.id, `<div class="dua-h">${avHTML(p.name, p.cos, 44)}<p><b>${nm(p.name)} ${d.revanche ? 'veut sa revanche' : pour ? 'te défie' : 'propose un duel'}</b>${d.jeu === 'pf' ? 'Pile ou face' : 'Pierre-feuille-ciseaux'}, ${nf(d.mise)} jetons ${FORMAT[d.format]}</p></div><div class="dua-b"><button type="button" data-a="non">${pour ? 'Refuser' : 'Plus tard'}</button><button type="button" class="oui" data-a="oui"${court ? ' disabled' : ''}>${court ? 'Solde insuffisant' : 'Accepter'}</button></div>`, Math.max(1500, d.reste), a => {
      if (a === 'oui') { DuelAppel.accepte = d.id; socket.emit('du-accepter', { roomCode: S.code, id: d.id }); } else if (pour) socket.emit('du-refuser', { roomCode: S.code, id: d.id }); enleve(d.id);
    });
  }
  Bus.sur('room', r => {
    const moi = r.players.find(p => p.id === socket.id); moiDuel = moi && moi.x.du && moi.x.du.q; const la = new Set();
    r.players.forEach(p => { const d = p.x.du && p.x.du.d; if (!d || p === moi || d.vers && d.vers !== S.myName) return; la.add(d.id); if (!vus.has(d.id) && !moiDuel && S.view !== 'du') appel(d, p); });
    if (moiDuel && repris !== moiDuel.id && !cartes.has('moi') && S.view !== 'du') { const q = moiDuel.id; setTimeout(() => { if (moiDuel && moiDuel.id === q && repris !== q) rappel(); }, 2600); }
    for (const k of cartes.keys()) if (k !== 'moi' && (!la.has(k) || moiDuel)) enleve(k);
  });
  // page actualisée ou écran quitté en plein duel : on y revient (tout seul la première fois, sinon par la carte)
  function rappel() { if (!moiDuel || S.phase === 'ended' || moiDuel.fini || S.view === 'du' || cartes.has('moi')) return; if (repris !== moiDuel.id) { repris = moiDuel.id; if (S.view === 'hub' && document.visibilityState === 'visible' && !DuelAppel.parti) return va(); }
    carte('moi', `<div class="dua-h">${Kit.icone('ciseaux', 30)}<p><b>Ton duel continue</b>Sans toi, le hasard choisit à ta place.</p></div><div class="dua-b" style="grid-template-columns:1fr"><button type="button" class="oui" data-a="va">Revenir au duel</button></div>`, 12000, () => { enleve('moi'); va(); }); }
  let vue = 'hub'; Bus.sur('vue', v => { DuelAppel.parti = vue === 'du' && v !== 'du'; vue = v; if (DuelAppel.parti) setTimeout(rappel, 500); });
  Bus.sur('vue', v => { if (v === 'du') [...cartes.keys()].forEach(enleve); });
  socket.on('du-commence', d => { // mon duel démarre
    if (S.view === 'du') return; if (DuelAppel.accepte) { DuelAppel.accepte = null; return va(); }
    Sons.joue('gong_debut'); const ms = Math.min(1900, Math.max(600, d.reste - 1200)); carte('moi', `<div class="dua-h">${Kit.icone('ciseaux', 30)}<p><b>${nm(d.contre)} relève ton défi</b>Le duel commence, on t'y emmène.</p></div><div class="dua-b" style="grid-template-columns:1fr"><button type="button" class="oui" data-a="va">Y aller maintenant</button></div>`, ms, () => { enleve('moi'); va(); }); setTimeout(() => { if (S.view !== 'du' && moiDuel) va(); }, ms);
  });
  socket.on('du-info', d => { if (d.refus) DuelAppel.accepte = null; czToast(d.msg, d.refus ? 'err' : 'ok', 3500); });
  const vide = () => { moiDuel = null; [...cartes.keys()].forEach(enleve); }; socket.on('game-session-ended', vide); socket.on('du-ferme', vide);
  return { va, FORMAT, accepte: null };
})();
