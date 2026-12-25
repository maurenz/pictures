<?php
/**
 * Foto-Portfolio · Benachrichtigungen: E-Mail, Web-Push (iPhone/Android als Web-App), ungesehene Alben
 *
 * Ohne Cronjob: fällige Benachrichtigungen werden bei Aufrufen von admin/api.php verschickt
 * (die Website ruft beim Öffnen „puls“ auf). Zuverlässiger mit einem Cronjob, der alle 5 Minuten
 * admin/api.php?aktion=puls aufruft.
 */

declare(strict_types=1);

const VAPID_DATEI   = SPEICHER . '/vapid.json';   // Schlüsselpaar für Web-Push, nur auf dem Server
const MELDEN_NACH   = 300;                        // erst 5 Minuten nach dem letzten Foto melden (Upload abwarten)
const ORT_NAEHE_KM  = 30;                         // „Route an meinen Orten“: Stopp höchstens so weit von einem eigenen Album

const BENACHRICHTIGUNG_STANDARD = [
    'push'       => true,   // Mitteilung auf dem Handy bei neuen Alben
    'badge'      => true,   // Zahl am App-Symbol
    'mailNeu'    => false,  // E-Mail bei neuen Alben
    'mailWoche'  => false,  // wöchentliche Zusammenfassung
    'routenOrte' => false,  // Route einer anderen Person an meinen Orten
    'einladung'  => true,   // nur Admin: Einladung angenommen
];

function einstellungen_von(array $n): array
{
    $e = is_array($n['benachrichtigung'] ?? null) ? $n['benachrichtigung'] : [];
    $aus = [];
    foreach (BENACHRICHTIGUNG_STANDARD as $k => $v) {
        $aus[$k] = array_key_exists($k, $e) ? (bool) $e[$k] : $v;
    }
    return $aus;
}

/* ------------------------------------------------------------------ */
/* Sichtbar seit: Zeitpunkt, ab dem ein Album/eine Route öffentlich ist */
/* ------------------------------------------------------------------ */

/** Vor dem Schreiben: neu öffentliche Inhalte mit Zeitstempel versehen (einmalig) */
function sichtbarkeit_stempeln(array &$db): void
{
    foreach ($db['alben'] as &$a) {
        if (($a['status'] ?? '') === 'online' && !empty($a['fotos']) && empty($a['sichtbarSeit'])) {
            $a['sichtbarSeit'] = time();
        }
    }
    unset($a);
    foreach ($db['reisen'] ?? [] as &$r) {
        if (($r['status'] ?? '') === 'online' && !empty($r['stopps']) && empty($r['sichtbarSeit'])) {
            $r['sichtbarSeit'] = time();
        }
    }
    unset($r);
}

/** Umstellung: alles, was jetzt schon öffentlich ist, gilt als gesehen und gemeldet */
function mitteilungen_migrieren(array &$db): void
{
    if (!empty($db['mitteilungenAb'])) {
        return;
    }
    $db['mitteilungenAb'] = time();
    foreach ($db['alben'] as &$a) {
        if (($a['status'] ?? '') === 'online' && !empty($a['fotos'])) {
            $a['sichtbarSeit'] = $a['sichtbarSeit'] ?? 1;
            $a['gemeldet'] = true;
        }
    }
    unset($a);
    foreach ($db['reisen'] ?? [] as &$r) {
        if (($r['status'] ?? '') === 'online') {
            $r['sichtbarSeit'] = $r['sichtbarSeit'] ?? 1;
            $r['gemeldet'] = true;
        }
    }
    unset($r);
}

/** Ab wann Inhalte für dieses Konto neu sind: alles vor der Registrierung gilt als bekannt */
function neu_ab(array $n): int
{
    return (int) ($n['gesehenAb'] ?? strtotime((string) ($n['erstellt'] ?? 'now')));
}

