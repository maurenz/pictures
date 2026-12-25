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


async def bild(pg, name, oben, unten, gesten, links=0, rechts=393):
    """Ausschnitt speichern; Gesten in Seitenkoordinaten, werden auf den Ausschnitt umgerechnet"""
    oben, unten = max(0, round(oben)), min(852, round(unten))
    roh = await pg.screenshot(clip=dict(x=links, y=oben, width=rechts - links, height=unten - oben), animations='allow')
    Image.open(io.BytesIO(roh)).convert('RGB').save(ZIEL / f'{name}.webp', quality=80, method=6)
    aus = []
    for g in gesten:
        g = dict(g)
        for k in list(g):
            if k in ('x', 'x2', 'l'): g[k] = round(g[k] - links, 1)
            elif k in ('y', 'y2', 'o'): g[k] = round(g[k] - oben, 1)
            elif isinstance(g[k], float): g[k] = round(g[k], 1)
        aus.append(g)
    MASSE[name] = dict(w=rechts - links, h=unten - oben, g=aus)
    print('  ', name, rechts - links, unten - oben)


tipp = lambda p, **k: dict(t='tipp', x=p['x'], y=p['y'], **k)
rand = lambda p: dict(t='tipp', x=p['r'] - 42, y=p['y'])  # breite Knöpfe: rechts neben der Beschriftung
zug = lambda x, y, x2, y2, **k: dict(t='zug', x=x, y=y, x2=x2, y2=y2, **k)
zwei = lambda x, y, **k: dict(t='zwei', x=x, y=y, **k)
nr = lambda x, y, n: dict(t='nr', x=x, y=y, n=n)
rahmen = lambda p, d=5: dict(t='rahmen', l=p['l'] - d, o=p['t'] - d, w=p['r'] - p['l'] + 2 * d, h=p['b'] - p['t'] + 2 * d)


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
    await m.evaluate(API, ['freigabe_speichern', dict(id='', name='Oma & Opa', alben=[nummern['familie']], aktiv=True)])
    await m.evaluate(API, ['freigabe_speichern', dict(id='', name='Freunde', alben=[], aktiv=True)])
    await m.evaluate("async nrs => { await fetch('admin/api.php?aktion=gesehen', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ besitzer: (await (await fetch('admin/api.php?aktion=daten')).json()).besitzer, alben: nrs }) }); }", [nummern['kreta']])
    # nach der ersten Ansicht: für Mia ungesehen
    await asyncio.sleep(2)
    await album(j, 'schottland', 'Schottland', 10, 2026, 5)
    for p in (pg, m, j): await p.context.close()
    return nummern


