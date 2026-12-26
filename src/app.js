/* Foto-Portfolio · öffentliche Website */
import { anleitungBauen } from './anleitung.js';
import { blattFeder, feder, gummi, linieZeichnen, mitAuge, mitRing, pfeilZieht, staffeln, teilStrecke, tempoMesser, ziehSchalter, zumHaken } from './bewegung.js';
import { NOTIZ, netzGrund, netzSeite, netzText } from './netz.js';
import { geoOrthographic, geoPath, geoDistance, geoInterpolate, geoContains, geoCentroid } from 'd3-geo';
import { feature, merge } from 'topojson-client';
import ISO from './iso.json';
import REGIONEN from './regionen.json';

/* ================================================================== */
/* Grundlagen                                                          */
/* ================================================================== */

const MON = ['JAN', 'FEB', 'MÄR', 'APR', 'MAI', 'JUN', 'JUL', 'AUG', 'SEP', 'OKT', 'NOV', 'DEZ'];
const MONATE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const DESKTOP = matchMedia('(min-width: 960px)');
const RUHIG = matchMedia('(prefers-reduced-motion: reduce)');
const MAUS = matchMedia('(hover: hover) and (pointer: fine)');
const GEO = { geoDistance, geoInterpolate };
const TEMPO = 340; // Zeitstrahl: mittlere Pixel pro Sekunde (sanft an- und auslaufend)

const S = 'fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"';
const ICON = {
  zeit: `<svg width="22" height="22" viewBox="0 0 24 24" ${S}><circle cx="12" cy="13" r="7"/><path d="M12 9.5V13l2.4 1.6"/><path d="M4.6 5.6 6.8 3.6"/><path d="M19.4 5.6 17.2 3.6"/><path d="M8 20l-1 1.5"/><path d="M16 20l1 1.5"/></svg>`,
  globus: `<svg width="22" height="22" viewBox="0 0 24 24" ${S}><circle cx="12" cy="12" r="8.5"/><ellipse cx="12" cy="12" rx="3.8" ry="8.5"/><path d="M3.8 9h16.4"/><path d="M3.8 15h16.4"/></svg>`,
  bogen: `<svg width="22" height="22" viewBox="0 0 24 24" ${S}><rect x="4" y="3.5" width="4.4" height="6.5" rx=".5"/><rect x="9.8" y="3.5" width="4.4" height="6.5" rx=".5"/><rect x="15.6" y="3.5" width="4.4" height="6.5" rx=".5"/><rect x="4" y="13.5" width="4.4" height="6.5" rx=".5"/><rect x="9.8" y="13.5" width="4.4" height="6.5" rx=".5"/><rect x="15.6" y="13.5" width="4.4" height="6.5" rx=".5"/></svg>`,
  links: `<svg width="22" height="22" viewBox="0 0 24 24" ${S}><path d="M15 5l-7 7 7 7"/></svg>`,
  info: `<svg width="22" height="22" viewBox="0 0 24 24" ${S}><circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5"/><path d="M12 7.6v.1"/></svg>`,
  kontrast: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M5.99 18.01A8.5 8.5 0 0 1 18.01 5.99Z" fill="currentColor" stroke="none"/></svg>`,
  teilen: `<svg width="22" height="22" viewBox="0 0 24 24" ${S}><path d="M8.5 9.5H7A1.5 1.5 0 0 0 5.5 11v8A1.5 1.5 0 0 0 7 20.5h10a1.5 1.5 0 0 0 1.5-1.5v-8A1.5 1.5 0 0 0 17 9.5h-1.5"/><path d="M12 14.5V3.5"/><path d="M8.6 6.8 12 3.4l3.4 3.4"/></svg>`,
  zu: `<svg width="22" height="22" viewBox="0 0 24 24" ${S}><path d="M6 6l12 12"/><path d="M18 6 6 18"/></svg>`,
  foto: `<svg width="20" height="20" viewBox="0 0 24 24" ${S}><rect x="3.5" y="5" width="17" height="14" rx="2.5"/><path d="M4 16.5l4.5-4.5 3.5 3.5 2.5-2.5 5 5"/><circle cx="15.5" cy="9.5" r="1.4"/></svg>`,
  route: `<svg width="20" height="20" viewBox="0 0 24 24" ${S}><circle cx="6" cy="18" r="2.4"/><circle cx="18" cy="6" r="2.4"/><path d="M8.2 17.2C14 15.5 9 9 15.8 6.8" stroke-dasharray="2.5 2.5"/></svg>`,
  pfeil: `<svg width="18" height="18" viewBox="0 0 24 24" ${S}><path d="M9 6l6 6-6 6"/></svg>`,
};
const ANSICHT_NAME = { zeit: 'Zeitstrahl', globus: 'Globus', bogen: 'Kacheln', einst: 'Einstellungen' };

function h(tag, attrs = {}, ...kinder) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k === 'icon') el.innerHTML = ICON[v];
    else if (k === 'style') Object.assign(el.style, v);
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kind of kinder.flat()) if (kind !== null && kind !== undefined && kind !== false) el.append(kind);
  return el;
}
const svgEl = (tag, attrs = {}) => {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  return el;
};
const pad = (n, l) => String(n).padStart(l, '0');
// Version aus der eigenen Skriptadresse (?v=…), damit nachgeladene Teile zum Stand passen
const VERSION = (() => { try { return new URL(document.currentScript.src).searchParams.get('v') || 'dev'; } catch { return 'dev'; } })();
const anzahl = (n, ein, mehr) => `${n} ${n === 1 ? ein : mehr}`;
const ruhig = () => RUHIG.matches;
const speicher = {
  lies(k) { try { return localStorage.getItem(k); } catch { return null; } },
  schreib(k, v) { try { localStorage.setItem(k, v); } catch { /* egal */ } },
  weg(k) { try { localStorage.removeItem(k); } catch { /* egal */ } },
};

/* Freigabelink: ?f=<Schlüssel> zeigt zusätzlich die freigegebenen Alben. Der Schlüssel wird gemerkt,
   damit die Freigabe auch beim nächsten Besuch (oder als App vom Home-Bildschirm) gilt. */
const FREIGABE_MUSTER = /^[A-Za-z0-9_-]{16,64}$/;
function freigabeSchluessel() {
  const ausUrl = new URLSearchParams(location.search).get('f');
  if (ausUrl && FREIGABE_MUSTER.test(ausUrl)) { speicher.schreib('freigabe', ausUrl); return ausUrl; }
  const gemerkt = speicher.lies('freigabe');
  return gemerkt && FREIGABE_MUSTER.test(gemerkt) ? gemerkt : null;
}

/* Zustand der Verbindung: grund '' = alles frisch, sonst Schlüssel aus NOTIZ; stand = Zeit des gezeigten Puffers */
const NETZ = { grund: '', stand: 0, hinweis: '' };

async function datenHolen(url) {
  let r;
  try { r = await fetch(url, { cache: 'no-cache' }); } catch { NETZ.grund = netzGrund(); return null; }
  if (r.status === 404) return 404;
  if (!r.ok) { NETZ.grund = netzGrund(r.status); return null; }
  let d;
  try { d = await r.json(); } catch { NETZ.grund = netzGrund(); return null; } // z. B. Anmeldeseite eines WLANs
  const puffer = r.headers.get('X-Puffer'); // vom Service Worker: letzter Stand statt frischer Daten
  NETZ.grund = !puffer ? '' : puffer === 'netz' ? netzGrund() : puffer;
  NETZ.stand = puffer ? Number(r.headers.get('X-Zeit')) : 0;
  NETZ.url = url;
  return d;
}

/* null: gerade nicht zu bekommen, NETZ.grund sagt warum */
async function datenLaden() {
  // angemeldet (Besitzeransicht): alle Alben, unabhängig von der Adresse, mit der die Seite geöffnet wurde
  const besitzer = speicher.lies('besitzer');
  if (besitzer && FREIGABE_MUSTER.test(besitzer)) {
    app.besitzer = true;
    const d = await datenHolen(`data/f/${besitzer}.json`);
    if (d !== 404) return d;
    speicher.weg('besitzer'); // Passwort gewechselt: Ansicht beendet
    app.besitzer = false;
    NETZ.hinweis = 'Die Anmeldung ist abgelaufen. Bitte neu anmelden.';
  }
  const schluessel = freigabeSchluessel();
  if (schluessel) {
    const d = await datenHolen(`data/f/${schluessel}.json`);
    if (d !== 404) return d;
    // Freigabe gelöscht oder erneuert: vergessen und die öffentliche Seite zeigen
    speicher.weg('freigabe');
    NETZ.hinweis = 'Dieser Link gilt nicht mehr. Du siehst die öffentlichen Alben.';
  }
  const d = await datenHolen('data/site.json');
  if (d === 404) { NETZ.grund = ''; return { alben: [], seiten: {} }; } // noch nichts veröffentlicht
  return d;
}

/* ================================================================== */
/* Daten                                                               */
/* ================================================================== */

let DATEN = { alben: [], seiten: {} };
let ALBEN = [];

/* Entfernung zweier Orte in km */
function km(a, b) {
  const r = Math.PI / 180;
  const dLat = (b.lat - a.lat) * r, dLon = (b.lon - a.lon) * r;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) ** 2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(x)));
}
const hatKoord = a => a && a.ort && Number.isFinite(a.ort.lat) && Number.isFinite(a.ort.lon);

/* Alben im selben Monat so ordnen, dass der Weg zwischen den Orten am kürzesten ist
   (inklusive Übergang zum vorherigen und nächsten Album). Gleiche Logik wie in der Verwaltung. */
function besteFolge(gruppe, vor, nach) {
  const mit = gruppe.filter(hatKoord), ohne = gruppe.filter(a => !hatKoord(a));
  if (mit.length < 2) return gruppe;
  const kosten = folge => {
    let k = 0;
    if (hatKoord(vor)) k += km(vor.ort, folge[0].ort);
    for (let i = 1; i < folge.length; i++) k += km(folge[i - 1].ort, folge[i].ort);
    if (hatKoord(nach)) k += km(folge[folge.length - 1].ort, nach.ort);
    return k;
  };
  let beste = mit, besteK = kosten(mit);
  if (mit.length <= 7) {
    const permutieren = (rest, bisher) => {
      if (!rest.length) { const k = kosten(bisher); if (k < besteK - 1e-6) { besteK = k; beste = bisher; } return; }
      rest.forEach((x, i) => permutieren([...rest.slice(0, i), ...rest.slice(i + 1)], [...bisher, x]));
    };
    permutieren(mit, []);
  }
  return [...beste, ...ohne];
}

function zeitlichOrdnen(alben) {
  const auf = [...alben].sort((a, b) => (a.jahr - b.jahr) || (a.monat - b.monat) || (a.nr - b.nr));
  const aus = [];
  for (let i = 0; i < auf.length;) {
    let j = i;
    while (j < auf.length && auf[j].jahr === auf[i].jahr && auf[j].monat === auf[i].monat) j++;
    const gruppe = auf.slice(i, j);
    aus.push(...(gruppe.length > 1 ? besteFolge(gruppe, aus[aus.length - 1], auf[j]) : gruppe));
    i = j;
  }
  return aus;
}

