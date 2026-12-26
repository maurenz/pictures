# Foto-Portfolio · Anleitung

## Inhalt dieses Pakets

| Ordner / Datei | Zweck |
|---|---|
| `website/` | **Das ist die Website.** Der Inhalt dieses Ordners kommt auf den Webspace. |
| `EINRICHTUNGSCODE.txt` | Einmaliger Code für die erste Anmeldung. **Nicht hochladen.** |
| `quellcode/` | Lesbarer Quellcode für spätere Änderungen. Wird nicht hochgeladen. |
| `ANLEITUNG.md` | Diese Anleitung |

Im Ordner `website/`:

| Ordner | Inhalt | Bei Updates überschreiben? |
|---|---|---|
| `index.html`, `assets/` | Öffentliche Website (Schrift, Karten, Programmcode) | ja |
| `admin/` | Verwaltung | ja |
| `data/` | `site.json`, wird von der Verwaltung automatisch erzeugt | **nein** |
| `media/` | Deine Fotos in allen Größen | **nein** |
| `storage/` | Interne Daten: Alben, Passwort, Sicherungen. Von außen gesperrt. | **nein** |
| `.htaccess` | Server-Regeln: `noindex`, Schutz, Zwischenspeicher | ja |

---

## Installation bei netcup (einmalig)

### Schritt 1 · HTTPS prüfen

