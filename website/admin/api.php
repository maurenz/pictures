<?php
/**
 * Foto-Portfolio · Verwaltung · Schnittstelle
 */

declare(strict_types=1);

require __DIR__ . '/lib.php';

sicherheits_kopfzeilen();
sitzung_starten();

$aktion  = (string) ($_GET['aktion'] ?? '');
$methode = $_SERVER['REQUEST_METHOD'] ?? 'GET';

/** JSON-Eingabe lesen */
function eingabe(): array
{
    $roh = file_get_contents('php://input');
    $daten = json_decode((string) $roh, true);
    return is_array($daten) ? $daten : [];
}

/* ------------------------------------------------------------------ */
/* Anmeldung (ohne Login erreichbar)                                   */
/* ------------------------------------------------------------------ */

const VERSUCHE_DATEI = SPEICHER . '/anmeldung.json';

function sperre_pruefen(): void
{
    $daten = is_file(VERSUCHE_DATEI) ? (json_decode((string) file_get_contents(VERSUCHE_DATEI), true) ?: []) : [];
    $ip = hash('sha256', (string) ($_SERVER['REMOTE_ADDR'] ?? ''));
    $e = $daten[$ip] ?? null;
    if ($e && ($e['bis'] ?? 0) > time()) {
        $min = (int) ceil(($e['bis'] - time()) / 60);
        fehler("Zu viele Fehlversuche. Bitte in $min Minuten erneut versuchen.", 429);
    }
}

function versuch_merken(bool $erfolg): void
{
    $fh = fopen(VERSUCHE_DATEI . '.lock', 'c');
    if ($fh) {
        flock($fh, LOCK_EX);
    }
    $daten = is_file(VERSUCHE_DATEI) ? (json_decode((string) file_get_contents(VERSUCHE_DATEI), true) ?: []) : [];
    $ip = hash('sha256', (string) ($_SERVER['REMOTE_ADDR'] ?? ''));
    // Alte Einträge entfernen
    foreach ($daten as $k => $e) {
        if (($e['zeit'] ?? 0) < time() - 86400) {
            unset($daten[$k]);
        }
    }
    if ($erfolg) {
        unset($daten[$ip]);
    } else {
        $e = $daten[$ip] ?? ['n' => 0];
        $e['n'] = ($e['n'] ?? 0) + 1;
        $e['zeit'] = time();
        if ($e['n'] >= 5) {
            $e['bis'] = time() + 15 * 60;
            $e['n'] = 0;
            protokoll('anmeldung_gesperrt', ['minuten' => 15]);
        }
        $daten[$ip] = $e;
    }
    file_put_contents(VERSUCHE_DATEI, json_encode($daten));
    if ($fh) {
        flock($fh, LOCK_UN);
        fclose($fh);
    }
}

// Hash eines zufälligen, verworfenen Passworts: Anmeldeversuche mit unbekannter Adresse rechnen genauso lange
const BLIND_HASH = '$argon2id$v=19$m=65536,t=4,p=1$bUd1WlpZcnN4TU9mVEJ4Ng$p0bVWsWTfj0aP689+WIbNdgpndoDmY/cy9vCuGhpCAM';

function passwort_pruefen_regeln(string $pw): void
{
    if (mb_strlen($pw) < 10) {
        fehler('Das Passwort muss mindestens 10 Zeichen lang sein.');
    }
    if (strlen($pw) > 200) {
        fehler('Das Passwort darf höchstens 200 Zeichen lang sein.');
    }
}

function hash_erzeugen(string $pw): string
{
    return password_hash($pw, defined('PASSWORD_ARGON2ID') ? PASSWORD_ARGON2ID : PASSWORD_DEFAULT);
}

/* ---------- Benachrichtigungen (Gerät mit Besitzer-Schlüssel, ohne Sitzung) ---------- */

if ($aktion === 'puls') {
    // die Website ruft das beim Öffnen auf: fällige Benachrichtigungen und Aufräumarbeiten
    // höchstens alle 30 Sekunden wirklich arbeiten (bremst massenhafte Aufrufe)
    $marke = SPEICHER . '/puls.txt';
    if (is_file($marke) && filemtime($marke) > time() - 30) {
        antwort(['ok' => true]);
    }
    @touch($marke);
    try { mitteilungen_verschicken(); konten_aufraeumen(); protokoll_aufraeumen(); } catch (Throwable $e) { error_log('puls: ' . $e->getMessage()); }
    antwort(['ok' => true]);
}

if (in_array($aktion, ['ungesehen', 'gesehen', 'push_anmelden', 'push_abmelden'], true) && $methode === 'POST') {
    $e = eingabe();
    $db = db_lesen();
    $n = nutzer_per_token($db, (string) ($e['besitzer'] ?? ''));
    if ($n === null) {
        fehler('Nicht angemeldet.', 401);
    }
    $id = (int) $n['id'];
    if ($aktion === 'ungesehen') {
        antwort(['ok' => true, 'alben' => ungesehen_fuer($db, $n), 'einstellungen' => einstellungen_von($n)]);
    }
    if ($aktion === 'gesehen') {
        $nrs = array_values(array_filter(array_map('intval', (array) ($e['alben'] ?? [])), fn($x) => $x > 0));
        mit_db(function (array &$db) use ($id, $nrs) {
            $x = &nutzer_finden($db, $id);
            $vorhanden = array_flip(array_map(fn($a) => (int) $a['nr'], $db['alben']));
            // nur noch existierende Alben merken
            $x['gesehen'] = array_values(array_filter(array_unique(array_merge(array_map('intval', $x['gesehen'] ?? []), $nrs)), fn($nr) => isset($vorhanden[$nr])));
        });
        antwort(['ok' => true, 'alben' => ungesehen_fuer(db_lesen(), nutzer_per_token(db_lesen(), (string) $e['besitzer']))]);
    }
    if ($aktion === 'push_anmelden') {
        $abo = $e['abo'] ?? [];
        $endpunkt = (string) ($abo['endpoint'] ?? '');
        $p256 = (string) ($abo['keys']['p256dh'] ?? '');
        $auth = (string) ($abo['keys']['auth'] ?? '');
        if (!push_ziel_erlaubt($endpunkt) || strlen($endpunkt) > 1000 || strlen(b64u_dec($p256)) !== 65 || strlen(b64u_dec($auth)) !== 16) {
            fehler('Ungültiges Abo.');
        }
        mit_db(function (array &$db) use ($id, $endpunkt, $p256, $auth) {
            // ein Abo gehört immer nur einem Konto
            foreach ($db['nutzer'] as &$y) {
                $y['push'] = array_values(array_filter($y['push'] ?? [], fn($a) => $a['endpoint'] !== $endpunkt));
            }
            unset($y);
            $x = &nutzer_finden($db, $id);
            $x['push'][] = ['endpoint' => $endpunkt, 'p256dh' => $p256, 'auth' => $auth, 'seit' => date('c')];
            $x['push'] = array_slice($x['push'], -8); // höchstens 8 Geräte
        });
        protokoll('push_angemeldet', ['dienst' => (string) parse_url($endpunkt, PHP_URL_HOST)], $n);
        antwort(['ok' => true]);
    }
    if ($aktion === 'push_abmelden') {
        $endpunkt = (string) ($e['endpoint'] ?? '');
        mit_db(function (array &$db) use ($id, $endpunkt) {
            $x = &nutzer_finden($db, $id);
            $x['push'] = array_values(array_filter($x['push'] ?? [], fn($a) => $a['endpoint'] !== $endpunkt));
        });
        protokoll('push_abgemeldet', [], $n);
        antwort(['ok' => true]);
    }
}

if ($aktion === 'push_schluessel') {
    try { antwort(['ok' => true, 'schluessel' => vapid()['oeffentlich']]); }
    catch (Throwable $e) { fehler('Mitteilungen sind auf diesem Server nicht verfügbar.', 503); }
}

if ($aktion === 'status') {
    $db = db_lesen();
    antwort([
        'ok'          => true,
        'eingerichtet' => !empty($db['nutzer']) || !empty($db['altPasswort']),
        'angemeldet'  => ich() !== null,
        'ich'         => ich() ? nutzer_info(ich()) : null,
        'mail'        => mail_eingerichtet(),
        'csrf'        => $_SESSION['csrf'],
        'https'       => ist_https(),
    ]);
}

