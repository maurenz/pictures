/* Foto-Portfolio · Verwaltung – wird von der Website in den Einstellungen nachgeladen (Unterseiten) */
import { geoOrthographic, geoPath } from 'd3-geo';
import { feature, merge } from 'topojson-client';
import { exifLesen } from './exif.js';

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

/* knopf: Element oder Liste von Elementen hinter der Zeile; gesperrt: Zeile lässt sich nur ein Stück ziehen und federt zurück */
function wischZeile(zeile, knopf, gesperrt = false) {
  const knoepfe = [].concat(knopf);
  const wrap = h('div', { class: 'wisch' }, h('div', { class: 'wisch-knoepfe' }, ...knoepfe), zeile);
  const BREITE = 92 * knoepfe.length;
  let start = null, dx = 0, offen = false, aktiv = false, gewischt = false;
  const setzen = (x, weich) => {
    zeile.style.transition = weich ? 'transform .34s cubic-bezier(.2, .9, .25, 1.15)' : 'none';
    zeile.style.transform = x ? `translateX(${x}px)` : '';
  };
  const zu = () => { offen = false; wrap.classList.remove('offen'); setzen(0, true); if (WISCH_ZU === zu) WISCH_ZU = null; };
  wrap.addEventListener('touchstart', e => {
    if (e.touches.length !== 1) { start = null; return; }
    start = { x: e.touches[0].clientX, y: e.touches[0].clientY, basis: offen ? -BREITE : 0 };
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
    let ziel = start.basis + x;
    if (gesperrt) ziel = Math.max(-40, Math.min(0, ziel * 0.35));
    else ziel = Math.min(0, ziel < -BREITE ? -BREITE + (ziel + BREITE) * 0.25 : ziel);
    dx = ziel;
    setzen(ziel, false);
    if (e.cancelable) e.preventDefault();
    e.stopPropagation();
  }, { passive: false });
  const ende = () => {
    if (!start) return;
    const war = aktiv, war0 = offen;
    start = null; aktiv = false;
    if (!war) return;
    gewischt = true;
    setTimeout(() => { gewischt = false; }, 350);
    if (!gesperrt && dx < (war0 ? 46 - BREITE : -46)) { offen = true; wrap.classList.add('offen'); setzen(-BREITE, true); WISCH_ZU = zu; }
    else zu();
  };
  wrap.addEventListener('touchend', ende);
  wrap.addEventListener('touchcancel', ende);
  // Antippen nach dem Wischen oder bei offener Zeile: nur schließen
  zeile.addEventListener('click', e => { if (offen || gewischt) { e.preventDefault(); e.stopPropagation(); if (offen) zu(); } }, true);
  return wrap;
}

/* Zeile einklappen und entfernen */
function zeileEntfernen(wrap) {
  wrap.style.height = `${wrap.offsetHeight}px`;
  wrap.getBoundingClientRect();
  wrap.classList.add('weg');
  setTimeout(() => wrap.remove(), 320);
}

const loeschKnopf = (label, aktion) => h('button', { type: 'button', class: 'wisch-knopf loeschen', 'aria-label': label, onclick: aktion }, h('span', { icon: 'muell' }), h('span', { text: 'Löschen' }));
const teilenKnopf = (label, aktion) => h('button', { type: 'button', class: 'wisch-knopf teilen', 'aria-label': label, onclick: () => { if (WISCH_ZU) WISCH_ZU(); aktion(); } }, h('span', { icon: 'teilen' }), h('span', { text: 'Teilen' }));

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
  if (r.status !== 'online') { meldung('Die Route ist noch ein Entwurf. Zum Teilen auf „Online“ stellen.', 'fehler'); return; }
  if (!r.stopps.length) { meldung('Die Route hat noch keine Stopps.', 'fehler'); return; }
  window.Pictures.teilen(r.titel, `#/reise/${r.nr}`);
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
let sofortSpeichern = null;
const nummerText = nr => { const n = STAND.nummern && STAND.nummern[nr]; return n ? pad(n, 2) : '–'; };

class ApiFehler extends Error {
  constructor(text, code) { super(text); this.code = code; }
}

async function api(aktion, { daten, methode, query } = {}) {
  const url = `admin/api.php?aktion=${aktion}${query ? `&${new URLSearchParams(query)}` : ''}`;
  const opt = { method: methode || (daten ? 'POST' : 'GET'), headers: { 'X-CSRF': CSRF }, credentials: 'same-origin', cache: 'no-store' };
  if (daten) { opt.headers['Content-Type'] = 'application/json'; opt.body = JSON.stringify(daten); }
  let r;
  try { r = await fetch(url, opt); } catch { throw new ApiFehler('Keine Verbindung zum Server.', 0); }
  let j = null;
  try { j = await r.json(); } catch { /* leer */ }
  if (!r.ok || !j || !j.ok) {
    if (r.status === 401) { setTimeout(() => zeigen(ZIEL, AKTUELL), 50); }
    throw new ApiFehler((j && j.fehler) || `Fehler ${r.status}`, r.status);
  }
  return j;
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
  if (ZIEL.parentNode) ZIEL.parentNode.scrollTop = 0;
}

function feld(label, eingabe, zusatz) {
  const id = `f${Math.random().toString(36).slice(2, 8)}`;
  eingabe.id = id;
  return h('div', { class: 'feld' }, h('label', { for: id }, label, zusatz ? h('span', { class: 'zusatz', text: zusatz }) : null), eingabe);
}

function knopf(text, onclick, klasse = 'knopf') {
  return h('button', { type: 'button', class: klasse, text, onclick });
}

