# Ideen für später

Gesammelte, noch nicht umgesetzte Ideen. Stand: 30.11.2026. Vor der Umsetzung mit den Besitzern abstimmen.

## Mehrere Nutzer und „Meine Inhalte“

Umgesetzt (Dezember 2026): Konten mit Einladungslink, Passwort vergessen per SMTP, Besitz je Album/Reise, Personenfilter am Logo. Offen aus der Liste unten: Rollen Betrachter/Mitwirkende, „Für Eingeladene“, gemeinsame Reisen, SQLite.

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
