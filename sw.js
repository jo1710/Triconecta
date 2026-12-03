// Service worker do TriConecta: deixa o app instalável e abre sem internet.
// Ao mudar qualquer arquivo do app, aumente a VERSAO para os celulares baixarem a nova versão.
const VERSAO = 'triconecta-v2';
const ARQUIVOS = [
  './', './index.html', './style.css', './app.js', './firebase-config.js', './manifest.webmanifest',
  './vendor/firebase-app-compat.js', './vendor/firebase-auth-compat.js', './vendor/firebase-firestore-compat.js',
  './data/eventos.json', './icons/icone-192.png', './icons/icone-512.png', './icons/favicon-32.png'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSAO).then((c) => c.addAll(ARQUIVOS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((ks) => Promise.all(ks.filter((k) => k !== VERSAO).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  // Só cuida dos arquivos do próprio site. Login e banco de dados (Google/Firebase) passam direto.
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  // Bibliotecas e ícones quase nunca mudam: usa o que está guardado e atualiza por trás.
  if (/\/(vendor|icons)\//.test(url.pathname)) {
    e.respondWith(caches.open(VERSAO).then(async (c) => {
      const salvo = await c.match(req);
      const rede = fetch(req).then((r) => { if (r.ok) c.put(req, r.clone()); return r; }).catch(() => salvo);
      return salvo || rede;
    }));
    return;
  }
  // O resto: tenta a internet primeiro (sempre a versão mais nova) e cai no guardado se estiver offline.
  e.respondWith(fetch(req).then((r) => {
    if (r.ok) { const copia = r.clone(); caches.open(VERSAO).then((c) => c.put(req, copia)); }
    return r;
  }).catch(async () => (await caches.match(req, { ignoreSearch: req.mode === 'navigate' }))
    || (req.mode === 'navigate' ? caches.match('./index.html') : Response.error())));
});
