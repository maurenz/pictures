/* Foto-Portfolio · Verwaltung – wird von der Website in den Einstellungen nachgeladen (Unterseiten) */
import { geoOrthographic, geoPath } from 'd3-geo';
import { feature, merge } from 'topojson-client';
import { exifLesen } from './exif.js';
import { netzGrund, netzSeite, netzText } from './netz.js';
import { feder, fortschrittRing, gedrueckt, gummi, halteBalken, halteSymbol, jetztAusfuehren, klappen, mitAuge, mitRing, rueckgaengig, rutschen, segmentFlaeche, tempoMesser, ziehSchalter } from './bewegung.js';

const MON = ['JAN', 'FEB', 'MÄR', 'APR', 'MAI', 'JUN', 'JUL', 'AUG', 'SEP', 'OKT', 'NOV', 'DEZ'];
const MONATE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const TYP_NAME = { ort: 'Ort', region: 'Region', land: 'Land' };
const STATUS_NAME = { entwurf: 'Entwurf', link: 'Mit Link', online: 'Online' };
const VERKEHR_NAME = { '': '–', flug: 'Flug', zug: 'Zug', auto: 'Auto', faehre: 'Fähre', bus: 'Bus', rad: 'Rad', fuss: 'Zu Fuß' };
const KANTE = 4096; // längste Kante beim Hochladen (Server erzeugt daraus Zoom- und Anzeigestufen)

const S = 'fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"';
const ICON = {
  links: `<svg width="22" height="22" viewBox="0 0 24 24" ${S}><path d="M15 5l-7 7 7 7"/></svg>`,
  stern: `<svg width="18" height="18" viewBox="0 0 24 24" stroke-width="1.3" stroke-linejoin="round" aria-hidden="true"><path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.8z"/></svg>`,
  griff: `<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="9" cy="6" r="1.6"/><circle cx="15" cy="6" r="1.6"/><circle cx="9" cy="12" r="1.6"/><circle cx="15" cy="12" r="1.6"/><circle cx="9" cy="18" r="1.6"/><circle cx="15" cy="18" r="1.6"/></svg>`,
  zu: `<svg width="16" height="16" viewBox="0 0 24 24" ${S}><path d="M6 6l12 12"/><path d="M18 6 6 18"/></svg>`,
  notiz: `<svg width="20" height="20" viewBox="0 0 24 24" ${S}><path d="M5 5.5h14a1.5 1.5 0 0 1 1.5 1.5v8.5A1.5 1.5 0 0 1 19 17h-8l-4.5 3.2V17H5a1.5 1.5 0 0 1-1.5-1.5V7A1.5 1.5 0 0 1 5 5.5z"/><path d="M8 10h8M8 13h5"/></svg>`,
  teilen: `<svg width="22" height="22" viewBox="0 0 24 24" ${S}><path d="M8.5 9.5H7A1.5 1.5 0 0 0 5.5 11v8A1.5 1.5 0 0 0 7 20.5h10a1.5 1.5 0 0 0 1.5-1.5v-8A1.5 1.5 0 0 0 17 9.5h-1.5"/><path d="M12 14.5V3.5"/><path d="M8.6 6.8 12 3.4l3.4 3.4"/></svg>`,
  muell: `<svg width="22" height="22" viewBox="0 0 24 24" ${S}><path d="M4 7h16"/><path d="M9.5 7V4.8h5V7"/><path d="M6.5 7l.9 12.2h9.2L17.5 7"/><path d="M10.3 10.5v5.5M13.7 10.5v5.5"/></svg>`,
};

/* ---------- Zeile nach links wischen: Aktionen dahinter (Teilen, Löschen) ---------- */

let WISCH_ZU = null;
document.addEventListener('touchstart', e => {
  if (WISCH_ZU && !(e.target instanceof Element && e.target.closest('.wisch.offen'))) WISCH_ZU();
}, { passive: true });

const HALTEN = 1400; // so lange muss „Löschen“ gedrückt bleiben

/* Zeile einer Liste: nach links wischen, dahinter liegt „Teilen“. Gelöscht wird überall nur auf der Seite selbst, ganz unten. */
function wischZeile(zeile, { label, tat }) {
  const knoepfe = h('div', { class: 'wisch-knoepfe' },
    h('button', { type: 'button', class: 'wisch-knopf teilen', 'aria-label': label, onclick: () => { zu(); tat(); } }, h('span', { icon: 'teilen' }), h('span', { text: 'Teilen' })));
  const wrap = h('div', { class: 'wisch' }, knoepfe, zeile);
  const BREITE = 92;
  let start = null, offen = false, aktiv = false, gewischt = false, t = null;
  const f = feder(x => {
    zeile.style.transform = Math.abs(x) > 0.05 ? `translateX(${x.toFixed(1)}px)` : '';
    knoepfe.style.width = `${Math.max(BREITE, -x)}px`;
  });
  knoepfe.style.width = `${BREITE}px`;
  const zu = (v = 0) => { offen = false; wrap.classList.remove('offen'); f.nach(0, { k: 300, z: 0.72, v }); if (WISCH_ZU === zu) WISCH_ZU = null; };
  wrap.addEventListener('touchstart', e => {
    if (e.touches.length !== 1) { start = null; return; }
    start = { x: e.touches[0].clientX, y: e.touches[0].clientY, basis: offen ? -BREITE : 0 };
    t = tempoMesser();
    aktiv = false;
  }, { passive: true });
  wrap.addEventListener('touchmove', e => {
    if (!start) return;
    const x = e.touches[0].clientX - start.x, y = e.touches[0].clientY - start.y;
    if (!aktiv) {
      if (Math.abs(y) > 8 && Math.abs(y) > Math.abs(x)) { start = null; return; } // senkrecht: scrollen
      if (Math.abs(x) < 8) return;
      if (!offen && x > 0) { start = null; return; } // nach rechts: Zurück-Geste der Seite
      aktiv = true;
      if (WISCH_ZU && WISCH_ZU !== zu) WISCH_ZU();
    }
    t.neu(e.touches[0].clientX);
    const ziel = Math.min(0, start.basis + x);
    // Gummiband: über die Knöpfe hinaus gibt die Zeile immer weniger nach
    f.setze(ziel < -BREITE ? -BREITE + gummi(ziel + BREITE, 110) : ziel);
    if (e.cancelable) e.preventDefault();
    e.stopPropagation();
  }, { passive: false });
  const ende = () => {
    if (!start) return;
    const war = aktiv, war0 = offen, v = Math.max(-1200, Math.min(1200, t.wert()));
    start = null; aktiv = false;
    if (!war) return;
    gewischt = true;
    setTimeout(() => { gewischt = false; }, 350);
    if (v < 350 && (f.x < (war0 ? 46 - BREITE : -46) || v < -350)) { offen = true; wrap.classList.add('offen'); f.nach(-BREITE, { k: 300, z: 0.62, v }); WISCH_ZU = zu; }
    else zu(v);
  };
  wrap.addEventListener('touchend', ende);
  wrap.addEventListener('touchcancel', ende);
  // Antippen nach dem Wischen oder bei offener Zeile: nur schließen
  zeile.addEventListener('click', e => { if (offen || gewischt) { e.preventDefault(); e.stopPropagation(); if (offen) zu(); } }, true);
  return wrap;
}

/* Alben, Routen und Fotos verschwinden sofort aus der Anzeige, gelöscht wird erst nach Ablauf von „Rückgängig“.
   Bis dahin blendet api('daten') sie aus, damit sie beim Neuladen einer Liste nicht wieder auftauchen. */
const AUSSTEHEND = new Set();
const fotosOhne = a => (AUSSTEHEND.size ? { ...a, fotos: a.fotos.filter(f => !AUSSTEHEND.has(`foto-${a.nr}-${f.nr}`)) } : a);
function ohneAusstehende(d) {
  if (!AUSSTEHEND.size) return d;
  return { ...d, alben: d.alben.filter(a => !AUSSTEHEND.has(`album-${a.nr}`)).map(fotosOhne), reisen: (d.reisen || []).filter(x => !AUSSTEHEND.has(`reise-${x.nr}`)) };
}
function loeschenMitAusweg({ schluessel, text, senden, zurueck }) {
  jetztAusfuehren();
  AUSSTEHEND.add(schluessel);
  rueckgaengig({
    text,
    tat: async () => { await senden(); AUSSTEHEND.delete(schluessel); },
    zurueck: () => { AUSSTEHEND.delete(schluessel); zurueck(); },
    fehler: err => meldung(`Nicht gelöscht: ${err.message}`, 'fehler'),
  });
}

/* art: 'album' oder 'reise' (heißt in der Oberfläche Route). Aufruf aus dem Editor */
function eintragLoeschen(art, x) {
  const feldName = art === 'album' ? 'alben' : 'reisen';
  const stelle = (STAND[feldName] || []).findIndex(e => e.nr === x.nr), eintrag = STAND[feldName][stelle] || x;
  loeschenMitAusweg({
    schluessel: `${art}-${x.nr}`,
    text: `${art === 'album' ? 'Album' : 'Route'} „${x.titel}“ gelöscht`,
    senden: async () => { await api(`${art}_loeschen`, { daten: { nr: x.nr }, bleibt: true }); },
    zurueck: () => {
      if (!STAND[feldName].some(e => e.nr === x.nr)) STAND[feldName].splice(Math.max(0, stelle), 0, eintrag);
      if (AKTUELL && AKTUELL.seite === feldName) zeigen(ZIEL, AKTUELL);
    },
  });
  STAND[feldName] = STAND[feldName].filter(e => e.nr !== x.nr);
}

/* Löschen, überall gleich: Balken ganz unten auf der Seite gedrückt halten, bis er rot gefüllt ist. klein: für Tabellen und Listen */
function loeschBalken(text, frage, tat, { klein = false, label = text } = {}) {
  const k = h('button', { type: 'button', class: `loesch-balken${klein ? ' klein' : ''}`, 'aria-label': `${label}, gedrückt halten` });
  const b = halteBalken(k, () => [klein ? null : h('span', { icon: 'muell' }), h('span', { text })].filter(Boolean));
  b.leeren();
  gedrueckt(k, HALTEN, {
    start() { k.classList.add('haelt'); b.fuellen(HALTEN); },
    abbruch(kurz) { k.classList.remove('haelt'); b.leeren(); if (kurz) meldung(`Zum ${text === 'Zurückziehen' ? text : 'Löschen'} gedrückt halten.`); },
    fertig() { k.classList.remove('haelt'); b.leeren(); tat(); },
  });
  k.addEventListener('click', e => { if (e.detail === 0 && confirm(frage)) tat(); });
  return k;
}

function albumTeilen(a) {
  const P = window.Pictures;
  if (!a.fotos.length) { meldung('Das Album hat noch keine Fotos.', 'fehler'); return; }
  if (a.status === 'online') { P.teilen(a.titel, `#/album/${a.nr}`); return; }
  if (a.status !== 'link') { meldung('Das Album ist noch ein Entwurf. Zum Teilen auf „Online“ oder „Mit Link“ stellen.', 'fehler'); return; }
  const links = (STAND.freigaben || []).filter(f => f.aktiv && f.alben.includes(a.nr));
  if (links.length === 1) P.teilen(a.titel, `#/album/${a.nr}`, `?f=${links[0].token}`);
  else meldung(links.length ? 'Das Album gehört zu mehreren Links. Unter „Freigaben“ den passenden kopieren.' : 'Das Album ist keinem aktiven Link zugeordnet. Unter „Freigaben“ den Haken setzen.', 'fehler');
}

function routeTeilen(r) {
  if (!r.stopps.length) { meldung('Die Route hat noch keine Stopps.', 'fehler'); return; }
  if (r.status === 'online') { window.Pictures.teilen(r.titel, `#/reise/${r.nr}`); return; }
  if (r.status !== 'link') { meldung('Die Route ist noch ein Entwurf. Zum Teilen auf „Online“ oder „Mit Link“ stellen.', 'fehler'); return; }
  const links = (STAND.freigaben || []).filter(f => f.aktiv && (f.reisen || []).includes(r.nr));
  if (links.length === 1) window.Pictures.teilen(r.titel, `#/reise/${r.nr}`, `?f=${links[0].token}`);
  else meldung(links.length ? 'Die Route gehört zu mehreren Links. Unter „Freigaben“ den passenden kopieren.' : 'Die Route ist keinem aktiven Link zugeordnet. Unter „Freigaben“ den Haken setzen.', 'fehler');
}

/* ---------- Hilfen ---------- */

function h(tag, attrs = {}, ...kinder) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k === 'icon') el.innerHTML = ICON[v];
    else if (k === 'style') Object.assign(el.style, v);
    else if (k === 'value') el.value = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kind of kinder.flat()) if (kind !== null && kind !== undefined && kind !== false) el.append(kind);
  return el;
}
const pad = (n, l) => String(n).padStart(l, '0');
let CSRF = '';
let STAND = { alben: [], einstellungen: {} };
let ungespeichert = false;
let sofortSpeichern = null, darfAuffrischen = null;
const nummerText = nr => { const n = STAND.nummern && STAND.nummern[nr]; return n ? pad(n, 2) : '–'; };

class ApiFehler extends Error {
  constructor(text, code) { super(text); this.code = code; }
}

/* Laufende Speicherungen: neue Daten erst holen, wenn sie durch sind, sonst zeigt die nächste Seite den alten Stand */
const SPEICHERT = new Set();
/* nur Felder senden, die hier geändert wurden – sonst überschreibt ein Gerät mit altem Stand z. B. den Status */
const nurGeaendert = (neu, basis, felder) => Object.fromEntries(felder.filter(k => !basis || JSON.stringify(neu[k] ?? null) !== JSON.stringify(basis[k] ?? null)).map(k => [k, neu[k]]));

async function api(aktion, { daten, methode, query, bleibt = false } = {}) {
  const url = `admin/api.php?aktion=${aktion}${query ? `&${new URLSearchParams(query)}` : ''}`;
  const opt = { method: methode || (daten ? 'POST' : 'GET'), headers: { 'X-CSRF': CSRF }, credentials: 'same-origin', cache: 'no-store' };
  if (daten) { opt.headers['Content-Type'] = 'application/json'; opt.body = JSON.stringify(daten); }
  if (bleibt) opt.keepalive = true; // läuft zu Ende, auch wenn die Seite gerade geschlossen wird
  if (aktion === 'daten') while (SPEICHERT.size) await Promise.allSettled([...SPEICHERT]);
  let r;
  const lauf = fetch(url, opt);
  if (['album_speichern', 'reise_speichern'].includes(aktion)) { SPEICHERT.add(lauf); lauf.catch(() => {}).finally(() => SPEICHERT.delete(lauf)); }
  try { r = await lauf; } catch { throw new ApiFehler(netzText(), 0); }
  let j = null;
  try { j = await r.json(); } catch { /* leer */ }
  if (!r.ok || !j || !j.ok) {
    if (r.status === 401) { setTimeout(() => zeigen(ZIEL, AKTUELL), 50); }
    // Antwort ohne unser Format: Störung auf dem Server oder die Anmeldeseite eines WLANs
    throw new ApiFehler((j && j.fehler) || netzText(r.status), j ? r.status : r.ok ? 0 : r.status);
  }
  return aktion === 'daten' ? ohneAusstehende(j) : j;
}

function hochladenEinmal(nr, blob, exif, kennung, fortschritt) {
  return new Promise((ok, nein) => {
    const fd = new FormData();
    fd.append('nr', nr);
    fd.append('exif', JSON.stringify(exif));
    fd.append('kennung', JSON.stringify(kennung));
    fd.append('bild', blob, 'bild.jpg');
    const x = new XMLHttpRequest();
    x.open('POST', 'admin/api.php?aktion=foto_hochladen');
    x.setRequestHeader('X-CSRF', CSRF);
    x.upload.onprogress = e => { if (e.lengthComputable) fortschritt(e.loaded / e.total); };
    x.onload = () => {
      let j = null;
      try { j = JSON.parse(x.responseText); } catch { /* leer */ }
      if (x.status === 200 && j && j.ok) ok(j.foto);
      else nein(new Error((j && j.fehler) || `Fehler ${x.status}`));
    };
    x.onerror = () => { const f = new Error('Verbindung unterbrochen.'); f.netz = true; nein(f); };
    x.ontimeout = x.onerror;
    x.timeout = 120000;
    x.send(fd);
  });
}

