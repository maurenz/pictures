#!/usr/bin/env python3
"""Bilder für die Anleitung in der App neu erzeugen.

Baut aus website/ eine Wegwerf-Kopie mit erfundenen Konten und gezeichneten Beispielfotos, startet dafür
den PHP-Server und fotografiert die echte Oberfläche. Schreibt website/assets/anleitung/*.webp und
src/anleitung-bilder.json (Bildgröße und Stellen der Gesten, aus der Lage der Bedienelemente gemessen).

Aufruf: python3 tools/anleitung/bilder.py   (braucht php mit gd, Python mit playwright, Pillow, numpy)
"""
import asyncio, base64, io, json, os, shutil, subprocess, tempfile, time
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from playwright.async_api import async_playwright

WURZEL = Path(__file__).resolve().parents[2]
ZIEL = WURZEL / 'website/assets/anleitung'
PORT = 8077
B = f'http://127.0.0.1:{PORT}/'
CODE, PW = 'NURFUERDEMO', 'demo-passwort-1'
MASSE = {}


# ---------- Beispielfotos ----------
def landschaft(seed, hoch=True):
    r = np.random.default_rng(seed)
    w, h = (1200, 1600) if hoch else (1600, 1200)
    paletten = [((242, 196, 150), (120, 150, 185), (38, 58, 84)), ((206, 226, 238), (132, 170, 190), (30, 66, 74)),
                ((250, 224, 190), (214, 140, 110), (74, 44, 62)), ((222, 232, 214), (138, 168, 140), (34, 60, 48)),
                ((236, 214, 226), (160, 140, 178), (52, 46, 84)), ((196, 216, 236), (96, 130, 170), (22, 36, 60))]
    hell, mittel, dunkel = [np.array(c, float) for c in paletten[seed % len(paletten)]]
    t = np.linspace(0, 1, h)[:, None, None]
    bild = Image.fromarray(np.broadcast_to(mittel * (1 - t) * .9 + hell * (.1 + .9 * t), (h, w, 3)).clip(0, 255).astype('uint8').copy())
    d = ImageDraw.Draw(bild)
    sx, sy, sr = int(w * r.uniform(.2, .8)), int(h * r.uniform(.2, .36)), int(w * .07)
    d.ellipse([sx - sr, sy - sr, sx + sr, sy + sr], fill=tuple(int(c) for c in (hell * .3 + 255 * .7)))
    bild = bild.filter(ImageFilter.GaussianBlur(3))
    x = np.arange(0, w + 8, 8)
    for k in range(6):
        d = ImageDraw.Draw(bild)
        a = k / 5
        y = h * (.42 + .1 * k)
        for f in range(1, 7):
            y = y + h * (.075 - .007 * k) / f * np.sin(x / w * (2.2 + 1.7 * f) * np.pi * r.uniform(.6, 1.4) + r.uniform(0, 7))
        farbe = tuple(int(c) for c in (mittel * (1 - a) * .95 + hell * .12 * (1 - a) + dunkel * a).clip(0, 255))
        d.polygon([(0, h), *zip(x.tolist(), y.tolist()), (w + 8, h)], fill=farbe)
    buf = io.BytesIO()
    bild.save(buf, 'JPEG', quality=88)
    return base64.b64encode(buf.getvalue()).decode()


# ---------- Beispieldaten ----------
API = """async ([aktion, daten]) => { const s = await (await fetch('admin/api.php?aktion=status')).json();
  const r = await fetch('admin/api.php?aktion=' + aktion, { method: 'POST', headers: { 'X-CSRF': s.csrf, 'Content-Type': 'application/json' }, body: JSON.stringify(daten) });
  const j = await r.json(); if (!j.ok) throw new Error(aktion + ': ' + j.fehler); return j; }"""
HOCH = """async ([nr, b64, i]) => { const s = await (await fetch('admin/api.php?aktion=status')).json();
  const blob = await (await fetch('data:image/jpeg;base64,' + b64)).blob(); const f = new FormData();
  f.append('nr', nr); f.append('exif', JSON.stringify({ kamera: 'Beispielkamera', blende: 'f/5.6', zeit: '1/250 s', iso: '200' })); f.append('kennung', JSON.stringify(['demo' + nr + '-' + i])); f.append('bild', blob, 'x.jpg');
  const r = await (await fetch('admin/api.php?aktion=foto_hochladen', { method: 'POST', headers: { 'X-CSRF': s.csrf }, body: f })).json(); if (!r.ok) throw new Error(r.fehler); }"""


