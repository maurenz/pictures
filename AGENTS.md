# Hinweise für KI-Agenten (und Menschen), die dieses Projekt warten

Stand: November 2026. Lies diese Datei zuerst, bevor du etwas änderst. Sie beschreibt die Ecksteine, die Grenzen und
die Wartung. Details zur Bedienung stehen in `ANLEITUNG.md`, zum Hochladen in `README.md`.

- Ideen für später (mehrere Nutzer, Datenschutz-Einstellungen, Logo-Idee): `docs/IDEEN.md`.

## Was das Projekt ist

Ein privates Foto-Portfolio („Pictures“) einer einzelnen Person. Deutsch, mobile first, schwarz auf viel Weiß,
Schrift Urbanist (nur serifenlos), Akzentfarbe Orange (#ff6a13). Kein SEO, `noindex` überall. Ansichten: Globus
(Startansicht), Zeitstrahl, Kontaktbogen, Albumansicht; dazu die Verwaltung als Unterseiten der Einstellungen (`#/einstellungen/…`).

## Ecksteine der Architektur (nicht leichtfertig ändern)

1. **Öffentliche Seite ist statisch.** `website/index.html` + `assets/app.js` + `assets/app.css` lesen nur
   `data/site.json` (bzw. bei Freigabelinks `data/f/<schlüssel>.json`) und die Bilder aus `media/`. Kein PHP im
   öffentlichen Teil. Das hält die Angriffsfläche klein und die Seite schnell.
2. **Verwaltung = PHP ohne Datenbank.** Server: `website/admin/api.php` + `lib.php`. Oberfläche: `src/verwaltung.js`
   (+ `verwaltung.css`, alle Regeln unter `.vw` eingegrenzt) → `assets/verwaltung.*`, wird von der Website erst beim
   Öffnen einer Verwaltungsseite nachgeladen (`verwaltungLaden`, `window.Verwaltung.zeigen(ziel, {seite, nr})`,
   `verlassen()` sichert/fragt bei ungespeicherten Änderungen). Unterseiten (`UNTERSEITEN` in `app.js`):
   alben, reisen (heißt „Routen“), freigaben, konto, konten + mail (nur Admin), einladung/<schlüssel> + passwort/<schlüssel>
   (ohne Anmeldung, `schluessel: true`), ueber, impressum, datenschutz (Tiefe 1), album/<nr|neu>,
   reise/<nr|neu> (Tiefe 2, ohne Leiste). Tiefer = von rechts herein, zurück = nach rechts hinaus. `/admin/` leitet
   nur noch auf `#/einstellungen/alben` weiter; eine eigene Verwaltungsseite gibt es nicht mehr. Daten liegen in `storage/db.json`
   (Dateisperre `flock`, atomares Schreiben, 14 Tagessicherungen in `storage/backup/`). Jede Änderung exportiert
   `data/site.json` und die Freigabe-Dateien neu (`exportieren()` in `lib.php`). SQLite war angedacht, ist aber
   bewusst noch nicht umgesetzt.
3. **Inhalte liegen nur auf dem Server.** `storage/`, `media/`, `data/` sind nicht im Repository. Der Workflow
   `.github/workflows/website.yml` lädt nur Programmdateien hoch (lftp über FTPS, ohne `--delete`, mit Ausschlüssen)
   und bricht ab, wenn diese Ordner im Repository auftauchen. **Niemals** diese Ordner hochladen, überschreiben oder
   löschen.
4. **Bilder:** Der Browser verkleinert vor dem Upload auf 4096 px (längste Kante). Der Server kodiert jedes Bild mit
   GD neu (entfernt dabei sicher alle Metadaten inkl. GPS) und erzeugt `NNN-<größe>.webp` in den Stufen
   4096 (nur Zoom), 2560, 1600, 800, 400. Die Website nutzt bis 2560 per `srcset`; 4096 wird erst beim Zoomen
   geladen (`zoomBildLaden`). Ältere Fotos haben keine 4096-Stufe – das ist in Ordnung.
5. **Sichtbarkeit pro Album und Route:** `entwurf` (nirgends), `link` (nur über Freigaben), `online` (öffentlich).
   Freigaben (`db.freigaben[]`: `id`, `token`, `name`, `alben[]`, `reisen[]`, `aktiv`; Verwaltung als Tabelle: Spalte je Link,
   Zeile je Album und Route mit Status „Mit Link“) sind geheime Links `/?f=<token>` zur
   ganzen Website plus den gewählten `link`-Alben. Der Schlüssel hat 128 Bit; die Website merkt ihn im
   `localStorage`. Erneuern/Deaktivieren/Löschen entfernt die Datei `data/f/<token>.json` → alter Link liefert 404.
   Bilddateien selbst sind nicht geschützt (wer die Adresse kennt, kann sie laden) – das ist so gewollt.
   **Besitzeransicht:** Nach dem Anmelden in der Verwaltung speichert der Browser `localStorage.besitzer`
   (`db.besitzerToken`); die Website lädt dann `data/f/<besitzerToken>.json` mit allen Alben (auch Entwürfe und
   „Mit Link“) – wichtig für die Web-App vom Home-Bildschirm, die nur die Hauptadresse öffnet. Abmelden löscht den
   Schlüssel auf dem Gerät, ein Passwortwechsel erneuert ihn (alte Geräte sehen wieder nur Öffentliches).
6. **Albumnummern** sind chronologisch (ältestes = 01) über die jeweils sichtbare Menge; Fotonummern folgen der
   Reihenfolge im Album. Nummern auf dem Server werden nie wiederverwendet (`naechstesAlbum`, `naechstesFoto`).
7. **Kontaktbogen** zeigt die Fotos nach Alben gruppiert (`bogenBauen`). Ein sortierbarer Bildindex (Zeit/Farbe/
   Zufall) wurde ausprobiert und auf Wunsch zurückgenommen; die Farbe je Foto (`foto.farbe`, `bild_farbe`,
   `farben_nachtragen`) wird weiter berechnet und steht für spätere Ideen bereit.
8. **Zeitliche Ordnung** im selben Monat: kürzeste Reiseroute (`beste_folge` in PHP und `besteFolge` in JS –
   beide gleich halten).
9. **Reisen** (`db.reisen[]`: `nr`, `titel`, `text`, `status` entwurf|link|online, `stopps[]` mit `ort`, `datum`
   JJJJ-MM-TT, `verkehr`, `notiz`, `album` nr|null). Export nur Online-Reisen (Besitzeransicht: alle); ein
   verknüpftes Album erscheint nur, wenn es im selben Export sichtbar ist (`reise_oeffentlich`). Geplant = erstes
   Datum in der Zukunft (wird im Browser berechnet). Album löschen löst Verknüpfungen, Stopps bleiben.
10. **Oberfläche der Website:** Leiste unten (`.leiste` in `index.html`: Zeitstrahl, Globus, Kacheln, Plus,
   Einstellungen), Schalter „Alben/Routen“ oben rechts (`modusSetzen`, gemerkt in `localStorage.modus`, nur wenn
   Reisen existieren). Im Routen-Modus: Globus zeigt Stopps (`reisePunkteBilden`) und Großkreis-Routen
   (`routenSetzen`), Zeitstrahl und Kacheln zeigen Reisen. `#/reise/<nr>` = Karte (zoombar: Rad, Zwei-Finger, Ziehen, Doppeltipp; Grundansicht = ganze Route ist zugleich kleinster Zoom) + Streifen mit dem ersten Foto je Stopp (`reiseZeigen`). `#/reise/<nr>/<k>` = alle Fotos der Reise als ein Album (`reiseAlbum`: Fotos tragen `quelle` = Quellalbum, Bildpfade nutzen `foto.quelle || album`), die Reise bleibt darunter offen.
   `#/einstellungen` = Anmeldung (E-Mail + Passwort über `admin/api.php`) bzw. Verwaltungslinks. Plus: abgemeldet →
   Einstellungen, angemeldet → „Neues Album“/„Neue Reise“ (Verwaltung). Kein Fuß mehr; Über mich, Impressum,
   Datenschutz stehen in den Einstellungen. „Dunkles Design“ ist ein Platzhalter ohne Funktion (Schalter federt zurück).
11. **Anmeldung:** Passwort plus optionale Anmelde-E-Mail (`db.email`). Ist eine hinterlegt, muss sie passen; die
   erste Anmeldung mit E-Mail übernimmt sie. Ändern in der Verwaltung (Einstellungen, mit Passwort). „Passwort
   vergessen“ per Mail gibt es noch nicht (siehe `docs/IDEEN.md`).

## Sicherheit (Stand und offene Punkte)

- Konten (`website/admin/konten.php`): `db.nutzer[]` mit id, email, nick, passwort (Argon2id), rolle (`admin`|`nutzer`),
  besitzerToken. Alben, Reisen, Freigaben tragen `nutzer` (Besitzer). `album_finden()` und `darf()` prüfen Rechte;
  der Admin darf alles. Sitzung: `$_SESSION['nutzer']`, `ich()`. Einladungen und „Passwort vergessen“ als
  Einmal-Schlüssel (nur SHA-256 gespeichert; 14 Tage bzw. 60 Minuten). Umstellung: `db_migrieren()` legt das alte
  Passwort als `altPasswort` ab; erste Anmeldung damit = privates Konto (übernimmt alle Inhalte), zweite = Admin.
  Keine Adressen im Code (Repository ist öffentlich). Mailversand: eigener SMTP-Client (`smtp_senden`, Port 465
  TLS oder 587 STARTTLS Pflicht, Zertifikat wird geprüft), Zugang in `storage/mail.json` (0600).
- Export: Alben und Reisen tragen `von` (Konto-id), `personen` [{id, name}] nur mit Nickname. Besitzeransicht je
  Konto `data/f/<besitzerToken>.json` (öffentlich + eigene, Admin: alles). Personenfilter am Logo: `personSetzen()`,
  `datenFiltern()` in `app.js` bauen Zeitstrahl, Globuspunkte, Routen und Kacheln neu; Wahl in localStorage `person`.
- Einstellungs-Unterseiten: Wischen von links nach rechts = zurück (`zurueckWischen`, Ausnahmen: Eingabefelder,
  Karten, Fotoraster).
- Rechte: `darf()` = nur Besitzer (Admin liest nur), `darf_sehen()`/`darf_freigabe()` = Besitzer oder Admin.
  Konto löschen = `geloescht` setzen (Login gesperrt, Inhalte im Export ausgeblendet); `konten_aufraeumen()`
  entfernt nach `LOESCH_TAGE` Konto, Alben (mit `media/<nr>`), Routen, Freigaben. Kurzlinks `domain/<schlüssel>`
  (Rewrite in `.htaccess` → `index.html`, `start()` fragt `schluessel_art` und leitet auf `#/einstellungen/...`).
  Verwaltungslisten: `wischZeile()` (nach links wischen → „Teilen“ dahinter, nur Alben und Routen).
- Benachrichtigungen (`website/admin/mitteilungen.php`): `sichtbarSeit` wird beim Schreiben gestempelt, sobald ein
  Album online + mit Fotos ist; gemeldet wird `MELDEN_NACH` Sekunden nach dem letzten Foto (`fotosZeit`), lazy über
  `aktion=puls` (Website ruft es beim Öffnen auf; Cronjob empfohlen). Web-Push ohne Bibliothek (RFC 8291 aes128gcm,
  VAPID ES256, Schlüssel in `storage/vapid.json`), Abos in `nutzer[].push`. Ungesehen: angemeldet serverseitig
  (`gesehen`, `gesehenAb`, per Besitzer-Token ohne Sitzung), sonst localStorage. Markierung: Klasse `ungesehen`
  (`neuMarkieren()`); `sw.js` im Webroot zeigt Mitteilungen und setzt die Zahl am Symbol. Admin darf bestehende
  Alben/Routen bearbeiten, aber keine anlegen; Kontodetail `#/einstellungen/nutzer/<id>` (`konto_aendern`).
- Protokoll (`website/admin/protokoll.php`, `storage/protokoll/JJJJ-MM.log`, eine JSON-Zeile je Ereignis, sofort geschrieben): `protokoll('ereignis',
  [...], $konto)` nach jeder neuen Änderungsaktion aufrufen, `protokoll_bei_fehler()` davor, wenn auch das Scheitern zählt; Bezeichnung in
  `P_GRUPPEN` (`verwaltung.js`) ergänzen. Nie Passwörter, Schlüssel, Links, IP-Adressen oder volle E-Mail-Adressen; keine regelmäßigen
  Zustandsmeldungen. Aufbewahrung 90 Tage. `vorgang()` verbindet alle Schritte eines Einmal-Links. Ansicht nur für den Admin: `#/einstellungen/protokoll`.
- „Passwort vergessen“: jeder Link gilt 60 Minuten und einmal; weder ein neuer noch ein benutzter Link macht andere ungültig (so gewünscht).
- Sicherheit: Prüfbericht und Regeln in `docs/SICHERHEIT.md` (Push nur an bekannte Dienste, Basisadresse fest,
  HTTPS erzwungen, Hilfsdateien gesperrt). Neue Mail-Betreffs immer über `mime_kopf()`.
- Scrollen am Handy (< 960px): das Dokument scrollt nie (`body` fest), jede `.ansicht` scrollt in sich; Kopf und Leiste
  hängen so nicht am Dokument-Scroll (iOS verschob sie sonst mitten in die Seite). Am Desktop scrollt das Dokument.
- Teilen: `teilen()` in `app.js` (Web Share, sonst Link kopieren), Wischen in den Listen über `window.Pictures.teilen`. Geteilt wird immer
  die Adresse ohne Kontoschlüssel; Alben und Routen „Mit Link“ mit dem Freigabelink (`?f=`).
- „Neu“ ist für ein Konto nur (`ungesehen_fuer`): online, von anderen, nach der Registrierung, noch nicht geöffnet. Danach richten sich Zahl,
  orange Markierung und Versand. Beim Admin zählen seine privaten Konten als eigene (`eigeneKonten`, wählbar unter Benachrichtigungen).
  Ein Push-Abo gehört dem angemeldeten Konto (`pushZuordnen`, `pushTrennen`).
- Bewegungen: gemeinsame Bausteine in `src/bewegung.js`, je Datei eingebunden: `feder` (in JavaScript gerechnet, weil CSS `linear()` in
  Safari ruckelt; unterbrechbar, `ruhig` wird beachtet), `mitRing` (Knopf → Ladekreis → Haken, Weiterleitung erst danach), `ziehSchalter`,
  `segmentFlaeche`, `blattFeder` (Blätter von unten), `klappen`, `rutschen` (Nachbarn), `halteSymbol`/`halteBalken` (gedrückt halten),
  `mitAuge` (Passwort zeigen, solange gedrückt; `feld()` setzt es bei jedem Passwortfeld), `teilStrecke` (Route zeichnet sich).
- Anleitungsbilder: Gesten in `tools/anleitung/bilder.py` (`ziel`, `tipp`, `halten`, `zug`, `bogen`, `zwei`, `mitte`, `nr`); `p` = Reihenfolge, wenn
  mehrere Gesten nacheinander laufen, `b` = zweites Bild zur zweiten Geste. Ringe umrahmen das Ziel, der gefüllte Punkt ist der Finger.
- Alben, Routen und Konten werden nur ganz unten in ihrem Editor gelöscht (`loeschBalken()`), nie in der Liste. Freigabelinks und Einladungen haben keinen Editor: kleiner Löschbalken direkt am Eintrag.
- Anleitungsbilder: Rahmen nur über `ziel((seite, selektor))` in `tools/anleitung/bilder.py`. Form und Rundung kommen aus dem Element, Abstand überall `ABSTAND`; `inhalt=True` für Ziele ohne sichtbare Fläche. Nie von Hand vermessen.
- Fotos sortieren: am Griff sofort, sonst nach einer Sekunde Halten.
- Ohne Internet: `website/sw.js` hält das Grundgerüst (`huelle-<version>`, für alle) und in der installierten App (`puffern`) Daten, Fotos (300 große, 1500
  Vorschaubilder, 30 Tage; Merkzettel in `merk`). `admin/` wird nie gepuffert. Gepufferte Daten tragen `X-Puffer` (netz, server, langsam) und `X-Zeit`.
  Abmelden und eine beendete Freigabe (404) leeren den Puffer. `src/netz.js`: Seite mit der Murmel, immer dieselbe Animation, nur die Notiz (`NOTIZ`) folgt
  dem Grund (`netzGrund`). Ob das WLAN kein Internet hat oder der Server aus ist, kann der Browser nicht unterscheiden.
- Neue Fassungen: das Hochladen setzt die Version in `index.html` und `sw.js` und lädt beide zuletzt hoch. `versionPruefen()` vergleicht mit `sw.js` und lädt
  neu, wenn nichts offen ist. Beim Testen immer ein frisches Browserprofil verwenden, mit Version `dev` bleiben Dateien sonst im Grundgerüst liegen.
- Speichern in den Editoren: nur geänderte Felder senden (`nurGeaendert`), der Server ändert bei vorhandenen Alben/Routen nur, was im Aufruf steht. Nie den
  ganzen Datensatz senden: ein zweites Gerät mit altem Stand setzte sonst den Status zurück. `api('daten')` wartet auf laufende Speicherungen (`SPEICHERT`);
  beim Wechsel in den Hintergrund wird sofort gesichert, bei der Rückkehr der offene Editor aufgefrischt.
- Protokollsuche: Server durchsucht alle Werte (`protokoll_passt`), die Oberfläche schickt zu jedem Wort die passenden Ereignis- und Statuskürzel mit.
- Löschen: immer gedrückt halten. Alben, Routen und Fotos verschwinden sofort aus der Anzeige (`AUSSTEHEND`, `ohneAusstehende`), an den Server
  geht es erst nach sechs Sekunden „Rückgängig“ oder beim Verlassen der Seite (`rueckgaengig`, `jetztAusfuehren`, `keepalive`).
- Unterseiten: die Elternseite bleibt beim Tiefergehen unsichtbar darunter (`el.darunter`) und weicht beim Zurückwischen mit (`seiteEinrichten`).
  `translate` statt `transform` für das Darunterliegende: `.ansicht.an` hält ihr `transform` durch die Einblend-Animation fest.
- Leiste: ein einziger oranger Punkt (`.leiste-punkt`, `punktSetzen`), auf der Weltkugel Teil ihres Symbols, sonst unter dem aktiven Tab.
- Benachrichtigungen: je Schalter ein Symbol (`THEMA` in `bewegung.js`), sichtbar nur fünf Sekunden nach einer Änderung.
- Menü „Erstellen“: ein Wert (Lage des Blatts) steuert auch den orangen Knopf; er wird in der Mulde mitgenommen und wieder in der Leiste abgesetzt.
- Anleitung (`#/einstellungen/anleitung`, `src/anleitung.js`): Kapitel und Stichworte dort, Bilder und Gestenpositionen aus
  `python3 tools/anleitung/bilder.py` (startet eine Wegwerf-Kopie mit erfundenen Daten). Nach sichtbaren Änderungen an der
  Oberfläche neu ausführen, dann `./build.sh`. Keine echten Fotos verwenden, das Repository ist öffentlich.
- Infoseiten (Über die App, Impressum, Datenschutz): Admin ändert sie über „Bearbeiten“ auf der Seite
  (`#/einstellungen/<seite>-bearbeiten`, `aktion=infoseite`), gespeichert in `db.einstellungen` (`ueberApp`, `impressum`,
  `datenschutz`, `kontakt`). `UEBER_TEXT` in `app.js` ist nur noch der Standardtext, solange `ueberApp` leer ist.
- Routen-Editor: Stoppkarte kompakt (Ort + Notiz-/Entfernen-Symbol, darunter Datum/Anreise, Album; Notiz nur nach
  Tipp). Gedrückt halten (420 ms) → `.stopps.sortieren` klappt alle Karten auf Nummer+Name, gehaltene Karte schief,
  Umsortieren per Ziehen (`stoppSortierbar`). Globus: `.gpunkt.hinten`/`.glabel.hinten` ohne Übergang, Einblend-
  Animation nur für sichtbare Punkte (sonst schimmern Punkte der Rückseite kurz durch).
- Login: E-Mail + Passwort je Konto, Einrichtung (ohne Konten) nur mit Einrichtungscode, CSRF-Token im Header `X-CSRF`,
  Sitzungs-Cookie `HttpOnly`, `Secure`, `SameSite=Strict`, Sperre nach 5 Fehlversuchen für 15 Minuten.
- Kopfzeilen und CSP in `website/.htaccess`. Keine externen Quellen auf der öffentlichen Seite (Schrift lokal).
- `storage/` ist doppelt gesperrt: Regel in der Haupt-`.htaccess` und `storage/.htaccess` (wird von
  `speicher_schuetzen()` angelegt, falls sie fehlt). **Offen:** `media/.htaccess` (kein PHP ausführen) liegt nur auf
  dem Server. Weitere Ideen: zweiter Faktor (TOTP) für die Verwaltung, HSTS.
- TLS-Zertifikatsprüfung beim Hochladen niemals abschalten. Secrets: `FTP_SERVER` (Hostname, z. B.
  `a2eeb.netcup.net`), `FTP_BENUTZER`, `FTP_PASSWORT`, `FTP_ORDNER` (`./`). Nie Zugangsdaten ins Repository.

## Bauen, testen, veröffentlichen

- `npm ci` und `./build.sh` → schreibt `website/assets/app.*` und `website/assets/verwaltung.*` (esbuild, ES2020).
  Quellen in `src/`. Nie die gebauten Dateien direkt bearbeiten.
- Cache: `index.html` verweist auf `?v=dev`; der Workflow ersetzt das durch den Commit-Hash.
- Push auf `main` = sofort live. Vorher lokal prüfen, z. B. PHP-Testserver:
  `php -d upload_max_filesize=64M -d post_max_size=64M -S 127.0.0.1:8400 -t <kopie von website/>` mit einem leeren
  `storage/` und einer Datei `storage/einrichtungscode.txt` (mindestens 8 Zeichen) für die Einrichtung.
  Browser-Tests mit Playwright (mobil 390×844 mit Touch, Desktop 1440×900).
- Kartendaten: `node tools/geo.mjs website/assets/geo` (aus `world-atlas`). Regionen/Kontinente:
  `python3 tools/regionen.py <countries.json aus npm-Paket world-countries>` → `src/regionen.json`.

## Wichtige Eigenheiten (sonst gibt es Rückschritte)

- Globus: d3-geo orthographisch in SVG. Zeichnen höchstens 60-mal pro Sekunde (`planen()`), nur sichtbare
  Flächen/Linienstücke, Detailtiefe je nach Zoom (`lod`). Küsten sind Linien; der schwarze Abschluss am Horizont
  ist eine gefüllte Fläche in einem 0,8-px-Ring. Orte werden je nach Zoom zu Gruppen zusammengefasst
  (`ortBaum`, Name: Land, wenn alle Orte des Landes darin liegen, sonst kleinste gemeinsame Region aus
  `ort.regionen`). Nach 10 s ohne Eingabe zurück zur Weltansicht.
- Zeiger auf dem Globus erst beim Ziehen/Zoomen festhalten (`setPointerCapture`), sonst kommen Mausklicks nicht
  bei den Punkten an.
- Album-Zoom nur per Fingern (kein Desktop-Zoom), hält solange ein Finger liegt, springt beim Loslassen zurück.
  Keine `gesture*`-Handler im Album – sie stören das Halten auf iOS.
- Ein weißer Verlauf über der Leiste (`body::after`), in allen Ansichten gleich kurz. Eigene Verläufe mit Klasse `mehr` (`verlaufPruefen()`) nur noch für den Desktop-Zeitstrahl und die Ortsliste am Desktop.
- Ladeplatzhalter jedes Fotos ist seine Hauptfarbe (`farbe`, `platzhalter()`), nicht Grau.
- Album öffnet sich von unten (Transform-Übergang, `.album` mit `will-change: transform`), schließt nach unten; dunkler Seitenhintergrund erst nach dem Hereinschieben.
- Album: Ziehen nach unten (auf der Bühne) schließt das Album und führt zu `app.letzteUebersicht` zurück
  (Karte, Zeitstrahl oder Kontaktbogen). Dabei ohne View-Transition des Titels (`weggewischt`).
- Globus-Liste (`.blatt`): mobil an `body` gehängt (die `.ansicht` ist transformiert, `position: fixed` bezöge sich sonst auf sie), Desktop in der Globus-Ansicht; schließt beim Verlassen der Weltkarte. Mobil reicht sie bis zum unteren Rand (Innenabstand = Leiste) und läuft unter dem einen Verlauf `body::after` aus, ohne eigenen Verlauf. Sitzt über der Leiste, Höhe = Einträge (höchstens die ersten fünf, gemessen), per Touch nach unten wegziehbar (`blattWischen`). Umschalten Alben/Routen schließt sie und holt die Erde in die Mitte zurück. Tipps auf `.glabel` gelten nicht als Tipp ins Leere.
- Globus: Namensschilder liegen in eigener Ebene `.namen` über allen Punkten; Zustandsklassen werden per MutationObserver vom Punkt gespiegelt, `transform` wird gemeinsam gesetzt.
- Logo „Orbit“ (offener Ring mit orangem Punkt): im Kopf als Inline-SVG plus Wortmarke „Franzi & Mauritz“ (Handy zweizeilig, Desktop einzeilig); App-Icons
  (`apple-touch-icon.png`, `icon-192/512.png`, `icon-maskable-512.png`, Favicon) sind daraus gerendert, schwarzer Ring auf Weiß, Quelle `assets/icon.svg`.
- iOS als App vom Home-Bildschirm: kein `apple-mobile-web-app-status-bar-style` setzen (sonst bleibt die
  Statusleiste im Dunkelmodus weiß). Dadurch zählt iOS die Statusleiste in `100vh`/`100svh` mit → feste Seiten mit
  `position: fixed; inset: 0` statt vh-Höhen.
- Titel der Globus-Infozeile bestehen dauerhaft aus Einzelbuchstaben (gleiche Laufweite vor/nach der Animation).
- Alte Browser berücksichtigen: keine sehr neue CSS-Syntax ohne Rückfall (z. B. `rgba()` statt `rgb(… / …)`).

## Wartung

- PHP: läuft mit 8.3–8.5. Bei Updates `php -l` auf `website/admin/*.php` und einen Upload testen (GD mit WebP).
- Abhängigkeiten gering halten. `npm audit` gelegentlich; nur Build-Werkzeuge, nichts wird zur Laufzeit geladen.
- Sicherung: der Hoster sichert täglich. `storage/backup/` enthält nur `db.json`-Stände, keine Bilder.
- Ortssuche nutzt Nominatim (OpenStreetMap) über `api.php?aktion=ort`, höchstens 1 Anfrage/s.
- Stil der Benutzeroberfläche: sachlich, deutsch, keine Emojis. Änderungen am Aussehen vorher mit der
  Eigentümerin bzw. dem Eigentümer abstimmen und Entwürfe zeigen.
