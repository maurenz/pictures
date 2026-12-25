/* Bewegungen, die Website (app.js) und Verwaltung (verwaltung.js) gemeinsam nutzen.
   Federn werden in JavaScript gerechnet statt mit CSS linear(): in Safari ruckeln solche Kurven,
   und nur so lässt sich eine laufende Bewegung mit dem Finger auffangen und mit ihrem Tempo weiterführen. */

const RUHIG = matchMedia('(prefers-reduced-motion: reduce)');
const ruhig = () => RUHIG.matches;
const warte = ms => new Promise(ok => setTimeout(ok, ms));

/* ---------- Feder ---------- */

const laufend = new Set();
let bild = 0, letzte = 0;
function takt(jetzt) {
  const dt = Math.min(0.034, Math.max(0.001, (jetzt - letzte) / 1000));
  letzte = jetzt;
  for (const f of [...laufend]) f.schritt(dt);
  bild = laufend.size ? requestAnimationFrame(takt) : 0;
}

/* malen(x) wird bei jedem Bild gerufen. k = Härte, z = Dämpfung (1 = ohne Überschwingen), v = Anfangstempo je Sekunde */
export function feder(malen, anfang = 0) {
  const f = {
    x: anfang, v: 0, ziel: anfang, k: 300, d: 35, rest: 0.4, fertig: null, lauf: 0,
    setze(x) { laufend.delete(f); f.lauf++; f.fertig = null; f.v = 0; f.x = f.ziel = x; malen(x); },
    halt() { laufend.delete(f); f.lauf++; f.fertig = null; f.v = 0; return f.x; },
    nach(ziel, { k = 300, z = 1, v, rest = 0.4, fertig = null } = {}) {
      const lauf = ++f.lauf;
      Object.assign(f, { ziel, k, d: 2 * z * Math.sqrt(k), rest, fertig });
      if (v !== undefined) f.v = v;
      if (ruhig()) { laufend.delete(f); f.v = 0; f.x = ziel; malen(ziel); setTimeout(() => { if (f.lauf === lauf && fertig) fertig(); }, 0); return; }
      if (!laufend.has(f)) laufend.add(f);
      if (!bild) { letzte = performance.now(); bild = requestAnimationFrame(takt); }
    },
    schritt(dt) {
      if (!laufend.has(f)) return;
      const n = Math.ceil(dt / 0.004), t = dt / n;
      for (let i = 0; i < n; i++) { f.v += (f.k * (f.ziel - f.x) - f.d * f.v) * t; f.x += f.v * t; }
      if (Math.abs(f.ziel - f.x) < f.rest && Math.abs(f.v) < f.rest * 40) {
        laufend.delete(f);
        f.v = 0; f.x = f.ziel;
        malen(f.x);
        const fertig = f.fertig;
        f.fertig = null;
        if (fertig) fertig();
      } else malen(f.x);
    },
  };
  return f;
}

/* Widerstand jenseits der Grenze: je weiter gezogen, desto weniger kommt an (wie bei iOS) */
export const gummi = (x, mass) => Math.sign(x) * (1 - 1 / (Math.abs(x) * 0.55 / mass + 1)) * mass;

/* Tempo des Fingers aus den letzten Zehntelsekunden, in Pixeln je Sekunde */
export function tempoMesser() {
  let p = [];
  return {
    neu(x) { const t = performance.now(); p.push([t, x]); while (p.length > 2 && t - p[0][0] > 90) p.shift(); },
    wert() {
      if (p.length < 2) return 0;
      const a = p[0], b = p[p.length - 1];
      return performance.now() - b[0] > 80 ? 0 : (b[1] - a[1]) / Math.max(8, b[0] - a[0]) * 1000;
    },
  };
}

/* ---------- Knopf wird zum Ladekreis, der Kreis zum Haken ---------- */

const RING = '<svg viewBox="0 0 52 52" aria-hidden="true"><circle class="r-grund" cx="26" cy="26" r="24.5"/><circle class="r-bogen" cx="26" cy="26" r="24.5" pathLength="100"/><path class="r-haken" pathLength="100" d="M17.5 26.8 23.4 32.6 34.8 20.6"/><path class="r-fehler" d="M26 17.5v11M26 34v.1"/></svg>';