/* Ort, falls er sich vom Albumnamen unterscheidet */
function ortAnders(a) {
  const gleich = x => (x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  return a.ort && a.ort.name && gleich(a.ort.name) !== gleich(a.titel) ? a.ort.name : '';
}

function titelBlock(a) {
  const ort = a.istReise ? a.unter : ortAnders(a);
  return h('span', { class: 'titel' }, h('span', { class: 'titel-text', text: a.titel }), ort ? h('span', { class: 'titel-ort', text: ort }) : null);
}

function datenVorbereiten(roh) {
  const alben = zeitlichOrdnen((roh.alben || []).filter(a => a.fotos && a.fotos.length)).reverse();
  for (const a of alben) {
    a.mon = MON[a.monat - 1] || '';
    a.monatLang = MONATE[a.monat - 1] || '';
    a.nrText = a.nummer ? pad(a.nummer, 2) : (a.nummer === null ? '–' : pad(a.nr, 2));
    a.hatOrt = a.ort && Number.isFinite(a.ort.lat) && Number.isFinite(a.ort.lon);
    a.ortKey = a.hatOrt ? `${a.ort.lat.toFixed(2)},${a.ort.lon.toFixed(2)}` : null;
    a.titelfoto = a.fotos.find(f => f.nr === a.titelbild) || a.fotos[0];
  }
  return alben;
}

/* ---------- Reisen ---------- */

const datumKurz = d => `${d.slice(8, 10)}.${d.slice(5, 7)}.`;
function zeitraumText(start, ende) {
  if (!start) return '';
  const [j1, m1, t1] = [start.slice(0, 4), start.slice(5, 7), start.slice(8, 10)];
  const [j2, m2, t2] = [ende.slice(0, 4), ende.slice(5, 7), ende.slice(8, 10)];
  if (start === ende) return `${t1}.${m1}.${j1}`;
  if (j1 !== j2) return `${t1}.${m1}.${j1} – ${t2}.${m2}.${j2}`;
  if (m1 !== m2) return `${t1}.${m1}. – ${t2}.${m2}.${j1}`;
  return `${t1}.–${t2}.${m1}.${j1}`;
}

/* Reisen aus den Daten: Stopps mit Ort, verknüpfte Alben als Objekte, Zeitraum, geplant oder vergangen.
   Reihenfolge wie im Zeitstrahl: geplante (nächste zuerst), dann vergangene (neueste zuerst), ohne Datum zuletzt. */
function reisenVorbereiten(roh, alben) {
  const nachNr = new Map(alben.map(a => [a.nr, a]));
  const heute = new Date().toISOString().slice(0, 10);
  const reisen = [];
  for (const r of roh.reisen || []) {
    const stopps = (r.stopps || []).filter(s => s.ort && Number.isFinite(s.ort.lat) && Number.isFinite(s.ort.lon))
      .map((s, i) => ({ ...s, i, album: s.album ? nachNr.get(s.album) || null : null }));
    if (!stopps.length) continue;
    const daten = stopps.map(s => s.datum).filter(Boolean).sort();
    const start = daten[0] || '', ende = daten[daten.length - 1] || '';
    const geplant = !!start && start > heute;
    const monat = start ? Number(start.slice(5, 7)) : 0;
    const fotos = stopps.reduce((n, s) => n + (s.album ? s.album.fotos.length : 0), 0);
    reisen.push({
      istReise: true, nr: r.nr, titel: r.titel, text: r.text || '', stopps, start, ende, geplant, fotos,
      jahr: start ? Number(start.slice(0, 4)) : null, monat, mon: MON[monat - 1] || '', monatLang: MONATE[monat - 1] || '',
      gruppe: geplant ? 'geplant' : (start ? `j${start.slice(0, 4)}` : 'offen'),
      gruppeName: geplant ? 'Geplant' : (start ? start.slice(0, 4) : 'Ohne Datum'),
      zeitraum: zeitraumText(start, ende),
      unter: [zeitraumText(start, ende), anzahl(stopps.length, 'Stopp', 'Stopps')].filter(Boolean).join(' · '),
    });
  }
  const wert = r => (r.geplant ? 0 : r.start ? 1 : 2);
  reisen.sort((a, b) => wert(a) - wert(b) || (a.geplant ? a.start.localeCompare(b.start) : b.start.localeCompare(a.start)) || b.nr - a.nr);
  reisen.forEach((r, i) => { r.rang = i; });
  return reisen;
}

/* Globuspunkte im Routen-Modus: jeder Stopp ein Ort, der zu seiner Reise gehört */
function reisePunkteBilden(reisen) {
  const laender = new Map();
  for (const r of reisen) {
    for (const s of r.stopps) {
      const lk = s.ort.land || `R${r.nr}`;
      if (!laender.has(lk)) laender.set(lk, { land: lk, name: s.ort.landName || s.ort.name, orte: [] });
      laender.get(lk).orte.push({ key: `R:${r.nr}:${s.i}`, typ: 'ort', name: s.ort.name, land: lk, landName: laender.get(lk).name, regionen: [], lat: s.ort.lat, lon: s.ort.lon, alben: [r], stopp: s });
    }
  }
  const zoom = new Map(), orte = [];
  for (const l of laender.values()) { zoom.set(l.land, l); orte.push(...l.orte); }
  return { orte, zoom, baum: ortBaum(orte) };
}

function bildUrl(album, foto, groesse) {
  const alle = foto.groessen && foto.groessen.length ? foto.groessen : [groesse];
  const verf = alle.filter(g => g <= ANZEIGE_MAX).length ? alle.filter(g => g <= ANZEIGE_MAX) : alle;
  const g = verf.find(x => x >= groesse) || verf[verf.length - 1];
  return `media/${(foto.quelle || album).nr}/${pad(foto.nr, 3)}-${g}.${foto.ext || 'webp'}`;
}
const ANZEIGE_MAX = 2560; // größere Stufen gibt es nur für den Zoom
function zoomUrl(album, foto) {
  const g = Math.max(...(foto.groessen || [0]));
  return g > ANZEIGE_MAX ? `media/${(foto.quelle || album).nr}/${pad(foto.nr, 3)}-${g}.${foto.ext || 'webp'}` : null;
}
/* Hauptfarbe des Fotos als Platzhalter, solange das Bild lädt (statt Grau) */
function platzhalter(foto) {
  return /^#[0-9a-f]{6}$/i.test(foto && foto.farbe || '') ? { backgroundColor: foto.farbe } : null;
}

function srcset(album, foto) {
  return (foto.groessen || []).filter(g => g <= ANZEIGE_MAX).map(g => {
    const breite = foto.w >= foto.h ? g : Math.round(g * foto.w / foto.h);
    return `media/${(foto.quelle || album).nr}/${pad(foto.nr, 3)}-${g}.${foto.ext || 'webp'} ${breite}w`;
  }).join(', ');
}
function exifDatum(s) {
  const m = /^(\d{4}):(\d{2}):(\d{2})/.exec(s || '');
  return m ? `${m[3]}.${m[2]}.${m[1]}` : '';
}

/* Orte für den Globus (je Land gesammelt) */
function punkteBilden(alben) {
  const laender = new Map();
  alben.forEach((a, i) => { a.rang = i; }); // feste Reihenfolge wie im Zeitstrahl
  for (const a of alben) {
    if (!a.hatOrt) continue;
    const lk = a.ort.land || `X${a.nr}`;
    if (!laender.has(lk)) laender.set(lk, { land: lk, name: a.ort.landName || a.ort.name, orte: new Map() });
    const l = laender.get(lk);
    if (!l.orte.has(a.ortKey)) l.orte.set(a.ortKey, { key: `O:${a.ortKey}`, typ: 'ort', name: a.ort.name, land: lk, landName: l.name, regionen: Array.isArray(a.ort.regionen) ? a.ort.regionen : [], lat: a.ort.lat, lon: a.ort.lon, alben: [] });
    l.orte.get(a.ortKey).alben.push(a);
  }
  const zoom = new Map();
  const orte = [];
  for (const l of laender.values()) {
    const o = [...l.orte.values()];
    zoom.set(l.land, { ...l, orte: o });
    orte.push(...o);
  }
  return { orte, zoom, baum: ortBaum(orte) };
}

/* kleinste Verwaltungsebene (Stadt, Kreis, Bundesland …), in der alle Orte liegen; sonst null */
function gemeinsameRegion(orte) {
  const [erst, ...rest] = orte;
  return erst.regionen.find(r => rest.every(o => o.regionen.includes(r))) || null;
}

/* Nahe Orte schrittweise zusammenfassen. d = Winkelabstand, ab dem ein Knoten in seine Teile zerfällt */
function ortBaum(orte) {
  const proLand = new Map();
  for (const o of orte) proLand.set(o.land, (proLand.get(o.land) || 0) + 1);
  // alle Orte eines Landes in einer Gruppe: Landesname; nur ein Teil davon: kleinste gemeinsame Region
  const gruppenName = alle => {
    const laender = [...new Set(alle.map(o => o.landName))];
    if (laender.length === 1) return alle.length === proLand.get(alle[0].land) ? laender[0] : (gemeinsameRegion(alle) || laender[0]);
    return laender.length === 2 ? `${laender[0]}, ${laender[1]}` : `${laender[0]} +${laender.length - 1}`;
  };
  let k = orte.map(o => Object.assign(o, { d: 0, kinder: null, orte: [o] }));
  let n = 0;
  while (k.length > 1) {
    let best = Infinity, bi = 0, bj = 1;
    for (let i = 0; i < k.length; i++) for (let j = i + 1; j < k.length; j++) {
      const d = geoDistance([k[i].lon, k[i].lat], [k[j].lon, k[j].lat]);
      if (d < best) { best = d; bi = i; bj = j; }
    }
    const a = k[bi], b = k[bj];
    const alle = [...a.orte, ...b.orte];
    k.splice(bj, 1);
    k[bi] = {
      key: `G:${n++}`, typ: 'gruppe', kinder: [a, b], orte: alle,
      d: Math.max(best, a.d, b.d),
      lat: mittel(alle.map(o => o.lat)), lon: mittelLon(alle.map(o => o.lon)),
      alben: [...new Set(alle.flatMap(o => o.alben))].sort((x, y) => x.rang - y.rang),
      name: gruppenName(alle),
    };
  }
  return k[0] || null;
}
/* Flächen in einzelne Polygone mit umschließendem Kreis zerlegen (zum schnellen Aussortieren) */
function teilflaechen(geo, mitStufen = false) {
  const polys = [];
  const add = g => {
    if (!g) return;
    if (g.type === 'FeatureCollection') g.features.forEach(f => add(f.geometry));
    else if (g.type === 'Feature') add(g.geometry);
    else if (g.type === 'GeometryCollection') g.geometries.forEach(add);
    else if (g.type === 'Polygon') polys.push(g.coordinates);
    else if (g.type === 'MultiPolygon') g.coordinates.forEach(c => polys.push(c));
  };
  add(geo);
  return polys.map(coords => {
    const c = geoCentroid({ type: 'MultiPoint', coordinates: coords[0] });
    let rad = 0;
    for (const q of coords[0]) rad = Math.max(rad, geoDistance(c, q));
    if (!mitStufen) return { coords, c, rad };
    // ausgedünnte Ringe für schwächere Zoomstufen (Ringe bleiben geschlossen)
    let weg = 0;
    for (let k = 1; k < coords[0].length; k++) weg += geoDistance(coords[0][k - 1], coords[0][k]);
    const stufen = [coords];
    for (let schritt = 2; schritt <= 8; schritt *= 2) {
      stufen.push(coords.map(r => {
        if (r.length <= 4 * schritt) return r;
        const d = r.filter((_, k) => k % schritt === 0);
        d.push(r[r.length - 1]);
        return d;
      }));
    }
    return { coords, c, rad, stufen, abstand: weg / Math.max(1, coords[0].length - 1) };
  });
}
/* Küstenlinien als kurze Linienstücke mit umschließendem Kreis: außerhalb des Bildes entfällt die Rechenarbeit */
function teillinien(geo, n = 40) {
  const stuecke = [];
  for (const { coords } of teilflaechen(geo)) {
    for (const ring of coords) {
      for (let i = 0; i < ring.length - 1; i += n) {
        const st = ring.slice(i, Math.min(ring.length, i + n + 1));
        const c = geoCentroid({ type: 'MultiPoint', coordinates: st });
        let rad = 0, weg = 0;
        for (let k = 0; k < st.length; k++) {
          rad = Math.max(rad, geoDistance(c, st[k]));
          if (k) weg += geoDistance(st[k - 1], st[k]);
        }
        // ausgedünnte Fassungen (jeder 2., 4., 8. Punkt) für Zoomstufen, in denen Punkte unter einem Pixel lägen
        const stufen = [st];
        for (let schritt = 2; schritt <= 8; schritt *= 2) {
          const d = st.filter((_, k) => k % schritt === 0);
          if (d[d.length - 1] !== st[st.length - 1]) d.push(st[st.length - 1]);
          stufen.push(d);
        }
        stuecke.push({ coords: st, stufen, abstand: weg / Math.max(1, st.length - 1), c, rad });
      }
    }
  }
  return stuecke;
}
/* Flächen samt ihren Linienstücken: am Horizont als geschlossene Fläche, sonst als Linien gezeichnet */
function kuestenflaechen(geo, n = 40) {
  return teilflaechen(geo).map(t => ({ ...t, stuecke: teillinien({ type: 'Polygon', coordinates: t.coords }, n) }));
}
const mittel = xs => xs.reduce((s, x) => s + x, 0) / xs.length;
function mittelLon(xs) {
  const r = Math.PI / 180;
  const x = mittel(xs.map(l => Math.cos(l * r)));
  const y = mittel(xs.map(l => Math.sin(l * r)));
  return Math.atan2(y, x) / r;
}

/* ================================================================== */
/* Globus                                                              */
/* ================================================================== */

/* Sammelt die projizierten Linien und rundet Ecken leicht ab */
class Glaetter {
  constructor(k = 0.3, maxPx = 3.5) { this.k = k; this.maxPx = maxPx; this.ringe = []; this.ring = null; }
  beginPath() {}
  moveTo(x, y) { this.ring = [[x, y]]; this.ring.zu = false; this.ringe.push(this.ring); }
  lineTo(x, y) {
    if (!this.ring) return;
    const l = this.ring[this.ring.length - 1];
    if (Math.abs(l[0] - x) + Math.abs(l[1] - y) < 0.9) return;
    this.ring.push([x, y]);
  }
  closePath() { if (this.ring) this.ring.zu = true; }
  arc() {}
  ergebnis() {
    const k = this.k;
    const f = p => `${p[0].toFixed(1)},${p[1].toFixed(1)}`;
    const max = this.maxPx;
    // Rundung höchstens maxPx Pixel weit in jedes Segment hinein: nur leicht abgerundet, auch im Zoom
    const zu = (a, b, t) => {
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const u = Math.min(t, max / l);
      return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
    };
    let d = '';
    for (let r of this.ringe) {
      if (r.zu && r.length > 2) {
        const a = r[0], b = r[r.length - 1];
        if (Math.abs(a[0] - b[0]) < 0.01 && Math.abs(a[1] - b[1]) < 0.01) { const z = r.zu; r = r.slice(0, -1); r.zu = z; }
      }
      const n = r.length;
      if (n < 3) { if (n === 2) d += `M${f(r[0])}L${f(r[1])}`; continue; }
      if (r.zu) {
        d += `M${f(zu(r[0], r[n - 1], k))}`;
        for (let i = 0; i < n; i++) {
          const p = r[i], v = r[(i + 1) % n];
          d += `Q${f(p)} ${f(zu(p, v, k))}L${f(zu(v, p, k))}`;
        }
        d += 'Z';
      } else {
        d += `M${f(r[0])}`;
        for (let i = 1; i < n - 1; i++) d += `L${f(zu(r[i], r[i - 1], k))}Q${f(r[i])} ${f(zu(r[i], r[i + 1], k))}`;
        d += `L${f(r[n - 1])}`;
      }
    }
    this.ringe = [];
    this.ring = null;
    return d;
  }
}

class Globus {
  constructor(punkte, startOrt, aktionen) {
    this.punkte = punkte;
    this.aktionen = aktionen;
    this.rot = startOrt ? [-startOrt.lon, -startOrt.lat * 0.6] : [-15, -30];
    this.skala = 1;
    this.ty = 0;
    this.proj = geoOrthographic().clipAngle(90);
    this.pfad = geoPath(this.proj);
    this.glaetter = new Glaetter(0.3);
    this.glattPfad = geoPath(this.proj, this.glaetter);
    this.pauseBis = 0;
    this.aktiv = 0;
    this.gestartet = false;
    this.theta = null;
    this.sicht = '';

    this.el = h('div', { class: 'globus' });
    this.svg = svgEl('svg', { 'aria-hidden': 'true' });
    this.kugel = svgEl('path', { class: 'kugel' });
    this.land = svgEl('path', { class: 'land', pathLength: '1' });
    // schwarzer Abschluss der Kontinente am Horizont: grobe Flächen, nur in einem schmalen Ring um den Kugelrand sichtbar
    const ringId = `horizont-${Math.random().toString(36).slice(2, 8)}`;
    this.horizontRing = svgEl('path', { 'clip-rule': 'evenodd' });
    const clip = svgEl('clipPath', { id: ringId });
    clip.append(this.horizontRing);
    const defs = svgEl('defs');
    defs.append(clip);
    this.horizont = svgEl('path', { class: 'horizont', 'clip-path': `url(#${ringId})` });
    // eigene Projektion mit feiner Unterteilung, damit der Abschluss exakt auf dem Kugelrand liegt
    this.projH = geoOrthographic().clipAngle(90).precision(0.1);
    this.pfadH = geoPath(this.projH);
    // Reihenfolge: graue Flächen, grauer Kugelrand, schwarze Linien (Rand bleibt hinter den Konturen sichtbar)
    this.laenderG = svgEl('g', { class: 'laender' });
    this.grenzenG = svgEl('g', { class: 'grenzen' });
    // Routen (Modus „Routen“): vergangene durchgezogen, geplante gestrichelt, ausgewählte orange
    this.routeVoll = svgEl('path', { class: 'route' });
    this.routeGeplant = svgEl('path', { class: 'route geplant' });
    this.routeHervor = svgEl('path', { class: 'route hervor' });
    this.svg.append(defs, this.laenderG, this.kugel, this.grenzenG, this.land, this.routeGeplant, this.routeVoll, this.routeHervor, this.horizont);
    this.punkteEl = h('div', { class: 'punkte' });
    // Namensschilder in eigener Ebene über allen Punkten (jeder Punkt ist durch transform eine eigene Stapelebene)
    this.namenEl = h('div', { class: 'namen' });
    this.el.append(this.svg, this.punkteEl, this.namenEl);
    this.knoepfe = new Map();

    new ResizeObserver(() => this.planen()).observe(this.el);
    this.ziehenEinrichten();
    this.geoLaden();
  }

  get gezoomt() { return this.skala > 1.001; }

  /* Neu zeichnen im nächsten Bild, höchstens 60-mal pro Sekunde (auch auf 120-Hz-Bildschirmen) */
  planen() {
    this.schmutzig = true;
    if (this.raf) return;
    const tick = t => {
      if (t - (this.zuletztGezeichnet || 0) < 15.5) { this.raf = requestAnimationFrame(tick); return; }
      this.raf = 0;
      this.zuletztGezeichnet = t;
      if (this.schmutzig) { this.schmutzig = false; this.render(); }
    };
    this.raf = requestAnimationFrame(tick);
  }

  /* kurz nach dem Ende einer Bewegung: feine Karte und Infozeile nachziehen */
  beruhigt() {
    clearTimeout(this.ruheTimer);
    this.ruheTimer = setTimeout(() => { this.ruhe = true; this.planen(); }, 180);
    this.ruhe = false;
  }

  async geoLaden() {
    try {
      const t = await (await fetch('assets/geo/land.json')).json();
      this.land110 = kuestenflaechen(feature(t, t.objects.land));
      this.grobFeatures = feature(t, t.objects.countries).features;
      this.grobeLaender = new Map(this.grobFeatures.map(f => [String(f.id), f]));
      if (this.laenderPfade) for (const lp of this.laenderPfade) this.grobSetzen(lp);
      this.regionenBilden();
      this.planen();
    } catch { /* ohne Karte */ }
    try {
      const t = await (await fetch('assets/geo/laender.json')).json();
      this.laender = feature(t, t.objects.countries).features;
      this.land50 = kuestenflaechen(merge(t, t.objects.countries.geometries));
      this.relevanteLaender();
    } catch { /* ohne Länder */ }
  }

  landVon(p, code) {
    if (!this.laender) return null;
    if (code && ISO[code]) {
      const f = this.laender.find(x => x.id === ISO[code]);
      if (f) return f;
    }
    const treffer = this.laender.find(f => geoContains(f, [p.lon, p.lat]));
    if (treffer) return treffer;
    // Ort knapp außerhalb der vereinfachten Küste: Umgebung absuchen
    for (const d of [0.15, 0.3, 0.6]) {
      for (const [dx, dy] of [[d, 0], [-d, 0], [0, d], [0, -d], [d, d], [-d, -d], [d, -d], [-d, d]]) {
        const f = this.laender.find(x => geoContains(x, [p.lon + dx, p.lat + dy]));
        if (f) return f;
      }
    }
    return null;
  }

  /* Konturen der Länder mit Alben: gleichzeitig mit den Kontinenten gezeichnet */
  relevanteLaender() {
    const gesehen = new Set();
    this.laenderPfade = [];
    for (const z of this.punkte.zoom.values()) {
      for (const o of z.orte) {
        const f = this.landVon(o, z.land);
        if (!f || gesehen.has(f)) continue;
        gesehen.add(f);
        if (!z.feature) z.feature = f;
        const p = svgEl('path');
        const l = svgEl('path', this.gezeichnet ? {} : { pathLength: '1' });
        this.laenderG.append(p);
        this.grenzenG.append(l);
        const lp = { f, p, l, t: teilflaechen(f, true), lt: teillinien(f) };
        this.grobSetzen(lp);
        this.laenderPfade.push(lp);
      }
    }
    if (this.gestartet) this.zeichnenSynchron();
    this.planen();
  }

  /* Mittelpunkt und Ausdehnung der Regionen und Kontinente (aus den groben Länderflächen) */
  regionenBilden() {
    const groesster = f => {
      let best = null;
      for (const t of teilflaechen(f)) if (!best || t.coords[0].length > best.coords[0].length) best = t;
      return best;
    };
    this.regionen = [];
    for (const r of REGIONEN) {
      const punkte = [];
      for (const id of r.laender) {
        if (id === '643' && r.laender.length > 1) continue; // Russland verzerrt Europa
        const f = this.grobeLaender.get(id);
        const t = f && groesster(f);
        if (t) punkte.push(...t.coords[0]);
      }
      if (punkte.length < 3) continue;
      const c = geoCentroid({ type: 'MultiPoint', coordinates: punkte });
      const d = punkte.map(q => geoDistance(c, q)).sort((a, b) => a - b);
      this.regionen.push({ name: r.name, ebene: r.ebene, laender: new Set(r.laender), c, rad: Math.max(0.05, d[Math.floor(d.length * 0.8)]) });
    }
  }

  /* Region oder Kontinent, der den sichtbaren Ausschnitt größtenteils füllt und mittig liegt */
  regionImBild(orte) {
    if (!this.regionen || !this.gezoomt) return null;
    // nur Regionen, in denen auch sichtbare Orte liegen
    const codes = new Set(orte.map(o => ISO[o.land]).filter(Boolean).map(String));
    const w = this.el.clientWidth, hh = this.el.clientHeight || w;
    const R = this.r * this.skala;
    // mittlerer sichtbarer Winkelradius aus Breite und Höhe des Ausschnitts
    const v = Math.sqrt(Math.asin(Math.min(1, w / 2 / R)) * Math.asin(Math.min(1, hh / 2 / R)));
    const mitte = [-this.rot[0], -this.rot[1]];
    let best = null, wert = Infinity;
    for (const r of this.regionen) {
      if (![...codes].some(c => r.laender.has(c))) continue;
      // die Region füllt den Ausschnitt gut, wenn ihr Radius (80 % der Fläche) etwa 60 % des Sichtradius beträgt
      const verh = r.rad / v / 0.6;
      if (verh < 0.45 || verh > 1.8) continue;
      const ab = geoDistance(mitte, r.c) / Math.max(r.rad, v * 0.6);
      if (ab > 0.6) continue;
      // passende Größe, möglichst mittig; eigene Gruppen (z. B. Skandinavien) leicht bevorzugt
      const g = Math.abs(Math.log(verh)) + ab + ({ gruppe: -0.2, kontinent: 0.05 }[r.ebene] || 0);
      if (g < wert) { wert = g; best = r; }
    }
    return best ? best.name : null;
  }

  grobSetzen(lp) {
    const g = this.grobeLaender && this.grobeLaender.get(String(lp.f.id));
    lp.t110 = g ? teilflaechen(g, true) : lp.t;
    lp.lt110 = g ? teillinien(g) : lp.lt;
  }

  zeichnenSynchron() {
    if (this.gezeichnet) return;
    // gleiche Animation wie die Kontinente, bereits verstrichene Zeit überspringen
    const verstrichen = (performance.now() - this.startZeit) / 1000;
    for (const { l: p } of this.laenderPfade || []) {
      p.classList.add('zeichnen');
      p.style.animationDelay = `${-verstrichen}s`;
    }
  }

  starten() {
    if (this.gestartet) return;
    this.gestartet = true;
    this.startZeit = performance.now();
    this.land.classList.add('zeichnen');
    this.zeichnenSynchron();
    // Nach dem Zeichnen die Strichmuster entfernen: spart beim Drehen viel Rechenzeit
    // graue Fläche schon, während die Linien die letzten Millimeter ziehen
    setTimeout(() => { this.laenderG.classList.add('gefuellt'); this.horizont.classList.add('an'); }, ruhig() ? 0 : 4200);
    setTimeout(() => {
      this.gezeichnet = true;
      for (const p of [this.land, ...(this.laenderPfade || []).map(x => x.l)]) {
        p.classList.remove('zeichnen');
        p.removeAttribute('pathLength');
        p.style.animationDelay = '';
      }
    }, ruhig() ? 0 : 5300);
    this.namenWechseln();
    this.pauseBis = performance.now() + (ruhig() ? 0 : 5000);
    let letzte = performance.now();
    const schleife = jetzt => {
      const dt = Math.min(0.05, (jetzt - letzte) / 1000);
      letzte = jetzt;
      const sichtbar = this.el.offsetParent && !document.hidden && !this.aktionen.verdeckt();
      const ruhe = jetzt - this.aktiv;
      const liste = this.aktionen.blattOffen();
      // Eigendrehung: sonst kurz nach der letzten Eingabe, bei offener Liste erst nach 10 Sekunden
      if (!this.gezoomt && !this.zieht && !this.anim && !ruhig() && jetzt > this.pauseBis && sichtbar && (!liste || ruhe > 10000)) {
        if (liste) this.aktionen.abwaehlen(); // Ort abwählen, sobald die Drehung beginnt
        this.rot[0] += dt * 4;
        if (this.manuell) this.manuellSetzen(false);
        this.planen();
      }
      // 10 Sekunden ohne Eingabe: zurück zur ganzen Kugel (Ort abwählen), danach dreht sie sich wieder
      if (this.gezoomt && !this.zieht && !this.anim && sichtbar && ruhe > 10000) {
        if (liste) this.aktionen.abwaehlen();
        this.zurWelt();
      }
      requestAnimationFrame(schleife);
    };
    requestAnimationFrame(schleife);
  }

  /* Radius der Weltkugel: links und rechts je 1 % Abstand */
  /* Am Desktop liegt oben die Infozeile mit Verlauf: Kugel etwas kleiner und tiefer */
  obenRand() { return DESKTOP.matches ? 110 : 0; }

  basisR() {
    const w = this.el.clientWidth;
    const hh = this.el.clientHeight || w;
    return Math.min(w * 0.98, hh - this.obenRand()) / 2 - 6;
  }

  /* senkrechte Lage der Kugelmitte im Element */
  mitteY() {
    const hh = this.el.clientHeight || this.el.clientWidth;
    return hh / 2 + this.obenRand() / 2 + this.ty;
  }

  projSetzen() {
    const w = this.el.clientWidth;
    const hh = this.el.clientHeight || w;
    this.r = this.basisR();
    this.proj.rotate(this.rot).scale(this.r * this.skala).translate([w / 2, this.mitteY()]);
    return [w, hh];
  }

  render() {
    if (!this.el.clientWidth) return;
    const [w, hh] = this.projSetzen();
    // Handy: unten bis unter die Leiste zeichnen, CSS schneidet erst an deren Oberkante ab (Verlauf übernimmt)
    const unterLeiste = DESKTOP.matches ? 0 : Math.max(0, innerHeight - this.el.getBoundingClientRect().bottom);
    this.proj.clipExtent(this.skala > 1.05 ? [[-20, -20], [w + 20, hh + unterLeiste + 20]] : null);
    const nah = this.skala > 1.05;
    if (nah !== this.istNah) { this.istNah = nah; this.el.classList.toggle('nah', nah); this.namenSetzen(); }
    // grauer Rand der Kugel, solange er irgendwo im Bild liegt
    const randSichtbar = this.r * this.skala < Math.hypot(w / 2, hh / 2 + Math.abs(this.mitteY() - hh / 2)) + 4;
    this.kugel.setAttribute('d', randSichtbar ? this.pfad({ type: 'Sphere' }) || '' : '');
    // Länder und Küsten immer in derselben, zum Zoom passenden Detailtiefe
    const fein = this.skala > 1.6 && !!this.land50;
    const land = fein ? this.land50 : this.land110;
    // nur Flächen berechnen, die überhaupt im Bild liegen können
    const R = this.r * this.skala, D = Math.hypot(w, hh) / 2 + 24;
    const sicht = D >= R ? Math.PI / 2 : Math.asin(D / R);
    const mitteGeo = [-this.rot[0], -this.rot[1]];
    const minRad = 0.6 / R; // kleiner als etwa ein Pixel: weglassen
    // Detailtiefe passend zum Zoom: so ausdünnen, dass Punkte etwa 2 px auseinanderliegen (feiner sieht man nicht)
    const lod = st => {
      const px = st.abstand * R;
      const stufe = px >= 2 ? 0 : Math.min(3, Math.ceil(Math.log2(2 / Math.max(px, 1e-6))));
      return st.stufen[stufe];
    };
    const nurSichtbar = (teile, typ = 'MultiPolygon') => {
      const c = [];
      for (const t of teile) if (t.rad > minRad && geoDistance(t.c, mitteGeo) - t.rad < sicht + 0.02) c.push(t.stufen ? lod(t) : t.coords);
      return { type: typ, coordinates: c };
    };
    // Küsten nur als sichtbare Linienstücke (schnell, auch bei feiner Karte)
    if (land) {
      const linien = [];
      for (const t of land) {
        if (t.rad <= minRad || geoDistance(t.c, mitteGeo) - t.rad >= sicht + 0.02) continue;
        for (const st of t.stuecke) if (geoDistance(st.c, mitteGeo) - st.rad < sicht + 0.02) linien.push(lod(st));
      }
      this.land.setAttribute('d', this.glatt({ type: 'MultiLineString', coordinates: linien }));
    }
    // Abschluss am Horizont: Landflächen, die über den Rand reichen, schwarz gefüllt –
    // sichtbar nur in einem 0,8 px schmalen Ring mittig auf dem Kugelrand (so stark wie die Küstenlinien, ohne Küstenstücke)
    const amRand = [];
    if (randSichtbar && this.land110) {
      for (const t of this.land110) {
        const d = geoDistance(t.c, mitteGeo);
        if (d + t.rad > Math.PI / 2 - 0.02 && d - t.rad < Math.PI / 2 + 0.02) amRand.push(t.coords);
      }
      const cx = w / 2, cy = this.mitteY(), ring = rr => `M${(cx - rr).toFixed(2)},${cy.toFixed(2)}a${rr.toFixed(2)},${rr.toFixed(2)} 0 1,0 ${(2 * rr).toFixed(2)},0a${rr.toFixed(2)},${rr.toFixed(2)} 0 1,0 ${(-2 * rr).toFixed(2)},0Z`;
      this.horizontRing.setAttribute('d', ring(R + 0.4) + ring(Math.max(0, R - 0.4)));
      this.projH.rotate(this.rot).scale(R + 0.4).translate([cx, cy]); // Rand der Fläche reicht bis zur Außenkante des Rings
    }
    this.horizont.setAttribute('d', amRand.length ? this.pfadH({ type: 'MultiPolygon', coordinates: amRand }) || '' : '');
    if (this.laenderPfade) for (const { p, l, t, t110, lt, lt110 } of this.laenderPfade) {
      p.setAttribute('d', this.pfad(nurSichtbar(fein ? t : t110)) || '');
      l.setAttribute('d', this.glatt(nurSichtbar(fein ? lt : lt110, 'MultiLineString')));
    }
    // Routen als Großkreisbögen zwischen den Stopps
    const jetzt = performance.now();
    const anteil = seit => { const x = seit ? Math.max(0, Math.min(1, (jetzt - seit) / 1300)) : 1; if (x < 1) this.planen(); return x < 0.5 ? 2 * x * x : 1 - 2 * (1 - x) * (1 - x); };
    const linien = (liste, t) => ({ type: 'MultiLineString', coordinates: liste.filter(r => r.stopps.length > 1).map(r => teilStrecke(r.stopps.map(st => [st.ort.lon, st.ort.lat]), t, GEO)).filter(l => l.length > 1) });
    const tAlle = this.routen ? anteil(this.routeSeit) : 1, tHervor = this.hervorKennung ? anteil(this.hervorSeit) : 1;
    const routen = this.routen || [];
    this.routeVoll.setAttribute('d', this.pfad(linien(routen.filter(r => !r.geplant), tAlle)) || '');
    this.routeGeplant.setAttribute('d', this.pfad(linien(routen.filter(r => r.geplant), tAlle)) || '');
    this.routeHervor.setAttribute('d', this.pfad(linien((this.hervorAlben || []).filter(a => a.istReise), tHervor)) || '');
    // Orte, die weiter als ABSTAND Pixel auseinanderliegen, getrennt zeigen
    const theta = Globus.ABSTAND / (this.r * this.skala);
    if (theta !== this.theta) { this.theta = theta; this.punkteSetzen(this.schnitt(theta)); }
    const mitte = [-this.rot[0], -this.rot[1]];
    const imBild = [];
    for (const [p, knopf] of this.knoepfe) {
      const xy = this.proj([p.lon, p.lat]);
      const hinten = geoDistance([p.lon, p.lat], mitte) > Math.PI / 2 - 0.03;
      knopf.classList.toggle('hinten', hinten || !xy);
      if (xy) knopf.style.transform = knopf.label.style.transform = `translate(${xy[0].toFixed(1)}px, ${xy[1].toFixed(1)}px)`;
      if (nah && xy && !hinten && xy[0] > 0 && xy[0] < w && xy[1] > 0 && xy[1] < hh) imBild.push(p);
    }
    if (this.ruhe !== false) this.sichtMelden(nah ? imBild : null);
  }

  /* Knoten des Ortsbaums, die beim Winkelabstand theta getrennt erscheinen */
  schnitt(theta) {
    const liste = [];
    const geh = n => { if (!n.kinder || n.d <= theta) liste.push(n); else n.kinder.forEach(geh); };
    if (this.punkte.baum) geh(this.punkte.baum);
    return liste;
  }

  /* Info oben und Zeitstrahl-Filter: sichtbare Alben, Land falls nur eines im Bild ist */
  sichtMelden(punkte) {
    let info = { gezoomt: false, land: null, alben: null };
    if (punkte) {
      const orte = punkte.flatMap(p => p.orte);
      const laender = new Set(orte.map(o => o.land));
      const alben = orte.flatMap(o => o.alben).sort((x, y) => x.rang - y.rang);
      const land = laender.size === 1 ? this.punkte.zoom.get([...laender][0]) : null;
      info = { gezoomt: true, land, region: land ? null : this.regionImBild(orte), alben };
    }
    const sig = info.gezoomt ? `${info.land ? info.land.land : '-'}|${info.region || ''}|${info.alben.map(a => a.nr).join(',')}` : '';
    if (sig === this.sicht) return;
    this.sicht = sig;
    this.aktionen.sicht(info);
  }

  glatt(geo) {
    this.glattPfad(geo);
    return this.glaetter.ergebnis();
  }

  knopfBauen(p) {
    const knopf = h('button', { class: 'gpunkt', type: 'button', 'aria-label': `${p.name}, ${anzahl(p.alben.length, 'Album', 'Alben')}`, 'data-key': p.key },
      h('span', { class: 'kern' }));
    // Albennummern am Punkt: für den orangen Punkt bei ungesehenen Alben
    if (p.alben.length && !p.alben[0].istReise) knopf.dataset.nrs = p.alben.map(a => a.nr).join(' ');
    const label = h('span', { class: 'glabel', text: p.name, 'aria-hidden': 'true' });
    label.addEventListener('click', e => { e.stopPropagation(); knopf.click(); });
    // Zustände des Punkts (zeigt, hervor, hinten, neu) auf das Schild spiegeln
    new MutationObserver(() => {
      label.className = 'glabel ' + [...knopf.classList].filter(c => c !== 'gpunkt').join(' ');
    }).observe(knopf, { attributes: true, attributeFilter: ['class'] });
    knopf.label = label;
    this.namenEl.append(label);
    knopf.addEventListener('click', e => {
      e.stopPropagation();
      if (this.gezogen || this.anim) { e.preventDefault(); return; }
      this.tippen(p);
    });
    if (MAUS.matches) {
      knopf.addEventListener('mouseenter', () => this.aktionen.hover(p));
      knopf.addEventListener('mouseleave', () => this.aktionen.hover(null));
    }
    return knopf;
  }

  /* vorhandene Knöpfe behalten, neue weich einblenden, verschwundene entfernen */
  punkteSetzen(liste) {
    const neu = new Map();
    const erstmals = this.knoepfe.size === 0;
    for (const p of liste) {
      let k = this.knoepfe.get(p);
      if (!k) {
        k = this.knopfBauen(p);
        if (!erstmals) k.classList.add('neu');
        this.punkteEl.append(k);
      }
      neu.set(p, k);
    }
    for (const [p, k] of this.knoepfe) if (!neu.has(p)) { k.remove(); k.label.remove(); }
    this.knoepfe = neu;
    this.hervorheben(this.hervorAlben);
  }

  namenSetzen() {
    const alle = this.manuell || this.skala > 1.05;
    this.punkteEl.classList.toggle('alle-namen', alle);
    this.namenEl.classList.toggle('alle-namen', alle);
    if (alle) for (const k of this.knoepfe.values()) k.classList.remove('zeigt');
  }

  /* Von Hand gedreht: alle Punkte gleich mit Namen. Dreht sich der Globus wieder selbst: wechselnde Namen. */
  manuellSetzen(an) {
    this.manuell = an;
    this.namenSetzen();
  }

  /* Weltstufe: einzelne Ortsnamen nacheinander weich einblenden, nur sichtbare Punkte */
  namenWechseln() {
    // je Ort: wann er sichtbar wurde und wann er zuletzt beschriftet war
    const status = new Map();
    let zuletzt = null;
    const aktiv = () => !this.gezoomt && !this.manuell && !ruhig() && this.el.offsetParent && !document.hidden;
    // Punkte innerhalb von 85 % des Radius
    const kandidaten = () => {
      const jetzt = performance.now();
      const cx = this.el.clientWidth / 2, cy = this.mitteY();
      const grenze = (this.r || cx) * this.skala * 0.85;
      const sichtbar = [];
      for (const k of this.knoepfe.values()) {
        const key = k.dataset.key;
        const m = /translate\(([-\d.]+)px, ([-\d.]+)px\)/.exec(k.style.transform);
        const drin = !k.classList.contains('hinten') && m && Math.hypot(+m[1] - cx, +m[2] - cy) < grenze;
        let st = status.get(key);
        if (!st) { st = { seit: null, gezeigt: -Infinity }; status.set(key, st); }
        if (!drin) { st.seit = null; continue; }
        if (st.seit === null) st.seit = jetzt;
        sichtbar.push({ k, st, x: +m[1] });
      }
      return sichtbar;
    };
    // Name ausblenden – außer es gibt keinen anderen sichtbaren Ort, der ihn ablösen könnte
    const ausblenden = k => {
      if (!k.classList.contains('zeigt')) return;
      if (aktiv()) {
        const andere = kandidaten().filter(x => x.k !== k);
        const selbstDa = kandidaten().some(x => x.k === k);
        if (!andere.length && selbstDa) return; // bleibt stehen, bis ein anderer dran ist
      }
      k.classList.remove('zeigt');
    };
    const takt = () => {
      if (aktiv()) {
        const jetzt = performance.now();
        const sichtbar = kandidaten();
        if (sichtbar.length) {
          // zuerst Orte, die seit dem Erscheinen noch keinen Namen hatten, sonst den am längsten nicht gezeigten;
          // bei Gleichstand den, der beim Drehen als Nächstes aus dem Bild wandert (am weitesten rechts)
          const neu = s => s.st.gezeigt < s.st.seit;
          sichtbar.sort((a, b) => (neu(b) - neu(a)) || (neu(a) ? 0 : a.st.gezeigt - b.st.gezeigt) || (b.x - a.x));
          let wahl = sichtbar[0];
          if (wahl.k === zuletzt && sichtbar.length > 1) wahl = sichtbar[1];
          // ein noch stehender Name eines anderen Orts weicht jetzt
          for (const k of this.knoepfe.values()) if (k !== wahl.k) k.classList.remove('zeigt');
          wahl.st.gezeigt = jetzt;
          zuletzt = wahl.k;
          const k = wahl.k;
          k.classList.add('zeigt');
          setTimeout(() => ausblenden(k), 2200);
        } else {
          for (const k of this.knoepfe.values()) k.classList.remove('zeigt');
        }
      }
      setTimeout(takt, 2800);
    };
    setTimeout(takt, ruhig() ? 0 : 5200);
  }

  /* Ein Punkt wurde angetippt: ein Album öffnen, mehrere als Liste */
  tippen(p) {
    if (p.alben.length === 1) this.aktionen.album(p.alben[0]);
    else this.aktionen.liste(p);
  }

  /* Bildschirmpunkt m (relativ zum Globus) wieder über den Ort geo legen */
  anker(geo, m) {
    for (let n = 0; n < 3; n++) {
      this.projSetzen();
      const p = this.proj(geo);
      if (!p) return;
      const k = 57.2958 / (this.r * this.skala);
      this.rot = [this.rot[0] + (m[0] - p[0]) * k, Math.max(-85, Math.min(85, this.rot[1] - (m[1] - p[1]) * k))];
    }
  }

  /* um den Bildschirmpunkt m auf die Skala s zoomen */
  zoomen(s, m, geo) {
    s = Math.max(1, Math.min(Globus.MAX, s));
    if (!geo) { this.projSetzen(); geo = this.proj.invert(m); }
    this.skala = s;
    if (geo && geo.every(Number.isFinite) && geoDistance(geo, [-this.rot[0], -this.rot[1]]) < Math.PI / 2) this.anker(geo, m);
    this.pauseBis = performance.now() + 3000;
    this.beruhigt();
    this.planen();
  }

  lokal(x, y) {
    const r = this.el.getBoundingClientRect();
    return [x - r.left, y - r.top];
  }

  hervorheben(alben) {
    // neu gewählte Route: ihre Linie läuft von Ort zu Ort
    const kennung = (alben || []).filter(a => a.istReise).map(a => a.nr).join();
    if (kennung && kennung !== this.hervorKennung && !ruhig()) this.hervorSeit = performance.now();
    this.hervorKennung = kennung;
    this.hervorAlben = alben;
    for (const [p, knopf] of this.knoepfe) {
      const an = !!alben && alben.length > 0 && p.alben.some(a => alben.includes(a));
      knopf.classList.toggle('hervor', an);
    }
    if (this.routen) this.planen();
  }

  /* Modus wechseln: andere Punkte (Alben oder Stopps), Länderflächen passend dazu */
  punkteWechseln(punkte) {
    if (punkte === this.punkte) return;
    this.punkte = punkte;
    for (const k of this.knoepfe.values()) { k.remove(); k.label.remove(); }
    this.knoepfe = new Map();
    this.theta = null;
    this.sicht = '';
    this.hervorAlben = null;
    if (this.laender) {
      this.laenderG.replaceChildren();
      this.grenzenG.replaceChildren();
      this.relevanteLaender();
    }
    this.planen();
  }

  routenSetzen(reisen) {
    if (reisen && !this.routen && !ruhig()) this.routeSeit = performance.now() + 200;
    this.routen = reisen;
    this.svg.classList.toggle('mit-routen', !!reisen);
    this.planen();
  }

  ziehenEinrichten() {
    const zeiger = new Map();
    let start = null, pinch = null, warPinch = false;
    const fangen = () => { for (const id of zeiger.keys()) { try { this.el.setPointerCapture(id); } catch { /* egal */ } } };
    const pinchStart = () => {
      const [a, b] = [...zeiger.values()];
      const m = this.lokal((a.x + b.x) / 2, (a.y + b.y) / 2);
      this.projSetzen();
      const geo = this.proj.invert(m);
      pinch = { abstand: Math.max(10, Math.hypot(a.x - b.x, a.y - b.y)), skala: this.skala, geo: geo && geo.every(Number.isFinite) ? geo : null };
      start = null;
      warPinch = true;
      this.gezogen = true;
      this.zieht = true;
      this.el.classList.add('zieht');
    };
    this.el.addEventListener('pointerdown', e => {
      if (e.button > 0) return;
      this.aktiv = performance.now();
      zeiger.set(e.pointerId, { x: e.clientX, y: e.clientY });
      // Zeiger erst festhalten, wenn wirklich gezogen oder gezoomt wird – sonst landet der Klick
      // mit der Maus nicht mehr auf dem Punkt, sondern auf der Kugel
      if (zeiger.size === 2 && !this.anim) { fangen(); pinchStart(); return; }
      if (zeiger.size === 1) {
        warPinch = false;
        start = { x: e.clientX, y: e.clientY, rot: [...this.rot], id: e.pointerId, ziel: e.target };
        this.gezogen = false;
      }
    });
    this.el.addEventListener('pointermove', e => {
      if (!zeiger.has(e.pointerId)) { if (MAUS.matches) this.aktiv = performance.now(); return; }
      zeiger.set(e.pointerId, { x: e.clientX, y: e.clientY });
      this.aktiv = performance.now();
      if (pinch) {
        if (zeiger.size < 2 || this.anim) return;
        const [a, b] = [...zeiger.values()];
        const m = this.lokal((a.x + b.x) / 2, (a.y + b.y) / 2);
        this.zoomen(pinch.skala * Math.hypot(a.x - b.x, a.y - b.y) / pinch.abstand, m, pinch.geo);
        return;
      }
      if (!start || e.pointerId !== start.id) return;
      const dx = e.clientX - start.x, dy = e.clientY - start.y;
      if (!this.gezogen && Math.hypot(dx, dy) < 6) return;
      if (this.anim) return;
      if (!this.gezogen) {
        this.gezogen = true;
        fangen();
        this.zieht = true;
        this.el.classList.add('zieht');
        if (!this.gezoomt) this.manuellSetzen(true);
      }
      const k = 90 / (this.r || this.el.clientWidth / 2) / this.skala;
      this.rot = [start.rot[0] + dx * k, Math.max(-85, Math.min(85, start.rot[1] - dy * k))];
      this.beruhigt();
      this.planen();
    });
    const ende = e => {
      if (!zeiger.has(e.pointerId)) return;
      zeiger.delete(e.pointerId);
      this.aktiv = performance.now();
      if (pinch) {
        if (zeiger.size >= 2) { pinchStart(); return; }
        pinch = null;
        if (zeiger.size === 1) {
          // mit dem verbliebenen Finger weiterdrehen
          const [[id, z]] = [...zeiger.entries()];
          start = { x: z.x, y: z.y, rot: [...this.rot], id, ziel: null };
          return;
        }
      }
      if (zeiger.size) return;
      const war = start;
      start = null;
      const gezogen = this.gezogen;
      this.zieht = false;
      this.el.classList.remove('zieht');
      this.pauseBis = performance.now() + 3000;
      setTimeout(() => { this.gezogen = false; }, 0);
      // Tipp ins Leere: Liste schließen bzw. etwas herauszoomen
      if (e.type === 'pointerup' && !gezogen && !warPinch && war && !(war.ziel instanceof Element && war.ziel.closest('.gpunkt, .glabel'))) this.aktionen.leer();
    };
    this.el.addEventListener('pointerup', ende);
    this.el.addEventListener('pointercancel', ende);
    // Mausrad und Trackpad (Zwei-Finger-Zoom meldet sich als Rad mit Strg)
    this.el.addEventListener('wheel', e => {
      e.preventDefault();
      this.aktiv = performance.now();
      if (this.anim) return;
      const dy = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1);
      const f = Math.exp(-dy * (e.ctrlKey ? 0.01 : 0.002));
      this.zoomen(this.skala * f, this.lokal(e.clientX, e.clientY));
    }, { passive: false });
  }

  /* Tipp ins Leere: um eine Stufe herauszoomen */
  heraus() {
    if (!this.gezoomt || this.anim) return;
    const s = this.skala / 3.75;
    if (s < 1.2) { this.zurWelt(); return; }
    this.animieren(this.rot, s, 0, 700);
  }

  async zurWelt(sofort = false) {
    if (!this.gezoomt) return;
    await this.animieren([this.rot[0], Math.max(-40, Math.min(40, this.rot[1]))], 1, 0, sofort ? 1 : 1400);
    this.pauseBis = performance.now() + (sofort ? 0 : 1500);
  }

  /* Direktlink auf ein Land: auf dessen Orte zoomen */
  landZeigen(code) {
    const z = this.punkte.zoom.get(code);
    if (!z || this.anim) return false;
    const lon = mittelLon(z.orte.map(o => o.lon)), lat = mittel(z.orte.map(o => o.lat));
    const weite = Math.max(0.02, ...z.orte.map(o => geoDistance([o.lon, o.lat], [lon, lat])));
    const w = this.el.clientWidth || 300;
    const s = Math.max(1.6, Math.min(Globus.MAX, (w * 0.32) / (this.basisR() * Math.sin(Math.min(weite, 1.2)))));
    this.aktiv = performance.now();
    this.animieren([-lon, -lat], s, 0, 1100);
    return true;
  }

  animieren(zielRot, zielSkala, zielTy = 0, dauer = 1200) {
    const vonRot = [...this.rot], vonSkala = this.skala, vonTy = this.ty;
    const dl = ((zielRot[0] - vonRot[0]) % 360 + 540) % 360 - 180;
    const t0 = performance.now();
    if (ruhig()) dauer = 1;
    this.anim = true;
    const nr = this.animNr = (this.animNr || 0) + 1; // eine neue Animation löst die laufende ab
    return new Promise(fertig => {
      const schritt = jetzt => {
        if (nr !== this.animNr) { fertig(); return; }
        const t = Math.min(1, (jetzt - t0) / dauer);
        const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
        this.rot = [vonRot[0] + dl * e, vonRot[1] + (zielRot[1] - vonRot[1]) * e];
        this.skala = vonSkala * Math.pow(zielSkala / vonSkala, e);
        this.ty = vonTy + (zielTy - vonTy) * e;
        this.beruhigt();
        this.planen();
        if (t < 1) requestAnimationFrame(schritt);
        else { this.anim = false; fertig(); }
      };
      requestAnimationFrame(schritt);
    });
  }

  /* Ort mittig zwischen oben und unten (Pixel im Globus) zeigen, Zoom bleibt */
  zeigen(p, oben, unten) {
    const ty = (oben + unten) / 2 - (this.mitteY() - this.ty);
    this.aktiv = performance.now();
    this.animieren([-p.lon, -p.lat], this.skala, ty, 900);
  }

  /* nach dem Schließen der Liste: Kugel wieder mittig */
  mitteZurueck() {
    if (Math.abs(this.ty) < 0.5) return;
    this.animieren(this.rot, this.skala, 0, 700);
  }

  drehenZu(p) {
    if (this.gezoomt || !p || this.anim) return;
    this.pauseBis = performance.now() + 4000;
    this.animieren([-p.lon, -p.lat * 0.6], 1, 0, 900);
  }
}
Globus.ABSTAND = 28; // Pixel, ab denen zwei Orte getrennt erscheinen
Globus.MAX = 400;

