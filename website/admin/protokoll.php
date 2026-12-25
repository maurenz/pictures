<?php
/**
 * Foto-Portfolio · Ereignisprotokoll
 *
 * storage/protokoll/JJJJ-MM.log, je Ereignis eine JSON-Zeile, sofort geschrieben, neueste unten.
 * Nur Änderungen und Ereignisse. Nie enthalten: Passwörter, Schlüssel, Links, IP-Adressen, volle E-Mail-Adressen.
 * Einträge werden nach PROTOKOLL_TAGE Tagen gelöscht.
 */

declare(strict_types=1);

const PROTOKOLL_ORDNER = SPEICHER . '/protokoll';
const PROTOKOLL_TAGE   = 90;
const PROTOKOLL_MAX    = 20 * 1024 * 1024; // Notbremse je Monatsdatei

/** Adresse nur angedeutet: m…@example.org */
function adresse_verdeckt(string $email): string
{
    $at = strrpos($email, '@');
    return $at === false ? '' : mb_substr($email, 0, 1) . '…' . substr($email, $at);
}

/** Kennung eines Einmal-Links: verbindet Anforderung, Mail, Öffnen und Einlösen, ohne den Link zu verraten */
function vorgang(string $schluesselHash): string
{
    return substr(hash('sha256', 'protokoll|' . $schluesselHash), 0, 8);
}

/**
 * Ereignis festhalten. $konto: betroffenes bzw. handelndes Konto (Vorgabe: das angemeldete).
 * Ein Fehler beim Schreiben hält die eigentliche Aktion nie auf.
 */
function protokoll(string $ereignis, array $daten = [], ?array $konto = null): void
{
    try {
        $konto ??= function_exists('ich') ? ich() : null;
        $zone = new DateTimeZone('Europe/Berlin');
        $zeile = ['zeit' => (new DateTimeImmutable('now', $zone))->format('Y-m-d\TH:i:s.vP'), 'ereignis' => $ereignis];
        if ($konto !== null) {
            $zeile['konto'] = (int) $konto['id'];
            $zeile['name'] = nutzer_name($konto);
        }
        foreach ($daten as $k => $v) {
            if ($v === null || $v === '' || $v === []) {
                continue;
            }
            // Adressen in Meldungen (z. B. vom Mailserver) verdecken, Länge begrenzen
            $zeile[$k] = is_string($v) ? mb_substr((string) preg_replace_callback('/[^\s<>"„“:,;()]+@[^\s<>"„“:,;()]+/u', fn($t) => adresse_verdeckt($t[0]), $v), 0, 400) : $v;
        }
        if (!is_dir(PROTOKOLL_ORDNER)) {
            speicher_schuetzen();
            @mkdir(PROTOKOLL_ORDNER, 0700, true);
        }
        $datei = PROTOKOLL_ORDNER . '/' . substr($zeile['zeit'], 0, 7) . '.log';
        $neu = !is_file($datei);
        if (!$neu && filesize($datei) > PROTOKOLL_MAX) {
            return;
        }
        // JSON verhindert, dass Zeilenumbrüche in Eingaben eigene Zeilen vortäuschen
        $json = json_encode($zeile, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE);
        if (@file_put_contents($datei, $json . "\n", FILE_APPEND | LOCK_EX) === false) {
            error_log('Protokoll: Schreiben nicht möglich');
        }
        if ($neu) {
            @chmod($datei, 0600);
        }
        protokoll_aufraeumen();
    } catch (Throwable $e) {
        error_log('Protokoll: ' . $e->getMessage());
    }
}

/** Einmal am Tag: Einträge entfernen, die älter als PROTOKOLL_TAGE sind */
function protokoll_aufraeumen(): void
{
    $marke = PROTOKOLL_ORDNER . '/.geputzt';
    if (!is_dir(PROTOKOLL_ORDNER) || (is_file($marke) && date('Y-m-d', (int) filemtime($marke)) === date('Y-m-d'))) {
        return;
    }
    touch($marke);
    $grenze = time() - PROTOKOLL_TAGE * 86400;
    foreach (glob(PROTOKOLL_ORDNER . '/*.log') ?: [] as $datei) {
        if (basename($datei, '.log') > date('Y-m', $grenze)) {
            continue;
        }
        $fh = fopen($datei, 'r+');
        if (!$fh || !flock($fh, LOCK_EX)) {
            continue;
        }
        $rest = '';
        while (($z = fgets($fh)) !== false) {
            $zeit = strtotime((string) (json_decode($z, true)['zeit'] ?? ''));
            if ($zeit !== false && $zeit >= $grenze) {
                $rest .= $z;
            }
        }
        ftruncate($fh, 0);
        rewind($fh);
        fwrite($fh, $rest);
        fflush($fh);
        flock($fh, LOCK_UN);
        fclose($fh);
        if ($rest === '') {
            @unlink($datei);
        }
    }
}

/** Scheitert die laufende Aktion mit fehler(), wird das unter diesem Ereignis festgehalten */
function protokoll_bei_fehler(string $ereignis, array $daten = [], ?array $konto = null): void
{
    $GLOBALS['PROTOKOLL_FEHLER'] = [$ereignis, $daten, $konto];
}
function protokoll_fehler(string $text): void
{
    $f = $GLOBALS['PROTOKOLL_FEHLER'] ?? null;
    if ($f !== null) {
        $GLOBALS['PROTOKOLL_FEHLER'] = null;
        protokoll($f[0], $f[1] + ['grund' => $text], $f[2]);
    }
}

/** Welche Felder haben sich geändert? Nur die Namen, nicht der Inhalt */
function geaenderte_felder(array $alt, array $neu, array $felder): array
{
    return array_values(array_filter($felder, fn($k) => json_encode($alt[$k] ?? null) !== json_encode($neu[$k] ?? null)));
}

/** Neueste zuerst. $filter: konto (id), vorgang, ereignisse (Liste), vor (Zeitstempel zum Weiterblättern) */
function protokoll_lesen(array $filter, int $anzahl): array
{
    $dateien = glob(PROTOKOLL_ORDNER . '/*.log') ?: [];
    rsort($dateien);
    $aus = [];
    $grenze = time() - PROTOKOLL_TAGE * 86400;
    foreach ($dateien as $datei) {
        foreach (array_reverse(file($datei, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) ?: []) as $z) {
            $e = json_decode($z, true);
            if (!is_array($e) || strtotime((string) ($e['zeit'] ?? '')) < $grenze
                || (!empty($filter['konto']) && (int) ($e['konto'] ?? 0) !== (int) $filter['konto'])
                || (!empty($filter['vorgang']) && ($e['vorgang'] ?? '') !== $filter['vorgang'])
                || (!empty($filter['ereignisse']) && !in_array($e['ereignis'] ?? '', $filter['ereignisse'], true))
                || (!empty($filter['vor']) && strcmp((string) $e['zeit'], (string) $filter['vor']) >= 0)) {
                continue;
            }
            $aus[] = $e;
            if (count($aus) > $anzahl) {
                break 2;
            }
        }
    }
    return $aus;
}

// Abstürze des Servers ebenfalls festhalten
register_shutdown_function(function () {
    $e = error_get_last();
    if ($e !== null && in_array($e['type'], [E_ERROR, E_PARSE, E_CORE_ERROR, E_COMPILE_ERROR], true)) {
        protokoll('serverfehler', ['grund' => strtok($e['message'], "\n"), 'stelle' => basename($e['file']) . ':' . $e['line'], 'aktion' => (string) ($_GET['aktion'] ?? '')]);
    }
});
