'use strict';
/* =====================================================================
   QR.JS — petit générateur de QR code (aucune bibliothèque, aucun service)
   Mode octets, correction M (15 %), versions 1 à 6 : jusqu'à 106 caractères.
   QR.matrice(texte) → tableau de lignes de 0/1, ou null si le texte est trop long
   QR.svg(texte)     → image SVG nette à toutes les tailles (avec sa marge blanche)
   ===================================================================== */
const QR = (() => {
  // par version : [octets de données par bloc, octets de correction par bloc, nombre de blocs]
  const V = [null, [16, 10, 1], [28, 16, 1], [44, 26, 1], [32, 18, 2], [43, 24, 2], [27, 16, 4]];
  // corps de Galois GF(256), polynôme 0x11D
  const EXP = new Uint8Array(512), LOG = new Uint8Array(256);
  for (let i = 0, x = 1; i < 255; i++) { EXP[i] = EXP[i + 255] = x; LOG[x] = i; x = x << 1 ^ (x & 128 ? 0x11D : 0); }
  const mul = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);
  // correction Reed-Solomon : reste de la division par (x - 1)(x - 2)(x - 4)…
  function correction(data, n) {
    let g = [1]; for (let i = 0; i < n; i++) { const h = Array(g.length + 1).fill(0); g.forEach((c, j) => { h[j] ^= c; h[j + 1] ^= mul(c, EXP[i]); }); g = h; }
    const r = [...data, ...Array(n).fill(0)];
    for (let i = 0; i < data.length; i++) { const c = r[i]; if (c) for (let j = 0; j < g.length; j++) r[i + j] ^= mul(g[j], c); }
    return r.slice(data.length);
  }
  function octets(txt) {
    const b = [...new TextEncoder().encode(txt)], v = V.findIndex(x => x && x[0] * x[2] >= b.length + 2); if (v < 0) return null;
    const [nd, nc, nb] = V[v], total = nd * nb; let bits = '0100' + b.length.toString(2).padStart(8, '0') + b.map(x => x.toString(2).padStart(8, '0')).join('');
    bits += '0'.repeat(Math.min(4, total * 8 - bits.length)); bits += '0'.repeat((8 - bits.length % 8) % 8);
    const d = bits.match(/.{8}/g).map(x => parseInt(x, 2)); for (let i = 0; d.length < total; i++) d.push(i % 2 ? 0x11 : 0xEC);
    const blocs = Array.from({ length: nb }, (_, i) => d.slice(i * nd, (i + 1) * nd)), cor = blocs.map(x => correction(x, nc)), out = [];
    for (let i = 0; i < nd; i++) blocs.forEach(x => out.push(x[i]));
    for (let i = 0; i < nc; i++) cor.forEach(x => out.push(x[i]));
    return { v, out };
  }
  const MASQUES = [(y, x) => (x + y) % 2 === 0, y => y % 2 === 0, (y, x) => x % 3 === 0, (y, x) => (x + y) % 3 === 0, (y, x) => ((y >> 1) + Math.floor(x / 3)) % 2 === 0,
    (y, x) => x * y % 2 + x * y % 3 === 0, (y, x) => (x * y % 2 + x * y % 3) % 2 === 0, (y, x) => ((x + y) % 2 + x * y % 3) % 2 === 0];
  // note d'un masque : plus elle est basse, plus le code est facile à lire (règles de la norme)
  function note(m) {
    const n = m.length; let p = 0, noirs = 0;
    for (const T of [m, m[0].map((_, x) => m.map(l => l[x]))]) for (const l of T) {
      let s = 1; for (let i = 1; i <= n; i++) { if (i < n && l[i] === l[i - 1]) s++; else { if (s >= 5) p += s - 2; s = 1; } }
      const t = l.join(''); for (const motif of ['10111010000', '00001011101']) for (let i = t.indexOf(motif); i >= 0; i = t.indexOf(motif, i + 1)) p += 40;
    }
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { noirs += m[y][x]; if (x && y && m[y][x] === m[y - 1][x] && m[y][x] === m[y][x - 1] && m[y][x] === m[y - 1][x - 1]) p += 3; }
    return p + 10 * Math.floor(Math.abs(noirs / (n * n) * 100 - 50) / 5);
  }
  function matrice(txt) {
    const o = octets(txt); if (!o) return null;
    const n = 17 + 4 * o.v, m = Array.from({ length: n }, () => Array(n).fill(0)), fixe = m.map(l => l.slice()); // fixe = cases réservées
    const pose = (y, x, b) => { if (y >= 0 && x >= 0 && y < n && x < n) { m[y][x] = b ? 1 : 0; fixe[y][x] = 1; } };
    const carre = (cy, cx, r) => { for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) { const d = Math.max(Math.abs(x), Math.abs(y)); pose(cy + y, cx + x, r === 4 ? d !== 2 && d !== 4 : d !== 1); } };
    for (let i = 0; i < n; i++) { pose(6, i, i % 2 === 0); pose(i, 6, i % 2 === 0); }
    carre(3, 3, 4); carre(3, n - 4, 4); carre(n - 4, 3, 4); if (o.v > 1) carre(n - 7, n - 7, 2);
    const format = k => { // 2 bits de correction (M = 00) + 3 bits de masque, protégés par un code BCH
      let r = k << 10; for (let i = 4; i >= 0; i--) if (r >> (i + 10) & 1) r ^= 0x537 << i;
      const f = (k << 10 | r) ^ 0x5412, b = i => f >> i & 1;
      for (let i = 0; i < 6; i++) pose(i, 8, b(i)); pose(7, 8, b(6)); pose(8, 8, b(7)); pose(8, 7, b(8)); for (let i = 9; i < 15; i++) pose(8, 14 - i, b(i));
      for (let i = 0; i < 8; i++) pose(8, n - 1 - i, b(i)); for (let i = 8; i < 15; i++) pose(n - 15 + i, 8, b(i)); pose(n - 8, 8, 1);
    };
    format(0);
    let i = 0; // les données montent et descendent en zigzag, deux colonnes à la fois
    for (let x = n - 1, haut = true; x > 0; x -= 2, haut = !haut) { if (x === 6) x--; for (let k = 0; k < n; k++) { const y = haut ? n - 1 - k : k; for (const c of [x, x - 1]) if (!fixe[y][c]) { m[y][c] = o.out[i >> 3] >> (7 - (i & 7)) & 1; i++; } } }
    let mieux = null, score = Infinity;
    MASQUES.forEach((f, k) => { format(k); const t = m.map((l, y) => l.map((b, x) => (fixe[y][x] ? b : b ^ (f(y, x) ? 1 : 0)))), s = note(t); if (s < score) { score = s; mieux = t; } });
    return mieux;
  }
  function svg(txt, { noir = '#0c0f14', blanc = '#fff', marge = 4 } = {}) {
    const m = matrice(txt); if (!m) return '';
    const n = m.length + marge * 2; let d = '';
    m.forEach((l, y) => { for (let x = 0; x < l.length; x++) if (l[x]) { let e = x; while (l[e + 1]) e++; d += `M${x + marge} ${y + marge}h${e - x + 1}v1h${x - e - 1}z`; x = e; } });
    return `<svg viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges" role="img" aria-label="QR code de la partie"><rect width="${n}" height="${n}" fill="${blanc}"/><path d="${d}" fill="${noir}"/></svg>`;
  }
  return { matrice, svg };
})();
if (typeof module !== 'undefined') module.exports = QR;
