<?php
/**
 * Foto-Portfolio · Konten, Einladungen, Passwort vergessen, E-Mail-Versand
 */

declare(strict_types=1);

const MAIL_DATEI      = SPEICHER . '/mail.json';      // SMTP-Zugang, nur auf dem Server
const EINLADUNG_TAGE  = 14;                            // Einladungslink gilt 14 Tage, einmal verwendbar
const RESET_MINUTEN   = 60;                            // Link „Passwort vergessen“ gilt 1 Stunde
const LOESCH_TAGE     = 7;                             // gelöschte Konten: 7 Tage wiederherstellbar, danach endgültig weg

/* ------------------------------------------------------------------ */
/* Umstellung von der Einzelanmeldung auf Konten                       */
/* ------------------------------------------------------------------ */

/**
 * Bisher: ein Passwort (db.passwort), optional db.email.
 * Das alte Passwort bleibt als „altPasswort“, bis beide Konten angelegt sind:
 *  1. erste Anmeldung mit altem Passwort und einer E-Mail → privates Konto, besitzt alle bisherigen Alben und Reisen
 *  2. Anmeldung mit altem Passwort und einer anderen E-Mail → Admin-Konto
 * So stehen keine Adressen im (öffentlichen) Quelltext.
 */
function db_migrieren(array &$db): bool
{
    $geaendert = false;
    if (!isset($db['nutzer']) || !is_array($db['nutzer'])) {
        $db['nutzer'] = [];
        $geaendert = true;
    }
    foreach (['einladungen', 'resets'] as $k) {
        if (!isset($db[$k]) || !is_array($db[$k])) {
            $db[$k] = [];
            $geaendert = true;
        }
    }
    if (!isset($db['naechsterNutzer'])) {
        $db['naechsterNutzer'] = 1;
        $geaendert = true;
    }
    if (!empty($db['passwort'])) {
        $db['altPasswort'] = $db['passwort'];
        $db['altBesitzerToken'] = $db['besitzerToken'] ?? null;
        $db['altEmail'] = $db['email'] ?? null;
        unset($db['passwort'], $db['besitzerToken'], $db['email']);
        $geaendert = true;
    }
    return $geaendert;
}

function &nutzer_finden(array &$db, int $id): ?array
{
    $null = null;
    foreach ($db['nutzer'] as &$n) {
        if ((int) $n['id'] === $id) {
            return $n;
        }
    }
    return $null;
}

function nutzer_per_email(array $db, string $email): ?array
{
    foreach ($db['nutzer'] as $n) {
        if (hash_equals(mb_strtolower((string) $n['email']), mb_strtolower($email))) {
            return $n;
        }
    }
    return null;
}

/** Öffentlicher Name: Nickname, sonst Teil vor dem @ (keine Adressen auf der Website) */
function nutzer_name(array $n): string
{
    $nick = trim((string) ($n['nick'] ?? ''));
    return $nick !== '' ? $nick : (string) strstr((string) $n['email'] . '@', '@', true);
}

function nickname_pruefen(array $db, string $nick, int $ausser = 0): string
{
    $nick = trim(preg_replace('/\s+/u', ' ', $nick) ?? '');
    if (mb_strlen($nick) < 2) {
        fehler('Bitte einen Nickname mit mindestens 2 Zeichen eingeben.');
    }
    if (mb_strlen($nick) > 40) {
        fehler('Der Nickname darf höchstens 40 Zeichen haben.');
    }
    foreach ($db['nutzer'] as $n) {
        if ((int) $n['id'] !== $ausser && mb_strtolower(nutzer_name($n)) === mb_strtolower($nick)) {
            fehler('Dieser Nickname ist schon vergeben.', 409);
        }
    }
    return $nick;
}

function email_pruefen(array $db, string $email, int $ausser = 0): string
{
    $email = mb_strtolower(trim($email));
    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
        fehler('Bitte eine gültige E-Mail-Adresse eingeben.');
    }
    $n = nutzer_per_email($db, $email);
    if ($n && (int) $n['id'] !== $ausser) {
        fehler('Für diese E-Mail-Adresse gibt es schon ein Konto.', 409);
    }
    return $email;
}

