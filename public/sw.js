/**
 * Lets the game run without a connection. It is only installed for somebody who asked for an
 * offline copy (src/ui/offline.ts), which fills the cache this reads from.
 *
 * With a connection the page always comes from the site, so nobody is held on an old build.
 * Without one, the page and everything it asks for come from the copy, which is of one single build.
 */
const CACHE = 'offline-copy';
const LIST = '/offline-files.json';
/** Kept once the page came from the copy, because a worker forgets everything between requests. */
const FROM_COPY = '/from-copy';
/** Milliseconds a connection that is there but dead may hold up the start. */
const PATIENCE = 5000;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const { origin, pathname } = new URL(request.url);
  if (request.method !== 'GET' || origin !== self.location.origin || pathname === LIST) return;
  if (request.mode === 'navigate') {
    if (pathname === '/' || pathname === '/index.html') event.respondWith(page(request));
  } else event.respondWith(file(request, pathname));
});

/** A file of the copy. Those under /assets have their contents in their name already. */
async function kept(path) {
  const cache = await caches.open(CACHE);
  if (path.startsWith('/assets/')) return cache.match(path);
  const list = await (await cache.match(LIST))?.json();
  return list?.[path] && cache.match(`${path}?${list[path][0]}`);
}

async function page(request) {
  const cache = await caches.open(CACHE);
  const site = fetch(request).then((response) => {
    if (response.status >= 500) throw new Error(`The site answered ${response.status}`);
    return response;
  });
  const late = new Promise((_, reject) => setTimeout(reject, PATIENCE, new Error('Too slow')));
  try {
    const response = await Promise.race([site, late]);
    await cache.delete(FROM_COPY);
    return response;
  } catch {
    const copy = await kept('/index.html');
    if (!copy) return site;
    await cache.put(FROM_COPY, new Response());
    return copy;
  }
}

async function file(request, path) {
  const cache = await caches.open(CACHE);
  if (path.startsWith('/assets/') || (await cache.match(FROM_COPY))) {
    const copy = await kept(path);
    return copy ? part(request, copy) : fetch(request);
  }
  try {
    return await fetch(request);
  } catch (error) {
    const copy = await kept(path);
    if (copy) return part(request, copy);
    throw error;
  }
}

/** A film is asked for in pieces, and cannot go back to its start without them. */
async function part(request, response) {
  const range = /^bytes=(\d+)-(\d*)$/.exec(request.headers.get('range') ?? '');
  if (!range) return response;
  const whole = await response.blob();
  const from = Number(range[1]);
  const to = Math.min(range[2] ? Number(range[2]) : Infinity, whole.size - 1);
  if (from > to) return new Response(null, { status: 416 });
  return new Response(whole.slice(from, to + 1), {
    status: 206,
    headers: {
      'Content-Type': response.headers.get('Content-Type') ?? '',
      'Content-Range': `bytes ${from}-${to}/${whole.size}`,
    },
  });
}