async function hochladen(nr, blob, exif, kennung, fortschritt) {
  try {
    return await hochladenEinmal(nr, blob, exif, kennung, fortschritt);
  } catch (err) {
    if (!err.netz) throw err;
    // bei Verbindungsabbruch einmal automatisch neu versuchen
    await new Promise(r => setTimeout(r, 1500));
    return hochladenEinmal(nr, blob, exif, kennung, fortschritt);
  }
}

/* Kennungen eines Fotos: Prüfsumme der Datei und (falls vorhanden) Aufnahmezeit + Kamera + Größe */
async function kennungen(datei, exif, w, h) {
  const liste = [];
  try {
    if (crypto.subtle) {
      const teil = datei.size > 30 * 1024 * 1024 ? datei.slice(0, 8 * 1024 * 1024) : datei;
      const hash = await crypto.subtle.digest('SHA-256', await teil.arrayBuffer());
      liste.push(`sha:${[...new Uint8Array(hash)].slice(0, 16).map(b => b.toString(16).padStart(2, '0')).join('')}:${datei.size}`);
    }
  } catch { /* ohne Prüfsumme */ }
  if (!liste.length) liste.push(`datei:${datei.name}:${datei.size}:${datei.lastModified}`);
  if (exif.datum) liste.push(`exif:${exif.datum}:${exif.subsek || ''}:${exif.kamera || ''}:${Math.max(w, h)}x${Math.min(w, h)}`);
  return liste;
}

let meldungTimer = null;
function meldung(text, art = 'info') {
  let el = document.querySelector('.meldung');
  if (!el) { el = h('div', { class: 'meldung', role: 'status' }); document.body.append(el); }
  el.textContent = text;
  el.className = `meldung an ${art}`;
  clearTimeout(meldungTimer);
  meldungTimer = setTimeout(() => el.classList.remove('an'), art === 'fehler' ? 6000 : 2600);
}

/* ---------- Bild im Browser verkleinern ---------- */

async function dekodieren(datei) {
  if ('createImageBitmap' in window) {
    try { const b = await createImageBitmap(datei, { imageOrientation: 'from-image' }); return { quelle: b, w: b.width, h: b.height }; } catch { /* weiter */ }
  }
  const url = URL.createObjectURL(datei);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return { quelle: img, w: img.naturalWidth, h: img.naturalHeight };
  } catch {
    throw new Error('Dieses Bildformat kann der Browser nicht öffnen. Bitte als JPEG exportieren oder Safari verwenden.');
  } finally { setTimeout(() => URL.revokeObjectURL(url), 10000); }
}

async function verkleinern(datei) {
  const d = await dekodieren(datei);
  const f = Math.min(1, KANTE / Math.max(d.w, d.h));
  const zw = Math.round(d.w * f), zh = Math.round(d.h * f);
  let quelle = d.quelle, qw = d.w, qh = d.h;
  const leinwaende = [];
  // schrittweise halbieren für saubere Verkleinerung großer Originale
  while (qw / 2 >= zw * 1.5) {
    const c = document.createElement('canvas');
    c.width = Math.round(qw / 2); c.height = Math.round(qh / 2);
    const ctx = c.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(quelle, 0, 0, c.width, c.height);
    leinwaende.push(c);
    quelle = c; qw = c.width; qh = c.height;
  }
  const c = document.createElement('canvas');
  c.width = zw; c.height = zh;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(quelle, 0, 0, zw, zh);
  if (d.quelle.close) d.quelle.close();
  const blob = await new Promise(res => c.toBlob(res, 'image/jpeg', 0.88));
  for (const l of [...leinwaende, c]) { l.width = 0; l.height = 0; }
  if (!blob) throw new Error('Bild konnte nicht umgewandelt werden.');
  return { blob, w: d.w, h: d.h };
}

/* ---------- Karte (Vorschau) ---------- */

let WELT = null;
async function welt() {
  if (WELT) return WELT;
  const t = await (await fetch('assets/geo/laender.json')).json();
  WELT = merge(t, t.objects.countries.geometries);
  return WELT;
}
function karte(ort) {
  const box = h('div', { class: 'karte' });
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('aria-hidden', 'true');
  const pfad = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  const punkt = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
  punkt.setAttribute('r', '6');
  svg.append(pfad, punkt);
  const info = h('span', { class: 'karte-info zahl', text: `${Math.abs(ort.lat).toFixed(2).replace('.', ',')}° ${ort.lat >= 0 ? 'N' : 'S'} · ${Math.abs(ort.lon).toFixed(2).replace('.', ',')}° ${ort.lon >= 0 ? 'O' : 'W'} · ${TYP_NAME[ort.typ] || 'Ort'}` });
  box.append(svg, info);
  welt().then(land => {
    const w = box.clientWidth || 340, hh = box.clientHeight || 170;
    svg.setAttribute('viewBox', `0 0 ${w} ${hh}`);
    const k = { land: 1.6, region: 5, ort: 9 }[ort.typ] || 9;
    const p = geoOrthographic().rotate([-ort.lon, -ort.lat]).scale(w * k / 2).translate([w / 2, hh / 2]).clipAngle(90).clipExtent([[-5, -5], [w + 5, hh + 5]]);
    pfad.setAttribute('d', geoPath(p)(land) || '');
    punkt.setAttribute('cx', w / 2);
    punkt.setAttribute('cy', hh / 2);
  }).catch(() => { /* ohne Karte */ });
  return box;
}

/* ---------- Ansichten ---------- */

function seite(...inhalt) {
  if (!ZIEL) return;
  ZIEL.replaceChildren(...inhalt.filter(Boolean));
  // zurück zu einer Liste: an derselben Stelle weiter
  if (ZIEL.parentNode) ZIEL.parentNode.scrollTop = ZIEL.behalten || 0;
  ZIEL.behalten = 0;
}

function feld(label, eingabe, zusatz) {
  const id = `f${Math.random().toString(36).slice(2, 8)}`;
  eingabe.id = id;
  return h('div', { class: 'feld' }, h('label', { for: id }, label, zusatz ? h('span', { class: 'zusatz', text: zusatz }) : null), eingabe.type === 'password' ? mitAuge(eingabe) : eingabe);
}

function knopf(text, onclick, klasse = 'knopf') {
  return h('button', { type: 'button', class: klasse, text, onclick });
}

/* Knopf für Vorgänge am Server: wird zum Ladekreis und zum Haken. pruefen(): Fehlertext oder nichts */
function ringTat(k, arbeit, { danach = null, pruefen = null, bleibt = false } = {}) {
  if (k.dataset.ring) return;
  const mangel = pruefen && pruefen();
  if (mangel) { meldung(mangel, 'fehler'); return; }
  mitRing(k, arbeit, { bleibt }).then(r => { if (danach) danach(r); }, err => meldung(err.message, 'fehler'));
}
const ringKnopf = (text, arbeit, wahl = {}) => h('button', { type: 'button', class: wahl.klasse || 'knopf', text, onclick: e => ringTat(e.currentTarget, arbeit, wahl) });
const pwGleich = (a, b) => () => (a.value !== b.value ? 'Die Passwörter stimmen nicht überein.' : '');