def ort(name, land, land_name, lat, lon):
    return dict(name=name, land=land, landName=land_name, lat=lat, lon=lon, typ='ort')


ORTE = dict(bergen=ort('Bergen', 'NO', 'Norwegen', 60.39, 5.32), alesund=ort('Ålesund', 'NO', 'Norwegen', 62.47, 6.15),
            trondheim=ort('Trondheim', 'NO', 'Norwegen', 63.43, 10.39), lofoten=ort('Svolvær', 'NO', 'Norwegen', 68.23, 14.57),
            lissabon=ort('Lissabon', 'PT', 'Portugal', 38.72, -9.14), dolomiten=ort('Corvara', 'IT', 'Italien', 46.55, 11.87),
            kreta=ort('Chania', 'GR', 'Griechenland', 35.51, 24.02), schottland=ort('Inverness', 'GB', 'Schottland', 57.48, -4.22))


class Lauf:
    def __init__(self, browser): self.b = browser

    async def konto(self, mail=None, modus='alben'):
        ctx = await self.b.new_context(viewport={'width': 393, 'height': 852}, device_scale_factor=2, has_touch=True, is_mobile=True, locale='de-DE', timezone_id='Europe/Berlin')
        await ctx.add_init_script(f"sessionStorage.setItem('geschenkOffen','1'); localStorage.setItem('modus','{modus}');")
        pg = await ctx.new_page()
        pg.on('pageerror', lambda e: print('  Seitenfehler:', e))

        async def status(route):  # Warnung „kein HTTPS“ im Testbetrieb unterdrücken
            r = await route.fetch(); j = await r.json(); j['https'] = True
            await route.fulfill(response=r, json=j)
        await pg.route('**/api.php?aktion=status', status)
        await pg.goto(B); await pg.wait_for_timeout(600)
        if mail:
            j = await pg.evaluate(API, ['anmelden', dict(email=mail, passwort=PW)])
            await pg.evaluate("j => { localStorage.setItem('besitzer', j.besitzer); localStorage.setItem('ich', JSON.stringify(j.ich)); }", j)
            await pg.reload()
        await pg.wait_for_timeout(1200)
        pg.cdp = await ctx.new_cdp_session(pg)
        return pg


async def gehe(pg, hash_, warte=1300):
    await pg.evaluate('h => { location.hash = h; }', hash_)
    await pg.wait_for_timeout(warte)


async def r(pg, sel, nth=0):
    """Rechteck eines sichtbaren Elements: x, y (Mitte), l, t, r, b"""
    e = pg.locator(sel).nth(nth)
    k = await e.bounding_box()
    if not k: raise RuntimeError(f'nicht sichtbar: {sel}')
    return dict(l=k['x'], t=k['y'], r=k['x'] + k['width'], b=k['y'] + k['height'], x=k['x'] + k['width'] / 2, y=k['y'] + k['height'] / 2)


async def nur_bild(pg, name, oben, unten, links=0, rechts=393):
    """Zweites Bild eines Schritts (gleicher Ausschnitt), erscheint zur zweiten Geste"""
    oben, unten = max(0, round(oben)), min(852, round(unten))
    roh = await pg.screenshot(clip=dict(x=links, y=oben, width=rechts - links, height=unten - oben), animations='allow')
    Image.open(io.BytesIO(roh)).convert('RGB').save(ZIEL / f'{name}.webp', quality=80, method=6)