/* ================================================================== */
/* Übersicht: Zeitstrahl, Globus, Kontaktbogen                          */
/* ================================================================== */

const app = {
  ansicht: null,
  ansichtGebaut: {},
  letzteUebersicht: '#/',
};

function zeitstrahlBauen(alben) {
  const el = h('div', { class: 'zeitstrahl' });
  if (!alben.length) { el.append(h('p', { class: 'leer', text: 'Noch nichts veröffentlicht.' })); return el; }
  let jahr = null, sektion = null;
  for (const a of alben) {
    // Alben nach Jahr, Reisen nach „Geplant“, Jahr oder „Ohne Datum“
    const gruppe = a.istReise ? a.gruppe : a.jahr;
    if (gruppe !== jahr) {
      jahr = gruppe;
      const name = a.istReise ? a.gruppeName : String(a.jahr);
      sektion = h('section', { class: 'jahr', 'aria-label': name },
        h('span', { class: 'linie', 'aria-hidden': 'true' }),
        h('div', { class: 'jahr-label zahl', text: name }));
      el.append(sektion);
    }
    const eintrag = h('a', { class: `eintrag${a.geplant ? ' geplant' : ''}`, href: a.istReise ? `#/reise/${a.nr}` : `#/album/${a.nr}`, 'data-nr': a.nr, 'aria-label': a.istReise ? `${a.titel}, ${a.unter}` : `${a.titel}, ${a.monatLang} ${a.jahr}` },
      h('span'),
      h('span', { class: 'punkt', 'aria-hidden': 'true' }),
      titelBlock(a),
      h('span', { class: 'monat', text: a.mon, 'aria-hidden': 'true' }));
    if (MAUS.matches && !a.istReise) {
      eintrag.addEventListener('mouseenter', e => { app.hoverAlbum(a); vorschauZeigen(a, e); });
      eintrag.addEventListener('mousemove', vorschauBewegen);
      eintrag.addEventListener('mouseleave', () => { app.hoverAlbum(null); vorschauVerbergen(); });
    } else if (MAUS.matches) {
      eintrag.addEventListener('mouseenter', () => app.hoverAlbum(a));
      eintrag.addEventListener('mouseleave', () => app.hoverAlbum(null));
    }
    sektion.append(eintrag);
  }
  return el;
}

/* Bei jedem erneuten Öffnen: Linie und Einträge noch einmal aufbauen (nicht bei aktivem Filter) */
/* Verlauf unten nur zeigen, solange darunter noch Einträge folgen (Zeitstrahl und Ortsliste) */
function verlaufPruefen() {
  const z = app.ansichten && app.ansichten.querySelector('[data-ansicht="zeit"]');
  if (z) {
    const eigen = z.scrollHeight > z.clientHeight + 1 && getComputedStyle(z).overflowY !== 'visible';
    const s = eigen ? z : document.scrollingElement;
    z.classList.toggle('mehr', s.scrollHeight - s.scrollTop - (eigen ? s.clientHeight : innerHeight) > 8);
  }
  const l = app.blatt && app.blatt.querySelector('.blatt-scroll');
  if (l) l.classList.toggle('mehr', l.scrollHeight - l.scrollTop - l.clientHeight > 8);
}
document.addEventListener('scroll', verlaufPruefen, { passive: true, capture: true });
addEventListener('resize', verlaufPruefen);

function zeitstrahlNeu(el) {
  if (!el.offsetParent || el.querySelector('.aus')) return zeitstrahlStarten(el);
  el.classList.remove('laeuft', 'fertig');
  for (const l of el.querySelectorAll('.linie')) l.style.transform = 'scaleY(0)';
  void el.offsetWidth; // Animationen der Einträge neu anstoßen
  zeitstrahlStarten(el);
}

function zeitstrahlStarten(el) {
  if (el.classList.contains('laeuft') || !el.offsetParent) return;
  const lauf = el._lauf = (el._lauf || 0) + 1; // ein neuer Durchlauf beendet den alten
  // Die Linie fließt in einem Zug von oben nach unten: sanft anlaufend und sanft auslaufend.
  // Punkt und Titel erscheinen, kurz nachdem die Linie sie erreicht hat.
  const VORLAUF = 14; // Pixel, die die Linie dem Eintrag voraus ist, bevor er erscheint
  const teile = [];
  let pos = 0;
  [...el.querySelectorAll('.jahr')].forEach((s, i) => {
    if (i) pos += 14;
    teile.push({ s, start: pos, hoehe: s.offsetHeight, linie: s.querySelector('.linie') });
    pos += s.offsetHeight;
  });
  const gesamt = Math.max(1, pos);
  const dauer = gesamt / TEMPO;                        // Sekunden
  const zeitBei = y => dauer * Math.acos(1 - 2 * Math.min(1, y / gesamt)) / Math.PI; // Umkehrung von (1 − cos πt) / 2
  for (const { s, start } of teile) {
    s.querySelector('.jahr-label').style.setProperty('--d', `${zeitBei(start).toFixed(3)}s`);
    for (const e of s.querySelectorAll('.eintrag')) {
      e.style.setProperty('--d', `${zeitBei(start + e.offsetTop + e.offsetHeight / 2 + VORLAUF).toFixed(3)}s`);
    }
  }
  el.classList.add('laeuft');
  if (ruhig()) { el.classList.add('fertig'); return; }
  const t0 = performance.now();
  for (const t of teile) t.linie.style.transform = 'scaleY(0)';
  const schritt = jetzt => {
    if (el._lauf !== lauf) return;
    if (el.classList.contains('fertig')) { for (const t of teile) t.linie.style.transform = ''; return; }
    const t = Math.min(1, (jetzt - t0) / 1000 / dauer);
    const y = gesamt * (1 - Math.cos(Math.PI * t)) / 2;
    for (const { start, hoehe, linie } of teile) {
      const anteil = Math.max(0, Math.min(1, (y - start) / Math.max(1, hoehe)));
      linie.style.transform = `scaleY(${anteil.toFixed(4)})`;
    }
    if (t < 1) requestAnimationFrame(schritt);
  };
  requestAnimationFrame(schritt);
}

let vorschauEl = null;
function vorschauZeigen(a, e) {
  if (!vorschauEl) { vorschauEl = h('div', { class: 'vorschau', 'aria-hidden': 'true' }); document.body.append(vorschauEl); }
  vorschauEl.style.backgroundImage = `url("${bildUrl(a, a.fotos[0], 400)}")`;
  vorschauBewegen(e);
  vorschauEl.classList.add('an');
}
function vorschauBewegen(e) {
  if (vorschauEl) vorschauEl.style.transform = `translate(${e.clientX + 28}px, ${e.clientY - 80}px)`;
}
function vorschauVerbergen() { if (vorschauEl) vorschauEl.classList.remove('an'); }

/* Kacheln: je Album (oder im Routen-Modus je Reise, Fotos aller Stopps in Routenfolge) */
function bogenEintraege() {
  if (app.modus === 'routen') {
    return app.reisen.map(r => ({
      nrText: '', istReise: true, titel: r.titel, datum: r.zeitraum,
      fotos: r.stopps.flatMap(st => (st.album ? st.album.fotos.map((f, k) => ({ album: st.album, f, k })) : [])),
    })).filter(e => e.fotos.length);
  }
  return ALBEN.map(a => ({ nr: a.nr, nrText: a.nrText, titel: a.titel, datum: `${a.mon} ${a.jahr}`, fotos: a.fotos.map((f, k) => ({ album: a, f, k })) }));
}

function bogenBauen(eintraege) {
  const el = h('div', { class: 'bogen' });
  if (!eintraege.length) { el.append(h('p', { class: 'leer', text: app.modus === 'routen' ? 'Noch keine Reise mit Fotos.' : 'Noch nichts veröffentlicht.' })); return el; }
  let i = 0;
  for (const e of eintraege) {
    const raster = h('div', { class: 'bogen-raster' });
    for (const { album: a, f, k } of e.fotos) {
      raster.append(h('a', { class: 'bogen-foto', href: `#/album/${a.nr}/${k + 1}`, 'aria-label': `Foto ${a.nrText}/${pad(k + 1, 3)}`, style: { animationDelay: `${Math.min(i++ * 0.025, 1.2)}s` } },
        h('span', { class: 'bild' }, h('img', { class: 'schimmert', src: bildUrl(a, f, 400), alt: '', loading: 'lazy', decoding: 'async', width: f.w, height: f.h, style: platzhalter(f) })),
        h('span', { class: 'fnr zahl', text: `${a.nrText}/${pad(k + 1, 3)}` })));
    }
    el.append(h('section', { class: 'bogen-album', 'data-nr': e.istReise ? null : e.nr, 'aria-label': e.titel },
      h('div', { class: 'bogen-kopf' },
        e.nrText ? h('span', { class: 'nr zahl', text: e.nrText }) : null,
        h('span', { class: 'titel', text: e.titel }),
        h('span', { class: 'datum', text: e.datum })),
      raster));
  }
  return el;
}

function details(alben, mitLaendern) {
  const jahre = alben.map(a => a.jahr);
  const min = Math.min(...jahre), max = Math.max(...jahre);
  const spanne = !jahre.length ? '' : (min === max ? `${min}` : `${min}–${max}`);
  const orte = new Set(alben.map(a => a.ortKey)).size;
  const teile = [anzahl(alben.length, 'Album', 'Alben')];
  if (mitLaendern) teile.push(anzahl(new Set(alben.map(a => a.ort.land || a.nr)).size, 'Land', 'Länder'));
  teile.push(anzahl(orte, 'Ort', 'Orte'));
  if (spanne) teile.push(spanne);
  return teile.join(' · ');
}

function detailsReisen(reisen) {
  const stopps = reisen.reduce((n, r) => n + r.stopps.length, 0);
  const geplant = reisen.filter(r => r.geplant).length;
  const teile = [anzahl(reisen.length, 'Reise', 'Reisen'), anzahl(stopps, 'Stopp', 'Stopps')];
  if (geplant) teile.push(`${geplant} geplant`);
  return teile.join(' · ');
}