/* Führt arbeit() aus und zeigt den Ablauf am Knopf. Kehrt erst zurück, wenn der Haken mindestens eine halbe Sekunde
   stand (oder der Knopf nach einem Fehler wieder da ist). bleibt: Haken stehen lassen, weil die Seite gleich wechselt. */
export async function mitRing(knopf, arbeit, { bleibt = false } = {}) {
  if (knopf.dataset.ring) return undefined;
  const stil = getComputedStyle(knopf), rand = parseFloat(stil.borderLeftWidth) || 0;
  const w = knopf.offsetWidth, hoch = knopf.offsetHeight, kreis = Math.min(52, hoch);
  const form = document.createElement('span');
  form.className = 'rk';
  form.innerHTML = RING;
  Object.assign(form.style, { inset: `${-rand}px`, borderRadius: stil.borderRadius, background: stil.backgroundColor, border: `${rand}px solid ${stil.borderLeftColor}` });
  const eng = () => { const x = (w - kreis) / 2 - rand, y = (hoch - kreis) / 2 - rand; form.style.inset = `${y}px ${x}px`; form.style.borderRadius = '99px'; };
  knopf.append(form);
  void form.offsetWidth;
  knopf.dataset.ring = 'laeuft';
  knopf.setAttribute('aria-busy', 'true');
  eng();
  const seit = performance.now();
  let ergebnis, fehler = null;
  try { ergebnis = await arbeit(); } catch (err) { fehler = err || new Error('Fehler'); }
  // kurze Vorgänge trotzdem lesbar machen, sonst flackert der Ring nur
  await warte(Math.max(0, 700 - (performance.now() - seit)));
  knopf.dataset.ring = fehler ? 'fehler' : 'fertig';
  await warte(fehler ? 650 : 1050); // Haken: 0,45 s zeichnen, dann mindestens 0,5 s stehen
  if (bleibt && !fehler) return ergebnis;
  knopf.dataset.ring = 'zurueck';
  form.style.inset = `${-rand}px`;
  form.style.borderRadius = stil.borderRadius;
  await warte(ruhig() ? 0 : 280);
  form.remove();
  delete knopf.dataset.ring;
  knopf.removeAttribute('aria-busy');
  if (fehler) throw fehler;
  return ergebnis;
}

/* Kleiner Ring für Kacheln beim Hochladen: füllt sich mit dem Fortschritt, wird zum grünen Haken */
export function fortschrittRing() {
  const el = document.createElement('span');
  el.className = 'f-ring';
  el.innerHTML = RING;
  el.dataset.stand = 'wartet';
  return { el, stand(s) { el.dataset.stand = s; }, wert(p) { el.dataset.stand = 'laedt'; el.querySelector('.r-bogen').style.strokeDashoffset = String(100 - 100 * p); } };
}

/* ---------- Schalter: tippen oder ziehen, das Symbol im Knopf dreht sich ins andere ---------- */

const SI = 'viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"';
const SCHALTER_ICON = {
  sonne: `<svg ${SI}><circle cx="12" cy="12" r="4"/><path d="M12 3.2v2M12 18.8v2M3.2 12h2M18.8 12h2M5.8 5.8l1.4 1.4M16.8 16.8l1.4 1.4M18.2 5.8l-1.4 1.4M7.200 16.8l-1.400 1.4"/></svg>`,
  mond: `<svg ${SI}><path d="M19 14.200A7.800 7.800 0 0 1 9.800 5a7.800 7.800 0 1 0 9.200 9.200Z"/></svg>`,
};