/** Konten derselben Person: das eigene, beim Admin zusätzlich die unter „Meine eigenen Konten“ gewählten.
 *  Ohne Auswahl gilt das älteste Konto neben dem Admin als sein privates (so entsteht es bei der Einrichtung). */
function eigene_konten(array $db, array $n): array
{
    $ids = [(int) $n['id']];
    if (($n['rolle'] ?? '') !== 'admin') {
        return $ids;
    }
    if (is_array($n['eigeneKonten'] ?? null)) {
        return array_values(array_unique(array_merge($ids, array_map('intval', $n['eigeneKonten']))));
    }
    $andere = array_map(fn($x) => (int) $x['id'], array_filter($db['nutzer'], fn($x) => ($x['rolle'] ?? '') !== 'admin'));
    return $andere ? [...$ids, min($andere)] : $ids;
}

/** Öffentliche Alben anderer Personen, die dieses Konto noch nicht geöffnet hat */
function ungesehen_fuer(array $db, array $n): array
{
    $ab = neu_ab($n);
    $eigene = eigene_konten($db, $n);
    $gesehen = array_flip(array_map('intval', $n['gesehen'] ?? []));
    $liste = [];
    foreach ($db['alben'] as $a) {
        if (($a['status'] ?? '') !== 'online' || empty($a['fotos']) || in_array((int) ($a['nutzer'] ?? 0), $eigene, true)) {
            continue;
        }
        if (besitzer_geloescht($db, $a) || (int) ($a['sichtbarSeit'] ?? 0) <= $ab || isset($gesehen[(int) $a['nr']])) {
            continue;
        }
        $liste[] = (int) $a['nr'];
    }
    return $liste;
}

function nutzer_per_token(array $db, string $token): ?array
{
    if (!preg_match('/^[A-Za-z0-9_-]{16,64}$/', $token)) {
        return null;
    }
    foreach ($db['nutzer'] as $n) {
        if (empty($n['geloescht']) && hash_equals((string) ($n['besitzerToken'] ?? ''), $token)) {
            return $n;
        }
    }
    return null;
}

/* ------------------------------------------------------------------ */
/* Fällige Benachrichtigungen verschicken                              */
/* ------------------------------------------------------------------ */

