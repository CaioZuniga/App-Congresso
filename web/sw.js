/* Service worker: o app abre sem internet.
 * - Arquivos do próprio site (HTML/CSS/JS/ícones/dados): rede primeiro, cai no cache se estiver offline.
 * - Fotos dos parlamentares: guardadas conforme são vistas.
 */
const VERSAO = 'placar-v3';
const CASCA = ['./', 'index.html', 'app.css?v=5', 'app.js?v=5', 'manifest.webmanifest', 'icones/icone.svg', 'icones/icone-192.png', 'dados/dados.json', 'dados/educacao.json'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSAO).then((c) => c.addAll(CASCA)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSAO && k !== 'placar-fotos').map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  if (url.origin === location.origin) {
    // rede primeiro (o usuário sempre recebe a versão nova); sem internet, usa o cache
    e.respondWith(fetch(req).then((r) => {
      if (r.ok) { const cp = r.clone(); caches.open(VERSAO).then((c) => c.put(req, cp)); }
      return r;
    }).catch(() => caches.match(req, { ignoreSearch: true }).then((hit) => hit || caches.match('index.html'))));
    return;
  }
  if ((req.destination === 'image' || req.destination === 'font' || req.destination === 'style') && /camara\.leg\.br|senado\.leg\.br|ytimg\.com|fonts\.gstatic\.com|fonts\.googleapis\.com/.test(url.hostname)) {
    e.respondWith(caches.open('placar-fotos').then(async (c) => {
      const hit = await c.match(req);
      if (hit) return hit;
      const r = await fetch(req);
      c.put(req, r.clone());
      return r;
    }).catch(() => fetch(req)));
  }
});