function einrichtenAnsicht() {
  const code = h('input', { type: 'text', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false' });
  const email = h('input', { type: 'email', autocomplete: 'username', inputmode: 'email', autocapitalize: 'off' });
  const pw = h('input', { type: 'password', autocomplete: 'new-password', minlength: '10' });
  const pw2 = h('input', { type: 'password', autocomplete: 'new-password' });
  const los = e => {
    e.preventDefault();
    ringTat(knopfLos, async () => {
      const r = await api('einrichten', { daten: { code: code.value, email: email.value, passwort: pw.value } });
      besitzerMerken(r.besitzer);
      ichMerken(r.ich);
      CSRF = r.csrf;
    }, { pruefen: pwGleich(pw, pw2), bleibt: true, danach: () => zeigen(ZIEL, AKTUELL) });
  };
  const knopfLos = h('button', { type: 'submit', class: 'knopf voll', text: 'Einrichten' });
  seite(h('form', { class: 'login', onsubmit: los },
    h('p', { class: 'kicker', text: 'Verwaltung' }),
    h('h1', { text: 'Einrichten' }),
    h('p', { class: 'hinweis', text: 'Den Einrichtungscode findest du in der Datei EINRICHTUNGSCODE.txt im heruntergeladenen Paket. Wähle danach ein Passwort mit mindestens 10 Zeichen.' }),
    feld('Einrichtungscode', code),
    feld('E-Mail des Admin-Kontos', email),
    feld('Neues Passwort', pw),
    feld('Passwort wiederholen', pw2),
    knopfLos));
  code.focus();
}

function loginAnsicht() {
  const email = h('input', { type: 'email', autocomplete: 'username', inputmode: 'email' });
  const pw = h('input', { type: 'password', autocomplete: 'current-password' });
  const los = e => {
    e.preventDefault();
    ringTat(knopfLos, async () => {
      const r = await api('anmelden', { daten: { email: email.value, passwort: pw.value } });
      besitzerMerken(r.besitzer);
      ichMerken(r.ich);
      CSRF = r.csrf;
    }, { bleibt: true, danach: () => zeigen(ZIEL, AKTUELL) });
  };
  const knopfLos = h('button', { type: 'submit', class: 'knopf voll', text: 'Anmelden' });
  seite(h('form', { class: 'login', onsubmit: los },
    h('h1', { text: 'Anmelden' }),
    h('p', { class: 'hinweis', text: 'Bitte erneut anmelden, um fortzufahren.' }),
    feld('E-Mail', email),
    feld('Passwort', pw),
    knopfLos));
  email.focus();
}

function navigation() { return null; }

const istAdmin = () => !!(STAND.ich && STAND.ich.rolle === 'admin');
// der Admin sieht die Inhalte aller Personen: dazu, von wem sie sind
const vonText = x => (istAdmin() && x.vonName && x.nutzer !== STAND.ich.id ? ` · ${x.vonName}` : '');

async function listeAnsicht() {
  try { const d = await api('daten'); STAND = d; } catch { /* mit vorhandenem Stand */ }
  const pos = new Map((STAND.reihenfolge || []).map((nr, i) => [nr, i]));
  const alben = [...STAND.alben].sort((a, b) => (pos.has(a.nr) && pos.has(b.nr) ? pos.get(b.nr) - pos.get(a.nr) : (b.jahr - a.jahr) || (b.monat - a.monat) || (b.nr - a.nr)));
  const liste = h('div', { class: 'liste' });
  if (!alben.length) liste.append(h('p', { class: 'vw-leer', text: 'Noch keine Alben. Lege das erste an.' }));
  for (const a of alben) {
    const zeile = h('a', { class: 'zeile', href: `#/einstellungen/album/${a.nr}` },
      h('span', { class: 'nr zahl', text: nummerText(a.nr) }),
      h('span', { class: 'mitte' },
        h('span', { class: 'titel', text: a.titel }),
        h('span', { class: 'unter zahl', text: `${MON[a.monat - 1]} ${a.jahr} · ${a.fotos.length} ${a.fotos.length === 1 ? 'Foto' : 'Fotos'}${a.ort ? '' : ' · ohne Ort'}${vonText(a)}` })),
      h('span', { class: `status ${a.status}${a.status === 'link' && statusText(a) === 'Zuordnen' ? ' offen' : ''}`, text: statusText(a) }));
    const w = wischZeile(zeile, { label: `Album „${a.titel}“ teilen`, tat: () => albumTeilen(a) });
    liste.append(w);
  }
  seite(
    h('header', { class: 'vw-kopf' },
      h('div', { class: 'kopfzeile' }, h('h1', { text: 'Alben' }), istAdmin() ? null : h('a', { class: 'knopf', href: '#/einstellungen/album/neu', text: '+ Neues Album' }))),
    liste,
    navigation('alben'));
}

/* Status in der Liste; bei „Mit Link“ auch, in wie vielen Freigaben das Album steckt */
function statusText(a) {
  if (a.status === 'online') return a.fotos.length ? 'Online' : 'Online, ohne Fotos';
  if (a.status === 'link') {
    const namen = (STAND.freigaben || []).filter(f => f.alben.includes(a.nr)).map(f => f.name + (f.aktiv ? '' : ' (aus)'));
    return namen.length ? namen.join(', ') : 'Zuordnen';
  }
  return 'Entwurf';
}

/* Runder Speicherstatus neben „Vorschau“: kreist beim Bearbeiten, zeichnet nach dem Speichern einen grünen Haken.
   Mehrere Vorgänge (Angaben, Fotos, Reihenfolge) laufen zusammen: fertig erst, wenn keiner mehr offen ist. */
function speicherRing(antippen) {
  const el = h('button', { type: 'button', class: 'speicher-ring', onclick: antippen });
  el.innerHTML = '<svg viewBox="0 0 52 52" aria-hidden="true"><circle class="r-grund" cx="26" cy="26" r="24.5"/><circle class="r-bogen" cx="26" cy="26" r="24.5" pathLength="100"/><path class="r-haken" pathLength="100" d="M17.5 26.8 23.4 32.6 34.8 20.6"/><path class="r-fehler" d="M26 17.5v11M26 34v.1"/></svg>';
  const ansage = h('span', { class: 'unsichtbar', role: 'status' });
  const TEXT = { ruht: 'Alles gespeichert', laeuft: 'Wird gespeichert', fertig: 'Gespeichert', fehler: 'Nicht gespeichert, erneut versuchen', fehlt: 'Angaben unvollständig, noch nicht gespeichert' };
  const offen = new Set();
  let seit = 0, fehler = '', zeit = 0;
  const zeigen = z => {
    if (el.dataset.stand === z) return;
    el.dataset.stand = z;
    el.setAttribute('aria-label', TEXT[z]);
    if (z !== 'ruht') ansage.textContent = TEXT[z];
  };
  zeigen('ruht');
  return {
    el, ansage,
    start(was) { clearTimeout(zeit); if (!offen.size) { seit = performance.now(); fehler = ''; } offen.add(was); zeigen('laeuft'); },
    // art: '' = gespeichert, 'fehler' oder 'fehlt'
    ende(was, art = '') {
      offen.delete(was);
      if (art) fehler = art;
      if (offen.size) return;
      clearTimeout(zeit);
      // sehr kurze Vorgänge trotzdem sichtbar machen, sonst flackert der Ring nur
      zeit = setTimeout(() => zeigen(fehler || 'fertig'), Math.max(0, 600 - (performance.now() - seit)));
    },
  };
}

/* Nach dem Erstellen: der Kreis mit dem Haken rückt vom Knopf nach links an seinen Platz, daneben erscheint „Vorschau“ */
let NEU_ERSTELLT = null;
function ankommen(von, ringEl, knopfEl) {
  ringEl.classList.add('angekommen');
  ringEl.dataset.stand = 'fertig';
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const b = ringEl.getBoundingClientRect(), dx = von.left + von.width / 2 - b.left - b.width / 2, dy = von.top + von.height / 2 - b.top - b.height / 2;
  ringEl.style.transform = `translate(${dx}px, ${dy}px)`;
  const f = feder(p => { ringEl.style.transform = p < 1 || p > 1 ? `translate(${(dx * (1 - p)).toFixed(1)}px, ${(dy * (1 - p)).toFixed(1)}px)` : ''; });
  f.nach(1, { k: 130, z: 0.82, rest: 0.002 });
  knopfEl.animate([{ clipPath: 'inset(0 0 0 100% round 99px)', opacity: 0 }, { clipPath: 'inset(0 0 0 0 round 99px)', opacity: 1 }], { duration: 480, delay: 180, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' });
}

function albumAnsicht(nr) {
  const vorhanden = nr ? STAND.alben.find(a => a.nr === nr) : null;
  if (nr && !vorhanden) { location.hash = '#/einstellungen/alben'; return; }
  const jetzt = new Date();
  const a = vorhanden ? structuredClone(vorhanden) : { nr: null, titel: '', ort: null, monat: jetzt.getMonth() + 1, jahr: jetzt.getFullYear(), text: '', status: 'entwurf', fotos: [], titelbild: null };
  ungespeichert = false;
  let timer = null;
  const ring = speicherRing(() => { if (ungespeichert && a.nr) { ring.start('angaben'); speichern(); } });
  const geaendert = () => {
    ungespeichert = true;
    if (!a.nr) return;
    // bestehendes Album: Änderungen automatisch speichern, sobald die Angaben gültig sind
    clearTimeout(timer);
    timer = null;
    const jahrOk = a.jahr >= 1900 && a.jahr <= new Date().getFullYear() + 1;
    if (!a.titel.trim() || !jahrOk) { standEl.textContent = !a.titel.trim() ? 'Titel fehlt' : 'Jahr prüfen'; ring.start('angaben'); ring.ende('angaben', 'fehlt'); return; }
    standEl.textContent = 'Speichert …';
    ring.start('angaben');
    timer = setTimeout(speichern, 700);
  };

  /* Titel */
  const titel = h('input', { type: 'text', maxlength: '80', value: a.titel, oninput: () => { a.titel = titel.value; ueberschrift.textContent = titel.value || 'Neues Album'; geaendert(); } });
  const ueberschrift = h('h1', { text: a.titel || 'Neues Album' });

  /* Ort */
  const ortEingabe = h('input', { type: 'text', autocomplete: 'off', value: a.ort ? a.ort.name : '', placeholder: 'z. B. Kyoto oder Japan', role: 'combobox', 'aria-expanded': 'false', 'aria-autocomplete': 'list' });
  const vorschlaege = h('ul', { class: 'vorschlaege', role: 'listbox', hidden: true });
  const ortAnzeige = h('div', { class: 'ort-anzeige' });
  const ortZeigen = () => {
    ortAnzeige.replaceChildren();
    if (a.ort) {
      ortAnzeige.append(h('p', { class: 'ort-voll', text: a.ort.anzeige || a.ort.name }), karte(a.ort),
        h('button', { type: 'button', class: 'link', text: 'Ort entfernen', onclick: () => { a.ort = null; ortEingabe.value = ''; ortZeigen(); geaendert(); } }));
    }
  };
  let suchTimer = null, suchNr = 0;
  const suchen = async () => {
    const q = ortEingabe.value.trim();
    if (q.length < 2) { vorschlaege.hidden = true; return; }
    const meine = ++suchNr;
    vorschlaege.replaceChildren(h('li', { class: 'laedt', text: 'Suche …' }));
    vorschlaege.hidden = false;
    try {
      const r = await api('ort', { query: { q } });
      if (meine !== suchNr) return;
      vorschlaege.replaceChildren();
      if (!r.treffer.length) vorschlaege.append(h('li', { class: 'laedt', text: 'Kein Treffer' }));
      for (const t of r.treffer) {
        const li = h('li', { role: 'option', tabindex: '0' },
          h('span', { class: 'v-name' }, h('strong', { text: t.name }), t.typ !== 'land' && t.landName ? `, ${t.landName}` : ''),
          h('span', { class: 'v-typ', text: TYP_NAME[t.typ] }));
        const waehlen = () => {
          a.ort = t;
          ortEingabe.value = t.name;
          vorschlaege.hidden = true;
          ortEingabe.setAttribute('aria-expanded', 'false');
          if (!a.titel) { a.titel = t.name; titel.value = t.name; ueberschrift.textContent = t.name; }
          ortZeigen();
          geaendert();
        };
        li.addEventListener('click', waehlen);
        li.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); waehlen(); } });
        vorschlaege.append(li);
      }
      ortEingabe.setAttribute('aria-expanded', 'true');
    } catch (err) { vorschlaege.replaceChildren(h('li', { class: 'laedt', text: err.message })); }
  };
  ortEingabe.addEventListener('input', () => { clearTimeout(suchTimer); suchTimer = setTimeout(suchen, 650); });
  ortEingabe.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); clearTimeout(suchTimer); suchen(); } });
  ortZeigen();

  /* Datum */
  const monat = h('select', { onchange: () => { a.monat = Number(monat.value); geaendert(); } },
    ...MONATE.map((m, i) => h('option', { value: String(i + 1), text: m, selected: a.monat === i + 1 })));
  const jahr = h('input', { type: 'number', inputmode: 'numeric', min: '1900', max: String(jetzt.getFullYear() + 1), value: String(a.jahr), oninput: () => { a.jahr = Number(jahr.value); geaendert(); } });

  /* Text */
  const text = h('textarea', { rows: '3', maxlength: '1200', placeholder: 'Zwei bis drei Sätze zum Album', oninput: () => { a.text = text.value; geaendert(); } });
  text.value = a.text || '';

  /* Status */
  const statusFeld = h('fieldset', { class: 'segment-feld' }, h('legend', { text: 'Status' }), h('div', { class: 'segment' },
    ...['entwurf', 'link', 'online'].map(s => h('label', { class: a.status === s ? 'an' : '' },
      h('input', { type: 'radio', name: 'status', value: s, checked: a.status === s, onchange: () => {
        a.status = s;
        statusFeld.querySelectorAll('label').forEach(l => l.classList.toggle('an', l.querySelector('input').checked));
        flaeche();
        geaendert();
      } }), STATUS_NAME[s]))),
    h('p', { class: 'hinweis', text: 'Mit Link: nur sichtbar für Freigabelinks, die dieses Album enthalten (unter „Freigaben“).' }));
  const flaeche = segmentFlaeche(statusFeld.querySelector('.segment'));

  /* Fotos */
  const raster = h('div', { class: 'raster' });
  const fotoBereich = h('section', { class: 'fotos' });
  const fotosZeichnen = () => {
    raster.replaceChildren();
    a.fotos.forEach((f, k) => raster.append(kachel(f, k)));
    raster.append(uploadKachel());
    fotoKopf.textContent = `Fotos · ${a.fotos.length}`;
  };
  const fotoKopf = h('h2', { class: 'label' });
  const kachel = (f, k) => {
    const loeschen = h('button', { type: 'button', class: 'k-loeschen', 'aria-label': `Foto ${pad(k + 1, 3)} löschen, gedrückt halten`, icon: 'zu' });
    const el = h('div', { class: 'kachel', 'data-nr': f.nr },
      h('img', { class: 'schimmert', src: `media/${a.nr}/${pad(f.nr, 3)}-400.${f.ext}`, alt: '', loading: 'lazy', draggable: 'false' }),
      h('span', { class: 'k-nr zahl', text: pad(k + 1, 3) }),
      h('span', { class: 'k-griff', 'aria-hidden': 'true', icon: 'griff' }),
      loeschen);
    halteSymbol(loeschen, 600, () => fotoWeg(f, el), () => meldung('Zum Löschen gedrückt halten.'), 'Foto löschen?');
    return el;
  };
  /* Nummern und Überschrift nach einer Änderung, ohne die Kacheln neu aufzubauen */
  const nummernNeu = () => {
    raster.querySelectorAll('.kachel[data-nr]').forEach((el, k) => { el.querySelector('.k-nr').textContent = pad(k + 1, 3); });
    fotoKopf.textContent = `Fotos · ${a.fotos.length}`;
    vorschauKnopf.disabled = !a.fotos.length;
  };
  /* Foto verschwindet, die übrigen rutschen zusammen; gelöscht wird erst nach Ablauf von „Rückgängig“ */
  const fotoWeg = (f, el) => {
    const stelle = a.fotos.findIndex(x => x.nr === f.nr), danach = el.nextElementSibling;
    loeschenMitAusweg({
      schluessel: `foto-${a.nr}-${f.nr}`,
      text: 'Foto gelöscht',
      senden: async () => {
        ring.start('foto');
        try {
          const r = await api('foto_loeschen', { daten: { nr: a.nr, foto: f.nr }, bleibt: true });
          a.titelbild = r.album.titelbild;
          syncStand({ ...vorhandenAlbum(), titelbild: a.titelbild });
          ring.ende('foto');
        } catch (err) { ring.ende('foto', 'fehler'); throw err; }
      },
      zurueck: () => {
        if (!a.fotos.some(x => x.nr === f.nr)) a.fotos.splice(Math.min(stelle, a.fotos.length), 0, f);
        syncStand({ ...vorhandenAlbum(), fotos: a.fotos });
        if (raster.isConnected) {
          rutschen(raster.children, () => raster.insertBefore(el, danach && danach.isConnected ? danach : raster.lastElementChild));
          el.animate([{ opacity: 0, scale: 0.8 }, { opacity: 1, scale: 1 }], { duration: 260, easing: 'ease-out' });
          nummernNeu();
        } else if (AKTUELL && AKTUELL.seite === 'album' && AKTUELL.nr === a.nr) zeigen(ZIEL, AKTUELL);
      },
    });
    a.fotos = a.fotos.filter(x => x.nr !== f.nr);
    syncStand({ ...vorhandenAlbum(), fotos: a.fotos });
    rutschen([...raster.children].filter(x => x !== el), () => el.remove());
    nummernNeu();
  };
  const vorhandenAlbum = () => STAND.alben.find(x => x.nr === a.nr) || a;
  const uploadKachel = () => {
    const eingabe = h('input', { type: 'file', accept: 'image/*,.heic,.heif', multiple: true, class: 'unsichtbar' });
    eingabe.addEventListener('change', () => { warteschlange([...eingabe.files]); eingabe.value = ''; });
    return h('label', { class: 'kachel upload' }, eingabe, h('span', { class: 'plus', text: '+' }), h('span', { text: 'Fotos hinzufügen' }));
  };
  let laeuft = false;
  const schlange = [];
  const bekannt = () => new Set(a.fotos.flatMap(f => f.kennung || []));
  const warteschlange = dateien => {
    if (!a.nr) { meldung('Bitte das Album zuerst speichern.', 'fehler'); return; }
    for (const d of dateien) einreihen(d);
    abarbeiten();
  };
  const einreihen = (d, alterPlatz) => {
    const kreis = fortschrittRing();
    const status = h('span', { class: 'k-status', text: 'Wartet …' });
    const platz = h('div', { class: 'kachel laedt' }, kreis.el, status);
    if (alterPlatz) alterPlatz.replaceWith(platz);
    else raster.insertBefore(platz, raster.lastElementChild);
    schlange.push({ d, platz, status, kreis });
  };
  const fehlerKachel = (eintrag, text) => {
    const { d, platz, status, kreis } = eintrag;
    status.textContent = text;
    kreis.stand('fehler');
    platz.classList.add('fehler');
    platz.append(h('span', { class: 'k-aktionen' },
      h('button', { type: 'button', class: 'k-knopf', text: 'Erneut', onclick: () => { einreihen(d, platz); abarbeiten(); } }),
      h('button', { type: 'button', class: 'k-knopf', text: 'Löschen', onclick: () => platz.remove() })));
  };
  const abarbeiten = async () => {
    if (laeuft) return;
    laeuft = true;
    ring.start('upload');
    let fertig = 0, uebersprungen = 0, fehlgeschlagen = 0;
    const inDiesemLauf = new Set();
    while (schlange.length) {
      const eintrag = schlange.shift();
      const { d, platz, status, kreis } = eintrag;
      try {
        status.textContent = 'Vorbereiten …';
        const exif = await exifLesen(d);
        status.textContent = 'Verkleinern …';
        const { blob, w, h: hoehe } = await verkleinern(d);
        const kennung = await kennungen(d, exif, w, hoehe);
        const schon = bekannt();
        if (kennung.some(k => schon.has(k) || inDiesemLauf.has(k))) {
          // bereits hochgeladen: still aussortieren
          platz.remove();
          uebersprungen++;
          continue;
        }
        kennung.forEach(k => inDiesemLauf.add(k));
        status.textContent = 'Lädt …';
        const foto = await hochladen(a.nr, blob, exif, kennung, p => { kreis.wert(p); status.textContent = `${Math.round(p * 100)} %`; });
        a.fotos.push(foto);
        if (!a.titelbild) a.titelbild = foto.nr;
        syncStand({ ...vorhandenAlbum(), fotos: a.fotos, titelbild: a.titelbild, naechstesFoto: foto.nr + 1 });
        // Haken kurz zeigen, dann erscheint das Foto; das nächste lädt währenddessen schon
        status.textContent = '';
        kreis.stand('fertig');
        setTimeout(() => {
          const el = kachel(foto, a.fotos.length - 1);
          platz.replaceWith(el);
          el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 320, easing: 'ease-out' });
          nummernNeu();
        }, 850);
        fotoKopf.textContent = `Fotos · ${a.fotos.length}`;
        vorschauKnopf.disabled = false;
        fertig++;
      } catch (err) {
        fehlgeschlagen++;
        fehlerKachel(eintrag, err.message || 'Fehler beim Hochladen');
      }
    }
    laeuft = false;
    ring.ende('upload', fehlgeschlagen ? 'fehler' : '');
    if (fehlgeschlagen) meldung(`${fertig} hochgeladen, ${fehlgeschlagen} fehlgeschlagen. „Erneut“ antippen zum Wiederholen.`, 'fehler');
    else if (fertig || uebersprungen) meldung('Upload abgeschlossen.');
  };
  sortierbar(raster, async ordnung => {
    const vorher = a.fotos.map(f => f.nr).join();
    if (ordnung.join() === vorher) return;
    await jetztAusfuehren(); // erst einen offenen Löschschritt abschließen
    nummernNeu();
    ring.start('ordnung');
    try {
      const r = await api('reihenfolge', { daten: { nr: a.nr, fotos: ordnung } });
      a.fotos = r.album.fotos;
      syncStand(r.album);
      ring.ende('ordnung');
    } catch (err) { ring.ende('ordnung', 'fehler'); meldung(err.message, 'fehler'); fotosZeichnen(); }
  });
  // Dateien auch per Ziehen ablegen (Desktop)
  fotoBereich.addEventListener('dragover', e => { if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) { e.preventDefault(); fotoBereich.classList.add('ablage'); } });
  fotoBereich.addEventListener('dragleave', () => fotoBereich.classList.remove('ablage'));
  fotoBereich.addEventListener('drop', e => { e.preventDefault(); fotoBereich.classList.remove('ablage'); warteschlange([...e.dataTransfer.files]); });

  fotoBereich.append(...[
    h('div', { class: 'foto-kopf' }, fotoKopf),
    a.nr ? null : h('p', { class: 'hinweis', text: 'Bilder können nach dem Erstellen hinzugefügt werden.' }),
    raster].filter(Boolean));
  if (a.nr) fotosZeichnen(); else fotoKopf.textContent = 'Fotos';

  /* Speichern */
  const standEl = h('span', { class: 'album-nr zahl' });
  const standZeigen = () => { standEl.textContent = a.nr ? `Album ${nummerText(a.nr)} · Gespeichert` : 'Neu'; };
  standZeigen();
  let laeufe = 0;
  const FELDER = ['titel', 'ort', 'monat', 'jahr', 'text', 'status'];
  let basis = vorhanden ? structuredClone(vorhanden) : null; // zuletzt gesendeter Stand
  const speichern = async () => {
    clearTimeout(timer);
    timer = null;
    ring.start('angaben');
    const lauf = ++laeufe; // während des Speicherns weitergetippt: der spätere Lauf meldet das Ergebnis
    const davor = basis, daten = nurGeaendert(a, basis, FELDER);
    if (a.nr) basis = { ...basis, ...structuredClone(daten) };
    try {
      const r = await api('album_speichern', { daten: { nr: a.nr, ...daten }, bleibt: true });
      const neu = !a.nr;
      const warOnline = vorhanden && vorhanden.status === 'online';
      syncStand(r.album);
      if (!timer && AKTUELL === hier) ungespeichert = false;
      if (a.ort && !a.ort.regionen) regionenNachtragen();
      if (neu) return r.album.nr;
      try { STAND.nummern = (await api('daten')).nummern; } catch { /* egal */ }
      if (!timer) standZeigen();
      if (lauf === laeufe && !timer) ring.ende('angaben');
      if (r.album.status === 'online' && !warOnline && !r.album.fotos.length) meldung('Hinweis: Ohne Fotos erscheint das Album nicht auf der Website.');
      return true;
    } catch (err) {
      if (davor) for (const k of Object.keys(daten)) basis[k] = davor[k]; // beim nächsten Speichern erneut senden
      if (AKTUELL === hier) ungespeichert = true;
      standEl.textContent = 'Nicht gespeichert'; ring.ende('angaben', 'fehler'); if (!a.nr) throw err;
      meldung(AKTUELL === hier ? err.message : `Album „${a.titel}“ nicht gespeichert: ${err.message}`, 'fehler'); return false;
    }
  };
  const hier = AKTUELL;
  sofortSpeichern = () => { if (ungespeichert && a.nr && a.titel.trim()) speichern(); };
  darfAuffrischen = () => !laeuft && !timer;
  const erstellenKnopf = h('button', { type: 'button', class: 'knopf voll', text: 'Erstellen', onclick: e => ringTat(e.currentTarget, speichern, { bleibt: true, pruefen: () => (a.titel.trim() ? '' : 'Bitte einen Titel eingeben.'), danach: nr0 => {
    const form = erstellenKnopf.querySelector('.rk');
    NEU_ERSTELLT = form && { nr: nr0, stelle: form.getBoundingClientRect() };
    location.replace(`#/einstellungen/album/${nr0}`);
  } }) });

  /* Vorschau: zeigt das Album wie auf der Website (auch Entwürfe) */
  const vorschauKnopf = h('button', { type: 'button', class: 'knopf voll', text: 'Vorschau', disabled: !a.nr || !a.fotos.length });
  vorschauKnopf.addEventListener('click', async () => {
    if (ungespeichert && !(await speichern())) return;
    // im selben Fenster: der Zurück-Pfeil der Vorschau führt wieder hierher
    location.hash = `#/vorschau/${a.nr}`;
  });

  /* Löschen */
  const loeschKnopf = vorhanden ? loeschBalken('Album löschen', `Album „${a.titel}“ mit ${a.fotos.length} Fotos löschen?`, () => {
    clearTimeout(timer);
    ungespeichert = false;
    eintragLoeschen('album', a);
    location.hash = '#/einstellungen/alben';
  }) : null;

  seite(
    h('header', { class: 'vw-kopf schmal' }, standEl),
    h('form', { class: 'formular', onsubmit: e => e.preventDefault() },
      ueberschrift,
      feld('Titel', titel),
      h('div', { class: 'feld ort' }, h('label', { for: 'ortfeld', text: 'Ort' }), ortEingabe, vorschlaege, ortAnzeige),
      h('div', { class: 'zwei' }, feld('Monat', monat), feld('Jahr', jahr)),
      feld('Kurztext', text, 'optional'),
      statusFeld,
      fotoBereich,
      loeschKnopf),
    h('div', { class: 'vw-leiste mit-ring' }, ...(a.nr ? [ring.el, vorschauKnopf] : [erstellenKnopf]), ring.ansage));
  if (NEU_ERSTELLT && NEU_ERSTELLT.nr === a.nr) ankommen(NEU_ERSTELLT.stelle, ring.el, vorschauKnopf);
  NEU_ERSTELLT = null;
  ortEingabe.id = 'ortfeld';
  if (!vorhanden) titel.focus();
}