if ($aktion === 'einrichten' && $methode === 'POST') {
    csrf_pruefen();
    sperre_pruefen();
    $e = eingabe();
    $codeDatei = SPEICHER . '/einrichtung.json';
    $textDatei = SPEICHER . '/einrichtungscode.txt';
    $eingabeCode = strtoupper(trim((string) ($e['code'] ?? '')));
    $gueltig = false;
    if (is_file($codeDatei)) {
        $hash = json_decode((string) file_get_contents($codeDatei), true)['hash'] ?? '';
        $gueltig = $hash !== '' && password_verify($eingabeCode, $hash);
    } elseif (is_file($textDatei)) {
        // Notfall-Zugang: selbst angelegte Textdatei mit mindestens 8 Zeichen
        $text = strtoupper(trim((string) file_get_contents($textDatei)));
        $gueltig = mb_strlen($text) >= 8 && hash_equals($text, $eingabeCode);
    }
    if (!$gueltig) {
        versuch_merken(false);
        fehler('Der Einrichtungscode ist falsch.', 403);
    }
    $pw = (string) ($e['passwort'] ?? '');
    passwort_pruefen_regeln($pw);
    $admin = mit_db(function (array &$db) use ($pw, $e) {
        if (!empty($db['nutzer']) || !empty($db['altPasswort'])) {
            fehler('Die Verwaltung ist bereits eingerichtet.', 409);
        }
        $email = email_pruefen($db, (string) ($e['email'] ?? ''));
        return nutzer_anlegen($db, $email, 'Admin', hash_erzeugen($pw), 'admin');
    });
    @unlink($codeDatei);
    @unlink($textDatei);
    versuch_merken(true);
    anmelden_als($admin);
    protokoll('eingerichtet', [], $admin);
    antwort(['ok' => true, 'csrf' => $_SESSION['csrf'], 'besitzer' => $admin['besitzerToken'], 'ich' => nutzer_info($admin)]);
}

if ($aktion === 'anmelden' && $methode === 'POST') {
    csrf_pruefen();
    konten_aufraeumen();
    sperre_pruefen();
    $e = eingabe();
    $pw = substr((string) ($e['passwort'] ?? ''), 0, 200); // überlange Eingaben nicht hashen
    $email = mb_strtolower(trim((string) ($e['email'] ?? '')));
    $db = db_lesen();
    $n = $email !== '' ? nutzer_per_email($db, $email) : null;
    protokoll_bei_fehler('anmeldung_fehlgeschlagen', ['adresse' => $n === null ? $email : null, 'kontoBekannt' => $n !== null], $n);
    // gleiche Rechenzeit, ob es das Konto gibt oder nicht (verrät keine Adressen)
    $ok = password_verify($pw, $n !== null ? (string) $n['passwort'] : BLIND_HASH) && $n !== null;
    if ($ok && !empty($n['geloescht'])) {
        versuch_merken(false);
        fehler('Dieses Konto wurde gelöscht.', 403);
    }

    // Übergang von der Einzelanmeldung: altes Passwort legt das private Konto bzw. danach das Admin-Konto an
    if (!$ok && $n === null && !empty($db['altPasswort']) && password_verify($pw, (string) $db['altPasswort'])) {
        if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
            fehler('Bitte die E-Mail-Adresse eingeben, mit der du dich künftig anmeldest.');
        }
        $n = mit_db(function (array &$db) use ($email) {
            $hash = (string) $db['altPasswort'];
            if (!$db['nutzer']) {
                // privates Konto: übernimmt alle bisherigen Inhalte und die bisherige Besitzeransicht
                $nick = nutzer_name(['email' => $email]);
                $neu = nutzer_anlegen($db, $email, $nick, $hash, 'nutzer');
                if (!empty($db['altBesitzerToken'])) {
                    $db['nutzer'][count($db['nutzer']) - 1]['besitzerToken'] = $db['altBesitzerToken'];
                    $neu['besitzerToken'] = $db['altBesitzerToken'];
                }
                foreach ($db['alben'] as &$a) { $a['nutzer'] = $neu['id']; }
                unset($a);
                foreach ($db['reisen'] as &$r) { $r['nutzer'] = $neu['id']; }
                unset($r);
                foreach ($db['freigaben'] as &$f) { $f['nutzer'] = $neu['id']; }
                unset($f);
                return $neu;
            }
            // zweites Konto mit dem alten Passwort: Admin; danach gilt nur noch die Anmeldung per Konto
            $neu = nutzer_anlegen($db, $email, 'Admin', $hash, 'admin');
            unset($db['altPasswort'], $db['altBesitzerToken'], $db['altEmail']);
            return $neu;
        });
        $ok = true;
    }
    if (!$ok) {
        versuch_merken(false);
        usleep(400000);
        fehler('E-Mail oder Passwort ist falsch.', 403);
    }
    versuch_merken(true);
    if (password_needs_rehash((string) $n['passwort'], defined('PASSWORD_ARGON2ID') ? PASSWORD_ARGON2ID : PASSWORD_DEFAULT)) {
        mit_db(function (array &$db) use ($pw, $n) { $x = &nutzer_finden($db, (int) $n['id']); $x['passwort'] = hash_erzeugen($pw); });
    }
    anmelden_als($n);
    protokoll('anmeldung', [], $n);
    antwort(['ok' => true, 'csrf' => $_SESSION['csrf'], 'besitzer' => (string) $n['besitzerToken'], 'ich' => nutzer_info($n)]);
}

/* ---------- Einladung annehmen (ohne Login, mit Einmal-Link) ---------- */

function einladung_suchen(array $db, string $token): ?array
{
    if (!schluessel_gueltig($token)) {
        return null;
    }
    $h = schluessel_hash($token);
    foreach ($db['einladungen'] as $e) {
        if (hash_equals((string) $e['hash'], $h) && empty($e['benutzt']) && (int) $e['bis'] > time()) {
            return $e;
        }
    }
    return null;
}

if ($aktion === 'einladung_pruefen') {
    $e = einladung_suchen(db_lesen(), (string) ($_GET['token'] ?? ''));
    antwort(['ok' => true, 'gueltig' => $e !== null, 'nick' => (string) ($e['nick'] ?? ''), 'csrf' => $_SESSION['csrf']]);
}

/* Kurzer Link example.de/<schlüssel>: Einladung oder „Passwort vergessen“? */
if ($aktion === 'schluessel_art') {
    $token = (string) ($_GET['token'] ?? '');
    $db = db_lesen();
    $art = null;
    $einl = einladung_suchen($db, $token);
    if ($einl !== null) {
        $art = 'einladung';
        protokoll('link_geoeffnet', ['zweck' => 'Einladung', 'vorgang' => vorgang((string) $einl['hash'])]);
    } else {
        [$reset, $grund] = reset_suchen($db, $token);
        if ($reset !== null) {
            $wer = nutzer_finden($db, (int) $reset['nutzer']);
            protokoll($grund === '' ? 'link_geoeffnet' : 'link_abgelehnt', ['zweck' => 'Passwort vergessen', 'grund' => $grund, 'vorgang' => vorgang((string) $reset['hash'])], $wer);
            $art = $grund === '' ? 'passwort' : null;
        }
    }
    antwort(['ok' => true, 'art' => $art]);
}