/* Benachrichtigungen: je Schalter ein eigenes Symbol; aus = dasselbe Symbol durchgestrichen */
const THEMA = {
  handy: '<rect x="7.500" y="3.500" width="9" height="17" rx="2"/><path d="M4 9v6M20 9v6M11 17.800h2"/>',
  zahl: '<path d="M13.500 5H7a2.500 2.500 0 0 0-2.500 2.500V17A2.500 2.500 0 0 0 7 19.500h9.500A2.500 2.500 0 0 0 19 17v-6.500"/><circle cx="18" cy="6" r="2.600" fill="currentColor"/>',
  brief: '<rect x="3.500" y="6" width="17" height="12.500" rx="2"/><path d="m4.200 7.500 7.800 6 7.800-6"/>',
  woche: '<rect x="4" y="5.500" width="16" height="14.500" rx="2"/><path d="M4 10h16M8.500 3.500v3.500M15.500 3.500v3.500M8 14.800h8"/>',
  ort: '<path d="M12 21c-4.300-4.700-6.300-8-6.300-11a6.300 6.300 0 0 1 12.600 0c0 3-2 6.300-6.300 11Z"/><circle cx="12" cy="10" r="2.200"/>',
  person: '<circle cx="10" cy="8" r="3.500"/><path d="M3.500 19.500c.8-3.700 3.300-5.500 6.500-5.500s5.700 1.800 6.500 5.500M19 7v6M16 10h6"/>',
  eigen: '<circle cx="10" cy="8" r="3.500"/><path d="M3.500 19.500c.8-3.700 3.300-5.500 6.500-5.500 1.500 0 2.800.4 3.900 1.100M15.500 17.500l2 2 4-4.500"/>',
};
for (const [k, v] of Object.entries(THEMA)) {
  SCHALTER_ICON[k] = `<svg ${SI}>${v}</svg>`;
  SCHALTER_ICON[`${k}Aus`] = `<svg ${SI}>${v}<path d="M4 4l16 16" stroke="#fff" stroke-width="5"/><path d="M4 4l16 16"/></svg>`;
}

/* bahn: leeres Element. lies() → aktueller Stand, umlegen(an) nach dem Ziehen. Rückgabe: neu() gleitet zum Stand von lies().
   fluechtig: Symbol erscheint erst durch zeigen() und verschwindet nach fünf Sekunden wieder */
export function ziehSchalter(bahn, { an, aus, lies, umlegen, fluechtig = false }) {
  bahn.classList.add('zs');
  if (fluechtig) bahn.classList.add('fluechtig');
  bahn.innerHTML = `<span class="zs-farbe"></span><span class="zs-knopf"><span class="zs-i">${SCHALTER_ICON[aus]}</span><span class="zs-i">${SCHALTER_ICON[an]}</span></span>`;
  const [farbe, knopf] = bahn.children, [iAus, iAn] = knopf.children, WEG = 22;
  const klemme = (x, a, b) => Math.max(a, Math.min(b, x));
  const f = feder(p => {
    const q = klemme(p, 0, 1);
    knopf.style.transform = `translateX(${(p * WEG).toFixed(2)}px)`;
    farbe.style.opacity = q;
    iAus.style.opacity = klemme(1 - q * 2, 0, 1);
    iAus.style.transform = `rotate(${q * 120}deg) scale(${1 - q * 0.5})`;
    iAn.style.opacity = klemme(q * 2 - 1, 0, 1);
    iAn.style.transform = `rotate(${(q - 1) * 120}deg) scale(${0.5 + q * 0.5})`;
  }, lies() ? 1 : 0);
  f.setze(f.x);
  const neu = () => f.nach(lies() ? 1 : 0, { k: 420, z: 0.72, rest: 0.004 });
  let zug = null, gezogen = false;
  bahn.addEventListener('pointerdown', e => {
    if (e.button > 0) return;
    gezogen = false;
    zug = { x: e.clientX, p: f.x, id: e.pointerId, t: tempoMesser() };
    bahn.classList.add('fasst');
  });
  bahn.addEventListener('pointermove', e => {
    if (!zug || e.pointerId !== zug.id) return;
    const dx = e.clientX - zug.x;
    if (!gezogen && Math.abs(dx) < 4) return;
    if (!gezogen) { gezogen = true; try { bahn.setPointerCapture(e.pointerId); } catch { /* egal */ } }
    zug.t.neu(e.clientX);
    const p = zug.p + dx / WEG;
    f.setze(p < 0 ? gummi(p, 0.25) : p > 1 ? 1 + gummi(p - 1, 0.25) : p);
  });
  const ende = e => {
    if (!zug || e.pointerId !== zug.id) return;
    const v = zug.t.wert();
    zug = null;
    bahn.classList.remove('fasst');
    if (!gezogen) return; // Tipp: das übernimmt der Klick
    const ziel = Math.abs(v) > 250 ? v > 0 : f.x > 0.5;
    if (e.type === 'pointerup' && ziel !== !!lies()) umlegen(ziel);
    neu();
    setTimeout(() => { gezogen = false; }, 0);
  };
  bahn.addEventListener('pointerup', ende);
  bahn.addEventListener('pointercancel', ende);
  // nach dem Ziehen folgt noch ein Klick: er würde gleich wieder umschalten
  bahn.addEventListener('click', e => { if (gezogen) { e.preventDefault(); e.stopPropagation(); } }, true);
  let uhr = 0;
  const zeigen = () => { bahn.classList.add('zeigt'); clearTimeout(uhr); uhr = setTimeout(() => bahn.classList.remove('zeigt'), 5000); };
  return { neu, zeigen, feder: f };
}

