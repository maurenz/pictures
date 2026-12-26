/* ==================================================================
   WEIHNACHTEN 2026 · vorübergehend
   Wer nicht angemeldet ist, sieht zuerst nur ein großes Geschenk. Von unten nach oben ziehen:
   das Geschenk wird größer, der Deckel fliegt nach oben, die Schachtel fährt nach unten und
   dazwischen erscheint die Website. Ab dem oberen Drittel öffnet Loslassen das Geschenk.

   Rückbau: alles steckt in src/geschenk.js, src/geschenk.css, der Zeile
   `import { geschenkZeigen } …` plus dem Aufruf in src/app.js und einer Zeile in build.sh
   (alle mit „WEIHNACHTEN 2026“ markiert). Stand davor: Branch „vor-weihnachtsgeschenk“ auf GitHub.
   ================================================================== */

// Deckel mit Schleife (Breite 240, Unterkante = Naht) und Schachtel (Oberkante = Naht)
const DECKEL = `<svg viewBox="0 0 240 124" aria-hidden="true">
  <path class="band" d="M120 84c-10-26-30-48-52-46-17 2-20 22-4 33 14 9 38 12 56 13zM120 84c10-26 30-48 52-46 17 2 20 22 4 33-14 9-38 12-56 13z"/>
  <path class="linie" d="M120 84c-10-26-30-48-52-46-17 2-20 22-4 33 14 9 38 12 56 13zM120 84c10-26 30-48 52-46 17 2 20 22 4 33-14 9-38 12-56 13z"/>
  <rect class="flaeche" x="2" y="84" width="236" height="38" rx="5"/>
  <rect class="band" x="106" y="84" width="28" height="38"/>
  <rect class="linie" x="2" y="84" width="236" height="38" rx="5"/>
  <circle class="knoten" cx="120" cy="82" r="9"/>
</svg>`;
const SCHACHTEL = `<svg viewBox="0 0 240 200" aria-hidden="true">
  <rect class="flaeche" x="14" y="1" width="212" height="196" rx="4"/>
  <rect class="band" x="106" y="1" width="28" height="196"/>
  <rect class="linie" x="14" y="1" width="212" height="196" rx="4"/>
</svg>`;

// Sperre: vor diesem Zeitpunkt zeigt das geöffnete Geschenk nur „Verfügbar ab 24.“ und schließt sich wieder.
// Danach öffnet es ganz normal (keine Änderung nötig).
const FREI_AB = Date.parse('2026-12-24T18:00:00+01:00');
const gesperrt = () => Date.now() < FREI_AB;

function element(tag, klasse, html) {
  const el = document.createElement(tag);
  if (klasse) el.className = klasse;
  if (html) el.innerHTML = html; // nur die festen Grafiken oben, keine Daten
  return el;
}