/** Neues Konto anlegen (innerhalb von mit_db) */
function nutzer_anlegen(array &$db, string $email, string $nick, string $hash, string $rolle): array
{
    $n = [
        'id'            => (int) $db['naechsterNutzer'],
        'email'         => $email,
        'nick'          => $nick,
        'passwort'      => $hash,
        'rolle'         => $rolle === 'admin' ? 'admin' : 'nutzer',
        'besitzerToken' => freigabe_token(),
        'erstellt'      => date('c'),
        'gesehenAb'     => time(), // was vorher schon öffentlich war, gilt als gesehen
    ];
    $db['naechsterNutzer'] = $n['id'] + 1;
    $db['nutzer'][] = $n;
    return $n;
}

/* ------------------------------------------------------------------ */
/* Sitzung                                                             */
/* ------------------------------------------------------------------ */

/** Angemeldetes Konto (oder null); prüft, dass es noch existiert */
function ich(): ?array
{
    static $cache = false;
    if ($cache !== false) {
        return $cache;
    }
    $id = (int) ($_SESSION['nutzer'] ?? 0);
    if ($id < 1) {
        return $cache = null;
    }
    $db = db_lesen();
    foreach ($db['nutzer'] as $n) {
        if ((int) $n['id'] === $id) {
            return $cache = empty($n['geloescht']) ? $n : null;
        }
    }
    return $cache = null;
}

function ist_admin(): bool
{
    $n = ich();
    return $n !== null && ($n['rolle'] ?? '') === 'admin';
}

function admin_pruefen(): void
{
    if (!ist_admin()) {
        fehler('Nur für den Admin.', 403);
    }
}

/** Darf das angemeldete Konto diesen Inhalt (Album, Reise) bearbeiten? Besitzer und Admin (der Admin legt aber nichts neu an). */
function darf(array $ding): bool
{
    $n = ich();
    return $n !== null && ((int) ($ding['nutzer'] ?? 0) === (int) $n['id'] || ($n['rolle'] ?? '') === 'admin');
}

/** Darf das angemeldete Konto diesen Inhalt sehen (Verwaltungslisten, Vorschau, Freigaben)? Admin: alles. */
function darf_sehen(array $ding): bool
{
    return darf($ding) || ist_admin();
}

/** Freigaben: eigene; der Admin verwaltet alle */
function darf_freigabe(array $f): bool
{
    return darf_sehen($f);
}

/** Endgültig entfernen: Konten, die länger als LOESCH_TAGE gelöscht sind, samt Alben (mit Fotos), Routen, Freigaben */
function konten_aufraeumen(): void
{
    $db = db_lesen();
    $grenze = time() - LOESCH_TAGE * 86400;
    $weg = array_values(array_map(fn($n) => (int) $n['id'], array_filter($db['nutzer'], fn($n) => !empty($n['geloescht']) && (int) $n['geloescht'] < $grenze)));
    if (!$weg) {
        return;
    }
    $ordner = mit_db(function (array &$db) use ($weg) {
        $alben = array_values(array_map(fn($a) => (int) $a['nr'], array_filter($db['alben'], fn($a) => in_array((int) ($a['nutzer'] ?? 0), $weg, true))));
        $db['alben'] = array_values(array_filter($db['alben'], fn($a) => !in_array((int) $a['nr'], $alben, true)));
        $reisen = array_values(array_map(fn($r) => (int) $r['nr'], array_filter($db['reisen'], fn($r) => in_array((int) ($r['nutzer'] ?? 0), $weg, true))));
        $db['reisen'] = array_values(array_filter($db['reisen'], fn($r) => !in_array((int) ($r['nutzer'] ?? 0), $weg, true)));
        $db['freigaben'] = array_values(array_filter($db['freigaben'], fn($f) => !in_array((int) ($f['nutzer'] ?? 0), $weg, true)));
        foreach ($db['freigaben'] as &$f) {
            $f['alben'] = array_values(array_filter($f['alben'] ?? [], fn($x) => !in_array((int) $x, $alben, true)));
            $f['reisen'] = array_values(array_filter($f['reisen'] ?? [], fn($x) => !in_array((int) $x, $reisen, true)));
        }
        unset($f);
        foreach ($db['reisen'] as &$r) {
            foreach ($r['stopps'] as &$st) {
                if (in_array((int) ($st['album'] ?? 0), $alben, true)) { $st['album'] = null; }
            }
            unset($st);
        }
        unset($r);
        $db['resets'] = array_values(array_filter($db['resets'], fn($r) => !in_array((int) $r['nutzer'], $weg, true)));
        $db['nutzer'] = array_values(array_filter($db['nutzer'], fn($n) => !in_array((int) $n['id'], $weg, true)));
        return $alben;
    });
    foreach ($ordner as $nr) {
        ordner_loeschen(MEDIEN . '/' . $nr);
    }
    foreach (array_filter($db['nutzer'], fn($n) => in_array((int) $n['id'], $weg, true)) as $n) {
        protokoll('konto_entfernt', ['alben' => count(array_filter($db['alben'], fn($a) => (int) ($a['nutzer'] ?? 0) === (int) $n['id']))], $n);
    }
}