function globusAnsichtBauen(alben, punkte) {
  const el = h('div', { class: 'globus-ansicht' });
  const mitOrt = alben.filter(a => a.hatOrt);
  app.globusInfo = h('div', { class: 'globus-info' });
  app.zurueckKnopf = h('button', { class: 'icon-knopf globus-zurueck', type: 'button', 'aria-label': 'Zur ganzen Weltkugel', icon: 'links', hidden: true, onclick: () => app.globus.zurWelt() });
  // feste Bausteine: Überschrift (Land, Region oder leer) und Kennzahlen
  const titelEl = h('h2');
  const zahlEl = h('p', { class: 'zahl' });
  app.globusInfo.append(zahlEl, titelEl);
  let titelJetzt = '';
  const infoSetzen = s => {
    const routen = app.modus === 'routen';
    const liste = s.alben || (routen ? app.reisen : app.mitOrt || mitOrt);
    const titel = (s.land ? s.land.name : s.region) || '';
    const text = routen ? detailsReisen(liste) : details(liste, !s.land);
    if (titel !== titelJetzt) {
      const dauer = titelWechseln(titelEl, titelJetzt, titel);
      titelJetzt = titel;
      textWechseln(zahlEl, text, dauer);
    } else if (zahlEl.textContent !== text) textWechseln(zahlEl, text, 400);
    app.zurueckKnopf.hidden = !s.gezoomt;
    letzteSicht = s;
    filterSetzen();
  };
  // Desktop: Zeitstrahl links zeigt die Alben des gewählten Sammelpunkts, sonst die im Kartenausschnitt sichtbaren
  let letzteSicht = { gezoomt: false };
  const filterSetzen = () => {
    if (!DESKTOP.matches) { zeitstrahlFiltern(null); return; }
    if (app.auswahl) zeitstrahlFiltern(app.auswahl.alben.map(a => a.nr));
    else zeitstrahlFiltern(letzteSicht.gezoomt ? letzteSicht.alben.map(a => a.nr) : null);
  };
  const auswaehlen = p => {
    app.auswahl = p;
    app.globus.hervorheben(p ? p.alben : null);
    filterSetzen();
  };
  app.globus = new Globus(punkte, mitOrt[0]?.ort, {
    album: a => { location.hash = a.istReise ? `#/reise/${a.nr}` : `#/album/${a.nr}`; },
    // Handy: Liste unten; Desktop: Auswahl filtert den Zeitstrahl links
    liste: p => { if (DESKTOP.matches) auswaehlen(p); else blattZeigen(p); },
    sicht: infoSetzen,
    blattOffen: () => !!app.blatt || !!app.auswahl,
    abwaehlen: () => { blattSchliessen(); if (app.auswahl) auswaehlen(null); },
    verdeckt: () => !!app.album || !!app.unterseite,
    leer: () => {
      if (app.auswahl) auswaehlen(null);
      else if (app.blatt) blattSchliessen();
      else app.globus.heraus();
    },
    hover: p => {
      const ziel = p || app.auswahl;
      app.globus.hervorheben(ziel ? ziel.alben : null);
      zeitstrahlHervorheben(p ? p.alben.map(a => a.nr) : [], true);
    },
  });
  infoSetzen({ gezoomt: false, land: null, alben: null });
  app.infoNeu = () => infoSetzen(app.globus.gezoomt ? letzteSicht : { gezoomt: false, land: null, alben: null });
  el.append(app.globus.el, app.globusInfo, app.zurueckKnopf);
  return el;
}

function blattZeigen(p) {
  blattSchliessen(true);
  const liste = h('div', { class: 'blatt-liste' });
  let jahr = null;
  for (const a of p.alben) {
    // Jahreszahl wie im Zeitstrahl nur beim obersten Album eines Jahres
    const neuesJahr = a.jahr !== jahr;
    jahr = a.jahr;
    liste.append(h('a', { class: 'eintrag', 'data-nr': a.nr, href: a.istReise ? `#/reise/${a.nr}` : `#/album/${a.nr}`, 'aria-label': a.istReise ? `${a.titel}, ${a.unter}` : `${a.titel}, ${a.monatLang} ${a.jahr}` },
      h('span', { class: 'jahrzahl zahl', text: neuesJahr && a.jahr ? String(a.jahr) : '' }),
      h('span', { class: 'punkt', 'aria-hidden': 'true' }),
      titelBlock(a),
      h('span', { class: 'monat', text: a.mon, 'aria-hidden': 'true' })));
  }
  app.blatt = h('section', { class: 'blatt', 'aria-label': `Alben in ${p.name}` },
    h('button', { class: 'blatt-zu', 'aria-label': 'Schließen', icon: 'zu', onclick: () => blattSchliessen() }),
    h('div', { class: 'blatt-kopf' }, h('h3', { text: p.name }), h('span', { class: 'zahl', text: p.alben[0] && p.alben[0].istReise ? anzahl(p.alben.length, 'Reise', 'Reisen') : anzahl(p.alben.length, 'Album', 'Alben') })),
    // höchstens fünf Alben sichtbar, der Rest per Scrollen
    h('div', { class: 'blatt-scroll' }, liste));
  // mobil am body: .ansicht ist transformiert, position: fixed bezöge sich sonst auf sie
  (DESKTOP.matches ? app.globusAnsicht : document.body).append(app.blatt);
  neuMarkieren();
  app.globus.hervorheben(p.alben);
  // den gewählten Punkt mittig in den freien Kartenbereich über der Liste rücken
  const blatt = app.blatt;
  if (!DESKTOP.matches) {
    blatt.feder = blattFeder(blatt, { scroller: () => blatt.querySelector('.blatt-scroll'), zu: v => { blatt.tempo = v; blattSchliessen(); } });
    blatt.feder.unten();
    blatt.feder.auf();
    staffeln(liste.children, { ab: 90 });
  }
  requestAnimationFrame(() => {
    if (app.blatt !== blatt) return;
    // sichtbare Höhe = die ersten fünf Einträge, auch wenn Titel zweizeilig sind
    const zeilen = liste.children;
    const sc = blatt.querySelector('.blatt-scroll');
    // fünf Zeilen plus unterer Innenabstand (Handy: Bereich unter dem Verlauf)
    if (zeilen.length > 5) sc.style.maxHeight = `${Math.round(zeilen[5].getBoundingClientRect().top - zeilen[0].getBoundingClientRect().top + parseFloat(getComputedStyle(sc).paddingBottom))}px`;
    else sc.style.maxHeight = 'none';
    verlaufPruefen();
    const g = app.globus.el.getBoundingClientRect();
    const info = app.globusInfo.getBoundingClientRect();
    const b = blatt.getBoundingClientRect();
    const oben = Math.max(0, info.bottom - 34 - g.top);
    // Liste unten über die ganze Breite (Handy): Bereich bis zur Oberkante der Liste; sonst bis zum unteren Rand
    const ganzeBreite = b.width > g.width * 0.8;
    // Oberkante ohne Einfahr-Animation messen (getBoundingClientRect enthielte die Verschiebung)
    const unten = ganzeBreite ? innerHeight - blatt.offsetHeight - g.top : g.height;
    app.globus.zeigen(p, oben, unten);
  });
}
// Wechsel zwischen Handy- und Desktop-Darstellung: Liste hängt woanders, also schließen
DESKTOP.addEventListener('change', () => { if (app.blatt) blattSchliessen(); });

function blattSchliessen(gleichNeu = false) {
  if (app.blatt) {
    const alt = app.blatt;
    app.blatt = null;
    if (alt.feder) { alt.style.pointerEvents = 'none'; alt.feder.raus(alt.tempo || 0, () => alt.remove()); }
    else {
      alt.classList.add('raus');
      setTimeout(() => alt.remove(), ruhig() ? 0 : 340);
    }
    // Karte wieder in ihre normale Lage
    if (!gleichNeu && app.globus) app.globus.mitteZurueck();
  }
  if (app.globus) app.globus.hervorheben(null);
}

/* Überschrift wechseln: das alte Wort blendet Buchstabe für Buchstabe von links nach rechts aus,
   das neue folgt direkt dahinter im selben Tempo. Gibt die Gesamtdauer in ms zurück. */
const TITEL_SCHRITT = 35, TITEL_ABSTAND = 140, TITEL_DAUER = 380, TITEL_EASE = 'cubic-bezier(.45, 0, .55, 1)';
/* Überschrift wechseln: das alte Wort blendet Buchstabe für Buchstabe von links nach rechts aus,
   das neue folgt direkt dahinter im selben Tempo. Der Titel besteht dauerhaft aus einzelnen Buchstaben,
   damit Laufweite und Abstände während und nach der Animation exakt gleich sind. Gibt die Dauer in ms zurück. */
function titelWechseln(el, alt, neu) {
  const animiert = !ruhig() && typeof el.animate === 'function';
  // altes Wort: Buchstaben samt ihrer Lage übernehmen
  const altText = el.querySelector('.titel-text');
  const altBs = altText ? [...altText.children] : [];
  const altLage = altBs.map(b => ({ c: b.textContent, x: b.offsetLeft, y: b.offsetTop }));
  const altGroesse = getComputedStyle(el).fontSize;
  if (el.getAnimations) for (const a of el.getAnimations({ subtree: true })) a.cancel();
  el.setAttribute('aria-label', neu);
  const text = h('span', { class: 'titel-text', 'aria-hidden': 'true' });
  const neuBs = [...neu].map(c => { const b = h('span', { text: c }); text.append(b); return b; });
  el.replaceChildren(text);
  if (neu) titelEinpassen(el);
  if (!animiert || (!alt && !neu)) return 0;
  let ende = 0;
  if (alt && altLage.length) {
    // altes Wort als Ebene genau an seiner bisherigen Stelle
    const ebene = h('span', { class: 'titel-ebene', 'aria-hidden': 'true' });
    el.append(ebene);
    altLage.forEach(({ c, x, y }, k) => {
      const b = h('span', { text: c, style: { left: `${x}px`, top: `${y}px`, fontSize: altGroesse } });
      ebene.append(b);
      b.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateX(-6px)' }],
        { duration: TITEL_DAUER, delay: k * TITEL_SCHRITT, easing: TITEL_EASE, fill: 'forwards' });
    });
    ende = altLage.length * TITEL_SCHRITT + TITEL_DAUER;
    setTimeout(() => ebene.remove(), ende + 20);
  }
  if (neuBs.length) {
    const start = alt ? TITEL_ABSTAND : 0;
    neuBs.forEach((b, k) => b.animate([{ opacity: 0, transform: 'translateX(6px)' }, { opacity: 1, transform: 'none' }],
      { duration: TITEL_DAUER, delay: start + k * TITEL_SCHRITT, easing: TITEL_EASE, fill: 'backwards' }));
    ende = Math.max(ende, start + neuBs.length * TITEL_SCHRITT + TITEL_DAUER);
  }
  return ende;
}

/* Kennzahlen weich austauschen */
function textWechseln(el, text, dauer) {
  if (ruhig() || typeof el.animate !== 'function' || !el.textContent) { el.textContent = text; return; }
  for (const a of el.getAnimations()) a.cancel();
  el.animate([{ opacity: 1 }, { opacity: 0 }, { opacity: 1 }], { duration: Math.max(400, dauer), easing: TITEL_EASE });
  setTimeout(() => { el.textContent = text; }, Math.max(400, dauer) / 2);
}

function titelEinpassen(el) {
  if (!el) return;
  el.style.fontSize = '';
  let groesse = parseFloat(getComputedStyle(el).fontSize) || 44;
  while (el.scrollWidth > el.clientWidth + 1 && groesse > 18) {
    groesse -= 2;
    el.style.fontSize = `${groesse}px`;
  }
}

function zeitstrahlFiltern(nummern) {
  const z = app.zeitstrahl;
  if (!z) return;
  if (nummern && !z.classList.contains('fertig')) z.classList.add('fertig');
  for (const s of z.querySelectorAll('.jahr')) {
    let sichtbar = 0;
    for (const e of s.querySelectorAll('.eintrag')) {
      const an = !nummern || nummern.includes(Number(e.dataset.nr));
      e.classList.toggle('aus', !an);
      if (an) sichtbar++;
    }
    s.classList.toggle('aus', !sichtbar);
  }
}

function zeitstrahlHervorheben(nummern, scrollen) {
  if (!app.zeitstrahl) return;
  let erstes = null;
  for (const e of app.zeitstrahl.querySelectorAll('.eintrag')) {
    const an = nummern.includes(Number(e.dataset.nr));
    e.classList.toggle('hervor', an);
    if (an && !erstes) erstes = e;
  }
  if (scrollen && erstes && DESKTOP.matches) {
    const r = erstes.getBoundingClientRect();
    if (r.top < 120 || r.bottom > innerHeight - 40) erstes.scrollIntoView({ block: 'center', behavior: ruhig() ? 'auto' : 'smooth' });
  }
}

app.hoverAlbum = a => {
  if (!app.globus) return;
  if (!a) { app.globus.hervorheben(null); return; }
  app.globus.hervorheben([a]);
  if (a.hatOrt || a.istReise) {
    const p = app.globus.punkte.orte.find(o => o.alben.includes(a));
    if (p) app.globus.drehenZu(p);
  }
};

/* ---------- Leiste unten und Schalter Alben/Routen ---------- */

function leisteSetzen(ansicht) {
  const k = DESKTOP.matches && ansicht === 'zeit' ? 'globus' : ansicht;
  for (const t of document.querySelectorAll('.leiste .tab')) {
    const an = t.dataset.k === k;
    t.classList.toggle('an', an);
    if (an) t.setAttribute('aria-current', 'page'); else t.removeAttribute('aria-current');
  }
  punktSetzen(k);
}

/* Der orange Punkt gehört zur Weltkugel: dort vervollständigt er das Symbol, sonst liegt er unter dem aktiven Tab
   und die Kugel ist nur ein offener Kreis. Das aktive Symbol hebt sich an. */
let leistePunkt = null;
function punktSetzen(k) {
  const tabs = [...document.querySelectorAll('.leiste .tab')], tab = tabs.find(t => t.dataset.k === k);
  if (!tab) return;
  const erst = !leistePunkt;
  if (erst) {
    const el = document.querySelector('.leiste-punkt');
    const lage = { x: 0, y: 0, s: 1 };
    const teil = art => feder(w => { lage[art] = w; el.style.transform = `translate(${lage.x.toFixed(2)}px, ${lage.y.toFixed(2)}px) scale(${lage.s.toFixed(3)})`; });
    leistePunkt = { x: teil('x'), y: teil('y'), s: teil('s'), hoch: new Map(tabs.map(t => [t, feder(y => { t.firstElementChild.style.transform = y ? `translateY(${y.toFixed(2)}px)` : ''; })])) };
    el.style.opacity = 1;
  }
  const kugel = k === 'globus', mitte = tab.offsetLeft + tab.offsetWidth / 2;
  // auf der Kugel sitzt der Punkt in ihrer Lücke oben rechts (17.66 | 6.34 im 24er-Symbol, um 4 px angehoben)
  const hin = (f, ziel, art) => { if (erst) f.setze(ziel); else if (f.ziel !== ziel) f.nach(ziel, art); };
  hin(leistePunkt.x, kugel ? mitte + 5.66 : mitte, { k: 190, z: 0.8, rest: 0.05 });
  hin(leistePunkt.y, kugel ? 58.34 : 87.5, { k: 260, z: 0.55, rest: 0.05 });
  hin(leistePunkt.s, kugel ? 0.57 : 0.9, { k: 260, z: 0.7, rest: 0.005 });
  for (const [t, f] of leistePunkt.hoch) hin(f, t === tab ? -4 : 0, { k: 420, z: 0.5, rest: 0.05 });
}

function modusKnopfBauen() {
  const knopf = h('span', { class: 'modus-knopf', 'aria-hidden': 'true' });
  const text = h('span', { class: 'modus-text' });
  const el = h('button', { class: 'modus', type: 'button', role: 'switch', 'aria-label': 'Routen anzeigen', onclick: () => modusSetzen(app.modus === 'routen' ? 'alben' : 'routen') }, knopf, text);
  el.setzen = m => {
    el.classList.toggle('routen', m === 'routen');
    el.setAttribute('aria-checked', String(m === 'routen'));
    knopf.innerHTML = ICON[m === 'routen' ? 'route' : 'foto'];
    text.textContent = m === 'routen' ? 'Routen' : 'Alben';
  };
  return el;
}

/* Inhalt umschalten: Alben (wie bisher) oder Reisen mit Routen – in Globus, Zeitstrahl und Kacheln */
/* ================================================================== */
/* Personenfilter: Tipp auf Logo und Schriftzug                        */
/* ================================================================== */

function personenListe() { return Array.isArray(DATEN.personen) ? DATEN.personen : []; }

/* Alben, Reisen und Globuspunkte aus den Daten bilden, nur die der gewählten Person (oder alle) */
function datenFiltern() {
  const id = app.person;
  const roh = id ? { ...DATEN, alben: (DATEN.alben || []).filter(a => a.von === id), reisen: (DATEN.reisen || []).filter(r => r.von === id) } : DATEN;
  ALBEN = datenVorbereiten(roh);
  app.mitOrt = ALBEN.filter(a => a.hatOrt);
  app.punkte = punkteBilden(ALBEN);
  app.reisen = reisenVorbereiten(roh, ALBEN);
  app.reisenNachNr = new Map(app.reisen.map(r => [r.nr, r]));
  app.reisePunkte = reisePunkteBilden(app.reisen);
}

function personenMenueEinrichten() {
  const marke = document.querySelector('.marke');
  const wort = marke.querySelector('.wortmarke');
  const standard = wort.innerHTML;
  app.markeSetzen = () => {
    // in den Einstellungen gibt es nichts zu filtern: Logo mit Schriftzug, Tipp führt zur Startseite
    const wahl = app.ansicht !== 'einst' && personenListe().length >= 2;
    marke.classList.toggle('waehlbar', wahl);
    if (wahl) { marke.setAttribute('aria-haspopup', 'listbox'); marke.setAttribute('aria-expanded', 'false'); }
    else { marke.removeAttribute('aria-haspopup'); marke.removeAttribute('aria-expanded'); }
    if (app.ansicht === 'einst') { wort.innerHTML = standard; marke.setAttribute('aria-label', 'Zur Startseite'); return; }
    const p = personenListe().find(x => x.id === app.person);
    if (p) wort.replaceChildren(h('span', { class: `person${p.name.length > 22 ? ' lang' : ''}`, text: p.name }));
    // mit Auswahl (mindestens zwei Personen) steht dort „Alle“, sonst der Schriftzug
    else if (personenListe().length >= 2) wort.replaceChildren(h('span', { class: 'person', text: 'Alle' }));
    else wort.innerHTML = standard;
    marke.setAttribute('aria-label', p ? `Fotos von ${p.name}, Person wählen` : 'Alle Fotos, Person wählen');
  };
  app.markeSetzen();
  // nur mit mindestens zwei Personen gibt es etwas zu wählen; sonst bleibt das Logo ein Link zur Startseite
  marke.addEventListener('click', e => {
    if (personenListe().length < 2 && app.ansicht !== 'einst') return;
    if (app.ansicht === 'einst') { e.preventDefault(); location.hash = '#/globus'; return; }
    e.preventDefault();
    if (app.personenMenue) personenMenueSchliessen(); else personenMenueZeigen(marke);
  });
}

function personenMenueZeigen(marke) {
  const eintrag = (id, name) => h('button', {
    class: `personen-eintrag${(app.person || null) === id ? ' an' : ''}`, type: 'button', role: 'option', 'aria-selected': String((app.person || null) === id),
    onclick: () => { personenMenueSchliessen(); personSetzen(id); },
  }, h('span', { class: 'name', text: name }), h('span', { class: 'haken', 'aria-hidden': 'true' }));
  const menue = h('div', { class: 'personen', role: 'listbox', 'aria-label': 'Fotos zeigen von' },
    eintrag(null, 'Alle'),
    ...personenListe().map(p => eintrag(p.id, p.name)));
  const schleier = h('div', { class: 'personen-schleier', onclick: personenMenueSchliessen });
  app.personenMenue = { menue, schleier, marke };
  marke.setAttribute('aria-expanded', 'true');
  const r = marke.getBoundingClientRect();
  menue.style.top = `${Math.round(r.bottom + 8)}px`;
  menue.style.left = `${Math.round(r.left)}px`;
  document.body.append(schleier, menue);
  staffeln(menue.children, { ab: 60, schritt: 45, weit: -10 });
  const an = menue.querySelector('.an');
  if (an) an.focus({ preventScroll: true });
}

function personenMenueSchliessen() {
  const m = app.personenMenue;
  if (!m) return;
  app.personenMenue = null;
  m.marke.setAttribute('aria-expanded', 'false');
  m.menue.classList.add('raus');
  m.schleier.remove();
  setTimeout(() => m.menue.remove(), ruhig() ? 0 : 200);
}
addEventListener('keydown', e => { if (e.key === 'Escape') personenMenueSchliessen(); });

function personSetzen(id) {
  if (id === (app.person || null)) return;
  app.person = id;
  if (id) speicher.schreib('person', String(id)); else speicher.weg('person');
  app.markeSetzen();
  datenFiltern();
  ansichtenNeu();
}

/* frische Daten übernehmen, ohne die Seite neu zu laden */
function datenSetzen(neu) {
  DATEN = neu;
  const gemerkt = Number(speicher.lies('person'));
  app.person = personenListe().some(p => p.id === gemerkt) ? gemerkt : null;
  app.markeSetzen();
  datenFiltern();
  ansichtenNeu();
  if (app.ansicht === 'einst') ansichtSetzen('einst');
}

function ansichtenNeu() {
  // alle Ansichten mit den gefilterten Daten neu
  blattSchliessen();
  app.auswahl = null;
  zeitstrahlFiltern(null);
  app.zeitAlben = zeitstrahlBauen(ALBEN);
  app.zeitRouten = zeitstrahlBauen(app.reisen);
  const z = app.modus === 'routen' ? app.zeitRouten : app.zeitAlben;
  app.zeitstrahl.replaceWith(z);
  app.zeitstrahl = z;
  if (z.offsetParent) zeitstrahlNeu(z);
  if (app.globus) {
    app.globus.punkteWechseln(app.modus === 'routen' ? app.reisePunkte : app.punkte);
    app.globus.routenSetzen(app.modus === 'routen' ? app.reisen : null);
    app.globus.zurWelt();
    app.infoNeu();
  }
  if (app.bogen) {
    const b = bogenBauen(bogenEintraege());
    app.bogen.replaceWith(b);
    app.bogen = b;
    if (b.offsetParent) requestAnimationFrame(() => b.classList.add('laeuft'));
  }
  requestAnimationFrame(verlaufPruefen);
  neuMarkieren();
}

function modusSetzen(m) {
  const neu = m !== app.modus;
  app.modus = m;
  speicher.schreib('modus', m);
  if (app.modusKnopf) app.modusKnopf.setzen(m);
  if (!neu || !app.globus) return;
  blattSchliessen();
  app.globus.mitteZurueck();
  app.auswahl = null;
  const z = m === 'routen' ? app.zeitRouten : app.zeitAlben;
  if (z !== app.zeitstrahl) {
    zeitstrahlFiltern(null);
    app.zeitstrahl.replaceWith(z);
    app.zeitstrahl = z;
    if (z.offsetParent) zeitstrahlNeu(z);
  }
  app.globus.punkteWechseln(m === 'routen' ? app.reisePunkte : app.punkte);
  app.globus.routenSetzen(m === 'routen' ? app.reisen : null);
  app.infoNeu();
  if (app.bogen) {
    const b = bogenBauen(bogenEintraege());
    app.bogen.replaceWith(b);
    app.bogen = b;
    if (b.offsetParent) requestAnimationFrame(() => b.classList.add('laeuft'));
  }
  requestAnimationFrame(verlaufPruefen);
  neuMarkieren();
}