function syncStand(album) {
  const i = STAND.alben.findIndex(x => x.nr === album.nr);
  if (i >= 0) STAND.alben[i] = fotosOhne({ ...STAND.alben[i], ...album });
  else STAND.alben.push(album);
}

const FOTO_HALTEN = 1000;
/* Sortieren: sofort am Griff oder nach einer Sekunde Halten irgendwo auf dem Foto. Das Foto hängt am Finger, die Nachbarn rutschen an ihre neue Stelle */
function sortierbar(raster, fertig) {
  let zug = null;
  // Plätze ohne die laufenden Verschiebungen messen
  const platz = el => { const r = raster.getBoundingClientRect(); return { l: r.left + el.offsetLeft - raster.offsetLeft, o: r.top + el.offsetTop - raster.offsetTop, b: el.offsetWidth, h: el.offsetHeight }; };
  const legen = () => {
    const p = platz(zug.k);
    zug.k.style.transform = `translate(${(zug.x - zug.gx - p.l).toFixed(1)}px, ${(zug.y - zug.gy - p.o).toFixed(1)}px) scale(1.06)`;
  };
  const pruefen = () => {
    const k = zug.k, p = platz(k), mx = zug.x - zug.gx + p.b / 2, my = zug.y - zug.gy + p.h / 2;
    const kacheln = [...raster.querySelectorAll('.kachel[data-nr]')];
    const ziel = kacheln.find(n => { if (n === k) return false; const q = platz(n); return mx > q.l && mx < q.l + q.b && my > q.o && my < q.o + q.h; });
    if (!ziel) return;
    const vor = kacheln.indexOf(ziel) < kacheln.indexOf(k);
    rutschen(kacheln.filter(n => n !== k), () => raster.insertBefore(k, vor ? ziel : ziel.nextSibling), 240);
  };
  const rollen = () => {
    if (!zug) return;
    const sc = raster.closest('.unterseite-scroll') || document.scrollingElement;
    const weg = zug.y < 90 ? -9 : zug.y > innerHeight - 130 ? 9 : 0;
    if (weg) { sc.scrollBy(0, weg); pruefen(); legen(); }
    zug.bild = requestAnimationFrame(rollen);
  };
  let warten = null;
  const wartenEnde = () => { if (!warten) return; clearTimeout(warten.uhr); warten.k.classList.remove('haelt-an'); warten = null; };
  const heben = (k, e) => {
    const p = platz(k);
    k.style.transition = '';
    zug = { k, id: e.pointerId, x: e.clientX, y: e.clientY, gx: e.clientX - p.l, gy: e.clientY - p.o };
    k.classList.add('zieht');
    if (navigator.vibrate) navigator.vibrate(10);
    try { raster.setPointerCapture(e.pointerId); } catch { /* egal */ }
    legen();
    rollen();
  };
  raster.addEventListener('pointerdown', e => {
    if (zug || e.button > 0) return;
    wartenEnde();
    const k = e.target.closest('.kachel[data-nr]');
    if (!k || e.target.closest('.k-loeschen')) return;
    if (e.target.closest('.k-griff')) { e.preventDefault(); heben(k, e); return; }
    warten = { k, x: e.clientX, y: e.clientY, id: e.pointerId, uhr: setTimeout(() => { wartenEnde(); heben(k, e); }, FOTO_HALTEN) };
    k.classList.add('haelt-an');
  });
  // vorher bewegt: es wird gescrollt oder zurückgewischt
  raster.addEventListener('pointermove', e => { if (warten && Math.hypot(e.clientX - warten.x, e.clientY - warten.y) > 8) wartenEnde(); });
  for (const t of ['pointerup', 'pointercancel']) raster.addEventListener(t, wartenEnde);
  // solange ein Foto am Finger hängt, weder scrollen noch zurückwischen
  raster.addEventListener('touchmove', e => { if (!zug) return; if (e.cancelable) e.preventDefault(); e.stopPropagation(); }, { passive: false });
  raster.addEventListener('contextmenu', e => { if (e.target.closest('.kachel[data-nr]')) e.preventDefault(); });
  raster.addEventListener('pointermove', e => {
    if (!zug || e.pointerId !== zug.id) return;
    zug.x = e.clientX; zug.y = e.clientY;
    pruefen();
    legen();
  });
  const ende = e => {
    if (!zug || e.pointerId !== zug.id) return;
    const { k } = zug;
    cancelAnimationFrame(zug.bild);
    zug = null;
    k.style.transition = 'transform .2s cubic-bezier(.2,.8,.2,1)';
    k.style.transform = '';
    k.classList.add('landet');
    k.classList.remove('zieht');
    setTimeout(() => { k.style.transition = ''; k.classList.remove('landet'); }, 210);
    fertig([...raster.querySelectorAll('.kachel[data-nr]')].map(n => Number(n.dataset.nr)));
  };
  raster.addEventListener('pointerup', ende);
  raster.addEventListener('pointercancel', ende);
}

/* ---------- Freigaben: geheime Links zur ganzen Website mit zusätzlichen Alben und Routen ---------- */

