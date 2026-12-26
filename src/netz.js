/* Seite „Kein Internet“: immer dieselbe Animation (Murmel im offenen Ring), die Notiz nennt den Grund, soweit er erkennbar ist */

export const NOTIZ = {
  laedt: ['Einen Moment', 'Die Alben werden geladen.'],
  offline: ['Kein Internet', 'Sobald du wieder verbunden bist, geht es von selbst weiter.'],
  unerreichbar: ['Keine Verbindung', 'Die Website ist nicht erreichbar. Vielleicht fehlt im WLAN noch eine Anmeldung.'],
  langsam: ['Dauert länger', 'Die Verbindung ist langsam. Es wird weiter geladen.'],
  server: ['Problem auf der Website', 'Dein Internet funktioniert. Bitte versuche es später noch einmal.'],
};

/* Grund aus dem, was der Browser verrät. Ob das WLAN kein Internet hat oder der Server aus ist, lässt sich nicht unterscheiden. */
export function netzGrund(status = 0) {
  if (navigator.onLine === false) return 'offline';
  return status >= 500 || status === 403 || status === 429 ? 'server' : 'unerreichbar';
}
export const netzText = status => ({ offline: 'Kein Internet.', server: 'Problem auf der Website. Bitte später erneut versuchen.' }[netzGrund(status)] || 'Keine Verbindung zur Website.');

const R = 84;
/* Schwung der Murmel: Zeit in Sekunden, Winkel vom tiefsten Punkt. Holt aus, erreicht fast die Öffnung und rollt zurück */
const SCHWUNG = [[0, 0], [0.5, -9], [1.15, 34], [1.8, -52], [2.5, 72], [3.25, -80], [4.15, 95], [5, 97], [5.9, -68], [6.65, 44], [7.3, -27], [7.9, 15], [8.4, -7], [8.9, 0], [9.6, 0]];
const DAUER = 9.6;
function winkel(t) {
  t = Math.max(0, t);
  const i = SCHWUNG.findIndex(p => t <= p[0]);
  if (i < 1) return 0;
  const [t0, a] = SCHWUNG[i - 1], [t1, b] = SCHWUNG[i];
  return a + (b - a) * (0.5 - 0.5 * Math.cos(Math.PI * (t - t0) / (t1 - t0)));
}
function bilder() {
  const ring = [], punkt = [];
  for (let i = 0; i <= 200; i++) {
    const t = DAUER * i / 200, w = (winkel(t) + (t > 4.2 && t < 5 ? 1.6 * Math.sin(t * 38) : 0)) * Math.PI / 180;
    const neigung = -winkel(t - 0.06) * 0.13, x = neigung * Math.PI * R / 180; // der Ring rollt auf dem Boden mit
    ring.push({ transform: `translate(${x.toFixed(2)}px, 0px) rotate(${neigung.toFixed(2)}deg)` });
    punkt.push({ transform: `translate(${(x + 70 * Math.sin(w)).toFixed(2)}px, ${(70 * Math.cos(w)).toFixed(2)}px)` });
  }
  return [ring, punkt];
}

const RING = '<path d="M83.2 -11.7A84 84 0 1 1 11.7 -83.2"';
/* nochmal: Funktion für „Erneut versuchen“ */
export function netzSeite(grund, nochmal) {
  const el = document.createElement('div');
  el.className = 'netz-seite';
  el.setAttribute('role', 'status');
  el.innerHTML = `<svg viewBox="0 0 340 230" aria-hidden="true"><g transform="translate(170 128)"><g class="nz-sucht"><path class="nz-boden" d="M-104 88H104"/><g class="nz-ring">${RING}/></g><g class="nz-punkt" style="transform:translate(0px,70px)"><circle r="12"/></g></g>`
    + `<g class="nz-da">${RING} pathLength="100"/><circle cx="59.4" cy="-59.4" r="14"/></g></g></svg><h2></h2><p></p><button type="button">Erneut versuchen</button>`;
  const [h2, p, knopf] = [el.querySelector('h2'), el.querySelector('p'), el.querySelector('button')];
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const [ring, punkt] = bilder(), zeit = { duration: DAUER * 1000, iterations: Infinity };
    el.querySelector('.nz-ring').animate(ring, zeit);
    el.querySelector('.nz-punkt').animate(punkt, zeit);
  }
  let jetzt = '';
  const setzen = g => {
    if (g === jetzt) return;
    jetzt = g;
    [h2.textContent, p.textContent] = NOTIZ[g];
    knopf.style.visibility = g === 'laedt' || g === 'langsam' ? 'hidden' : '';
  };
  setzen(grund);
  knopf.addEventListener('click', async () => {
    if (knopf.disabled) return;
    knopf.disabled = true;
    knopf.textContent = 'Wird versucht …';
    // auch ein sofortiges Scheitern soll man sehen
    await Promise.all([nochmal(), new Promise(ok => setTimeout(ok, 700))]);
    knopf.disabled = false;
    knopf.textContent = 'Erneut versuchen';
  });
  return {
    el, setzen,
    /* wieder verbunden: der Ring zeichnet sich, der Punkt springt in seine Lücke */
    async fertig() {
      el.classList.add('da');
      [h2.textContent, p.textContent] = ['Wieder da', 'Es geht weiter.'];
      knopf.style.visibility = 'hidden';
      await new Promise(ok => setTimeout(ok, 1500));
    },
  };
}