1. Im netcup **Webhosting Control Panel** (Plesk) die Domain öffnen.
2. Unter **SSL/TLS-Zertifikate** ein Zertifikat aktivieren (z. B. das kostenlose Let's Encrypt), falls noch keins aktiv ist.
3. Optional die Option **„Dauerhafte, SEO-sichere 301-Weiterleitung von HTTP zu HTTPS“** einschalten.

Ohne HTTPS würde das Passwort der Verwaltung unverschlüsselt übertragen. Die Verwaltung zeigt dann einen Warnhinweis.

### Schritt 2 · Alte Testdatei entfernen

Falls `technik-test.php` und der Ordner `_technik-test` noch auf dem Webspace liegen: beide löschen.

### Schritt 3 · Dateien hochladen

**Variante A: Dateimanager im Control Panel (am einfachsten)**

1. Im Control Panel **Dateien** öffnen und in den Ordner der Domain wechseln (meist `httpdocs`).
2. Vorhandene Platzhalterdateien (z. B. `index.html` von netcup) löschen.
3. Den Ordner `website/` auf deinem Rechner als ZIP packen. Wichtig: Gepackt wird der **Inhalt** des Ordners, nicht der Ordner selbst.
4. Die ZIP-Datei hochladen, mit Rechtsklick **Extrahieren** wählen und die ZIP danach löschen.
5. Prüfen, dass `index.html`, `.htaccess`, `admin/`, `assets/` usw. direkt in `httpdocs` liegen und nicht in einem Unterordner.

**Variante B: FTP-Programm (z. B. FileZilla)**

1. Mit den FTP-Zugangsdaten aus dem Control Panel verbinden.
2. Im FTP-Programm **versteckte Dateien anzeigen** einschalten. Sonst fehlt die Datei `.htaccess`.
3. Den **Inhalt** von `website/` in den Ordner der Domain (`httpdocs`) hochladen.

### Schritt 4 · Verwaltung einrichten

1. `https://deine-domain.de/#/einstellungen/alben` aufrufen (oder `/admin/`, das leitet dorthin weiter).
2. Den Code aus `EINRICHTUNGSCODE.txt` eingeben. Groß- und Kleinschreibung spielt keine Rolle.
3. Ein Passwort mit mindestens 10 Zeichen wählen und wiederholen.
4. Nach **Einrichten** ist der Code verbraucht und wird gelöscht.

### Schritt 5 · Impressum und Datenschutz ausfüllen

Als Admin anmelden, unter **Einstellungen → Info** die Seite (Über die App, Impressum oder Datenschutz) öffnen und oben rechts **Bearbeiten** tippen. Für Impressum und Datenschutzerklärung sind Vorlagen vorbereitet:

- Alle Platzhalter in eckigen Klammern `[ ]` ersetzen.
- In der Datenschutzerklärung die Speicherdauer der Server-Logdateien eintragen. Sie steht in deinem netcup-Vertrag oder im Control Panel.
- Die Angaben zum Hoster prüfen: Name und Anschrift von netcup, sowie ob ein Vertrag zur Auftragsverarbeitung (AV-Vertrag) besteht. Den AV-Vertrag kannst du im netcup Customer Control Panel abschließen.
- Optional unter „Über die App“ eine Kontakt-E-Mail eintragen. Ein leerer Text setzt dort den ursprünglichen Text zurück.
- **Speichern** tippen. Die Änderung ist sofort öffentlich.

Die Vorlagen sind keine Rechtsberatung.

---

## Bedienung der Verwaltung

Die Verwaltung steckt in den **Einstellungen** der Website (Personensymbol unten rechts): Alben, Routen, Freigaben und Konto. Jede Seite schiebt sich von rechts herein; der Pfeil oben links führt zurück. Das Kamera-Symbol unten führt direkt zu „Neues Album“ und „Neue Route“.

**Neues Album**

1. **Alben** → **+ Neues Album**.
2. Titel eingeben.
3. **Ort:** z. B. „Kyoto“ oder „Japan“ eintippen und einen Vorschlag wählen. Die Karte zeigt zur Kontrolle die Position.
4. Monat und Jahr wählen, optional einen Kurztext schreiben.
5. **Speichern**. Erst danach lassen sich Fotos hinzufügen.

**Fotos hinzufügen**

- Auf **+ Fotos hinzufügen** tippen. Am Rechner kannst du die Dateien auch einfach auf den Fotobereich ziehen.
- Jedes Foto wird im Browser auf 2560 px verkleinert. GPS-Daten werden entfernt, Kameradaten bleiben erhalten.
- Originale werden nie gespeichert. Pro Foto belegt der Webspace etwa 1 bis 2 MB.
- iPhone-Fotos (HEIC) funktionieren am iPhone mit Safari direkt. In Chrome am Rechner kann HEIC fehlschlagen, dann vorher als JPEG exportieren.

**Ordnen**

- **Griff** (Punkte oben rechts an einer Kachel) ziehen, um die Reihenfolge zu ändern. Ohne Griff geht es auch: ein Foto eine Sekunde gedrückt halten, dann ziehen. Die Reihenfolge wird sofort gespeichert.
- **Stern** antippen, um das Titelbild festzulegen. Es erscheint am Desktop als Vorschau im Zeitstrahl.

**Löschen**

- Ein Foto löschst du, indem du das **×** auf der Kachel gedrückt hältst, bis der Kreis voll ist. Danach geht sechs Sekunden lang **Rückgängig**.

**Veröffentlichen**

- **Status: Online** setzen und **Speichern**. Nur Alben, die online sind und mindestens ein Foto haben, erscheinen auf der Website.

**Nummern**

- Alben und Fotos werden automatisch fortlaufend nummeriert.
- Die Nummern ändern sich nie und werden auch nach dem Löschen nicht neu vergeben. Ein Foto heißt dauerhaft z. B. `12/003`.

**Direktlinks**

- Jedes Foto hat eine eigene Adresse, z. B. `https://deine-domain.de/#/album/12/3`.

---

## Reisen

Unter **Routen** (Einstellungen) legst du geplante oder vergangene Reisen an:

- **Titel**, optional ein kurzer **Text**, **Status** Entwurf, Mit Link oder Online. „Mit Link“ heißt: nur über einen Link unter **Freigaben** sichtbar, der diese Route enthält. Online heißt: auf der Website sichtbar, auch wenn die Reise erst geplant ist.
- **Stopps** in der Reihenfolge der Route: Ort (Suche wie bei Alben), ein Datum, wie ihr angereist seid, optional ein **Album** mit den Fotos dieses Stopps und eine **Notiz**. Stopps ohne Album erscheinen auf der Website als Textblatt.
- Mit ↑ und ↓ sortierst du die Stopps um. **Reise speichern** nicht vergessen.

Auf der Website schaltet der Schalter oben rechts zwischen **Alben** und **Routen** um. Im Routen-Modus zeigen Globus, Zeitstrahl und Kacheln die Reisen; ein Tipp auf eine Reise öffnet Karte und alle Fotos zum Durchwischen.

## Konten und Anmelden

Die Website hat Konten für mehrere Personen. Jede Person meldet sich mit **E-Mail und Passwort** an (Personensymbol unten rechts → Einstellungen) und bearbeitet nur ihre eigenen Alben, Routen und Freigaben. Das **Admin-Konto** sieht und bearbeitet alles und verwaltet zusätzlich Konten, Einladungen und den E-Mail-Versand.

### Umstellung von der bisherigen Einzelanmeldung (einmalig)

Nach dem Update gilt das bisherige Passwort noch für genau zwei neue Konten:

1. **Zuerst** mit der privaten Adresse und dem bisherigen Passwort anmelden. Daraus entsteht das private Konto; es übernimmt alle bisherigen Alben, Routen und Freigaben.
2. **Danach** abmelden und mit der Admin-Adresse und demselben Passwort anmelden. Daraus entsteht das Admin-Konto. Ab jetzt gilt das alte Passwort nicht mehr allein.
3. Im Admin-Konto unter Konto ein **neues Passwort** setzen, damit sich beide Konten unterscheiden.

Die Reihenfolge ist wichtig: Das erste Konto bekommt die Inhalte, das zweite wird Admin.

### Personen einladen

Admin → Einstellungen → **Konten und Einladungen** → optional Nickname vorgeben → **Einladungslink erstellen**. Der Link hat die Form `https://deine-domain.de/<Zufallsfolge>`, ist einmal verwendbar und 14 Tage gültig; er wird nur in diesem Moment angezeigt. Wer ihn öffnet, legt selbst E-Mail und Passwort fest (der vorgegebene Nickname ist eingetragen). Offene Einladungen lassen sich zurückziehen.

### Konten löschen

In der Kontenliste das Konto öffnen und ganz unten **Konto löschen** gedrückt halten. Ab sofort ist keine Anmeldung mehr möglich und die Inhalte der Person sind unsichtbar. 7 Tage lang zeigt die Liste das Konto durchgestrichen mit **Wiederherstellen**; danach werden Konto, Alben samt Fotos, Routen und Freigaben endgültig entfernt. Das Admin-Konto steht immer oben und lässt sich nicht löschen.

### Der Admin liest nur

Das Admin-Konto legt keine Alben oder Routen an und ändert keine. Es sieht alle Inhalte (Alben öffnen sich als Vorschau) und kann Freigabelinks für alle Alben und Routen verwalten.

### Protokoll

Unter **Einstellungen → Protokoll** (nur Admin) stehen alle Ereignisse, das neueste oben: Anmeldungen, jeder Schritt von „Passwort vergessen“, E-Mails, Änderungen an Alben, Routen, Freigaben und Konten sowie Fehler. **Aktualisieren** holt den neuesten Stand. Das **Suchfeld** oben durchsucht alle Angaben aller Einträge, auch Zeit und Datum (z. B. `26.12.`); mehrere Wörter müssen alle vorkommen. Ein Eintrag zeigt nach dem Antippen alle Angaben, **Ganzen Vorgang zeigen** alle Schritte zu einem Link.

Dieselben Zeilen liegen auf dem Server in `storage/protokoll/JJJJ-MM.log`, dort steht das neueste unten. Jedes Ereignis wird sofort geschrieben und nach 90 Tagen gelöscht. Passwörter, Links und IP-Adressen werden nicht festgehalten, E-Mail-Adressen nur angedeutet.

„An Mailserver übergeben“ heißt: Der Mailserver hat die Nachricht angenommen. Ob sie im Posteingang oder im Spam-Ordner landet, entscheidet der Anbieter der empfangenden Person.

### Ohne Internet

Kopf, Menü und Einstellungen erscheinen auch ohne Internet, sobald die Seite einmal mit Verbindung geöffnet war. Als App auf dem Home-Bildschirm zeigt sie außerdem die Albenliste, Weltkugel, Routen und zuletzt angesehene Fotos (die letzten 300 großen, höchstens 30 Tage). Oben steht dann **Offline**, ein Tipp darauf nennt den Stand. Hochladen, Bearbeiten und Löschen brauchen Internet. Abmelden entfernt alles Gepufferte vom Gerät.

Ist nichts gepuffert, erscheint die Seite mit der Murmel. Die Notiz nennt den Grund: **Kein Internet**, **Keine Verbindung** (Website nicht erreichbar oder WLAN ohne Internet), **Dauert länger** oder **Problem auf der Website**. Sobald es wieder geht, lädt die Seite von selbst.

Neue Fassungen lädt die App selbst, sobald nichts Ungespeichertes offen ist.

### Alben und Routen löschen

Alben und Routen löschst du nur in ihrem Editor: ganz unten **Album löschen** oder **Route löschen** gedrückt halten, bis der Balken voll ist. In den Listen führt Wischen nach links nur zu **Teilen**. Wer vorher loslässt, löscht nichts. Danach geht sechs Sekunden lang **Rückgängig**.

### Nickname und Personenauswahl

Der Nickname erscheint öffentlich in der Auswahl oben links (Tipp auf Logo und Schriftzug, sobald mindestens zwei Personen Inhalte haben). Dort lässt sich zwischen **Alle** und einer Person wählen; Globus, Zeitstrahl, Kacheln und Routen zeigen dann nur deren Inhalte, und statt des Schriftzugs steht ihr Name. E-Mail-Adressen erscheinen nirgends öffentlich. Nickname, E-Mail und Passwort ändert jede Person unter **Konto**.

### E-Mail-Versand einrichten (für „Passwort vergessen“)

1. Im netcup-Kundenbereich (Webhosting → E-Mail) ein Postfach anlegen, z. B. `noreply@deine-domain.de`.
2. Admin → Einstellungen → **E-Mail-Versand**: SMTP-Server (steht beim Postfach, Form `mxXXXX.netcup.net`), Port **465**, Benutzername (die volle Adresse), Passwort des Postfachs, Absenderadresse und Absendername eintragen, **Speichern**.
3. **Testnachricht an mich** prüft die Verbindung (geht an die Adresse des Admin-Kontos).

Die Zugangsdaten liegen nur auf dem Server in `storage/mail.json` (von außen gesperrt), nie im Repository.

### Benachrichtigungen

Jede Person stellt unter Einstellungen → **Benachrichtigungen** ein, worüber sie informiert wird (der Admin kann das auch je Konto unter Konten → Person). Standard: Mitteilung aufs Handy und Zahl am App-Symbol an, E-Mails aus.

- **Mitteilungen aufs Handy:** Auf dem iPhone nur, wenn die Seite installiert ist (Safari → Teilen → „Zum Home-Bildschirm“) und von dort geöffnet wird. Einmal „Aktivieren“ tippen und erlauben – das verlangt Apple, ganz automatisch geht es nicht.
- **Ungesehene Alben** haben einen orangen Punkt: am Ortsnamen auf dem Globus, als Punkt im Zeitstrahl und am Titel bei den Kacheln. Angemeldet gilt das über alle Geräte, ohne Anmeldung pro Gerät.
- Neue Alben werden gemeldet, sobald sie online sind und 5 Minuten lang keine Fotos mehr dazukamen.

**Empfohlen: Cronjob.** Verschickt wird, sobald jemand die Website öffnet. Zuverlässiger ist ein Cronjob im netcup-Panel (Webhosting → Cronjobs), der alle 5 Minuten diese Adresse aufruft: `https://deine-domain.de/admin/api.php?aktion=puls`

### Notfall: kein Konto kommt mehr hinein

Wenn auch „Passwort vergessen“ nicht hilft (z. B. Mailversand nicht eingerichtet): Per FTP `storage/db.json` sichern, bei dem betroffenen Konto unter `"nutzer"` den Wert von `"passwort"` durch einen neuen Hash ersetzen lassen oder die Hilfe einer kundigen Person holen. Ohne Konten (leere Liste `"nutzer"`) führt `storage/einrichtungscode.txt` (selbst gewählter Code, mindestens 8 Zeichen) wieder zur Einrichtung eines Admin-Kontos.

## Updates einspielen

Nur `index.html`, `.htaccess`, `assets/` und `admin/` ersetzen. **`storage/`, `media/` und `data/` nie überschreiben**, dort liegen deine Inhalte.

---

## Technik in Kürze

- **Öffentliche Website:** reines HTML, CSS und JavaScript.
  - Sie liest `data/site.json`.
  - Sie setzt keine Cookies und verwendet kein Tracking.
  - Schrift (Urbanist, SIL Open Font License) und Kartendaten (Natural Earth, gemeinfrei) liegen auf dem eigenen Server.
- **Suchmaschinen:** `noindex` steht im HTML und im Server-Header. Es gibt keine Sitemap. Die Seite ist nur über die Domain direkt erreichbar.
- **Verwaltung:**
  - PHP ab Version 8.1 (getestet mit 8.3, gebaut für 8.5), ohne MySQL. Die Daten liegen in `storage/db.json`.
  - Login mit Argon2id-Passwort-Hash, Schutz gegen gefälschte Anfragen (CSRF) und eine Sperre von 15 Minuten nach 5 Fehlversuchen.
- **Ortssuche:**
  - Sie nutzt OpenStreetMap (Nominatim) und läuft nur in der Verwaltung über den eigenen Server.
  - Besucher der Website haben keinen Kontakt zu OpenStreetMap.
  - Gemäß den Nutzungsregeln wird höchstens eine Anfrage pro Sekunde gestellt.
- **Bilder:**
  - Größen 2560, 1600, 800 und 400 px als WebP. Ist WebP nicht verfügbar, wird JPEG verwendet.
  - Die Website lädt je nach Bildschirm automatisch die passende Größe.

## Änderungen am Code (optional)

Im Ordner `quellcode/` liegt der lesbare Code. Zum Neubauen wird Node.js benötigt:

```
cd quellcode
npm install
./build.sh
```

Danach liegen die fertigen Dateien in `quellcode/dist/`. Hochgeladen werden davon `assets/app.js`, `assets/app.css`, `assets/verwaltung.js` und `assets/verwaltung.css`.