async def bild(pg, name, oben, unten, gesten, links=0, rechts=393, b=None):
    """Ausschnitt speichern; Gesten in Seitenkoordinaten, werden auf den Ausschnitt umgerechnet"""
    for g in gesten:  # Rahmen samt Welle passt immer ganz ins Bild
        if g['t'] == 'ziel' and not b: oben, unten = min(oben, g['o'] - 14), max(unten, g['o'] + g['h'] + 14)
        if g['t'] == 'ziel' and (g['l'] < links + 2 or g['l'] + g['w'] > rechts - 2): print('   ACHTUNG Rahmen seitlich abgeschnitten:', name)
    oben, unten = max(0, round(oben)), min(852, round(unten))
    roh = await pg.screenshot(clip=dict(x=links, y=oben, width=rechts - links, height=unten - oben), animations='allow')
    Image.open(io.BytesIO(roh)).convert('RGB').save(ZIEL / f'{name}.webp', quality=80, method=6)
    aus = []
    for g in gesten:
        g = dict(g)
        for k in list(g):
            if k in ('x', 'x2', 'l'): g[k] = round(g[k] - links, 1)
            elif k in ('y', 'y2', 'o'): g[k] = round(g[k] - oben, 1)
            elif k == 'b': g[k] = [round(w - [links, oben, 0, 0, 0, 0][i], 1) for i, w in enumerate(g[k])]
            elif isinstance(g[k], float): g[k] = round(g[k], 1)
        aus.append(g)
    phasen = 1 + max([0] + [max(g['p']) if isinstance(g.get('p'), list) else g.get('p', 0) for g in gesten])
    MASSE[name] = dict(w=rechts - links, h=unten - oben, g=aus, **({'p': phasen} if phasen > 1 else {}), **({'b': b} if b else {}))
    print('  ', name, rechts - links, unten - oben)


tipp = lambda q, **k: dict(t='tipp', x=q['x'], y=q['y'], **k)  # Ring um ein Symbol
ABSTAND = 6  # zwischen Ziel und Rahmen, auf allen vier Seiten gleich
UMRISS = """(e, inhalt) => {
  // inhalt: das Ziel hat keine sichtbare Fläche (Textlink, Listenzeile) → Rahmen um das, was zu sehen ist
  if (inhalt) {
    const q = [], w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
    for (let t; (t = w.nextNode());) if (t.data.trim()) { const b = document.createRange(); b.selectNodeContents(t); q.push(...b.getClientRects()); }
    for (const x of e.querySelectorAll('svg, img')) q.push(x.getBoundingClientRect());
    const s = q.filter(x => x.width && x.height).map(x => ({ width: 1, height: 1, left: x.left, top: x.top, right: x.right, bottom: x.bottom }));
    if (e.matches('.marke.waehlbar')) { const k = s.reduce((a, x) => x.right > a.right ? x : a); k.right += 17; }  // der kleine Pfeil ist ein ::after
    return [Math.min(...s.map(x => x.left)), Math.min(...s.map(x => x.top)), Math.max(...s.map(x => x.right)), Math.max(...s.map(x => x.bottom)), 4];
  }
  const b = e.getBoundingClientRect(), c = getComputedStyle(e).borderTopLeftRadius;
  return [b.left, b.top, b.right, b.bottom, c.endsWith('%') ? parseFloat(c) / 100 * b.width : parseFloat(c) || 0];
}"""
async def ziel(wo, nth=0, inhalt=False, **k):
    """Rahmen um Knopf, Zeile oder Text: gleiche Form (Rundung + Abstand), ringsum gleicher Abstand"""
    pg, sel = wo
    l, t, r_, b, rund = await pg.locator(sel).nth(nth).evaluate(UMRISS, inhalt)
    d = ABSTAND
    return dict(t='ziel', l=l - d, o=t - d, w=r_ - l + 2 * d, h=b - t + 2 * d, rx=round(min(rund, (b - t) / 2, (r_ - l) / 2) + d, 1), **k)
halten = lambda q, **k: dict(t='halten', x=q['x'], y=q['y'], **k)
mitte = lambda x, y, y2, **k: dict(t='mitte', x=x, y=y, y2=y2, **k)
def bogen(cx, cy, rx, ry, von, bis, **k):  # Weg auf einem Breitenkreis der Kugel
    a, b = np.radians(von), np.radians(bis)
    return dict(t='zug', x=float(cx + rx * np.cos(a)), y=float(cy + ry * np.sin(a)), x2=float(cx + rx * np.cos(b)), y2=float(cy + ry * np.sin(b)), b=[cx, cy, rx, ry, von, bis], **k)
zug = lambda x, y, x2, y2, **k: dict(t='zug', x=x, y=y, x2=x2, y2=y2, **k)
zwei = lambda x, y, **k: dict(t='zwei', x=x, y=y, **k)
nr = lambda x, y, n: dict(t='nr', x=x, y=y, n=n)


async def finger(pg, art, x=0, y=0):
    await pg.cdp.send('Input.dispatchTouchEvent', dict(type=art, touchPoints=[] if art == 'touchEnd' else [dict(x=x, y=y)]))


