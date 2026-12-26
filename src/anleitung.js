/* Anleitung in den Einstellungen: ausklappbare Kapitel mit Bildausschnitten der echten Oberfläche.
   Gesten (Punkte und Pfeile) liegen als SVG über dem Bild; ihre Lage steht in anleitung-bilder.json.
   Bilder und Lage neu erzeugen: python3 tools/anleitung/bilder.py */
import { klappen } from './bewegung.js';
import MASSE from './anleitung-bilder.json';

/* Zeile „1 Text“ → Nummer wie im Bild. { t, zu, link } → Verweis auf einen anderen Schritt */
const FREIGABE = { zu: 'freigabe-neu', link: 'Freigabe erklärt' };
const KAPITEL = [
  ['Erste Schritte', [
    ['erste-app', 'Als App', ['Im Browser „Teilen“ oder das Menü öffnen', '„Zum Home-Bildschirm“ oder „App installieren“ wählen', 'Danach über das Symbol öffnen']],
    ['erste-leiste', 'Leiste unten', ['1 Zeitstrahl', '2 Weltkugel', '3 Kacheln', '4 Album oder Route erstellen', '5 Einstellungen']],
  ]],
  ['Weltkugel', [
    ['globus-drehen', 'Drehen', ['Mit einem Finger ziehen']],
    ['globus-zoomen', 'Zoomen', ['Zwei Finger auseinander oder zusammen', 'Pfeil links oben: wieder ganze Weltkugel']],
    ['globus-punkt', 'Punkt antippen', ['Ein Album am Ort: öffnet sich direkt', 'Mehrere Alben: Liste erscheint']],
    ['globus-liste', 'Liste', ['Album antippen: öffnen', 'Am Kopf nach unten ziehen: schließen']],
    ['globus-neu', 'Neue Alben', ['Oranger Rand: noch nicht angesehen']],
  ]],
  ['Zeitstrahl und Kacheln', [
    ['zeit', 'Zeitstrahl', ['Neueste Alben oben', 'Album antippen: öffnen', 'Oranger Punkt: noch nicht angesehen']],
    ['kacheln', 'Kacheln', ['Alle Fotos, nach Album sortiert']],
  ]],
  ['Album ansehen', [
    ['album-blaettern', 'Blättern', ['Nach links oder rechts wischen', 'Oder tippen: rechte Hälfte weiter, linke Hälfte zurück']],
    ['album-zoomen', 'Zoomen', ['Zwei Finger auseinander', 'Loslassen: Foto springt zurück']],
    ['album-schliessen', 'Schließen', ['Foto nach unten ziehen']],
    ['album-info', 'Knöpfe oben', ['1 Infos zu Album und Foto', '2 Heller oder dunkler Hintergrund', '3 Foto teilen']],
  ]],
  ['Routen ansehen', [
    ['route-schalter', 'Umschalten', ['Knopf oben rechts: Alben oder Routen']],
    ['route-stopps', 'Stopps', ['Fotos seitlich wischen: nächster Stopp', 'Der orange Punkt auf der Karte zeigt, wo du bist', 'Foto antippen: Album ansehen']],
  ]],
  ['Personen filtern', [
    ['person-logo', 'Auswahl öffnen', ['Logo oder Namen oben links antippen']],
    ['person-wahl', 'Person wählen', ['Nur Alben und Routen dieser Person', '„Alle“ hebt den Filter auf']],
  ]],
  ['Album erstellen', [
    ['neu-knopf', 'Beginnen', ['Orangen Kameraknopf antippen']],
    ['neu-album', 'Neues Album', ['„Neues Album“ wählen', 'Titel, Ort und Datum eintragen, dann „Erstellen“']],
    ['album-fotos', 'Fotos', ['„Fotos hinzufügen“: mehrere auf einmal möglich', 'Doppelte werden übersprungen', 'Kreuz gedrückt halten: Foto löschen']],
    ['album-sortieren', 'Reihenfolge', ['Foto eine Sekunde gedrückt halten, dann ziehen', 'Am Griff mit den sechs Punkten geht es sofort']],
    ['album-status', 'Status', ['1 Entwurf: noch nicht veröffentlicht', { t: '2 Mit Link: für alle mit Link auch ohne Login sichtbar. Die Begrenzung auf 7 Tage wird später eingearbeitet.', ...FREIGABE }, '3 Online: für alle auf der Website sichtbar']],
  ]],
  ['Route erstellen', [
    ['neu-route', 'Neue Route', ['Orangen Kameraknopf antippen, „Neue Route“ wählen', 'Titel eintragen, Stopps mit Ort und Datum hinzufügen', '„Route speichern“ nicht vergessen']],
    ['stopp-karte', 'Stopp', ['Datum, Verkehrsmittel und Album zuordnen', 'Sprechblase: Notiz hinzufügen', 'Kreuz gedrückt halten: Stopp entfernen']],
    ['stopp-sortieren', 'Reihenfolge', ['Nummer gedrückt halten', 'Dann nach oben oder unten ziehen']],
    ['route-status', 'Status', ['1 Entwurf: noch nicht veröffentlicht', { t: '2 Mit Link: für alle mit Link auch ohne Login sichtbar. Die Begrenzung auf 7 Tage wird später eingearbeitet.', ...FREIGABE }, '3 Online: für alle auf der Website sichtbar']],
  ]],
  ['Teilen und Freigabe', [
    ['teilen-foto', 'Ein Foto teilen', ['Album öffnen, Symbol oben rechts antippen', 'Der Link führt direkt zu diesem Foto']],
    ['teilen-zeile', 'Album oder Route teilen', ['Einstellungen, Alben oder Routen', 'Zeile nach links wischen, dann „Teilen“']],
    ['freigabe-neu', 'Freigabe: eigener Link', ['Für Alben und Routen mit dem Status „Mit Link“', 'Wer den Link hat, sieht sie auch ohne Login', 'Einstellungen, Freigaben, „+ Neuer Link“']],
    ['freigabe-tabelle', 'Freigabe: Alben und Routen zuordnen', ['1 Haken setzen: Album oder Route gehört zum Link', '2 „Kopieren“ und den Link verschicken', '„Aktiv“ ausschalten: Link geht nicht mehr', '„Neu erzeugen“: neuer Link, der alte wird ungültig', '„Löschen“ gedrückt halten: Link entfernen']],
  ]],
  ['Löschen', [
    ['loeschen-album', 'Album', ['Einstellungen, Alben, Album öffnen', 'Ganz unten „Album löschen“ gedrückt halten, bis der Balken voll ist', 'Danach sechs Sekunden lang „Rückgängig“']],
    ['loeschen-route', 'Route', ['Einstellungen, Routen, Route öffnen', 'Ganz unten „Route löschen“ gedrückt halten, bis der Balken voll ist', 'Danach sechs Sekunden lang „Rückgängig“']],
  ]],
  ['Konto und Mitteilungen', [
    ['konto-nickname', 'Konto', ['Einstellungen, Konto', 'Nickname, E-Mail und Passwort ändern']],
    ['konto-vergessen', 'Passwort vergessen', ['E-Mail eintragen, „Passwort vergessen?“ antippen', 'Der Link kommt per E-Mail und gilt 60 Minuten', 'Nichts da? Im Spam-Ordner nachsehen']],
    ['konto-mitteilungen', 'Benachrichtigungen', ['Einstellungen, Benachrichtigungen', 'Einzeln ein- und ausschalten', 'Für Mitteilungen aufs Handy die Seite zuerst als App hinzufügen']],
  ]],
  ['Für den Admin', [
    ['admin-einladen', 'Einladen', ['Einstellungen, Konten und Einladungen', 'Link erstellen und verschicken']],
    ['admin-konten', 'Konten', ['Einstellungen, Konten und Einladungen', 'Konto antippen: bearbeiten']],
    ['admin-konto-loeschen', 'Konto löschen', ['Konto öffnen, ganz unten „Konto löschen“ gedrückt halten', 'Danach 7 Tage lang in der Liste wiederherstellbar']],
    ['admin-infoseite', 'Infoseiten', ['Einstellungen, zum Beispiel „Über die App“', 'Oben rechts „Bearbeiten“ antippen']],
  ], 'admin'],
];