/* ---------- Auswahl: die Fläche streckt sich zum Ziel, das Ende zieht schnell nach ---------- */

export function segmentFlaeche(segment) {
  const felder = [...segment.querySelectorAll('label')], n = felder.length;
  const el = document.createElement('span');
  el.className = 'segment-flaeche';
  segment.prepend(el);
  const i0 = Math.max(0, felder.findIndex(l => l.classList.contains('an')));
  const links = feder(x => { el.style.left = `${x}%`; }, 0), rechts = feder(x => { el.style.right = `${100 - x}%`; }, 0);
  links.setze(i0 * 100 / n);
  rechts.setze((i0 + 1) * 100 / n);
  return () => {
    const i = felder.findIndex(l => l.classList.contains('an'));
    const l = i * 100 / n, r = (i + 1) * 100 / n, nachRechts = l > links.ziel;
    const vorn = { k: 900, z: 1, rest: 0.05 }, hinten = { k: 420, z: 0.95, rest: 0.05 };
    links.nach(l, nachRechts ? hinten : vorn);
    rechts.nach(r, nachRechts ? vorn : hinten);
  };
}

/* ---------- Gedrückt halten ---------- */

/* Nach dem Auslösen liegt der Finger noch auf: das Loslassen darf nicht antippen, was inzwischen darunter gerutscht ist */
function klickSchlucken() {
  const weg = e => { e.preventDefault(); e.stopPropagation(); };
  const ende = () => { for (const t of ['pointerup', 'pointercancel']) removeEventListener(t, ende, true); setTimeout(() => removeEventListener('click', weg, true), 350); };
  addEventListener('click', weg, true);
  for (const t of ['pointerup', 'pointercancel']) addEventListener(t, ende, true);
}

/* Ruft fertig() erst nach der ganzen Dauer; vorher losgelassen → abbruch(kurz) */
export function gedrueckt(el, dauer, { start, fertig, abbruch }) {
  let timer = 0, seit = 0, id = null;
  el.classList.add('haltbar');
  const ab = () => {
    if (!timer) return;
    clearTimeout(timer);
    timer = 0; id = null;
    abbruch(performance.now() - seit < 260);
  };
  el.addEventListener('pointerdown', e => {
    if (e.button > 0 || timer || el.disabled) return;
    seit = performance.now(); id = e.pointerId;
    try { el.setPointerCapture(e.pointerId); } catch { /* egal */ }
    start();
    timer = setTimeout(() => { timer = 0; id = null; if (navigator.vibrate) navigator.vibrate(18); klickSchlucken(); fertig(); }, dauer);
  });
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(t, e => { if (e.pointerId === id) ab(); });
  el.addEventListener('contextmenu', e => e.preventDefault());
}

/* Symbolknopf: ein Kreis füllt sich, solange gedrückt wird. Kurzer Tipp → hinweis(); Tastatur → Rückfrage */
export function halteSymbol(knopf, dauer, tat, hinweis, frage) {
  knopf.insertAdjacentHTML('beforeend', '<svg class="h-kreis" viewBox="0 0 52 52" aria-hidden="true"><circle cx="26" cy="26" r="24" pathLength="100"/></svg>');
  const kreis = knopf.lastElementChild.firstElementChild;
  gedrueckt(knopf, dauer, {
    start() { knopf.classList.add('haelt'); kreis.style.transition = `stroke-dashoffset ${dauer}ms linear`; kreis.style.strokeDashoffset = '0'; },
    abbruch(kurz) { knopf.classList.remove('haelt'); kreis.style.transition = 'stroke-dashoffset .2s ease'; kreis.style.strokeDashoffset = '100'; if (kurz) hinweis(); },
    fertig() { knopf.classList.remove('haelt'); kreis.style.transition = 'none'; kreis.style.strokeDashoffset = '100'; tat(); },
  });
  knopf.addEventListener('click', e => { if (e.detail === 0 && confirm(frage)) tat(); });
}