function ansichtSetzen(neu) {
  if (DESKTOP.matches && neu === 'zeit') neu = 'globus';
  // die Ortsliste hängt mobil am body und gehört nur zur Weltkarte
  if (neu !== 'globus' && app.blatt) blattSchliessen();
  const alt = app.ansicht;
  app.ansicht = neu;
  leisteSetzen(neu);
  if ((neu === 'einst') !== (alt === 'einst')) { personenMenueSchliessen(); if (app.markeSetzen) app.markeSetzen(); }
  document.documentElement.classList.toggle('fest', neu === 'globus');
  document.documentElement.classList.toggle('in-einst', neu === 'einst');
  const vonOben = neu === 'globus' || neu !== alt;
  if (vonOben) window.scrollTo(0, 0);
  const reihenfolge = ['zeit', 'globus', 'bogen', 'einst'];
  const zeitWarAn = !!app.zeitstrahl && !!app.zeitstrahl.offsetParent;
  const kombi = DESKTOP.matches && neu === 'globus';
  app.ansichten.classList.toggle('kombi', kombi);
  for (const el of app.ansichten.children) {
    const k = el.dataset.ansicht;
    const an = kombi ? (k === 'zeit' || k === 'globus') : k === neu;
    const warAn = el.classList.contains('an');
    el.classList.toggle('an', an);
    if (an && !warAn && alt && !kombi) el.classList.toggle('von-links', reihenfolge.indexOf(neu) < reihenfolge.indexOf(alt));
  }
  if (neu === 'bogen' && !app.bogen) {
    app.bogen = bogenBauen(bogenEintraege());
    app.ansichten.querySelector('[data-ansicht="bogen"]').append(app.bogen);
  }
  // Einstellungen bei jedem Öffnen neu (Anmeldestand)
  if (neu === 'einst') app.ansichten.querySelector('[data-ansicht="einst"]').replaceChildren(einstellungenBauen());
  // Handy: die Ansichten scrollen in sich (am Desktop behält der Zeitstrahl seine Position)
  if (vonOben && !DESKTOP.matches) for (const el of app.ansichten.children) el.scrollTop = 0;
  requestAnimationFrame(() => {
    verlaufPruefen();
    // Zeitstrahl wieder sichtbar geworden: Linie und Einträge neu aufbauen
    if (app.zeitstrahl && app.zeitstrahl.offsetParent) (zeitWarAn ? zeitstrahlStarten : zeitstrahlNeu)(app.zeitstrahl);
    if (app.globus && app.globus.el.offsetParent) { app.globus.render(); app.globus.starten(); }
    if (app.bogen && app.bogen.offsetParent) app.bogen.classList.add('laeuft');
  });
  if (neu !== 'globus' && app.globus && app.globus.gezoomt) app.globus.zurWelt(true);
}

/* ================================================================== */
/* Einstellungen                                                       */
/* ================================================================== */

/* Verwaltung ansprechen (Anmelden, Abmelden): erst Sitzungsschlüssel holen, dann senden */
async function verwaltung(aktion, daten) {
  let s;
  try { s = await (await fetch('admin/api.php?aktion=status', { credentials: 'same-origin', cache: 'no-store' })).json(); } catch { throw new Error(netzText()); }
  if (!s || !s.eingerichtet) throw new Error('Die Verwaltung ist noch nicht eingerichtet.');
  const r = await fetch(`admin/api.php?aktion=${aktion}`, {
    method: 'POST', credentials: 'same-origin', cache: 'no-store',
    headers: { 'X-CSRF': s.csrf, 'Content-Type': 'application/json' }, body: JSON.stringify(daten || {}),
  });
  let j = null;
  try { j = await r.json(); } catch { /* leer */ }
  if (!r.ok || !j || !j.ok) throw new Error((j && j.fehler) || `Fehler ${r.status}`);
  return j;
}

function einstellungenBauen() {
  const gruppe = (titel, ...zeilen) => h('section', { class: 'einst-gruppe' }, h('h2', { text: titel }), ...zeilen);
  const zeile = (text, href) => h('a', { class: 'einst-zeile', href }, h('span', { text }), h('span', { class: 'pfeil', icon: 'pfeil' }));
  // Dunkles Design: noch ohne Funktion, der Schalter federt zurück
  const schalter = h('button', { class: 'einst-schalter', type: 'button', role: 'switch', 'aria-checked': 'false', 'aria-labelledby': 'einst-dunkel' });
  const z = ziehSchalter(schalter, { an: 'mond', aus: 'sonne', lies: () => false, umlegen() {} });
  schalter.addEventListener('click', () => {
    z.feder.nach(1, { k: 420, z: 0.72, rest: 0.004 });
    setTimeout(z.neu, 340);
  });
  const dunkel = h('div', { class: 'einst-zeile' }, h('span', { id: 'einst-dunkel', text: 'Dunkles Design' }), schalter);
  const info = gruppe('Info', zeile('Über die App', '#/einstellungen/ueber'), zeile('Impressum', '#/einstellungen/impressum'), zeile('Datenschutz', '#/einstellungen/datenschutz'));
  const el = h('div', { class: 'einst' }, h('h1', { text: 'Einstellungen' }));
  const anleitung = h('div', { class: 'einst-gruppe einst-anleitung' }, zeile('Anleitung', '#/einstellungen/anleitung'));
  app.einstEl = el;

  if (app.besitzer) {
    let ich = null;
    try { ich = JSON.parse(speicher.lies('ich') || 'null'); } catch { /* ohne Namen */ }
    const abmelden = h('button', { class: 'einst-abmelden', type: 'button', text: 'Abmelden', onclick: async () => {
      abmelden.disabled = true;
      if (window.Verwaltung) await window.Verwaltung.abschliessen();
      try { await verwaltung('abmelden'); } catch { /* Sitzung schon beendet */ }
      const ichWar = meinKonto();
      if (ichWar) kontenMerken(ichWar.id);
      // höchstens 2 s warten, damit Abmelden auch offline klappt
      await Promise.race([pushTrennen().catch(() => {}), new Promise(ok => setTimeout(ok, 2000))]);
      speicher.weg('besitzer');
      speicher.weg('ich');
      await pufferLeeren();
      location.reload();
    } });
    el.append(...[h('p', { class: 'einst-status', text: ich && ich.nick ? `Angemeldet als ${ich.nick}` : 'Angemeldet' }), anleitung,
      gruppe('Verwaltung', zeile('Alben', '#/einstellungen/alben'), zeile('Routen', '#/einstellungen/reisen'), zeile('Freigaben', '#/einstellungen/freigaben')),
      ich && ich.rolle === 'admin' ? gruppe('Admin', zeile('Konten und Einladungen', '#/einstellungen/konten'), zeile('E-Mail-Versand', '#/einstellungen/mail'), zeile('Protokoll', '#/einstellungen/protokoll')) : null,
      gruppe('Persönlich', zeile('Konto', '#/einstellungen/konto'),
        zeile('Benachrichtigungen', '#/einstellungen/benachrichtigungen')),
      info, gruppe('Darstellung', dunkel), abmelden].filter(Boolean)); // ohne Admin-Gruppe: kein „null“
    // installierte App, Mitteilungen noch nicht erlaubt: einmal anbieten (Apple verlangt einen Tipp)
    if (STANDALONE && !speicher.lies('pushHinweisWeg')) {
      pushStatus().then(st => {
        if (st.art !== 'bereit') return;
        const karte = h('div', { class: 'einst-karte' },
          h('p', { text: 'Mitteilungen bei neuen Alben und eine Zahl am App-Symbol?' }),
          h('div', { class: 'einst-karte-knoepfe' },
            h('button', { type: 'button', class: 'einst-anmelden', text: 'Aktivieren', onclick: async () => {
              try { await pushAktivieren(); karte.replaceChildren(h('p', { text: 'Mitteilungen sind aktiv.' })); setTimeout(() => karte.remove(), 1800); }
              catch (err) { karte.replaceChildren(h('p', { text: err.message })); }
            } }),
            h('button', { type: 'button', class: 'einst-vergessen', text: 'Später', onclick: () => { speicher.schreib('pushHinweisWeg', '1'); karte.remove(); } })));
        el.querySelector('.einst-status').after(karte);
      });
    }
    return el;
  }

  const email = h('input', { id: 'einst-mail', type: 'email', autocomplete: 'username', inputmode: 'email', autocapitalize: 'off', spellcheck: 'false' });
  const pw = h('input', { id: 'einst-pw', type: 'password', autocomplete: 'current-password' });
  const meldung = h('p', { class: 'einst-meldung', role: 'alert' });
  // Passwort vergessen: Link an die eingegebene Adresse
  const vergessenText = h('p', { class: 'einst-hinweis', role: 'status' });
  let vergessenLaeuft = false;
  const vergessen = async () => {
    if (vergessenLaeuft) return;
    meldung.textContent = '';
    if (!email.checkValidity() || !email.value) { meldung.textContent = 'Bitte zuerst die E-Mail-Adresse eingeben.'; email.focus(); return; }
    vergessenLaeuft = true;
    vergessenText.textContent = 'Wird gesendet …';
    try {
      await verwaltung('passwort_vergessen', { email: email.value });
      vergessenText.textContent = `Falls es ein Konto für ${email.value} gibt, ist ein Link unterwegs. Er gilt eine Stunde. Bitte auch im Spam-Ordner nachsehen.`;
    } catch (err) { vergessenText.textContent = ''; meldung.textContent = err.message; }
    vergessenLaeuft = false;
  };
  const los = h('button', { class: 'einst-anmelden', type: 'submit', text: 'Anmelden' });
  const form = h('form', { class: 'einst-form', onsubmit: async e => {
    e.preventDefault();
    if (los.dataset.ring) return;
    meldung.textContent = '';
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur(); // Tastatur weg, damit der Ring zu sehen ist
    try {
      // erst weiterleiten, wenn der Haken gezeichnet ist und kurz stand
      await mitRing(los, async () => {
        const r = await verwaltung('anmelden', { email: email.value, passwort: pw.value });
        speicher.schreib('besitzer', r.besitzer);
        if (r.ich) speicher.schreib('ich', JSON.stringify({ id: r.ich.id, nick: r.ich.nick, rolle: r.ich.rolle }));
      }, { bleibt: true });
      location.hash = '#/einstellungen';
      location.reload();
    } catch (err) {
      meldung.textContent = err.message;
      pw.select();
    }
  } },
    h('label', { for: 'einst-mail', text: 'E-Mail' }), email,
    h('label', { for: 'einst-pw', text: 'Passwort' }), mitAuge(pw),
    meldung, los,
    h('button', { class: 'einst-vergessen', type: 'button', text: 'Passwort vergessen?', onclick: vergessen }),
    vergessenText);
  el.append(anleitung, gruppe('Anmelden', form), info, gruppe('Darstellung', dunkel));
  return el;
}

/* Plus in der Leiste: abgemeldet zur Anmeldung, angemeldet Auswahl zum Erstellen */
function plusTippen() {
  if (app.aktion) { aktionSchliessen(); return; }
  leisteNachgeben();
  let ich = null;
  try { ich = JSON.parse(speicher.lies('ich') || 'null'); } catch { /* ohne */ }
  // der Admin liest nur: nichts anlegen
  if (app.besitzer && ich && ich.rolle === 'admin') { location.hash = '#/einstellungen'; return; }
  if (!app.besitzer) {
    if (location.hash !== '#/einstellungen') location.hash = '#/einstellungen';
    setTimeout(() => { const f = document.getElementById('einst-mail'); if (f) f.focus({ preventScroll: false }); }, 420);
    return;
  }
  aktionZeigen();
}

/* Die Leiste schwingt samt Mulde kurz nach unten */
let leisteFeder = null;
function leisteNachgeben(v = 300) {
  const el = document.querySelector('.leiste');
  leisteFeder = leisteFeder || feder(y => { el.style.translate = Math.abs(y) > 0.05 ? `0 ${y.toFixed(1)}px` : ''; });
  leisteFeder.nach(0, { k: 330, z: 0.3, v });
}

/* Auswahl „Erstellen“: das Blatt kommt von unten, nimmt den orangen Knopf in seiner Mulde mit nach oben (Kamera wird Kreuz)
   und setzt ihn beim Schließen wieder in der Leiste ab. Alles folgt einem einzigen Wert: wie weit das Blatt noch unten ist. */