if ($aktion === 'einladung_annehmen' && $methode === 'POST') {
    csrf_pruefen();
    sperre_pruefen();
    $e = eingabe();
    $token = (string) ($e['token'] ?? '');
    $pw = (string) ($e['passwort'] ?? '');
    passwort_pruefen_regeln($pw);
    $spur = vorgang(schluessel_hash($token));
    protokoll_bei_fehler('einladung_fehlgeschlagen', ['vorgang' => $spur]);
    $n = mit_db(function (array &$db) use ($token, $pw, $e) {
        $einl = einladung_suchen($db, $token);
        if ($einl === null) {
            versuch_merken(false);
            fehler('Dieser Einladungslink ist nicht mehr gültig. Bitte um einen neuen Link.', 410);
        }
        $email = email_pruefen($db, (string) ($e['email'] ?? ''));
        $nick = nickname_pruefen($db, trim((string) ($e['nick'] ?? '')) ?: (string) ($einl['nick'] ?? ''));
        foreach ($db['einladungen'] as &$x) {
            if ($x['hash'] === $einl['hash']) { $x['benutzt'] = date('c'); }
        }
        unset($x);
        $neu = nutzer_anlegen($db, $email, $nick, hash_erzeugen($pw), 'nutzer');
        schluessel_aufraeumen($db);
        return $neu;
    });
    anmelden_als($n);
    protokoll('einladung_angenommen', ['vorgang' => $spur], $n);
    foreach (db_lesen()['nutzer'] as $x) {
        if (($x['rolle'] ?? '') !== 'admin' || !empty($x['geloescht']) || !einstellungen_von($x)['einladung']) {
            continue;
        }
        push_an_nutzer($x, ['titel' => 'Einladung angenommen', 'text' => nutzer_name($n) . ' hat ein Konto angelegt.', 'url' => './#/einstellungen/konten', 'tag' => 'einladung']);
        if (mail_eingerichtet()) {
            mail_versuchen($x, 'Einladung angenommen', 'Einladung angenommen: ' . nutzer_name($n),
                nutzer_name($n) . ' (' . $n['email'] . ") hat über einen Einladungslink ein Konto angelegt.\n\n" . basis_url() . "#/einstellungen/konten\n");
        }
    }
    antwort(['ok' => true, 'csrf' => $_SESSION['csrf'], 'besitzer' => (string) $n['besitzerToken'], 'ich' => nutzer_info($n)]);
}

/* ---------- Passwort vergessen: Link per E-Mail ---------- */

if ($aktion === 'passwort_vergessen' && $methode === 'POST') {
    csrf_pruefen();
    sperre_pruefen();
    if (!mail_eingerichtet()) {
        fehler('Der E-Mail-Versand ist noch nicht eingerichtet. Bitte den Admin fragen.', 503);
    }
    $email = mb_strtolower(trim((string) (eingabe()['email'] ?? '')));
    // je Aufruf als Versuch zählen: bremst massenhaftes Anfordern
    versuch_merken(false);
    $n = filter_var($email, FILTER_VALIDATE_EMAIL) ? nutzer_per_email(db_lesen(), $email) : null;
    if ($n === null || !empty($n['geloescht'])) {
        protokoll('passwort_angefordert', ['adresse' => $email, 'ergebnis' => $n === null ? 'kein Konto mit dieser Adresse, keine Mail' : 'Konto gelöscht, keine Mail'], $n);
    } else {
        $token = schluessel();
        // jeder Link gilt seine vollen 60 Minuten: ein neuer macht frühere nicht ungültig
        $offen = mit_db(function (array &$db) use ($n, $token) {
            schluessel_aufraeumen($db);
            $db['resets'][] = ['nutzer' => (int) $n['id'], 'hash' => schluessel_hash($token), 'bis' => time() + RESET_MINUTEN * 60];
            return count(array_filter($db['resets'], fn($r) => (int) $r['nutzer'] === (int) $n['id'] && empty($r['benutzt']) && (int) $r['bis'] > time()));
        });
        $spur = ['vorgang' => vorgang(schluessel_hash($token))];
        protokoll('passwort_angefordert', $spur + ['gueltigMinuten' => RESET_MINUTEN, 'offeneLinks' => $offen], $n);
        $link = basis_url() . $token;
        $seite = trim((string) (mail_lesen()['name'] ?? '')) ?: 'Fotos';
        mail_senden((string) $n['email'], "Neues Passwort für $seite",
            "Hallo " . nutzer_name($n) . ",\n\n"
            . "für dein Konto bei $seite wurde ein neues Passwort angefordert. Über diesen Link legst du es fest:\n\n"
            . "$link\n\n"
            . "Der Link gilt eine Stunde und lässt sich nur einmal verwenden. Danach bist du direkt angemeldet.\n\n"
            . "Wenn du kein neues Passwort angefordert hast, kannst du diese Nachricht ignorieren. Dein bisheriges Passwort bleibt dann gültig.\n\n"
            . "Viele Grüße\n$seite\n", ['zweck' => 'Passwort vergessen'] + $spur, $n);
    }
    // immer dieselbe Antwort: verrät nicht, ob es das Konto gibt
    antwort(['ok' => true]);
}

if ($aktion === 'passwort_neu' && $methode === 'POST') {
    csrf_pruefen();
    sperre_pruefen();
    $e = eingabe();
    $token = (string) ($e['token'] ?? '');
    $pw = (string) ($e['passwort'] ?? '');
    passwort_pruefen_regeln($pw);
    $spur = vorgang(schluessel_hash($token));
    [$reset, $grund] = reset_suchen(db_lesen(), $token);
    $wer = null;
    foreach (db_lesen()['nutzer'] as $x) {
        if ($reset !== null && (int) $x['id'] === (int) $reset['nutzer']) { $wer = $x; }
    }
    if ($grund !== '' || $wer === null || !empty($wer['geloescht'])) {
        versuch_merken(false);
        protokoll('link_abgelehnt', ['zweck' => 'Passwort vergessen', 'grund' => $grund ?: 'Konto gelöscht', 'vorgang' => $spur], $wer);
        fehler('Dieser Link ist abgelaufen oder wurde schon benutzt. Bitte erneut „Passwort vergessen“ wählen.', 410);
    }
    $n = mit_db(function (array &$db) use ($token, $pw) {
        // in der Sperre noch einmal: derselbe Link darf auch bei gleichzeitigen Anfragen nur einmal wirken
        [$reset, $grund] = reset_suchen($db, $token);
        if ($grund !== '') {
            fehler('Dieser Link ist abgelaufen oder wurde schon benutzt. Bitte erneut „Passwort vergessen“ wählen.', 410);
        }
        foreach ($db['resets'] as &$r) {
            if ($r['hash'] === $reset['hash']) { $r['benutzt'] = date('c'); }
        }
        unset($r);
        schluessel_aufraeumen($db);
        $n = &nutzer_finden($db, (int) $reset['nutzer']);
        $n['passwort'] = hash_erzeugen($pw);
        $n['besitzerToken'] = freigabe_token(); // andere Geräte abmelden (Besitzeransicht)
        return $n;
    });
    protokoll('passwort_geaendert', ['weg' => 'Link aus „Passwort vergessen“', 'vorgang' => $spur], $n);
    anmelden_als($n);
    antwort(['ok' => true, 'csrf' => $_SESSION['csrf'], 'besitzer' => (string) $n['besitzerToken'], 'ich' => nutzer_info($n)]);
}

/* ------------------------------------------------------------------ */
/* Ab hier nur angemeldet                                              */
/* ------------------------------------------------------------------ */

if (ich() === null) {
    fehler('Nicht angemeldet.', 401);
}
if ($methode === 'POST') {
    csrf_pruefen();
}

if ($aktion === 'abmelden' && $methode === 'POST') {
    protokoll('abmeldung');
    $_SESSION = [];
    session_regenerate_id(true);
    session_destroy();
    antwort(['ok' => true]);
}

if ($aktion === 'daten') {
    $db = db_lesen();
    $ich = ich();
    // eigene Inhalte; der Admin sieht alle (mit Namen der Person)
    $namen = [];
    foreach ($db['nutzer'] as $n) { $namen[(int) $n['id']] = nutzer_name($n); }
    $mit = fn($x) => $x + ['vonName' => $namen[(int) ($x['nutzer'] ?? 0)] ?? ''];
    $alben = array_values(array_map($mit, array_filter($db['alben'], 'darf_sehen')));
    antwort([
        'ok'            => true,
        'ich'           => nutzer_info($ich),
        'alben'         => $alben,
        'einstellungen' => $db['einstellungen'],
        'naechstesAlbum' => $db['naechstesAlbum'],
        'nummern'       => (object) nummern($db),
        'freigaben'     => array_values(array_filter($db['freigaben'] ?? [], 'darf_freigabe')),
        'reisen'        => array_values(array_map($mit, array_filter($db['reisen'] ?? [], 'darf_sehen'))),
        'email'         => (string) $ich['email'],
        'besitzer'      => (string) ($ich['besitzerToken'] ?? '') ?: besitzer_token(),
        'reihenfolge'   => array_map(fn($a) => (int) $a['nr'], zeitlich_ordnen($alben)),
        'format'        => bild_format(),
        'mail'          => mail_eingerichtet(),
    ]);
}