function mitteilungen_verschicken(): void
{
    $db = db_lesen();
    $jetzt = time();
    $faellig = false;
    foreach ($db['alben'] as $a) {
        if (!empty($a['sichtbarSeit']) && empty($a['gemeldet']) && max((int) $a['sichtbarSeit'], (int) ($a['fotosZeit'] ?? 0)) < $jetzt - MELDEN_NACH) {
            $faellig = true;
        }
    }
    foreach ($db['reisen'] ?? [] as $r) {
        if (!empty($r['sichtbarSeit']) && empty($r['gemeldet']) && (int) $r['sichtbarSeit'] < $jetzt - MELDEN_NACH) {
            $faellig = true;
        }
    }
    $woche = false;
    foreach ($db['nutzer'] as $n) {
        if (empty($n['geloescht']) && einstellungen_von($n)['mailWoche'] && (int) ($n['letzteWoche'] ?? 0) < $jetzt - 7 * 86400) {
            $woche = true;
        }
    }
    if (!$faellig && !$woche) {
        return;
    }

    // in der Sperre als gemeldet markieren (verhindert doppelten Versand), danach außerhalb senden
    $auftrag = mit_db(function (array &$db) use ($jetzt) {
        $alben = $reisen = $wochen = [];
        foreach ($db['alben'] as &$a) {
            if (!empty($a['sichtbarSeit']) && empty($a['gemeldet']) && max((int) $a['sichtbarSeit'], (int) ($a['fotosZeit'] ?? 0)) < $jetzt - MELDEN_NACH) {
                $a['gemeldet'] = true;
                if (($a['status'] ?? '') === 'online' && !besitzer_geloescht($db, $a)) {
                    $alben[] = $a;
                }
            }
        }
        unset($a);
        foreach ($db['reisen'] as &$r) {
            if (!empty($r['sichtbarSeit']) && empty($r['gemeldet']) && (int) $r['sichtbarSeit'] < $jetzt - MELDEN_NACH) {
                $r['gemeldet'] = true;
                if (($r['status'] ?? '') === 'online' && !besitzer_geloescht($db, $r)) {
                    $reisen[] = $r;
                }
            }
        }
        unset($r);
        foreach ($db['nutzer'] as &$n) {
            if (empty($n['geloescht']) && einstellungen_von($n)['mailWoche'] && (int) ($n['letzteWoche'] ?? 0) < $jetzt - 7 * 86400) {
                $wochen[] = ['id' => (int) $n['id'], 'seit' => (int) ($n['letzteWoche'] ?? $jetzt - 7 * 86400)];
                $n['letzteWoche'] = $jetzt;
            }
        }
        unset($n);
        return ['alben' => $alben, 'reisen' => $reisen, 'wochen' => $wochen];
    });

    $db = db_lesen();
    $namen = [];
    foreach ($db['nutzer'] as $n) { $namen[(int) $n['id']] = nutzer_name($n); }
    $seite = trim((string) (mail_lesen()['name'] ?? '')) ?: 'Fotos';
    $basis = basis_url();

    foreach ($auftrag['alben'] as $a) {
        $von = $namen[(int) ($a['nutzer'] ?? 0)] ?? 'Jemand';
        $ort = trim((string) ($a['ort']['name'] ?? ''));
        foreach ($db['nutzer'] as $n) {
            if (!empty($n['geloescht'])) {
                continue;
            }
            // nur, was für dieses Konto wirklich neu ist: nicht eigene, nicht schon geöffnete, nichts von vor der Registrierung
            $ungesehen = ungesehen_fuer($db, $n);
            if (!in_array((int) $a['nr'], $ungesehen, true)) {
                continue;
            }
            $e = einstellungen_von($n);
            $link = $basis . '#/album/' . (int) $a['nr'];
            if ($e['push']) {
                push_an_nutzer($n, [
                    'titel' => "Neues Album von $von",
                    'text'  => $a['titel'] . ($ort !== '' ? " · $ort" : ''),
                    'url'   => './#/album/' . (int) $a['nr'],
                    'tag'   => 'album-' . (int) $a['nr'],
                    'badge' => $e['badge'] ? count($ungesehen) : null,
                ]);
            }
            if ($e['mailNeu'] && mail_eingerichtet()) {
                mail_versuchen($n, 'Neues Album', "Neues Album von $von: {$a['titel']}",
                    "Hallo " . nutzer_name($n) . ",\n\n$von hat ein neues Album veröffentlicht:\n\n"
                    . $a['titel'] . ($ort !== '' ? " ($ort)" : '') . "\n$link\n\n"
                    . "Diese Mail kannst du unter Einstellungen → Benachrichtigungen abbestellen.\n\nViele Grüße\n$seite\n");
            }
        }
    }

    // Routen an meinen Orten
    foreach ($auftrag['reisen'] as $r) {
        $von = $namen[(int) ($r['nutzer'] ?? 0)] ?? 'Jemand';
        foreach ($db['nutzer'] as $n) {
            if (!empty($n['geloescht']) || in_array((int) ($r['nutzer'] ?? 0), eigene_konten($db, $n), true)
                || (int) ($r['sichtbarSeit'] ?? 0) <= neu_ab($n) || !einstellungen_von($n)['routenOrte']) {
                continue;
            }
            $treffer = route_an_orten($db, $r, (int) $n['id']);
            if ($treffer === null) {
                continue;
            }
            $text = "{$r['titel']} führt nach $treffer – dort warst du auch.";
            $gesendet = !empty($n['push']) && push_an_nutzer($n, ['titel' => "Route von $von", 'text' => $text, 'url' => './#/reise/' . (int) $r['nr'], 'tag' => 'reise-' . (int) $r['nr']]);
            if (!$gesendet && mail_eingerichtet()) {
                mail_versuchen($n, 'Route an meinen Orten', "Route von $von: {$r['titel']}",
                    "Hallo " . nutzer_name($n) . ",\n\n$von hat die Route „{$r['titel']}“ veröffentlicht. Sie führt nach $treffer – dort warst du auch.\n\n{$basis}#/reise/" . (int) $r['nr'] . "\n\nViele Grüße\n$seite\n");
            }
        }
    }

    // Wochenzusammenfassung
    foreach ($auftrag['wochen'] as $w) {
        $n = null;
        foreach ($db['nutzer'] as $x) { if ((int) $x['id'] === $w['id']) { $n = $x; } }
        if ($n === null || !mail_eingerichtet()) {
            continue;
        }
        $eigene = eigene_konten($db, $n);
        $seit = max($w['seit'], neu_ab($n));
        $neu = array_filter($db['alben'], fn($a) => ($a['status'] ?? '') === 'online' && !empty($a['fotos'])
            && (int) ($a['sichtbarSeit'] ?? 0) > $seit && !in_array((int) ($a['nutzer'] ?? 0), $eigene, true) && !besitzer_geloescht($db, $a));
        if (!$neu) {
            continue;
        }
        $zeilen = array_map(fn($a) => '– ' . $a['titel'] . ' (' . ($namen[(int) ($a['nutzer'] ?? 0)] ?? '') . ")\n  " . $basis . '#/album/' . (int) $a['nr'], $neu);
        mail_versuchen($n, 'Wochenzusammenfassung', 'Diese Woche: ' . count($neu) . (count($neu) === 1 ? ' neues Album' : ' neue Alben'),
            "Hallo " . nutzer_name($n) . ",\n\ndiese Woche neu:\n\n" . implode("\n", $zeilen)
            . "\n\nDie Zusammenfassung kannst du unter Einstellungen → Benachrichtigungen abbestellen.\n\nViele Grüße\n$seite\n");
    }
}