function einrichtenAnsicht() {
  const code = h('input', { type: 'text', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false' });
  const email = h('input', { type: 'email', autocomplete: 'username', inputmode: 'email', autocapitalize: 'off' });
  const pw = h('input', { type: 'password', autocomplete: 'new-password', minlength: '10' });
  const pw2 = h('input', { type: 'password', autocomplete: 'new-password' });
  const los = async e => {
    e.preventDefault();
    if (pw.value !== pw2.value) { meldung('Die Passwörter stimmen nicht überein.', 'fehler'); return; }
    try {
      const r = await api('einrichten', { daten: { code: code.value, email: email.value, passwort: pw.value } });
      besitzerMerken(r.besitzer);
      ichMerken(r.ich);
      CSRF = r.csrf;
      meldung('Verwaltung eingerichtet.');
      zeigen(ZIEL, AKTUELL);
    } catch (err) { meldung(err.message, 'fehler'); }
  };
  seite(h('form', { class: 'login', onsubmit: los },
    h('p', { class: 'kicker', text: 'Verwaltung' }),
    h('h1', { text: 'Einrichten' }),
    h('p', { class: 'hinweis', text: 'Den Einrichtungscode findest du in der Datei EINRICHTUNGSCODE.txt im heruntergeladenen Paket. Wähle danach ein Passwort mit mindestens 10 Zeichen.' }),
    feld('Einrichtungscode', code),
    feld('E-Mail des Admin-Kontos', email),
    feld('Neues Passwort', pw),
    feld('Passwort wiederholen', pw2),
    h('button', { type: 'submit', class: 'knopf voll', text: 'Einrichten' })));
  code.focus();
}

function loginAnsicht() {
  const email = h('input', { type: 'email', autocomplete: 'username', inputmode: 'email' });
  const pw = h('input', { type: 'password', autocomplete: 'current-password' });
  const los = async e => {
    e.preventDefault();
    try {
      const r = await api('anmelden', { daten: { email: email.value, passwort: pw.value } });
      besitzerMerken(r.besitzer);
      ichMerken(r.ich);
      CSRF = r.csrf;
      zeigen(ZIEL, AKTUELL);
    } catch (err) { meldung(err.message, 'fehler'); pw.select(); }
  };
  seite(h('form', { class: 'login', onsubmit: los },
    h('h1', { text: 'Anmelden' }),
    h('p', { class: 'hinweis', text: 'Bitte erneut anmelden, um fortzufahren.' }),
    feld('E-Mail', email),
    feld('Passwort', pw),
    h('button', { type: 'submit', class: 'knopf voll', text: 'Anmelden' })));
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
    const w = wischZeile(zeile, [teilenKnopf(`Album „${a.titel}“ teilen`, () => albumTeilen(a)), loeschKnopf(`Album „${a.titel}“ löschen`, async () => {
      try {
        await api('album_loeschen', { daten: { nr: a.nr } });
        STAND.alben = STAND.alben.filter(x => x.nr !== a.nr);
        zeileEntfernen(w);
        meldung('Album gelöscht.');
      } catch (err) { meldung(err.message, 'fehler'); }
    })]);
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
        geaendert();
      } }), STATUS_NAME[s]))),
    h('p', { class: 'hinweis', text: 'Mit Link: nur sichtbar für Freigabelinks, die dieses Album enthalten (unter „Freigaben“).' }));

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
    const istTitel = a.titelbild === f.nr;
    let loeschenBereit = false;
    const loeschen = h('button', { type: 'button', class: 'k-loeschen', 'aria-label': `Foto ${pad(k + 1, 3)} löschen`, icon: 'zu' });
    loeschen.addEventListener('click', async () => {
      if (!loeschenBereit) { loeschenBereit = true; loeschen.classList.add('bereit'); loeschen.textContent = 'Löschen?'; setTimeout(() => { loeschenBereit = false; loeschen.classList.remove('bereit'); loeschen.innerHTML = ICON.zu; }, 3000); return; }
      ring.start('foto');
      try {
        const r = await api('foto_loeschen', { daten: { nr: a.nr, foto: f.nr } });
        a.fotos = r.album.fotos; a.titelbild = r.album.titelbild;
        syncStand(r.album);
        fotosZeichnen();
        meldung('Foto gelöscht.');
        ring.ende('foto');
      } catch (err) { ring.ende('foto', 'fehler'); meldung(err.message, 'fehler'); }
    });
    return h('div', { class: 'kachel', 'data-nr': f.nr },
      h('img', { src: `media/${a.nr}/${pad(f.nr, 3)}-400.${f.ext}`, alt: '', loading: 'lazy', draggable: 'false' }),
      h('span', { class: 'k-nr zahl', text: pad(k + 1, 3) }),
      h('span', { class: 'k-griff', 'aria-hidden': 'true', icon: 'griff' }),
      loeschen);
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
    const fortschritt = h('span', { class: 'balken' }, h('i'));
    const status = h('span', { class: 'k-status', text: 'Wartet …' });
    const platz = h('div', { class: 'kachel laedt' }, status, fortschritt);
    if (alterPlatz) alterPlatz.replaceWith(platz);
    else raster.insertBefore(platz, raster.lastElementChild);
    schlange.push({ d, platz, status, fortschritt });
  };
  const fehlerKachel = (eintrag, text) => {
    const { d, platz, status } = eintrag;
    status.textContent = text;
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
      const { d, platz, status, fortschritt } = eintrag;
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
        const foto = await hochladen(a.nr, blob, exif, kennung, p => { fortschritt.firstChild.style.width = `${Math.round(p * 100)}%`; status.textContent = `Lädt … ${Math.round(p * 100)} %`; });
        a.fotos.push(foto);
        if (!a.titelbild) a.titelbild = foto.nr;
        syncStand({ ...vorhandenAlbum(), fotos: a.fotos, titelbild: a.titelbild, naechstesFoto: foto.nr + 1 });
        platz.replaceWith(kachel(foto, a.fotos.length - 1));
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
    ring.start('ordnung');
    try {
      const r = await api('reihenfolge', { daten: { nr: a.nr, fotos: ordnung } });
      a.fotos = r.album.fotos;
      syncStand(r.album);
      fotosZeichnen();
      meldung('Reihenfolge gespeichert, Nummern angepasst.');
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
  const speichern = async () => {
    clearTimeout(timer);
    timer = null;
    ring.start('angaben');
    const lauf = ++laeufe; // während des Speicherns weitergetippt: der spätere Lauf meldet das Ergebnis
    try {
      const r = await api('album_speichern', { daten: { nr: a.nr, titel: a.titel, ort: a.ort, monat: a.monat, jahr: a.jahr, text: a.text, status: a.status } });
      const neu = !a.nr;
      const warOnline = vorhanden && vorhanden.status === 'online';
      syncStand(r.album);
      if (!timer) ungespeichert = false;
      if (a.ort && !a.ort.regionen) regionenNachtragen();
      if (neu) { meldung('Album erstellt.'); location.replace(`#/einstellungen/album/${r.album.nr}`); return true; }
      try { STAND.nummern = (await api('daten')).nummern; } catch { /* egal */ }
      if (!timer) standZeigen();
      if (lauf === laeufe && !timer) ring.ende('angaben');
      if (r.album.status === 'online' && !warOnline && !r.album.fotos.length) meldung('Hinweis: Ohne Fotos erscheint das Album nicht auf der Website.');
      return true;
    } catch (err) { standEl.textContent = 'Nicht gespeichert'; ring.ende('angaben', 'fehler'); meldung(err.message, 'fehler'); return false; }
  };
  sofortSpeichern = () => { if (ungespeichert && a.nr) speichern(); };
  const erstellenKnopf = h('button', { type: 'button', class: 'knopf voll', text: 'Erstellen', onclick: speichern });

  /* Vorschau: zeigt das Album wie auf der Website (auch Entwürfe) */
  const vorschauKnopf = h('button', { type: 'button', class: 'knopf voll', text: 'Vorschau', disabled: !a.nr || !a.fotos.length });
  vorschauKnopf.addEventListener('click', async () => {
    if (ungespeichert && !(await speichern())) return;
    // im selben Fenster: der Zurück-Pfeil der Vorschau führt wieder hierher
    location.hash = `#/vorschau/${a.nr}`;
  });

  /* Löschen */
  let loeschBereit = false;
  const loeschKnopf = vorhanden ? h('button', { type: 'button', class: 'link gefahr', text: 'Album löschen' }) : null;
  if (loeschKnopf) loeschKnopf.addEventListener('click', async () => {
    if (!loeschBereit) { loeschBereit = true; loeschKnopf.textContent = `Album ${pad(a.nr, 2)} mit ${a.fotos.length} Fotos endgültig löschen?`; setTimeout(() => { loeschBereit = false; loeschKnopf.textContent = 'Album löschen'; }, 4000); return; }
    try {
      await api('album_loeschen', { daten: { nr: a.nr } });
      STAND.alben = STAND.alben.filter(x => x.nr !== a.nr);
      ungespeichert = false;
      meldung('Album gelöscht.');
      location.hash = '#/einstellungen/alben';
    } catch (err) { meldung(err.message, 'fehler'); }
  });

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
    h('div', { class: 'vw-leiste mit-ring' }, a.nr ? vorschauKnopf : erstellenKnopf, ring.el, ring.ansage));
  ortEingabe.id = 'ortfeld';
  if (!vorhanden) titel.focus();
}

