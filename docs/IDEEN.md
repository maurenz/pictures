# Ideen für später

Gesammelte, noch nicht umgesetzte Ideen. Stand: 30.11.2026. Vor der Umsetzung mit den Besitzern abstimmen.

## Offene Fehler (gemeldet 30.11.2026, noch nicht behoben)

1. **Globus bleibt nach oben verschoben:** Punkt mit mehreren Alben antippen (Liste unten offen), dann Alben/Routen
   umschalten. Die Liste verschwindet, die Erde bleibt oben. Soll: Erde wieder nach unten, sobald die Liste weg ist.
   Vermutete Ursache: `modusSetzen()` ruft `blattSchliessen(true)` – mit `gleichNeu = true` entfällt
   `app.globus.mitteZurueck()`. Prüfen, ob `blattSchliessen()` ohne Argument reicht.
2. **Liste der Orte zu hoch und wächst:** Höhe auf höchstens 5 Einträge begrenzen; bei 2 Einträgen nur so hoch wie
   diese 2. Bei wiederholtem Öffnen und Umschalten Alben/Routen wird sie jedes Mal höher. Vermutete Ursachen: unten
   `padding-bottom: calc(var(--leiste) - 6px)` (Platz für die Leiste) macht kurze Listen sehr hoch; die Verschiebung
   der Erde (`zeigen(p, oben, unten)` misst die Listenhöhe) summiert sich, wenn `mitteZurueck()` ausbleibt.
   Beim Beheben alle Fehler rund um „Liste offen + Umschalten Alben/Routen“ mitprüfen.

## Mehrere Nutzer und „Meine Inhalte“

- Jedes Album und jede Reise gehört genau einer Person; andere werden eingeladen.
- Rollen: Betrachter (dürfen nicht öffentliche Inhalte sehen), Mitwirkende (Fotos und Stopps hinzufügen, nur Eigenes löschen), Besitzer (alles, auch Freigaben und Löschen).
- „Meine Inhalte“ mit zwei Listen: „Von mir“ und „Mit mir geteilt“.
- Einladen per E-Mail mit Einladungslink; ohne Konto wird über den Link eines angelegt.
- Neue Sichtbarkeit „Für Eingeladene“ neben Entwurf, Mit Link, Online. Eingeladene sehen geteilte Inhalte nach der Anmeldung in Globus, Zeitstrahl und Kacheln, mit Hinweis, von wem sie stammen.
- Gemeinsame Reisen: Stopps und Alben mehrerer Personen; jeder Stopp merkt sich, wer ihn angelegt hat.
- Kontoübersicht je Person: Profil (Name, Bild, E-Mail, Passwort, optional Zwei-Faktor), Freigaben je Person, Benachrichtigungen, Datenexport und Konto löschen, Nutzerverwaltung nur für den Besitzer.

Technische Folgen:
- Nutzertabelle (E-Mail, Passwort-Hash, Name); die heutige Einzelanmeldung wird das erste Konto.
- JSON-Datenbank reicht dafür nicht mehr (gleichzeitiges Schreiben): Umstieg auf SQLite über PDO (Datei unter `storage/`, keine Datenbank im Hosting-Panel nötig).
- Export nicht mehr je Nutzer als Datei vorrechnen; angemeldete Nutzer fragen über die API nur das ab, was sie sehen dürfen.
- Jede Anfrage prüft Rechte (Sehen/Ändern) – eigene Tests dafür.
- E-Mail-Versand über authentifiziertes SMTP (Einladungen, Passwort vergessen, Benachrichtigungen); Zugangsdaten nur auf dem Server, nie im Repository.
- Datenschutzseite um Konten, Löschung und Export ergänzen.
- Reihenfolge: erst Konten und Einladungen als Betrachter, danach Mitwirkende mit eigenem Upload.

## Weitere Merkposten

- Kamera-Symbol „Objektiv als Logo“ (Objektiv als Orbit-Ring mit orangem Punkt) ggf. als Logo oben links. In der Leiste bewusst nicht verwendet, damit sich das Logo nicht doppelt.
- Datenschutz-Einstellungen (Vorschlag): lokale Daten auf dem Gerät löschen (Besucher); Kameradaten öffentlich an/aus, Ortsgenauigkeit für Besucher, laufende Reisen erst nach Rückkehr zeigen (Besitzer).
- Einstellungen „Konto“: Anmeldung künftig mit E-Mail und Passwort, „Passwort vergessen“ per Mail.
