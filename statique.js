'use strict';
/* =====================================================================
   STATIQUE.JS — fichiers du site (public/) : numéro de version, compression, cache
   · Numéro de version : empreinte du contenu. Le serveur gratuit s'endort et redémarre souvent : tant que
     rien n'a changé, les joueurs gardent ce qu'ils ont déjà téléchargé ; après une mise en ligne, tout est repris.
   · Textes (js, css, page…) compressés à la première demande puis gardés en mémoire : trois fois moins à télécharger.
   · « ?v=<version> » : gardé pour de bon par le navigateur. Images et sons sans version : gardés 1 h, puis revérifiés en arrière-plan.
   ===================================================================== */
const fs = require('fs'), path = require('path'), zlib = require('zlib'), crypto = require('crypto');
const TEXTE = { '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json' };
const TOUJOURS = 'public, max-age=31536000, immutable', COURT = 'public, max-age=3600, stale-while-revalidate=2592000';

module.exports = (racine, ajouts = {}) => {
  const dossier = path.join(racine, 'public'), fichiers = new Map(); // adresse → { f: chemin, t: taille }
  (function liste(d, url) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name), u = url + '/' + e.name; if (e.isDirectory()) liste(f, u); else fichiers.set(u, { f, t: fs.statSync(f).size }); } })(dossier, '');
  for (const u in ajouts) if (fs.existsSync(ajouts[u])) fichiers.set(u, { f: ajouts[u], t: fs.statSync(ajouts[u]).size });
  // empreinte de tout le site : contenu des textes, nom + taille des images et des sons (31 Mo : trop long à relire à chaque réveil)
  const h = crypto.createHash('sha1');
  for (const [u, x] of [...fichiers].sort((a, b) => (a[0] < b[0] ? -1 : 1))) { h.update(u + x.t); if (TEXTE[path.extname(u)] || /\.(bin|html)$/.test(u)) h.update(fs.readFileSync(x.f)); }
  const version = h.digest('hex').slice(0, 10);

  const br = b => new Promise((ok, ko) => zlib.brotliCompress(b, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: b.length } }, (e, r) => (e ? ko(e) : ok(r))));
  const gz = b => new Promise((ok, ko) => zlib.gzip(b, (e, r) => (e ? ko(e) : ok(r))));
  const prets = {}; // « br/adresse » → promesse du contenu compressé
  const compresse = (cle, enc, lit) => prets[enc + cle] = prets[enc + cle] || Promise.resolve(lit()).then(enc === 'br' ? br : gz).catch(e => { delete prets[enc + cle]; throw e; });
  const accepte = req => { const a = String(req.headers['accept-encoding'] || ''); return /\bbr\b/.test(a) ? 'br' : /\bgzip\b/.test(a) ? 'gzip' : ''; };
  const empreintes = {}; // images et sons : empreinte du contenu, calculée à la première demande (la date des fichiers change à chaque mise en ligne)
  const empreinte = x => empreintes[x.f] = empreintes[x.f] || fs.promises.readFile(x.f).then(b => '"' + crypto.createHash('sha1').update(b).digest('base64url').slice(0, 16) + '"').catch(() => null);

  async function envoie(req, res, cle, type, lit, etag) {
    const enc = accepte(req); res.set({ 'Content-Type': type, Vary: 'Accept-Encoding', ETag: `W/"${etag}"` });
    if (req.fresh) return res.status(304).end();
    const b = enc ? await compresse(cle, enc, lit) : await lit(); if (enc) res.set('Content-Encoding', enc); res.set('Content-Length', b.length); return req.method === 'HEAD' ? res.end() : res.end(b);
  }
  return {
    version,
    /** la page d'accueil (déjà complétée) */
    page: html => { const b = Buffer.from(html); return (req, res, next) => { res.set({ 'Cache-Control': 'no-cache', 'X-Casino': version }); envoie(req, res, '/', 'text/html; charset=utf-8', () => b, version).catch(next); }; },
    /** à placer juste avant express.static */
    fichiers: async (req, res, next) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') return next(); const x = fichiers.get(req.path); if (!x) return next();
      const ext = path.extname(req.path), v = req.query.v; res.set('Cache-Control', v === version || (v && ext === '.mp3') ? TOUJOURS : TEXTE[ext] && !req.path.startsWith('/img/') ? 'no-cache' : COURT);
      try {
        if (TEXTE[ext] && x.t > 400) return await envoie(req, res, req.path, TEXTE[ext], () => fs.promises.readFile(x.f), version);
        const e = await empreinte(x); if (e) res.set('ETag', e);
        if (ajouts[req.path]) return res.sendFile(x.f); next();
      } catch (e) { next(e); }
    }
  };
};
