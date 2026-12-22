<?php
// Naturelle sayti uchun server qismi. Ma'lumotlar data/ papkasidagi JSON fayllarda saqlanadi.
declare(strict_types=1);
date_default_timezone_set('Asia/Tashkent');
session_name('naturelle');
$https = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https';
session_set_cookie_params(['lifetime' => 60 * 60 * 24 * 30, 'path' => '/', 'httponly' => true, 'samesite' => 'Lax', 'secure' => $https]);
session_start();
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

const DIR = __DIR__ . '/data';
const DB = DIR . '/db.json';
const CFG = DIR . '/config.json';
define('TG', getenv('NATURELLE_TG_URL') ?: 'https://api.telegram.org');

function javob(array $d, int $kod = 200): void { http_response_code($kod); echo json_encode(['naturelle' => 1] + $d, JSON_UNESCAPED_UNICODE); exit; }
function xato(string $m, int $kod = 400): void { javob(['ok' => false, 'xato' => $m], $kod); }
function matn($v, int $max = 300): string { return mb_substr(trim((string)($v ?? '')), 0, $max); }
function son($v): int { return max(0, (int)round((float)$v)); }

if (!is_dir(DIR)) mkdir(DIR, 0755, true);
if (!file_exists(DIR . '/.htaccess')) file_put_contents(DIR . '/.htaccess', "Require all denied\nDeny from all\n");
if (!file_exists(DIR . '/index.html')) file_put_contents(DIR . '/index.html', '');

function oqi(): array {
  if (!file_exists(DB)) {
    $seed = json_decode((string)@file_get_contents(__DIR__ . '/seed.json'), true) ?: [];
    $db = ['mahsulotlar' => $seed['mahsulotlar'] ?? [], 'aksiyalar' => [], 'buyurtmalar' => [], 'kassa' => [], 'xabarlar' => [], 'keyingi' => 1];
    file_put_contents(DB, json_encode($db, JSON_UNESCAPED_UNICODE), LOCK_EX);
    return $db;
  }
  return json_decode((string)file_get_contents(DB), true) ?: [];
}
// O'qish-yozishni bir vaqtda bitta so'rov bajaradi
function ozgartir(callable $f) {
  $h = fopen(DIR . '/.lock', 'c'); flock($h, LOCK_EX);
  $db = oqi(); $natija = $f($db);
  $tmp = DB . '.tmp'; file_put_contents($tmp, json_encode($db, JSON_UNESCAPED_UNICODE)); rename($tmp, DB);
  flock($h, LOCK_UN); fclose($h);
  return $natija;
}
function cfg(): array { return file_exists(CFG) ? (json_decode((string)file_get_contents(CFG), true) ?: []) : []; }
function rol(): ?string { return $_SESSION['rol'] ?? null; }
function kerak(string ...$rollar): void { if (!in_array(rol(), $rollar, true)) xato('Avval tizimga kiring', 401); }
function yangiId(string $p): string { return $p . bin2hex(random_bytes(4)); }