if ($aktion === 'album_speichern' && $methode === 'POST') {
    $e = eingabe();
    $gesendet = $e;
    if ((int) ($e['nr'] ?? 0) > 0) {
        // nur die gesendeten Felder ändern: ein Editor mit altem Stand überschreibt so nichts, was er nicht angefasst hat
        foreach (db_lesen()['alben'] as $x) {
            if ((int) $x['nr'] === (int) $e['nr']) { $e += (array) $x; }
        }
    }
    $titel = text($e['titel'] ?? '', 80);
    if ($titel === '') {
        fehler('Bitte einen Titel eingeben.');
    }
    $monat = (int) ($e['monat'] ?? 0);
    $jahr = (int) ($e['jahr'] ?? 0);
    if ($monat < 1 || $monat > 12) {
        fehler('Bitte einen Monat wählen.');
    }
    if ($jahr < 1900 || $jahr > (int) date('Y') + 1) {
        fehler('Bitte ein gültiges Jahr eingeben.');
    }
    $ort = ort_bereinigen($e['ort'] ?? null);
    $status = in_array($e['status'] ?? '', ['online', 'link'], true) ? $e['status'] : 'entwurf';
    $felder = [
        'titel'  => $titel,
        'monat'  => $monat,
        'jahr'   => $jahr,
        'text'   => text($e['text'] ?? '', 1200),
        'ort'    => $ort,
        'status' => $status,
    ];
    $nr = isset($e['nr']) ? (int) $e['nr'] : 0;
    if ($nr > 0) { $felder = array_intersect_key($felder, $gesendet); }
    $vorher = null;
    $album = mit_db(function (array &$db) use ($nr, $felder, &$vorher) {
        if ($nr > 0) {
            $a = &album_finden($db, $nr);
            $vorher = (array) $a;
            $o = $felder['ort'] ?? null;
            if ($o !== null && !isset($o['regionen']) && isset($a['ort']['regionen']) && $a['ort']['lat'] == $o['lat'] && $a['ort']['lon'] == $o['lon']) {
                $felder['ort']['regionen'] = $a['ort']['regionen'];
                if (!empty($a['ort']['regionenGeprueft'])) {
                    $felder['ort']['regionenGeprueft'] = 1;
                }
            }
            $a = array_merge($a, $felder, ['geaendert' => date('c')]);
            return $a;
        }
        if (ist_admin()) {
            fehler('Der Admin kann keine Alben anlegen.', 403);
        }
        $neu = array_merge([
            'nr'            => (int) $db['naechstesAlbum'],
            'nutzer'        => (int) ich()['id'],
            'titelbild'     => null,
            'naechstesFoto' => 1,
            'fotos'         => [],
            'erstellt'      => date('c'),
        ], $felder, ['geaendert' => date('c')]);
        $db['naechstesAlbum'] = (int) $db['naechstesAlbum'] + 1;
        $db['alben'][] = $neu;
        return $neu;
    });
    $was = ['album' => (int) $album['nr'], 'titel' => $album['titel']];
    if ($vorher === null) {
        protokoll('album_angelegt', $was + ['status' => $album['status']]);
    } else {
        if ($vorher['status'] !== $album['status']) {
            protokoll('album_status', $was + ['von' => $vorher['status'], 'zu' => $album['status']]);
        }
        $namen = ['titel' => 'Titel', 'monat' => 'Monat', 'jahr' => 'Jahr', 'text' => 'Kurztext'];
        $f = array_map(fn($k) => $namen[$k], geaenderte_felder($vorher, $album, array_keys($namen)));
        if (geaenderte_felder($vorher['ort'] ?? [], $album['ort'] ?? [], ['name', 'lat', 'lon'])) { $f[] = 'Ort'; }
        // der Editor speichert beim Tippen laufend: gleiche Änderung höchstens alle fünf Minuten
        $merk = 'a' . $album['nr'] . implode(',', $f);
        if ($f && ($_SESSION['protokollZuletzt'][$merk] ?? 0) < time() - 300) {
            $_SESSION['protokollZuletzt'] = array_slice(($_SESSION['protokollZuletzt'] ?? []), -20, null, true);
            $_SESSION['protokollZuletzt'][$merk] = time();
            protokoll('album_geaendert', $was + ['felder' => $f]);
        }
    }
    antwort(['ok' => true, 'album' => $album]);
}

if ($aktion === 'vorschau') {
    $nr = (int) ($_GET['nr'] ?? 0);
    $db = db_lesen();
    foreach ($db['alben'] as $a) {
        if ((int) $a['nr'] === $nr && darf_sehen($a)) {
            antwort(['ok' => true, 'album' => album_oeffentlich($a) + ['nummer' => nummern($db)[(int) $a['nr']] ?? null]]);
        }
    }
    fehler('Album nicht gefunden.', 404);
}

if ($aktion === 'album_loeschen' && $methode === 'POST') {
    $nr = (int) (eingabe()['nr'] ?? 0);
    $weg = mit_db(function (array &$db) use ($nr) {
        $weg = (array) album_finden($db, $nr);
        $db['alben'] = array_values(array_filter($db['alben'], fn($a) => (int) $a['nr'] !== $nr));
        foreach ($db['freigaben'] as &$f) {
            $f['alben'] = array_values(array_filter($f['alben'] ?? [], fn($x) => (int) $x !== $nr));
        }
        unset($f);
        // Verknüpfungen in Reisen lösen, die Stopps bleiben
        foreach ($db['reisen'] as &$r) {
            foreach ($r['stopps'] as &$st) {
                if ((int) ($st['album'] ?? 0) === $nr) {
                    $st['album'] = null;
                }
            }
            unset($st);
        }
        unset($r);
        return $weg;
    });
    ordner_loeschen(MEDIEN . '/' . $nr);
    protokoll('album_geloescht', ['album' => $nr, 'titel' => $weg['titel'], 'fotos' => count($weg['fotos'] ?? [])]);
    antwort(['ok' => true]);
}

if ($aktion === 'foto_hochladen' && $methode === 'POST') {
    $nr = (int) ($_POST['nr'] ?? 0);
    protokoll_bei_fehler('foto_fehlgeschlagen', ['album' => $nr]);
    if (empty($_FILES['bild']) || $_FILES['bild']['error'] !== UPLOAD_ERR_OK) {
        $code = $_FILES['bild']['error'] ?? -1;
        fehler($code === UPLOAD_ERR_INI_SIZE ? 'Datei zu groß für den Server.' : 'Upload fehlgeschlagen.');
    }
    $tmp = $_FILES['bild']['tmp_name'];
    $mime = (new finfo(FILEINFO_MIME_TYPE))->file($tmp);
    if (!in_array($mime, ['image/jpeg', 'image/png', 'image/webp'], true)) {
        fehler('Nur JPEG, PNG oder WebP erlaubt.');
    }
    $exif = exif_bereinigen(json_decode((string) ($_POST['exif'] ?? '{}'), true));
    // Kennungen zum Erkennen bereits hochgeladener Fotos (Prüfsumme, Aufnahmedaten)
    $kennung = [];
    foreach ((array) json_decode((string) ($_POST['kennung'] ?? '[]'), true) as $k) {
        if (is_string($k) && $k !== '' && strlen($k) <= 200) {
            $kennung[] = $k;
        }
    }
    $kennung = array_slice(array_values(array_unique($kennung)), 0, 4);

    // Nummer reservieren (unter Sperre), Bild außerhalb der Sperre verarbeiten
    $fotoNr = mit_db(function (array &$db) use ($nr) {
        $a = &album_finden($db, $nr);
        $n = (int) ($a['naechstesFoto'] ?? 1);
        $a['naechstesFoto'] = $n + 1;
        return $n;
    });
    [$w, $h, $ext, $groessen, $farbe] = bild_verarbeiten($tmp, MEDIEN . '/' . $nr, $fotoNr);
    $foto = ['nr' => $fotoNr, 'w' => $w, 'h' => $h, 'ext' => $ext, 'groessen' => $groessen, 'farbe' => $farbe, 'exif' => $exif, 'kennung' => $kennung, 'hochgeladen' => date('c')];
    mit_db(function (array &$db) use ($nr, $foto) {
        $a = &album_finden($db, $nr);
        $a['fotos'][] = $foto;
        $a['fotosZeit'] = time(); // Benachrichtigung erst, wenn der Upload eine Weile ruht
        if (empty($a['titelbild'])) {
            $a['titelbild'] = $foto['nr'];
        }
        $a['geaendert'] = date('c');
    });
    protokoll('foto_hochgeladen', ['album' => $nr, 'foto' => $fotoNr]);
    antwort(['ok' => true, 'foto' => $foto]);
}

