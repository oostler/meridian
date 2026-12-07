// Cache-first service worker: the app works offline, and so do map areas you've already seen.
const CACHE = 'meridian-259959979a40';
const TILES = 'meridian-tiles';
const CORE = ["./","index.html","geo-live.json","geo-more.json","maplibre-gl.js","manifest.webmanifest","icon.svg","icon-180.png","icon-192.png","icon-512.png"];
const isTile = url => /arcgis(online)?\.com/.test(url);
self.addEventListener('install', e => {
  // cache: 'reload' skips the browser's HTTP cache (GitHub Pages lets it keep files 10 minutes), so a new version
  // never stores the previous version's files under its own name.
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE && k !== TILES).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
// Keep at most about 4000 tiles.
let trimming = false;
function trim(c) {
  if (trimming) return; trimming = true;
  c.keys().then(keys => Promise.all(keys.slice(0, Math.max(0, keys.length - 4000)).map(k => c.delete(k)))).finally(() => { trimming = false; });
}
// Only this site's files, map tiles and fonts. Everything else (sign-in, Firebase, Google's button) goes
// straight to the network, so it is never served stale.
const isFont = url => url.startsWith('https://fonts.googleapis.com/') || url.startsWith('https://fonts.gstatic.com/');
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = e.request.url, tile = isTile(url);
  if (!tile && !isFont(url) && new URL(url).origin !== self.location.origin) return;
  e.respondWith(caches.match(e.request, { ignoreSearch: !tile }).then(hit => {
    if (hit) return hit;
    return fetch(e.request).then(res => {
      // A map tile's 404 means empty ocean on the label layer: keep it too, so it isn't asked for again on every visit.
      if (res.ok || res.type === 'opaque' || tile && res.status === 404) {
        const copy = res.clone();
        caches.open(tile ? TILES : CACHE).then(c => c.put(e.request, copy).then(() => tile && trim(c)));
      }
      return res;
    }).catch(() => e.request.mode === 'navigate' ? caches.match('index.html') : Response.error());
  }));
});