export function geschenkZeigen() {
  let angemeldet = false, schonOffen = false;
  try {
    angemeldet = !!localStorage.getItem('besitzer');
    schonOffen = sessionStorage.getItem('geschenkOffen') === '1';
  } catch { /* privat: trotzdem zeigen */ }
  if (angemeldet || schonOffen || !document.body) return;

  const ruhig = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // weiße Flächen und Zeichnungen getrennt: sonst verdeckt die Fläche der einen Hälfte beim Wackeln die andere
  const grundOben = element('div', 'geschenk-teil geschenk-oben grund');
  const grundUnten = element('div', 'geschenk-teil geschenk-unten grund');
  const oben = element('div', 'geschenk-teil geschenk-oben');
  const unten = element('div', 'geschenk-teil geschenk-unten');
  const deckel = element('div', 'geschenk-deckel', DECKEL);
  const schachtel = element('div', 'geschenk-schachtel', SCHACHTEL);
  oben.append(deckel);
  unten.append(schachtel);
  const hinweis = element('p', 'geschenk-hinweis');
  hinweis.textContent = 'Zum Öffnen von unten nach oben ziehen';
  const knopf = element('button', 'geschenk-knopf');
  knopf.type = 'button';
  knopf.setAttribute('aria-label', 'Geschenk öffnen');
  // zweiter Screen zwischen Deckel und Schachtel, solange gesperrt
  const bald = element('div', 'geschenk-bald');
  bald.innerHTML = '<p class="bald-vor">Verfügbar ab</p><p class="bald-zahl">24<span>.</span></p><p class="bald-nach">Dezember, 18 Uhr</p>';
  bald.setAttribute('aria-hidden', 'true');
  const el = element('div', 'geschenk');
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-label', gesperrt() ? 'Ein Geschenk, verfügbar ab 24. Dezember, 18 Uhr' : 'Ein Geschenk');
  el.append(bald, grundOben, grundUnten, unten, oben, hinweis, knopf);
  el.classList.toggle('mit-bald', gesperrt());
  document.body.append(el);
  document.documentElement.classList.add('mit-geschenk');

  // Naht so legen, dass das ganze Geschenk mittig steht
  const masse = () => {
    const b = Math.min(innerWidth * 0.68, 340, innerHeight * 0.42);
    const hDeckel = b * 124 / 240, hSchachtel = b * 200 / 240;
    el.style.setProperty('--breite', `${b}px`);
    el.style.setProperty('--naht', `${Math.round(innerHeight / 2 - (hSchachtel - hDeckel) / 2)}px`);
  };
  masse();
  addEventListener('resize', masse);

  let p = 0, start = null, weg = false;
  const setzen = (wert, weich) => {
    p = wert;
    el.classList.toggle('weich', !!weich);
    el.style.setProperty('--p', p.toFixed(4));
  };

  // kleiner Hinweis-Wackler, wenn nicht im unteren Drittel begonnen wurde
  const wackeln = () => {
    if (ruhig) return;
    el.classList.remove('wackelt');
    void el.offsetWidth;
    el.classList.add('wackelt');
  };

  const oeffnen = () => {
    if (weg) return;
    if (gesperrt()) {
      // noch zu früh: kurz hineinschauen lassen, dann wieder zu
      setzen(1, true);
      setTimeout(() => { if (!start) setzen(0, true); }, 2200);
      return;
    }
    weg = true;
    try { sessionStorage.setItem('geschenkOffen', '1'); } catch { /* egal */ }
    el.classList.add('auf');
    setzen(1, true);
    document.documentElement.classList.remove('mit-geschenk');
    setTimeout(() => { el.remove(); removeEventListener('resize', masse); }, ruhig ? 0 : 650);
  };

  el.addEventListener('pointerdown', e => {
    if (weg || (e.pointerType === 'mouse' && e.button !== 0)) return;
    // im unteren Drittel beginnen, sonst reicht der Weg nicht
    if (e.clientY < innerHeight * 2 / 3) { wackeln(); return; }
    start = { y: e.clientY, id: e.pointerId };
    el.classList.toggle('mit-bald', gesperrt());
    el.setPointerCapture(e.pointerId);
    el.classList.add('zieht');
  });
  el.addEventListener('pointermove', e => {
    if (!start || e.pointerId !== start.id) return;
    const ziel = innerHeight / 3;
    setzen(Math.max(0, Math.min(1, (start.y - e.clientY) / Math.max(1, start.y - ziel))), false);
  });
  const los = e => {
    if (!start || e.pointerId !== start.id) return;
    start = null;
    el.classList.remove('zieht');
    if (e.type === 'pointerup' && e.clientY <= innerHeight / 3 && !el.classList.contains('mit-bald')) oeffnen();
    else setzen(0, true); // zurückfedern (oder noch gesperrt)
  };
  el.addEventListener('pointerup', los);
  el.addEventListener('pointercancel', los);
  // Tastatur und Bildschirmleser: Knopf öffnet direkt
  const tasteOeffnen = () => { el.classList.toggle('mit-bald', gesperrt()); oeffnen(); };
  knopf.addEventListener('click', e => { if (e.detail === 0) tasteOeffnen(); });
  knopf.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tasteOeffnen(); } });
}