function freigabeUrl(f) {
  const basis = location.href.replace(/[?#].*$/, '');
  return `${basis}?f=${f.token}`;
}

async function kopieren(text) {
  try { await navigator.clipboard.writeText(text); meldung('Link kopiert.'); }
  catch { window.prompt('Link kopieren:', text); }
}

async function freigabenAnsicht() {
  try { const d = await api('daten'); STAND = d; } catch { /* mit vorhandenem Stand */ }
  const freigaben = STAND.freigaben || [];
  const linkRouten = (STAND.reisen || []).filter(r => r.status === 'link').sort((a, b) => (reiseDaten(b)[0] || '9999').localeCompare(reiseDaten(a)[0] || '9999') || b.nr - a.nr);
  const linkAlben = STAND.alben.filter(a => a.status === 'link').sort((a, b) => (b.jahr - a.jahr) || (b.monat - a.monat));

  const speichern = async f => {
    try {
      const r = await api('freigabe_speichern', { daten: { id: f.id, name: f.name, alben: f.alben, reisen: f.reisen || [], aktiv: f.aktiv } });
      Object.assign(f, r.freigabe);
      return true;
    } catch (err) { meldung(err.message, 'fehler'); return false; }
  };
  const neu = async () => {
    const f = { id: '', name: `Link ${freigaben.length + 1}`, alben: [], reisen: [], aktiv: true };
    if (await speichern(f)) { meldung('Link angelegt.'); freigabenAnsicht(); }
  };

  // Tabelle: eine Spalte je Link, eine Zeile je Album und je Route mit Status „Mit Link“
  const spalte = f => `f-${f.id}`;
  const kopf = h('tr', {}, h('th', { class: 'f-ecke', scope: 'col', text: linkRouten.length ? 'Freigabe' : 'Album' }));
  const kopieren = h('tr', { class: 'f-zeile-kopieren' }, h('th', { scope: 'row', text: 'Link' }));
  const aktiv = h('tr', { class: 'f-zeile-aktiv' }, h('th', { scope: 'row', text: 'Aktiv' }));
  const aktionen = h('tr', { class: 'f-zeile-aktionen' }, h('th', { scope: 'row' }));
  const eintraege = [...linkAlben.map(a => ({ art: 'alben', nr: a.nr, titel: a.titel, unter: `${MON[a.monat - 1]} ${a.jahr}` })),
    ...linkRouten.map(r => ({ art: 'reisen', nr: r.nr, titel: r.titel, unter: `Route · ${reiseZeitraum(r)}` }))];
  const zeilen = eintraege.map(x => h('tr', {}, h('th', { scope: 'row', class: 'f-album' },
    h('span', { class: 'f-titel', text: x.titel }),
    h('span', { class: 'f-datum zahl', text: x.unter }))));

  for (const f of freigaben) {
    const aus = () => { for (const z of tabelle.querySelectorAll(`.${spalte(f)}`)) z.classList.toggle('aus', !f.aktiv); };
    // Kopf: Name des Links, direkt bearbeitbar
    const name = h('input', { type: 'text', maxlength: '60', value: f.name, 'aria-label': 'Name des Links' });
    name.addEventListener('change', async () => {
      const alt = f.name;
      f.name = name.value.trim() || alt;
      name.value = f.name;
      if (await speichern(f)) meldung('Name gespeichert.'); else f.name = alt;
    });
    kopf.append(h('th', { scope: 'col', class: spalte(f) }, name));
    // Kopieren: kurz orange „Kopiert“
    const knopfK = h('button', { type: 'button', class: 'f-kopieren', text: 'Kopieren' });
    knopfK.addEventListener('click', async () => {
      const url = freigabeUrl(f);
      try { await navigator.clipboard.writeText(url); } catch { window.prompt('Link kopieren:', url); return; }
      knopfK.textContent = 'Kopiert';
      knopfK.classList.add('kopiert');
      clearTimeout(knopfK._t);
      knopfK._t = setTimeout(() => { knopfK.textContent = 'Kopieren'; knopfK.classList.remove('kopiert'); }, 1500);
    });
    kopieren.append(h('td', { class: spalte(f) }, knopfK));
    // je Album und Route ein Haken
    f.reisen = f.reisen || [];
    eintraege.forEach((a, k) => {
      const box = h('input', { type: 'checkbox', checked: f[a.art].includes(a.nr), 'aria-label': `${a.titel} im Link „${f.name}“` });
      box.addEventListener('change', async () => {
        const vorher = f[a.art];
        f[a.art] = box.checked ? [...new Set([...vorher, a.nr])] : vorher.filter(x => x !== a.nr);
        if (!await speichern(f)) { f[a.art] = vorher; box.checked = !box.checked; }
      });
      zeilen[k].append(h('td', { class: spalte(f) }, box));
    });
    // aktiv / aus
    const an = h('input', { type: 'checkbox', checked: f.aktiv, 'aria-label': `Link „${f.name}“ aktiv` });
    an.addEventListener('change', async () => {
      f.aktiv = an.checked;
      aus();
      if (await speichern(f)) meldung(f.aktiv ? 'Link ist wieder aktiv.' : 'Link ist abgeschaltet.');
    });
    aktiv.append(h('td', { class: spalte(f) }, an));
    // Neuer Schlüssel / Löschen
    const erneuern = h('button', { type: 'button', class: 'link', text: 'Neu erzeugen' });
    erneuern.addEventListener('click', async () => {
      if (!confirm(`Neuen Link für „${f.name}“ erzeugen? Der bisherige funktioniert danach nicht mehr.`)) return;
      try { const r = await api('freigabe_erneuern', { daten: { id: f.id } }); Object.assign(f, r.freigabe); meldung('Neuer Link erzeugt. Bitte erneut kopieren.'); } catch (err) { meldung(err.message, 'fehler'); }
    });
    const loeschen = loeschBalken('Löschen', `Link „${f.name}“ löschen? Er funktioniert danach nicht mehr.`, async () => {
      try { await api('freigabe_loeschen', { daten: { id: f.id } }); meldung('Link gelöscht.'); freigabenAnsicht(); } catch (err) { meldung(err.message, 'fehler'); }
    }, { klein: true, label: `Link „${f.name}“ löschen` });
    aktionen.append(h('td', { class: spalte(f) }, h('span', { class: 'f-aktionen' }, erneuern, loeschen)));
  }
  // Abstand rechts, damit die letzte Spalte nicht am Rand klebt
  kopf.append(h('th', { scope: 'col', class: 'f-neu' }));
  for (const z of [kopieren, ...zeilen, aktiv, aktionen]) z.append(h('td', { class: 'f-neu' }));

  const tabelle = h('table', { class: 'f-tabelle' }, h('thead', {}, kopf), h('tbody', {}, kopieren, ...zeilen, aktiv, aktionen));
  for (const f of freigaben) for (const z of tabelle.querySelectorAll(`.${spalte(f)}`)) z.classList.toggle('aus', !f.aktiv);

  const hinweise = [];
  if (!eintraege.length) hinweise.push(h('p', { class: 'hinweis', text: 'Noch kein Album und keine Route mit Status „Mit Link“. Den Status stellst du im Album oder in der Route ein; danach erscheint hier eine Zeile.' }));
  if (!freigaben.length) hinweise.push(h('p', { class: 'hinweis', text: 'Ein Link öffnet die ganze Website und zeigt zusätzlich die hier angehakten Alben und Routen – zum Beispiel für Familie oder Freunde.' }));

  seite(
    h('header', { class: 'vw-kopf' },
      h('div', { class: 'kopfzeile' }, h('h1', { text: 'Freigaben' }), knopf('+ Neuer Link', neu))),
    h('div', { class: 'freigaben' },
      h('div', { class: 'f-scroll' }, tabelle),
      ...hinweise,
      h('p', { class: 'hinweis', text: 'Alles, was online ist, enthält jeder Link ohnehin. Alben in einer Route erscheinen nur, wenn sie selbst online oder angehakt sind.' })),
    navigation('freigaben'));
}

function kontoAnsicht() {
  const ich = STAND.ich || {};
  const nick = h('input', { type: 'text', autocomplete: 'nickname', maxlength: '40', value: ich.nick || '' });
  const nickSpeichern = async () => { const r = await api('nickname', { daten: { nick: nick.value } }); STAND.ich.nick = r.nick; ichMerken(STAND.ich); };
  const alt = h('input', { type: 'password', autocomplete: 'current-password' });
  const neu = h('input', { type: 'password', autocomplete: 'new-password' });
  const neu2 = h('input', { type: 'password', autocomplete: 'new-password' });
  const pwAendern = async () => {
    const r = await api('passwort', { daten: { alt: alt.value, neu: neu.value } });
    besitzerMerken(r.besitzer);
    alt.value = neu.value = neu2.value = '';
  };
  const emailNeu = h('input', { type: 'email', autocomplete: 'username', inputmode: 'email', autocapitalize: 'off', value: STAND.email || '' });
  const emailPw = h('input', { type: 'password', autocomplete: 'current-password' });
  const emailSpeichern = async () => {
    const r = await api('email', { daten: { email: emailNeu.value, passwort: emailPw.value } });
    STAND.email = r.email; STAND.ich.email = r.email;
    ichMerken(STAND.ich);
    emailPw.value = '';
  };
  seite(
    h('header', { class: 'vw-kopf' }, h('h1', { text: 'Konto' })),
    h('form', { class: 'formular', onsubmit: ev => ev.preventDefault() },
      h('h2', { class: 'label', text: 'Nickname' }),
      h('p', { class: 'hinweis', text: 'So erscheinst du in der Auswahl oben links. Die E-Mail-Adresse ist nirgends öffentlich sichtbar.' }),
      feld('Nickname', nick),
      ringKnopf('Nickname speichern', nickSpeichern),
      h('h2', { class: 'label abstand', text: 'Anmelde-E-Mail' }),
      h('p', { class: 'hinweis', text: 'Mit dieser Adresse meldest du dich an. Dorthin kommt auch der Link, wenn du das Passwort vergessen hast.' }),
      feld('E-Mail', emailNeu),
      feld('Passwort zur Bestätigung', emailPw),
      ringKnopf('E-Mail speichern', emailSpeichern),
      h('h2', { class: 'label abstand', text: 'Passwort ändern' }),
      feld('Bisheriges Passwort', alt),
      feld('Neues Passwort', neu, 'mindestens 10 Zeichen'),
      feld('Neues Passwort wiederholen', neu2),
      ringKnopf('Passwort ändern', pwAendern, { pruefen: pwGleich(neu, neu2) })),
    navigation('konto'));
}

/* ---------- Admin: Konten und Einladungen ---------- */

const datumKurzText = iso => (iso ? `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}` : '');

async function kontenAnsicht() {
  let d;
  try { d = await api('konten'); } catch (err) { seite(h('div', { class: 'login' }, h('p', { text: err.message }))); return; }
  const linkBox = h('div', { class: 'einladung-neu', hidden: true });
  const nickVorgabe = h('input', { type: 'text', maxlength: '40', autocomplete: 'off', placeholder: 'optional' });
  const erstellen = async () => {
      const r = await api('einladung_erstellen', { daten: { nick: nickVorgabe.value } });
      nickVorgabe.value = '';
      const feldLink = h('input', { type: 'text', readonly: true, value: r.link, onfocus: e => e.target.select() });
      // Kopieren: kurz orange „Kopiert“ (wie bei den Freigaben)
      const knopfK = h('button', { type: 'button', class: 'f-kopieren', text: 'Link kopieren' });
      knopfK.addEventListener('click', async () => {
        try { await navigator.clipboard.writeText(r.link); } catch { window.prompt('Link kopieren:', r.link); return; }
        knopfK.textContent = 'Kopiert';
        knopfK.classList.add('kopiert');
        clearTimeout(knopfK._t);
        knopfK._t = setTimeout(() => { knopfK.textContent = 'Link kopieren'; knopfK.classList.remove('kopiert'); }, 1500);
      });
      linkBox.replaceChildren(
        feld(r.nick ? `Einladungslink für ${r.nick}` : 'Einladungslink', feldLink),
        h('p', { class: 'hinweis', text: `Einmal verwendbar, ${r.tage} Tage gültig. Der Link wird nur jetzt angezeigt – schicke ihn direkt weiter.` }),
        h('div', { class: 'knopfreihe' },
          knopfK,
          navigator.share ? knopf('Teilen …', () => navigator.share({ title: 'Einladung', text: 'Hier kannst du dein Konto anlegen:', url: r.link }).catch(() => {}), 'knopf fertig') : null));
      linkBox.hidden = false;
      offen.replaceChildren(...offeneListe((await api('konten')).einladungen));
  };
  const offeneListe = liste => (liste.length ? liste.map(e => h('div', { class: 'zeile konto-zeile' },
    h('span', { class: 'nr', text: '–' }),
    h('span', { class: 'mitte' }, h('span', { class: 'titel', text: e.nick ? `Einladung für ${e.nick}` : 'Offene Einladung' }), h('span', { class: 'unter', text: `erstellt ${datumKurzText(e.erstellt)} · gültig bis ${datumKurzText(e.bis)}` })),
    loeschBalken('Zurückziehen', 'Einladung zurückziehen? Der Link funktioniert danach nicht mehr.', async () => {
      try { await api('einladung_loeschen', { daten: { id: e.id } }); kontenAnsicht(); } catch (err) { meldung(err.message, 'fehler'); }
    }, { klein: true, label: 'Einladung zurückziehen' }))) : [h('p', { class: 'hinweis', text: 'Keine offenen Einladungen.' })]);
  const offen = h('div', { class: 'konten-liste' }, ...offeneListe(d.einladungen));

  const kontoZeile = k => {
    const admin = k.rolle === 'admin';
    const unter = k.geloescht
      ? `Gelöscht · endgültig entfernt am ${datumKurzText(k.endgueltig)}`
      : [k.email, admin ? 'Admin' : null, `${k.alben} ${k.alben === 1 ? 'Album' : 'Alben'}`, `${k.reisen} ${k.reisen === 1 ? 'Route' : 'Routen'}`].filter(Boolean).join(' · ');
    const zeile = h(k.geloescht ? 'div' : 'a', { class: `zeile konto-zeile${k.geloescht ? ' geloescht' : ''}`, href: k.geloescht ? null : `#/einstellungen/nutzer/${k.id}` },
      h('span', { class: 'nr zahl', text: pad(k.id, 2) }),
      h('span', { class: 'mitte' }, h('span', { class: 'titel', text: k.nick }), h('span', { class: 'unter', text: unter })),
      k.geloescht ? h('button', { type: 'button', class: 'link', text: 'Wiederherstellen', onclick: async () => {
        try { await api('konto_wiederherstellen', { daten: { id: k.id } }); meldung(`${k.nick} ist wiederhergestellt.`); kontenAnsicht(); } catch (err) { meldung(err.message, 'fehler'); }
      } }) : h('span', { class: 'pfeil-r', 'aria-hidden': 'true', text: '›' }));
    return zeile;
  };
  const konten = h('div', { class: 'konten-liste' }, ...d.konten.map(kontoZeile));
  seite(
    h('header', { class: 'vw-kopf' }, h('h1', { text: 'Konten' })),
    h('div', { class: 'formular' },
      h('h2', { class: 'label', text: 'Einladen' }),
      h('p', { class: 'hinweis', text: 'Wer den Link öffnet, legt selbst E-Mail und Passwort fest. Den Nickname kannst du hier schon vorgeben.' }),
      feld('Nickname', nickVorgabe),
      ringKnopf('Einladungslink erstellen', erstellen),
      linkBox,
      h('h2', { class: 'label abstand', text: 'Offene Einladungen' }),
      offen,
      h('h2', { class: 'label abstand', text: 'Konten' }),
      h('p', { class: 'hinweis', text: 'Ein Konto antippen, um es zu bearbeiten oder ganz unten zu löschen. Gelöschte Konten bleiben 7 Tage wiederherstellbar.' }),
      konten,
      d.mail && d.mail.host ? null : h('p', { class: 'hinweis', text: 'Hinweis: Solange der E-Mail-Versand nicht eingerichtet ist, funktioniert „Passwort vergessen“ nicht.' })),
    navigation('konten'));
}

/* ---------- Benachrichtigungen: Schalter ---------- */

const BENACHRICHTIGUNGEN = [
  ['push', 'Mitteilung bei neuen Alben', 'Auf dem Handy, wenn die Seite als App installiert ist', 'handy'],
  ['badge', 'Zahl am App-Symbol', 'Neue Alben anderer Personen, die du noch nicht geöffnet hast', 'zahl'],
  ['mailNeu', 'E-Mail bei neuen Alben', 'Eine Mail pro neuem Album anderer Personen', 'brief'],
  ['mailWoche', 'Wöchentliche Zusammenfassung', 'Einmal pro Woche per E-Mail, nur wenn es Neues gibt', 'woche'],
  ['routenOrte', 'Routen an meinen Orten', 'Wenn eine Route einer anderen Person dorthin führt, wo du Fotos hast', 'ort'],
  ['einladung', 'Einladung angenommen', 'Mitteilung und E-Mail, wenn jemand ein Konto anlegt', 'person', true],
];

/* Schalterzeile: tippen oder ziehen; das Symbol erscheint nach einer Änderung für fünf Sekunden */
function schalterZeile(mitte, symbol, an, aendern) {
  const box = h('input', { type: 'checkbox', role: 'switch', checked: !!an });
  const bahn = h('span', { 'aria-hidden': 'true' });
  const z = ziehSchalter(bahn, { an: symbol, aus: `${symbol}Aus`, fluechtig: true, lies: () => box.checked, umlegen: neu => { box.checked = neu; box.dispatchEvent(new Event('change')); } });
  box.addEventListener('change', () => { z.zeigen(); z.neu(); Promise.resolve(aendern(box.checked, box)).then(z.neu); });
  return h('label', { class: 'schalter-zeile' }, h('span', { class: 'mitte' }, ...mitte), box, bahn);
}

function schalterListe(werte, admin, aendern) {
  return h('div', { class: 'schalter-liste' }, ...BENACHRICHTIGUNGEN.filter(b => !b[4] || admin).map(([k, titel, unter, symbol]) => {
    return schalterZeile([h('span', { class: 'titel', text: titel }), h('span', { class: 'unter', text: unter })], symbol, werte[k], (an, box) => aendern(k, an, box));
  }));
}

async function benachrichtigungAnsicht() {
  let d;
  try { d = await api('benachrichtigung'); } catch (err) { seite(h('div', { class: 'login' }, h('p', { text: err.message }))); return; }
  const P = window.Pictures || {};
  const geraet = h('div', { class: 'geraet' });
  const geraetZeigen = async () => {
    const st = P.pushStatus ? await P.pushStatus() : { art: 'fehlt' };
    const knopfAn = ringKnopf('Mitteilungen aktivieren', () => P.pushAktivieren(), { danach: () => geraetZeigen() });
    const knopfAus = ringKnopf('Auf diesem Gerät abschalten', () => P.pushAbschalten(), { danach: () => geraetZeigen(), klasse: 'knopf fertig' });
    const text = {
      aktiv: 'Mitteilungen sind auf diesem Gerät aktiv.',
      bereit: 'Mitteilungen sind auf diesem Gerät noch nicht erlaubt.',
      verweigert: 'Mitteilungen wurden für diese App abgelehnt. Erlauben lässt sich das nur in den Einstellungen des Handys (Mitteilungen → Pictures).',
      installieren: 'Auf dem iPhone gibt es Mitteilungen nur, wenn die Seite installiert ist: im Teilen-Menü „Zum Home-Bildschirm“, dann von dort öffnen.',
      fehlt: 'Dieser Browser unterstützt keine Mitteilungen.',
    }[st.art] || '';
    geraet.replaceChildren(...[h('p', { class: 'hinweis', text }), st.art === 'bereit' ? knopfAn : st.art === 'aktiv' ? knopfAus : null].filter(Boolean));
  };
  geraetZeigen();
  const aendern = async (k, an, box) => {
    try {
      const r = await api('benachrichtigung', { daten: { [k]: an } });
      d.einstellungen = r.einstellungen;
      if (k === 'push' && an && P.pushStatus && (await P.pushStatus()).art === 'bereit') { try { await P.pushAktivieren(); } catch { /* Hinweis oben */ } geraetZeigen(); }
      if (k === 'badge' && P.badgeNeu) P.badgeNeu();
    } catch (err) { box.checked = !an; meldung(err.message, 'fehler'); }
  };
  // Admin: private Konten derselben Person
  const eigeneListe = () => h('div', { class: 'schalter-liste' }, ...d.konten.map(k => {
    return schalterZeile([h('span', { class: 'titel', text: k.nick })], 'eigen', k.eigen, async (an, box) => {
      k.eigen = an;
      try {
        await api('benachrichtigung', { daten: { eigeneKonten: d.konten.filter(x => x.eigen).map(x => x.id) } });
        if (P.badgeNeu) P.badgeNeu();
      } catch (err) { k.eigen = !an; box.checked = !an; meldung(err.message, 'fehler'); }
    });
  }));
  seite(
    h('header', { class: 'vw-kopf' }, h('h1', { text: 'Benachrichtigungen' })),
    h('div', { class: 'formular' },
      h('h2', { class: 'label', text: 'Dieses Gerät' }),
      geraet,
      h('h2', { class: 'label abstand', text: 'Worüber' }),
      schalterListe(d.einstellungen, d.admin, aendern),
      ...(d.admin && d.konten.length ? [h('h2', { class: 'label abstand', text: 'Meine eigenen Konten' }), h('p', { class: 'hinweis', text: 'Alben dieser Konten gelten für dich nicht als neu.' }), eigeneListe()] : []),
      d.mail ? null : h('p', { class: 'hinweis', text: 'E-Mails werden erst verschickt, wenn der Admin den E-Mail-Versand eingerichtet hat.' })),
    navigation('benachrichtigungen'));
}

/* ---------- Admin: ein Konto bearbeiten ---------- */

async function nutzerAnsicht(id) {
  let d;
  try { d = await api('konten'); } catch (err) { seite(h('div', { class: 'login' }, h('p', { text: err.message }))); return; }
  const k = d.konten.find(x => x.id === id);
  if (!k) { seite(h('div', { class: 'login' }, h('p', { text: 'Dieses Konto gibt es nicht mehr.' }))); return; }
  const speichern = async daten => {
    const r = await api('konto_aendern', { daten: { id, ...daten } });
    Object.assign(k, r.konto);
    ueberschrift.textContent = k.nick;
  };
  const ueberschrift = h('h1', { text: k.nick });
  const nick = h('input', { type: 'text', maxlength: '40', autocomplete: 'off', value: k.nick });
  const email = h('input', { type: 'email', autocomplete: 'off', autocapitalize: 'off', value: k.email });
  const pw = h('input', { type: 'password', autocomplete: 'new-password' });
  const pw2 = h('input', { type: 'password', autocomplete: 'new-password' });
  seite(
    h('header', { class: 'vw-kopf' }, ueberschrift,
      h('p', { class: 'hinweis', text: [k.rolle === 'admin' ? 'Admin' : 'Konto', `angelegt ${datumKurzText(k.erstellt)}`, `${k.alben} ${k.alben === 1 ? 'Album' : 'Alben'}`, `${k.reisen} ${k.reisen === 1 ? 'Route' : 'Routen'}`, `${k.geraete} ${k.geraete === 1 ? 'Gerät' : 'Geräte'} mit Mitteilungen`].join(' · ') })),
    h('form', { class: 'formular', onsubmit: ev => ev.preventDefault() },
      h('h2', { class: 'label', text: 'Nickname' }),
      feld('Nickname', nick),
      ringKnopf('Nickname speichern', () => speichern({ nick: nick.value })),
      h('h2', { class: 'label abstand', text: 'Anmelde-E-Mail' }),
      feld('E-Mail', email),
      ringKnopf('E-Mail speichern', () => speichern({ email: email.value })),
      h('h2', { class: 'label abstand', text: 'Neues Passwort setzen' }),
      h('p', { class: 'hinweis', text: 'Ohne das bisherige Passwort. Die Person wird auf ihren anderen Geräten abgemeldet; teile ihr das neue Passwort persönlich mit oder lass sie „Passwort vergessen“ nutzen.' }),
      feld('Neues Passwort', pw, 'mindestens 10 Zeichen'),
      feld('Wiederholen', pw2),
      ringKnopf('Passwort setzen', async () => { await speichern({ passwort: pw.value }); pw.value = pw2.value = ''; }, { pruefen: pwGleich(pw, pw2) }),
      h('h2', { class: 'label abstand', text: 'Benachrichtigungen' }),
      schalterListe(k.benachrichtigung || {}, k.rolle === 'admin', async (schl, an, box) => {
        try { await speichern({ benachrichtigung: { [schl]: an } }); } catch (err) { box.checked = !an; meldung(err.message, 'fehler'); }
      }),
      k.rolle === 'admin' || k.geloescht ? null : [
        h('p', { class: 'hinweis abstand', text: 'Nach dem Löschen ist keine Anmeldung mehr möglich, Alben und Routen sind unsichtbar. 7 Tage lang lässt sich das Konto in der Liste wiederherstellen.' }),
        loeschBalken('Konto löschen', `Konto „${k.nick}“ löschen? Es lässt sich 7 Tage lang wiederherstellen.`, async () => {
          try {
            await api('konto_loeschen', { daten: { id: k.id } });
            meldung(`${k.nick} ist gelöscht und 7 Tage lang wiederherstellbar.`);
            location.hash = '#/einstellungen/konten';
          } catch (err) { meldung(err.message, 'fehler'); }
        })]),
    navigation('nutzer'));
}

/* ---------- Admin: E-Mail-Versand (SMTP) ---------- */

async function mailAnsicht() {
  let d;
  try { d = await api('konten'); } catch (err) { seite(h('div', { class: 'login' }, h('p', { text: err.message }))); return; }
  const m = d.mail;
  const host = h('input', { type: 'text', autocapitalize: 'off', spellcheck: 'false', placeholder: 'z. B. mx2f12.netcup.net', value: m.host });
  const port = h('select', {}, h('option', { value: '465', text: '465 · SSL/TLS (empfohlen)' }), h('option', { value: '587', text: '587 · STARTTLS' }));
  port.value = String(m.port || 465);
  const benutzer = h('input', { type: 'text', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', value: m.benutzer });
  // kein Autofill: sonst trägt der Browser leicht das Passwort dieser Website statt des Postfachs ein
  const pw = h('input', { type: 'password', name: 'smtp-pw', autocomplete: 'off', 'data-1p-ignore': 'true', 'data-lpignore': 'true', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', placeholder: m.passwortGesetzt ? 'gespeichert – leer lassen zum Behalten' : '' });
  const absender = h('input', { type: 'email', autocapitalize: 'off', value: m.absender });
  const name = h('input', { type: 'text', value: m.name || 'Franzi & Mauritz' });
  const speichern = async () => {
      await api('mail_speichern', { daten: { host: host.value, port: Number(port.value), benutzer: benutzer.value, passwort: pw.value, absender: absender.value, name: name.value } });
      pw.value = ''; pw.placeholder = 'gespeichert – leer lassen zum Behalten';
  };
  const testen = async () => {
    const r = await api('mail_test', { daten: {} });
    meldung(`Testnachricht an ${r.an} gesendet.`);
  };
  seite(
    h('header', { class: 'vw-kopf' }, h('h1', { text: 'E-Mail-Versand' })),
    h('form', { class: 'formular', onsubmit: ev => { ev.preventDefault(); ringTat(ev.currentTarget.querySelector('[type=submit]'), speichern); } },
      h('p', { class: 'hinweis', text: 'Für „Passwort vergessen“. Die Daten findest du im netcup-Webhosting-Panel beim Postfach. Sie werden nur auf dem Server gespeichert.' }),
      feld('SMTP-Server', host),
      feld('Port', port),
      feld('Benutzername', benutzer, 'meist die volle Adresse'),
      feld('Passwort des Postfachs', pw),
      feld('Absenderadresse', absender),
      feld('Absendername', name),
      h('div', { class: 'knopfreihe' },
        h('button', { type: 'submit', class: 'knopf', text: 'Speichern' }),
        ringKnopf('Testnachricht an mich', testen, { klasse: 'knopf fertig' }))),
    navigation('mail'));
}

/* ---------- Admin: Protokoll (storage/protokoll/JJJJ-MM.log) ---------- */

const P_GRUPPEN = {
  Anmeldung: { anmeldung: 'Angemeldet', anmeldung_fehlgeschlagen: 'Anmeldung fehlgeschlagen', anmeldung_gesperrt: 'Anmeldung gesperrt', abmeldung: 'Abgemeldet' },
  Passwort: { passwort_angefordert: 'Passwort-Link angefordert', link_geoeffnet: 'Link geöffnet', link_abgelehnt: 'Link abgelehnt', passwort_geaendert: 'Passwort geändert', passwort_fehlgeschlagen: 'Passwort nicht geändert' },
  'E-Mail': { mail_gesendet: 'E-Mail an Mailserver übergeben', mail_fehler: 'E-Mail nicht gesendet', mailversand_eingestellt: 'E-Mail-Versand eingestellt' },
  Alben: { album_angelegt: 'Album angelegt', album_geaendert: 'Album geändert', album_status: 'Albumstatus geändert', album_geloescht: 'Album gelöscht', foto_hochgeladen: 'Foto hochgeladen', foto_fehlgeschlagen: 'Foto nicht hochgeladen', foto_geloescht: 'Foto gelöscht', reihenfolge_geaendert: 'Fotos umsortiert' },
  Routen: { route_angelegt: 'Route angelegt', route_geaendert: 'Route geändert', route_status: 'Routenstatus geändert', route_geloescht: 'Route gelöscht' },
  Freigaben: { freigabe_angelegt: 'Freigabelink angelegt', freigabe_geaendert: 'Freigabelink geändert', freigabe_erneuert: 'Freigabelink neu erzeugt', freigabe_geloescht: 'Freigabelink gelöscht' },
  Konten: { einladung_erstellt: 'Einladung erstellt', einladung_zurueckgezogen: 'Einladung zurückgezogen', einladung_angenommen: 'Einladung angenommen', einladung_fehlgeschlagen: 'Einladung nicht angenommen', konto_geaendert: 'Konto geändert', konto_geloescht: 'Konto gelöscht', konto_wiederhergestellt: 'Konto wiederhergestellt', konto_entfernt: 'Konto endgültig entfernt', benachrichtigung_geaendert: 'Benachrichtigungen geändert', push_angemeldet: 'Mitteilungen auf Gerät aktiviert', push_abgemeldet: 'Mitteilungen auf Gerät beendet' },
  System: { infoseite_geaendert: 'Infoseite geändert', eingerichtet: 'Verwaltung eingerichtet', serverfehler: 'Serverfehler' },
};
const P_NAME = Object.assign({}, ...Object.values(P_GRUPPEN));
const P_FEHLER = new Set(['anmeldung_fehlgeschlagen', 'anmeldung_gesperrt', 'link_abgelehnt', 'passwort_fehlgeschlagen', 'mail_fehler', 'foto_fehlgeschlagen', 'einladung_fehlgeschlagen', 'serverfehler']);
P_GRUPPEN['Nur Fehler'] = Object.fromEntries([...P_FEHLER].map(k => [k, P_NAME[k]]));
const P_FELD = { grund: 'Grund', ergebnis: 'Ergebnis', zweck: 'Zweck', an: 'An', adresse: 'Eingegeben', antwort: 'Antwort des Mailservers', mailId: 'Message-ID', titel: 'Titel', album: 'Album-Nr.', foto: 'Foto-Nr.', fotos: 'Fotos', route: 'Route-Nr.', stopps: 'Stopps', von: 'Vorher', zu: 'Jetzt', felder: 'Geändert', weg: 'Weg', offeneLinks: 'Gültige Links', gueltigMinuten: 'Gültig (Minuten)', betrifft: 'Betrifft Konto', betrifftName: 'Betrifft', freigabe: 'Freigabe', alben: 'Alben', routen: 'Routen', aktiv: 'Aktiv', seite: 'Seite', fuer: 'Für', tage: 'Gültig (Tage)', vorgang: 'Vorgang', minuten: 'Minuten', server: 'Server', port: 'Port', dienst: 'Dienst', stelle: 'Stelle', aktion: 'Aktion', konto: 'Konto-Nr.', status: 'Status', kontoBekannt: 'Konto vorhanden', passwortNeu: 'Neues Passwort', endgueltigInTagen: 'Endgültig in Tagen' };
const pWert = v => (v === true ? 'ja' : v === false ? 'nein' : Array.isArray(v) ? v.join(', ') : STATUS_NAME[v] || String(v));

async function protokollAnsicht() {
  if (!istAdmin()) { seite(h('div', { class: 'login' }, h('p', { text: 'Nur für den Admin.' }))); return; }
  let vorgang = '', eintraege = [], mehr = false, tage = 90;
  const gruppe = h('select', { 'aria-label': 'Bereich', onchange: () => neu() }, h('option', { value: '', text: 'Alles' }), ...Object.keys(P_GRUPPEN).map(g => h('option', { value: g, text: g })));
  const konto = h('select', { 'aria-label': 'Konto', onchange: () => neu() }, h('option', { value: '', text: 'Alle Konten' }));
  const liste = h('div', { class: 'prot-liste' });
  const spur = h('div', { class: 'prot-spur', hidden: true }, h('span', { text: 'Nur ein Vorgang' }), h('button', { type: 'button', class: 'link', text: 'Alles zeigen', onclick: () => { vorgang = ''; neu(); } }));
  const weiter = h('button', { type: 'button', class: 'knopf fertig', text: 'Ältere laden', hidden: true, onclick: e => ringTat(e.currentTarget, () => laden(true), { danach: zeichnen }) });
  let tippen = null, anfrage = 0;
  const suche = h('input', { type: 'search', placeholder: 'Suchen', 'aria-label': 'Protokoll durchsuchen', autocomplete: 'off', autocapitalize: 'off', enterkeyhint: 'search', maxlength: '100',
    oninput: () => { clearTimeout(tippen); tippen = setTimeout(neu, 300); },
    onkeydown: e => { if (e.key === 'Enter') { clearTimeout(tippen); suche.blur(); neu(); } } });
  const worte = () => (vorgang ? [] : suche.value.toLowerCase().split(/\s+/).filter(Boolean));
  // Ereignisse und Status stehen im Protokoll als Kürzel: passende deutsche Namen mitschicken
  const passend = (namen, w) => Object.keys(namen).filter(k => namen[k].toLowerCase().includes(w));
  // Treffer hervorheben, true wenn gefunden
  const markieren = el => {
    const ww = worte(); let da = false;
    if (!ww.length) return da;
    const muster = new RegExp(`(${ww.map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'gi');
    for (const x of el.querySelectorAll('.titel, .unter, .prot-zeit, dd')) {
      const teile = x.textContent.split(muster);
      if (teile.length > 1) { da = true; x.replaceChildren(...teile.map((t, i) => (i % 2 ? h('mark', { text: t }) : t))); }
    }
    return da;
  };
  const laden = async anhaengen => {
    const ww = worte(), meine = ++anfrage;
    const query = { suche: ww.length ? JSON.stringify(ww.map(w => [w, passend(P_NAME, w), passend(STATUS_NAME, w)])) : '', ereignisse: gruppe.value && !vorgang ? Object.keys(P_GRUPPEN[gruppe.value]).join() : '', konto: vorgang ? '' : konto.value, vorgang, vor: anhaengen && eintraege.length ? eintraege[eintraege.length - 1].zeit : '' };
    const r = await api('protokoll', { query });
    if (meine !== anfrage) return; // inzwischen weitergetippt
    eintraege = anhaengen ? [...eintraege, ...r.eintraege] : r.eintraege;
    mehr = r.mehr; tage = r.tage;
    if (konto.options.length === 1) konto.append(...r.konten.map(k => h('option', { value: String(k.id), text: k.nick })));
  };
  const zeichnen = () => {
    spur.hidden = !vorgang;
    weiter.hidden = !mehr;
    liste.replaceChildren();
    if (!eintraege.length) liste.append(h('p', { class: 'hinweis', text: worte().length ? 'Keine Treffer.' : 'Keine Einträge.' }));
    let tag = '';
    // mehrere gleiche Ereignisse direkt hintereinander (z. B. hochgeladene Fotos) zu einer Zeile zusammenfassen
    const bloecke = [];
    for (const e of eintraege) {
      const b = bloecke[bloecke.length - 1];
      if (b && ['foto_hochgeladen', 'foto_geloescht'].includes(e.ereignis) && b[0].ereignis === e.ereignis && b[0].konto === e.konto && b[0].album === e.album && b[0].zeit.slice(0, 10) === e.zeit.slice(0, 10)) b.push(e); else bloecke.push([e]);
    }
    for (const b of bloecke) {
      const e = b[0], t = e.zeit.slice(0, 10);
      if (t !== tag) { tag = t; liste.append(h('h2', { class: 'label', text: new Date(`${t}T12:00:00`).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' }) })); }
      const { zeit, ereignis, name, ...rest } = e;
      if (b.length > 1) delete rest.foto;
      const zusatz = [name || rest.adresse, rest.titel || rest.freigabe || rest.betrifftName || rest.seite, rest.zweck, rest.von && rest.zu ? `${pWert(rest.von)} → ${pWert(rest.zu)}` : rest.felder && pWert(rest.felder), rest.grund || rest.ergebnis].filter(Boolean).join(' · ');
      const huelle = h('div', { class: 'prot-mehr', hidden: true }, h('div', { class: 'prot-felder' },
        h('dl', {}, h('dt', { text: 'Zeit' }), h('dd', { class: 'zahl', text: zeit.slice(11, 23) }), ...Object.entries(rest).flatMap(([k, v]) => [h('dt', { text: P_FELD[k] || (BENACHRICHTIGUNGEN.find(x => x[0] === k) || [])[1] || k }), h('dd', { text: pWert(v) })])),
        rest.vorgang && !vorgang ? h('button', { type: 'button', class: 'link', text: 'Ganzen Vorgang zeigen', onclick: () => { vorgang = rest.vorgang; neu(); } }) : null));
      const k = h('button', { type: 'button', class: `prot-zeile${P_FEHLER.has(ereignis) ? ' fehler' : ''}`, 'aria-expanded': 'false', onclick: () => {
        const auf = k.getAttribute('aria-expanded') !== 'true';
        k.setAttribute('aria-expanded', String(auf));
        klappen(huelle, auf);
      } }, h('span', { class: 'prot-zeit zahl', text: zeit.slice(11, 19) }), h('span', { class: 'mitte' }, h('span', { class: 'titel', text: `${b.length > 1 ? `${b.length} × ` : ''}${P_NAME[ereignis] || ereignis}` }), zusatz ? h('span', { class: 'unter', text: zusatz }) : null));
      liste.append(h('div', { class: 'prot-eintrag' }, k, huelle));
      // Treffer nur in den Angaben: gleich aufklappen, damit er zu sehen ist
      if (!markieren(k) && markieren(huelle)) { huelle.hidden = false; k.setAttribute('aria-expanded', 'true'); } else markieren(huelle);
    }
    fuss.textContent = `Einträge werden nach ${tage} Tagen gelöscht. Datei auf dem Server: storage/protokoll/${new Date().toISOString().slice(0, 7)}.log, neueste Zeile unten.`;
  };
  const fuss = h('p', { class: 'hinweis' });
  const neu = async () => { try { await laden(false); zeichnen(); } catch (err) { meldung(err.message, 'fehler'); } };
  seite(
    h('header', { class: 'vw-kopf' }, h('div', { class: 'kopfzeile' }, h('h1', { text: 'Protokoll' }), ringKnopf('Aktualisieren', () => laden(false), { danach: zeichnen }))),
    h('div', { class: 'formular prot' }, suche, h('div', { class: 'zwei' }, gruppe, konto), spur, liste, weiter, fuss),
    navigation('protokoll'));
  neu();
}

/* ---------- Admin: Text einer Infoseite ---------- */

const INFOSEITEN = { ueber: ['Über die App', 'ueberApp', 6000], impressum: ['Impressum', 'impressum', 12000], datenschutz: ['Datenschutz', 'datenschutz', 30000] };

function infoseiteAnsicht(key) {
  if (!istAdmin()) { seite(h('div', { class: 'login' }, h('p', { text: 'Nur für den Admin.' }))); return; }
  const [titel, schluessel, max] = INFOSEITEN[key];
  const stand = STAND.einstellungen || {};
  const P = window.Pictures || {};
  const geaendert = () => { ungespeichert = true; };
  const text = h('textarea', { class: 'info-text', rows: '18', maxlength: String(max), oninput: geaendert });
  text.value = stand[schluessel] || (key === 'ueber' && P.ueberStandard ? P.ueberStandard() : '');
  const kontakt = key === 'ueber' ? h('input', { type: 'email', inputmode: 'email', autocapitalize: 'off', autocomplete: 'off', value: stand.kontakt || '', oninput: geaendert }) : null;
  const speichernKnopf = h('button', { type: 'submit', class: 'knopf voll', text: 'Speichern' });
  const speichern = () => ringTat(speichernKnopf, async () => {
    const r = await api('infoseite', { daten: { seite: key, text: text.value, ...(kontakt ? { kontakt: kontakt.value.trim() } : {}) } });
    ungespeichert = false;
    STAND.einstellungen = r.einstellungen;
    if (P.seitenSetzen) P.seitenSetzen(r.einstellungen);
  }, { bleibt: true, danach: () => { location.hash = `#/einstellungen/${key}`; } });
  seite(h('form', { onsubmit: ev => { ev.preventDefault(); speichern(); } },
    h('header', { class: 'vw-kopf' }, h('h1', { text: titel })),
    h('div', { class: 'formular' },
      feld('Text', text),
      h('p', { class: 'hinweis', text: `Absätze durch eine Leerzeile trennen. Öffentlich sichtbar.${key === 'ueber' ? ' Leer lassen setzt den ursprünglichen Text zurück.' : ''}` }),
      kontakt ? feld('Kontakt-E-Mail', kontakt, 'optional, öffentlich sichtbar') : null),
    h('div', { class: 'vw-leiste' }, speichernKnopf)));
}

/* ---------- Ohne Anmeldung: Einladung annehmen, neues Passwort ---------- */

function nachAnmeldung(r) {
  besitzerMerken(r.besitzer);
  ichMerken(r.ich);
  location.hash = '#/einstellungen';
  location.reload();
}

async function einladungAnsicht(token) {
  let ok = false, vorgabe = '';
  try { const r = await api('einladung_pruefen', { query: { token } }); ok = r.gueltig; vorgabe = r.nick || ''; } catch { /* unten */ }
  if (!ok) {
    seite(h('div', { class: 'login' }, h('h1', { text: 'Link abgelaufen' }),
      h('p', { class: 'hinweis', text: 'Dieser Link ist nicht mehr gültig. Er wurde schon benutzt oder ist abgelaufen. Bitte um einen neuen Link bzw. wähle beim Anmelden erneut „Passwort vergessen“.' })));
    return;
  }
  const nick = h('input', { type: 'text', autocomplete: 'nickname', maxlength: '40', required: true, value: vorgabe });
  const email = h('input', { type: 'email', autocomplete: 'username', inputmode: 'email', autocapitalize: 'off', required: true });
  const pw = h('input', { type: 'password', autocomplete: 'new-password', minlength: '10', required: true });
  const pw2 = h('input', { type: 'password', autocomplete: 'new-password', required: true });
  const knopfLos = h('button', { type: 'submit', class: 'knopf voll', text: 'Konto anlegen' });
  const los = e => {
    e.preventDefault();
    ringTat(knopfLos, () => api('einladung_annehmen', { daten: { token, nick: nick.value, email: email.value, passwort: pw.value } }), { pruefen: pwGleich(pw, pw2), bleibt: true, danach: nachAnmeldung });
  };
  seite(h('form', { class: 'login', onsubmit: los },
    h('h1', { text: 'Konto anlegen' }),
    h('p', { class: 'hinweis', text: 'Du wurdest eingeladen. Der Nickname erscheint in der Auswahl oben links; die E-Mail-Adresse ist nicht öffentlich.' }),
    feld('Nickname', nick),
    feld('E-Mail', email),
    feld('Passwort', pw, 'mindestens 10 Zeichen'),
    feld('Passwort wiederholen', pw2),
    knopfLos));
}

function passwortNeuAnsicht(token) {
  const pw = h('input', { type: 'password', autocomplete: 'new-password', minlength: '10', required: true });
  const pw2 = h('input', { type: 'password', autocomplete: 'new-password', required: true });
  const knopfLos = h('button', { type: 'submit', class: 'knopf voll', text: 'Passwort speichern' });
  const los = e => {
    e.preventDefault();
    ringTat(knopfLos, () => api('passwort_neu', { daten: { token, passwort: pw.value } }), { pruefen: pwGleich(pw, pw2), bleibt: true, danach: nachAnmeldung });
  };
  seite(h('form', { class: 'login', onsubmit: los },
    h('h1', { text: 'Neues Passwort' }),
    feld('Neues Passwort', pw, 'mindestens 10 Zeichen'),
    feld('Passwort wiederholen', pw2),
    knopfLos));
}

/* ---------- Reisen ---------- */

const datumText = iso => (iso ? `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}` : '');
const reiseDaten = r => r.stopps.map(s => s.datum).filter(Boolean).sort();
function reiseZeitraum(r) {
  const d = reiseDaten(r);
  if (!d.length) return 'ohne Datum';
  return d[0] === d[d.length - 1] ? datumText(d[0]) : `${datumText(d[0])} – ${datumText(d[d.length - 1])}`;
}

async function reisenAnsicht() {
  try { STAND = await api('daten'); } catch { /* mit vorhandenem Stand */ }
  const heute = new Date().toISOString().slice(0, 10);
  const reisen = [...(STAND.reisen || [])].sort((a, b) => (reiseDaten(b)[0] || '9999').localeCompare(reiseDaten(a)[0] || '9999') || b.nr - a.nr);
  const liste = h('div', { class: 'liste' });
  if (!reisen.length) liste.append(h('p', { class: 'vw-leer', text: 'Noch keine Routen. Lege die erste an – geplant oder nachträglich.' }));
  for (const r of reisen) {
    const start = reiseDaten(r)[0];
    const geplant = start && start > heute;
    const zeile = h('a', { class: 'zeile', href: `#/einstellungen/reise/${r.nr}` },
      h('span', { class: 'nr zahl', text: pad(r.nr, 2) }),
      h('span', { class: 'mitte' },
        h('span', { class: 'titel', text: r.titel }),
        h('span', { class: 'unter zahl', text: `${reiseZeitraum(r)} · ${r.stopps.length} ${r.stopps.length === 1 ? 'Stopp' : 'Stopps'}${geplant ? ' · geplant' : ''}${vonText(r)}` })),
      h('span', { class: `status ${r.status}`, text: STATUS_NAME[r.status] || 'Entwurf' }));
    const w = wischZeile(zeile, { label: `Route „${r.titel}“ teilen`, tat: () => routeTeilen(r) });
    liste.append(w);
  }
  seite(
    h('header', { class: 'vw-kopf' },
      h('div', { class: 'kopfzeile' }, h('h1', { text: 'Routen' }), istAdmin() ? null : h('a', { class: 'knopf', href: '#/einstellungen/reise/neu', text: '+ Neue Route' }))),
    liste,
    navigation('reisen'));
}

/* Ortssuche als eigenständiges Feld (für Stopps) */
function ortFeld(ort, waehlen) {
  const eingabe = h('input', { type: 'text', autocomplete: 'off', value: ort ? ort.name : '', placeholder: 'Ort suchen, z. B. Bergen', role: 'combobox', 'aria-expanded': 'false', 'aria-autocomplete': 'list' });
  const vorschlaege = h('ul', { class: 'vorschlaege', role: 'listbox', hidden: true });
  let timer = null, nr = 0;
  const suchen = async () => {
    const q = eingabe.value.trim();
    if (q.length < 2) { vorschlaege.hidden = true; return; }
    const meine = ++nr;
    vorschlaege.replaceChildren(h('li', { class: 'laedt', text: 'Suche …' }));
    vorschlaege.hidden = false;
    try {
      const r = await api('ort', { query: { q } });
      if (meine !== nr) return;
      vorschlaege.replaceChildren();
      if (!r.treffer.length) vorschlaege.append(h('li', { class: 'laedt', text: 'Kein Treffer' }));
      for (const t of r.treffer) {
        const li = h('li', { role: 'option', tabindex: '0' },
          h('span', { class: 'v-name' }, h('strong', { text: t.name }), t.typ !== 'land' && t.landName ? `, ${t.landName}` : ''),
          h('span', { class: 'v-typ', text: TYP_NAME[t.typ] }));
        const nehmen = () => { eingabe.value = t.name; vorschlaege.hidden = true; eingabe.setAttribute('aria-expanded', 'false'); waehlen(t); };
        li.addEventListener('click', nehmen);
        li.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); nehmen(); } });
        vorschlaege.append(li);
      }
      eingabe.setAttribute('aria-expanded', 'true');
    } catch (err) { vorschlaege.replaceChildren(h('li', { class: 'laedt', text: err.message })); }
  };
  eingabe.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(suchen, 650); });
  eingabe.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); clearTimeout(timer); suchen(); } });
  const box = h('div', { class: 'ort' }, eingabe, vorschlaege);
  box.eingabe = eingabe;
  return box;
}