async def daten(L):
    """Konten, Alben, Routen anlegen; gibt Albumnummern zurück"""
    pg = await L.konto()
    await pg.evaluate(API, ['einrichten', dict(code=CODE, email='admin@beispiel.de', passwort=PW)])
    links = {}
    for nick in ('Mia', 'Jonas'):
        links[nick] = (await pg.evaluate(API, ['einladung_erstellen', dict(nick=nick)]))['link'].split('/')[-1]
    nummern = {}

    async def album(p, key, titel, monat, jahr, fotos, status='online', o=None):
        a = (await p.evaluate(API, ['album_speichern', dict(titel=titel, monat=monat, jahr=jahr, status=status, ort=ORTE[o or key], text='')]))['album']['nr']
        nummern[key] = a
        for i in range(fotos):
            s = a * 7 + i
            await p.evaluate(HOCH, [a, landschaft(s, hoch=True), i])

    seiten = {}
    for nick in ('Mia', 'Jonas'):
        p = await L.konto()
        await p.evaluate(API, ['einladung_annehmen', dict(token=links[nick], email=f'{nick.lower()}@beispiel.de', nick=nick, passwort=PW)])
        seiten[nick] = p
    m, j = seiten['Mia'], seiten['Jonas']
    await album(m, 'bergen', 'Bergen', 6, 2026, 5)
    await album(m, 'alesund', 'Ålesund', 6, 2026, 5)
    await album(m, 'lofoten', 'Lofoten', 7, 2026, 6)
    await album(m, 'dolomiten', 'Dolomiten', 9, 2025, 6)
    await album(m, 'familie', 'Sommerfest', 8, 2025, 2, 'link', 'dolomiten')
    await album(j, 'kreta', 'Kreta', 4, 2025, 4)
    S = lambda o, d, a=None, v='', n='': dict(ort=ORTE[o], datum=d, verkehr=v, notiz=n, album=nummern[a] if a else None)
    await m.evaluate(API, ['reise_speichern', dict(titel='Norwegens Küste', text='', status='online', stopps=[
        S('bergen', '2026-06-20', 'bergen'), S('alesund', '2026-06-24', 'alesund', 'auto'),
        S('trondheim', '2026-06-28', None, 'auto', 'Zwischenstopp auf dem Weg nach Norden.'), S('lofoten', '2026-07-02', 'lofoten', 'zug')])])
    link = (await m.evaluate(API, ['reise_speichern', dict(titel='Alpentour', text='', status='link', stopps=[S('dolomiten', '2025-08-10', 'familie')])]))['reise']['nr']
    await m.evaluate(API, ['freigabe_speichern', dict(id='', name='Oma & Opa', alben=[nummern['familie']], reisen=[link], aktiv=True)])
    await m.evaluate(API, ['freigabe_speichern', dict(id='', name='Freunde', alben=[], aktiv=True)])
    await m.evaluate("async nrs => { await fetch('admin/api.php?aktion=gesehen', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ besitzer: (await (await fetch('admin/api.php?aktion=daten')).json()).besitzer, alben: nrs }) }); }", [nummern['kreta']])
    # nach der ersten Ansicht: für Mia ungesehen
    await asyncio.sleep(2)
    await album(j, 'schottland', 'Schottland', 10, 2026, 5)
    for p in (pg, m, j): await p.context.close()
    return nummern


async def loeschen_bild(pg, name):
    """Löschbalken unten auf der Seite, halb gefüllt, während der Finger liegt"""
    await pg.evaluate("document.querySelector('.formular > .loesch-balken, .loesch-balken:not(.klein)').scrollIntoView({block:'center'})"); await pg.wait_for_timeout(500)
    lb = await r(pg, '.loesch-balken:not(.klein)')
    await finger(pg, 'touchStart', lb['r'] - 60, lb['y']); await pg.wait_for_timeout(650)
    await bild(pg, name, lb['t'] - 15, lb['b'] + 15, [halten(dict(x=lb['r'] - 60, y=lb['y']))])
    await finger(pg, 'touchEnd'); await pg.wait_for_timeout(500)