/** Ortsname eines Stopps, der höchstens ORT_NAEHE_KM von einem öffentlichen Album dieses Kontos liegt */
function route_an_orten(array $db, array $r, int $id): ?string
{
    foreach ($r['stopps'] ?? [] as $st) {
        $o = $st['ort'] ?? null;
        if (!is_array($o) || !isset($o['lat'], $o['lon'])) {
            continue;
        }
        foreach ($db['alben'] as $a) {
            $ao = $a['ort'] ?? null;
            if ((int) ($a['nutzer'] ?? 0) !== $id || !is_array($ao) || !isset($ao['lat'], $ao['lon'])) {
                continue;
            }
            if (entfernung_km((float) $o['lat'], (float) $o['lon'], (float) $ao['lat'], (float) $ao['lon']) <= ORT_NAEHE_KM) {
                return (string) ($o['name'] ?? $ao['name'] ?? 'einen deiner Orte');
            }
        }
    }
    return null;
}

function entfernung_km(float $a1, float $o1, float $a2, float $o2): float
{
    $r = M_PI / 180;
    $d = sin(($a2 - $a1) * $r / 2) ** 2 + cos($a1 * $r) * cos($a2 * $r) * sin(($o2 - $o1) * $r / 2) ** 2;
    return 12742 * asin(min(1, sqrt($d)));
}

/** Mail senden, Fehler nur protokollieren (Hintergrundversand) */
function mail_versuchen(array $konto, string $zweck, string $betreff, string $text): void
{
    try {
        $r = smtp_senden(mail_lesen(), (string) $konto['email'], $betreff, $text);
        protokoll('mail_gesendet', ['zweck' => $zweck, 'an' => (string) $konto['email']] + $r, $konto);
    } catch (Throwable $e) {
        protokoll('mail_fehler', ['zweck' => $zweck, 'an' => (string) $konto['email'], 'grund' => $e->getMessage()], $konto);
        error_log('Benachrichtigung per Mail: ' . $e->getMessage());
    }
}

