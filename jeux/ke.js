'use strict';
/* =====================================================================
   KENO — quarante boules, dix tirées, un à dix numéros au choix
   -------------------------------------------------------------------
   • Le serveur débite la mise, tire les dix boules et n'envoie que leur ordre ; le gain est versé quand le tirage a été montré
     (message du joueur, ou au plus tard après DELAI). Départ ou fin de session : le tirage déjà fait est réglé tout de suite.
   • Chances exactes : k bons numéros sur n choisis = C(n,k) × C(40-n, 10-k) / C(40,10). Le retour au joueur de chaque table
     est la somme chance × gain : entre 97,4 et 98,4 %, vérifié par le test.
   • Un gain qui ne tombe pas juste (mise 5 × 1,5 = 7,5) est arrondi au sort en gardant exactement la même moyenne.
   • Équité : empreinte de la graine publiée avant la mise, graine révélée après. Boule n° i (0 à 9) :
     on retire du sac (numéros restants, dans l'ordre) celle de rang partie entière de u(graine, "boule:i") × (40 - i).
   ===================================================================== */
const N = 40, TIRES = 10, MAX = 10, DELAI = 14000;
const TABLES = { // TABLES[risque][nombre de numéros choisis][bons numéros] = multiplicateur
  calme: [null, [.7, 1.8], [0, 2, 3.7], [0, 1.5, 2, 3.8], [0, 1.2, 1.6, 2.4, 4.8], [0, 0, 2.4, 3.2, 5.7, 13], [0, 0, 1.8, 2.4, 3.5, 6.9, 18], [0, 0, 1.5, 1.8, 2.6, 4.3, 9.1, 26], [0, 0, 1.3, 1.5, 2, 2.9, 5.8, 13, 40], [0, 0, 0, 2.2, 2.6, 3.9, 6.8, 14, 35, 130], [0, 0, 0, 1.8, 2.1, 2.7, 4.7, 8.9, 20, 60, 260]],
  vif: [null, [.4, 2.7], [0, 1, 10.3], [0, 0, 5.8, 15], [0, 0, 3.2, 6.3, 20], [0, 0, 2.2, 3.5, 8.4, 30], [0, 0, 0, 5.4, 10, 26, 120], [0, 0, 0, 3.5, 6, 13, 35, 200], [0, 0, 0, 2.5, 3.9, 7.8, 20, 75, 450], [0, 0, 0, 0, 5.8, 10, 24, 80, 300, 2000], [0, 0, 0, 0, 4, 6.6, 13, 35, 130, 700, 2000]],
  ardent: [null, [0, 3.9], [0, 0, 17], [0, 0, 5.5, 19], [0, 0, 0, 20, 85], [0, 0, 0, 8.7, 25, 130], [0, 0, 0, 4.9, 11, 40, 300], [0, 0, 0, 0, 15, 40, 150, 1200], [0, 0, 0, 0, 8.3, 20, 65, 320, 3000], [0, 0, 0, 0, 5.3, 11, 30, 130, 800, 5000], [0, 0, 0, 0, 0, 15, 35, 160, 630, 2500, 5000]]
};
const C = (n, k) => { if (k < 0 || k > n) return 0; let r = 1; for (let i = 0; i < k; i++) r = r * (n - i) / (i + 1); return r; };
const chance = (n, k) => C(n, k) * C(N - n, TIRES - k) / C(N, TIRES);
const rtp = (r, n) => TABLES[r][n].reduce((a, m, k) => a + m * chance(n, k), 0);

function tire(u) { const sac = Array.from({ length: N }, (_, i) => i + 1), b = []; for (let i = 0; i < TIRES; i++) b.push(sac.splice(Math.floor(u('boule:' + i) * sac.length), 1)[0]); return b; }
function gainDe(mise, mult, u) { const g = mise * mult, e = Math.floor(g + 1e-9), reste = g - e; return e + (reste > 1e-6 && u('arrondi') < reste ? 1 : 0); }