/* Fehlende Farbwerte älterer Fotos still nachtragen (aus der kleinsten Bildstufe), je Aufruf bis zu 25 Fotos */
if ($aktion === 'farben_nachtragen' && $methode === 'POST') {
    $offen = [];
    foreach (db_lesen()['alben'] as $a) {
        foreach ($a['fotos'] ?? [] as $f) {
            if (empty($f['farbe'])) {
                $offen[] = [(int) $a['nr'], (int) $f['nr'], (string) $f['ext'], min($f['groessen'] ?: [400])];
            }
        }
    }
    if (!$offen) {
        antwort(['ok' => true, 'offen' => 0]);
    }
    $farben = [];
    foreach (array_slice($offen, 0, 25) as [$anr, $fnr, $ext, $g]) {
        $datei = sprintf('%s/%d/%03d-%d.%s', MEDIEN, $anr, $fnr, $g, $ext);
        $bild = is_file($datei) ? ($ext === 'webp' ? @imagecreatefromwebp($datei) : @imagecreatefromjpeg($datei)) : false;
        // nicht lesbar: neutral markieren, damit es nicht endlos erneut versucht wird
        $farben["$anr/$fnr"] = $bild ? bild_farbe($bild) : '#808080';
    }
    $rest = mit_db(function (array &$db) use ($farben) {
        $n = 0;
        foreach ($db['alben'] as &$a) {
            foreach ($a['fotos'] as &$f) {
                $k = $a['nr'] . '/' . $f['nr'];
                if (isset($farben[$k]) && empty($f['farbe'])) {
                    $f['farbe'] = $farben[$k];
                }
                if (empty($f['farbe'])) {
                    $n++;
                }
            }
            unset($f);
        }
        unset($a);
        return $n;
    });
    antwort(['ok' => true, 'offen' => $rest]);
}

/* ---------- Freigabelinks: je Link ein Name, mehrere Alben und Routen ---------- */

if ($aktion === 'freigabe_speichern' && $methode === 'POST') {
    $e = eingabe();
    $id = preg_replace('/[^a-f0-9]/', '', (string) ($e['id'] ?? ''));
    $name = text($e['name'] ?? '', 60);
    if ($name === '') {
        fehler('Bitte einen Namen für die Freigabe eingeben.');
    }
    $wahl = array_values(array_unique(array_map('intval', is_array($e['alben'] ?? null) ? $e['alben'] : [])));
    $wahlR = isset($e['reisen']) && is_array($e['reisen']) ? array_values(array_unique(array_map('intval', $e['reisen']))) : null; // null: unverändert
    $aktiv = !empty($e['aktiv']);
    $vorher = null;
    $freigabe = mit_db(function (array &$db) use ($id, $name, $wahl, $wahlR, $aktiv, &$vorher) {
        $vorhanden = array_map(fn($a) => (int) $a['nr'], array_filter($db['alben'], 'darf_sehen'));
        $wahl = array_values(array_filter($wahl, fn($nr) => in_array($nr, $vorhanden, true)));
        $vorhandenR = array_map(fn($r) => (int) $r['nr'], array_filter($db['reisen'], 'darf_sehen'));
        $wahlR = $wahlR === null ? null : array_values(array_filter($wahlR, fn($nr) => in_array($nr, $vorhandenR, true)));
        $db['freigaben'] = $db['freigaben'] ?? [];
        foreach ($db['freigaben'] as &$f) {
            if ($id !== '' && $f['id'] === $id) {
                if (!darf_freigabe($f)) { fehler('Diese Freigabe gehört einer anderen Person.', 403); }
                $vorher = (array) $f;
                $f = array_merge($f, ['name' => $name, 'alben' => $wahl, 'reisen' => $wahlR ?? ($f['reisen'] ?? []), 'aktiv' => $aktiv, 'geaendert' => date('c')]);
                return $f;
            }
        }
        unset($f);
        $neu = ['id' => bin2hex(random_bytes(6)), 'nutzer' => (int) ich()['id'], 'token' => freigabe_token(), 'name' => $name, 'alben' => $wahl, 'reisen' => $wahlR ?? [],
            'aktiv' => $aktiv, 'erstellt' => date('c'), 'geaendert' => date('c')];
        $db['freigaben'][] = $neu;
        return $neu;
    });
    $was = ['freigabe' => $freigabe['name'], 'alben' => $freigabe['alben'], 'routen' => $freigabe['reisen'], 'aktiv' => (bool) $freigabe['aktiv']];
    if ($vorher === null) {
        protokoll('freigabe_angelegt', $was);
    } elseif ($f = geaenderte_felder($vorher + ['reisen' => []], $freigabe, ['name', 'alben', 'reisen', 'aktiv'])) {
        protokoll('freigabe_geaendert', $was + ['felder' => array_map(fn($k) => ['name' => 'Name', 'alben' => 'Alben', 'reisen' => 'Routen', 'aktiv' => 'Aktiv'][$k], $f)]);
    }
    antwort(['ok' => true, 'freigabe' => $freigabe]);
}

if ($aktion === 'freigabe_erneuern' && $methode === 'POST') {
    // neuer Schlüssel: der bisherige Link funktioniert nicht mehr
    $id = preg_replace('/[^a-f0-9]/', '', (string) (eingabe()['id'] ?? ''));
    $freigabe = mit_db(function (array &$db) use ($id) {
        foreach ($db['freigaben'] ?? [] as $i => $f) {
            if ($f['id'] === $id && darf_freigabe($f)) {
                $db['freigaben'][$i]['token'] = freigabe_token();
                $db['freigaben'][$i]['geaendert'] = date('c');
                return $db['freigaben'][$i];
            }
        }
        fehler('Freigabe nicht gefunden.', 404);
    });
    protokoll('freigabe_erneuert', ['freigabe' => $freigabe['name']]);
    antwort(['ok' => true, 'freigabe' => $freigabe]);
}

if ($aktion === 'freigabe_loeschen' && $methode === 'POST') {
    $id = preg_replace('/[^a-f0-9]/', '', (string) (eingabe()['id'] ?? ''));
    $weg = mit_db(function (array &$db) use ($id) {
        $weg = array_values(array_filter($db['freigaben'] ?? [], fn($f) => $f['id'] === $id && darf_freigabe($f)))[0] ?? null;
        $db['freigaben'] = array_values(array_filter($db['freigaben'] ?? [], fn($f) => $f['id'] !== $id || !darf_freigabe($f)));
        return $weg;
    });
    if ($weg !== null) { protokoll('freigabe_geloescht', ['freigabe' => $weg['name']]); }
    antwort(['ok' => true]);
}

if ($aktion === 'foto_loeschen' && $methode === 'POST') {
    $e = eingabe();
    $nr = (int) ($e['nr'] ?? 0);
    $fotoNr = (int) ($e['foto'] ?? 0);
    $album = mit_db(function (array &$db) use ($nr, $fotoNr) {
        $a = &album_finden($db, $nr);
        $a['fotos'] = array_values(array_filter($a['fotos'], fn($f) => (int) $f['nr'] !== $fotoNr));
        if ((int) ($a['titelbild'] ?? 0) === $fotoNr) {
            $a['titelbild'] = $a['fotos'][0]['nr'] ?? null;
        }
        $a['geaendert'] = date('c');
        return $a;
    });
    foto_dateien_loeschen($nr, $fotoNr);
    protokoll('foto_geloescht', ['album' => $nr, 'titel' => $album['titel'], 'foto' => $fotoNr]);
    antwort(['ok' => true, 'album' => $album]);
}

if ($aktion === 'reihenfolge' && $methode === 'POST') {
    $e = eingabe();
    $nr = (int) ($e['nr'] ?? 0);
    $ordnung = array_map('intval', is_array($e['fotos'] ?? null) ? $e['fotos'] : []);
    $album = mit_db(function (array &$db) use ($nr, $ordnung) {
        $a = &album_finden($db, $nr);
        $nachNr = [];
        foreach ($a['fotos'] as $f) {
            $nachNr[(int) $f['nr']] = $f;
        }
        $neu = [];
        foreach ($ordnung as $n) {
            if (isset($nachNr[$n])) {
                $neu[] = $nachNr[$n];
                unset($nachNr[$n]);
            }
        }
        $a['fotos'] = array_merge($neu, array_values($nachNr));
        return $a;
    });
    protokoll('reihenfolge_geaendert', ['album' => $nr, 'titel' => $album['titel']]);
    antwort(['ok' => true, 'album' => $album]);
}