/* ------------------------------------------------------------------ */
/* Web-Push (RFC 8030/8291/8292) ohne Fremdbibliothek                  */
/* ------------------------------------------------------------------ */

function b64u(string $s): string { return rtrim(strtr(base64_encode($s), '+/', '-_'), '='); }
function b64u_dec(string $s): string { return (string) base64_decode(strtr($s, '-_', '+/') . str_repeat('=', (4 - strlen($s) % 4) % 4)); }

/** Rohen P-256-Punkt (65 Bytes) als öffentlichen PEM-Schlüssel */
function p256_pem(string $punkt): string
{
    $der = hex2bin('3059301306072a8648ce3d020106082a8648ce3d030107034200') . $punkt;
    return "-----BEGIN PUBLIC KEY-----\n" . chunk_split(base64_encode($der), 64, "\n") . "-----END PUBLIC KEY-----\n";
}

function p256_punkt($schluessel): string
{
    $d = openssl_pkey_get_details($schluessel)['ec'];
    return "\x04" . str_pad($d['x'], 32, "\0", STR_PAD_LEFT) . str_pad($d['y'], 32, "\0", STR_PAD_LEFT);
}

function p256_neu()
{
    $k = openssl_pkey_new(['curve_name' => 'prime256v1', 'private_key_type' => OPENSSL_KEYTYPE_EC]);
    if ($k === false) {
        throw new RuntimeException('Schlüssel für Mitteilungen konnten nicht erzeugt werden.');
    }
    return $k;
}

/** VAPID-Schlüssel (einmal erzeugt, bleibt auf dem Server) */
function vapid(): array
{
    $v = is_file(VAPID_DATEI) ? json_decode((string) file_get_contents(VAPID_DATEI), true) : null;
    if (!is_array($v) || empty($v['privat'])) {
        $k = p256_neu();
        openssl_pkey_export($k, $pem);
        $v = ['privat' => $pem, 'oeffentlich' => b64u(p256_punkt($k))];
        speicher_schuetzen();
        atomar_schreiben(VAPID_DATEI, (string) json_encode($v));
        @chmod(VAPID_DATEI, 0600);
    }
    return $v;
}

/** DER-Signatur (ECDSA) in rohe 64 Bytes r||s */
function der_zu_roh(string $der): string
{
    $pos = 2;
    $teile = [];
    for ($i = 0; $i < 2; $i++) {
        $len = ord($der[$pos + 1]);
        $zahl = ltrim(substr($der, $pos + 2, $len), "\0");
        $teile[] = str_pad($zahl, 32, "\0", STR_PAD_LEFT);
        $pos += 2 + $len;
    }
    return $teile[0] . $teile[1];
}

/** Nutzdaten nach RFC 8291 (aes128gcm) verschlüsseln */
function push_verschluesseln(string $nutz, string $uaPunkt, string $authGeheim): string
{
    $as = p256_neu();
    $asPunkt = p256_punkt($as);
    $geteilt = openssl_pkey_derive(openssl_pkey_get_public(p256_pem($uaPunkt)), $as, 32);
    if ($geteilt === false) {
        throw new RuntimeException('Schlüsseltausch fehlgeschlagen.');
    }
    $ikm = hash_hkdf('sha256', $geteilt, 32, "WebPush: info\0" . $uaPunkt . $asPunkt, $authGeheim);
    $salz = random_bytes(16);
    $cek = hash_hkdf('sha256', $ikm, 16, "Content-Encoding: aes128gcm\0", $salz);
    $nonce = hash_hkdf('sha256', $ikm, 12, "Content-Encoding: nonce\0", $salz);
    $tag = '';
    $chiffre = openssl_encrypt($nutz . "\x02", 'aes-128-gcm', $cek, OPENSSL_RAW_DATA, $nonce, $tag);
    return $salz . pack('N', 4096) . chr(65) . $asPunkt . $chiffre . $tag;
}

