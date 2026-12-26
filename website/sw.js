/* Pictures · Service Worker: Mitteilungen, Grundgerüst ohne Internet, Puffer für zuletzt Angesehenes.
   Die Version setzt das Hochladen ein (wie ?v= in index.html); daran erkennt die App auch neue Fassungen. */
const VERSION = 'dev';
const HUELLE = `huelle-${VERSION}`;
const V = `?v=${VERSION}`;
const GERUEST = ['./', `assets/app.css${V}`, `assets/app.js${V}`, `assets/verwaltung.css${V}`, `assets/verwaltung.js${V}`,
  'assets/fonts/urbanist-latin.woff2', 'assets/fonts/urbanist-latin-ext.woff2', 'assets/geo/land.json', 'assets/geo/laender.json',
  'assets/favicon.svg', 'assets/icon-192.png', 'manifest.webmanifest'];

/* Puffer nur in der installierten App (die App meldet sich mit „puffern“) */
const TAGE = 30, FRIST = TAGE * 86400000;
const GRENZE = { fotos: 300, kacheln: 1500 }; // große Ansichten und kleine Vorschaubilder

self.addEventListener('install', e => e.waitUntil((async () => {
  const c = await caches.open(HUELLE);
  await Promise.all(GERUEST.map(async u => {
    const r = await fetch(u, { cache: u === './' || u.includes('?v=') ? 'reload' : 'no-cache' });
    if (!r.ok) throw new Error(u);
    // während eines Updates kann noch die alte Startseite kommen: dann später erneut installieren
    if (u === './' && !(await r.clone().text()).includes(`app.js${V}`)) throw new Error('Startseite passt nicht zur Version');
    await c.put(u, r);
  }));
  await self.skipWaiting();
})()));

self.addEventListener('activate', e => e.waitUntil((async () => {
  // die vorige Fassung bleibt liegen, falls noch eine Seite damit offen ist
  const alte = (await caches.keys()).filter(k => k.startsWith('huelle-') && k !== HUELLE);
  await Promise.all(alte.slice(0, -1).map(k => caches.delete(k)));
  await self.clients.claim();
})()));

/* ---------- Merkzettel: wann wurde welches Bild zuletzt gezeigt? ---------- */

let merk = null, sichern = null;
const ORT = 'merkzettel.json';
async function merkLesen() {
  if (!merk) {
    let m = null;
    try { const r = await (await caches.open('merk')).match(ORT); if (r) m = await r.json(); } catch { /* neu anfangen */ }
    merk = merk || m || { an: false, zeit: {} };
  }
  return merk;
}
function merkSichern() {
  sichern = sichern || new Promise(ok => setTimeout(ok, 1200)).then(async () => {
    sichern = null;
    const m = await merkLesen();
    if (!m.an) return;
    await aufraeumen(m);
    await (await caches.open('merk')).put(ORT, new Response(JSON.stringify(m), { headers: { 'Content-Type': 'application/json' } }));
  }).catch(() => {});
  return sichern;
}
const fach = url => { const g = Number((/-(\d+)\.\w+$/.exec(new URL(url).pathname) || [])[1] || 0); return g > 2560 ? null : g > 800 ? 'fotos' : 'kacheln'; };
async function aufraeumen(m, halb = false) {
  const alt = Date.now() - FRIST;
  for (const [name, grenze] of Object.entries(GRENZE)) {
    const liste = Object.entries(m.zeit).filter(([u]) => fach(u) === name).sort((a, b) => b[1] - a[1]);
    const bleibt = halb ? Math.floor(liste.length / 2) : grenze;
    const weg = liste.filter(([, t], i) => i >= bleibt || t < alt);
    if (!weg.length) continue;
    const c = await caches.open(name);
    for (const [u] of weg) { await c.delete(u); delete m.zeit[u]; }
  }
}
async function leeren(ganz) {
  await Promise.all(['fotos', 'kacheln', 'daten', ...(ganz ? ['merk'] : [])].map(k => caches.delete(k)));
  merk = { an: ganz ? false : !!(merk && merk.an), zeit: {} };
}

self.addEventListener('message', e => {
  const d = e.data || {};
  if (d.art === 'puffern') {
    e.waitUntil((async () => {
      (await merkLesen()).an = true;
      // der erste Aufruf lief noch am Service Worker vorbei: Daten gleich dazulegen
      const c = await caches.open('daten');
      if (d.daten && !(await c.match(d.daten))) { const r = await fetch(d.daten, { cache: 'no-cache' }); if (istJson(r)) await datenLegen(d.daten, r); }
      await merkSichern();
    })().catch(() => {}));
  }
  if (d.art === 'leeren') e.waitUntil(leeren(true).then(() => { if (e.ports[0]) e.ports[0].postMessage('ok'); }));
});

/* ---------- Anfragen ---------- */

const warte = ms => new Promise(ok => setTimeout(ok, ms));
const istJson = r => r.ok && /json/.test(r.headers.get('Content-Type') || '');
const mitKopf = async (r, kopf) => { const k = new Headers(r.headers); for (const [n, w] of Object.entries(kopf)) k.set(n, w); return new Response(await r.blob(), { status: 200, headers: k }); };
async function datenLegen(url, r) { await (await caches.open('daten')).put(url, await mitKopf(r, { 'X-Zeit': String(Date.now()) })); }