function sozlama(array $db): array { return ($db['sozlama'] ?? []) + ['tel' => '+998 88 453 88 88', 'ish_vaqti' => 'Har kuni 8:00–18:00', 'manzil' => 'Xorazm viloyati, Xonqa']; }
function aloqa(array $db): array { $s = sozlama($db); return ['tel' => $s['tel'], 'ish_vaqti' => $s['ish_vaqti'], 'manzil' => $s['manzil']]; }
// Telegram orqali xabar yuborish. Xato bo'lsa, buyurtma baribir saqlanadi.
function tg(string $token, string $chat, string $matn): bool {
  if ($token === '' || $chat === '') return false;
  $url = TG . '/bot' . $token . '/sendMessage';
  $body = http_build_query(['chat_id' => $chat, 'text' => $matn, 'disable_web_page_preview' => 'true']);
  if (function_exists('curl_init')) {
    $c = curl_init($url); curl_setopt_array($c, [CURLOPT_POST => true, CURLOPT_POSTFIELDS => $body, CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 6, CURLOPT_CONNECTTIMEOUT => 4]);
    $j = curl_exec($c); curl_close($c);
  } else {
    $j = @file_get_contents($url, false, stream_context_create(['http' => ['method' => 'POST', 'header' => "Content-Type: application/x-www-form-urlencoded\r\n", 'content' => $body, 'timeout' => 6]]));
  }
  $d = json_decode((string)$j, true); return !empty($d['ok']);
}
function tgGet(string $token, string $metod): ?array {
  $url = TG . '/bot' . $token . '/' . $metod;
  if (function_exists('curl_init')) { $c = curl_init($url); curl_setopt_array($c, [CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 6]); $j = curl_exec($c); curl_close($c); }
  else $j = @file_get_contents($url, false, stream_context_create(['http' => ['timeout' => 6]]));
  return json_decode((string)$j, true) ?: null;
}
function somF(int $n): string { return number_format($n, 0, '', ' ') . ' so‘m'; }
function tgBuyurtma(array $db, array $b): void {
  $s = sozlama($db); $t = trim((string)($s['tg_token'] ?? '')); if ($t === '') return;
  $joy = !empty($b['lat']) ? "\nXarita: https://yandex.uz/maps/?pt={$b['lng']},{$b['lat']}&z=17" : '';
  $bosh = "Yangi buyurtma №{$b['no']}" . ($b['turi'] === 'ulgurji' ? ' (ulgurji)' : '') . "\n" . ($b['ism'] ?: $b['korxona']) . ", {$b['tel']}" . ($b['izoh'] ? "\nIzoh: {$b['izoh']}" : '');
  $rahbar = $bosh . "\n\n" . implode("\n", array_map(fn($i) => "• {$i['nom']}" . ($i['hajm'] ? " {$i['hajm']}" : '') . " × {$i['son']} = " . somF($i['narx'] * $i['son']), $b['items']))
    . (!empty($b['yetkazish']) ? "\nYetkazib berish: " . somF($b['yetkazish']) : '') . "\nJami: " . somF($b['jami']) . $joy;
  $kuryer = $bosh . "\n\n" . implode("\n", array_map(fn($i) => "• {$i['nom']}" . ($i['hajm'] ? " {$i['hajm']}" : '') . " × {$i['son']}", $b['items'])) . $joy;
  foreach (preg_split('/[\s,]+/', (string)($s['tg_rahbar'] ?? ''), -1, PREG_SPLIT_NO_EMPTY) as $c) tg($t, $c, $rahbar);
  foreach (preg_split('/[\s,]+/', (string)($s['tg_kuryer'] ?? ''), -1, PREG_SPLIT_NO_EMPTY) as $c) tg($t, $c, $kuryer);
}
function yetkazish(array $db): array { $s = $db['sozlama'] ?? []; return ['turi' => ($s['yetkazish_turi'] ?? '') === 'foiz' ? 'foiz' : 'summa', 'qiymat' => (float)($s['yetkazish_qiymat'] ?? 0)]; }
function yetHaqi(array $y, int $m): int { if (!$m) return 0; return $y['turi'] === 'foiz' ? (int)(round($m * $y['qiymat'] / 100 / 100) * 100) : (int)round($y['qiymat']); }
// Hozir amaldagi aksiyalar va mahsulotlarning amaldagi narxi
function amaldagi(array $db): array {
  $bugun = date('Y-m-d'); $ak = [];
  foreach ($db['aksiyalar'] as $a) {
    if (empty($a['faol'])) continue;
    if (!empty($a['boshlanish']) && $a['boshlanish'] > $bugun) continue;
    if (!empty($a['tugash']) && $a['tugash'] < $bugun) continue;
    $ak[] = $a;
  }
  $m = [];
  foreach ($db['mahsulotlar'] as $p) { if (!empty($p['bor'])) $m[$p['id']] = $p; }
  foreach ($ak as $a) if ($a['turi'] === 'chegirma' && isset($m[$a['ichida'][0] ?? ''])) {
    $id = $a['ichida'][0]; if ($a['narx'] < $m[$id]['narx']) { $m[$id]['eski'] = $m[$id]['narx']; $m[$id]['narx'] = $a['narx']; }
  }
  $ak = array_values(array_filter($ak, fn($a) => count(array_filter($a['ichida'], fn($i) => isset($m[$i]))) === count($a['ichida'])));
  foreach ($ak as &$a) if ($a['turi'] === 'chegirma') $a['eski'] = $m[$a['ichida'][0]]['eski'] ?? $a['eski'];
  return [array_values($m), $ak];
}

