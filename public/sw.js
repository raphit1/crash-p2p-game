/* Service worker : permet l'installation et accélère les visites suivantes.
   · Page d'accueil : réseau d'abord (toujours la dernière version), la copie gardée ne sert que sans réseau.
   · Fichiers du code (« ?v=… ») : la copie d'abord, leur adresse change à chaque mise en ligne ; l'ancienne version est effacée.
   · Images et sons : laissés au cache du navigateur, pour ne pas les stocker deux fois sur le téléphone. */
const C = 'casino-2';
self.addEventListener('install', () => { self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== C).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
async function code(r) {
  const c = await caches.open(C), la = await c.match(r); if (la) return la;
  const res = await fetch(r); if (res.ok) { const cp = res.clone(); c.keys(r, { ignoreSearch: true }).then(ks => Promise.all(ks.map(k => c.delete(k)))).then(() => c.put(r, cp)).catch(() => {}); } return res;
}
async function page(r) {
  const c = await caches.open(C);
  try { const res = await fetch(r); if (res.ok && res.headers.get('X-Casino')) c.put('/', res.clone()).catch(() => {}); return res; } // X-Casino : jamais la page d'attente de l'hébergeur
  catch (x) { return (await c.match('/')) || Response.error(); }
}
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url); if (r.method !== 'GET' || u.origin !== location.origin) return;
  if (r.mode === 'navigate') return e.respondWith(page(r));
  if (/\.(js|css)$/.test(u.pathname) && u.searchParams.has('v')) e.respondWith(code(r));
});
// toucher une notification « … t'invite dans sa partie » (js/amis.js) ramène au jeu déjà ouvert
self.addEventListener('notificationclick', e => { e.notification.close(); e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(l => (l[0] ? l[0].focus() : self.clients.openWindow('/')))); });