function syncStand(album) {
  const i = STAND.alben.findIndex(x => x.nr === album.nr);
  if (i >= 0) STAND.alben[i] = { ...STAND.alben[i], ...album };
  else STAND.alben.push(album);
}

/* Sortieren per Griff (Maus und Touch) */
function sortierbar(raster, fertig) {
  let zug = null;
  raster.addEventListener('pointerdown', e => {
    const griff = e.target.closest('.k-griff');
    if (!griff) return;
    const k = griff.closest('.kachel');
    e.preventDefault();
    zug = { k, id: e.pointerId };
    k.classList.add('zieht');
    griff.setPointerCapture(e.pointerId);
  });
  raster.addEventListener('pointermove', e => {
    if (!zug || e.pointerId !== zug.id) return;
    zug.k.style.pointerEvents = 'none';
    const unter = document.elementFromPoint(e.clientX, e.clientY);
    zug.k.style.pointerEvents = '';
    const ziel = unter && unter.closest('.kachel:not(.upload):not(.laedt)');
    if (ziel && ziel !== zug.k && ziel.parentNode === raster) {
      const r = ziel.getBoundingClientRect();
      const nach = e.clientX > r.left + r.width / 2;
      raster.insertBefore(zug.k, nach ? ziel.nextSibling : ziel);
    }
    const sc = raster.closest('.unterseite-scroll') || document.scrollingElement;
    if (e.clientY < 60) sc.scrollBy(0, -12);
    else if (e.clientY > innerHeight - 100) sc.scrollBy(0, 12);
  });
  const ende = e => {
    if (!zug || e.pointerId !== zug.id) return;
    zug.k.classList.remove('zieht');
    zug = null;
    fertig([...raster.querySelectorAll('.kachel[data-nr]')].map(k => Number(k.dataset.nr)));
  };
  raster.addEventListener('pointerup', ende);
  raster.addEventListener('pointercancel', ende);
}

