'use strict';
/* =====================================================================================
   MÉMOIRE DU MODE ÉPICÉ — qui a fait quoi, et ce qui est barré
   -------------------------------------------------------------------------------------
   Tout est rangé dans le compte de CELUI QUI FAIT le défi (champ « sp »), donc ça reste
   d'une partie à l'autre, même quand le code de la room change :
     b : défis barrés pour de bon, par personne   { 'pseudo du gagnant': { 'niveau|défi': date } }
     s : ce qui ne peut plus tomber ce soir (vêtements enlevés…)     { 'v|T-shirt': date }
     h : historique                                [ [date, gagnant, phrase, 'f' fait / 'b' barré] ]
   ===================================================================================== */
const SOIREE = 12 * 3600 * 1000; // un vêtement enlevé revient sur la roue au bout de 12 h
const MAX_HIST = 80;

const lire = u => { const m = u.sp = u.sp || {}; m.b = m.b || {}; m.s = m.s || {}; m.h = m.h || []; for (const k in m.s) if (Date.now() - m.s[k] > SOIREE) delete m.s[k]; return m; };
const cle = (niveau, r) => niveau + '|' + r;

/** Ce que la roue doit éviter pour ce joueur, face à ce gagnant. */
function evite(u, pour, niveau) {
  if (!u) return { defis: new Set(), vets: new Set() };
  const m = lire(u), b = m.b[pour] || {}, p = niveau + '|';
  return {
    defis: new Set([...Object.keys(b), ...Object.keys(m.s)].filter(k => k.startsWith(p)).map(k => k.slice(p.length))),
    vets: new Set(Object.keys(m.s).filter(k => k.startsWith('v|')).map(k => k.slice(2)))
  };
}
const barrer = (u, pour, niveau, r) => { const m = lire(u); (m.b[pour] = m.b[pour] || {})[cle(niveau, r)] = Date.now(); };
const ceSoir = (u, k) => { lire(u).s[k] = Date.now(); };
const vetement = (u, r) => ceSoir(u, 'v|' + r);
const unique = (u, niveau, r) => ceSoir(u, cle(niveau, r));
const remettre = (u, pour, niveau, r) => { const m = lire(u), k = cle(niveau, r); if (m.b[pour]) { delete m.b[pour][k]; if (!Object.keys(m.b[pour]).length) delete m.b[pour]; } delete m.s[k]; };
const remettreVet = (u, r) => { delete lire(u).s['v|' + r]; };
const noter = (u, nomPour, texte, etat) => { const h = lire(u).h; h.push([Date.now(), nomPour, texte, etat]); if (h.length > MAX_HIST) h.splice(0, h.length - MAX_HIST); };
const historique = (u, pour) => (u ? lire(u).h.filter(x => String(x[1]).trim().toLowerCase() === pour) : []);

module.exports = { evite, barrer, vetement, unique, remettre, remettreVet, noter, historique };