if ($aktion === 'titelbild' && $methode === 'POST') {
    $e = eingabe();
    $nr = (int) ($e['nr'] ?? 0);
    $fotoNr = (int) ($e['foto'] ?? 0);
    mit_db(function (array &$db) use ($nr, $fotoNr) {
        $a = &album_finden($db, $nr);
        foreach ($a['fotos'] as $f) {
            if ((int) $f['nr'] === $fotoNr) {
                $a['titelbild'] = $fotoNr;
                return;
            }
        }
        fehler('Foto nicht gefunden.', 404);
    });
    antwort(['ok' => true]);
}

/* Admin: Text einer Infoseite (Über die App, Impressum, Datenschutz) ändern; die anderen bleiben unberührt */
if ($aktion === 'infoseite' && $methode === 'POST') {
    admin_pruefen();
    $e = eingabe();
    $seite = (string) ($e['seite'] ?? '');
    // „Über die App“ liegt unter eigenem Schlüssel: „ueber“ kann noch einen alten „Über mich“-Text enthalten
    $felder = ['ueber' => ['ueberApp', 6000], 'impressum' => ['impressum', 12000], 'datenschutz' => ['datenschutz', 30000]];
    if (!isset($felder[$seite])) {
        fehler('Unbekannte Seite.');
    }
    [$feld, $max] = $felder[$seite];
    if (mb_strlen(trim(str_replace("\r\n", "\n", (string) ($e['text'] ?? '')))) > $max) {
        fehler("Der Text ist zu lang (höchstens $max Zeichen).");
    }
    $text = text($e['text'] ?? '', $max);
    if ($text === '' && $seite !== 'ueber') {
        fehler('Impressum und Datenschutz dürfen nicht leer sein.');
    }
    $kontakt = $seite === 'ueber' ? text($e['kontakt'] ?? '', 200) : null;
    if ($kontakt !== null && $kontakt !== '' && !filter_var($kontakt, FILTER_VALIDATE_EMAIL)) {
        fehler('Die Kontaktadresse ist keine gültige E-Mail-Adresse.');
    }
    $neu = mit_db(function (array &$db) use ($feld, $text, $kontakt) {
        $db['einstellungen'][$feld] = $text;
        if ($kontakt !== null) {
            $db['einstellungen']['kontakt'] = $kontakt;
        }
        return $db['einstellungen'];
    });
    protokoll('infoseite_geaendert', ['seite' => ['ueber' => 'Über die App', 'impressum' => 'Impressum', 'datenschutz' => 'Datenschutz'][$seite]]);
    antwort(['ok' => true, 'einstellungen' => $neu]);
}

if ($aktion === 'passwort' && $methode === 'POST') {
    $e = eingabe();
    $alt = (string) ($e['alt'] ?? '');
    $neu = (string) ($e['neu'] ?? '');
    passwort_pruefen_regeln($neu);
    protokoll_bei_fehler('passwort_fehlgeschlagen');
    $token = mit_db(function (array &$db) use ($alt, $neu) {
        $n = &nutzer_finden($db, (int) ich()['id']);
        if (!password_verify($alt, (string) $n['passwort'])) {
            fehler('Das bisherige Passwort ist falsch.', 403);
        }
        $n['passwort'] = hash_erzeugen($neu);
        // neues Passwort: auch die Besitzeransicht auf anderen Geräten beenden
        $n['besitzerToken'] = freigabe_token();
        return $n['besitzerToken'];
    });
    session_regenerate_id(true);
    protokoll('passwort_geaendert', ['weg' => 'selbst unter Konto']);
    antwort(['ok' => true, 'besitzer' => $token]);
}

if ($aktion === 'reise_speichern' && $methode === 'POST') {
    $e = eingabe();
    $titel = text($e['titel'] ?? '', 80);
    if ($titel === '' && ((int) ($e['nr'] ?? 0) < 1 || array_key_exists('titel', $e))) {
        fehler('Bitte einen Titel eingeben.');
    }
    $nr = isset($e['nr']) ? (int) $e['nr'] : 0;
    $vorher = null;
    $reise = mit_db(function (array &$db) use ($nr, $titel, $e, &$vorher) {
        $felder = [
            'titel'    => $titel,
            'text'     => text($e['text'] ?? '', 1200),
            'status'   => in_array($e['status'] ?? '', ['online', 'link'], true) ? $e['status'] : 'entwurf',
            'stopps'   => stopps_bereinigen($e['stopps'] ?? [], array_map(fn($a) => (int) $a['nr'], array_filter($db['alben'], 'darf'))),
            'geaendert' => date('c'),
        ];
        if ($nr > 0) {
            foreach ($db['reisen'] as &$r) {
                if ((int) $r['nr'] === $nr) {
                    if (!darf($r)) { fehler('Diese Route gehört einer anderen Person.', 403); }
                    $vorher = (array) $r;
                    $r = array_merge($r, array_intersect_key($felder, $e + ['geaendert' => 1])); // nur gesendete Felder, wie bei Alben
                    return $r;
                }
            }
            unset($r);
            fehler('Reise nicht gefunden.', 404);
        }
        if (ist_admin()) {
            fehler('Der Admin kann keine Routen anlegen.', 403);
        }
        $neu = ['nr' => (int) ($db['naechsteReise'] ?? 1), 'nutzer' => (int) ich()['id'], 'erstellt' => date('c')] + $felder;
        $db['naechsteReise'] = $neu['nr'] + 1;
        $db['reisen'][] = $neu;
        return $neu;
    });
    $was = ['route' => (int) $reise['nr'], 'titel' => $reise['titel']];
    if ($vorher === null) {
        protokoll('route_angelegt', $was + ['status' => $reise['status'], 'stopps' => count($reise['stopps'])]);
    } else {
        if ($vorher['status'] !== $reise['status']) {
            protokoll('route_status', $was + ['von' => $vorher['status'], 'zu' => $reise['status']]);
        }
        if ($f = geaenderte_felder($vorher, $reise, ['titel', 'text', 'stopps'])) {
            protokoll('route_geaendert', $was + ['felder' => array_map(fn($k) => ['titel' => 'Titel', 'text' => 'Text', 'stopps' => 'Stopps'][$k], $f), 'stopps' => count($reise['stopps'])]);
        }
    }
    antwort(['ok' => true, 'reise' => $reise]);
}

if ($aktion === 'reise_loeschen' && $methode === 'POST') {
    $nr = (int) (eingabe()['nr'] ?? 0);
    $weg = mit_db(function (array &$db) use ($nr) {
        $weg = array_values(array_filter($db['reisen'], fn($r) => (int) $r['nr'] === $nr && darf($r)))[0] ?? null;
        $db['reisen'] = array_values(array_filter($db['reisen'], fn($r) => (int) $r['nr'] !== $nr || !darf($r)));
        if ($weg !== null) {
            foreach ($db['freigaben'] as &$f) {
                $f['reisen'] = array_values(array_filter($f['reisen'] ?? [], fn($x) => (int) $x !== $nr));
            }
            unset($f);
        }
        return $weg;
    });
    if ($weg !== null) { protokoll('route_geloescht', ['route' => $nr, 'titel' => $weg['titel']]); }
    antwort(['ok' => true]);
}

/* ---------- Eigenes Konto: E-Mail und Nickname ---------- */

if ($aktion === 'email' && $methode === 'POST') {
    $e = eingabe();
    $ich = ich();
    if (!password_verify((string) ($e['passwort'] ?? ''), (string) $ich['passwort'])) {
        fehler('Das Passwort ist falsch.', 403);
    }
    $email = mit_db(function (array &$db) use ($e, $ich) {
        $email = email_pruefen($db, (string) ($e['email'] ?? ''), (int) $ich['id']);
        $n = &nutzer_finden($db, (int) $ich['id']);
        $n['email'] = $email;
        return $email;
    });
    protokoll('konto_geaendert', ['felder' => ['E-Mail'], 'von' => adresse_verdeckt((string) $ich['email']), 'zu' => adresse_verdeckt($email)]);
    antwort(['ok' => true, 'email' => $email]);
}