/** Ist der Besitzer dieses Inhalts gerade gelöscht (Wartezeit)? Dann nirgends zeigen. */
function besitzer_geloescht(array $db, array $ding): bool
{
    foreach ($db['nutzer'] ?? [] as $n) {
        if ((int) $n['id'] === (int) ($ding['nutzer'] ?? 0)) {
            return !empty($n['geloescht']);
        }
    }
    return false;
}

function anmelden_als(array $n): void
{
    session_regenerate_id(true);
    $_SESSION['nutzer'] = (int) $n['id'];
    $_SESSION['csrf'] = bin2hex(random_bytes(32));
}

/** Konto für die Oberfläche (ohne Hash und Schlüssel) */
function nutzer_info(array $n): array
{
    return ['id' => (int) $n['id'], 'email' => (string) $n['email'], 'nick' => nutzer_name($n), 'rolle' => (string) $n['rolle'],
        'geloescht' => !empty($n['geloescht']) ? date('c', (int) $n['geloescht']) : null,
        'endgueltig' => !empty($n['geloescht']) ? date('c', (int) $n['geloescht'] + LOESCH_TAGE * 86400) : null];
}

/* ------------------------------------------------------------------ */
/* Einmal-Schlüssel (Einladung, Passwort vergessen)                    */
/* ------------------------------------------------------------------ */

function schluessel(): string
{
    return rtrim(strtr(base64_encode(random_bytes(24)), '+/', '-_'), '=');
}

function schluessel_hash(string $s): string
{
    return hash('sha256', $s);
}

function schluessel_gueltig(string $s): bool
{
    return (bool) preg_match('/^[A-Za-z0-9_-]{24,64}$/', $s);
}

/** Abgelaufene Einladungen und Rücksetzungen entfernen (innerhalb von mit_db) */
function schluessel_aufraeumen(array &$db): void
{
    $jetzt = time();
    $db['einladungen'] = array_values(array_filter($db['einladungen'], fn($e) => (int) $e['bis'] > $jetzt && empty($e['benutzt'])));
    // benutzte und abgelaufene Links noch einen Tag kennen: so lässt sich sagen, warum einer nicht mehr geht
    $db['resets'] = array_values(array_filter($db['resets'], fn($r) => (int) $r['bis'] > $jetzt - 86400));
}

/** Link „Passwort vergessen“ suchen: [Eintrag|null, '' | 'abgelaufen' | 'schon benutzt' | 'unbekannt'] */
function reset_suchen(array $db, string $token): array
{
    $h = schluessel_gueltig($token) ? schluessel_hash($token) : '';
    foreach ($db['resets'] as $r) {
        if ($h !== '' && hash_equals((string) $r['hash'], $h)) {
            return [$r, !empty($r['benutzt']) ? 'schon benutzt' : ((int) $r['bis'] <= time() ? 'abgelaufen' : '')];
        }
    }
    return [null, 'unbekannt'];
}

/** Basisadresse der Website (für Links in E-Mails).
 *  Festgehalten bei der ersten Anfrage eines angemeldeten Kontos und danach nur noch von dort gelesen:
 *  so kann niemand über einen gefälschten Host-Header einen Link zu einer fremden Seite in die
 *  „Passwort vergessen“-Mail schmuggeln. */
function basis_url(): string
{
    $gespeichert = (string) (db_lesen()['basisUrl'] ?? '');
    $url = basis_url_aus_anfrage();
    // nur angemeldete Konten legen die Adresse fest (oder heben sie von http auf https)
    if (ich() !== null && ($gespeichert === '' || ($gespeichert === preg_replace('#^https://#', 'http://', $url) && str_starts_with($url, 'https://')))) {
        mit_db(function (array &$db) use ($url) { $db['basisUrl'] = $url; });
        return $url;
    }
    return $gespeichert !== '' ? $gespeichert : $url;
}

function basis_url_aus_anfrage(): string
{
    $host = (string) ($_SERVER['HTTP_HOST'] ?? '');
    if (!preg_match('/^[A-Za-z0-9.:-]+$/', $host)) {
        $host = (string) ($_SERVER['SERVER_NAME'] ?? 'localhost');
    }
    $pfad = rtrim(str_replace('\\', '/', dirname(dirname($_SERVER['SCRIPT_NAME'] ?? '/admin/api.php'))), '/');
    return (ist_https() ? 'https' : 'http') . '://' . $host . $pfad . '/';
}

