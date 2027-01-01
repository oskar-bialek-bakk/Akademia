// Po zbudowaniu gry generuje dist/sw.js: service worker, który trzyma pliki gry
// w pamięci podręcznej, żeby działała bez sieci i dała się zainstalować na telefonie.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const dist = new URL('../dist/', import.meta.url).pathname;

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

// Z fontów z góry trzymamy tylko podzbiory łacińskie (polskie znaki są w latin-ext);
// reszta doczyta się z sieci, gdyby kiedyś była potrzebna.
const wanted = (file) => file !== 'sw.js' && (!file.endsWith('.woff2') || /-latin(-ext)?-/.test(file));

const files = walk(dist)
  .map((full) => relative(dist, full).split(sep).join('/'))
  .filter(wanted)
  .sort();

const hash = createHash('sha256');
for (const file of files) hash.update(file).update(readFileSync(join(dist, file)));
const version = hash.digest('hex').slice(0, 12);

// index.html trzymamy pod adresem katalogu, bo tak otwiera go przeglądarka.
const assets = files.map((file) => (file === 'index.html' ? './' : `./${file}`));

const sw = `// Plik generowany przez scripts/build-sw.mjs. Nie edytuj ręcznie.
const PREFIX = 'akademia-';
const CACHE = PREFIX + '${version}';
const ASSETS = ${JSON.stringify(assets, null, 2)};

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;

  // Stronę bierzemy najpierw z sieci, żeby nowa wersja gry docierała od razu,
  // a kopia z pamięci jest ratunkiem na brak zasięgu.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cache.put('./', copy));
          }
          return response;
        })
        .catch(() => caches.match('./', { cacheName: CACHE }).then((hit) => hit || Response.error())),
    );
    return;
  }

  // Pliki z hashem w nazwie nigdy się nie zmieniają, więc pamięć ma pierwszeństwo.
  event.respondWith(
    caches.match(request, { cacheName: CACHE }).then(
      (hit) =>
        hit ||
        fetch(request).then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        }),
    ),
  );
});
`;

writeFileSync(join(dist, 'sw.js'), sw);
console.log(`sw.js: ${assets.length} plików, wersja ${version}`);