if ($aktion === 'nickname' && $methode === 'POST') {
    $ich = ich();
    $nick = mit_db(function (array &$db) use ($ich) {
        $nick = nickname_pruefen($db, (string) (eingabe()['nick'] ?? ''), (int) $ich['id']);
        $n = &nutzer_finden($db, (int) $ich['id']);
        $n['nick'] = $nick;
        return $nick;
    });
    protokoll('konto_geaendert', ['felder' => ['Nickname'], 'von' => nutzer_name($ich), 'zu' => $nick]);
    antwort(['ok' => true, 'nick' => $nick]);
}

/* ---------- Benachrichtigungen einstellen ---------- */

if ($aktion === 'benachrichtigung') {
    $ich = ich();
    if ($methode === 'POST') {
        $e = eingabe();
        $neu = mit_db(function (array &$db) use ($ich, $e) {
            $n = &nutzer_finden($db, (int) $ich['id']);
            $alt = einstellungen_von($n);
            foreach (BENACHRICHTIGUNG_STANDARD as $k => $v) {
                if (array_key_exists($k, $e)) { $alt[$k] = (bool) $e[$k]; }
            }
            // Wochenmail: ab jetzt zählen
            if ($alt['mailWoche'] && !einstellungen_von($n)['mailWoche']) { $n['letzteWoche'] = time(); }
            $n['benachrichtigung'] = $alt;
            // Admin: weitere eigene Konten, deren Alben nicht als neu gelten
            if (is_array($e['eigeneKonten'] ?? null) && ($n['rolle'] ?? '') === 'admin') {
                $gibt = array_map(fn($x) => (int) $x['id'], $db['nutzer']);
                $n['eigeneKonten'] = array_values(array_intersect(array_unique(array_map('intval', $e['eigeneKonten'])), $gibt));
            }
            return $alt;
        });
        $vor = einstellungen_von($ich);
        protokoll('benachrichtigung_geaendert', array_filter($neu, fn($v, $k) => ($vor[$k] ?? null) !== $v, ARRAY_FILTER_USE_BOTH) ?: ['felder' => ['Eigene Konten']]);
        antwort(['ok' => true, 'einstellungen' => $neu]);
    }
    antwort(['ok' => true, 'einstellungen' => einstellungen_von($ich), 'geraete' => count($ich['push'] ?? []), 'mail' => mail_eingerichtet(), 'admin' => ist_admin(),
        'konten' => ist_admin() ? (function () use ($ich) {
            $db = db_lesen();
            $eigene = eigene_konten($db, $ich);
            return array_values(array_map(fn($x) => ['id' => (int) $x['id'], 'nick' => nutzer_name($x), 'eigen' => in_array((int) $x['id'], $eigene, true)],
                array_filter($db['nutzer'], fn($x) => (int) $x['id'] !== (int) $ich['id'] && empty($x['geloescht']))));
        })() : []]);
}

/* ---------- Admin: Einladungen, Konten, E-Mail-Versand ---------- */

if ($aktion === 'konten') {
    admin_pruefen();
    konten_aufraeumen();
    $db = db_lesen();
    $liste = [];
    foreach ($db['nutzer'] as $n) {
        $id = (int) $n['id'];
        $liste[] = nutzer_info($n) + ['benachrichtigung' => einstellungen_von($n), 'geraete' => count($n['push'] ?? []),
            'erstellt' => (string) ($n['erstellt'] ?? ''),
            'alben'    => count(array_filter($db['alben'], fn($a) => (int) ($a['nutzer'] ?? 0) === $id)),
            'reisen'   => count(array_filter($db['reisen'], fn($r) => (int) ($r['nutzer'] ?? 0) === $id)),
        ];
    }
    // Admin immer zuerst, dann nach Nickname
    usort($liste, fn($a, $b) => (($b['rolle'] === 'admin') <=> ($a['rolle'] === 'admin')) ?: strcasecmp($a['nick'], $b['nick']));
    $einladungen = array_values(array_map(fn($e) => ['id' => $e['id'], 'erstellt' => $e['erstellt'], 'bis' => date('c', (int) $e['bis']), 'nick' => (string) ($e['nick'] ?? '')],
        array_filter($db['einladungen'], fn($e) => empty($e['benutzt']) && (int) $e['bis'] > time())));
    $m = mail_lesen();
    antwort(['ok' => true, 'konten' => $liste, 'einladungen' => $einladungen, 'mail' => [
        'host' => (string) ($m['host'] ?? ''), 'port' => (int) ($m['port'] ?? 465), 'benutzer' => (string) ($m['benutzer'] ?? ''),
        'absender' => (string) ($m['absender'] ?? ''), 'name' => (string) ($m['name'] ?? ''), 'passwortGesetzt' => !empty($m['passwort']),
    ]]);
}

if ($aktion === 'einladung_erstellen' && $methode === 'POST') {
    admin_pruefen();
    $token = schluessel();
    $nick = mit_db(function (array &$db) use ($token) {
        schluessel_aufraeumen($db);
        // optional: Nickname vorgeben (wird beim Annehmen eingetragen)
        $nick = trim((string) (eingabe()['nick'] ?? ''));
        $nick = $nick !== '' ? nickname_pruefen($db, $nick) : '';
        $db['einladungen'][] = ['id' => bin2hex(random_bytes(6)), 'hash' => schluessel_hash($token), 'erstellt' => date('c'), 'bis' => time() + EINLADUNG_TAGE * 86400, 'nick' => $nick];
        return $nick;
    });
    protokoll('einladung_erstellt', ['fuer' => $nick, 'tage' => EINLADUNG_TAGE, 'vorgang' => vorgang(schluessel_hash($token))]);
    // der Link selbst wird nur jetzt gezeigt; gespeichert ist nur seine Prüfsumme
    antwort(['ok' => true, 'link' => basis_url() . $token, 'tage' => EINLADUNG_TAGE, 'nick' => $nick]);
}

if ($aktion === 'einladung_loeschen' && $methode === 'POST') {
    admin_pruefen();
    $id = preg_replace('/[^a-f0-9]/', '', (string) (eingabe()['id'] ?? ''));
    mit_db(function (array &$db) use ($id) {
        $db['einladungen'] = array_values(array_filter($db['einladungen'], fn($e) => $e['id'] !== $id));
    });
    protokoll('einladung_zurueckgezogen');
    antwort(['ok' => true]);
}

if ($aktion === 'konto_loeschen' && $methode === 'POST') {
    admin_pruefen();
    $id = (int) (eingabe()['id'] ?? 0);
    mit_db(function (array &$db) use ($id) {
        $n = &nutzer_finden($db, $id);
        if ($n === null) {
            fehler('Konto nicht gefunden.', 404);
        }
        if (($n['rolle'] ?? '') === 'admin') {
            fehler('Das Admin-Konto kann nicht gelöscht werden.');
        }
        // vormerken: 7 Tage wiederherstellbar, keine Anmeldung, Inhalte unsichtbar
        $n['geloescht'] = time();
        $n['besitzerToken'] = freigabe_token();
        $db['resets'] = array_values(array_filter($db['resets'], fn($r) => (int) $r['nutzer'] !== $id));
    });
    protokoll('konto_geloescht', ['betrifft' => $id, 'endgueltigInTagen' => LOESCH_TAGE]);
    antwort(['ok' => true]);
}