const n = x => Math.round(x * 10) / 10;
const TAKT = 3000; // Dauer einer Geste; mehrere Gesten eines Bildes laufen nacheinander

/* Pfeil entlang eines Wegs: gerade oder als Bogen (b = [Mitte x, y, Radius x, y, Winkel von, bis]) */
function pfeil(x, y, x2, y2, { b = null, halten = false, punkt = true } = {}) {
  const grad = Math.PI / 180, k = 11;
  const w = b ? Math.atan2(b[3] * Math.cos(b[5] * grad), -b[2] * Math.sin(b[5] * grad)) : Math.atan2(y2 - y, x2 - x);
  const spitze = d => `${n(x2 - k * Math.cos(w + d))} ${n(y2 - k * Math.sin(w + d))}`;
  const weg = b ? `M${n(x)} ${n(y)}A${n(b[2])} ${n(b[3])} 0 0 1 ${n(x2)} ${n(y2)}` : `M${n(x)} ${n(y)}L${n(x2)} ${n(y2)}`;
  const linie = `${weg}M${spitze(0.6)}L${n(x2)} ${n(y2)}L${spitze(-0.6)}`;
  return `<path class="g-kontur" d="${linie}"/><path class="g-linie" d="${linie}"/><circle class="g-spur" cx="${n(x)}" cy="${n(y)}" r="13"/>`
    + (halten ? haltering(x, y, 20, 0.12, 0.38) : '')
    + (punkt ? `<circle class="g-punkt" r="13" cx="0" cy="0" transform="translate(${n(x)} ${n(y)})" data-weg="${weg}"${halten ? ' data-spaet' : ''}/>` : '');
}
/* Ring, der sich füllt, solange gehalten wird */
const haltering = (x, y, r, von, bis) => `<circle class="g-halten-grund" cx="${n(x)}" cy="${n(y)}" r="${r}"/><circle class="g-halten" cx="${n(x)}" cy="${n(y)}" r="${r}" pathLength="100" transform="rotate(-90 ${n(x)} ${n(y)})" data-von="${von}" data-bis="${bis}"/>`;