/* Startseite: frisch, bei fehlender oder zäher Verbindung aus dem Grundgerüst */
async function seite(req) {
  const da = await (await caches.open(HUELLE)).match('./');
  if (!da) return fetch(req);
  const netz = fetch(req).then(r => (r.status >= 500 ? da : r), () => da);
  return Promise.race([netz, warte(4000).then(() => da)]);
}

async function programm(req) {
  const c = await caches.open(HUELLE);
  const da = await c.match(req.url) || await caches.match(req.url);
  if (da) return da;
  try {
    const r = await fetch(req), v = new URL(req.url).searchParams.get('v');
    if (r.status === 200 && (v === null || v === VERSION)) await c.put(req.url, r.clone()).catch(() => {});
    return r;
  } catch (err) {
    const alt = await c.match(req.url, { ignoreSearch: true });
    if (alt) return alt;
    throw err;
  }
}

/* Alben und Routen: immer frisch, sonst der letzte Stand. X-Puffer sagt der App, warum */
async function daten(e) {
  const url = e.request.url, m = await merkLesen(), c = await caches.open('daten');
  const alt = m.an ? await c.match(url) : null;
  const gut = alt && Date.now() - Number(alt.headers.get('X-Zeit')) < FRIST ? alt : null;
  const puffer = grund => mitKopf(gut, { 'X-Puffer': grund });
  const netz = fetch(e.request).then(async r => {
    if (istJson(r)) { if (m.an) await datenLegen(url, r.clone()).catch(() => {}); return r; }
    // Freigabe beendet oder Konto abgemeldet: auch hier nichts mehr zeigen
    if (r.status === 404) { if (alt) { await leeren(false); await merkSichern(); } return r; }
    return gut ? puffer(r.ok ? 'netz' : 'server') : r;
  }, err => { if (gut) return puffer('netz'); throw err; });
  e.waitUntil(netz.catch(() => {}));
  return gut ? Promise.race([netz, warte(3000).then(() => puffer('langsam'))]) : netz;
}

async function bild(e) {
  const url = e.request.url, name = fach(url), m = await merkLesen();
  if (!m.an || !name) return fetch(e.request);
  const c = await caches.open(name), da = await c.match(url);
  if (da) { m.zeit[url] = Date.now(); e.waitUntil(merkSichern()); return da; }
  try {
    const r = await fetch(e.request);
    if (r.status === 200 && /^image\//.test(r.headers.get('Content-Type') || '')) {
      const kopie = r.clone();
      e.waitUntil(c.put(url, kopie).then(() => { m.zeit[url] = Date.now(); }, () => aufraeumen(m, true)).then(merkSichern));
    }
    return r;
  } catch (err) {
    // dasselbe Foto in einer anderen Größe, am liebsten die größte
    const stamm = url.replace(/-\d+\.\w+$/, '-');
    const groesse = u => Number(/-(\d+)\.\w+$/.exec(u)[1]);
    for (const u of Object.keys(m.zeit).filter(x => x.startsWith(stamm)).sort((a, b) => groesse(b) - groesse(a))) {
      const r = await caches.match(u);
      if (r) return r;
    }
    throw err;
  }
}

const BASIS = new URL('./', self.location).pathname;
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== self.location.origin || !u.pathname.startsWith(BASIS)) return;
  const p = u.pathname.slice(BASIS.length);
  if (e.request.mode === 'navigate') { if (p === '' || p === 'index.html' || /^[A-Za-z0-9_-]{24,64}$/.test(p)) e.respondWith(seite(e.request)); return; }
  if (/^data\/.*\.json$/.test(p)) e.respondWith(daten(e));
  else if (p.startsWith('media/')) e.respondWith(bild(e));
  else if (p.startsWith('assets/') || p === 'manifest.webmanifest') e.respondWith(programm(e.request));
  // alles unter admin/ geht immer direkt an den Server
});

/* ---------- Mitteilungen ---------- */

self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { text: e.data ? e.data.text() : '' }; }
  const arbeit = [self.registration.showNotification(d.titel || 'Pictures', {
    body: d.text || '',
    icon: 'assets/icon-192.png',
    badge: 'assets/icon-192.png',
    tag: d.tag || undefined,
    data: { url: d.url || './' },
  })];
  // Zahl am App-Symbol
  if (typeof d.badge === 'number' && self.navigator && 'setAppBadge' in self.navigator) {
    arbeit.push(d.badge > 0 ? self.navigator.setAppBadge(d.badge) : self.navigator.clearAppBadge());
  }
  e.waitUntil(Promise.all(arbeit).catch(() => {}));
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  const ziel = new URL((e.notification.data && e.notification.data.url) || './', self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(liste => {
    for (const c of liste) {
      if ('focus' in c) { if ('navigate' in c) c.navigate(ziel); return c.focus(); }
    }
    return self.clients.openWindow(ziel);
  }));
});