function reiseAnsicht(nr) {
  const vorhanden = nr ? (STAND.reisen || []).find(r => r.nr === nr) : null;
  if (nr && !vorhanden) { location.hash = '#/einstellungen/reisen'; return; }
  const r = vorhanden ? structuredClone(vorhanden) : { nr: null, titel: '', text: '', status: 'entwurf', stopps: [] };
  ungespeichert = false;
  let basis = vorhanden ? structuredClone(vorhanden) : null; // Stand auf dem Server, soweit hier bekannt
  darfAuffrischen = () => true;
  const geaendert = () => { ungespeichert = true; standEl.textContent = 'Nicht gespeichert'; };
  const standEl = h('span', { class: 'album-nr', text: r.nr ? `Route ${pad(r.nr, 2)}` : 'Neue Route' });

  const ueberschrift = h('h1', { text: r.titel || 'Neue Route' });
  const titel = h('input', { type: 'text', maxlength: '80', value: r.titel, oninput: () => { r.titel = titel.value; ueberschrift.textContent = titel.value || 'Neue Route'; geaendert(); } });
  const text = h('textarea', { rows: '2', maxlength: '1200', placeholder: 'Optional: ein, zwei Sätze zur Route', oninput: () => { r.text = text.value; geaendert(); } });
  text.value = r.text || '';
  const statusFeld = h('fieldset', { class: 'segment-feld' }, h('legend', { text: 'Status' }), h('div', { class: 'segment' },
    ...['entwurf', 'link', 'online'].map(st => h('label', { class: r.status === st ? 'an' : '' },
      h('input', { type: 'radio', name: 'reisestatus', value: st, checked: r.status === st, onchange: () => {
        r.status = st;
        statusFeld.querySelectorAll('label').forEach(l => l.classList.toggle('an', l.querySelector('input').checked));
        flaeche();
        geaendert();
      } }), STATUS_NAME[st]))),
    h('p', { class: 'hinweis', text: 'Mit Link: nur sichtbar für Freigabelinks, die diese Route enthalten (unter „Freigaben“). Verknüpfte Alben erscheinen nur, wenn sie selbst sichtbar sind.' }));
  const flaeche = segmentFlaeche(statusFeld.querySelector('.segment'));

  const alben = [...STAND.alben].sort((a, b) => (b.jahr - a.jahr) || (b.monat - a.monat) || (b.nr - a.nr));
  const stoppsEl = h('div', { class: 'stopps' });
  const zeichnen = fokus => {
    stoppsEl.replaceChildren(...r.stopps.map((st, i) => stoppZeile(st, i)),
      h('button', { type: 'button', class: 'knopf fertig', text: '+ Stopp', onclick: () => {
        const letzter = r.stopps[r.stopps.length - 1];
        r.stopps.push({ ort: null, datum: letzter ? letzter.datum : '', verkehr: '', notiz: '', album: null });
        geaendert();
        zeichnen(r.stopps.length - 1);
      } }));
    if (fokus !== undefined) stoppsEl.children[fokus]?.querySelector('input')?.focus();
  };
  const stoppZeile = (st, i) => {
    const nrText = pad(i + 1, 2);
    const kurzName = h('span', { class: 'stopp-name', text: st.ort ? st.ort.name : 'Neuer Stopp' });
    const ort = ortFeld(st.ort, t => { st.ort = t; kurzName.textContent = t.name; geaendert(); });
    ort.eingabe.setAttribute('aria-label', `Ort von Stopp ${i + 1}`);
    const datum = h('input', { type: 'date', 'aria-label': 'Datum', title: 'Datum', value: st.datum || '', oninput: () => { st.datum = datum.value; geaendert(); } });
    const verkehr = h('select', { 'aria-label': 'Anreise', title: 'Anreise', onchange: () => { st.verkehr = verkehr.value; geaendert(); } },
      ...Object.entries(VERKEHR_NAME).map(([k, v]) => h('option', { value: k, text: k ? v : 'Anreise', selected: (st.verkehr || '') === k })));
    const album = h('select', { 'aria-label': 'Album', title: 'Album', onchange: () => { st.album = album.value ? Number(album.value) : null; geaendert(); } },
      h('option', { value: '', text: 'Ohne Bilder' }),
      ...alben.map(a => h('option', { value: String(a.nr), text: `${a.titel} · ${MON[a.monat - 1]} ${a.jahr}`, selected: st.album === a.nr })));
    // Notiz erst nach Tipp auf das Sprechblasen-Symbol
    const notiz = h('textarea', { rows: '2', maxlength: '600', 'aria-label': 'Notiz', placeholder: 'Notiz zum Stopp (erscheint auch ohne Bilder)', oninput: () => { st.notiz = notiz.value; notizKnopf.classList.toggle('hat', !!notiz.value.trim()); geaendert(); } });
    notiz.value = st.notiz || '';
    const notizHuelle = h('div', { class: 'stopp-notiz', hidden: !st.notiz, 'data-auf': st.notiz ? '1' : '' }, notiz);
    const notizKnopf = h('button', { type: 'button', class: `mini notiz-knopf${st.notiz ? ' hat' : ''}`, 'aria-label': 'Notiz', 'aria-expanded': String(!!st.notiz), icon: 'notiz', onclick: () => {
      const auf = notizKnopf.getAttribute('aria-expanded') !== 'true';
      klappen(notizHuelle, auf, { luecke: 8 });
      notizKnopf.setAttribute('aria-expanded', String(auf));
      if (auf) notiz.focus({ preventScroll: true });
    } });
    const weg = h('button', { type: 'button', class: 'mini gefahr', 'aria-label': `Stopp ${i + 1} entfernen, gedrückt halten`, icon: 'zu' });
    const karte = h('div', { class: 'stopp' },
      // nur im Sortiermodus sichtbar: Nummer und Name
      h('div', { class: 'stopp-kurz', 'aria-hidden': 'true' }, h('span', { class: 'stopp-nr zahl', text: nrText }), kurzName),
      h('div', { class: 'stopp-zeile' },
        h('span', { class: 'stopp-nr zahl', text: nrText }),
        ort,
        notizKnopf,
        weg),
      h('div', { class: 'stopp-felder' }, datum, verkehr, album),
      notizHuelle);
    halteSymbol(weg, 600, () => {
      const i0 = r.stopps.indexOf(st);
      if (i0 >= 0) r.stopps.splice(i0, 1);
      geaendert();
      rutschen([...stoppsEl.children].filter(x => x !== karte), () => karte.remove(), 300);
      stoppsEl.querySelectorAll('.stopp').forEach((n, k) => n.querySelectorAll('.stopp-nr').forEach(x => { x.textContent = pad(k + 1, 2); }));
    }, () => meldung('Zum Entfernen gedrückt halten.'), 'Stopp entfernen?');
    karte.stopp = st;
    stoppSortierbar(karte);
    return karte;
  };

  /* Gedrückt halten: alle Stopps auf Nummer und Name zusammenklappen, gehaltene Karte schief, per Ziehen umsortieren */
  let ziehen = null, rollen = 0;
  const stoppSortierbar = karte => {
    let timer = 0, start = null;
    const istFeld = t => t instanceof Element && !!t.closest('input, select, textarea, button, .vorschlaege');
    const abbrechen = () => { clearTimeout(timer); timer = 0; start = null; };
    const beginnen = y => {
      timer = 0;
      ziehen = { karte, y, griff: 0 };
      if (navigator.vibrate) navigator.vibrate(12);
      document.activeElement && document.activeElement.blur && document.activeElement.blur();
      stoppsEl.classList.add('sortieren');
      stoppsEl.parentNode.classList.add('sortiert'); // Umgebung tritt zurück
      karte.classList.add('zieht');
      // nach dem Zusammenklappen: Karte mittig unter den Finger
      ziehen.griff = karte.getBoundingClientRect().height / 2;
      // die zusammengeklappte Liste so rollen, dass der Platz der Karte unter dem Finger bleibt
      const sc = stoppsEl.closest('.unterseite-scroll') || document.scrollingElement;
      sc.scrollTop += karte.getBoundingClientRect().top - (y - ziehen.griff);
      setzenY(y);
    };
    karte.addEventListener('touchstart', e => {
      if (e.touches.length !== 1 || istFeld(e.target)) return;
      start = { x: e.touches[0].clientX, y: e.touches[0].clientY };
      timer = setTimeout(() => beginnen(start.y), 420);
    }, { passive: true });
    karte.addEventListener('touchmove', e => {
      const t = e.touches[0];
      if (timer && start && Math.hypot(t.clientX - start.x, t.clientY - start.y) > 8) { abbrechen(); return; }
      if (!ziehen || ziehen.karte !== karte) return;
      if (e.cancelable) e.preventDefault(); // nicht scrollen, nicht zurückwischen
      e.stopPropagation();
      bewegen(t.clientY);
    }, { passive: false });
    const ende = () => { abbrechen(); if (ziehen && ziehen.karte === karte) ablegen(); };
    karte.addEventListener('touchend', ende);
    karte.addEventListener('touchcancel', ende);
    // Maus: ebenso gedrückt halten
    karte.addEventListener('mousedown', e => {
      if (e.button !== 0 || istFeld(e.target) || ('ontouchstart' in window && e.sourceCapabilities && e.sourceCapabilities.firesTouchEvents)) return;
      start = { x: e.clientX, y: e.clientY };
      timer = setTimeout(() => beginnen(start.y), 420);
      const zug = ev => {
        if (timer && start && Math.hypot(ev.clientX - start.x, ev.clientY - start.y) > 8) { abbrechen(); return; }
        if (ziehen && ziehen.karte === karte) { ev.preventDefault(); bewegen(ev.clientY); }
      };
      const los = () => { removeEventListener('mousemove', zug); removeEventListener('mouseup', los); ende(); };
      addEventListener('mousemove', zug);
      addEventListener('mouseup', los);
    });
    karte.addEventListener('contextmenu', e => { if (timer || ziehen) e.preventDefault(); });
  };
  // Platz der gehaltenen Karte im Fenster, ohne ihre Verschiebung
  const platzOben = k => stoppsEl.getBoundingClientRect().top + k.offsetTop - stoppsEl.offsetTop;
  const setzenY = y => {
    const k = ziehen.karte;
    if (!ziehen.f) {
      k.style.transition = 'none';
      ziehen.f = feder(oben => {
        const d = oben - platzOben(k);
        k.style.transform = `translateY(${d.toFixed(1)}px) rotate(${(-2.5 * (0.3 + 0.7 * Math.min(1, Math.abs(d) / 28))).toFixed(2)}deg)`;
      }, platzOben(k));
    }
    // Magnet: nahe an einem Platz zieht er die Karte an, dazwischen folgt sie wieder dem Finger
    const basis = platzOben(k), roh = y - ziehen.griff - basis, reich = (k.offsetHeight + 10) * 0.58, a = Math.abs(roh) / reich;
    ziehen.f.nach(basis + (a >= 1 ? roh : roh * a * a), { k: 1500, z: 0.9, rest: 0.2 });
  };
  const bewegen = y => {
    ziehen.y = y;
    const k = ziehen.karte;
    // am Nachbarn vorbei: im DOM umstellen, der Nachbar gleitet an seinen neuen Platz
    const karten = [...stoppsEl.querySelectorAll('.stopp')];
    const ki = karten.indexOf(k);
    for (const [ni, n] of karten.entries()) {
      if (n === k) continue;
      const r0 = n.getBoundingClientRect();
      const mitte = r0.top + r0.height / 2;
      const nah = (k.offsetHeight + 10) * 0.42; // rastet um, sobald gut die Hälfte des Wegs geschafft ist
      if ((ni < ki && y < mitte + nah) || (ni > ki && y > mitte - nah)) {
        if (ni < ki) stoppsEl.insertBefore(k, n); else stoppsEl.insertBefore(k, n.nextSibling);
        const d = r0.top - n.getBoundingClientRect().top;
        n.style.transition = 'none';
        n.style.transform = `translateY(${d}px)`;
        n.getBoundingClientRect();
        if (navigator.vibrate) navigator.vibrate(6);
        n.style.transition = 'transform .22s cubic-bezier(.2, .8, .2, 1)';
        n.style.transform = '';
        break;
      }
    }
    // Nummern im Sortiermodus mitzählen
    stoppsEl.querySelectorAll('.stopp').forEach((n, i) => { n.querySelector('.stopp-kurz .stopp-nr').textContent = pad(i + 1, 2); });
    setzenY(y);
    // am Rand: mitscrollen
    const sc = stoppsEl.closest('.unterseite-scroll') || document.scrollingElement;
    const unten = innerHeight - 150, oben = 110;
    cancelAnimationFrame(rollen);
    if (y > unten || y < oben) {
      const schritt = () => {
        if (!ziehen) return;
        sc.scrollTop += ziehen.y > unten ? 8 : -8;
        setzenY(ziehen.y);
        rollen = requestAnimationFrame(schritt);
      };
      rollen = requestAnimationFrame(schritt);
    }
  };
  const ablegen = () => {
    cancelAnimationFrame(rollen);
    const k = ziehen.karte;
    if (ziehen.f) ziehen.f.halt();
    ziehen = null;
    const neu = [...stoppsEl.querySelectorAll('.stopp')].map(n => n.stopp);
    const anders = neu.some((st, i) => st !== r.stopps[i]);
    // gerade an den Platz gleiten, dann wieder aufklappen
    k.style.transition = 'transform .2s ease';
    k.style.transform = '';
    setTimeout(() => {
      const stelle = k.getBoundingClientRect().top;
      stoppsEl.classList.remove('sortieren');
      stoppsEl.parentNode.classList.remove('sortiert');
      k.classList.remove('zieht');
      if (anders) { r.stopps = neu; geaendert(); }
      zeichnen();
      const da = [...stoppsEl.querySelectorAll('.stopp')].find(n => n.stopp === k.stopp);
      const sc = stoppsEl.closest('.unterseite-scroll') || document.scrollingElement;
      if (da) sc.scrollTop += da.getBoundingClientRect().top - Math.max(80, Math.min(stelle, innerHeight - 300));
    }, 200);
  };
  zeichnen();

  const speichernKnopf = h('button', { type: 'button', class: 'knopf voll', text: 'Route speichern', onclick: () => {
    if (!r.titel.trim()) { meldung('Bitte einen Titel eingeben.', 'fehler'); titel.focus(); return; }
    const ohneOrt = r.stopps.filter(st => !st.ort).length, neu = !r.nr;
    ringTat(speichernKnopf, async () => {
      const antwort = await api('reise_speichern', { daten: { nr: r.nr, ...nurGeaendert(r, basis, ['titel', 'text', 'status', 'stopps']) } });
      Object.assign(r, antwort.reise);
      basis = structuredClone(antwort.reise);
      const liste = STAND.reisen || (STAND.reisen = []);
      const i = liste.findIndex(x => x.nr === r.nr);
      if (i >= 0) liste[i] = structuredClone(antwort.reise); else liste.push(structuredClone(antwort.reise));
      ungespeichert = false;
      standEl.textContent = `Route ${pad(r.nr, 2)} · gespeichert`;
    }, { bleibt: neu, danach: () => {
      if (ohneOrt) meldung(`${ohneOrt} Stopp${ohneOrt === 1 ? '' : 's'} ohne Ort wurde${ohneOrt === 1 ? '' : 'n'} weggelassen.`);
      if (neu) location.replace(`#/einstellungen/reise/${r.nr}`); else if (ohneOrt) zeichnen();
    } });
  } });
  const loeschenKnopf = r.nr ? loeschBalken('Route löschen', `Route „${r.titel}“ löschen?`, () => {
    ungespeichert = false;
    eintragLoeschen('reise', r);
    location.hash = '#/einstellungen/reisen';
  }) : null;

  seite(
    h('header', { class: 'vw-kopf schmal' }, standEl),
    h('div', { class: 'formular' },
      ueberschrift,
      feld('Titel', titel),
      feld('Text', text),
      statusFeld,
      h('h2', { class: 'label abstand', text: 'Stopps' }),
      h('p', { class: 'hinweis', text: 'Reihenfolge = Route. Zum Umsortieren einen Stopp gedrückt halten und ziehen. Bilder sind optional: Stopps ohne Album erscheinen als Textblatt.' }),
      stoppsEl,
      speichernKnopf,
      loeschenKnopf),
    navigation('reisen'));
  if (!r.nr) titel.focus();
}

