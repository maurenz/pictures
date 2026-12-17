# Sicherheitsprüfung (Dezember 2026)

Geprüft: PHP-Schnittstelle (Anmeldung, Sitzung, CSRF, Rechte je Konto, Uploads, Einladungen, „Passwort vergessen“,
Mailversand, Web-Push), Oberfläche (HTML-Einfügungen), Server-Regeln (`.htaccess`), Deploy-Ablauf, Abhängigkeiten
(`npm audit`: 0 Funde), Repository-Historie (keine Zugangsdaten, keine privaten Adressen).

## Behoben

| Fund | Risiko | Behebung |
|---|---|---|
| Push-Abo mit beliebiger https-Adresse: Server ruft fremde/interne Adressen auf (SSRF) | hoch | nur Push-Dienste von Apple, Google, Mozilla, Microsoft; keine Weiterleitungen (`push_ziel_erlaubt`) |
| Album- oder Nickname-Text mit Zeilenumbruch landet ungefiltert im Mail-Betreff (Header-Injection) | mittel | `mime_kopf()` entfernt Zeilenumbrüche |
| Link in „Passwort vergessen“ aus dem Host-Header gebaut (Link auf fremde Seite möglich) | mittel | Basisadresse wird von einem angemeldeten Konto festgelegt (`db.basisUrl`) |
| Anmeldung antwortet schneller, wenn es die Adresse nicht gibt (Konten erraten) | niedrig | Blind-Hash, gleiche Rechenzeit |
| Überlange Passwörter belasten den Server (Argon2) | niedrig | höchstens 200 Zeichen |
| `aktion=puls` ohne Anmeldung beliebig oft auslösbar | niedrig | höchstens alle 30 Sekunden wirksam |
| Kein erzwungenes HTTPS, kein HSTS | mittel | Weiterleitung auf https, `Strict-Transport-Security` (1 Jahr, ohne Subdomains) |
| Hilfsdateien `admin/lib.php` usw. direkt aufrufbar | niedrig | gesperrt |
| Skripte in `media/` oder `data/` wären ausführbar, falls dort je eines landet | niedrig | dort gesperrt (zusätzlich zu `media/.htaccess`) |
| Versteckte Dateien (`.env`, `.git`) nicht ausdrücklich gesperrt | niedrig | gesperrt (außer `.well-known` für Zertifikate) |
| Deploy-Ablauf mit Standardrechten und beweglicher Fremd-Aktion | niedrig | `permissions: contents: read`, `actions/checkout` auf Commit festgelegt, keine gespeicherten Git-Zugangsdaten |
| Kopfzeilen | – | zusätzlich `Cross-Origin-Opener-Policy`, `Cross-Origin-Resource-Policy`, CSP um `worker-src`, `manifest-src`, `upgrade-insecure-requests` ergänzt |

## Unverändert gut

Passwörter mit Argon2id, Sitzungs-Cookie `HttpOnly`, `Secure`, `SameSite=Strict`, neue Sitzungs-ID beim Anmelden,
CSRF-Schlüssel bei allen Änderungen, Sperre nach 5 Fehlversuchen, Einmal-Schlüssel nur als SHA-256 gespeichert,
Uploads nur JPEG/PNG/WebP und neu kodiert (keine Metadaten, kein ausführbarer Inhalt), Ausgaben in der Oberfläche
nur als Text (`textContent`), strenge CSP ohne Inline-Skripte, `storage/` von außen gesperrt (live geprüft),
Mailversand nur verschlüsselt mit Zertifikatsprüfung, Zugangsdaten nur auf dem Server.