$a = $_GET['a'] ?? '';
$kirish = [];
if ($_SERVER['REQUEST_METHOD'] === 'POST' && $a !== 'rasm') {
  if (stripos($_SERVER['CONTENT_TYPE'] ?? '', 'application/json') === false) xato('Noto‘g‘ri so‘rov');
  $kirish = json_decode((string)file_get_contents('php://input'), true) ?: [];
}

switch ($a) {
case 'katalog':
  $db = oqi(); [$m, $ak] = amaldagi($db);
  javob(['ok' => true, 'mahsulotlar' => $m, 'aksiyalar' => $ak, 'yetkazish' => yetkazish($db), 'aloqa' => aloqa($db)]);

case 'buyurtma':
  $turi = ($kirish['turi'] ?? '') === 'ulgurji' ? 'ulgurji' : 'chakana';
  $ism = matn($kirish['ism'] ?? '', 80); $tel = matn($kirish['tel'] ?? '', 30);
  if (strlen(preg_replace('/\D/', '', $tel)) < 9) xato('Telefon raqamini to‘liq yozing');
  if ($turi === 'chakana' && $ism === '') xato('Ismingizni yozing');
  $lat = isset($kirish['lat']) ? (float)$kirish['lat'] : null; $lng = isset($kirish['lng']) ? (float)$kirish['lng'] : null;
  if ($lat !== null && (abs($lat) > 90 || abs($lng) > 180 || ($lat == 0 && $lng == 0))) { $lat = $lng = null; }
  if ($turi === 'chakana' && $lat === null) xato('Yetkazish manzilini xaritada belgilang');
  $no = ozgartir(function (array &$db) use ($kirish, $turi, $ism, $tel, $lat, $lng) {
    [$m, $ak] = amaldagi($db);
    $mm = array_column($m, null, 'id'); $aa = array_column(array_filter($ak, fn($x) => $x['turi'] === 'toplam'), null, 'id');
    $qator = []; $jami = 0;
    foreach ((array)($kirish['items'] ?? []) as $id => $n) {
      $n = min(son($n), 10000); if (!$n) continue;
      if (isset($mm[$id])) { $p = $mm[$id]; $narx = $turi === 'ulgurji' ? (int)($p['opt'] ?? 0 ?: $p['narx']) : (int)$p['narx']; $q = ['id' => $id, 'nom' => $p['nom'], 'hajm' => $p['hajm'] ?? '', 'narx' => $narx, 'son' => $n]; }
      elseif (isset($aa[$id]) && $turi === 'chakana') { $x = $aa[$id]; $q = ['id' => $id, 'nom' => $x['nom'], 'hajm' => 'To‘plam: ' . implode(', ', array_map(fn($i) => $mm[$i]['nom'] . (($mm[$i]['hajm'] ?? '') ? ' ' . $mm[$i]['hajm'] : ''), $x['ichida'])), 'narx' => (int)$x['narx'], 'son' => $n, 'toplam' => $x['ichida']]; }
      else continue;
      $qator[] = $q; $jami += $q['narx'] * $n;
    }
    if (!$qator) return null;
    $yet = $turi === 'chakana' ? yetHaqi(yetkazish($db), $jami) : 0;
    $no = (int)($db['keyingi'] ?? 1); $db['keyingi'] = $no + 1;
    $db['buyurtmalar'][] = $b = ['id' => yangiId('b'), 'no' => $no, 'vaqt' => date('c'), 'turi' => $turi, 'ism' => $ism, 'tel' => $tel,
      'manzil' => matn($kirish['manzil'] ?? ''), 'izoh' => matn($kirish['izoh'] ?? '', 500), 'korxona' => matn($kirish['korxona'] ?? '', 120),
      'davr' => matn($kirish['davr'] ?? '', 60), 'lat' => $lat, 'lng' => $lng, 'items' => $qator, 'mahsulot_summa' => $jami, 'yetkazish' => $yet, 'jami' => $jami + $yet, 'holat' => 'yangi'];
    return $b;
  });
  if (!$no) xato('Savat bo‘sh yoki mahsulot sotuvda yo‘q');
  // Javobni darhol qaytarib, Telegram xabarini keyin yuboramiz
  $b = $no; echo json_encode(['naturelle' => 1, 'ok' => true, 'no' => $b['no']], JSON_UNESCAPED_UNICODE);
  if (function_exists('fastcgi_finish_request')) fastcgi_finish_request(); else { @ob_flush(); @flush(); }
  tgBuyurtma(oqi(), $b); exit;

case 'xabar':
  $t = matn($kirish['matn'] ?? '', 1500); if ($t === '') xato('Xabar matnini yozing');
  ozgartir(function (array &$db) use ($kirish, $t) {
    $db['xabarlar'][] = ['id' => yangiId('x'), 'vaqt' => date('c'), 'ism' => matn($kirish['ism'] ?? '', 80), 'mavzu' => matn($kirish['mavzu'] ?? '', 40), 'matn' => $t];
    $db['xabarlar'] = array_slice($db['xabarlar'], -300);
  });
  echo json_encode(['naturelle' => 1, 'ok' => true]);
  if (function_exists('fastcgi_finish_request')) fastcgi_finish_request(); else { @ob_flush(); @flush(); }
  $s = sozlama(oqi()); $tk = trim((string)($s['tg_token'] ?? ''));
  foreach (preg_split('/[\s,]+/', (string)($s['tg_rahbar'] ?? ''), -1, PREG_SPLIT_NO_EMPTY) as $c) tg($tk, $c, "Saytdan yangi xabar (" . matn($kirish['mavzu'] ?? '', 40) . ")\n" . matn($kirish['ism'] ?? '', 80) . "\n\n" . $t);
  exit;

case 'holat':
  javob(['ok' => true, 'rol' => rol(), 'sozlangan' => !empty(cfg()['admin'])]);

case 'sozla':
  if (!empty(cfg()['admin'])) xato('Parollar allaqachon o‘rnatilgan');
  $ap = (string)($kirish['admin'] ?? ''); $kp = (string)($kirish['kuryer'] ?? '');
  if (mb_strlen($ap) < 6 || mb_strlen($kp) < 6) xato('Parollar kamida 6 belgi bo‘lsin');
  if ($ap === $kp) xato('Rahbar va yetkazib beruvchi paroli har xil bo‘lsin');
  file_put_contents(CFG, json_encode(['admin' => password_hash($ap, PASSWORD_DEFAULT), 'kuryer' => password_hash($kp, PASSWORD_DEFAULT)]), LOCK_EX);
  session_regenerate_id(true); $_SESSION['rol'] = 'admin';
  javob(['ok' => true, 'rol' => 'admin']);

case 'kirish':
  $ip = substr(hash('sha256', $_SERVER['REMOTE_ADDR'] ?? ''), 0, 16); $uf = DIR . '/urinish.json';
  $ur = json_decode((string)@file_get_contents($uf), true) ?: []; $hozir = time();
  $ur = array_filter($ur, fn($x) => $x['t'] > $hozir - 900);
  if (count(array_filter($ur, fn($x) => $x['ip'] === $ip)) >= 8) xato('Juda ko‘p noto‘g‘ri urinish. 15 daqiqadan keyin qayta urinib ko‘ring.', 429);
  $c = cfg(); $p = (string)($kirish['parol'] ?? ''); $r = null;
  if (!empty($c['admin']) && password_verify($p, $c['admin'])) $r = 'admin';
  elseif (!empty($c['kuryer']) && password_verify($p, $c['kuryer'])) $r = 'kuryer';
  if (!$r) { $ur[] = ['ip' => $ip, 't' => $hozir]; file_put_contents($uf, json_encode(array_values($ur)), LOCK_EX); sleep(1); xato('Parol noto‘g‘ri', 403); }
  session_regenerate_id(true); $_SESSION['rol'] = $r;
  javob(['ok' => true, 'rol' => $r]);

case 'chiqish':
  $_SESSION = []; session_destroy(); javob(['ok' => true]);

case 'kuryer':
  kerak('kuryer', 'admin');
  $db = oqi(); $l = [];
  foreach (array_reverse($db['buyurtmalar']) as $b) {
    if ($b['holat'] === 'bekor') continue;
    $l[] = ['id' => $b['id'], 'no' => $b['no'], 'vaqt' => $b['vaqt'], 'turi' => $b['turi'], 'ism' => $b['ism'], 'tel' => $b['tel'], 'manzil' => $b['manzil'],
      'izoh' => $b['izoh'], 'korxona' => $b['korxona'] ?? '', 'holat' => $b['holat'], 'lat' => $b['lat'] ?? null, 'lng' => $b['lng'] ?? null,
      'items' => array_map(fn($i) => ['nom' => $i['nom'], 'hajm' => $i['hajm'], 'son' => $i['son']], $b['items'])];
    if (count($l) >= 300) break;
  }
  javob(['ok' => true, 'buyurtmalar' => $l]);

case 'admin':
  kerak('admin'); $db = oqi(); unset($db['keyingi']); $db['yetkazish'] = yetkazish($db); $db['sozlama'] = sozlama($db);
  javob(['ok' => true] + $db);

case 'buyurtma_holat':
  kerak('admin', 'kuryer');
  $h = (string)($kirish['holat'] ?? ''); $ruxsat = rol() === 'admin' ? ['yangi', 'qabul', 'yolda', 'yetkazildi', 'bekor'] : ['qabul', 'yolda', 'yetkazildi'];
  if (!in_array($h, $ruxsat, true)) xato('Bu holatga o‘tkazib bo‘lmaydi', 403);
  $ok = ozgartir(function (array &$db) use ($kirish, $h) {
    foreach ($db['buyurtmalar'] as &$b) if ($b['id'] === ($kirish['id'] ?? '')) {
      if (rol() !== 'admin' && $b['holat'] === 'bekor') return false;
      $b['holat'] = $h; $b[$h . '_vaqt'] = date('c'); return true;
    }
    return false;
  });
  $ok ? javob(['ok' => true]) : xato('Buyurtma topilmadi', 404);

case 'mahsulot':
  kerak('admin'); $p = $kirish;
  $nom = matn($p['nom'] ?? '', 80); $narx = son($p['narx'] ?? 0);
  if ($nom === '' || !$narx) xato('Nomi va narxini yozing');
  $id = ozgartir(function (array &$db) use ($p, $nom, $narx) {
    $yangi = ['nom' => $nom, 'hajm' => matn($p['hajm'] ?? '', 30), 'narx' => $narx, 'opt' => son($p['opt'] ?? 0) ?: null, 'tur' => matn($p['tur'] ?? '', 40) ?: 'Boshqa',
      'izoh' => matn($p['izoh'] ?? '', 160), 'bor' => !empty($p['bor'])];
    if (!empty($p['img'])) $yangi['img'] = matn($p['img'], 200);
    foreach ($db['mahsulotlar'] as &$x) if ($x['id'] === ($p['id'] ?? '')) { $x = array_merge($x, $yangi); return $x['id']; }
    $yangi['id'] = yangiId('m'); $yangi['mos'] = []; $db['mahsulotlar'][] = $yangi; return $yangi['id'];
  });
  javob(['ok' => true, 'id' => $id]);

case 'mahsulot_ochir':
  kerak('admin');
  ozgartir(function (array &$db) use ($kirish) {
    $db['mahsulotlar'] = array_values(array_filter($db['mahsulotlar'], fn($x) => $x['id'] !== ($kirish['id'] ?? '')));
    $db['aksiyalar'] = array_values(array_filter($db['aksiyalar'], fn($x) => !in_array($kirish['id'] ?? '', $x['ichida'], true)));
  });
  javob(['ok' => true]);

case 'rasm':
  kerak('admin');
  $f = $_FILES['rasm'] ?? null;
  if (!$f || $f['error'] !== UPLOAD_ERR_OK) xato('Rasm yuklanmadi');
  if ($f['size'] > 3 * 1024 * 1024) xato('Rasm 3 MB dan katta bo‘lmasin');
  $tur = @getimagesize($f['tmp_name']); $ext = [IMAGETYPE_JPEG => 'jpg', IMAGETYPE_PNG => 'png', IMAGETYPE_WEBP => 'webp'][$tur[2] ?? 0] ?? null;
  if (!$ext) xato('Faqat JPG, PNG yoki WEBP rasm');
  $nom = 'img/u-' . bin2hex(random_bytes(6)) . '.' . $ext;
  if (!move_uploaded_file($f['tmp_name'], __DIR__ . '/' . $nom)) xato('Rasmni saqlab bo‘lmadi', 500);
  javob(['ok' => true, 'img' => $nom]);

case 'aksiya':
  kerak('admin'); $x = $kirish;
  $ichida = array_values(array_filter(array_map('strval', (array)($x['ichida'] ?? []))));
  $turi = ($x['turi'] ?? '') === 'chegirma' ? 'chegirma' : 'toplam'; $narx = son($x['narx'] ?? 0);
  if (!$ichida || !$narx || ($turi === 'chegirma' && count($ichida) !== 1)) xato('Mahsulot va narxni tanlang');
  ozgartir(function (array &$db) use ($x, $ichida, $turi, $narx) {
    $mm = array_column($db['mahsulotlar'], null, 'id');
    $eski = array_sum(array_map(fn($i) => (int)($mm[$i]['narx'] ?? 0), $ichida));
    $y = ['turi' => $turi, 'nom' => matn($x['nom'] ?? '', 80) ?: ($turi === 'chegirma' ? ($mm[$ichida[0]]['nom'] ?? 'Chegirma') : 'To‘plam'),
      'izoh' => matn($x['izoh'] ?? '', 160), 'ichida' => $ichida, 'narx' => $narx, 'eski' => $eski,
      'boshlanish' => preg_match('/^\d{4}-\d\d-\d\d$/', $x['boshlanish'] ?? '') ? $x['boshlanish'] : '',
      'tugash' => preg_match('/^\d{4}-\d\d-\d\d$/', $x['tugash'] ?? '') ? $x['tugash'] : '', 'faol' => !empty($x['faol'])];
    foreach ($db['aksiyalar'] as &$a) if ($a['id'] === ($x['id'] ?? '')) { $a = array_merge($a, $y); return; }
    $y['id'] = yangiId('a'); $db['aksiyalar'][] = $y;
  });
  javob(['ok' => true]);

case 'aksiya_ochir':
  kerak('admin');
  ozgartir(function (array &$db) use ($kirish) { $db['aksiyalar'] = array_values(array_filter($db['aksiyalar'], fn($x) => $x['id'] !== ($kirish['id'] ?? ''))); });
  javob(['ok' => true]);

case 'kassa':
  kerak('admin'); $s = son($kirish['summa'] ?? 0); if (!$s) xato('Summani yozing');
  ozgartir(function (array &$db) use ($kirish, $s) {
    $db['kassa'][] = ['id' => yangiId('k'), 'turi' => ($kirish['turi'] ?? '') === 'kirim' ? 'kirim' : 'chiqim', 'summa' => $s,
      'izoh' => matn($kirish['izoh'] ?? '', 160), 'sana' => preg_match('/^\d{4}-\d\d-\d\d$/', $kirish['sana'] ?? '') ? $kirish['sana'] : date('Y-m-d')];
  });
  javob(['ok' => true]);

case 'kassa_ochir':
  kerak('admin');
  ozgartir(function (array &$db) use ($kirish) { $db['kassa'] = array_values(array_filter($db['kassa'], fn($x) => $x['id'] !== ($kirish['id'] ?? ''))); });
  javob(['ok' => true]);

case 'xabar_ochir':
  kerak('admin');
  ozgartir(function (array &$db) use ($kirish) { $db['xabarlar'] = array_values(array_filter($db['xabarlar'], fn($x) => $x['id'] !== ($kirish['id'] ?? ''))); });
  javob(['ok' => true]);

case 'sozlama':
  kerak('admin'); $k = $kirish; $y = [];
  if (array_key_exists('yetkazish_turi', $k)) { $y['yetkazish_turi'] = $k['yetkazish_turi'] === 'foiz' ? 'foiz' : 'summa'; $y['yetkazish_qiymat'] = max(0, (float)($k['yetkazish_qiymat'] ?? 0));
    if ($y['yetkazish_turi'] === 'foiz' && $y['yetkazish_qiymat'] > 100) xato('Foiz 100 dan oshmasin'); }
  foreach (['tel' => 30, 'ish_vaqti' => 60, 'manzil' => 120] as $kalit => $max) if (array_key_exists($kalit, $k)) { $y[$kalit] = matn($k[$kalit], $max); if ($y[$kalit] === '') xato('Bo‘sh qoldirib bo‘lmaydi'); }
  if (array_key_exists('tg_token', $k)) { $y['tg_token'] = trim(matn($k['tg_token'], 80)); if ($y['tg_token'] !== '' && !preg_match('/^\d+:[\w-]{30,}$/', $y['tg_token'])) xato('Bot tokeni noto‘g‘ri ko‘rinishda'); }
  foreach (['tg_rahbar', 'tg_kuryer'] as $kalit) if (array_key_exists($kalit, $k)) $y[$kalit] = preg_replace('/[^\d,\- ]/', '', matn($k[$kalit], 120));
  ozgartir(function (array &$db) use ($y) { $db['sozlama'] = array_merge($db['sozlama'] ?? [], $y); });
  javob(['ok' => true]);

case 'tg_chatlar':
  kerak('admin'); $t = trim((string)($kirish['tg_token'] ?? '')) ?: trim((string)(sozlama(oqi())['tg_token'] ?? ''));
  if ($t === '') xato('Avval bot tokenini yozing');
  $u = tgGet($t, 'getUpdates?limit=50');
  if (!$u) xato('Telegram bilan bog‘lanib bo‘lmadi. Hosting tashqi ulanishga ruxsat bermayotgan bo‘lishi mumkin.');
  if (empty($u['ok'])) xato('Token noto‘g‘ri yoki bot o‘chirilgan');
  $ch = [];
  foreach ($u['result'] as $x) { $m = $x['message'] ?? $x['my_chat_member'] ?? null; $c = $m['chat'] ?? null; if (!$c) continue;
    $ch[(string)$c['id']] = ['id' => (string)$c['id'], 'nom' => trim(($c['first_name'] ?? '') . ' ' . ($c['last_name'] ?? '')) ?: ($c['title'] ?? ''), 'user' => $c['username'] ?? '']; }
  javob(['ok' => true, 'chatlar' => array_values($ch)]);

case 'tg_sinov':
  kerak('admin'); $s = sozlama(oqi()); $t = trim((string)($s['tg_token'] ?? '')); $n = 0;
  if ($t === '') xato('Avval bot tokenini saqlang');
  foreach (['tg_rahbar' => 'rahbarga', 'tg_kuryer' => 'yetkazib beruvchiga'] as $kalit => $kim)
    foreach (preg_split('/[\s,]+/', (string)($s[$kalit] ?? ''), -1, PREG_SPLIT_NO_EMPTY) as $c) $n += tg($t, $c, "Naturelle: sinov xabari ($kim). Yangi buyurtmalar shu yerga keladi.") ? 1 : 0;
  if (!$n) xato('Xabar yuborilmadi. Chat ID va tokenni tekshiring, botga avval /start yozilgan bo‘lsin.');
  javob(['ok' => true, 'soni' => $n]);

case 'parol':
  kerak('admin'); $c = cfg(); $kim = ($kirish['kim'] ?? '') === 'kuryer' ? 'kuryer' : 'admin'; $p = (string)($kirish['parol'] ?? '');
  if (mb_strlen($p) < 6) xato('Parol kamida 6 belgi bo‘lsin');
  $boshqa = $kim === 'admin' ? 'kuryer' : 'admin';
  if (!empty($c[$boshqa]) && password_verify($p, $c[$boshqa])) xato('Ikkala parol har xil bo‘lsin');
  $c[$kim] = password_hash($p, PASSWORD_DEFAULT); file_put_contents(CFG, json_encode($c), LOCK_EX);
  javob(['ok' => true]);

default:
  xato('Noma’lum amal', 404);
}