/* Balken, der sich beim Halten von links nach rechts rot füllt. inhalt: Elemente (Symbol, Text) → doppelt, weiß auf Rot und rot auf Weiß */
export function halteBalken(knopf, inhalt) {
  const grund = document.createElement('span'), voll = document.createElement('span');
  grund.className = 'hb-lage'; voll.className = 'hb-lage hb-voll';
  voll.setAttribute('aria-hidden', 'true');
  grund.append(...inhalt()); voll.append(...inhalt());
  knopf.append(grund, voll);
  return {
    fuellen(ms) { voll.style.transition = 'none'; voll.style.clipPath = 'inset(0 100% 0 0)'; void voll.offsetWidth; voll.style.transition = `clip-path ${ms}ms linear`; voll.style.clipPath = 'inset(0 0% 0 0)'; },
    leeren() { voll.style.clipPath = getComputedStyle(voll).clipPath; void voll.offsetWidth; voll.style.transition = 'clip-path .24s ease-out'; voll.style.clipPath = 'inset(0 100% 0 0)'; },
    zurueck() { voll.style.transition = voll.style.clipPath = ''; },
  };
}

/* ---------- Blatt von unten ---------- */

/* Federt hoch, folgt dem Finger, gibt oben wie ein Gummiband nach, lässt sich mit einem Schnipser wegwerfen.
   zu(v): der Aufrufer räumt seinen Zustand auf und ruft raus(). scroller: Liste, die zuerst selbst scrollt. */
export function blattFeder(blatt, { zu, scroller = null, malen = null, griffe = [blatt] }) {
  const hoch = () => blatt.offsetHeight + 24;
  const f = feder(malen || (y => { blatt.style.transform = Math.abs(y) > 0.01 ? `translateY(${y.toFixed(1)}px)` : ''; }));
  blatt.classList.add('gefedert');
  let start = null, dy = 0, zieht = false, gehend = false, t = null;
  const los = e => {
    if (e.touches.length !== 1 || gehend) { start = null; return; }
    const s = scroller && scroller();
    if (s && s.contains(e.target) && s.scrollTop > 0) { start = null; return; } // Liste steht nicht oben: sie scrollt
    start = { y: e.touches[0].clientY, x: e.touches[0].clientX, basis: f.x, liste: !!s && s.contains(e.target) && s.scrollHeight > s.clientHeight + 1 };
    zieht = false; dy = 0; t = tempoMesser();
  };
  const weg = e => {
    if (!start) return;
    const y = e.touches[0].clientY - start.y;
    if (!zieht) {
      if (Math.abs(y) < 6) return;
      if (Math.abs(e.touches[0].clientX - start.x) > Math.abs(y) || (y < 0 && start.liste)) { start = null; return; }
      zieht = true;
      f.halt();
    }
    if (e.cancelable) e.preventDefault();
    e.stopPropagation();
    dy = start.basis + y;
    t.neu(y);
    f.setze(dy < 0 ? gummi(dy, 90) : dy);
  };
  const ende = e => {
    if (!start) return;
    const war = zieht;
    start = null; zieht = false;
    if (!war) return;
    const v = t.wert();
    if (e.type === 'touchend' && dy > 0 && v > -150 && (dy > Math.min(130, blatt.offsetHeight * 0.35) || v > 480)) zu(v);
    else f.nach(0, { k: 300, z: 0.62, v: Math.max(-900, Math.min(900, v)) });
  };
  for (const g of griffe) {
    g.addEventListener('touchstart', los, { passive: true });
    g.addEventListener('touchmove', weg, { passive: false });
    g.addEventListener('touchend', ende);
    g.addEventListener('touchcancel', ende);
  }
  return {
    f, unten() { gehend = false; f.setze(hoch()); },
    auf() { gehend = false; f.nach(0, { k: 210, z: 0.74 }); },
    raus(v = 0, fertig) { gehend = true; f.nach(hoch(), { k: 260, z: 1, v: Math.max(0, v), rest: 2, fertig }); },
  };
}