/* ---------- Freigaben: geheime Links zur ganzen Website mit zusätzlichen Alben ---------- */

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
  const linkAlben = STAND.alben.filter(a => a.status === 'link').sort((a, b) => (b.jahr - a.jahr) || (b.monat - a.monat));

  const speichern = async f => {
    try {
      const r = await api('freigabe_speichern', { daten: { id: f.id, name: f.name, alben: f.alben, aktiv: f.aktiv } });
      Object.assign(f, r.freigabe);
      return true;
    } catch (err) { meldung(err.message, 'fehler'); return false; }
  };
  const neu = async () => {
    const f = { id: '', name: `Link ${freigaben.length + 1}`, alben: [], aktiv: true };
    if (await speichern(f)) { meldung('Link angelegt.'); freigabenAnsicht(); }
  };

  // Tabelle: eine Spalte je Link, eine Zeile je Album mit Status „Mit Link“
  const spalte = f => `f-${f.id}`;
  const kopf = h('tr', {}, h('th', { class: 'f-ecke', scope: 'col', text: 'Album' }));
  const kopieren = h('tr', { class: 'f-zeile-kopieren' }, h('th', { scope: 'row', text: 'Link' }));
  const aktiv = h('tr', { class: 'f-zeile-aktiv' }, h('th', { scope: 'row', text: 'Aktiv' }));
  const aktionen = h('tr', { class: 'f-zeile-aktionen' }, h('th', { scope: 'row' }));
  const zeilen = linkAlben.map(a => h('tr', {}, h('th', { scope: 'row', class: 'f-album' },
    h('span', { class: 'f-titel', text: a.titel }),
    h('span', { class: 'f-datum zahl', text: `${MON[a.monat - 1]} ${a.jahr}` }))));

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
    // je Album ein Haken
    linkAlben.forEach((a, k) => {
      const box = h('input', { type: 'checkbox', checked: f.alben.includes(a.nr), 'aria-label': `${a.titel} im Link „${f.name}“` });
      box.addEventListener('change', async () => {
        const vorher = f.alben;
        f.alben = box.checked ? [...new Set([...f.alben, a.nr])] : f.alben.filter(x => x !== a.nr);
        if (!await speichern(f)) { f.alben = vorher; box.checked = !box.checked; }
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
    const loeschen = h('button', { type: 'button', class: 'link gefahr', text: 'Löschen' });
    loeschen.addEventListener('click', async () => {
      if (!confirm(`Link „${f.name}“ löschen? Er funktioniert danach nicht mehr.`)) return;
      try { await api('freigabe_loeschen', { daten: { id: f.id } }); meldung('Link gelöscht.'); freigabenAnsicht(); } catch (err) { meldung(err.message, 'fehler'); }
    });
    aktionen.append(h('td', { class: spalte(f) }, h('span', { class: 'f-aktionen' }, erneuern, loeschen)));
  }
  // Abstand rechts, damit die letzte Spalte nicht am Rand klebt
  kopf.append(h('th', { scope: 'col', class: 'f-neu' }));
  for (const z of [kopieren, ...zeilen, aktiv, aktionen]) z.append(h('td', { class: 'f-neu' }));

  const tabelle = h('table', { class: 'f-tabelle' }, h('thead', {}, kopf), h('tbody', {}, kopieren, ...zeilen, aktiv, aktionen));
  for (const f of freigaben) for (const z of tabelle.querySelectorAll(`.${spalte(f)}`)) z.classList.toggle('aus', !f.aktiv);

  const hinweise = [];
  if (!linkAlben.length) hinweise.push(h('p', { class: 'hinweis', text: 'Noch kein Album mit Status „Mit Link“. Den Status stellst du im Album ein; danach erscheint es hier als Zeile.' }));
  if (!freigaben.length) hinweise.push(h('p', { class: 'hinweis', text: 'Ein Link öffnet die ganze Website und zeigt zusätzlich die hier angehakten Alben – zum Beispiel für Familie oder Freunde.' }));

  seite(
    h('header', { class: 'vw-kopf' },
      h('div', { class: 'kopfzeile' }, h('h1', { text: 'Freigaben' }), knopf('+ Neuer Link', neu))),
    h('div', { class: 'freigaben' },
      h('div', { class: 'f-scroll' }, tabelle),
      ...hinweise,
      h('p', { class: 'hinweis', text: 'Alle öffentlichen Alben sind in jedem Link immer enthalten.' })),
    navigation('freigaben'));
}

function kontoAnsicht() {
  const ich = STAND.ich || {};
  const nick = h('input', { type: 'text', autocomplete: 'nickname', maxlength: '40', value: ich.nick || '' });
  const nickSpeichern = async () => {
    try { const r = await api('nickname', { daten: { nick: nick.value } }); STAND.ich.nick = r.nick; ichMerken(STAND.ich); meldung('Nickname gespeichert.'); } catch (err) { meldung(err.message, 'fehler'); }
  };
  const alt = h('input', { type: 'password', autocomplete: 'current-password' });
  const neu = h('input', { type: 'password', autocomplete: 'new-password' });
  const neu2 = h('input', { type: 'password', autocomplete: 'new-password' });
  const pwAendern = async () => {
    if (neu.value !== neu2.value) { meldung('Die neuen Passwörter stimmen nicht überein.', 'fehler'); return; }
    try { const r = await api('passwort', { daten: { alt: alt.value, neu: neu.value } }); besitzerMerken(r.besitzer); alt.value = neu.value = neu2.value = ''; meldung('Passwort geändert.'); } catch (err) { meldung(err.message, 'fehler'); }
  };
  const emailNeu = h('input', { type: 'email', autocomplete: 'username', inputmode: 'email', autocapitalize: 'off', value: STAND.email || '' });
  const emailPw = h('input', { type: 'password', autocomplete: 'current-password' });
  const emailSpeichern = async () => {
    try { const r = await api('email', { daten: { email: emailNeu.value, passwort: emailPw.value } }); STAND.email = r.email; STAND.ich.email = r.email; ichMerken(STAND.ich); emailPw.value = ''; meldung('Anmelde-E-Mail gespeichert.'); } catch (err) { meldung(err.message, 'fehler'); }
  };
  seite(
    h('header', { class: 'vw-kopf' }, h('h1', { text: 'Konto' })),
    h('form', { class: 'formular', onsubmit: ev => ev.preventDefault() },
      h('h2', { class: 'label', text: 'Nickname' }),
      h('p', { class: 'hinweis', text: 'So erscheinst du in der Auswahl oben links. Die E-Mail-Adresse ist nirgends öffentlich sichtbar.' }),
      feld('Nickname', nick),
      knopf('Nickname speichern', nickSpeichern),
      h('h2', { class: 'label abstand', text: 'Anmelde-E-Mail' }),
      h('p', { class: 'hinweis', text: 'Mit dieser Adresse meldest du dich an. Dorthin kommt auch der Link, wenn du das Passwort vergessen hast.' }),
      feld('E-Mail', emailNeu),
      feld('Passwort zur Bestätigung', emailPw),
      knopf('E-Mail speichern', emailSpeichern),
      h('h2', { class: 'label abstand', text: 'Passwort ändern' }),
      feld('Bisheriges Passwort', alt),
      feld('Neues Passwort', neu, 'mindestens 10 Zeichen'),
      feld('Neues Passwort wiederholen', neu2),
      knopf('Passwort ändern', pwAendern)),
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
    try {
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
    } catch (err) { meldung(err.message, 'fehler'); }
  };
  const offeneListe = liste => (liste.length ? liste.map(e => h('div', { class: 'zeile konto-zeile' },
    h('span', { class: 'nr', text: '–' }),
    h('span', { class: 'mitte' }, h('span', { class: 'titel', text: e.nick ? `Einladung für ${e.nick}` : 'Offene Einladung' }), h('span', { class: 'unter', text: `erstellt ${datumKurzText(e.erstellt)} · gültig bis ${datumKurzText(e.bis)}` })),
    h('button', { type: 'button', class: 'link', text: 'Zurückziehen', onclick: async () => {
      if (!confirm('Einladung zurückziehen? Der Link funktioniert danach nicht mehr.')) return;
      try { await api('einladung_loeschen', { daten: { id: e.id } }); kontenAnsicht(); } catch (err) { meldung(err.message, 'fehler'); }
    } }))) : [h('p', { class: 'hinweis', text: 'Keine offenen Einladungen.' })]);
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
    if (k.geloescht) return zeile;
    // nach links wischen: Löschen; das Admin-Konto federt nur zurück
    return wischZeile(zeile, admin ? h('span', { class: 'wisch-knopf aus', 'aria-hidden': 'true' }) : loeschKnopf(`Konto „${k.nick}“ löschen`, async () => {
      const was = [k.alben ? `${k.alben} ${k.alben === 1 ? 'Album' : 'Alben'}` : '', k.reisen ? `${k.reisen} ${k.reisen === 1 ? 'Route' : 'Routen'}` : ''].filter(Boolean).join(' und ');
      if (!confirm(`Konto „${k.nick}“ löschen?\n\nAnmelden ist sofort nicht mehr möglich${was ? `, ${was} sind ab sofort unsichtbar` : ''}. Nach 7 Tagen wird alles endgültig entfernt – bis dahin kannst du es wiederherstellen.`)) return;
      try { await api('konto_loeschen', { daten: { id: k.id } }); meldung(`${k.nick} ist gelöscht.`); kontenAnsicht(); } catch (err) { meldung(err.message, 'fehler'); }
    }), admin);
  };
  const konten = h('div', { class: 'konten-liste' }, ...d.konten.map(kontoZeile));
  seite(
    h('header', { class: 'vw-kopf' }, h('h1', { text: 'Konten' })),
    h('div', { class: 'formular' },
      h('h2', { class: 'label', text: 'Einladen' }),
      h('p', { class: 'hinweis', text: 'Wer den Link öffnet, legt selbst E-Mail und Passwort fest. Den Nickname kannst du hier schon vorgeben.' }),
      feld('Nickname', nickVorgabe),
      knopf('Einladungslink erstellen', erstellen),
      linkBox,
      h('h2', { class: 'label abstand', text: 'Offene Einladungen' }),
      offen,
      h('h2', { class: 'label abstand', text: 'Konten' }),
      h('p', { class: 'hinweis', text: 'Zum Löschen ein Konto nach links wischen. Gelöschte Konten bleiben 7 Tage wiederherstellbar.' }),
      konten,
      d.mail && d.mail.host ? null : h('p', { class: 'hinweis', text: 'Hinweis: Solange der E-Mail-Versand nicht eingerichtet ist, funktioniert „Passwort vergessen“ nicht.' })),
    navigation('konten'));
}

/* ---------- Benachrichtigungen: Schalter ---------- */

const BENACHRICHTIGUNGEN = [
  ['push', 'Mitteilung bei neuen Alben', 'Auf dem Handy, wenn die Seite als App installiert ist'],
  ['badge', 'Zahl am App-Symbol', 'Neue Alben anderer Personen, die du noch nicht geöffnet hast'],
  ['mailNeu', 'E-Mail bei neuen Alben', 'Eine Mail pro neuem Album anderer Personen'],
  ['mailWoche', 'Wöchentliche Zusammenfassung', 'Einmal pro Woche per E-Mail, nur wenn es Neues gibt'],
  ['routenOrte', 'Routen an meinen Orten', 'Wenn eine Route einer anderen Person dorthin führt, wo du Fotos hast'],
  ['einladung', 'Einladung angenommen', 'Mitteilung und E-Mail, wenn jemand ein Konto anlegt', true],
];

function schalterListe(werte, admin, aendern) {
  return h('div', { class: 'schalter-liste' }, ...BENACHRICHTIGUNGEN.filter(b => !b[3] || admin).map(([k, titel, unter]) => {
    const box = h('input', { type: 'checkbox', role: 'switch', checked: !!werte[k] });
    box.addEventListener('change', () => aendern(k, box.checked, box));
    return h('label', { class: 'schalter-zeile' }, h('span', { class: 'mitte' }, h('span', { class: 'titel', text: titel }), h('span', { class: 'unter', text: unter })), box, h('span', { class: 'schalter', 'aria-hidden': 'true' }));
  }));
}

async function benachrichtigungAnsicht() {
  let d;
  try { d = await api('benachrichtigung'); } catch (err) { seite(h('div', { class: 'login' }, h('p', { text: err.message }))); return; }
  const P = window.Pictures || {};
  const geraet = h('div', { class: 'geraet' });
  const geraetZeigen = async () => {
    const st = P.pushStatus ? await P.pushStatus() : { art: 'fehlt' };
    const knopfAn = knopf('Mitteilungen aktivieren', async () => {
      try { await P.pushAktivieren(); meldung('Mitteilungen sind aktiv.'); } catch (err) { meldung(err.message, 'fehler'); }
      geraetZeigen();
    });
    const knopfAus = knopf('Auf diesem Gerät abschalten', async () => {
      try { await P.pushAbschalten(); meldung('Mitteilungen auf diesem Gerät aus.'); } catch (err) { meldung(err.message, 'fehler'); }
      geraetZeigen();
    }, 'knopf fertig');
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
    const box = h('input', { type: 'checkbox', role: 'switch', checked: k.eigen });
    box.addEventListener('change', async () => {
      k.eigen = box.checked;
      try {
        await api('benachrichtigung', { daten: { eigeneKonten: d.konten.filter(x => x.eigen).map(x => x.id) } });
        if (P.badgeNeu) P.badgeNeu();
      } catch (err) { k.eigen = !k.eigen; box.checked = k.eigen; meldung(err.message, 'fehler'); }
    });
    return h('label', { class: 'schalter-zeile' }, h('span', { class: 'mitte' }, h('span', { class: 'titel', text: k.nick })), box, h('span', { class: 'schalter', 'aria-hidden': 'true' }));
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
  const speichern = async (daten, text) => {
    try { const r = await api('konto_aendern', { daten: { id, ...daten } }); Object.assign(k, r.konto); ueberschrift.textContent = k.nick; meldung(text); return true; }
    catch (err) { meldung(err.message, 'fehler'); return false; }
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
      knopf('Nickname speichern', () => speichern({ nick: nick.value }, 'Nickname gespeichert.')),
      h('h2', { class: 'label abstand', text: 'Anmelde-E-Mail' }),
      feld('E-Mail', email),
      knopf('E-Mail speichern', () => speichern({ email: email.value }, 'E-Mail gespeichert.')),
      h('h2', { class: 'label abstand', text: 'Neues Passwort setzen' }),
      h('p', { class: 'hinweis', text: 'Ohne das bisherige Passwort. Die Person wird auf ihren anderen Geräten abgemeldet; teile ihr das neue Passwort persönlich mit oder lass sie „Passwort vergessen“ nutzen.' }),
      feld('Neues Passwort', pw, 'mindestens 10 Zeichen'),
      feld('Wiederholen', pw2),
      knopf('Passwort setzen', async () => {
        if (pw.value !== pw2.value) { meldung('Die Passwörter stimmen nicht überein.', 'fehler'); return; }
        if (await speichern({ passwort: pw.value }, 'Passwort gesetzt.')) pw.value = pw2.value = '';
      }),
      h('h2', { class: 'label abstand', text: 'Benachrichtigungen' }),
      schalterListe(k.benachrichtigung || {}, k.rolle === 'admin', async (schl, an, box) => {
        if (!(await speichern({ benachrichtigung: { [schl]: an } }, 'Gespeichert.'))) box.checked = !an;
      })),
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
  const zeigenKnopf = h('label', { class: 'pw-zeigen' }, h('input', { type: 'checkbox', onchange: e => { pw.type = e.target.checked ? 'text' : 'password'; } }), ' Passwort anzeigen');
  const absender = h('input', { type: 'email', autocapitalize: 'off', value: m.absender });
  const name = h('input', { type: 'text', value: m.name || 'Franzi & Mauritz' });
  const speichern = async () => {
    try {
      await api('mail_speichern', { daten: { host: host.value, port: Number(port.value), benutzer: benutzer.value, passwort: pw.value, absender: absender.value, name: name.value } });
      pw.value = ''; pw.placeholder = 'gespeichert – leer lassen zum Behalten';
      meldung('E-Mail-Versand gespeichert.');
    } catch (err) { meldung(err.message, 'fehler'); }
  };
  const testen = async () => {
    meldung('Sende Testnachricht …');
    try { const r = await api('mail_test', { daten: {} }); meldung(`Testnachricht an ${r.an} gesendet.`); } catch (err) { meldung(err.message, 'fehler'); }
  };
  seite(
    h('header', { class: 'vw-kopf' }, h('h1', { text: 'E-Mail-Versand' })),
    h('form', { class: 'formular', onsubmit: ev => { ev.preventDefault(); speichern(); } },
      h('p', { class: 'hinweis', text: 'Für „Passwort vergessen“. Die Daten findest du im netcup-Webhosting-Panel beim Postfach. Sie werden nur auf dem Server gespeichert.' }),
      feld('SMTP-Server', host),
      feld('Port', port),
      feld('Benutzername', benutzer, 'meist die volle Adresse'),
      feld('Passwort des Postfachs', pw),
      zeigenKnopf,
      feld('Absenderadresse', absender),
      feld('Absendername', name),
      h('div', { class: 'knopfreihe' },
        h('button', { type: 'submit', class: 'knopf', text: 'Speichern' }),
        knopf('Testnachricht an mich', testen, 'knopf fertig'))),
    navigation('mail'));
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
  const speichern = async () => {
    speichernKnopf.disabled = true;
    try {
      const r = await api('infoseite', { daten: { seite: key, text: text.value, ...(kontakt ? { kontakt: kontakt.value.trim() } : {}) } });
      ungespeichert = false;
      STAND.einstellungen = r.einstellungen;
      if (P.seitenSetzen) P.seitenSetzen(r.einstellungen);
      meldung('Gespeichert.');
      location.hash = `#/einstellungen/${key}`;
    } catch (err) { meldung(err.message, 'fehler'); speichernKnopf.disabled = false; }
  };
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
  const los = async e => {
    e.preventDefault();
    if (pw.value !== pw2.value) { meldung('Die Passwörter stimmen nicht überein.', 'fehler'); return; }
    try { nachAnmeldung(await api('einladung_annehmen', { daten: { token, nick: nick.value, email: email.value, passwort: pw.value } })); }
    catch (err) { meldung(err.message, 'fehler'); }
  };
  seite(h('form', { class: 'login', onsubmit: los },
    h('h1', { text: 'Konto anlegen' }),
    h('p', { class: 'hinweis', text: 'Du wurdest eingeladen. Der Nickname erscheint in der Auswahl oben links; die E-Mail-Adresse ist nicht öffentlich.' }),
    feld('Nickname', nick),
    feld('E-Mail', email),
    feld('Passwort', pw, 'mindestens 10 Zeichen'),
    feld('Passwort wiederholen', pw2),
    h('button', { type: 'submit', class: 'knopf voll', text: 'Konto anlegen' })));
}

function passwortNeuAnsicht(token) {
  const pw = h('input', { type: 'password', autocomplete: 'new-password', minlength: '10', required: true });
  const pw2 = h('input', { type: 'password', autocomplete: 'new-password', required: true });
  const los = async e => {
    e.preventDefault();
    if (pw.value !== pw2.value) { meldung('Die Passwörter stimmen nicht überein.', 'fehler'); return; }
    try { nachAnmeldung(await api('passwort_neu', { daten: { token, passwort: pw.value } })); }
    catch (err) { meldung(err.message, 'fehler'); }
  };
  seite(h('form', { class: 'login', onsubmit: los },
    h('h1', { text: 'Neues Passwort' }),
    feld('Neues Passwort', pw, 'mindestens 10 Zeichen'),
    feld('Passwort wiederholen', pw2),
    h('button', { type: 'submit', class: 'knopf voll', text: 'Passwort speichern' })));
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
    const w = wischZeile(zeile, [teilenKnopf(`Route „${r.titel}“ teilen`, () => routeTeilen(r)), loeschKnopf(`Route „${r.titel}“ löschen`, async () => {
      try {
        await api('reise_loeschen', { daten: { nr: r.nr } });
        STAND.reisen = STAND.reisen.filter(x => x.nr !== r.nr);
        zeileEntfernen(w);
        meldung('Route gelöscht.');
      } catch (err) { meldung(err.message, 'fehler'); }
    })]);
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
  const geaendert = () => { ungespeichert = true; standEl.textContent = 'Nicht gespeichert'; };
  const standEl = h('span', { class: 'album-nr', text: r.nr ? `Route ${pad(r.nr, 2)}` : 'Neue Route' });

  const ueberschrift = h('h1', { text: r.titel || 'Neue Route' });
  const titel = h('input', { type: 'text', maxlength: '80', value: r.titel, oninput: () => { r.titel = titel.value; ueberschrift.textContent = titel.value || 'Neue Route'; geaendert(); } });
  const text = h('textarea', { rows: '2', maxlength: '1200', placeholder: 'Optional: ein, zwei Sätze zur Route', oninput: () => { r.text = text.value; geaendert(); } });
  text.value = r.text || '';
  const statusFeld = h('fieldset', { class: 'segment-feld' }, h('legend', { text: 'Status' }), h('div', { class: 'segment' },
    ...['entwurf', 'online'].map(st => h('label', { class: r.status === st ? 'an' : '' },
      h('input', { type: 'radio', name: 'reisestatus', value: st, checked: r.status === st, onchange: () => {
        r.status = st;
        statusFeld.querySelectorAll('label').forEach(l => l.classList.toggle('an', l.querySelector('input').checked));
        geaendert();
      } }), STATUS_NAME[st]))),
    h('p', { class: 'hinweis', text: 'Online: auf der Website sichtbar, auch geplante Reisen. Verknüpfte Alben erscheinen nur, wenn sie selbst sichtbar sind.' }));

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
    const notiz = h('textarea', { rows: '2', maxlength: '600', 'aria-label': 'Notiz', placeholder: 'Notiz zum Stopp (erscheint auch ohne Bilder)', hidden: !st.notiz, oninput: () => { st.notiz = notiz.value; notizKnopf.classList.toggle('hat', !!notiz.value.trim()); geaendert(); } });
    notiz.value = st.notiz || '';
    const notizKnopf = h('button', { type: 'button', class: `mini notiz-knopf${st.notiz ? ' hat' : ''}`, 'aria-label': 'Notiz', 'aria-expanded': String(!!st.notiz), icon: 'notiz', onclick: () => {
      notiz.hidden = !notiz.hidden;
      notizKnopf.setAttribute('aria-expanded', String(!notiz.hidden));
      if (!notiz.hidden) notiz.focus();
    } });
    const karte = h('div', { class: 'stopp' },
      // nur im Sortiermodus sichtbar: Nummer und Name
      h('div', { class: 'stopp-kurz', 'aria-hidden': 'true' }, h('span', { class: 'stopp-nr zahl', text: nrText }), kurzName),
      h('div', { class: 'stopp-zeile' },
        h('span', { class: 'stopp-nr zahl', text: nrText }),
        ort,
        notizKnopf,
        h('button', { type: 'button', class: 'mini gefahr', 'aria-label': `Stopp ${i + 1} entfernen`, icon: 'zu', onclick: () => { r.stopps.splice(i, 1); geaendert(); zeichnen(); } })),
      h('div', { class: 'stopp-felder' }, datum, verkehr, album),
      notiz);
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
      karte.classList.add('zieht');
      // nach dem Zusammenklappen: Karte mittig unter den Finger
      ziehen.griff = karte.getBoundingClientRect().height / 2;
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
  const setzenY = y => {
    const k = ziehen.karte;
    k.style.transition = 'none';
    k.style.transform = '';
    const basis = k.getBoundingClientRect().top;
    k.style.transform = `translateY(${(y - ziehen.griff - basis).toFixed(1)}px) rotate(-2.5deg)`;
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
      if ((ni < ki && y < mitte) || (ni > ki && y > mitte)) {
        if (ni < ki) stoppsEl.insertBefore(k, n); else stoppsEl.insertBefore(k, n.nextSibling);
        const d = r0.top - n.getBoundingClientRect().top;
        n.style.transition = 'none';
        n.style.transform = `translateY(${d}px)`;
        n.getBoundingClientRect();
        n.style.transition = 'transform .18s ease';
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
    ziehen = null;
    const neu = [...stoppsEl.querySelectorAll('.stopp')].map(n => n.stopp);
    const anders = neu.some((st, i) => st !== r.stopps[i]);
    // gerade an den Platz gleiten, dann wieder aufklappen
    k.style.transition = 'transform .2s ease';
    k.style.transform = '';
    setTimeout(() => {
      stoppsEl.classList.remove('sortieren');
      k.classList.remove('zieht');
      if (anders) { r.stopps = neu; geaendert(); }
      zeichnen();
    }, 200);
  };
  zeichnen();

  const speichern = async () => {
    if (!r.titel.trim()) { meldung('Bitte einen Titel eingeben.', 'fehler'); titel.focus(); return; }
    const ohneOrt = r.stopps.filter(st => !st.ort).length;
    try {
      const antwort = await api('reise_speichern', { daten: r });
      const neu = !r.nr;
      Object.assign(r, antwort.reise);
      const liste = STAND.reisen || (STAND.reisen = []);
      const i = liste.findIndex(x => x.nr === r.nr);
      if (i >= 0) liste[i] = structuredClone(antwort.reise); else liste.push(structuredClone(antwort.reise));
      ungespeichert = false;
      standEl.textContent = `Route ${pad(r.nr, 2)} · gespeichert`;
      meldung(ohneOrt ? `Gespeichert. ${ohneOrt} Stopp${ohneOrt === 1 ? '' : 's'} ohne Ort wurde${ohneOrt === 1 ? '' : 'n'} weggelassen.` : 'Route gespeichert.');
      if (neu) location.replace(`#/einstellungen/reise/${r.nr}`);
      else zeichnen();
    } catch (err) { meldung(err.message, 'fehler'); }
  };
  let loeschenBereit = false;
  const loeschenKnopf = h('button', { type: 'button', class: 'link gefahr', text: 'Route löschen', onclick: async () => {
    if (!loeschenBereit) { loeschenBereit = true; loeschenKnopf.textContent = 'Wirklich löschen? Nochmals tippen'; setTimeout(() => { loeschenBereit = false; loeschenKnopf.textContent = 'Route löschen'; }, 4000); return; }
    try { await api('reise_loeschen', { daten: { nr: r.nr } }); STAND.reisen = (STAND.reisen || []).filter(x => x.nr !== r.nr); ungespeichert = false; meldung('Route gelöscht.'); location.hash = '#/einstellungen/reisen'; } catch (err) { meldung(err.message, 'fehler'); }
  } });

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
      knopf('Route speichern', speichern, 'knopf voll'),
      r.nr ? loeschenKnopf : null),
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
    else if (s.startsWith('info-')) infoseiteAnsicht(s.slice(5));
    else listeAnsicht();
  } catch (err) {
    if (ZIEL === ziel) seite(h('div', { class: 'login' }, h('h1', { text: 'Fehler' }), h('p', { text: err.message })));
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

window.Verwaltung = { zeigen, verlassen };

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
