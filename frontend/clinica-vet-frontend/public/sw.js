/*
 * Service worker de Vai-Vet: lo que hace que la app se pueda instalar
 * en el celular o la computadora y abra rápido.
 *
 * - Nunca guarda nada de /api: los datos de la clínica siempre vienen
 *   del servidor (un expediente viejo en caché sería peligroso).
 * - /assets/* lleva hash en el nombre → se guarda la primera vez y se
 *   sirve desde caché (abre al instante).
 * - Las páginas van primero a la red; sin internet se muestra
 *   offline.html en vez del error del navegador.
 */
const CACHE = 'vaivet-v1';
const PRECARGA = ['/offline.html', '/logo192.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(PRECARGA)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((claves) => Promise.all(claves.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;

  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).catch(() => caches.match('/offline.html')));
    return;
  }

  if (url.pathname.startsWith('/assets/')) {
    e.respondWith(
      caches.match(req).then((guardada) => guardada || fetch(req).then((res) => {
        if (res.ok) {
          const copia = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copia));
        }
        return res;
      }))
    );
  }
});
