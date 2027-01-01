/* Хранит сайт и последние ответы сервера, чтобы трекер открывался без сети. */

// В адресе записано имя главного файла сборки: у новой версии сайта своё хранилище.
const CACHE = self.location.search;
const TIMEOUT_MS = 5000;

self.addEventListener('install', (event) => {
  event.waitUntil(saveWebsite().then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(removeOldVersions().then(() => self.clients.claim()));
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const { origin, pathname } = new URL(request.url);
  if (request.method !== 'GET' || origin !== self.location.origin) return;

  // В именах файлов из assets есть хеш, поэтому они никогда не меняются.
  if (pathname.startsWith('/assets/')) event.respondWith(savedFirst(request));
  // Все страницы трекера — это один и тот же index.html.
  else if (request.mode === 'navigate')
    event.respondWith(freshFirst(request, '/'));
  else if (pathname.startsWith('/api/'))
    event.respondWith(freshFirst(request, request.url));
});

async function saveWebsite() {
  const response = await fetch('/files.json');
  const entries = Object.values(await response.json());
  const files = entries.flatMap(({ file, css = [], assets = [] }) => [
    file,
    ...css,
    ...assets,
  ]);
  const cache = await caches.open(CACHE);
  await cache.addAll(['/', ...new Set(files.map((file) => `/${file}`))]);
}

async function removeOldVersions() {
  const names = await caches.keys();
  await Promise.all(
    names.filter((name) => name !== CACHE).map((name) => caches.delete(name)),
  );
}

async function savedFirst(request) {
  return (await caches.match(request)) ?? fetch(request);
}

/** Свежий ответ, а если сервер молчит, последний сохранённый. */
async function freshFirst(request, key) {
  const cache = await caches.open(CACHE);
  try {
    const response = await fetch(request, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (response.ok) await cache.put(key, response.clone());
    if (response.status < 500) return response;
    return (await readSaved(cache, key)) ?? response;
  } catch (error) {
    const saved = await readSaved(cache, key);
    if (saved) return saved;
    throw error;
  }
}

/** Пометка x-saved говорит сайту, что связи нет. */
async function readSaved(cache, key) {
  const saved = await cache.match(key);
  if (!saved) return null;
  const headers = new Headers(saved.headers);
  headers.set('x-saved', 'yes');
  return new Response(saved.body, { headers });
}