function aktionZeigen() {
  if (app.aktion) return;
  const plus = document.querySelector('.leiste .plus');
  const r = plus.getBoundingClientRect(), gross = r.width / 52;
  const option = (icon, titel, unter, href) => h('a', { class: 'aktion-option', href },
    h('span', { class: 'aktion-icon', icon }), h('span', { class: 'aktion-text' }, h('span', { text: titel }), h('span', { class: 'unter', text: unter })), h('span', { class: 'pfeil', icon: 'pfeil' }));
  const grund = h('div', { class: 'aktion-grund', onclick: () => aktionSchliessen() });
  const blatt = h('div', { class: 'aktion-blatt' },
    h('div', { class: 'aktion-griff', 'aria-hidden': 'true' }),
    h('h2', { text: 'Erstellen' }),
    option('foto', 'Neues Album', 'Fotos hochladen, Ort und Datum', '#/einstellungen/album/neu'),
    option('route', 'Neue Route', 'Stopps planen oder nachtragen', '#/einstellungen/reise/neu'));
  const knopf = h('button', { class: 'aktion-knopf', type: 'button', 'aria-label': 'Schließen', onclick: () => aktionSchliessen() });
  knopf.append(plus.querySelector('svg').cloneNode(true));
  knopf.insertAdjacentHTML('beforeend', '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>');
  const el = h('div', { class: 'aktion', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Erstellen' }, grund, blatt, knopf);
  document.body.append(el);
  const w = blatt.offsetWidth, H = blatt.offsetHeight, mx = r.left + r.width / 2, x = mx - (innerWidth - w) / 2;
  blatt.insertAdjacentHTML('afterbegin', `<svg class="aktion-form" width="${w}" height="${H}" viewBox="0 0 ${w} ${H}" aria-hidden="true"><path d="M0 ${H + 160}V22A22 22 0 0 1 22 0H${x - 41}c7 0 9 3 11 7a31 31 0 0 0 60 0c2-4 4-7 11-7H${w - 22}A22 22 0 0 1 ${w} 22V${H + 160}Z"/></svg>`);
  knopf.style.left = `${mx - 26}px`;
  const [kamera, kreuz] = knopf.children;
  const unten = r.top + r.height / 2, oben = innerHeight - H - 1;
  const malen = y => {
    const kante = innerHeight - H + y - 1;
    // liegt die Leiste noch da, wartet der Knopf dort auf das Blatt; im Editor (ohne Leiste) geht er mit hinaus
    const ky = document.documentElement.classList.contains('ohne-leiste') ? kante : Math.min(unten, kante);
    const p = Math.max(0, Math.min(1, (unten - ky) / Math.max(1, unten - oben)));
    blatt.style.transform = `translateY(${y.toFixed(1)}px)`;
    knopf.style.transform = `translateY(${(ky - 26).toFixed(1)}px) scale(${gross + (1 - gross) * p})`;
    grund.style.opacity = Math.max(0, Math.min(1, 1 - y / H));
    kamera.style.opacity = Math.max(0, 1 - p * 2);
    kamera.style.transform = `rotate(${p * 90}deg) scale(${1 - p * 0.4})`;
    kreuz.style.opacity = Math.max(0, p * 2 - 1);
    kreuz.style.transform = `rotate(${(p - 1) * 90}deg) scale(${0.6 + p * 0.4})`;
  };
  el.feder = blattFeder(blatt, { malen, zu: aktionSchliessen, griffe: [blatt, knopf] });
  el.feder.unten();
  plus.style.visibility = 'hidden';
  app.aktion = el;
  setTimeout(() => { if (app.aktion === el) { el.feder.auf(); staffeln(blatt.querySelectorAll('h2, .aktion-option'), { ab: 130, schritt: 60 }); } }, ruhig() ? 0 : 90);
  knopf.focus({ preventScroll: true });
}
function aktionSchliessen(v = 0) {
  if (!app.aktion) return;
  const alt = app.aktion;
  app.aktion = null;
  alt.classList.add('raus');
  alt.feder.raus(Number(v) || 0, () => {
    alt.remove();
    document.querySelector('.leiste .plus').style.visibility = app.aktion ? 'hidden' : '';
  });
  setTimeout(() => { if (!app.aktion) leisteNachgeben(130); }, 190);
}
addEventListener('keydown', e => { if (e.key === 'Escape') aktionSchliessen(); });

/* ================================================================== */
/* Reise: Karte oben, darunter alle Fotos der Reise zum Durchwischen    */
/* ================================================================== */

let LANDGEO = null;
async function landGeo() {
  if (!LANDGEO) {
    // feine Küsten (wie beim Zoom auf dem Globus); die Datei ist meist schon im Zwischenspeicher
    LANDGEO = fetch('assets/geo/laender.json').then(r => r.json()).then(t => merge(t, t.objects.countries.geometries)).catch(() => null);
  }
  return LANDGEO;
}

function reiseKarte(r, box, waehlen) {
  const w = box.clientWidth || 340, hh = box.clientHeight || 240;
  const svg = svgEl('svg', { viewBox: `0 0 ${w} ${hh}`, 'aria-hidden': 'true' });
  const coords = r.stopps.map(st => [st.ort.lon, st.ort.lat]);
  const c = geoCentroid({ type: 'MultiPoint', coordinates: coords });
  const proj = geoOrthographic().rotate([-c[0], -c[1]]).clipAngle(90).precision(0.2);
  const rand = 34;
  if (coords.length > 1) proj.fitExtent([[rand, rand], [w - rand, hh - rand]], { type: 'MultiPoint', coordinates: coords });
  // nicht näher als etwa eine Stadt, nicht weiter als die ganze Kugel
  const maxS = w * 14, minS = Math.min(w, hh) * 0.45;
  if (coords.length < 2 || proj.scale() > maxS) proj.scale(coords.length < 2 ? w * 6 : maxS).translate([w / 2, hh / 2]);
  if (proj.scale() < minS) proj.scale(minS).translate([w / 2, hh / 2]);
  // Grundansicht = ganze Route; heranzoomen bis Faktor 12, nie weiter heraus als die Grundansicht
  const s0 = proj.scale(), t0 = proj.translate();
  let k = 1, dx = 0, dy = 0, geoLand = null;
  const pfad = geoPath(proj);
  const land = svgEl('path', { class: 'reise-land' });
  const kugel = svgEl('path', { class: 'reise-kugel', d: pfad({ type: 'Sphere' }) || '' });
  const route = svgEl('path', { class: `reise-route${r.geplant ? ' geplant' : ''}`, d: coords.length > 1 ? pfad({ type: 'LineString', coordinates: coords }) || '' : '' });
  svg.append(kugel, land, route);
  // die Route zeichnet sich beim Öffnen von Stopp zu Stopp
  const linie = () => { const teil = teilStrecke(coords, strich.x, GEO); return teil.length > 1 ? pfad({ type: 'LineString', coordinates: teil }) || '' : ''; };
  const strich = feder(() => route.setAttribute('d', linie()), 1);
  if (coords.length > 1 && !ruhig()) { strich.setze(0); setTimeout(() => strich.nach(1, { k: 16, z: 1, rest: 0.002 }), 260); }
  let gezogen = false;
  const marken = r.stopps.map((st, i) => {
    const g = svgEl('g', { class: `reise-marke${st.album ? ' voll' : ''}` });
    g.append(svgEl('circle', { class: 'treffer', r: '16' }), svgEl('circle', { class: 'kern', r: '5' }));
    g.addEventListener('click', () => { if (!gezogen) waehlen(i); });
    svg.append(g);
    return g;
  });
  function zeichnen() {
    // Verschiebung begrenzen: der Ausschnitt bleibt innerhalb der vergrößerten Grundansicht
    const mx = (k - 1) * w / 2, my = (k - 1) * hh / 2;
    dx = Math.max(-mx, Math.min(mx, dx)); dy = Math.max(-my, Math.min(my, dy));
    proj.scale(s0 * k).translate([w / 2 + (t0[0] - w / 2) * k + dx, hh / 2 + (t0[1] - hh / 2) * k + dy]);
    kugel.setAttribute('d', pfad({ type: 'Sphere' }) || '');
    route.setAttribute('d', linie());
    if (geoLand) land.setAttribute('d', pfad(geoLand) || '');
    r.stopps.forEach((st, i) => {
      const xy = proj([st.ort.lon, st.ort.lat]);
      marken[i].setAttribute('transform', `translate(${xy[0].toFixed(1)} ${xy[1].toFixed(1)})`);
    });
  }
  // Zoom um einen Bildschirmpunkt (px, py in viewBox-Koordinaten)
  function zoomen(neu, px, py) {
    neu = Math.max(1, Math.min(12, neu));
    // der Punkt unter Finger/Zeiger bleibt stehen
    const f = neu / k, [tx, ty] = proj.translate();
    dx = px - (px - tx) * f - w / 2 - (t0[0] - w / 2) * neu;
    dy = py - (py - ty) * f - hh / 2 - (t0[1] - hh / 2) * neu;
    k = neu;
    zeichnen();
  }
  zeichnen();
  box.replaceChildren(svg);
  landGeo().then(geo => { if (geo) { geoLand = geo; zeichnen(); } });

  // Bedienung: Rad/Trackpad, Zwei-Finger-Zoom, Ziehen (nur herangezoomt), Doppeltipp
  const punkt = e => { const b = svg.getBoundingClientRect(); return [(e.clientX - b.left) * w / b.width, (e.clientY - b.top) * hh / b.height]; };
  svg.addEventListener('wheel', e => { e.preventDefault(); const [px, py] = punkt(e); zoomen(k * Math.exp(-e.deltaY * 0.004), px, py); }, { passive: false });
  const zeiger = new Map();
  let start = null;
  svg.addEventListener('pointerdown', e => {
    zeiger.set(e.pointerId, punkt(e));
    if (zeiger.size === 1) { gezogen = false; start = { p: punkt(e), dx, dy }; }
    else if (zeiger.size === 2) {
      const [a, b] = [...zeiger.values()];
      start = { abst: Math.hypot(a[0] - b[0], a[1] - b[1]), k, mitte: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] };
      gezogen = true;
    }
  });
  svg.addEventListener('pointermove', e => {
    if (!zeiger.has(e.pointerId) || !start) return;
    zeiger.set(e.pointerId, punkt(e));
    if (zeiger.size >= 2 && start.abst) {
      const [a, b] = [...zeiger.values()];
      const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      zoomen(start.k * Math.hypot(a[0] - b[0], a[1] - b[1]) / start.abst, start.mitte[0], start.mitte[1]);
      dx += m[0] - start.mitte[0]; dy += m[1] - start.mitte[1]; start.mitte = m;
      zeichnen();
    } else if (zeiger.size === 1 && start.p && k > 1) {
      const p = punkt(e);
      if (!gezogen && Math.hypot(p[0] - start.p[0], p[1] - start.p[1]) < 6) return;
      gezogen = true;
      if (!svg.hasPointerCapture(e.pointerId)) svg.setPointerCapture(e.pointerId);
      dx = start.dx + p[0] - start.p[0]; dy = start.dy + p[1] - start.p[1];
      zeichnen();
    }
  });
  const ende = e => {
    zeiger.delete(e.pointerId);
    if (zeiger.size === 1) { const p = [...zeiger.values()][0]; start = { p, dx, dy }; }
    else if (!zeiger.size) start = null;
  };
  svg.addEventListener('pointerup', ende);
  svg.addEventListener('pointercancel', ende);
  svg.addEventListener('dblclick', e => { e.preventDefault(); const [px, py] = punkt(e); zoomen(k > 1.5 ? 1 : k * 2.5, px, py); });
  return marken;
}

const REISE_BILD = 232;
function reiseZeigen(nr) {
  const r = app.reisenNachNr && app.reisenNachNr.get(nr);
  if (!r) { location.replace('#/'); return; }
  if (app.reise && app.reise.nr === nr) return;
  reiseSchliessen(true);
  const ra = reiseAlbum(r);
  const karte = h('div', { class: 'reise-karte' });
  const streifen = h('div', { class: 'reise-streifen' });
  const gruppen = r.stopps.map((st, i) => {
    const kopf = h('div', { class: 'reise-stopp' },
      h('span', { class: 'markierung', 'aria-hidden': 'true' }),
      h('span', { class: 'name', text: st.ort.name }),
      st.datum ? h('span', { class: 'datum zahl', text: datumKurz(st.datum) }) : null);
    let inhalt;
    if (st.album) {
      const f = st.album.fotos[0];
      inhalt = h('a', {
        class: 'reise-foto', href: `#/reise/${nr}/${ra.stoppStart[i] + 1}`, 'aria-label': `${st.ort.name}: ${anzahl(st.album.fotos.length, 'Foto', 'Fotos')} ansehen`,
        style: { width: `${Math.round(REISE_BILD * f.w / f.h)}px` },
      }, h('img', { class: 'schimmert', src: bildUrl(st.album, f, 800), alt: '', loading: i < 4 ? 'eager' : 'lazy', decoding: 'async', style: platzhalter(f) }));
    } else {
      inhalt = h('div', { class: 'reise-text' },
        h('strong', { text: st.ort.name }),
        st.datum ? h('span', { class: 'zahl', text: zeitraumText(st.datum, st.datum) }) : null,
        st.notiz ? h('p', { text: st.notiz }) : null);
    }
    return h('section', { class: 'reise-gruppe', 'aria-label': st.ort.name }, kopf, inhalt);
  });
  streifen.append(...gruppen);
  const meta = [r.zeitraum, anzahl(r.stopps.length, 'Stopp', 'Stopps'), r.fotos ? anzahl(r.fotos, 'Foto', 'Fotos') : '', r.geplant ? 'geplant' : ''].filter(Boolean).join(' · ');
  const el = h('section', { class: 'reise', 'aria-label': r.titel },
    h('div', { class: 'reise-kopf' },
      h('button', { class: 'icon-knopf', type: 'button', 'aria-label': 'Zurück', icon: 'links', onclick: () => { location.hash = app.reiseZurueck || '#/'; } }),
      h('div', { class: 'reise-titel' }, h('h1', { text: r.titel }), h('p', { class: 'zahl', text: meta }))),
    r.text ? h('p', { class: 'reise-intro', text: r.text }) : null,
    karte, streifen);
  el.nr = nr;
  app.reise = el;
  document.body.append(el);
  document.documentElement.classList.add('reise-offen');

  // aktiver Stopp folgt dem Durchwischen: oranger Punkt in Karte und Streifen
  let marken = [], aktiv = -1;
  const setzen = i => {
    if (i === aktiv) return;
    aktiv = i;
    gruppen.forEach((g, k) => g.classList.toggle('an', k === i));
    marken.forEach((m, k) => m.classList.toggle('an', k === i));
    // aktive Marke nach vorn
    if (marken[i]) marken[i].parentNode.append(marken[i]);
  };
  // aktiv ist die am weitesten links liegende Kachel, die ganz zu sehen ist; ist keine ganz sichtbar,
  // die mit dem größten sichtbaren Anteil. Am Ende des Streifens: letzter Stopp.
  const pruefen = () => {
    const b = streifen.getBoundingClientRect();
    let i = -1, best = -1, bestBreite = -1;
    gruppen.forEach((g, k) => {
      const r = g.getBoundingClientRect();
      if (i < 0 && r.left >= b.left - 1 && r.right <= b.right + 1) i = k;
      const sicht = Math.min(r.right, b.right) - Math.max(r.left, b.left);
      if (sicht > bestBreite) { bestBreite = sicht; best = k; }
    });
    if (i < 0) i = Math.max(0, best);
    if (streifen.scrollLeft > 0 && streifen.scrollLeft + streifen.clientWidth >= streifen.scrollWidth - 4) i = gruppen.length - 1;
    setzen(i);
  };
  let geplantesBild = 0;
  streifen.addEventListener('scroll', () => { if (!geplantesBild) geplantesBild = requestAnimationFrame(() => { geplantesBild = 0; pruefen(); }); }, { passive: true });
  const hin = i => streifen.scrollTo({ left: gruppen[i].offsetLeft - streifen.offsetLeft - 20, behavior: ruhig() ? 'auto' : 'smooth' });
  requestAnimationFrame(() => {
    if (app.reise !== el) return;
    marken = reiseKarte(r, karte, hin);
    aktiv = -1;
    setzen(0);
  });
}

/* Alle Fotos einer Reise als ein Album: Stopps in Reihenfolge, jedes Foto kennt sein Quellalbum (Bildpfad).
   Ein Album, das mehreren Stopps zugeordnet ist, erscheint nur einmal. */
function reiseAlbum(r) {
  if (r.album) return r.album;
  const fotos = [], stoppStart = [], schon = new Map();
  for (const st of r.stopps) {
    if (!st.album) { stoppStart.push(-1); continue; }
    if (!schon.has(st.album)) { schon.set(st.album, fotos.length); for (const f of st.album.fotos) fotos.push({ ...f, quelle: st.album }); }
    stoppStart.push(schon.get(st.album));
  }
  r.album = {
    nr: r.nr, pfad: `reise/${r.nr}`, istReise: true, titel: r.titel, text: r.text, ort: null,
    mon: r.mon || '', monatLang: r.monatLang || '', jahr: r.jahr || '', nrText: pad(r.nr, 2), fotos, stoppStart,
    meta: [r.zeitraum, anzahl(r.stopps.length, 'Stopp', 'Stopps'), anzahl(fotos.length, 'Foto', 'Fotos')].filter(Boolean).join(' · '),
  };
  return r.album;
}

function reiseAlbumOeffnen(nr, fotoNr) {
  const r = app.reisenNachNr && app.reisenNachNr.get(nr);
  const a = r && reiseAlbum(r);
  if (!a || !a.fotos.length) { location.replace(`#/reise/${nr}`); return; }
  albumOeffnen(a, fotoNr);
}

function reiseSchliessen(sofort = false) {
  if (!app.reise) return;
  const alt = app.reise;
  app.reise = null;
  document.documentElement.classList.remove('reise-offen');
  if (sofort || ruhig()) { alt.remove(); return; }
  alt.classList.add('raus');
  setTimeout(() => alt.remove(), 260);
}

/* ================================================================== */
/* Teilen                                                              */
/* ================================================================== */

/* Adresse ohne Zusätze: ein Freigabeschlüssel in der eigenen Adresse wird nie unbemerkt mitgeteilt */
const seitenAdresse = () => location.origin + location.pathname;

/* Nummern der Alben, die jeder mit dem Link öffnen kann; null = nicht feststellbar */
let offeneAlben = null;
function oeffentlicheAlben() {
  if (!app.besitzer && !freigabeSchluessel()) return Promise.resolve(null); // sieht ohnehin nur Öffentliches
  offeneAlben = offeneAlben || fetch('data/site.json', { cache: 'no-cache' }).then(r => (r.ok ? r.json() : Promise.reject(new Error())))
    .then(d => new Set((d.alben || []).map(a => a.nr))).catch(() => { offeneAlben = null; return null; });
  return offeneAlben;
}

/* Teilen-Menü des Geräts (iOS, Android, Safari, Chrome …), sonst Link kopieren */
async function teilen(titel, url) {
  if (navigator.share) {
    try { await navigator.share({ title: titel, url }); return true; }
    catch (err) { if (err && err.name === 'AbortError') return false; }
  }
  try { await navigator.clipboard.writeText(url); hinweisZeigen('Link kopiert.'); return true; }
  catch { window.prompt('Link kopieren:', url); return false; }
}

let hinweisZeit = 0;
function hinweisZeigen(text, lang = false) {
  let el = document.querySelector('.kurzhinweis');
  if (!el) { el = h('div', { class: 'kurzhinweis', role: 'status' }); document.body.append(el); void el.offsetHeight; }
  el.textContent = text;
  el.classList.add('an');
  clearTimeout(hinweisZeit);
  hinweisZeit = setTimeout(() => el.classList.remove('an'), lang ? 6000 : 2200);
}

/* ================================================================== */
/* Album                                                               */
/* ================================================================== */

class AlbumAnsicht {
  constructor(album, index, vorschau = false) {
    this.a = album;
    this.vorschau = vorschau;
    this.i = Math.max(0, Math.min(album.fotos.length - 1, index));
    this.dunkel = speicher.lies('dunkel') === '1';
    this.drehung = 0;
    this.diaCache = new Map();
    this.wechsel = null;
    this.bauen();
    if (!vorschau) oeffentlicheAlben(); // vorab, damit das Teilen-Menü ohne Wartezeit aufgeht
    this.zeigen(0);
    this.tasten = e => {
      if (e.key === 'ArrowRight') this.gehe(1);
      else if (e.key === 'ArrowLeft') this.gehe(-1);
      else if (e.key === 'Escape') { if (this.infoEl && !this.infoEl.hidden) this.infoUm(false); else albumSchliessen(); }
    };
    document.addEventListener('keydown', this.tasten);
    this.automatikEinrichten();
    this.groesse = () => this.layout();
    addEventListener('resize', this.groesse);
  }

  bauen() {
    const a = this.a;
    const bruch = () => h('span', { class: 'bruch zahl', 'aria-label': `${a.monatLang} ${a.jahr}` }, h('span', { text: a.mon }), h('i'), h('span', { class: 'j', text: String(a.jahr) }));
    this.nrEl = h('span', { class: 'rolle' });
    this.nrEl2 = h('span', { class: 'rolle' });
    this.kontrast = h('span', { class: 'kontrast-icon', icon: 'kontrast' });
    this.drehFeder = feder(w => { this.kontrast.style.transform = `rotate(${w.toFixed(1)}deg)`; });
    this.spur = h('div', { class: 'spur' });
    this.lauf = feder(px => this.spurMalen(px));
    this.randL = h('span', { class: 'rand-links', 'aria-hidden': 'true' });
    this.randR = h('span', { class: 'rand-rechts', 'aria-hidden': 'true' });
    this.buehne = h('div', { class: 'buehne' }, this.spur, this.randL, this.randR,
      h('span', { class: 'tippzone links', 'aria-hidden': 'true' }), h('span', { class: 'tippzone rechts', 'aria-hidden': 'true' }),
      h('button', { class: 'unsichtbar', text: 'Vorheriges Foto', onclick: () => this.gehe(-1) }),
      h('button', { class: 'unsichtbar', text: 'Nächstes Foto', onclick: () => this.gehe(1) }));
    this.striche = h('div', { class: 'striche', role: 'group', 'aria-label': `${a.fotos.length} Fotos` },
      ...a.fotos.map((f, k) => h('button', { class: 'strich', type: 'button', 'aria-label': `Foto ${k + 1} von ${a.fotos.length}`, onclick: () => this.springeZu(k) }, h('i'))));
    this.strichListe = [...this.striche.children];
    this.exifMobil = h('dl', { class: 'exif zahl' });
    this.exifDesk = h('dl', { class: 'exif zahl' });
    this.titelMobil = h('span', { class: 'album-titel', text: a.titel });
    this.titelDesk = h('h1', { text: a.titel });
    const ortName = ortAnders(a);
    this.infoEl = h('section', { class: 'info-blatt', hidden: true, 'aria-label': 'Albuminformationen' },
      h('button', { class: 'blatt-zu', 'aria-label': 'Schließen', icon: 'zu', onclick: () => this.infoUm(false) }),
      h('h2', { text: a.titel }),
      h('p', { class: 'meta zahl', text: a.meta || `${ortName ? `${ortName} · ` : ''}${a.monatLang} ${a.jahr} · Album ${a.nrText} · ${anzahl(a.fotos.length, 'Foto', 'Fotos')}` }),
      a.text ? h('p', { class: 'kurztext', text: a.text }) : h('div', { style: { height: '14px' } }),
      this.exifMobil);

    this.el = h('div', { class: `album${this.dunkel ? ' dunkel' : ''}`, role: 'dialog', 'aria-modal': 'true', 'aria-label': `Album ${a.titel}` },
      h('div', { class: 'album-oben' },
        h('a', { class: 'album-zurueck-oben', href: '#/', onclick: e => { e.preventDefault(); albumSchliessen(); } }, h('span', { icon: 'links' }), h('span', { text: 'Übersicht' })),
        h('div', { class: 'rechts' },
          h('button', { class: 'icon-knopf info-knopf', 'aria-label': 'Albuminformationen', icon: 'info', onclick: e => { linieZeichnen(e.currentTarget); this.infoUm(true); } }),
          h('button', { class: 'icon-knopf', 'aria-label': 'Hell oder dunkel', onclick: () => this.kontrastUm() }, this.kontrast),
          this.vorschau ? null : h('button', { class: 'icon-knopf teilen-knopf', 'aria-label': 'Foto teilen', icon: 'teilen', onclick: () => this.teilen() }))),
      h('div', { class: 'album-mitte' },
        h('div', { class: 'buehne-spalte' }, this.buehne, this.striche),
        h('aside', { class: 'album-seite' },
          bruch(), this.titelDesk,
          ortName ? h('p', { class: 'album-ort-desk', text: ortName }) : null,
          h('span', { class: 'album-nr zahl' }, `${a.nrText}/`, this.nrEl2),
          a.text ? h('p', { class: 'kurztext', text: a.text }) : null,
          this.exifDesk,
          h('p', { class: 'tasten', text: '← → blättern · Esc schließen' }))),
      h('div', { class: 'album-fuss' },
        h('a', { class: 'icon-knopf zurueck-pfeil', href: '#/', 'aria-label': 'Zurück zur Übersicht', icon: 'links', onclick: e => { e.preventDefault(); albumSchliessen(); } }),
        bruch(), h('span', { class: 'album-titelblock' }, this.titelMobil, ortName ? h('span', { class: 'album-ort', text: ortName }) : null),
        h('span', { class: 'album-nr zahl' }, `${a.nrText}/`, this.nrEl)),
      this.infoEl);
    this.el.querySelector('.album-zurueck-oben span').innerHTML = ICON.links;
    this.wischenEinrichten();
  }


  kontrastUm() {
    this.dunkel = !this.dunkel;
    this.drehung += 180;
    this.drehFeder.nach(this.drehung, { k: 150, z: 0.36 }); // Halbkreis dreht über und pendelt aus
    this.el.classList.toggle('dunkel', this.dunkel);
    statusFarbe(this.dunkel);
    speicher.schreib('dunkel', this.dunkel ? '1' : '0');
  }

  infoUm(an, v = 0) {
    const el = this.infoEl;
    if (an) {
      this.infoBlatt = this.infoBlatt || blattFeder(el, { zu: tempo => this.infoUm(false, tempo) });
      el.hidden = false;
      this.infoBlatt.unten();
      this.infoBlatt.auf();
      staffeln([...el.children].filter(k => !k.classList.contains('blatt-zu') && k.tagName !== 'DL').concat([...this.exifMobil.children]), { ab: 90 });
    } else if (this.infoBlatt && !el.hidden) this.infoBlatt.raus(v, () => { el.hidden = true; });
  }

  /* Link auf das gezeigte Foto, immer über sein eigenes Album (in Routen ändert sich die Zählung) */
  async teilen() {
    const foto = this.a.fotos[this.i];
    const album = foto.quelle || this.a;
    const nr = album.fotos.findIndex(f => f === foto || (foto.quelle && f.nr === foto.nr)) + 1 || 1;
    const ziel = `#/album/${album.nr}/${nr}`;
    const offen = await oeffentlicheAlben();
    let suche = '';
    if (offen && !offen.has(album.nr)) {
      // Album „Mit Link“: Gäste geben ihren eigenen Freigabelink weiter, Angemeldete wählen ihn unter „Freigaben“
      const f = app.besitzer ? null : freigabeSchluessel();
      if (!f) { hinweisZeigen('Das Album ist nicht online. Zum Teilen auf „Online“ stellen oder einen Link unter „Freigaben“ nutzen.', true); return; }
      suche = `?f=${f}`;
    }
    if (await teilen(album.titel, `${seitenAdresse()}${suche}${ziel}`)) zumHaken(this.el.querySelector('.teilen-knopf'));
  }

  massFuer(foto) {
    const b = this.buehne.getBoundingClientRect();
    const seite = DESKTOP.matches ? 40 : 20;
    const bw = Math.max(50, b.width - 2 * seite), bh = Math.max(50, b.height - (DESKTOP.matches ? 0 : 4));
    const f = Math.min(bw / foto.w, bh / foto.h);
    return { w: Math.round(foto.w * f), h: Math.round(foto.h * f), bw: b.width };
  }

  dia(index) {
    if (this.diaCache.has(index)) return this.diaCache.get(index);
    const foto = this.a.fotos[index];
    const img = h('img', { src: bildUrl(this.a, foto, 1600), srcset: srcset(this.a, foto), sizes: DESKTOP.matches ? '60vw' : '100vw', class: 'schimmert', alt: `${this.a.titel}, Foto ${pad(index + 1, 3)}`, draggable: 'false', decoding: 'async', style: platzhalter(foto) });
    const rahmen = h('span', { class: 'rahmen' }, img);
    const d = h('div', { class: 'dia' }, rahmen);
    d.img = img; d.rahmen = rahmen; d.foto = foto;
    this.diaCache.set(index, d);
    return d;
  }

  breite() { return this.buehne.clientWidth || innerWidth; }

  /* Position der Spur in Pixeln setzen (ohne Animation) */
  spurAuf(px) { this.lauf.setze(px); }

  spurMalen(px) {
    const b = this.breite();
    if (px) this.zoomFertig();
    this.spur.style.transform = px ? `translateX(${px.toFixed(1)}px)` : '';
    if (ruhig()) return;
    // Bildinhalt bewegt sich langsamer als sein Rahmen; in Ruhe zeigt der Rahmen immer das ganze Foto
    for (const d of this.spur.children) {
      const weg = Math.max(-1, Math.min(1, d.off + px / b));
      if (this.zoom && this.zoom.img === d.img) continue;
      d.img.style.transform = Math.abs(weg) < 0.002 ? '' : `translateX(${(-weg * 9).toFixed(2)}%) scale(${(1 + Math.abs(weg) * 0.18).toFixed(4)})`;
    }
    this.stricheMalen(this.i - px / b, px !== 0);
  }

  /* der breite Strich wandert mit dem Finger zum Nachbarn */
  stricheMalen(ort, unterwegs) {
    const l = this.strichListe;
    if (!l) return;
    this.striche.classList.toggle('folgt', unterwegs);
    for (const k of this.strichAlt || []) if (l[k]) l[k].style.flexBasis = l[k].firstChild.style.cssText = '';
    this.strichAlt = null;
    if (!unterwegs) return;
    const [schmal, breit] = DESKTOP.matches ? [16, 32] : [14, 28];
    this.strichAlt = [Math.floor(ort) - 1, Math.floor(ort), Math.floor(ort) + 1, Math.floor(ort) + 2];
    for (const k of this.strichAlt) {
      if (!l[k]) continue;
      const nah = Math.max(0, 1 - Math.abs(k - ort));
      l[k].style.flexBasis = `${(schmal + (breit - schmal) * nah).toFixed(1)}px`;
      l[k].firstChild.style.cssText = `height:${(1 + nah).toFixed(2)}px;background:var(--${nah > 0.5 ? 'fg' : 'strich'})`;
    }
  }

  zeigen(richtung, startPx = 0) {
    const n = this.a.fotos.length;
    const dias = [];
    for (const off of [-1, 0, 1]) {
      const j = this.i + off;
      if (j < 0 || j >= n) continue;
      const d = this.dia(j);
      d.off = off;
      d.style.transform = `translateX(${off * 100}%)`;
      dias.push(d);
    }
    // Zwischenspeicher klein halten
    for (const k of this.diaCache.keys()) if (Math.abs(k - this.i) > 3) this.diaCache.delete(k);
    this.spur.replaceChildren(...dias);
    this.aktuell = dias.find(d => d.foto === this.a.fotos[this.i]);
    this.layout();
    const nrText = pad(this.i + 1, 3);
    for (const el of [this.nrEl, this.nrEl2]) {
      el.replaceChildren(h('span', { class: richtung > 0 ? 'auf' : richtung < 0 ? 'ab' : '', text: nrText }));
    }
    this.strichListe.forEach((b, k) => { b.classList.toggle('an', k === this.i); if (k === this.i) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
    this.spurAuf(startPx);
    this.exifFuellen();
    if (!this.vorschau) history.replaceState(null, '', `#/${this.a.pfad || `album/${this.a.nr}`}/${this.i + 1}`);
    for (const j of [this.i + 2, this.i - 2]) if (j >= 0 && j < n) { const im = new Image(); im.src = bildUrl(this.a, this.a.fotos[j], 1600); }
  }

  layout() {
    for (const d of this.spur.children) {
      const m = this.massFuer(d.foto);
      d.rahmen.style.width = d.img.style.width = `${m.w}px`;
      d.rahmen.style.height = d.img.style.height = `${m.h}px`;
    }
    const m = this.massFuer(this.a.fotos[this.i]);
    for (const r of [this.randL, this.randR]) r.style.height = `${m.h}px`;
    this.striche.style.maxWidth = `${Math.max(m.w, 160)}px`;
    this.randL.style.opacity = this.i > 0 ? 1 : 0;
    this.randR.style.opacity = this.i < this.a.fotos.length - 1 ? 1 : 0;
  }

  exifFuellen() {
    const e = this.a.fotos[this.i].exif || {};
    const von = (this.a.fotos[this.i].quelle || this.a).von;
    const person = personenListe().find(p => p.id === von);
    const zeilen = [
      ['Hochgeladen von', person ? person.name : ''],
      ['Kamera', e.kamera],
      ['Objektiv', [e.objektiv, e.brennweite].filter(Boolean).join(' · ')],
      ['Belichtung', [e.blende, e.belichtung, e.iso ? `ISO ${e.iso}` : ''].filter(Boolean).join(' · ')],
    ].filter(z => z[1]);
    for (const dl of [this.exifMobil, this.exifDesk]) dl.replaceChildren(...zeilen.flatMap(([k, v]) => [h('dt', { text: k }), h('dd', { text: v })]));
  }

  /* Läuft noch ein Wechsel? Dann sofort abschließen und die aktuelle Position übernehmen.
     So kann ohne Warten weiter gewischt oder getippt werden. */
  abschliessen() {
    if (!this.wechsel) return null;
    const { j, r } = this.wechsel;
    this.wechsel = null;
    const x = this.lauf.halt();
    this.i = j;
    const neu = x + r * this.breite();
    this.zeigen(r, neu);
    return neu;
  }

  /* Wechsel zum Nachbarfoto, ausgehend von der aktuellen Lage und dem Tempo des Fingers */
  wechseln(r, v = 0) {
    const j = this.i + r;
    this.wechsel = { j, r };
    this.lauf.nach(-r * this.breite(), { k: 460, z: 1, v, rest: 1, fertig: () => {
      this.wechsel = null;
      this.i = j;
      this.zeigen(r, 0);
    } });
  }

  gehe(r) {
    const basis = this.abschliessen();
    const j = this.i + r;
    if (j < 0 || j >= this.a.fotos.length) {
      if (basis) this.lauf.nach(0, { k: 460, z: 1 });
      else this.federn(r);
      return;
    }
    if (basis !== null) this.spurAuf(basis);
    this.wechseln(r);
  }

  /* am ersten oder letzten Foto: kurz nachgeben */
  federn(r) { this.lauf.nach(0, { k: 260, z: 0.55, v: -r * 1300 }); }

  /* Zwei-Finger-Zoom wie bei Instagram: zoomt und verschiebt, solange mindestens ein Finger liegt.
     Erst wenn alle Finger losgelassen sind, springt das Bild zurück. */
  zoomStart(zeiger) {
    const img = this.aktuell && this.aktuell.img;
    if (!img) return;
    this.zoomFertig();
    const [a, b] = [...zeiger.values()];
    const r = img.getBoundingClientRect();
    const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    img.style.transition = 'none';
    img.style.transformOrigin = `${m.x - r.left}px ${m.y - r.top}px`;
    this.zoom = { img, s: 1, tx: 0, ty: 0 };
    this.zoomBasis(zeiger);
    this.aktuell.classList.add('im-zoom'); // nur dieses Foto bleibt sichtbar, die Nachbarn lägen sonst darüber
    this.el.classList.add('zoomt');
    this.zoomBildLaden(this.aktuell);
  }

  /* beim ersten Zoom die hochaufgelöste Stufe laden und unbemerkt austauschen, sobald sie bereitliegt */
  zoomBildLaden(dia) {
    const url = dia && zoomUrl(this.a, dia.foto);
    if (!url || dia.hoch) return;
    dia.hoch = true;
    const gross = new Image();
    gross.decoding = 'async';
    gross.onload = () => {
      const fertig = () => { dia.img.removeAttribute('srcset'); dia.img.src = url; };
      if (gross.decode) gross.decode().then(fertig, fertig); else fertig();
    };
    gross.onerror = () => { dia.hoch = false; };
    gross.src = url;
  }

  zoomBasis(zeiger) {
    const z = this.zoom;
    const pts = [...zeiger.values()];
    const m = pts.length > 1 ? { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 } : pts[0];
    z.basis = { s: z.s, tx: z.tx, ty: z.ty, m, d: pts.length > 1 ? Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || 1 : null };
  }

  zoomBewegen(zeiger) {
    const z = this.zoom, b = z.basis;
    const pts = [...zeiger.values()];
    if (!pts.length) return;
    let m = pts[0];
    if (pts.length > 1 && b.d) {
      m = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
      const f = b.s * Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) / b.d;
      z.s = f < 1 ? 1 - (1 - f) * 0.35 : Math.min(f, 5);
    }
    z.tx = b.tx + m.x - b.m.x;
    z.ty = b.ty + m.y - b.m.y;
    z.img.style.transform = `translate(${z.tx}px, ${z.ty}px) scale(${z.s})`;
  }

  zoomEnde() {
    const z = this.zoom;
    this.zoom = null;
    if (!z) return;
    z.img.style.transition = 'transform .32s cubic-bezier(.2,.8,.2,1)';
    z.img.style.transform = '';
    this.zoomZurueck = { img: z.img, uhr: setTimeout(() => this.zoomFertig(), 330) };
  }

  /* Rückweg beendet oder von der nächsten Geste abgelöst: Nachbarfotos wieder zeigen */
  zoomFertig() {
    const z = this.zoomZurueck;
    if (!z) return;
    this.zoomZurueck = null;
    clearTimeout(z.uhr);
    z.img.style.transition = z.img.style.transformOrigin = '';
    this.el.classList.remove('zoomt');
    z.img.closest('.dia').classList.remove('im-zoom');
  }

  wischenEinrichten() {
    let s = null;
    const b = this.buehne;
    const zeiger = new Map();
    b.addEventListener('pointerdown', e => {
      if (e.button > 0) return;
      zeiger.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.zoom) { this.zoomBasis(zeiger); return; }
      if (zeiger.size === 2) {
        // zweiter Finger: Wischen abbrechen, Zoom beginnen
        if (s && (s.zieht || s.unterbrochen)) this.spurAuf(0);
        s = null;
        this.zoomStart(zeiger);
        return;
      }
      if (zeiger.size > 2 || this.zoom) return;
      // laufenden Wechsel sofort übernehmen: das Bild bleibt unter dem Finger
      const basis = this.abschliessen();
      s = { x: e.clientX, y: e.clientY, id: e.pointerId, zieht: false, t: performance.now(), m: tempoMesser(), basis: basis || 0, unterbrochen: basis !== null };
      if (basis !== null) this.spurAuf(basis);
    });
    b.addEventListener('pointermove', e => {
      if (zeiger.has(e.pointerId)) zeiger.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.zoom) { this.zoomBewegen(zeiger); return; }
      if (!s || e.pointerId !== s.id) return;
      const dx = e.clientX - s.x, dy = e.clientY - s.y;
      if (s.runter) { this.runterZiehen(dy); return; }
      if (!s.zieht) {
        // von oben nach unten ziehen: Album schließen
        if (!s.unterbrochen && dy > 10 && dy > Math.abs(dx) * 1.3) {
          s.runter = true;
          try { b.setPointerCapture(e.pointerId); } catch { /* egal */ }
          this.runterZiehen(dy);
          return;
        }
        if (!s.unterbrochen && (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(dy))) return;
        if (s.unterbrochen && Math.abs(dx) < 2) return;
        s.zieht = true;
        try { b.setPointerCapture(e.pointerId); } catch { /* egal */ }
      }
      const x = s.basis + dx;
      s.m.neu(e.clientX);
      const amRand = (x > 0 && this.i === 0) || (x < 0 && this.i === this.a.fotos.length - 1);
      this.spurAuf(amRand ? gummi(x, this.breite() * 0.45) : x);
    });
    const ende = e => {
      zeiger.delete(e.pointerId);
      if (this.zoom) { if (zeiger.size) this.zoomBasis(zeiger); else this.zoomEnde(); return; }
      if (!s || e.pointerId !== s.id) return;
      const dx = e.clientX - s.x;
      const war = s;
      s = null;
      const x = war.basis + dx;
      if (war.runter) {
        const dy = e.clientY - war.y;
        const tempo = dy / Math.max(1, performance.now() - war.t);
        this.runterLoslassen(e.type === 'pointerup' && (dy > Math.min(160, innerHeight * 0.2) || (tempo > 0.5 && dy > 40)));
        return;
      }
      if (!war.zieht) {
        if (e.type === 'pointerup' && performance.now() - war.t < 500) {
          const r = b.getBoundingClientRect();
          this.gehe(e.clientX < r.left + r.width / 2 ? -1 : 1);
        }
        else if (war.unterbrochen) this.lauf.nach(0, { k: 460, z: 1 });
        return;
      }
      const breite = this.breite();
      const tempo = war.m.wert() / 1000;
      const r = (Math.abs(tempo) > 0.35 ? -Math.sign(tempo) : -Math.sign(x)) || 1;
      const j = this.i + r;
      const weit = Math.abs(x) > breite * 0.15 || Math.abs(tempo) > 0.35;
      if (weit && j >= 0 && j < this.a.fotos.length && Math.sign(x) !== r) {
        this.wechseln(r, Math.max(-3500, Math.min(3500, tempo * 1000)));
      } else this.lauf.nach(0, { k: 300, z: 0.7, v: Math.max(-900, Math.min(900, tempo * 1000)) });
    };
    b.addEventListener('pointerup', ende);
    b.addEventListener('pointercancel', ende);
  }

  /* Album folgt dem Finger nach unten, die Übersicht scheint durch */
  runterZiehen(dy) {
    const y = Math.max(0, dy);
    // darunter liegt die helle Übersicht: Seitenhintergrund nicht dunkel lassen
    document.documentElement.style.backgroundColor = '';
    document.body.style.backgroundColor = '';
    this.el.style.transition = 'none';
    this.el.style.transform = `translateY(${y}px)`;
    this.el.style.opacity = String(Math.max(0.35, 1 - y / (innerHeight * 1.2)));
  }

  runterLoslassen(schliessen) {
    if (schliessen) {
      this.weggewischt = true;
      this.el.style.transition = ruhig() ? 'none' : 'transform 240ms cubic-bezier(.4,0,1,1), opacity 240ms ease';
      this.el.style.transform = `translateY(${innerHeight}px)`;
      this.el.style.opacity = '0';
      setTimeout(() => { if (app.album === this) albumSchliessen(); }, ruhig() ? 0 : 230);
    } else {
      statusFarbe(this.dunkel);
      this.el.style.transition = 'transform 380ms cubic-bezier(.3,1.4,.5,1), opacity 300ms ease';
      this.el.style.transform = 'translateY(0)';
      this.el.style.opacity = '';
    }
  }

  springeZu(k) {
    this.abschliessen();
    if (k === this.i) return;
    const r = Math.sign(k - this.i);
    this.i = k;
    this.zeigen(r);
  }

  geheZuPosition(pos) {
    const j = Math.max(0, Math.min(this.a.fotos.length - 1, pos - 1));
    if (j !== this.i) { this.abschliessen(); this.i = j; this.zeigen(0); }
  }

  /* Nach 10 s ohne Interaktion automatisch weiterblättern, dann alle 5 s, bis zum letzten Bild */
  automatikEinrichten() {
    const neuStarten = () => {
      clearTimeout(this.autoWarten);
      clearInterval(this.autoTakt);
      this.autoTakt = null;
      if (this.i >= this.a.fotos.length - 1) return;
      this.autoWarten = setTimeout(() => {
        this.autoSchritt();
        this.autoTakt = setInterval(() => this.autoSchritt(), 5000);
      }, 10000);
    };
    this.autoNeu = neuStarten;
    for (const t of ['pointerdown', 'pointermove', 'wheel', 'touchstart']) this.el.addEventListener(t, neuStarten, { passive: true });
    document.addEventListener('keydown', neuStarten);
    neuStarten();
  }

  autoSchritt() {
    if (document.hidden || this.zoom || this.wechsel || (this.infoEl && !this.infoEl.hidden)) return;
    if (this.i >= this.a.fotos.length - 1) { clearInterval(this.autoTakt); this.autoTakt = null; return; }
    this.gehe(1);
  }

  entfernen() {
    this.lauf.halt();
    this.drehFeder.halt();
    clearTimeout(this.autoWarten);
    clearInterval(this.autoTakt);
    document.removeEventListener('keydown', this.autoNeu);
    document.removeEventListener('keydown', this.tasten);
    removeEventListener('resize', this.groesse);
    this.el.remove();
  }
}

