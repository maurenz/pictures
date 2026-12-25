/* Anleitung in den Einstellungen: ausklappbare Kapitel mit Bildausschnitten der echten Oberfläche.
   Gesten (Punkte und Pfeile) liegen als SVG über dem Bild; ihre Lage steht in anleitung-bilder.json.
   Bilder und Lage neu erzeugen: python3 tools/anleitung/bilder.py */
import { klappen } from './bewegung.js';
import MASSE from './anleitung-bilder.json';

const KAPITEL = [
  ['Erste Schritte', [
    ['erste-app', 'Als App', ['iPhone: in Safari „Teilen“, dann „Zum Home-Bildschirm“', 'Danach über das Symbol öffnen']],
    ['erste-anmelden', 'Anmelden', ['Personensymbol unten rechts', 'E-Mail und Passwort eingeben']],
    ['erste-leiste', 'Leiste unten', ['1 Zeitstrahl', '2 Weltkugel', '3 Kacheln', '4 Album oder Route erstellen', '5 Einstellungen']],
  ]],
  ['Weltkugel', [
    ['globus-drehen', 'Drehen', ['Mit einem Finger ziehen']],
    ['globus-zoomen', 'Zoomen', ['Zwei Finger auseinander oder zusammen']],
    ['globus-punkt', 'Punkt antippen', ['Ein Album: öffnet sich direkt', 'Mehrere Alben: Liste erscheint']],
    ['globus-liste', 'Liste', ['Album antippen zum Öffnen', 'Am Kopf nach unten ziehen zum Schließen']],
    ['globus-neu', 'Neue Alben', ['Oranger Rand: noch nicht angesehen']],
    ['globus-zurueck', 'Zurück', ['Pfeil links: wieder ganze Weltkugel']],
  ]],
  ['Zeitstrahl und Kacheln', [
    ['zeit', 'Zeitstrahl', ['Neueste Alben oben', 'Eintrag antippen zum Öffnen', 'Oranger Punkt: noch nicht angesehen']],
    ['kacheln', 'Kacheln', ['Alle Fotos nach Album', 'Foto antippen: Album öffnet sich an dieser Stelle']],
  ]],
  ['Album ansehen', [
    ['album-blaettern', 'Blättern', ['Nach links oder rechts wischen']],
    ['album-zoomen', 'Zoomen', ['Zwei Finger auseinander', 'Loslassen: Foto springt zurück']],
    ['album-schliessen', 'Schließen', ['Foto nach unten ziehen']],
    ['album-info', 'Knöpfe oben', ['1 Infos zu Album und Foto', '2 Heller oder dunkler Hintergrund', '3 Foto teilen']],
  ]],
  ['Routen ansehen', [
    ['route-schalter', 'Umschalten', ['Knopf oben rechts: Alben oder Routen']],
    ['route-karte', 'Karte', ['Zwei Finger: vergrößern', 'Danach mit einem Finger verschieben']],
    ['route-stopps', 'Stopps', ['Seitlich wischen: nächster Stopp', 'Foto antippen: Album ansehen']],
  ]],
  ['Personen filtern', [
    ['person-logo', 'Auswahl öffnen', ['Logo oder Namen oben links antippen']],
    ['person-wahl', 'Person wählen', ['Nur Alben und Routen dieser Person', '„Alle“ hebt den Filter auf']],
  ]],
  ['Album erstellen', [
    ['neu-knopf', 'Beginnen', ['Orangen Kameraknopf antippen']],
    ['neu-album', 'Neues Album', ['Titel, Ort und Datum eintragen', 'Nach dem Erstellen Fotos hinzufügen']],
    ['album-fotos', 'Fotos hinzufügen', ['Mehrere Fotos auf einmal möglich', 'Doppelte werden übersprungen', 'Kreuz gedrückt halten: Foto löschen']],
    ['album-sortieren', 'Reihenfolge', ['Am Griff mit den sechs Punkten ziehen']],
    ['album-status', 'Status', ['1 Entwurf: noch nicht veröffentlicht', '2 Mit Link: nur über Freigabelinks', '3 Online: veröffentlicht']],
  ]],
  ['Route erstellen', [
    ['neu-route', 'Neue Route', ['Titel eintragen', 'Stopps mit Ort und Datum hinzufügen']],
    ['stopp-karte', 'Stopp', ['Verkehrsmittel und Album zuordnen', 'Sprechblase: Notiz hinzufügen', 'Kreuz gedrückt halten: Stopp entfernen']],
    ['stopp-sortieren', 'Reihenfolge', ['Nummer gedrückt halten', 'Dann nach oben oder unten ziehen']],
  ]],
  ['Teilen', [
    ['teilen-foto', 'Ein Foto', ['Teilen-Symbol oben rechts im Album', 'Öffnet das Teilen-Menü des Handys mit dem Link']],
    ['teilen-zeile', 'Album oder Route', ['Einstellungen, Alben oder Routen', 'Zeile nach links wischen, „Teilen“']],
    ['teilen-neu', 'Eigener Link für Alben „Mit Link“', ['Einstellungen, Freigaben, „+ Neuer Link“']],
    ['teilen-tabelle', 'Alben zuordnen', ['1 Haken setzen: Album gehört zum Link', '2 „Kopieren“ und den Link verschicken', '„Aktiv“ schaltet den Link ab', '„Neu erzeugen“ macht den alten ungültig']],
  ]],
  ['Löschen', [
    ['loeschen', 'Alben und Routen', ['Zeile nach links wischen', '„Löschen“ gedrückt halten, bis der Balken voll ist', 'Danach sechs Sekunden lang „Rückgängig“']],
  ]],
  ['Konto und Mitteilungen', [
    ['konto-nickname', 'Konto', ['Nickname, Passwort und E-Mail ändern']],
    ['konto-vergessen', 'Passwort vergessen', ['E-Mail eintragen, dann antippen', 'Der Link gilt eine Stunde']],
    ['konto-mitteilungen', 'Benachrichtigungen', ['Einzeln ein- und ausschalten', 'Mitteilungen am iPhone nur in der App vom Home-Bildschirm']],
  ]],
  ['Für den Admin', [
    ['admin-einladen', 'Einladen', ['Einstellungen, Konten und Einladungen', 'Link erstellen und verschicken']],
    ['admin-konten', 'Konten', ['Antippen: Konto bearbeiten', 'Nach links wischen, „Löschen“ gedrückt halten', 'Noch 7 Tage wiederherstellbar']],
    ['admin-infoseite', 'Infoseiten', ['Oben rechts „Bearbeiten“']],
  ], 'admin'],
];