function geste(g) {
  // Ringe umschließen ihr Ziel, statt es zu verdecken
  if (g.t === 'tipp') {
    const r = g.r || 21;
    return `<circle class="g-ziel" cx="${g.x}" cy="${g.y}" r="${r}"/><circle class="g-welle" cx="${g.x}" cy="${g.y}" r="${r}"/>`
      + (g.pf ? `<path class="g-winkel" d="M${n(g.x - 3.5 * g.pf)} ${n(g.y - 7)}l${7 * g.pf} 7l${-7 * g.pf} 7"/>` : '');
  }
  if (g.t === 'ziel') {
    const form = `x="${g.l}" y="${g.o}" width="${g.w}" height="${g.h}" rx="${g.rx}"`;
    return `<rect class="g-ziel" ${form}/><rect class="g-welle g-eckig" ${form}/>`;
  }
  if (g.t === 'halten') return `<circle class="g-punkt" cx="${g.x}" cy="${g.y}" r="12"/>${haltering(g.x, g.y, 22, 0.12, 0.8)}`;
  if (g.t === 'zug') return pfeil(g.x, g.y, g.x2, g.y2, g);
  if (g.t === 'zwei') return pfeil(g.x + 20, g.y - 20, g.x + 72, g.y - 72) + pfeil(g.x - 20, g.y + 20, g.x - 72, g.y + 72);
  if (g.t === 'mitte') return `<path class="g-mitte-grund" d="M${g.x} ${g.y}V${g.y2}"/><path class="g-mitte" d="M${g.x} ${g.y}V${g.y2}"/>`;
  if (g.t === 'nr') return `<circle class="g-nr" cx="${g.x}" cy="${g.y}" r="11"/><text class="g-zahl" x="${g.x}" y="${g.y}">${g.n}</text>`;
  return '';
}