/* ================================================================== */
/* Ungesehene Alben, Zahl am App-Symbol, Mitteilungen (Web-Push)        */
/* ================================================================== */

const IST_IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const STANDALONE = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

function meinKonto() { try { return JSON.parse(speicher.lies('ich') || 'null'); } catch { return null; } }

async function tokenApi(aktion, daten) {
  const r = await fetch(`admin/api.php?aktion=${aktion}`, { method: 'POST', credentials: 'same-origin', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ besitzer: speicher.lies('besitzer'), ...daten }) });
  const j = await r.json().catch(() => null);
  if (!r.ok || !j || !j.ok) throw new Error((j && j.fehler) || `Fehler ${r.status}`);
  return j;
}

/* Angemeldet: immer vom Server (gilt auf allen Geräten). Sonst: auf diesem Gerät seit dem ersten Besuch, ohne Zahl am Symbol. */
async function ungesehenLaden() {
  if (app.besitzer) {
    const ich = meinKonto();
    if (ich) kontenMerken(ich.id);
    try {
      let r = await tokenApi('ungesehen');
      // einmal je Konto: auf diesem Gerät schon geöffnete Alben nachmelden (der Abgleich fiel zeitweise aus)
      const abgleich = `gesehenAbgleich-${ich ? ich.id : ''}`;
      if (!speicher.lies(abgleich)) {
        const schon = lokalGesehen().filter(nr => r.alben.includes(nr));
        if (schon.length) r = { ...r, alben: (await tokenApi('gesehen', { alben: schon })).alben };
        speicher.schreib(abgleich, '1');
      }
      app.ungesehen = new Set(r.alben);
      app.badgeAn = !!(r.einstellungen && r.einstellungen.badge);
      neuMarkieren();
    } catch { /* offline o. Ä.: Stand behalten statt zu raten */ }
    return;
  }
  let erst = speicher.lies('erstbesuch');
  if (!erst) { erst = new Date().toISOString(); speicher.schreib('erstbesuch', erst); }
  const gesehen = new Set(lokalGesehen()), ab = Date.parse(erst), eigene = new Set(kontenMerken());
  app.ungesehen = new Set((DATEN.alben || []).filter(a => a.seit && Date.parse(a.seit) > ab && !gesehen.has(a.nr) && !eigene.has(a.von)).map(a => a.nr));
  app.badgeAn = false;
  neuMarkieren();
}

function lokalGesehen() {
  try { return JSON.parse(speicher.lies('gesehen') || '[]'); } catch { return []; }
}

/* Konten, die auf diesem Gerät angemeldet waren: ihre Alben sind auch nach dem Abmelden nicht „neu“ */
function kontenMerken(id) {
  let liste = [];
  try { liste = JSON.parse(speicher.lies('geraeteKonten') || '[]'); } catch { /* leer */ }
  if (id && !liste.includes(id)) { liste.push(id); speicher.schreib('geraeteKonten', JSON.stringify(liste)); }
  return liste;
}

/* Orange Punkte: Globus-Namen, Zeitstrahl, Kacheln, Ortsliste */
function neuMarkieren() {
  const u = app.ungesehen || new Set();
  for (const el of document.querySelectorAll('[data-nr]')) {
    const href = el.getAttribute('href') || '';
    if (el.classList.contains('bogen-album') || href.startsWith('#/album/')) el.classList.toggle('ungesehen', u.has(Number(el.dataset.nr)));
  }
  for (const k of document.querySelectorAll('.gpunkt[data-nrs]')) k.classList.toggle('ungesehen', k.dataset.nrs.split(' ').some(n => u.has(Number(n))));
  badgeNeu();
}

function badgeNeu() {
  if (!('setAppBadge' in navigator)) return;
  const n = app.badgeAn && app.ungesehen ? app.ungesehen.size : 0;
  (n ? navigator.setAppBadge(n) : navigator.clearAppBadge()).catch(() => {});
}

function albenGesehen(nrs) {
  if (!app.ungesehen) return;
  nrs = nrs.filter(n => app.ungesehen.has(n));
  if (!nrs.length) return;
  for (const n of nrs) app.ungesehen.delete(n);
  neuMarkieren();
  speicher.schreib('gesehen', JSON.stringify([...new Set([...lokalGesehen(), ...nrs])].slice(-1000)));
  if (app.besitzer) tokenApi('gesehen', { alben: nrs }).catch(() => {});
}

async function pushStatus() {
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return { art: IST_IOS && !STANDALONE ? 'installieren' : 'fehlt' };
  if (Notification.permission === 'denied') return { art: 'verweigert' };
  const reg = await navigator.serviceWorker.getRegistration();
  const abo = reg && await reg.pushManager.getSubscription();
  return { art: abo && Notification.permission === 'granted' ? 'aktiv' : 'bereit' };
}

function b64Bytes(t) {
  const roh = atob((t + '='.repeat((4 - t.length % 4) % 4)).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(roh, c => c.charCodeAt(0));
}

async function pushAktivieren() {
  if (!app.besitzer) throw new Error('Bitte zuerst anmelden.');
  // zuerst fragen: Apple erlaubt den Dialog nur direkt nach einem Tipp
  const erlaubnis = await Notification.requestPermission();
  if (erlaubnis !== 'granted') throw new Error('Mitteilungen wurden nicht erlaubt.');
  const reg = await navigator.serviceWorker.register('sw.js');
  await navigator.serviceWorker.ready;
  const k = await (await fetch('admin/api.php?aktion=push_schluessel', { cache: 'no-store' })).json();
  if (!k || !k.ok) throw new Error((k && k.fehler) || 'Mitteilungen sind gerade nicht verfügbar.');
  let abo = await reg.pushManager.getSubscription();
  if (!abo) abo = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64Bytes(k.schluessel) });
  await tokenApi('push_anmelden', { abo: abo.toJSON() });
  speicher.schreib('pushKonto', pushKennung(abo));
}

const pushKennung = abo => `${(meinKonto() || {}).id || ''}|${abo.endpoint}`;

/* Mitteilungen gehören zum angemeldeten Konto: nach einem Kontowechsel (oder fehlgeschlagener Anmeldung) neu zuordnen */
async function pushZuordnen() {
  if (!app.besitzer || !('serviceWorker' in navigator) || !('Notification' in window) || Notification.permission !== 'granted') return;
  const reg = await navigator.serviceWorker.getRegistration();
  const abo = reg && reg.pushManager && await reg.pushManager.getSubscription();
  if (!abo || speicher.lies('pushKonto') === pushKennung(abo)) return;
  await tokenApi('push_anmelden', { abo: abo.toJSON() });
  speicher.schreib('pushKonto', pushKennung(abo));
}

/* Beim Abmelden: dieses Gerät bekommt keine Mitteilungen des Kontos mehr */
async function pushTrennen() {
  speicher.weg('pushKonto');
  if (!('serviceWorker' in navigator)) return;
  const reg = await navigator.serviceWorker.getRegistration();
  const abo = reg && reg.pushManager && await reg.pushManager.getSubscription();
  if (abo) await tokenApi('push_abmelden', { endpoint: abo.endpoint });
}

async function pushAbschalten() {
  const reg = await navigator.serviceWorker.getRegistration();
  const abo = reg && await reg.pushManager.getSubscription();
  if (!abo) return;
  await tokenApi('push_abmelden', { endpoint: abo.endpoint }).catch(() => {});
  speicher.weg('pushKonto');
  await abo.unsubscribe();
}

// neu gebaute Ansichten (Globuspunkte, Kacheln, Listen) gleich mit markieren
let markierenGeplant = 0;
new MutationObserver(liste => {
  if (markierenGeplant || !app.ungesehen || !app.ungesehen.size) return;
  const relevant = liste.some(m => [...m.addedNodes].some(n => n.nodeType === 1 && (n.matches('[data-nr], [data-nrs]') || n.querySelector('[data-nr], [data-nrs]'))));
  if (relevant) markierenGeplant = requestAnimationFrame(() => { markierenGeplant = 0; neuMarkieren(); });
}).observe(document.documentElement, { childList: true, subtree: true });

window.Pictures = { pushStatus, pushAktivieren, pushAbschalten, badgeNeu: () => ungesehenLaden(),
  // Infoseiten: Standardtext und Übernahme nach dem Speichern
  teilen: (titel, ziel, suche = '') => teilen(titel, `${seitenAdresse()}${suche}${ziel}`),
  ueberStandard: () => UEBER_TEXT, seitenSetzen: s => { DATEN.seiten = { ...DATEN.seiten, ...s }; } };

function albumOeffnen(nr, fotoNr) {
  // Link auf ein Album einer anderen Person: Auswahl auf „Alle“ zurücksetzen
  if (typeof nr !== 'object' && app.person && !ALBEN.some(x => x.nr === nr) && (DATEN.alben || []).some(x => x.nr === nr)) personSetzen(null);
  const a = typeof nr === 'object' ? nr : ALBEN.find(x => x.nr === nr);
  if (a) albenGesehen(a.istReise ? [...new Set(a.fotos.map(f => f.quelle && f.quelle.nr).filter(Boolean))] : [a.nr]);
  if (!a) { location.replace('#/'); return; }
  if (app.album && app.album.a === a) { if (fotoNr) app.album.geheZuPosition(fotoNr); return; }
  vorschauVerbergen();
  // die Liste des Orts bleibt offen: nach dem Album geht es dort weiter
  const index = fotoNr ? fotoNr - 1 : 0;
  // Album schiebt sich von unten herein – das Gegenstück zum Herunterziehen
  const wechsel = !!app.album;
  if (app.album) app.album.entfernen();
  app.album = new AlbumAnsicht(a, index);
  const album = app.album;
  document.body.append(album.el);
  document.documentElement.style.overflow = 'hidden';
  album.layout();
  document.title = `${a.titel} · ${document.body.dataset.titel}`;
  if (wechsel || ruhig()) { statusFarbe(album.dunkel); return; }
  // dunkler Seitenhintergrund erst, wenn das Album ganz oben ist (sonst wird die Übersicht dahinter schwarz)
  // per Übergang statt CSS-Animation: am Ende bleibt die Ebene bestehen (kein Neuzeichnen, kein Aufblitzen)
  const el = album.el;
  el.style.transform = 'translateY(100%)';
  void el.offsetHeight;
  el.style.transition = 'transform 420ms cubic-bezier(.16,1,.3,1)';
  el.style.transform = 'translateY(0)';
  const fertig = e => {
    if (e && (e.target !== el || e.propertyName !== 'transform')) return;
    el.removeEventListener('transitionend', fertig);
    clearTimeout(notfall);
    el.style.transition = '';
    if (app.album === album) statusFarbe(album.dunkel);
  };
  const notfall = setTimeout(fertig, 600);
  el.addEventListener('transitionend', fertig);
}

async function vorschauOeffnen(nr) {
  try {
    const r = await fetch(`admin/api.php?aktion=vorschau&nr=${nr}`, { credentials: 'same-origin', cache: 'no-store' });
    const d = await r.json();
    if (!r.ok || !d.ok) throw new Error(d.fehler || 'Vorschau nicht möglich');
    const [a] = datenVorbereiten({ alben: [d.album] });
    if (!a) throw new Error('Das Album hat noch keine Fotos.');
    if (app.album) app.album.entfernen();
    app.album = new AlbumAnsicht(a, 0, true);
    statusFarbe(app.album.dunkel);
    document.body.append(app.album.el);
    document.documentElement.style.overflow = 'hidden';
    app.album.layout();
    document.title = `Vorschau: ${a.titel} · ${document.body.dataset.titel}`;
  } catch (err) {
    alert(`Vorschau: ${err.message}`);
    history.back();
  }
}

function albumSchliessen() {
  if (app.album && app.album.vorschau) { location.hash = `#/einstellungen/album/${app.album.a.nr}`; return; }
  location.hash = app.letzteUebersicht || '#/';
}

/* Farbe der Statusleiste (Uhrzeit, Empfang) und des Seitenhintergrunds passend zum Album */
const HELL = '#ffffff', DUNKEL = '#0d0d0d';
function statusFarbe(dunkel) {
  const farbe = dunkel ? DUNKEL : HELL;
  for (const m of document.querySelectorAll('meta[name="theme-color"]')) m.setAttribute('content', farbe);
  document.documentElement.style.backgroundColor = dunkel ? farbe : '';
  document.body.style.backgroundColor = dunkel ? farbe : '';
}

function albumEntfernen() {
  if (!app.album) return;
  // Leerlauf der Weltkarte erst ab der Rückkehr zählen
  if (app.globus) { app.globus.aktiv = performance.now(); app.globus.pauseBis = performance.now() + 3000; }
  statusFarbe(false);
  const alt = app.album;
  app.album = null;
  const weg = () => {
    alt.entfernen();
    if (!app.album) document.documentElement.style.overflow = '';
    document.title = document.body.dataset.titel;
  };
  if (alt.weggewischt || ruhig()) { weg(); return; }
  // nach unten hinausschieben, wie beim Herunterziehen
  alt.el.style.transition = 'transform 300ms cubic-bezier(.4,0,1,1)';
  alt.el.style.transform = `translateY(${innerHeight}px)`;
  setTimeout(weg, 290);
}

/* ================================================================== */
/* Textseiten                                                          */
/* ================================================================== */

function anleitungInhalt() {
  return anleitungBauen(h, { admin: !!app.besitzer && (meinKonto() || {}).rolle === 'admin', version: VERSION, pfeilIcon: 'pfeil' });
}

const TEXTSEITEN = {
  ueber: 'Über die App',
  impressum: 'Impressum',
  datenschutz: 'Datenschutz',
};

const UEBER_TEXT = `Diese App ist ein privates Fotoalbum für Familie und enge Freunde. Hier sammeln wir unsere Reisen und Fotos – auf dem Globus, im Zeitstrahl und als Kacheln.

Sie ist „vibecoded“: Entstanden ist sie im Gespräch mit einer KI, Idee für Idee. Gestaltung und Funktionen wachsen nach und nach weiter.

Die Fotos liegen auf einem eigenen Webspace in Deutschland. Die Albumdaten werden täglich automatisch gesichert, die Sicherungen der letzten 14 Tage bleiben erhalten. Es gibt keine Werbung und kein Tracking, und Suchmaschinen sind ausgeschlossen.

Zugang zum Hochladen gibt es nur per Einladung.`;

function textInhalt(key) {
  const s = DATEN.seiten || {};
  const innen = h('div', { class: 'textseite-innen' }, h('h1', { text: TEXTSEITEN[key] }), h('div', { class: 'text', text: key === 'ueber' ? s.ueberApp || UEBER_TEXT : s[key] || '' }));
  if (key === 'ueber' && s.kontakt) {
    innen.append(h('p', { class: 'text', style: { marginTop: '28px' } }, 'Kontakt: ', h('a', { href: `mailto:${s.kontakt}`, text: s.kontakt })));
  }
  return innen;
}

/* ================================================================== */
/* Unterseiten der Einstellungen: schieben sich von rechts herein,      */
/* „Zurück“ (oben links) schiebt sie nach rechts hinaus                 */
/* ================================================================== */

const UNTERSEITEN = {
  alben: { tiefe: 1, vw: 'alben' },
  reisen: { tiefe: 1, vw: 'reisen' },
  freigaben: { tiefe: 1, vw: 'freigaben' },
  konto: { tiefe: 1, vw: 'konto' },
  konten: { tiefe: 1, vw: 'konten' },
  nutzer: { tiefe: 2, vw: 'nutzer', eltern: 'konten' },
  benachrichtigungen: { tiefe: 1, vw: 'benachrichtigungen' },
  mail: { tiefe: 1, vw: 'mail' },
  protokoll: { tiefe: 1, vw: 'protokoll' },
  // aus E-Mail bzw. Einladungslink, ohne Anmeldung
  einladung: { tiefe: 1, vw: 'einladung', schluessel: true },
  passwort: { tiefe: 1, vw: 'passwort', schluessel: true },
  anleitung: { tiefe: 1, bauen: anleitungInhalt },
  ueber: { tiefe: 1, text: true },
  impressum: { tiefe: 1, text: true },
  datenschutz: { tiefe: 1, text: true },
  // Admin: Texte der drei Infoseiten bearbeiten
  'ueber-bearbeiten': { tiefe: 2, vw: 'info-ueber', eltern: 'ueber', voll: true },
  'impressum-bearbeiten': { tiefe: 2, vw: 'info-impressum', eltern: 'impressum', voll: true },
  'datenschutz-bearbeiten': { tiefe: 2, vw: 'info-datenschutz', eltern: 'datenschutz', voll: true },
  album: { tiefe: 2, vw: 'album', eltern: 'alben', voll: true },
  reise: { tiefe: 2, vw: 'reise', eltern: 'reisen', voll: true },
};

let VW_LADEN = null;
function verwaltungLaden() {
  if (window.Verwaltung) return Promise.resolve(window.Verwaltung);
  if (!VW_LADEN) {
    VW_LADEN = new Promise((fertig, fehler) => {
      document.head.append(h('link', { rel: 'stylesheet', href: `assets/verwaltung.css?v=${VERSION}` }));
      const sk = h('script', { src: `assets/verwaltung.js?v=${VERSION}` });
      sk.onload = () => fertig(window.Verwaltung);
      sk.onerror = () => { VW_LADEN = null; fehler(new Error('Verwaltung konnte nicht geladen werden.')); };
      document.head.append(sk);
    });
  }
  return VW_LADEN;
}