/* Inhalt kommt kurz versetzt nach */
export function staffeln(liste, { ab = 60, schritt = 38, weit = 16, dauer = 380, hoechstens = 10 } = {}) {
  if (ruhig()) return;
  [...liste].slice(0, hoechstens).forEach((el, i) => el.animate(
    [{ opacity: 0, transform: `translateY(${weit}px)` }, { opacity: 1, transform: 'none' }],
    { duration: dauer, delay: ab + i * schritt, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' }));
}

/* ---------- Aufklappen: Höhe wächst, die Zeilen folgen ---------- */

/* huelle: Element ohne eigenen Innenabstand, wird per hidden versteckt. luecke: Abstand (gap) des umgebenden Rasters */
export function klappen(huelle, auf, { zeilen = null, luecke = 0, malen = null } = {}) {
  const k = huelle.klapp || (huelle.klapp = feder(x => {
    huelle.style.height = `${Math.max(0, x)}px`;
    if (huelle.klappLuecke) huelle.style.marginTop = `${-huelle.klappLuecke * (1 - Math.min(1, x / Math.max(1, huelle.klappVoll)))}px`;
    if (huelle.klappMalen) huelle.klappMalen();
  }, 0));
  huelle.klappMalen = malen;
  huelle.klappLuecke = luecke;
  const frei = () => { huelle.style.height = huelle.style.marginTop = huelle.style.overflow = ''; };
  if (auf === (huelle.dataset.auf === '1')) return;
  huelle.dataset.auf = auf ? '1' : '';
  if (auf) {
    const von = huelle.hidden ? 0 : huelle.offsetHeight;
    huelle.hidden = false;
    huelle.style.height = '';
    huelle.klappVoll = huelle.scrollHeight;
    huelle.style.overflow = 'hidden';
    k.setze(von);
    k.nach(huelle.klappVoll, { k: 230, z: 1, rest: 0.6, fertig: frei });
    staffeln(zeilen ? zeilen() : huelle.children, { ab: 70, schritt: 50, weit: -10, hoechstens: 8 });
  } else {
    huelle.klappVoll = huelle.offsetHeight;
    huelle.style.overflow = 'hidden';
    k.setze(huelle.offsetHeight);
    k.nach(0, { k: 300, z: 1, rest: 0.6, fertig() { huelle.hidden = true; frei(); } });
  }
}

/* ---------- Nachbarn rutschen: Elemente gleiten von ihrer alten an die neue Stelle ---------- */

export function rutschen(elemente, aendern, dauer = 260) {
  const vorher = new Map([...elemente].map(el => [el, el.getBoundingClientRect()]));
  aendern();
  if (ruhig()) return;
  for (const [el, a] of vorher) {
    if (!el.isConnected) continue;
    if (el.rutscht) el.rutscht.cancel();
    const b = el.getBoundingClientRect(), dx = a.left - b.left, dy = a.top - b.top;
    if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) continue;
    el.rutscht = el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: dauer, easing: 'cubic-bezier(.2,.8,.2,1)' });
  }
}

/* ---------- Symbolknöpfe ---------- */

/* Umriss läuft einmal nach */
export function linieZeichnen(knopf) {
  if (ruhig()) return;
  for (const p of knopf.querySelectorAll('path, circle')) {
    const l = p.getTotalLength ? p.getTotalLength() + 0.5 : 60;
    p.animate([{ strokeDasharray: `${l} ${l}`, strokeDashoffset: l }, { strokeDasharray: `${l} ${l}`, strokeDashoffset: 0 }], { duration: 620, easing: 'cubic-bezier(.4,0,.2,1)' });
  }
}

/* Zurück-Pfeil zieht kurz nach links */
export function pfeilZieht(knopf) {
  const svg = knopf.querySelector('svg');
  if (!svg || ruhig()) return;
  const f = feder(x => { svg.style.transform = x ? `translateX(${x.toFixed(1)}px)` : ''; }, 0);
  f.nach(0, { k: 420, z: 0.42, v: -330, rest: 0.2 });
}

/* Symbol wird kurz zum Haken und wieder zurück */
export function zumHaken(knopf) {
  if (knopf.classList.contains('bestaetigt')) return;
  knopf.insertAdjacentHTML('beforeend', '<svg class="b-haken" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path pathLength="100" d="M5.5 12.8l4.300 4.200 8.700-9.500"/></svg>');
  const haken = knopf.lastElementChild;
  void knopf.offsetWidth;
  knopf.classList.add('bestaetigt');
  setTimeout(() => { knopf.classList.remove('bestaetigt'); setTimeout(() => haken.remove(), 260); }, 1500);
}

/* ---------- Passwortfeld mit Auge: Klartext nur, solange das Auge gedrückt ist ---------- */