/* ---------- Schnittstelle für die Website ---------- */

let ZIEL = null, AKTUELL = null, hintergrundGestartet = false;

async function vorbereiten() {
  const s = await api('status');
  CSRF = s.csrf;
  if (!s.eingerichtet) return 'einrichten';
  if (!s.angemeldet) return 'anmelden';
  STAND = await api('daten');
  besitzerMerken(STAND.besitzer);
  ichMerken(STAND.ich);
  if (!hintergrundGestartet) {
    hintergrundGestartet = true;
    if (!s.https) meldung('Achtung: Die Verbindung ist nicht verschlüsselt (kein HTTPS).', 'fehler');
    setTimeout(regionenNachtragen, 1500);
    setTimeout(farbenNachtragen, 2500);
  }
  return 'ok';
}

/* Eine Seite der Verwaltung in das Element ziel zeichnen. ansicht: { seite, nr } */
async function zeigen(ziel, ansicht) {
  ZIEL = ziel;
  AKTUELL = ansicht;
  ungespeichert = false;
  sofortSpeichern = null;
  darfAuffrischen = null;
  try {
    const { seite: s0, nr: n0 } = ansicht;
    // Einladung und neues Passwort funktionieren ohne Anmeldung
    if (s0 === 'einladung' || s0 === 'passwort') {
      CSRF = (await api('status')).csrf;
      if (ZIEL !== ziel) return;
      if (s0 === 'einladung') einladungAnsicht(String(n0 || '')); else passwortNeuAnsicht(String(n0 || ''));
      return;
    }
    const stand = await vorbereiten();
    if (ZIEL !== ziel) return;
    if (stand === 'einrichten') { einrichtenAnsicht(); return; }
    if (stand === 'anmelden') { loginAnsicht(); return; }
    const { seite: s, nr } = ansicht;
    if (s === 'album') albumAnsicht(nr || null);
    else if (s === 'reise') reiseAnsicht(nr || null);
    else if (s === 'reisen') reisenAnsicht();
    else if (s === 'freigaben') freigabenAnsicht();
    else if (s === 'konto') kontoAnsicht();
    else if (s === 'konten') kontenAnsicht();
    else if (s === 'nutzer') nutzerAnsicht(Number(ansicht.nr));
    else if (s === 'benachrichtigungen') benachrichtigungAnsicht();
    else if (s === 'mail') mailAnsicht();
    else if (s === 'protokoll') protokollAnsicht();
    else if (s.startsWith('info-')) infoseiteAnsicht(s.slice(5));
    else listeAnsicht();
  } catch (err) {
    if (ZIEL !== ziel) return;
    if (err.code !== 0 && !(err.code >= 500)) { seite(h('div', { class: 'login' }, h('h1', { text: 'Fehler' }), h('p', { text: err.message }))); return; }
    // ohne Verbindung: dieselbe Seite wie in den Ansichten, sie versucht es von selbst weiter
    const n = netzSeite(netzGrund(err.code), () => nochmal());
    let laeuft = false;
    const nochmal = async () => {
      if (laeuft || ZIEL !== ziel || !n.el.isConnected) return;
      laeuft = true;
      try { await api('status'); } catch (e) { n.setzen(netzGrund(e.code)); laeuft = false; return; }
      await n.fertig();
      if (ZIEL === ziel && n.el.isConnected) zeigen(ziel, ansicht);
    };
    seite(n.el);
    const uhr = setInterval(() => { if (!n.el.isConnected) { clearInterval(uhr); removeEventListener('online', nochmal); } else if (!document.hidden) nochmal(); }, 10000);
    addEventListener('online', nochmal);
  }
}