function unterseiteZeigen(key, nrText) {
  const def = UNTERSEITEN[key];
  if (!def) { location.replace('#/einstellungen'); return; }
  const nr = def.schluessel ? (nrText || '') : nrText && nrText !== 'neu' ? Number(nrText) : null;
  const kennung = `${key}/${nrText || ''}`;
  const alt = app.unterseite;
  if (alt && alt.kennung === kennung) return;
  document.documentElement.classList.toggle('ohne-leiste', !!def.voll);

  // gleiche Seite, nur neue Nummer (z. B. nach dem Anlegen): ohne Bewegung neu zeichnen
  if (alt && alt.key === key && def.vw) {
    alt.kennung = kennung;
    alt.hash = location.hash;
    verwaltungLaden().then(V => V.zeigen(alt.inhalt, { seite: def.vw, nr }));
    return;
  }
  const fuellen = (el, inhalt, wieder) => {
    if (def.bauen) { if (!wieder) inhalt.append(def.bauen()); }
    else if (def.text) inhalt.replaceChildren(textInhalt(key));
    else {
      if (!wieder) inhalt.append(h('p', { class: 'unterseite-laedt', text: 'Lädt …' }));
      else inhalt.behalten = inhalt.parentNode.scrollTop; // Liste bleibt an ihrer Stelle stehen
      verwaltungLaden().then(V => { if (app.unterseite === el) V.zeigen(inhalt, { seite: def.vw, nr }); })
        .catch(err => { inhalt.replaceChildren(h('p', { class: 'unterseite-laedt', text: err.message })); });
    }
  };
  // zurück zur Seite, die noch darunter liegt
  if (alt && alt.darunter && alt.darunter.kennung === kennung) {
    const el = alt.darunter;
    alt.darunter = null;
    el.hash = location.hash;
    app.unterseite = el;
    seiteHinaus(alt, [el]);
    requestAnimationFrame(verlaufPruefen);
    fuellen(el, el.inhalt, true);
    return;
  }
  const zurueckZu = def.eltern ? `#/einstellungen/${def.eltern}` : '#/einstellungen';
  const inhalt = h('div', { class: def.vw ? 'unterseite-inhalt vw' : 'unterseite-inhalt' });
  const el = h('section', { class: `unterseite${def.voll ? ' voll' : ''}` },
    h('div', { class: 'unterseite-kopf' },
      h('button', { class: 'icon-knopf seite-zurueck', type: 'button', 'aria-label': 'Zurück', icon: 'links', onclick: () => { location.hash = zurueckZu; } }),
      def.text && app.besitzer && (meinKonto() || {}).rolle === 'admin' ? h('a', { class: 'unterseite-bearbeiten', href: `#/einstellungen/${key}-bearbeiten`, text: 'Bearbeiten' }) : null),
    h('div', { class: 'unterseite-scroll' }, inhalt));
  Object.assign(el, { kennung, key, tiefe: def.tiefe, inhalt, hash: location.hash, editor: !!def.voll, darunter: null });
  seiteEinrichten(el);
  zurueckWischen(el, () => { location.hash = zurueckZu; });
  if (!alt || def.tiefe > alt.tiefe) {
    // tiefer: neue Seite schiebt sich von rechts über die bisherige; diese bleibt darunter liegen
    if (alt) { seiteRuhig(alt); el.darunter = alt; }
    document.body.append(el.schleier, el);
    el.unten = alt ? [alt] : seitenGrund();
    el.lage.setze(innerWidth);
    el.lage.nach(0, { k: 210, z: 1, rest: 1, fertig: () => seiteRuhig(el) });
  } else {
    // zurück: die bisherige Seite schiebt sich nach rechts hinaus, darunter liegt schon die neue
    if (alt.darunter) seiteWeg(alt.darunter);
    alt.schleier.before(el.schleier, el);
    seiteHinaus(alt, [el]);
  }
  app.unterseite = el;
  requestAnimationFrame(verlaufPruefen);
  fuellen(el, inhalt, false);
}

/* Lage einer Unterseite: x = wie weit sie nach rechts verschoben ist. Was darunter liegt, weicht mit und wird leicht dunkler. */
const seitenGrund = () => [document.querySelector('.ansicht[data-ansicht="einst"]')].filter(Boolean);
function seiteEinrichten(el) {
  el.schleier = h('div', { class: 'seiten-schleier', 'aria-hidden': 'true' });
  el.unten = [];
  el.lage = feder(x => {
    const w = innerWidth, p = Math.max(0, Math.min(1, x / w));
    el.style.transform = x > 0.3 ? `translateX(${x.toFixed(1)}px)` : '';
    el.schleier.style.opacity = (0.12 * (1 - p)).toFixed(3);
    for (const u of el.unten) { u.style.visibility = ''; u.style.translate = p < 1 ? `${(-(1 - p) * 0.26 * w).toFixed(1)}px 0` : ''; }
  });
}
/* angekommen: das Verdeckte ruht (und behält unsichtbar seine Scrollstelle) */
function seiteRuhig(el) {
  el.lage.setze(0);
  el.schleier.style.opacity = 0;
  for (const u of el.unten) { u.style.translate = ''; if (u.classList.contains('unterseite')) u.style.visibility = 'hidden'; }
}
function seiteWeg(el) {
  if (el.darunter) seiteWeg(el.darunter);
  el.lage.halt();
  for (const u of el.unten) u.style.translate = u.style.visibility = '';
  el.schleier.remove();
  el.remove();
}
function seiteHinaus(alt, unten) {
  alt.classList.add('raus');
  for (const u of alt.unten) if (!unten.includes(u)) u.style.translate = '';
  alt.unten = unten;
  alt.lage.nach(innerWidth, { k: 230, z: 1, rest: 3, v: Math.max(0, alt.lage.v, alt.tempo || 0), fertig: () => seiteWeg(alt) });
}

/* Von links nach rechts wischen: zurück (wie der Zurück-Pfeil). Die Seite folgt dem Finger;
   weit genug oder schnell genug gewischt, schiebt sie sich hinaus, sonst federt sie zurück. */
function zurueckWischen(el, zurueck) {
  let start = null, aktiv = false, t0 = null;
  const ausnahme = t => t instanceof Element && t.closest('input, textarea, select, .karte, .raster, .reise-karte, [contenteditable], .zs, .haltbar, .wisch.offen, .stopps.sortieren');
  el.addEventListener('touchstart', e => {
    if (e.touches.length !== 1 || ausnahme(e.target) || el.classList.contains('raus')) { start = null; return; }
    const t = e.touches[0];
    start = { x: t.clientX, y: t.clientY, basis: 0 };
    t0 = tempoMesser(); aktiv = false;
  }, { passive: true });
  el.addEventListener('touchmove', e => {
    if (!start) return;
    const t = e.touches[0];
    const x = t.clientX - start.x, y = t.clientY - start.y;
    if (!aktiv) {
      if (Math.abs(y) > 10 && Math.abs(y) > Math.abs(x)) { start = null; return; } // senkrecht: normal scrollen
      if (x < 12 || Math.abs(x) < Math.abs(y) * 1.5) return;
      aktiv = true;
      start.basis = el.lage.halt();
    }
    t0.neu(t.clientX);
    el.lage.setze(Math.max(0, start.basis + x));
    if (e.cancelable) e.preventDefault();
  }, { passive: false });
  const ende = e => {
    if (!start || !aktiv) { start = null; return; }
    const v = t0.wert(), x = el.lage.x;
    start = null; aktiv = false;
    const bleiben = () => el.lage.nach(0, { k: 260, z: 0.9, v: Math.min(0, v), rest: 1, fertig: () => seiteRuhig(el) });
    // nicht weit genug gezogen und nicht geschnipst: abgebrochen, die Seite gleitet zurück
    if (e.type !== 'touchend' || v < -200 || (x < el.clientWidth * 0.36 && !(v > 500 && x > 30))) { bleiben(); return; }
    el.tempo = Math.min(4000, v);
    zurueck();
    // vom Verlassen-Schutz abgelehnt: ebenso zurück
    setTimeout(() => { if (app.unterseite === el && !el.classList.contains('raus')) bleiben(); }, 60);
  };
  el.addEventListener('touchend', ende);
  el.addEventListener('touchcancel', ende);
}

function unterseiteSchliessen() {
  document.documentElement.classList.remove('ohne-leiste');
  if (!app.unterseite) return;
  const alt = app.unterseite;
  app.unterseite = null;
  if (alt.darunter) { seiteWeg(alt.darunter); alt.darunter = null; }
  seiteHinaus(alt, seitenGrund());
  requestAnimationFrame(verlaufPruefen);
}

/* ================================================================== */
/* Routing                                                             */
/* ================================================================== */

async function route() {
  const teile = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  const [a, b, c] = teile;
  aktionSchliessen();
  // Formular der Verwaltung verlassen: ungespeicherte Änderungen sichern oder nachfragen
  const u = app.unterseite;
  if (u && u.editor && a !== 'vorschau' && !(a === 'einstellungen' && b === u.key)) {
    if (window.Verwaltung && !window.Verwaltung.verlassen()) { history.replaceState(null, '', u.hash); return; }
  }

  if (a === 'vorschau' && b) {
    vorschauOeffnen(Number(b));
    return;
  }
  if (a === 'album' && b) {
    albumOeffnen(Number(b), c ? Number(c) : null);
    return;
  }
  // #/reise/<nr>/<k>: alle Fotos der Reise als ein Album, darunter bleibt die Reise offen
  if (a === 'reise' && b && app.person && !app.reisenNachNr.has(Number(b))) personSetzen(null);
  if (a === 'reise' && b && c) {
    unterseiteSchliessen();
    if (!app.letzteUebersicht.startsWith('#/reise')) app.reiseZurueck = app.letzteUebersicht;
    app.letzteUebersicht = `#/reise/${b}`;
    reiseZeigen(Number(b));
    reiseAlbumOeffnen(Number(b), Number(c));
    return;
  }
  albumEntfernen();

  // alte Adressen der Infoseiten
  if (TEXTSEITEN[a]) { location.replace(`#/einstellungen/${a}`); return; }

  if (a === 'reise' && b) {
    unterseiteSchliessen();
    // zurück führt dorthin, woher die Reise geöffnet wurde
    if (!app.letzteUebersicht.startsWith('#/reise')) app.reiseZurueck = app.letzteUebersicht;
    app.letzteUebersicht = `#/reise/${b}`;
    reiseZeigen(Number(b));
    return;
  }
  reiseSchliessen();

  if (!app.ansichten) return;
  app.letzteUebersicht = location.hash || '#/';
  if (a === 'einstellungen') {
    if (app.ansicht !== 'einst' || !b) ansichtSetzen('einst');
    if (b) unterseiteZeigen(b, c); else unterseiteSchliessen();
    return;
  }
  unterseiteSchliessen();
  if (a === 'globus') {
    ansichtSetzen('globus');
    if (b) {
      // Direktlink auf ein Land: als Zoomstufe öffnen
      location.replace('#/globus');
      await app.globus.zurWelt(true);
      requestAnimationFrame(() => app.globus.landZeigen(b.toUpperCase()));
    }
    return;
  }
  if (a === 'zeit' || a === 'bogen') { ansichtSetzen(a); return; }
  ansichtSetzen(app.ansicht || 'globus');
}

/* ================================================================== */
/* Start                                                               */
/* ================================================================== */

/* iOS schiebt für die Tastatur die ganze Seite hoch und lässt sie danach manchmal verschoben stehen */
function tastaturAufraeumen() {
  document.addEventListener('focusout', () => setTimeout(() => {
    const a = document.activeElement;
    if (DESKTOP.matches || (a && a.matches('input, textarea, select'))) return;
    if (window.scrollY) window.scrollTo(0, 0);
  }, 80));
}

/* Zurück-Pfeile zeigen beim Tippen ihre Richtung; geladene Fotos hören auf zu schimmern */
function kleineAntworten() {
  document.addEventListener('click', e => {
    const k = e.target instanceof Element && e.target.closest('.seite-zurueck, .zurueck-pfeil, .globus-zurueck, .album-zurueck-oben, .reise-kopf .icon-knopf');
    if (k) pfeilZieht(k);
  }, true);
  document.addEventListener('load', e => { if (e.target instanceof HTMLImageElement) e.target.classList.remove('schimmert'); }, true);
  document.addEventListener('error', e => { if (e.target instanceof HTMLImageElement) bildFehlt(e.target); }, true);
}

function gestenSperren() {
  // Seitenzoom verhindern (iOS-Gesten, zwei Finger, Strg+Mausrad, Strg+Plus/Minus)
  for (const t of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(t, e => e.preventDefault(), { passive: false });
  document.addEventListener('touchmove', e => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });
  addEventListener('wheel', e => { if (e.ctrlKey) e.preventDefault(); }, { passive: false });
  addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && ['+', '-', '=', '0'].includes(e.key)) e.preventDefault(); });
  // Zurückwischen vom Bildschirmrand (Safari) so weit wie möglich abfangen
  document.addEventListener('touchstart', e => {
    const t = e.touches[0];
    if (!t || e.touches.length > 1) return;
    const amRand = t.clientX < 16 || t.clientX > innerWidth - 16;
    if (amRand && !(e.target instanceof Element && e.target.closest('a, button, input, textarea, select'))) e.preventDefault();
  }, { passive: false });
}

/* Hochformat festhalten, wo das Gerät es erlaubt (Android als App); iOS ignoriert das */
function hochformatSperren() {
  try {
    const p = screen.orientation && screen.orientation.lock && screen.orientation.lock('portrait');
    if (p && p.catch) p.catch(() => {});
  } catch { /* nicht unterstützt */ }
}

/* ---------- Ohne Internet ---------- */

/* Anzeige passend zu NETZ.grund: ohne Daten die Seite mit der Murmel, mit gepufferten Daten nur ein kleines Schild im Kopf */
function netzZeigen(grund = NETZ.grund) {
  document.documentElement.classList.toggle('ohne-netz', !!NETZ.grund);
  if (app.leer) {
    if (!app.netzSeite) { app.netzSeite = netzSeite(grund || 'laedt', () => netzPruefen()); document.querySelector('#haupt').append(app.netzSeite.el); }
    else app.netzSeite.setzen(grund || 'laedt');
  }
  const an = !app.leer && !!NETZ.grund;
  if (an && !app.netzPille) {
    app.netzPille = h('button', { class: 'netz-pille', type: 'button', onclick: () => {
      const z = NETZ.stand ? new Date(NETZ.stand) : null;
      hinweisZeigen(`${NOTIZ[NETZ.grund || 'offline'][0]}.${z ? ` Du siehst den Stand vom ${z.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' })}, ${z.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} Uhr.` : ' Schon Geladenes bleibt sichtbar.'}`, true);
      netzPruefen();
    } });
    app.modusKnopf.before(app.netzPille);
  }
  if (an) app.netzPille.textContent = { langsam: 'Langsam', server: 'Gestört' }[NETZ.grund] || 'Offline';
  else if (app.netzPille) { app.netzPille.remove(); app.netzPille = null; }
}

/* Verbindung prüfen, Anzeige anpassen und frische Daten übernehmen. laden: bereits laufende Anfrage */
let pruefung = null;
function netzPruefen(laden) {
  pruefung = pruefung || (async () => {
    const warOhne = !!NETZ.grund;
    // nichts da und es zieht sich: Bescheid sagen, weiter warten
    const lang = setTimeout(() => { if (app.leer && app.netzSeite) app.netzSeite.setzen('langsam'); }, 7000);
    const neu = await (laden || datenLaden());
    clearTimeout(lang);
    if (!neu) { netzZeigen(); return; }
    if (app.leer) {
      if (app.netzSeite && !NETZ.grund && app.ansicht !== 'einst') await app.netzSeite.fertig();
      app.leer = false;
      datenSetzen(neu);
      if (app.netzSeite) { app.netzSeite.el.remove(); app.netzSeite = null; }
      if (app.direkt) { if (app.ansicht !== 'einst') location.hash = app.direkt; app.direkt = ''; }
      netzZeigen();
      pufferAn();
      ungesehenLaden();
      return;
    }
    netzZeigen();
    if (NETZ.grund) return;
    if (neu.erzeugt !== DATEN.erzeugt && !app.album && !app.unterseite && !app.reise && !app.aktion) datenSetzen(neu);
    bilderNeu();
    if (warOhne) { hinweisZeigen('Wieder verbunden.'); ungesehenLaden(); }
  })().finally(() => { pruefung = null; });
  return pruefung;
}

/* Fotos, die nicht zu laden waren: Farbfläche statt Fehlerzeichen, sobald die Verbindung steht neuer Versuch */
const LEERBILD = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
function bildFehlt(img) {
  img.classList.remove('schimmert');
  const src = img.getAttribute('src') || '';
  if (img.fehlt || !src.startsWith('media/')) return;
  img.fehlt = { src, srcset: img.getAttribute('srcset') };
  img.removeAttribute('srcset');
  img.src = LEERBILD;
  const dia = img.closest('.dia');
  if (dia) dia.classList.add('fehlt');
  if (!NETZ.grund) netzPruefen(); // die Verbindung ist womöglich unbemerkt weg
}
function bilderNeu() {
  const alle = [...document.images, ...(app.album ? [...app.album.diaCache.values()].map(d => d.img) : [])];
  for (const img of new Set(alle)) {
    if (!img.fehlt) continue;
    const { src, srcset: satz } = img.fehlt;
    img.fehlt = null;
    if (satz) img.setAttribute('srcset', satz);
    img.src = src;
    const dia = img.closest('.dia');
    if (dia) dia.classList.remove('fehlt');
  }
}

/* zuletzt Angesehenes nur in der installierten App puffern; beim Abmelden wieder entfernen */
async function pufferAn() {
  if (!STANDALONE || app.leer || !('serviceWorker' in navigator)) return;
  const reg = await navigator.serviceWorker.ready;
  if (reg.active) reg.active.postMessage({ art: 'puffern', daten: NETZ.url ? new URL(NETZ.url, location.origin + location.pathname.replace(/[^/]*$/, '')).href : '' });
}
async function pufferLeeren() {
  try {
    const reg = 'serviceWorker' in navigator && await navigator.serviceWorker.getRegistration();
    if (!reg || !reg.active) return;
    await new Promise(ok => { const k = new MessageChannel(); k.port1.onmessage = ok; setTimeout(ok, 2000); reg.active.postMessage({ art: 'leeren' }, [k.port2]); });
  } catch { /* nichts gepuffert */ }
}

/* ---------- Neue Fassung der App: selbst neu laden, sobald nichts offen ist ---------- */

let neueVersion = '', beruehrt = Date.now();
for (const t of ['pointerdown', 'keydown']) addEventListener(t, () => { beruehrt = Date.now(); }, { passive: true, capture: true });
async function versionPruefen(zurueck = false) {
  try {
    const m = /VERSION = '([^']+)'/.exec(await (await fetch('sw.js', { cache: 'no-store' })).text());
    if (m && m[1] !== VERSION) neueVersion = m[1];
  } catch { return; }
  if (!neueVersion || NETZ.grund || app.album || app.aktion) return;
  // je Fassung nur ein Versuch, sonst lädt die Seite bei einem halben Update im Kreis
  let schon = '';
  try { schon = sessionStorage.getItem('neuGeladen'); } catch { return; }
  if (schon === neueVersion) return;
  if (!zurueck && Date.now() - beruehrt < 60000) return; // nicht mitten in der Benutzung
  const tippt = document.activeElement && document.activeElement.matches('input, textarea, select');
  if (tippt || [...document.querySelectorAll('.einst-form input')].some(f => f.value)) return;
  if (window.Verwaltung && window.Verwaltung.beschaeftigt()) return;
  try { sessionStorage.setItem('neuGeladen', neueVersion); } catch { return; }
  try { const reg = await navigator.serviceWorker.getRegistration(); if (reg) await reg.update(); } catch { /* lädt auch so */ }
  location.reload();
}

async function start() {
  hochformatSperren();
  gestenSperren();
  kleineAntworten();
  tastaturAufraeumen();
  // Kurzlink example.de/<schlüssel> (Einladung, „Passwort vergessen“): auf die passende Seite umleiten
  const kurz = location.pathname.match(/\/([A-Za-z0-9_-]{24,64})$/);
  if (kurz) {
    let art = null;
    try { art = (await (await fetch(`admin/api.php?aktion=schluessel_art&token=${kurz[1]}`, { credentials: 'same-origin', cache: 'no-store' })).json()).art; } catch { /* unten: Hinweis */ }
    history.replaceState(null, '', `${location.pathname.slice(0, -kurz[1].length)}#/einstellungen/${art || 'einladung'}/${kurz[1]}`);
  }
  // Beim Laden immer mit dem Globus beginnen (Direktlinks auf Alben und Textseiten bleiben erhalten)
  const ziel = location.hash.replace(/^#\/?/, '').split('/')[0];
  if (!['album', 'vorschau', 'reise', 'einstellungen', 'ueber', 'impressum', 'datenschutz'].includes(ziel) && location.hash && location.hash !== '#/') history.replaceState(null, '', '#/');
  const laden = datenLaden();
  let da = await Promise.race([laden, new Promise(ok => setTimeout(ok, 1200, 'spaeter'))]);
  const spaeter = da === 'spaeter';
  if (spaeter) da = null;
  app.leer = !da;
  DATEN = da || DATEN;
  // ohne Daten führt ein Link auf ein Album oder eine Route erst ins Leere: nach dem Laden dorthin
  const direkt = app.leer && ['album', 'reise'].includes(ziel) ? location.hash : '';
  if (direkt) history.replaceState(null, '', '#/');
  // gemerkte Person nur, wenn es sie (noch) gibt
  const gemerkt = Number(speicher.lies('person'));
  app.person = personenListe().some(p => p.id === gemerkt) ? gemerkt : null;
  datenFiltern();
  app.modus = 'alben';
  document.body.dataset.titel = document.title;

  const kopf = document.querySelector('.kopf');
  personenMenueEinrichten();
  const haupt = document.querySelector('#haupt');
  document.querySelector('.leiste .plus').addEventListener('click', plusTippen);
  document.documentElement.classList.toggle('angemeldet', !!app.besitzer);

  app.modusKnopf = modusKnopfBauen();
  app.modusKnopf.setzen('alben');
  kopf.append(app.modusKnopf);
  app.zeitAlben = zeitstrahlBauen(ALBEN);
  app.zeitRouten = zeitstrahlBauen(app.reisen);
  app.zeitstrahl = app.zeitAlben;
  app.globusAnsicht = globusAnsichtBauen(ALBEN, app.punkte);
  app.ansichten = h('div', { class: 'ansichten' },
    h('div', { class: 'ansicht', 'data-ansicht': 'zeit' }, app.zeitstrahl),
    h('div', { class: 'ansicht', 'data-ansicht': 'globus' }, app.globusAnsicht),
    h('div', { class: 'ansicht', 'data-ansicht': 'bogen' }),
    h('div', { class: 'ansicht', 'data-ansicht': 'einst' }));
  haupt.append(app.ansichten);
  if (speicher.lies('modus') === 'routen') modusSetzen('routen');
  DESKTOP.addEventListener('change', () => ansichtSetzen(app.ansicht === 'zeit' && DESKTOP.matches ? 'globus' : (app.ansicht || 'globus')));
  addEventListener('hashchange', route);
  // Web-App kommt aus dem Hintergrund zurück: neue Inhalte (z. B. von anderen Personen) nachladen
  document.addEventListener('visibilitychange', async () => {
    if (document.hidden) return;
    versionPruefen(true);
    if (app.leer || NETZ.grund) { netzPruefen(); return; }
    if (app.unterseite || app.album || app.aktion) return;
    const neu = await datenLaden();
    netzZeigen();
    if (neu && !NETZ.grund && neu.erzeugt && neu.erzeugt !== DATEN.erzeugt) location.reload();
    else ungesehenLaden();
  });
  addEventListener('online', () => netzPruefen());
  addEventListener('offline', () => netzPruefen());
  setInterval(() => { if (!document.hidden && NETZ.grund) netzPruefen(); }, 10000);
  await route();
  app.direkt = direkt;
  netzZeigen(spaeter ? 'laedt' : NETZ.grund);
  if (spaeter) netzPruefen(laden);
  if (NETZ.hinweis) { hinweisZeigen(NETZ.hinweis, true); NETZ.hinweis = ''; }
  ungesehenLaden();
  // Service Worker: Grundgerüst ohne Internet und Mitteilungen
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').then(() => { pufferAn(); return pushZuordnen(); }).catch(() => {});
  const puls = () => { if (!document.hidden) { fetch('admin/api.php?aktion=puls', { cache: 'no-store' }).catch(() => {}); versionPruefen(); } };
  setTimeout(puls, 2500);
  setInterval(puls, 180000); // solange die Seite offen ist, gehen fällige Mitteilungen auch später noch raus
}

start();