/* Alle Bewegungen eines Bildes laufen auf derselben Uhr und nur, solange es zu sehen ist */
function bewegen(figur, phasen) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return [];
  const dauer = phasen * TAKT, aus = [];
  const los = (el, bilder) => aus.push(el.animate(bilder, { duration: dauer, iterations: Infinity }));
  for (const gr of figur.querySelectorAll('[data-p]')) {
    const da = gr.dataset.p.split(',').map(Number), erste = da[0];
    // Stelle in der eigenen Geste (0…1) → Stelle im ganzen Ablauf
    const o = x => (erste + x) / phasen;
    if (da.length < phasen) {
      const an = [];
      for (let i = 0; i < phasen; i++) { const v = da.includes(i) ? 1 : 0; an.push({ offset: (i + 0.05) / phasen, opacity: v }, { offset: (i + 0.95) / phasen, opacity: v }); }
      los(gr, [{ offset: 0, opacity: an[0].opacity }, ...an, { offset: 1, opacity: an[an.length - 1].opacity }]);
    }
    const rahmen = (vorn, mitte, hinten) => [{ offset: 0, ...vorn }, ...mitte, { offset: 1, ...hinten }];
    for (const el of gr.querySelectorAll('.g-welle')) {
      const z = k => Number(el.getAttribute(k)), W = 9;
      const form = d => (el.classList.contains('g-eckig')
        ? { x: `${z('x') - d}px`, y: `${z('y') - d}px`, width: `${z('width') + 2 * d}px`, height: `${z('height') + 2 * d}px`, rx: `${z('rx') + d}px` }
        : { r: `${z('r') + d}px` });
      const klein = { ...form(0), opacity: 0 }, gross = { ...form(W), opacity: 0 };
      los(el, rahmen(klein, [{ offset: o(0.14), ...klein }, { offset: o(0.18), ...form(0), opacity: 0.9 }, { offset: o(0.62), ...gross }], gross));
    }
    for (const el of gr.querySelectorAll('.g-halten')) {
      const leer = { strokeDashoffset: 100 }, voll = { strokeDashoffset: 0 };
      los(el, rahmen(leer, [{ offset: o(Number(el.dataset.von)), ...leer }, { offset: o(Number(el.dataset.bis)), ...voll }, { offset: o(0.94), ...voll }], voll));
    }
    for (const el of gr.querySelectorAll('[data-weg]')) {
      const pfad = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      pfad.setAttribute('d', el.dataset.weg);
      const l = pfad.getTotalLength(), a = 'spaet' in el.dataset ? 0.4 : 0.16, b = 0.8, N = 16;
      const ort = t => { const q = pfad.getPointAtLength(l * t); return `translate(${n(q.x)}px, ${n(q.y)}px)`; };
      const sanft = t => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
      los(el, rahmen({ transform: ort(0), opacity: 1 }, [
        ...Array.from({ length: N + 1 }, (_, i) => ({ offset: o(a + (b - a) * i / N), transform: ort(sanft(i / N)), opacity: 1 })),
        { offset: o(0.88), transform: ort(1), opacity: 1 }, { offset: o(0.96), transform: ort(1), opacity: 0 }], { transform: ort(1), opacity: 0 }));
    }
  }
  return aus;
}
let sicht = null;
function beobachten(figur, phasen) {
  const laeufe = bewegen(figur, phasen);
  if (!laeufe.length || !('IntersectionObserver' in window)) return;
  sicht = sicht || new IntersectionObserver(l => { for (const e of l) for (const a of e.target.laeufe) if (e.isIntersecting) a.play(); else a.pause(); });
  figur.laeufe = laeufe;
  sicht.observe(figur);
}