/* Vor dem Verlassen einer Seite: bestehende Alben sofort sichern, sonst bei ungespeicherten Änderungen nachfragen */
function verlassen() {
  if (ungespeichert && sofortSpeichern && AKTUELL && AKTUELL.seite === 'album' && AKTUELL.nr) { sofortSpeichern(); ungespeichert = false; return true; }
  if (ungespeichert && !confirm('Es gibt ungespeicherte Änderungen. Trotzdem verlassen?')) return false;
  ungespeichert = false;
  return true;
}
addEventListener('beforeunload', e => { if (ungespeichert) { if (sofortSpeichern && AKTUELL && AKTUELL.seite === 'album' && AKTUELL.nr) { sofortSpeichern(); return; } e.preventDefault(); e.returnValue = ''; } });

/* App in den Hintergrund: offene Albumänderung sofort sichern (iOS schließt ohne Vorwarnung). Zurück: hat ein anderes
   Gerät dasselbe Album oder dieselbe Route geändert, den Editor mit dem neuen Stand zeichnen, solange hier nichts offen ist */
const offenSichern = () => { if (ungespeichert && sofortSpeichern) sofortSpeichern(); };
addEventListener('pagehide', offenSichern);
addEventListener('online', offenSichern); // ohne Internet liegen Gebliebenes nachholen
document.addEventListener('visibilitychange', async () => {
  if (document.hidden) { offenSichern(); return; }
  const hier = AKTUELL, ziel = ZIEL;
  const frei = () => AKTUELL === hier && ZIEL && ZIEL.isConnected && !ungespeichert && !AUSSTEHEND.size && darfAuffrischen && darfAuffrischen();
  if (!hier || !hier.nr || !['album', 'reise'].includes(hier.seite) || !frei()) return;
  try {
    const d = await api('daten'), art = hier.seite === 'album' ? 'alben' : 'reisen';
    if (!frei()) return;
    const stand = x => JSON.stringify([x && x.geaendert, x && x.status, x && (x.fotos || []).map(f => f.nr)]);
    const alt = stand((STAND[art] || []).find(x => x.nr === hier.nr)), neu = stand((d[art] || []).find(x => x.nr === hier.nr));
    STAND = d;
    if (alt === neu) return;
    const sc = ziel.closest('.unterseite-scroll') || ziel.querySelector('.unterseite-scroll') || document.scrollingElement, y = sc.scrollTop;
    await zeigen(ziel, hier);
    sc.scrollTop = y;
  } catch { /* offline: beim nächsten Mal */ }
});

const beschaeftigt = () => ungespeichert || SPEICHERT.size > 0 || AUSSTEHEND.size > 0 || !!(darfAuffrischen && !darfAuffrischen());
window.Verwaltung = { zeigen, verlassen, beschaeftigt, abschliessen: jetztAusfuehren };

/* Regionen (übergeordnete Verwaltungsebenen) fehlender Orte still im Hintergrund nachtragen */
let regionenLaeuft = false;
async function regionenNachtragen() {
  if (regionenLaeuft) return;
  regionenLaeuft = true;
  try {
    for (let i = 0; i < 300; i++) {
      const r = await api('regionen_nachtragen', { daten: {} });
      if (!r.offen || r.fehler) break;
    }
  } catch { /* beim nächsten Laden erneut */ }
  regionenLaeuft = false;
}

/* Besitzeransicht: nach dem Anmelden zeigt die Website auf diesem Gerät alle Alben (auch Entwürfe und „Mit Link“),
   auch in der Web-App vom Home-Bildschirm. Gilt bis zum Abmelden oder bis zum nächsten Passwortwechsel. */
const imApp = () => !!(navigator.standalone || (window.matchMedia && matchMedia('(display-mode: standalone)').matches));

function besitzerMerken(token) {
  try {
    if (token && /^[A-Za-z0-9_-]{16,64}$/.test(token)) localStorage.setItem('besitzer', token);
    else localStorage.removeItem('besitzer');
  } catch { /* privat: ohne Besitzeransicht */ }
}

/* Angemeldetes Konto (Nickname, Rolle) für die Einstellungen der Website merken */
function ichMerken(ich) {
  try {
    if (ich && ich.id) localStorage.setItem('ich', JSON.stringify({ id: ich.id, nick: ich.nick, rolle: ich.rolle }));
    else localStorage.removeItem('ich');
  } catch { /* privat */ }
}

/* Farbwerte älterer Fotos (für die Sortierung „Farbe“ im Kontaktbogen) still nachtragen */
let farbenLaeuft = false;
async function farbenNachtragen() {
  if (farbenLaeuft) return;
  farbenLaeuft = true;
  try {
    for (let i = 0; i < 200; i++) {
      const r = await api('farben_nachtragen', { daten: {} });
      if (!r.offen) break;
    }
  } catch { /* beim nächsten Laden erneut */ }
  farbenLaeuft = false;
}