module.exports = ctx => {
  const E = new WeakMap(); // joueur → { graine, hash, jeu, hist, preuve }
  const engage = f => { f.graine = ctx.alea.graine(); f.hash = ctx.alea.hash(f.graine); };
  const fiche = p => { let f = E.get(p); if (!f) { f = { jeu: null, hist: [], preuve: null, min: null }; engage(f); E.set(p, f); } return f; };
  function regle(room, player, f) { // verse le gain du tirage montré et révèle sa graine
    const j = f.jeu; if (!j) return; f.jeu = null; clearTimeout(f.min); f.min = null;
    ctx.regle(room, player, j.ligne, { mise: j.mise, gain: j.gain, mult: j.mult }); f.hist.unshift({ b: j.boules, n: j.nums, t: j.touches, m: j.mult }); if (f.hist.length > 20) f.hist.length = 20;
    f.preuve = { graine: j.graine, hash: j.hash, boules: j.boules };
    ctx.io.to(player.id).emit('ke-regle', { id: j.id, gain: j.gain, mise: j.mise, mult: j.mult, touches: j.touches, preuve: f.preuve });
  }
  const vue = j => ({ id: j.id, nums: j.nums, risque: j.risque, mise: j.mise, boules: j.boules, touches: j.touches, mult: j.mult, gain: j.gain });
  return {
    id: 'ke',
    voir(room, player) { const f = fiche(player); const b = (f.jeu ? f.jeu.boules : tire(e => ctx.alea.u(f.graine, e))).slice().sort((a, b) => a - b); return Object.assign(['Boules : ' + b.join(' ')], { m: { nums: b } }); },
    _test: { TABLES, chance, rtp, tire, gainDe },
    socket(socket) {
      const agit = (ev, fn) => socket.on(ev, (o = {}) => { if (!o || typeof o !== 'object') return; const { room, player } = ctx.trouve(socket, o.roomCode); if (room && player) fn(room, player, fiche(player), o); });
      agit('ke-etat', (room, player, f) => socket.emit('ke-etat', { tables: TABLES, hash: f.hash, hist: f.hist, preuve: f.preuve, jeu: f.jeu ? vue(f.jeu) : null }));
      agit('ke-joue', (room, player, f, { nums, mise, risque }) => {
        const refus = m => { if (m) socket.emit('error-message', m); socket.emit('ke-refus', {}); };
        if (!ctx.jouable(room)) return refus('La partie n\'est pas en cours.');
        if (f.jeu) return refus('Le tirage précédent n\'est pas fini.');
        if (typeof risque !== 'string' || !Object.prototype.hasOwnProperty.call(TABLES, risque)) return refus('Risque inconnu.');
        if (!Array.isArray(nums) || !nums.length || nums.length > MAX || nums.some(n => !Number.isInteger(n) || n < 1 || n > N) || new Set(nums).size !== nums.length) return refus('Choisis entre 1 et 10 numéros.');
        const prix = ctx.mise(socket, player, mise); if (prix === null) return refus();
        const graine = f.graine, hash = f.hash, u = e => ctx.alea.u(graine, e), boules = tire(u), S = new Set(boules), touches = nums.filter(n => S.has(n)).length, mult = TABLES[risque][nums.length][touches]; engage(f);
        f.jeu = { id: hash.slice(0, 10), graine, hash, nums: nums.slice().sort((a, b) => a - b), risque, mise: prix, boules, touches, mult, gain: gainDe(prix, mult, u), ligne: ctx.engage(room, player, 'ke', prix) };
        f.min = setTimeout(() => { try { regle(room, player, f); ctx.diffuse(room); } catch (e) { console.error('jeux/ke :', e); } }, DELAI);
        socket.emit('ke-tirage', Object.assign(vue(f.jeu), { hash: f.hash })); ctx.diffuse(room);
      });
      agit('ke-fini', (room, player, f, { id }) => { if (f.jeu && f.jeu.id === id && room.status !== 'ended') { regle(room, player, f); ctx.diffuse(room); } });
    },
    joueur(player) { const f = E.get(player); return f && f.jeu ? { n: f.jeu.nums.length } : null; },
    enJeu(player) { const f = E.get(player); return f && f.jeu ? f.jeu.mise : 0; },
    regler(room, player) { const f = E.get(player); if (f) regle(room, player, f); },
    fin(room) { for (const p of room.players) this.regler(room, p); },
    detruire(room) { for (const p of room.players) { const f = E.get(p); if (f) { clearTimeout(f.min); f.min = null; f.jeu = null; } } }
  };
};