const n = x => Math.round(x * 10) / 10;

/* Pfeil von (x,y) nach (x2,y2); der Punkt läuft die Strecke mit */
function pfeil(x, y, x2, y2, punkt = true, halten = false) {
  const w = Math.atan2(y2 - y, x2 - x), k = 11;
  const spitze = d => `${n(x2 - k * Math.cos(w + d))} ${n(y2 - k * Math.sin(w + d))}`;
  const linie = `M${n(x)} ${n(y)}L${n(x2)} ${n(y2)}M${spitze(0.6)}L${n(x2)} ${n(y2)}L${spitze(-0.6)}`;
  return `<path class="g-kontur" d="${linie}"/><path class="g-linie" d="${linie}"/>`
    + (halten ? `<circle class="g-halten" cx="${n(x)}" cy="${n(y)}" r="21"/>` : '')
    + (punkt ? `<circle class="g-spur" cx="${n(x)}" cy="${n(y)}" r="13"/><circle class="g-punkt g-laeuft" cx="${n(x)}" cy="${n(y)}" r="13" style="--dx:${n(x2 - x)}px;--dy:${n(y2 - y)}px"/>` : '');
}

function geste(g) {
  if (g.t === 'tipp') return `<circle class="g-welle" cx="${g.x}" cy="${g.y}" r="14"/><circle class="g-tipp" cx="${g.x}" cy="${g.y}" r="14"/>`;
  if (g.t === 'zug') return pfeil(g.x, g.y, g.x2, g.y2, true, g.halten);
  if (g.t === 'zwei') return pfeil(g.x + 20, g.y - 20, g.x + 72, g.y - 72) + pfeil(g.x - 20, g.y + 20, g.x - 72, g.y + 72);
  if (g.t === 'nr') return `<circle class="g-nr" cx="${g.x}" cy="${g.y}" r="11"/><text class="g-zahl" x="${g.x}" y="${g.y}">${g.n}</text>`;
  if (g.t === 'rahmen') return `<rect class="g-rahmen" x="${g.l}" y="${g.o}" width="${g.w}" height="${g.h}" rx="8"/>`;
  return '';
}

function schritt(h, version, [bild, titel, punkte]) {
  const m = MASSE[bild];
  const figur = h('div', { class: 'anl-bild', style: { aspectRatio: `${m.w} / ${m.h}` } },
    h('img', { src: `assets/anleitung/${bild}.webp?v=${version}`, alt: '', width: m.w, height: m.h, loading: 'lazy', decoding: 'async' }));
  figur.insertAdjacentHTML('beforeend', `<svg viewBox="0 0 ${m.w} ${m.h}" aria-hidden="true">${m.g.map(geste).join('')}</svg>`);
  return h('section', { class: 'anl-schritt' }, h('h3', { text: titel }), figur,
    h('ul', {}, ...punkte.map(p => {
      const nr = /^(\d) (.*)/.exec(p);
      return nr ? h('li', { class: 'mit-nr' }, h('span', { class: 'anl-nr', text: nr[1] }), h('span', { text: nr[2] })) : h('li', { text: p });
    })));
}

/* h = Elementbauer aus app.js */
export function anleitungBauen(h, { admin, version, pfeilIcon }) {
  const el = h('div', { class: 'textseite-innen anleitung' }, h('h1', { text: 'Anleitung' }));
  const kapitel = KAPITEL.filter(k => !k[2] || admin).map(([titel, schritte], i) => {
    const inhalt = h('div', { class: 'anl-inhalt' });
    const huelle = h('div', { id: `anl-${i}`, hidden: true }, inhalt);
    const knopf = h('button', { type: 'button', 'aria-expanded': 'false', 'aria-controls': `anl-${i}` }, h('span', { text: titel }), h('span', { class: 'pfeil', icon: pfeilIcon }));
    const k = { knopf, offen: false, setzen(auf, halten) {
      if (auf && !inhalt.firstChild) inhalt.append(...schritte.map(s => schritt(h, version, s))); // Bilder erst beim Aufklappen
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