async def aufnahmen(L, N):
    # ----- Erste Schritte -----
    g = await L.konto()
    await gehe(g, '#/einstellungen')
    k, f = await r(g, '.einst-anmelden'), await r(g, '.einst-form')
    await bild(g, 'erste-anmelden', f['t'] + 2, k['b'] + 16, [rand(k)])
    v = await r(g, '.einst-vergessen')
    await bild(g, 'konto-vergessen', k['t'] - 90, v['b'] + 16, [tipp(dict(x=v['r'] + 20, y=v['y']))])
    await g.context.close()

    m = await L.konto('mia@beispiel.de')
    await m.set_content(f"""<body style="margin:0;background:#fff;height:852px;font-family:sans-serif"><div style="position:absolute;left:146px;top:30px;width:101px;text-align:center">
      <img src="{B}assets/apple-touch-icon.png" style="width:84px;height:84px;border-radius:19px;box-shadow:0 3px 16px rgba(0,0,0,.18)"><div style="margin-top:9px;font-size:14px;color:#111">Pictures</div></div>""")
    await m.wait_for_timeout(500)
    i = await r(m, 'img')
    await bild(m, 'erste-app', 0, 170, [tipp(i)])
    await m.context.close()

    m = await L.konto('mia@beispiel.de')
    await gehe(m, '#/zeit', 3500)
    l = await r(m, '.leiste')
    tabs = [await r(m, s) for s in ('.tab[data-k=zeit]', '.tab[data-k=globus]', '.tab[data-k=bogen]', '.plus', '.tab[data-k=einst]')]
    await m.add_style_tag(content='.ansichten{visibility:hidden}')
    await bild(m, 'erste-leiste', l['t'] - 26, 852, [nr(t['x'], t['t'] - 10 if n != 4 else t['t'] - 14, n) for n, t in enumerate(tabs, 1)])
    await m.context.close()

    # ----- Weltkugel -----
    m = await L.konto('mia@beispiel.de')
    await gehe(m, '#/globus', 2500)
    gl = await r(m, '.globus')
    mx, my = 196, gl['y']
    await bild(m, 'globus-drehen', my - 195, my + 195, [zug(mx + 80, my + 30, mx - 70, my + 30)])
    await bild(m, 'globus-zoomen', my - 195, my + 195, [zwei(mx, my)])
    # Sammelpunkt mit mehreren Alben
    punkte = m.locator('.gpunkt:not(.hinten)')
    best = None
    for n in range(await punkte.count()):
        z = len((await punkte.nth(n).get_attribute('data-nrs') or '').split())
        if z > 1 and (best is None or z > best[0]): best = (z, n)
    p = await r(m, '.gpunkt:not(.hinten)', best[1])
    await bild(m, 'globus-punkt', p['y'] - 110, p['y'] + 110, [tipp(p)])
    await m.touchscreen.tap(p['x'], p['y']); await m.wait_for_timeout(1600)
    bl, e = await r(m, '.blatt'), await r(m, '.blatt .eintrag')
    kopf = await r(m, '.blatt-kopf')
    await bild(m, 'globus-liste', bl['t'] - 30, min(852, bl['t'] + 330), [tipp(dict(x=210, y=e['y'])), zug(262, kopf['y'], 262, kopf['y'] + 92)])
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
    z = await r(m, '.globus-zurueck')
    await bild(m, 'globus-zurueck', z['t'] - 90, 852, [tipp(z)])
    await m.context.close()

    # ----- Zeitstrahl, Kacheln, Personen -----
    m = await L.konto('mia@beispiel.de')
    await gehe(m, '#/zeit', 5000)
    u = await r(m, '.eintrag.ungesehen .punkt'); e = await r(m, '.eintrag', 1)
    await bild(m, 'zeit', 72, 340, [rahmen(u, 8), tipp(dict(x=250, y=e['y']))])
    await gehe(m, '#/bogen', 2500)
    b0 = await r(m, '.bogen-foto .bild', 1)
    await bild(m, 'kacheln', 72, 330, [tipp(b0)])
    k = await r(m, '.marke')
    await bild(m, 'person-logo', 0, 130, [tipp(dict(x=k['r'] + 14, y=k['y']))])
    await m.click('.marke'); await m.wait_for_timeout(500)
    e, me = await r(m, '.personen-eintrag', 1), await r(m, '.personen')
    await bild(m, 'person-wahl', 0, me['b'] + 24, [tipp(e)])
    await m.context.close()

    # ----- Album -----
    m = await L.konto('mia@beispiel.de')
    await gehe(m, f"#/album/{N['lofoten']}/2", 2200)
    fo = await r(m, '.dia.an img, .spur img')
    bu = dict(t=fo['t'] - 14, b=fo['b'] + 14, y=fo['y'])
    await bild(m, 'album-blaettern', bu['t'], bu['b'], [zug(290, bu['y'], 110, bu['y'])])
    await bild(m, 'album-zoomen', bu['t'], bu['b'], [zwei(196, bu['y'])])
    await bild(m, 'album-schliessen', bu['t'], bu['b'], [zug(196, bu['y'] - 110, 196, bu['y'] + 110)])
    i = await r(m, '.info-knopf'); re = await r(m, '.album-oben .icon-knopf', 1); te = await r(m, '.teilen-knopf')
    await bild(m, 'album-info', 0, i['b'] + 70, [nr(i['x'], i['b'] + 14, 1), nr(re['x'], re['b'] + 14, 2), nr(te['x'], te['b'] + 14, 3)])
    await bild(m, 'teilen-foto', 0, i['b'] + 70, [tipp(dict(x=te['x'], y=te['y'] + 30))])
    await m.context.close()

    # ----- Routen -----
    m = await L.konto('mia@beispiel.de')
    await gehe(m, '#/globus', 1500)
    s = await r(m, '.modus')
    await bild(m, 'route-schalter', 0, 120, [tipp(s)])
    await m.context.close()
    m = await L.konto('mia@beispiel.de', 'routen')
    await gehe(m, '#/reise/1', 2600)
    ka, st = await r(m, '.reise-karte'), await r(m, '.reise-streifen')
    await bild(m, 'route-karte', ka['t'], min(ka['b'], ka['t'] + 380), [zwei(196, ka['t'] + min(190, (ka['b'] - ka['t']) / 2))])
    fo = await r(m, '.reise-foto')
    await bild(m, 'route-stopps', st['t'] - 4, min(852, st['b'] + 4), [tipp(dict(x=fo['x'], y=fo['y'] - 40)), zug(330, fo['y'] + 60, 200, fo['y'] + 60)])
    await m.context.close()

    # ----- Album erstellen -----
    m = await L.konto('mia@beispiel.de')
    await gehe(m, '#/bogen', 1500)
    p = await r(m, '.plus')
    await m.add_style_tag(content='.ansichten{visibility:hidden}')
    await bild(m, 'neu-knopf', p['t'] - 40, 852, [tipp(p)])
    await m.click('.plus'); await m.wait_for_timeout(900)
    a, o0, o1 = await r(m, '.aktion-blatt'), await r(m, '.aktion-option', 0), await r(m, '.aktion-option', 1)
    await bild(m, 'neu-album', a['t'] - 40, 852, [tipp(dict(x=300, y=o0['y']))])
    await bild(m, 'neu-route', a['t'] - 40, 852, [tipp(dict(x=300, y=o1['y']))])
    await gehe(m, f"#/einstellungen/album/{N['bergen']}", 2200)
    roll = "y => { document.querySelector('.unterseite-scroll').scrollTop += y; }"
    await m.evaluate("document.querySelector('.fotos').scrollIntoView({block:'start'})"); await m.wait_for_timeout(500)
    up, g0 = await r(m, '.kachel.upload'), await r(m, '.k-griff', 0)
    k1, fk, k4 = await r(m, '.kachel', 1), await r(m, '.foto-kopf'), await r(m, '.kachel.upload')
    await bild(m, 'album-fotos', fk['t'] - 8, k4['b'] + 10, [tipp(dict(x=up['x'], y=up['b'] - 26))])
    await bild(m, 'album-sortieren', fk['t'] - 8, k1['b'] + 10, [zug(g0['x'], g0['y'], g0['x'] + 128, g0['y'], halten=True)])
    await m.evaluate("document.querySelector('.segment-feld').scrollIntoView({block:'center'})"); await m.wait_for_timeout(400)
    sf = await r(m, '.segment-feld'); seg = [await r(m, '.segment label', n) for n in range(3)]
    await bild(m, 'album-status', sf['t'] - 10, sf['b'] + 8, [nr(q['x'], q['t'] - 4, n) for n, q in enumerate(seg, 1)])

    # ----- Route erstellen -----
    await gehe(m, '#/einstellungen/reise/1', 2200)
    await m.evaluate("document.querySelectorAll('.stopp')[1].scrollIntoView({block:'center'})"); await m.wait_for_timeout(400)
    s1, nk = await r(m, '.stopp', 1), await r(m, '.stopp >> nth=1 >> .notiz-knopf')
    await bild(m, 'stopp-karte', s1['t'] - 12, s1['b'] + 12, [tipp(nk)])
    h0 = await r(m, '.stopp >> nth=1 >> .stopp-zeile .stopp-nr')
    await finger(m, 'touchStart', h0['x'], h0['y']); await m.wait_for_timeout(650)
    for d in range(1, 9): await finger(m, 'touchMove', h0['x'], h0['y'] + d * 4); await m.wait_for_timeout(25)
    await m.wait_for_timeout(300)
    ss, zi = await r(m, '.stopps'), await r(m, '.stopp.zieht')
    letzte = await r(m, '.stopp', 3)
    await bild(m, 'stopp-sortieren', ss['t'] - 14, letzte['b'] + 16, [zug(h0['x'], zi['y'] + 8, h0['x'], zi['y'] + 80, halten=True)])
    await finger(m, 'touchEnd'); await m.wait_for_timeout(500)
    await m.context.close()

    # ----- Teilen, Löschen -----
    m = await L.konto('mia@beispiel.de')
    await gehe(m, '#/einstellungen/freigaben', 1800)
    ne, ta = await r(m, '.kopfzeile .knopf'), await r(m, '.f-tabelle')
    ko, bx = await r(m, '.f-kopieren'), await r(m, '.f-tabelle input[type=checkbox]')
    await bild(m, 'teilen-neu', ne['t'] - 12, ne['b'] + 16, [tipp(dict(x=ne['l'] + 6, y=ne['b'] - 2))])
    await bild(m, 'teilen-tabelle', ta['t'] - 6, ta['b'] + 6, [nr(bx['x'] - 24, bx['y'], 1), nr(ko['l'] - 2, ko['t'], 2)])
    await gehe(m, '#/einstellungen/alben', 1800)
    w = await r(m, '.wisch', 1)
    await finger(m, 'touchStart', 330, w['y'])
    for d in range(1, 12): await finger(m, 'touchMove', 330 - d * 15, w['y']); await m.wait_for_timeout(16)
    await finger(m, 'touchEnd'); await m.wait_for_timeout(700)
    lk, w0, w2 = await r(m, '.wisch.offen .loeschen'), await r(m, '.wisch', 0), await r(m, '.wisch', 2)

    tk = await r(m, '.wisch.offen .teilen')
    await bild(m, 'teilen-zeile', w0['t'], w2['b'], [zug(150, w['y'], 40, w['y']), tipp(dict(x=tk['r'] - 12, y=tk['b'] - 6))])
    # Löschen: Balken halb gefüllt, während der Finger liegt
    await finger(m, 'touchStart', lk['x'], lk['y']); await m.wait_for_timeout(700)
    await bild(m, 'loeschen', w0['t'], w2['b'], [tipp(dict(x=lk['x'], y=lk['y']))])
    await finger(m, 'touchEnd'); await m.wait_for_timeout(400)

    # ----- Konto, Mitteilungen -----
    await gehe(m, '#/einstellungen/konto', 1800)
    nk, nf = await r(m, '.formular .knopf', 0), await r(m, '.formular .feld', 0)
    await bild(m, 'konto-nickname', nf['t'] - 8, nk['b'] + 14, [rand(nk)])
    await gehe(m, '#/einstellungen/benachrichtigungen', 1800)
    sl, s2 = await r(m, '.schalter-liste'), await r(m, '.schalter-zeile .zs', 2)
    await bild(m, 'konto-mitteilungen', sl['t'] - 4, min(sl['b'] + 6, 852), [tipp(s2)])
    await m.context.close()

    # ----- Admin -----
    a = await L.konto('admin@beispiel.de')
    await gehe(a, '#/einstellungen/konten', 1800)
    e = a.locator('.formular > .knopf').first
    await a.locator('.formular .feld input').first.fill('Lena')
    ke, fe = await r(a, '.formular > .knopf'), await r(a, '.formular .feld')
    await bild(a, 'admin-einladen', fe['t'] - 8, ke['b'] + 14, [rand(ke)])
    zeilen = a.locator('a.konto-zeile')
    await zeilen.nth(1).scroll_into_view_if_needed(); await a.evaluate(roll, 400); await a.wait_for_timeout(400)
    z0, z1, z2 = await r(a, 'a.konto-zeile', 0), await r(a, 'a.konto-zeile', 1), await r(a, 'a.konto-zeile', 2)
    await bild(a, 'admin-konten', z0['t'], z2['b'] + 2, [tipp(dict(x=300, y=z1['y'])), zug(350, z2['y'], 230, z2['y'])])
    await gehe(a, '#/einstellungen/ueber', 1500)
    be = await r(a, '.unterseite-bearbeiten')
    await bild(a, 'admin-infoseite', 0, 180, [tipp(dict(x=be['l'] + 2, y=be['b'] - 8))])
    await a.context.close()


async def main():
    ZIEL.mkdir(parents=True, exist_ok=True)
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