/* ------------------------------------------------------------------ */
/* E-Mail-Versand über SMTP (Zugang nur auf dem Server)                */
/* ------------------------------------------------------------------ */

/** storage/ von außen sperren (falls die Schutzdatei fehlt) */
function speicher_schuetzen(): void
{
    $ht = SPEICHER . '/.htaccess';
    if (!is_file($ht)) {
        @file_put_contents($ht, "<IfModule mod_authz_core.c>\n  Require all denied\n</IfModule>\n<IfModule !mod_authz_core.c>\n  Order allow,deny\n  Deny from all\n</IfModule>\n");
    }
}

function mail_lesen(): array
{
    $m = is_file(MAIL_DATEI) ? json_decode((string) file_get_contents(MAIL_DATEI), true) : null;
    return is_array($m) ? $m : [];
}

function mail_eingerichtet(): bool
{
    $m = mail_lesen();
    return !empty($m['host']) && !empty($m['benutzer']) && !empty($m['passwort']) && !empty($m['absender']);
}

function mail_speichern(array $m): void
{
    speicher_schuetzen();
    atomar_schreiben(MAIL_DATEI, (string) json_encode($m, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
    @chmod(MAIL_DATEI, 0600);
}

function mime_kopf(string $text): string
{
    // keine Zeilenumbrüche in Kopfzeilen (sonst ließen sich weitere Kopfzeilen einschleusen)
    $text = trim((string) preg_replace('/[\r\n\t]+/', ' ', $text));
    return preg_match('/[^\x20-\x7E]/', $text) ? '=?UTF-8?B?' . base64_encode($text) . '?=' : $text;
}

/**
 * Schlanker SMTP-Versand: Port 465 mit TLS von Anfang an, sonst STARTTLS (Pflicht).
 * Zertifikate werden immer geprüft. Wirft RuntimeException mit verständlicher Meldung.
 * Rückgabe: Bestätigung des Mailservers und Message-ID (für die Suche beim Anbieter).
 */
function smtp_senden(array $m, string $an, string $betreff, string $text): array
{
    $host = (string) $m['host'];
    $port = (int) ($m['port'] ?? 465);
    $kontext = stream_context_create(['ssl' => ['verify_peer' => true, 'verify_peer_name' => true, 'peer_name' => $host]]);
    $ziel = ($port === 465 ? 'ssl://' : 'tcp://') . $host . ':' . $port;
    $s = @stream_socket_client($ziel, $nr, $fehlertext, 15, STREAM_CLIENT_CONNECT, $kontext);
    if (!$s) {
        throw new RuntimeException("Keine Verbindung zum Mailserver ($fehlertext).");
    }
    stream_set_timeout($s, 15);
    $lesen = function () use ($s): array {
        $zeilen = '';
        while (($z = fgets($s, 1024)) !== false) {
            $zeilen .= $z;
            if (strlen($z) < 4 || $z[3] === ' ') {
                break;
            }
        }
        return [(int) substr($zeilen, 0, 3), trim($zeilen)];
    };
    $befehl = function (string $cmd, array $erwartet) use ($s, $lesen): string {
        fwrite($s, $cmd . "\r\n");
        [$code, $antwort] = $lesen();
        if (!in_array($code, $erwartet, true)) {
            throw new RuntimeException('Mailserver: ' . $antwort);
        }
        return $antwort;
    };
    try {
        [$code, $gruss] = $lesen();
        if ($code !== 220) {
            throw new RuntimeException('Mailserver: ' . $gruss);
        }
        $name = preg_replace('/[^A-Za-z0-9.-]/', '', (string) ($_SERVER['SERVER_NAME'] ?? 'localhost')) ?: 'localhost';
        $ehlo = $befehl("EHLO $name", [250]);
        if ($port !== 465) {
            if (stripos($ehlo, 'STARTTLS') === false) {
                throw new RuntimeException('Der Mailserver bietet keine Verschlüsselung (STARTTLS) an.');
            }
            $befehl('STARTTLS', [220]);
            if (!stream_socket_enable_crypto($s, true, STREAM_CRYPTO_METHOD_TLSv1_2_CLIENT | STREAM_CRYPTO_METHOD_TLSv1_3_CLIENT)) {
                throw new RuntimeException('Verschlüsselte Verbindung zum Mailserver fehlgeschlagen.');
            }
            $befehl("EHLO $name", [250]);
        }
        // Anmeldung: AUTH PLAIN bevorzugt, sonst AUTH LOGIN; die Antwort des Servers wird mit ausgegeben
        $verfahren = preg_match('/^250[ -]AUTH[ =](.*)$/mi', $ehlo, $t) ? strtoupper($t[1]) : '';
        $benutzer = (string) $m['benutzer'];
        $passwort = (string) $m['passwort'];
        // nacheinander PLAIN, LOGIN, CRAM-MD5 versuchen (manche Server lehnen einzelne Verfahren ab)
        $versuche = [];
        $angemeldet = false;
        foreach (['PLAIN', 'LOGIN', 'CRAM-MD5'] as $art) {
            if ($verfahren !== '' && !preg_match('/(^|\s)' . preg_quote($art, '/') . '(\s|$)/', $verfahren)) {
                continue;
            }
            try {
                if ($art === 'PLAIN') {
                    $befehl('AUTH PLAIN ' . base64_encode("\0" . $benutzer . "\0" . $passwort), [235]);
                } elseif ($art === 'LOGIN') {
                    $befehl('AUTH LOGIN', [334]);
                    $befehl(base64_encode($benutzer), [334]);
                    $befehl(base64_encode($passwort), [235]);
                } else {
                    $antwort = $befehl('AUTH CRAM-MD5', [334]);
                    $frage = base64_decode(trim(substr($antwort, 4)));
                    $befehl(base64_encode($benutzer . ' ' . hash_hmac('md5', $frage, $passwort)), [235]);
                }
                $angemeldet = true;
                break;
            } catch (RuntimeException $e) {
                $versuche[] = $art . ': ' . preg_replace('/^Mailserver: /', '', $e->getMessage());
            }
        }
        if (!$angemeldet) {
            throw new RuntimeException('Anmeldung am Mailserver abgelehnt für „' . $benutzer . '“ (Passwort ' . mb_strlen($passwort) . ' Zeichen'
                . (preg_match('/[^\x21-\x7E]/', $passwort) ? ', enthält Leer-, Sonderzeichen außerhalb ASCII oder Umlaute' : '') . '). ' . implode(' | ', $versuche));
        }
        $von = (string) $m['absender'];
        $befehl("MAIL FROM:<$von>", [250]);
        $befehl("RCPT TO:<$an>", [250, 251]);
        $befehl('DATA', [354]);
        $domain = substr(strrchr($von, '@') ?: '@localhost', 1);
        $kennung = bin2hex(random_bytes(12)) . "@$domain";
        $kopf = [
            'Date: ' . date('r'),
            'From: ' . mime_kopf((string) ($m['name'] ?? 'Fotos')) . " <$von>",
            "To: <$an>",
            'Subject: ' . mime_kopf($betreff),
            "Message-ID: <$kennung>",
            'MIME-Version: 1.0',
            'Content-Type: text/plain; charset=UTF-8',
            'Content-Transfer-Encoding: base64',
        ];
        $koerper = chunk_split(base64_encode($text), 76, "\r\n");
        fwrite($s, implode("\r\n", $kopf) . "\r\n\r\n" . $koerper . "\r\n.\r\n");
        [$code, $antwort] = $lesen();
        if ($code !== 250) {
            throw new RuntimeException('Mailserver: ' . $antwort);
        }
        try { $befehl('QUIT', [221]); } catch (RuntimeException) { /* Mail ist schon angenommen */ }
        return ['antwort' => $antwort, 'mailId' => strtok($kennung, '@')];
    } finally {
        fclose($s);
    }
}

/** $spur: zweck, vorgang (für das Protokoll); $konto: Empfänger */
function mail_senden(string $an, string $betreff, string $text, array $spur = [], ?array $konto = null): void
{
    if (!mail_eingerichtet()) {
        fehler('Der E-Mail-Versand ist noch nicht eingerichtet. Bitte den Admin fragen.', 503);
    }
    try {
        $r = smtp_senden(mail_lesen(), $an, $betreff, $text);
        protokoll('mail_gesendet', $spur + ['an' => $an] + $r, $konto);
    } catch (RuntimeException $e) {
        protokoll('mail_fehler', $spur + ['an' => $an, 'grund' => $e->getMessage()], $konto);
        error_log('Mailversand: ' . $e->getMessage());
        fehler('Die E-Mail konnte nicht gesendet werden. ' . $e->getMessage(), 502);
    }
}
