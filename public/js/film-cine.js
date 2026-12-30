'use strict';
/* =====================================================================
   FILM-CINE.JS — la salle de montage du scénario : reçoit la vue du serveur et fait jouer les images (js/film3d.js), les sons (js/film-sons.js) et les sous-titres
   film3d.js est fabriqué à partir de film-src/ (voir film-src/LISEZMOI.md) et ne se charge qu'ici. Si la 3D ne passe pas sur l'appareil, on retombe sur les images de js/decors.js.
   ===================================================================== */
const Cine = (() => {
  const V = ((document.currentScript || {}).src || '').split('?')[1] || '', u = f => f + (V ? '?' + V : ''), SECOURS = { route: 'voiture' }, COUL = { a: '#ffc08f', b: '#a9c4ff', v: '#ff8f9c' };
  let el = null, etat = '', pret = null, secours = false, ok = false, min = [], d = null, cle = '', scene = '', ou = '', brut = 0;
  /* ---------- la qualité des images : 3 ordinateur, 2 téléphone correct, 1 appareil modeste, 0 images dessinées ----------
     On part de la puissance devinée (Leger.puissance), on mesure pendant le chargement, et on descend d'un cran si ça rame en route.
     Si l'appareil a planté pendant le film, la marque « encours » est restée : la fois d'après, on commence un cran plus bas. */
  const CLE = 'film3d', lis = () => { try { const x = JSON.parse(localStorage.getItem(CLE)) || {}; if (Date.now() - (x.quand || 0) > (x.max === 0 ? 3 : 21) * 864e5) { delete x.max; delete x.quand; } return x; } catch (e) { return {}; } }, note = o => { try { localStorage.setItem(CLE, JSON.stringify(Object.assign(lis(), o, 'max' in o ? { quand: Date.now() } : {}))); } catch (e) { /* privé */ } }; let niv = 3, sale = false;
  function depart() { const x = lis(), force = Leger.etat.choix; let n = Leger.puissance(); if (force === 'complet') n = Math.max(2, n); if (Leger.actif()) n = Math.min(1, n); if (x.max != null) n = Math.min(n, x.max); if (x.encours) n = Math.min(n, x.encours - 1); return Math.max(0, n); }
  const marque = v => { sale = v; note({ encours: v ? niv : 0 }); }; addEventListener('pagehide', () => { if (sale) marque(false); }); addEventListener('pageshow', () => { if (ok && etat) marque(true); });
  const sexe = r => (d && d.gens ? d.gens[r === 'a' ? 0 : 1] : 'n'), plus = (ms, f) => min.push(setTimeout(f, ms)), vide = () => { min.forEach(clearTimeout); min = []; };
  const script = f => new Promise((oui, non) => { const s = document.createElement('script'); s.src = u(f); s.onload = oui; s.onerror = non; document.head.append(s); });
  function charge(v) { // une seule fois par partie ; rend une promesse qui aboutit toujours
    d = v; if (pret) return pret; const jeton = ++tour; return pret = (async () => { try { niv = depart(); if (!niv) throw new Error('appareil modeste'); if (!window.Film3D) await script('/js/film3d.js'); marque(true); while (niv > 0) { try { await monte(v); } catch (e) { console.warn('scénario : niveau ' + niv, e); niv--; continue; } if (!window.__bancFilm && navigator.webdriver) break; const ms = Film3D.mesure(); if (ms < [0, 95, 44, 34][niv]) break; niv--; note({ max: niv }); } if (niv < 1) throw new Error('appareil trop modeste'); marque(true); await Film3D.prechauffe(); if (jeton !== tour) return fini(); ok = true; } catch (e) { console.warn('scénario : images de secours', e); images(); } })();
  }
  let tour = 0; const fini = () => { marque(false); if (window.Film3D && !ok) Film3D.detruit(); }; // on a quitté pendant le chargement
  function images() { secours = true; ok = false; niv = 0; marque(false); Decors.lent = true; try { if (window.Film3D) Film3D.detruit(); } catch (e) { /* déjà perdue */ } }
  async function monte(v) { // prépare la 3D au niveau « niv » et le premier décor
    const c = await Film3D.prepare({ gens: v.gens, niveau: niv }); c.className = 'en-decor' + (niv < 2 ? ' bas' : ''); c.addEventListener('webglcontextlost', e => { e.preventDefault(); if (ok && Film3D.canvas === c) descend(!pertes++); }); Film3D.surNoms(noms); Film3D.surLent(() => { if (!window.__fixe) descend(); }); Film3D.surSon(n => { FilmSons.fx(n === 'dedans' ? 'impact' : 'dehors'); }); await Film3D.lieu(v.lieu, v.nuit); Film3D.coupe(0);
  }
  // meme : première perte de la carte graphique (souvent un retour d'arrière-plan), on repart au même niveau
  let descente = false, pertes = 0; async function descend(meme) { // ça rame ou la carte graphique a lâché : un cran plus bas, et le film reprend où il en est
    if (descente || !ok) return; descente = true; const t0 = performance.now(), b = brut + depuisVue(), jeton = tour; ok = false; if (!meme) { niv--; note({ max: Math.max(0, niv) }); } if (!meme && typeof czToast === 'function') czToast('Images allégées pour que le film reste fluide.', 'ok', 3500);
    pret = (async () => { while (niv > 0) { try { marque(true); await monte(d); ok = true; break; } catch (e) { niv--; } } if (!ok) images(); })(); await pret; descente = false; if (!etat || jeton !== tour) return fini(); cle = ''; ou = ''; scene = ''; va(d, etat, b + (performance.now() - t0) / 1000);
  }
  let vueA = 0; const depuisVue = () => (performance.now() - vueA) / 1000;
  const N = {}; function noms(o) { for (const k of ['a', 'b']) { let e = N[k]; if (!e) { e = N[k] = document.createElement('span'); e.className = 'fl-nom'; e.style.color = COUL[k]; } if (!e.isConnected && el) el.append(e); const p = o[k]; e.style.opacity = p && (p[1] > .13 || etat !== 'film' && etat !== 'retour') ? p[2] : 0; if (p) { const t = d ? d.noms[k === 'a' ? 0 : 1] : ''; if (e.textContent !== t) e.textContent = t; e.style.transform = `translate(${(p[0] * innerWidth).toFixed(1)}px, ${(p[1] * innerHeight).toFixed(1)}px) translate(-50%, -100%)`; } } }
  const cadre = p => { const por = innerWidth < 900; Film3D.decal(...(p === 'scene' ? (por ? [0, .2] : [-.17, .02]) : p === 'porte' ? (por ? [0, .12] : [-.12, 0]) : p === 'final' ? [0, .12] : [0, innerWidth < innerHeight ? .05 : .03])); };
  function place(v) { const k = v.lieu + (v.nuit ? '+' : ''); if (ou === k) return; ou = k; Film3D.coupe(1); Film3D.lieu(v.lieu, v.nuit); Film3D.taille(); FilmSons.lieu(v.lieu, { nuit: v.nuit }); Film3D.fondu(0); }

  /* ---------- le film : les lignes s'enchaînent, à la même seconde chez les deux ---------- */
  function sous(l) { const s = el && el.querySelector('.fl-st'); if (!s) return; if (!l || !l[1]) { s.classList.remove('on'); return; } const [q, t] = l, qui = q === 'a' || q === 'b' ? d.noms[q === 'a' ? 0 : 1] : ''; s.className = `fl-st ${q === 'p' ? 'pense' : q === 'v' ? 'voix' : q === 'r' ? 'recit' : 'dit'}`; s.style.setProperty('--q', COUL[q] || '#fff'); s.innerHTML = (qui ? `<b>${esc(qui)}</b>` : '') + `<span>${esc(t).replace(/« /g, '«&nbsp;').replace(/ ([»?!:;])/g, '&nbsp;$1').split(' ').map((m, i) => `<i style="--i:${i}">${m}</i>`).join(' ')}</span>`; s.offsetWidth; s.classList.add('on'); }
  function joueLigne(l, rapide) {
    const [q, t, s, plan, jeu] = l; if (ok) { if (jeu) Film3D.jeu(jeu); if (plan) Film3D.plan(plan, s, d.role); } if (jeu && jeu.e) jeu.e.forEach(e => { if (ok) Film3D.effet(e); if (!rapide) FilmSons.fx(e); }); if (rapide) return; sous(l);
    if (!t || !q || q === 'r') return; const pense = q === 'p', r = pense ? d.role : q; FilmSons.tais(); const dur = FilmSons.babil(t, q === 'v' ? 'v' : sexe(r), pense ? 'pense' : 'dit'); if (ok && !pense && q !== 'v') Film3D.parle(q, dur); if (ok && /^(large|deux|profil|gros)/.test(plan) && s > 2.6) plus(s * 550, () => { if (etat === 'film' || etat === 'retour') Film3D.photo(); });
  }
  function finit() { const L = reste; reste = []; const vu = new Set(); if (ok) { L.forEach(l => { const e = l[4] && l[4].e; if (l[4]) Film3D.jeu(l[4]); if (e) e.forEach(x => { if (!vu.has(x)) { vu.add(x); if (!/tonnerre|eclair|foudre/.test(x)) Film3D.effet(x); } }); }); if (L.length) Film3D.arrive(); } } let reste = []; // passé avant la fin : tout le monde se retrouve où l'histoire l'attend
  function film(v, depuis) { // depuis : secondes déjà passées (retour d'un joueur, page rechargée)
    vide(); reste = v.film.slice(); let t = 0; v.film.forEach(l => { const deb = t; t += l[2]; if (t <= depuis) { reste.shift(); return void joueLigne(l, true); } plus(Math.max(0, deb - depuis) * 1000, () => { reste.shift(); joueLigne(l); }); }); plus(Math.max(0, t - depuis) * 1000, () => sous(null));
  }
  function lien(a) { if (!a || !el) return; const e = document.createElement('div'); e.className = `sc-lien fl-lien${a.chaud ? ' chaud' : ''}`; e.innerHTML = `<svg viewBox="0 0 220 40" aria-hidden="true"><path d="M20 20C70 -8 150 48 200 20"/><circle cx="20" cy="20" r="8"/><circle cx="200" cy="20" r="8"/></svg><b>${a.c ? 'Vous avez pensé pareil' : 'Vous penchez du même côté'}</b>${a.c ? `<span>«&nbsp;${esc(a.c)}&nbsp;»</span>` : ''}`; el.append(e); setTimeout(() => e.remove(), 3300); if (ok) Film3D.etincelle(); FilmSons.fx('lien', a.chaud); if (navigator.vibrate && !Kit.calme()) navigator.vibrate(30); }

  // v : la vue du scénario (v.d), p : la phase, passe : secondes écoulées depuis le début de la phase
  function va(v, p, passe) {
    d = v; el = document.getElementById('entre'); vueA = performance.now(); brut = passe; etat = p; if (p === 'profil') { if (!window.Film3D && !secours && depart()) script('/js/film3d.js').catch(() => {}); return; }
    if (!ok && !secours) { if (descente) return; return void charge(v).then(() => { if (etat && d && (ok || secours)) va(d, etat, etat === 'charge' ? 0 : brut + depuisVue()); }); }
    if (secours) { if (Decors.cv.parentNode !== el) el.prepend(Decors.cv); Decors.va(SECOURS[v.lieu] || v.lieu, { acte: v.acte, gens: v.role === 'a' ? v.gens : v.gens.slice().reverse(), noms: v.role === 'a' ? v.noms : v.noms.slice().reverse() }); FilmSons.lieu(v.lieu, { nuit: v.nuit }); } else if (Film3D.canvas.parentNode !== el) { el.prepend(Film3D.canvas, Film3D.voile); Film3D.taille(); Film3D.demarre(); }
    if (p === 'charge') return; const k = `${p}/${v.chap}/${v.nb}`, neuf = k !== cle; cle = k; if (!neuf) return; vide(); if (reste.length && ou === v.lieu + (v.nuit ? '+' : '')) finit(); reste = []; FilmSons.musique(v.acte); if (ok) { cadre(p); place(v); }
    if (p !== 'scene') { if (ok) Film3D.tete(false); FilmSons.tete(0); FilmSons.tais(); }
    if (p === 'film' || p === 'retour') { if (p === 'film' && passe < 1) FilmSons.fx('titre'); if (ok) Film3D.lumiere(); film(v, passe); if (p === 'retour' && passe < 2) lien(v.avant); }
    if (p === 'scene') { const entre = scene !== `${v.chap}`; scene = `${v.chap}`; sous(null); if (ok) { Film3D.lumiere(); Film3D.tete(true, v.role, v.rang - 1, v.acte); } const g = sexe(v.role); if (entre || v.rang === 1) FilmSons.fx('dedans'); plus(entre ? 1500 : 200, () => { FilmSons.tete(1, v.acte); }); plus(entre ? 2100 : 500, () => FilmSons.hmm(g, ['doute', 'soupir', 'oui', 'surprise'][(v.nb + v.acte) % 4])); if (passe < 3) lien(v.avant); } else scene = '';
    if (p === 'porte') { FilmSons.fx('porte_choix'); if (ok) Film3D.plan('detail porte >', 9, v.role); } if (p === 'final') { if (ok) { Film3D.jeu({ ab: { g: 'debout', r: 'autre' } }); Film3D.plan('large 1 <', 26, v.role); } }
  }
  function choix() { FilmSons.fx('choix'); FilmSons.hmm(d ? sexe(d.role) : 'n', 'oui'); }
  function stop() { vide(); etat = ''; cle = ''; scene = ''; ou = ''; pret = null; tour++; Object.values(N).forEach(e => e.remove()); FilmSons.stop(); document.querySelectorAll('.fl-lien').forEach(e => e.remove()); if (sale) marque(false); if (window.Film3D) Film3D.detruit(); /* on rend toute la mémoire */ ok = false; secours = false; vueA = 0; if (Decors.cv.isConnected) { Decors.arret(); Decors.cv.remove(); } }
  let rt = 0; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { if (ok && etat) { Film3D.taille(); cadre(etat); } }, 120); }); document.addEventListener('visibilitychange', () => { if (!ok || !etat) return; if (document.hidden) { Film3D.arret(); marque(false); } else { Film3D.demarre(); marque(true); } });
  return { va, charge, choix, stop, actif: () => !!etat };
})();