/** Eine Mitteilung an ein Abo senden; false, wenn das Abo nicht mehr gilt */
function push_senden(array $abo, array $nutz, string $kontakt): bool
{
    $endpunkt = (string) $abo['endpoint'];
    if (!push_ziel_erlaubt($endpunkt)) {
        return false;
    }
    $teile = parse_url($endpunkt);
    $v = vapid();
    $kopf = b64u(json_encode(['typ' => 'JWT', 'alg' => 'ES256']));
    $inhalt = b64u(json_encode(['aud' => 'https://' . $teile['host'], 'exp' => time() + 12 * 3600, 'sub' => 'mailto:' . $kontakt]));
    openssl_sign("$kopf.$inhalt", $sig, openssl_pkey_get_private($v['privat']), OPENSSL_ALGO_SHA256);
    $jwt = "$kopf.$inhalt." . b64u(der_zu_roh($sig));
    $koerper = push_verschluesseln((string) json_encode($nutz, JSON_UNESCAPED_UNICODE), b64u_dec((string) $abo['p256dh']), b64u_dec((string) $abo['auth']));
    $kontext = stream_context_create(['http' => [
        'method' => 'POST', 'ignore_errors' => true, 'timeout' => 10, 'follow_location' => 0, 'max_redirects' => 0,
        'header' => "Content-Type: application/octet-stream\r\nContent-Encoding: aes128gcm\r\nTTL: 86400\r\nUrgency: normal\r\n"
            . "Authorization: vapid t=$jwt, k={$v['oeffentlich']}\r\nContent-Length: " . strlen($koerper) . "\r\n",
        'content' => $koerper,
    ]]);
    @file_get_contents($endpunkt, false, $kontext);
    $status = 0;
    foreach ($http_response_header ?? [] as $z) {
        if (preg_match('#^HTTP/\S+\s+(\d+)#', $z, $m)) { $status = (int) $m[1]; }
    }
    if ($status >= 400) {
        error_log("Web-Push $status an {$teile['host']}");
    }
    return !in_array($status, [404, 410], true);
}

/** Nur die Push-Dienste der Browserhersteller (sonst könnte ein gefälschtes Abo den Server
 *  beliebige Adressen aufrufen lassen, z. B. im internen Netz). */
function push_ziel_erlaubt(string $url): bool
{
    $t = parse_url($url);
    if (!is_array($t) || ($t['scheme'] ?? '') !== 'https' || isset($t['port']) || isset($t['user']) || empty($t['host'])) {
        return false;
    }
    $host = strtolower($t['host']);
    $erlaubt = ['push.apple.com', 'fcm.googleapis.com', 'android.googleapis.com', 'push.services.mozilla.com', 'notify.windows.com', 'push.microsoft.com'];
    foreach ($erlaubt as $d) {
        if ($host === $d || str_ends_with($host, '.' . $d)) {
            return true;
        }
    }
    return false;
}

/** An alle Geräte eines Kontos; abgelaufene Abos entfernen. true, wenn mindestens ein Gerät erreicht wurde */
function push_an_nutzer(array $n, array $nutz): bool
{
    if (empty($n['push'])) {
        return false;
    }
    $kontakt = (string) (mail_lesen()['absender'] ?? '') ?: 'admin@localhost';
    $tot = [];
    $ok = false;
    foreach ($n['push'] as $abo) {
        try {
            if (push_senden($abo, $nutz, $kontakt)) { $ok = true; } else { $tot[] = $abo['endpoint']; }
        } catch (Throwable $e) {
            error_log('Web-Push: ' . $e->getMessage());
        }
    }
    if ($tot) {
        mit_db(function (array &$db) use ($n, $tot) {
            $x = &nutzer_finden($db, (int) $n['id']);
            if ($x !== null) {
                $x['push'] = array_values(array_filter($x['push'] ?? [], fn($a) => !in_array($a['endpoint'], $tot, true)));
            }
        });
    }
    return $ok;
}