function schritt(h, version, [bild, titel, punkte], springen) {
  const m = MASSE[bild], phasen = m.p || 1;
  const foto = (name, p) => h('img', { src: `assets/anleitung/${name}.webp?v=${version}`, alt: '', width: m.w, height: m.h, loading: 'lazy', decoding: 'async', 'data-p': p });
  const figur = h('div', { class: 'anl-bild', style: { aspectRatio: `${m.w} / ${m.h}` } }, h('div', {}, foto(bild, null)), m.b ? h('div', { class: 'anl-zweit' }, foto(m.b, null)) : null);
  if (m.b) figur.lastElementChild.dataset.p = '1'; // zweites Bild blendet sich zur zweiten Geste über das erste
  const gruppen = new Map();
  for (const g of m.g) { const k = [].concat(g.p || 0).join(); gruppen.set(k, (gruppen.get(k) || '') + geste(g)); }
  figur.insertAdjacentHTML('beforeend', `<svg viewBox="0 0 ${m.w} ${m.h}" aria-hidden="true">${[...gruppen].map(([k, v]) => `<g data-p="${k}"${m.b && k === '0' ? ' class="g-erst"' : ''}>${v}</g>`).join('')}</svg>`);
  beobachten(figur, phasen);
  return h('section', { class: 'anl-schritt', 'data-schritt': bild }, h('h3', { text: titel }), figur,
    h('ul', {}, ...punkte.map(p => {
      const { t, zu, link } = typeof p === 'string' ? { t: p } : p;
      const nr = /^(\d) (.*)/.exec(t);
      const text = h('span', { text: nr ? nr[2] : t });
      if (zu) text.append(' ', h('button', { type: 'button', class: 'anl-link', text: link, onclick: () => springen(zu) }));
      return nr ? h('li', { class: 'mit-nr' }, h('span', { class: 'anl-nr', text: nr[1] }), text) : h('li', {}, text);
    })));
}

/* h = Elementbauer aus app.js */
export function anleitungBauen(h, { admin, version, pfeilIcon }) {
  const el = h('div', { class: 'textseite-innen anleitung' }, h('h1', { text: 'Anleitung' }));
  /* Verweis: Zielkapitel öffnen und den Schritt nach oben holen */
  function springen(name) {
    const ziel = kapitel.find(k => k.namen.includes(name));
    if (!ziel) return;
    for (const a of kapitel) a.setzen(a === ziel, null);
    setTimeout(() => {
      const s = ziel.inhalt.querySelector(`[data-schritt="${name}"]`), sc = el.closest('.unterseite-scroll');
      if (s && sc) sc.scrollTo({ top: sc.scrollTop + s.getBoundingClientRect().top - sc.getBoundingClientRect().top - 16, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    }, 620);
  }
  const kapitel = KAPITEL.filter(k => !k[2] || admin).map(([titel, schritte], i) => {
    const inhalt = h('div', { class: 'anl-inhalt' });
    const huelle = h('div', { id: `anl-${i}`, hidden: true }, inhalt);
    const knopf = h('button', { type: 'button', 'aria-expanded': 'false', 'aria-controls': `anl-${i}` }, h('span', { text: titel }), h('span', { class: 'pfeil', icon: pfeilIcon }));
    const k = { knopf, inhalt, namen: schritte.map(s => s[0]), offen: false, setzen(auf, halten) {
      if (auf && !inhalt.firstChild) inhalt.append(...schritte.map(s => schritt(h, version, s, springen))); // Bilder erst beim Aufklappen
      k.offen = auf;
      klappen(huelle, auf, { zeilen: () => inhalt.children, malen: halten });
      knopf.setAttribute('aria-expanded', String(auf));
    } };
    el.append(h('section', { class: 'anl-kapitel' }, h('h2', {}, knopf), huelle));
    return k;
  });
  for (const k of kapitel) {
    k.knopf.addEventListener('click', () => {
      const auf = !k.offen;
      const vorher = k.knopf.getBoundingClientRect().top;
      // klappt ein Kapitel darüber zu, bleibt die angetippte Zeile unter dem Finger
      const sc = el.closest('.unterseite-scroll');
      const halten = () => { if (sc) sc.scrollTop += k.knopf.getBoundingClientRect().top - vorher; };
      for (const a of kapitel) a.setzen(a === k && auf, auf ? halten : null); // immer nur eines offen
    });
  }
  return el;
}