export function mitAuge(feld) {
  const huelle = document.createElement('div'), auge = document.createElement('button');
  huelle.className = 'pw-feld';
  auge.type = 'button';
  auge.className = 'pw-auge';
  auge.setAttribute('aria-label', 'Passwort anzeigen, solange gedrückt');
  auge.innerHTML = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.800 12S6.200 5.800 12 5.800 21.200 12 21.200 12 17.800 18.200 12 18.200 2.800 12 2.800 12Z"/><circle cx="12" cy="12" r="3"/></svg>';
  huelle.append(feld, auge);
  const zeigen = an => {
    const typ = an ? 'text' : 'password';
    if (feld.type === typ) return;
    const [a, b] = [feld.selectionStart, feld.selectionEnd];
    feld.type = typ;
    auge.classList.toggle('an', an);
    if (document.activeElement === feld) try { feld.setSelectionRange(a, b); } catch { /* egal */ }
  };
  auge.addEventListener('pointerdown', e => {
    if (e.button > 0) return;
    e.preventDefault(); // Eingabefeld behält Fokus und Tastatur
    try { auge.setPointerCapture(e.pointerId); } catch { /* egal */ }
    zeigen(true);
  });
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture', 'blur']) auge.addEventListener(t, () => zeigen(false));
  auge.addEventListener('keydown', e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); zeigen(true); } });
  auge.addEventListener('keyup', () => zeigen(false));
  auge.addEventListener('contextmenu', e => e.preventDefault());
  addEventListener('blur', () => zeigen(false));
  document.addEventListener('visibilitychange', () => zeigen(false));
  return huelle;
}

/* ---------- Route zeichnet sich: Teilstück einer Strecke aus [Länge, Breite], t = 0…1 ---------- */

export function teilStrecke(punkte, t, { geoDistance, geoInterpolate }) {
  if (t >= 1 || punkte.length < 2) return punkte;
  const stuecke = punkte.slice(1).map((p, i) => geoDistance(punkte[i], p));
  let rest = stuecke.reduce((a, b) => a + b, 0) * Math.max(0, t);
  const aus = [punkte[0]];
  for (let i = 0; i < stuecke.length; i++) {
    if (rest >= stuecke[i]) { aus.push(punkte[i + 1]); rest -= stuecke[i]; continue; }
    if (stuecke[i] > 0) aus.push(geoInterpolate(punkte[i], punkte[i + 1])(rest / stuecke[i]));
    break;
  }
  return aus;
}

/* ---------- Rückgängig: der Schritt wird erst nach Ablauf ausgeführt ---------- */

let offen = null;
/* tat(): Aufruf an den Server, zurueck(): Anzeige wiederherstellen. Nur ein Schritt ist offen; ein neuer schließt den alten ab. */
export function rueckgaengig({ text, tat, zurueck, fehler, dauer = 6000 }) {
  jetztAusfuehren();
  for (const m of document.querySelectorAll('.meldung.an')) m.classList.remove('an');
  const el = document.createElement('div');
  el.className = 'rueckweg';
  el.setAttribute('role', 'status');
  el.innerHTML = '<span class="rw-text"></span><button type="button">Rückgängig</button><i class="rw-zeit" aria-hidden="true"></i>';
  el.firstChild.textContent = text;
  document.body.append(el);
  const f = feder(y => { el.style.transform = `translateX(-50%) translateY(${y.toFixed(1)}px)`; });
  f.setze(120);
  f.nach(0, { k: 320, z: 0.7 });
  el.lastChild.style.animationDuration = `${dauer}ms`;
  const weg = () => { el.classList.add('raus'); f.nach(120, { k: 300, z: 1, rest: 2, fertig: () => el.remove() }); };
  const schritt = {
    lauf: null,
    aus() {
      if (offen !== schritt) return schritt.lauf;
      offen = null;
      clearTimeout(uhr);
      weg();
      schritt.lauf = Promise.resolve().then(tat).catch(err => { zurueck(); fehler(err); });
      return schritt.lauf;
    },
  };
  const uhr = setTimeout(schritt.aus, dauer);
  el.querySelector('button').addEventListener('click', () => {
    if (offen !== schritt) return;
    offen = null;
    clearTimeout(uhr);
    weg();
    zurueck();
  });
  offen = schritt;
}
export function jetztAusfuehren() { return offen ? offen.aus() : Promise.resolve(); }
// Seite wird verlassen oder die App in den Hintergrund gelegt: nichts offen lassen
addEventListener('pagehide', () => { jetztAusfuehren(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) jetztAusfuehren(); });