/* Admin ändert ein Konto: Nickname, E-Mail, neues Passwort, Benachrichtigungen */
if ($aktion === 'konto_aendern' && $methode === 'POST') {
    admin_pruefen();
    $e = eingabe();
    $id = (int) ($e['id'] ?? 0);
    if (isset($e['passwort']) && $e['passwort'] !== '') {
        passwort_pruefen_regeln((string) $e['passwort']);
    }
    $info = mit_db(function (array &$db) use ($id, $e) {
        $n = &nutzer_finden($db, $id);
        if ($n === null) {
            fehler('Konto nicht gefunden.', 404);
        }
        if (isset($e['nick'])) { $n['nick'] = nickname_pruefen($db, (string) $e['nick'], $id); }
        if (isset($e['email'])) { $n['email'] = email_pruefen($db, (string) $e['email'], $id); }
        if (isset($e['passwort']) && $e['passwort'] !== '') {
            $n['passwort'] = hash_erzeugen((string) $e['passwort']);
            $n['besitzerToken'] = freigabe_token(); // andere Geräte abmelden
        }
        if (isset($e['benachrichtigung']) && is_array($e['benachrichtigung'])) {
            $b = einstellungen_von($n);
            foreach (BENACHRICHTIGUNG_STANDARD as $k => $v) {
                if (array_key_exists($k, $e['benachrichtigung'])) { $b[$k] = (bool) $e['benachrichtigung'][$k]; }
            }
            $n['benachrichtigung'] = $b;
        }
        return nutzer_info($n) + ['benachrichtigung' => einstellungen_von($n), 'geraete' => count($n['push'] ?? [])];
    });
    $f = array_map(fn($k) => ['nick' => 'Nickname', 'email' => 'E-Mail', 'passwort' => 'Passwort', 'benachrichtigung' => 'Benachrichtigungen'][$k], array_values(array_filter(['nick', 'email', 'passwort', 'benachrichtigung'], fn($k) => !empty($e[$k]))));
    protokoll('konto_geaendert', ['betrifft' => $id, 'betrifftName' => $info['nick'], 'felder' => $f, 'weg' => 'durch den Admin']);
    antwort(['ok' => true, 'konto' => $info]);
}

if ($aktion === 'konto_wiederherstellen' && $methode === 'POST') {
    admin_pruefen();
    $id = (int) (eingabe()['id'] ?? 0);
    mit_db(function (array &$db) use ($id) {
        $n = &nutzer_finden($db, $id);
        if ($n === null) {
            fehler('Das Konto ist schon endgültig entfernt.', 404);
        }
        unset($n['geloescht']);
    });
    protokoll('konto_wiederhergestellt', ['betrifft' => $id]);
    antwort(['ok' => true]);
}

if ($aktion === 'mail_speichern' && $methode === 'POST') {
    admin_pruefen();
    $e = eingabe();
    $alt = mail_lesen();
    $host = strtolower(trim((string) ($e['host'] ?? '')));
    if (!preg_match('/^[a-z0-9.-]+\.[a-z]{2,}$/', $host)) {
        fehler('Bitte den SMTP-Server angeben (z. B. mx2f12.netcup.net).');
    }
    $port = (int) ($e['port'] ?? 465);
    if (!in_array($port, [465, 587], true)) {
        fehler('Port 465 (SSL/TLS) oder 587 (STARTTLS) wählen.');
    }
    $benutzer = trim((string) ($e['benutzer'] ?? ''));
    $absender = mb_strtolower(trim((string) ($e['absender'] ?? '')));
    if ($benutzer === '' || !filter_var($absender, FILTER_VALIDATE_EMAIL)) {
        fehler('Bitte Benutzername und Absenderadresse angeben.');
    }
    // Leerzeichen am Rand stammen fast immer vom Kopieren
    $pw = trim((string) ($e['passwort'] ?? ''));
    mail_speichern([
        'host' => $host, 'port' => $port, 'benutzer' => $benutzer, 'absender' => $absender,
        'name' => text($e['name'] ?? '', 60),
        // leer gelassen: bisheriges Passwort behalten
        'passwort' => $pw !== '' ? $pw : (string) ($alt['passwort'] ?? ''),
    ]);
    protokoll('mailversand_eingestellt', ['server' => $host, 'port' => $port, 'passwortNeu' => $pw !== '']);
    antwort(['ok' => true]);
}

if ($aktion === 'mail_test' && $methode === 'POST') {
    admin_pruefen();
    $an = (string) ich()['email'];
    mail_senden($an, 'Testnachricht', "Der E-Mail-Versand der Website funktioniert.\n\n" . basis_url() . "\n", ['zweck' => 'Testnachricht'], ich());
    antwort(['ok' => true, 'an' => $an]);
}

/* Admin: Protokoll lesen, neueste zuerst */
if ($aktion === 'protokoll') {
    admin_pruefen();
    $liste = array_slice(array_filter(explode(',', (string) ($_GET['ereignisse'] ?? '')), fn($x) => preg_match('/^[a-z_]{3,40}$/', $x)), 0, 40);
    $anzahl = 100;
    $e = protokoll_lesen(['konto' => (int) ($_GET['konto'] ?? 0), 'vorgang' => preg_replace('/[^a-f0-9]/', '', (string) ($_GET['vorgang'] ?? '')),
        'ereignisse' => $liste, 'suche' => protokoll_suchworte((string) ($_GET['suche'] ?? '')), 'vor' => (string) ($_GET['vor'] ?? '')], $anzahl);
    antwort(['ok' => true, 'eintraege' => array_slice($e, 0, $anzahl), 'mehr' => count($e) > $anzahl, 'tage' => PROTOKOLL_TAGE,
        'konten' => array_map(fn($n) => ['id' => (int) $n['id'], 'nick' => nutzer_name($n)], db_lesen()['nutzer'])]);
}

if ($aktion === 'ort') {
    $q = text($_GET['q'] ?? '', 100);
    if (mb_strlen($q) < 2) {
        antwort(['ok' => true, 'treffer' => []]);
    }
    $liste = nominatim('search', ['q' => $q, 'limit' => 6]);
    if (!is_array($liste)) {
        fehler('Ortssuche nicht erreichbar.', 502);
    }
    $typen = [
        'country' => 'land',
        'state' => 'region', 'region' => 'region', 'province' => 'region', 'county' => 'region', 'state_district' => 'region',
        'archipelago' => 'region', 'island' => 'region', 'islet' => 'region',
    ];
    $treffer = [];
    foreach ($liste as $t) {
        $art = (string) ($t['addresstype'] ?? $t['type'] ?? '');
        $typ = $typen[$art] ?? 'ort';
        $adr = $t['address'] ?? [];
        $treffer[] = [
            'name'     => (string) ($t['name'] ?? '') ?: explode(',', (string) ($t['display_name'] ?? ''))[0],
            'anzeige'  => (string) ($t['display_name'] ?? ''),
            'typ'      => $typ,
            'land'     => strtoupper((string) ($adr['country_code'] ?? '')),
            'landName' => (string) ($adr['country'] ?? ''),
            'lat'      => round((float) ($t['lat'] ?? 0), 5),
            'lon'      => round((float) ($t['lon'] ?? 0), 5),
            'regionen' => $typ === 'land' ? [] : regionen_aus($adr),
        ];
    }
    antwort(['ok' => true, 'treffer' => $treffer]);
}

/* Fehlende Regionen still nachtragen: je Aufruf ein Ort, die Verwaltung ruft im Hintergrund wiederholt auf.
   Leere Ergebnisse der ersten Fassung werden einmal neu abgefragt. */
if ($aktion === 'regionen_nachtragen' && $methode === 'POST') {
    $fehlt = fn(array $a) => hat_koord($a) && (($a['ort']['typ'] ?? '') !== 'land')
        && (!isset($a['ort']['regionen']) || ($a['ort']['regionen'] === [] && empty($a['ort']['regionenGeprueft'])));
    $offen = fn(array $db) => array_values(array_filter($db['alben'], $fehlt));
    $liste = $offen(db_lesen());
    if (!$liste) {
        antwort(['ok' => true, 'offen' => 0]);
    }
    $ziel = $liste[0];
    $r = nominatim('reverse', ['lat' => $ziel['ort']['lat'], 'lon' => $ziel['ort']['lon'], 'zoom' => 12]);
    if (!is_array($r) || (!isset($r['address']) && ($r['error'] ?? '') !== 'Unable to geocode')) {
        // Dienst nicht erreichbar oder gedrosselt: später erneut versuchen, nichts speichern
        antwort(['ok' => true, 'offen' => count($liste), 'fehler' => true]);
    }
    $regionen = array_slice(regionen_aus($r['address'] ?? []), 0, 6);
    $rest = mit_db(function (array &$db) use ($ziel, $regionen, $fehlt, $offen) {
        foreach ($db['alben'] as &$a) {
            // alle Alben mit genau diesen Koordinaten zugleich versorgen
            if ($fehlt($a) && $a['ort']['lat'] == $ziel['ort']['lat'] && $a['ort']['lon'] == $ziel['ort']['lon']) {
                $a['ort']['regionen'] = $regionen;
                $a['ort']['regionenGeprueft'] = 1;
            }
        }
        unset($a);
        return count($offen($db));
    });
    antwort(['ok' => true, 'offen' => $rest]);
}

fehler('Unbekannte Aktion.', 404);