async def aufnahmen(L, N):
    # ----- Erste Schritte -----
    g = await L.konto()
    await gehe(g, '#/einstellungen')
    k, v = await r(g, '.einst-anmelden'), await r(g, '.einst-vergessen')
    f = await r(g, '.einst-form')
    await bild(g, 'konto-vergessen', f['t'] + 2, v['b'] + 18, [await ziel((g, '.einst-vergessen'), inhalt=True)])
    await g.context.close()

    m = await L.konto('mia@beispiel.de')
    await m.set_content(f"""<body style="margin:0;background:#fff;height:852px;font-family:sans-serif"><div style="position:absolute;left:146px;top:30px;width:101px;text-align:center">
      <img src="{B}assets/apple-touch-icon.png" style="width:84px;height:84px;border-radius:19px;box-shadow:0 3px 16px rgba(0,0,0,.18)"><div style="margin-top:9px;font-size:14px;color:#111">Pictures</div></div>""")
    await m.wait_for_timeout(500)
    i = await r(m, 'img')
    await bild(m, 'erste-app', 0, 170, [await ziel((m, 'img'))])
    await m.context.close()

    m = await L.konto('mia@beispiel.de')
    await gehe(m, '#/zeit', 3500)
    l = await r(m, '.leiste')
    tabs = [await r(m, s) for s in ('.tab[data-k=zeit]', '.tab[data-k=globus]', '.tab[data-k=bogen]', '.plus', '.tab[data-k=einst]')]
    await m.add_style_tag(content='.ansichten{visibility:hidden}')
    await bild(m, 'erste-leiste', l['t'] - 32, 852, [nr(t['x'], t['t'] - 14, n) for n, t in enumerate(tabs, 1)])
    await m.context.close()

    # ----- Weltkugel -----
    m = await L.konto('mia@beispiel.de')
    await gehe(m, '#/globus', 2500)
    gl = await r(m, '.globus')
    mx, my = 196, gl['y']
    await bild(m, 'globus-drehen', my - 195, my + 195, [bogen(mx, my, 187, 95, 42, 138)])  # entlang des Äquators, Blick von etwa 30° Nord
    await bild(m, 'globus-zoomen', my - 195, my + 195, [zwei(mx, my)])
    # Sammelpunkt mit mehreren Alben
    punkte = m.locator('.gpunkt:not(.hinten)')
    best = None
    for n in range(await punkte.count()):
        z = len((await punkte.nth(n).get_attribute('data-nrs') or '').split())
        if z > 1 and (best is None or z > best[0]): best = (z, n)
    p = await r(m, '.gpunkt:not(.hinten)', best[1])
    await bild(m, 'globus-punkt', p['y'] - 110, p['y'] + 110, [tipp(p, r=17)])
    await m.touchscreen.tap(p['x'], p['y']); await m.wait_for_timeout(1600)
    bl, e = await r(m, '.blatt'), await r(m, '.blatt .eintrag')
    kopf = await r(m, '.blatt-kopf')
    await bild(m, 'globus-liste', bl['t'] - 30, min(852, bl['t'] + 330), [await ziel((m, '.blatt .eintrag'), inhalt=True), zug(263, bl['t'] + 14, 263, bl['t'] + 130, p=1)])
    await m.context.close()
    # herangezoomt: neues Album mit Rand
    m = await L.konto('mia@beispiel.de')
    await gehe(m, '#/globus', 2500)
    for _ in range(9):
        n = await r(m, f'.gpunkt[data-nrs~="{N["schottland"]}"]')
        await m.mouse.move(n['x'], n['y']); await m.mouse.wheel(0, -160); await m.wait_for_timeout(220)
    await m.wait_for_timeout(1800)
    s = await r(m, '.glabel.ungesehen')
    y = min(max(s['y'], 260), 600)
    await bild(m, 'globus-neu', y - 100, y + 100, [])
    await m.context.close()

    # ----- Zeitstrahl, Kacheln, Personen -----
    m = await L.konto('mia@beispiel.de')
    await gehe(m, '#/zeit', 5000)
    e = await r(m, '.eintrag', 1)
    await bild(m, 'zeit', 72, 340, [await ziel((m, '.eintrag >> visible=true'), 1, inhalt=True)])
    await gehe(m, '#/bogen', 2500)
    await bild(m, 'kacheln', 72, 330, [])
    k = await r(m, '.marke')
    await bild(m, 'person-logo', 0, 130, [await ziel((m, '.marke'), inhalt=True)])
    await m.click('.marke'); await m.wait_for_timeout(500)
    e, me = await r(m, '.personen-eintrag', 1), await r(m, '.personen')
    await bild(m, 'person-wahl', 0, me['b'] + 24, [await ziel((m, '.personen-eintrag'), 1, inhalt=True)])
    await m.context.close()

    # ----- Album -----
    m = await L.konto('mia@beispiel.de')
    await gehe(m, f"#/album/{N['lofoten']}/2", 2200)
    fo = await r(m, '.dia.an img, .spur img')
    bu = dict(t=fo['t'] - 14, b=fo['b'] + 14, y=fo['y'])
    await bild(m, 'album-blaettern', bu['t'], bu['b'], [zug(300, bu['y'], 100, bu['y'], p=0), mitte(196.5, fo['t'], fo['b'], p=[1, 2]), tipp(dict(x=290, y=bu['y']), pf=1, r=26, p=1), tipp(dict(x=103, y=bu['y']), pf=-1, r=26, p=2)])
    await bild(m, 'album-zoomen', bu['y'] - 150, bu['y'] + 150, [zwei(196, bu['y'])])
    await bild(m, 'album-schliessen', bu['t'], bu['t'] + 400, [zug(196, bu['t'] + 120, 196, bu['t'] + 320)])
    i = await r(m, '.info-knopf'); re = await r(m, '.album-oben .icon-knopf', 1); te = await r(m, '.teilen-knopf')
    await bild(m, 'album-info', 0, i['b'] + 36, [nr(i['x'], i['b'] + 14, 1), nr(re['x'], re['b'] + 14, 2), nr(te['x'], te['b'] + 14, 3)])
    await bild(m, 'teilen-foto', 0, i['b'] + 24, [tipp(te)])
    await m.context.close()

    # ----- Routen -----
    m = await L.konto('mia@beispiel.de')
    await gehe(m, '#/globus', 1500)
    s = await r(m, '.modus')
    await bild(m, 'route-schalter', 0, 120, [await ziel((m, '.modus'))])
    await m.context.close()
    m = await L.konto('mia@beispiel.de', 'routen')
    await m.set_viewport_size(dict(width=393, height=620))
    await gehe(m, '#/reise/1', 3600)
    ka, st = await r(m, '.reise-karte'), await r(m, '.reise-streifen')
    fo = await r(m, '.reise-foto')
    # Karte und Fotos zusammen; zweites Bild nach dem Wischen: der Punkt auf der Karte ist weitergerückt
    oben, unten = ka['t'], min(620, st['b'] + 14)
    await nur_bild(m, 'route-stopps', oben, unten)
    await finger(m, 'touchStart', 330, fo['y'])
    for d in range(1, 12): await finger(m, 'touchMove', 330 - d * 17, fo['y']); await m.wait_for_timeout(16)
    await finger(m, 'touchEnd'); await m.wait_for_timeout(1500)
    f2 = await ziel((m, '.reise-foto'), 1, p=1)
    await nur_bild(m, 'route-stopps-2', oben, unten)
    await gehe(m, '#/globus', 900); await gehe(m, '#/reise/1', 3600)
    await bild(m, 'route-stopps', oben, unten, [zug(330, fo['y'], 130, fo['y'], p=0), f2], b='route-stopps-2')
    await m.context.close()

    # ----- Album erstellen -----
    m = await L.konto('mia@beispiel.de')
    await gehe(m, '#/bogen', 1500)
    p = await r(m, '.plus')
    await m.add_style_tag(content='.ansichten{visibility:hidden}')
    await bild(m, 'neu-knopf', p['t'] - 40, 852, [await ziel((m, '.plus'))])
    await m.click('.plus'); await m.wait_for_timeout(900)
    a, o0, o1 = await r(m, '.aktion-blatt'), await r(m, '.aktion-option', 0), await r(m, '.aktion-option', 1)
    await bild(m, 'neu-album', a['t'] - 40, 852, [await ziel((m, '.aktion-option'), 0, inhalt=True)])
    await bild(m, 'neu-route', a['t'] - 40, 852, [await ziel((m, '.aktion-option'), 1, inhalt=True)])
    await gehe(m, f"#/einstellungen/album/{N['bergen']}", 2200)
    roll = "y => { document.querySelector('.unterseite-scroll').scrollTop += y; }"
    await m.evaluate("document.querySelector('.fotos').scrollIntoView({block:'start'})"); await m.wait_for_timeout(500)
    up, g0 = await r(m, '.kachel.upload'), await r(m, '.k-griff', 0)
    k0 = await r(m, '.kachel', 0)
    k1, fk, k4 = await r(m, '.kachel', 1), await r(m, '.foto-kopf'), await r(m, '.kachel.upload')
    await bild(m, 'album-fotos', fk['t'] - 8, k4['b'] + 10, [await ziel((m, '.kachel.upload')), halten(await r(m, '.k-loeschen', 1), p=1)])
    await bild(m, 'album-sortieren', fk['t'] - 8, k1['b'] + 10, [zug(k0['x'], k0['y'], k1['x'], k1['y'], halten=True)])
    await m.evaluate("document.querySelector('.segment-feld').scrollIntoView({block:'center'})"); await m.wait_for_timeout(400)
    sf = await r(m, '.segment-feld'); seg = [await r(m, '.segment label', n) for n in range(3)]
    await bild(m, 'album-status', sf['t'] - 10, sf['b'] + 8, [nr(q['l'] + 15, q['y'], n) for n, q in enumerate(seg, 1)])
    await loeschen_bild(m, 'loeschen-album')

    # ----- Route erstellen -----
    await gehe(m, '#/einstellungen/reise/1', 2200)
    await m.evaluate("document.querySelectorAll('.stopp')[1].scrollIntoView({block:'center'})"); await m.wait_for_timeout(400)
    s1, nk = await r(m, '.stopp', 1), await r(m, '.stopp >> nth=1 >> .notiz-knopf')
    await bild(m, 'stopp-karte', s1['t'] - 12, s1['b'] + 12, [tipp(nk), halten(await r(m, '.stopp >> nth=1 >> .gefahr'), p=1)])
    h0 = await r(m, '.stopp >> nth=1 >> .stopp-zeile .stopp-nr')
    await finger(m, 'touchStart', h0['x'], h0['y']); await m.wait_for_timeout(650)
    for d in range(1, 9): await finger(m, 'touchMove', h0['x'], h0['y'] + d * 4); await m.wait_for_timeout(25)
    await m.wait_for_timeout(300)
    ss, zi = await r(m, '.stopps'), await r(m, '.stopp.zieht')
    letzte = await r(m, '.stopp', 3)
    await bild(m, 'stopp-sortieren', ss['t'] - 14, letzte['b'] + 16, [zug(h0['x'], zi['y'] + 8, h0['x'], zi['y'] + 80, halten=True)])
    await finger(m, 'touchEnd'); await m.wait_for_timeout(500)
    await m.evaluate("document.querySelector('.segment-feld').scrollIntoView({block:'center'})"); await m.wait_for_timeout(400)
    sf = await r(m, '.segment-feld'); seg = [await r(m, '.segment label', n) for n in range(3)]
    await bild(m, 'route-status', sf['t'] - 10, sf['b'] + 8, [nr(q['l'] + 15, q['y'], n) for n, q in enumerate(seg, 1)])
    await loeschen_bild(m, 'loeschen-route')
    await m.context.close()

    # ----- Teilen, Löschen -----
    m = await L.konto('mia@beispiel.de')
    await gehe(m, '#/einstellungen/freigaben', 1800)
    ne, ta = await r(m, '.kopfzeile .knopf'), await r(m, '.f-tabelle')
    ko, bx = await r(m, '.f-kopieren'), await r(m, '.f-tabelle input[type=checkbox]')
    await bild(m, 'freigabe-neu', ne['t'] - 16, ne['b'] + 18, [await ziel((m, '.kopfzeile .knopf'))])
    await bild(m, 'freigabe-tabelle', ta['t'] - 6, ta['b'] + 6, [nr(bx['x'] - 24, bx['y'], 1), nr(ko['l'] - 2, ko['t'], 2)])
    async def wischen(seite, nth):
        await gehe(m, seite, 1800)
        w = await r(m, '.wisch', nth)
        zeilen = await m.locator('.wisch').count()
        oben, unten = (await r(m, '.wisch', 0))['t'], (await r(m, '.wisch', min(2, zeilen - 1)))['b']
        if zeilen == 1: oben, unten = w['t'] - 1, w['b'] + 16
        return w, oben, unten

    async def auf(w):
        await finger(m, 'touchStart', 330, w['y'])
        for d in range(1, 12): await finger(m, 'touchMove', 330 - d * 15, w['y']); await m.wait_for_timeout(16)
        await finger(m, 'touchEnd'); await m.wait_for_timeout(800)

    w, oben, unten = await wischen('#/einstellungen/alben', 1)
    await nur_bild(m, 'teilen-zeile', oben, unten)
    await auf(w); tk = await ziel((m, '.wisch.offen .teilen'), p=1)
    await nur_bild(m, 'teilen-zeile-2', oben, unten)
    await m.touchscreen.tap(150, 105); await m.wait_for_timeout(700)
    await bild(m, 'teilen-zeile', oben, unten, [zug(345, w['y'], 160, w['y'], p=0), tk], b='teilen-zeile-2')

    # ----- Konto, Mitteilungen -----
    await gehe(m, '#/einstellungen/konto', 1800)
    nk, nf = await r(m, '.formular .knopf', 0), await r(m, '.formular .feld', 0)
    await bild(m, 'konto-nickname', nf['t'] - 8, nk['b'] + 14, [await ziel((m, '.formular .knopf'))])
    await gehe(m, '#/einstellungen/benachrichtigungen', 1800)
    sl, s2 = await r(m, '.schalter-liste'), await r(m, '.schalter-zeile .zs', 2)
    await bild(m, 'konto-mitteilungen', sl['t'] - 4, min(sl['b'] + 6, 852), [await ziel((m, '.schalter-zeile .zs'), 2)])
    await m.context.close()

    # ----- Admin -----
    a = await L.konto('admin@beispiel.de')
    await gehe(a, '#/einstellungen/konten', 1800)
    e = a.locator('.formular > .knopf').first
    await a.locator('.formular .feld input').first.fill('Lena')
    ke, fe = await r(a, '.formular > .knopf'), await r(a, '.formular .feld')
    await bild(a, 'admin-einladen', fe['t'] - 8, ke['b'] + 14, [await ziel((a, '.formular > .knopf'))])
    zeilen = a.locator('a.konto-zeile')
    await zeilen.nth(1).scroll_into_view_if_needed(); await a.evaluate(roll, 400); await a.wait_for_timeout(400)
    z0, z1, z2 = await r(a, 'a.konto-zeile', 0), await r(a, 'a.konto-zeile', 1), await r(a, 'a.konto-zeile', 2)
    await bild(a, 'admin-konten', z0['t'], z2['b'] + 2, [await ziel((a, 'a.konto-zeile'), 1, inhalt=True)])
    await gehe(a, (await a.locator('a.konto-zeile').nth(1).get_attribute('href')), 1800)
    await loeschen_bild(a, 'admin-konto-loeschen')
    await gehe(a, '#/einstellungen/ueber', 1500)
    be = await r(a, '.unterseite-bearbeiten')
    await bild(a, 'admin-infoseite', 0, 180, [await ziel((a, '.unterseite-bearbeiten'), inhalt=True)])
    await a.context.close()


async def main():
    ZIEL.mkdir(parents=True, exist_ok=True)
    for alt in ZIEL.glob('*.webp'): alt.unlink()
    tmp = Path(tempfile.mkdtemp(prefix='anleitung-'))
    seite = tmp / 'website'
    shutil.copytree(WURZEL / 'website', seite, ignore=shutil.ignore_patterns('storage', 'media', 'data', 'anleitung'))
    for o in ('storage', 'media', 'data'): (seite / o).mkdir()
    (seite / 'storage/einrichtungscode.txt').write_text(CODE)
    php = subprocess.Popen(['php', '-S', f'127.0.0.1:{PORT}', '-t', str(seite)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(1)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(args=['--lang=de-DE'], env={**os.environ, 'LANGUAGE': 'de', 'LANG': 'de_DE.UTF-8'})
            L = Lauf(b)
            N = await daten(L)
            await aufnahmen(L, N)
            await b.close()
        (WURZEL / 'src/anleitung-bilder.json').write_text(json.dumps(MASSE, ensure_ascii=False, separators=(',', ':')) + '\n')
    finally:
        php.terminate(); shutil.rmtree(tmp, ignore_errors=True)

asyncio.run(main())
