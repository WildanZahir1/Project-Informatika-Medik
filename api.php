<?php
date_default_timezone_set('Asia/Jakarta');   // PERBAIKAN 8
session_set_cookie_params(['httponly' => true, 'samesite' => 'Strict']);
session_start();
header('Content-Type: application/json');

function keluar($data, $kode = 200) { http_response_code($kode); echo json_encode($data); exit; }
function gagal($pesan, $kode = 400) { keluar(['error' => $pesan], $kode); }

try {
  // Pengaturan bawaan XAMPP: user root tanpa password
  $pdo = new PDO('mysql:host=localhost;dbname=kms_digital;charset=utf8mb4', 'root', '',
    [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC]);

  function q($sql, $p = []) { global $pdo; $s = $pdo->prepare($sql); $s->execute($p); return $s; }

  $aksi = $_GET['aksi'] ?? '';
  $in = json_decode(file_get_contents('php://input'), true) ?: [];
  $v = fn($k) => trim((string)($in[$k] ?? ''));
  $angka = fn($k) => $v($k) === '' ? null : str_replace(',', '.', $v($k));   // PERBAIKAN 4: kosong = NULL, koma = titik
  $label = ['kader' => 'Kader Posyandu', 'bidan' => 'Bidan/Petugas Kesehatan', 'admin' => 'Administrator', 'orang_tua' => 'Orang tua/Wali'];

  if ($aksi === 'login') {
    $a = q('SELECT * FROM pengguna WHERE username = ?', [strtolower($v('user'))])->fetch();
    if (!$a || !password_verify((string)($in['pw'] ?? ''), $a['password'])) gagal('Username atau password salah', 401);
    session_regenerate_id(true);
    $_SESSION['me'] = ['id' => (int)$a['id_pengguna'], 'user' => $a['username'], 'nama' => $a['nama'], 'role' => $a['peran'], 'label' => $label[$a['peran']]];
    keluar($_SESSION['me']);
  }
  if ($aksi === 'logout') { session_destroy(); keluar(['ok' => true]); }

  $me = $_SESSION['me'] ?? null;
  if (!$me) gagal('Silakan login ulang', 401);
  if (!q('SELECT 1 FROM pengguna WHERE id_pengguna = ?', [$me['id']])->fetch()) gagal('Akun tidak aktif', 401);
  function boleh(...$roles) { global $me; if (!in_array($me['role'], $roles)) gagal('Tidak punya hak akses', 403); }

  function umur_bln($lahir, $tgl) { $a = new DateTime($lahir); $t = new DateTime($tgl);
    return max(0, ($t->format('Y') - $a->format('Y')) * 12 + $t->format('n') - $a->format('n') - ($t->format('j') < $a->format('j') ? 1 : 0)); }
  function cek_ukur($b, $tgl, $bb, $tb, $lk) {
    if (!$b || $tgl < $b['tgl_lahir'] || $tgl > date('Y-m-d')) gagal('Balita atau tanggal tidak valid (tanggal tidak boleh di masa depan)');   // PERBAIKAN 8
    $umur = umur_bln($b['tgl_lahir'], $tgl); [$lo, $hi] = $umur < 24 ? [45, 110] : [65, 120];
    if ($umur > 60 || $bb < 1 || $bb > 25 || $tb < $lo || $tb > $hi || ($lk !== null && ($lk < 30 || $lk > 60))) gagal('Data pengukuran tidak valid (umur ' . $umur . ' bulan, rentang panjang/tinggi ' . $lo . '-' . $hi . ' cm)');
    return $umur;
  }
  // Hitung ulang z-score, status, dan baris standar yang dipakai untuk satu pengukuran
  function simpan_hasil($idUkur) {
    global $pdo;
    $b = q('SELECT b.jenis_kelamin, b.tgl_lahir, u.tgl_ukur, u.bb, u.tb FROM pengukuran u JOIN balita b ON b.nik = u.nik WHERE u.id_ukur = ?', [$idUkur])->fetch();
    $umur = umur_bln($b['tgl_lahir'], $b['tgl_ukur']); $bb = (float)$b['bb']; $tb = (float)$b['tb'];
    q('DELETE FROM hasil_analisis WHERE id_ukur = ?', [$idUkur]);
    $dipakai = []; $z = []; $st = [];
      $imt = $bb / pow($tb / 100, 2);
      foreach (['bbu' => ['bbu', $umur, $bb], 'tbu' => ['tbu', $umur, $tb], 'bbtb' => [$umur < 24 ? 'bbpb' : 'bbtb', $tb, $bb], 'imtu' => ['imtu', $umur, $imt]] as $nama => [$indeks, $x, $nilai]) {
        $sql = 'SELECT * FROM standar_antropometri WHERE indeks = ? AND jenis_kelamin = ? AND acuan ';
        $p = [$indeks, $b['jenis_kelamin'], $x];
        $r1 = q($sql . '<= ? ORDER BY acuan DESC LIMIT 1', $p)->fetch();
        $r2 = q($sql . '>= ? ORDER BY acuan LIMIT 1', $p)->fetch();
        $r1 = $r1 ?: $r2; $r2 = $r2 ?: $r1;
        $dipakai[$r1['id_standar']] = $dipakai[$r2['id_standar']] = true;
        $f = $r2['acuan'] == $r1['acuan'] ? 0 : ($x - $r1['acuan']) / ($r2['acuan'] - $r1['acuan']);
        $s = array_map(fn($k) => $r1[$k] + ($r2[$k] - $r1[$k]) * $f, ['sd_min3','sd_min2','sd_min1','median','sd_plus1','sd_plus2','sd_plus3']);
        $k = 0; while ($k < 5 && $nilai > $s[$k + 1]) $k++;
        $z[$nama] = $n = $k - 3 + ($nilai - $s[$k]) / ($s[$k + 1] - $s[$k]);
        if ($nama === 'bbu') $st[$nama] = $n < -3 ? 'Berat badan sangat kurang' : ($n < -2 ? 'Berat badan kurang' : ($n <= 1 ? 'Berat badan normal' : 'Risiko berat badan lebih'));
        elseif ($nama === 'tbu') $st[$nama] = $n < -3 ? 'Sangat pendek' : ($n < -2 ? 'Pendek' : ($n <= 3 ? 'Normal' : 'Tinggi'));
        else $st[$nama] = $n < -3 ? 'Gizi buruk' : ($n < -2 ? 'Gizi kurang' : ($n <= 1 ? 'Gizi baik (normal)' : ($n <= 2 ? 'Berisiko gizi lebih' : ($n <= 3 ? 'Gizi lebih' : 'Obesitas'))));
      }
      $perlu = array_diff($st, ['Berat badan normal', 'Normal', 'Gizi baik (normal)']) ? 1 : 0;
      q('INSERT INTO hasil_analisis (id_ukur,umur_bulan,z_bbu,z_tbu,z_bbtb,z_imtu,status_gizi,perlu_ditinjau) VALUES (?,?,?,?,?,?,?,?)',
        array_merge([$idUkur, $umur], array_map(fn($n) => round($n, 3), array_values($z)), [$st['bbtb'], $perlu]));
      $idHasil = $pdo->lastInsertId();
      foreach (array_keys($dipakai) as $id) q('INSERT INTO hasil_standar VALUES (?,?)', [$idHasil, $id]);
  }

  switch ($aksi) {
    case 'data':
      $ortu = $me['role'] === 'orang_tua';
      $p = $ortu ? [$me['id']] : [];
      $f = $ortu ? ' WHERE b.id_pengguna = ?' : '';
      $balita = q('SELECT b.nik reg, b.nama, b.jenis_kelamin jk, b.tgl_lahir lahir, COALESCE(b.nama_ortu, "") ortu, COALESCE(b.kontak, "") kontak,
        b.alamat, b.bb_lahir bbl, b.pb_lahir pbl FROM balita b' . $f, $p)->fetchAll();
      $ukur = q('SELECT u.id_ukur id, u.nik reg, u.tgl_ukur tgl, u.bb, u.tb, u.lingkar_kepala lk, COALESCE(a.nama, "-") petugas,
        COALESCE(u.tindak_lanjut, "") tindak FROM pengukuran u JOIN balita b ON b.nik = u.nik
        LEFT JOIN pengguna a ON a.id_pengguna = u.id_pengguna' . $f . ' ORDER BY u.id_ukur', $p)->fetchAll();
      foreach ($ukur as &$u) {
        $u['id'] = (int)$u['id']; $u['bb'] = (float)$u['bb']; $u['tb'] = (float)$u['tb'];
        $u['lk'] = $u['lk'] === null ? null : (float)$u['lk'];
      }
      unset($u);
      $akun = $me['role'] === 'admin' ? q("SELECT username user, nama, peran role FROM pengguna WHERE peran <> 'orang_tua'")->fetchAll() : [];
      foreach ($akun as &$a) $a['label'] = $label[$a['role']];
      unset($a);
      keluar(['balita' => $balita, 'ukur' => $ukur, 'akun' => $akun]);

    case 'tambah_balita':
      boleh('kader', 'admin');
      if (!preg_match('/^\d{16}$/', $v('reg'))) gagal('NIK harus 16 digit');
      if (!$v('nama') || !$v('lahir') || $v('lahir') > date('Y-m-d')) gagal('Nama atau tanggal lahir tidak valid');
      $pdo->beginTransaction();
      // Anak kedua dst: nama dan kontak orang tua sama, pakai akun yang sudah ada
      $o = ($v('ortu') && $v('kontak')) ? q('SELECT id_pengguna FROM balita WHERE nama_ortu = ? AND kontak = ? AND id_pengguna IS NOT NULL LIMIT 1', [$v('ortu'), $v('kontak')])->fetchColumn() : false;
      if (!$o) {
        q("INSERT INTO pengguna (username,password,nama,peran) VALUES (?,?,?,'orang_tua')",
          [$v('reg'), password_hash(date('dmY', strtotime($v('lahir'))), PASSWORD_DEFAULT), $v('ortu') ?: 'Orang tua ' . $v('nama')]);
        $o = $pdo->lastInsertId();
      }
      q('INSERT INTO balita (nik,id_pengguna,nama,jenis_kelamin,tgl_lahir,nama_ortu,kontak,alamat,bb_lahir,pb_lahir) VALUES (?,?,?,?,?,?,?,?,?,?)',
        [$v('reg'), $o, $v('nama'), $v('jk'), $v('lahir'), $v('ortu'), $v('kontak'), $v('alamat'), $angka('bbl'), $angka('pbl')]);
      $pdo->commit();
      keluar(['username' => q('SELECT username FROM pengguna WHERE id_pengguna = ?', [$o])->fetchColumn()]);   // PERBAIKAN 7
    case 'hapus_balita':
      boleh('kader', 'admin'); q('DELETE FROM balita WHERE nik = ?', [$v('reg')]);
      q("DELETE FROM pengguna WHERE peran = 'orang_tua' AND id_pengguna NOT IN (SELECT id_pengguna FROM balita WHERE id_pengguna IS NOT NULL)");
      break;
    case 'ubah_balita':
      boleh('admin');
      $b = q('SELECT * FROM balita WHERE nik = ?', [$v('reg')])->fetch();
      if (!$b) gagal('Balita tidak ditemukan', 404);
      if (!$v('nama') || !in_array($v('jk'), ['L', 'P']) || !$v('lahir') || $v('lahir') > date('Y-m-d')) gagal('Nama, jenis kelamin, atau tanggal lahir tidak valid');
      $pdo->beginTransaction();
      q('UPDATE balita SET nama = ?, jenis_kelamin = ?, tgl_lahir = ?, alamat = ?, bb_lahir = ?, pb_lahir = ? WHERE nik = ?',
        [$v('nama'), $v('jk'), $v('lahir'), $v('alamat'), $angka('bbl'), $angka('pbl'), $b['nik']]);
      q('UPDATE balita SET nama_ortu = ?, kontak = ? WHERE nik = ? OR id_pengguna = ?', [$v('ortu'), $v('kontak'), $b['nik'], $b['id_pengguna']]);
      if ($b['id_pengguna']) q("UPDATE pengguna SET nama = ? WHERE id_pengguna = ? AND peran = 'orang_tua'", [$v('ortu') ?: 'Orang tua ' . $v('nama'), $b['id_pengguna']]);
      // Jenis kelamin atau tanggal lahir bisa berubah, jadi semua pengukuran anak ini dihitung ulang
      $b2 = q('SELECT * FROM balita WHERE nik = ?', [$b['nik']])->fetch();
      foreach (q('SELECT * FROM pengukuran WHERE nik = ?', [$b['nik']])->fetchAll() as $u) {
        cek_ukur($b2, $u['tgl_ukur'], (float)$u['bb'], (float)$u['tb'], $u['lingkar_kepala'] === null ? null : (float)$u['lingkar_kepala']);
        simpan_hasil($u['id_ukur']);
      }
      $pdo->commit();
      break;
    case 'tambah_ukur':
      boleh('kader', 'admin');
      $bb = round((float)$v('bb'), 2); $tb = round((float)$v('tb'), 1); $lk = $v('lk') === '' ? null : (float)$v('lk');
      $b = q('SELECT * FROM balita WHERE nik = ?', [$v('reg')])->fetch();
      cek_ukur($b, $v('tgl'), $bb, $tb, $lk);
      if (q('SELECT 1 FROM pengukuran WHERE nik = ? AND tgl_ukur = ?', [$b['nik'], $v('tgl')])->fetch()) gagal('Balita ini sudah punya pengukuran pada tanggal tersebut');   // PERBAIKAN 9
      $pdo->beginTransaction();
      q('INSERT INTO pengukuran (nik,id_pengguna,tgl_ukur,bb,tb,lingkar_kepala) VALUES (?,?,?,?,?,?)', [$b['nik'], $me['id'], $v('tgl'), $bb, $tb, $lk]);
      simpan_hasil($pdo->lastInsertId());
      $pdo->commit();
      break;
    case 'ubah_ukur':
      boleh('admin');
      $bb = round((float)$v('bb'), 2); $tb = round((float)$v('tb'), 1); $lk = $v('lk') === '' ? null : (float)$v('lk');
      $u = q('SELECT * FROM pengukuran WHERE id_ukur = ?', [$v('id')])->fetch();
      if (!$u) gagal('Pengukuran tidak ditemukan', 404);
      $b = q('SELECT * FROM balita WHERE nik = ?', [$u['nik']])->fetch();
      cek_ukur($b, $v('tgl'), $bb, $tb, $lk);
      if (q('SELECT 1 FROM pengukuran WHERE nik = ? AND tgl_ukur = ? AND id_ukur <> ?', [$b['nik'], $v('tgl'), $u['id_ukur']])->fetch()) gagal('Balita ini sudah punya pengukuran pada tanggal tersebut');   // PERBAIKAN 9
      $pdo->beginTransaction();
      q('UPDATE pengukuran SET tgl_ukur = ?, bb = ?, tb = ?, lingkar_kepala = ? WHERE id_ukur = ?', [$v('tgl'), $bb, $tb, $lk, $u['id_ukur']]);
      simpan_hasil($u['id_ukur']);
      $pdo->commit();
      break;
    case 'tindak':
      boleh('bidan', 'admin'); q('UPDATE pengukuran SET tindak_lanjut = ?, id_peninjau = ? WHERE id_ukur = ?', [$v('tindak'), $me['id'], $v('id')]);   // PERBAIKAN 6
      break;
    case 'hapus_ukur':
      boleh('kader', 'admin'); q('DELETE FROM pengukuran WHERE id_ukur = ?', [$v('id')]); break;
    case 'tambah_akun':
      boleh('admin');
      if (!preg_match('/^[a-z0-9_.]{4,20}$/', $v('user')) || !$v('nama') || strlen($in['pw'] ?? '') < 6 || !in_array($v('role'), ['kader','bidan']))
        gagal('Data akun tidak valid');
      q('INSERT INTO pengguna (username,password,nama,peran) VALUES (?,?,?,?)', [$v('user'), password_hash($in['pw'], PASSWORD_DEFAULT), $v('nama'), $v('role')]);
      break;
    case 'reset_pw':
      boleh('admin');
      $baru = 'Reset' . random_int(100000, 999999);
      q("UPDATE pengguna SET password = ? WHERE username = ? AND peran IN ('kader','bidan')", [password_hash($baru, PASSWORD_DEFAULT), $v('user')]);
      keluar(['pw' => $baru]);
    case 'hapus_akun':
      boleh('admin'); q("DELETE FROM pengguna WHERE username = ? AND peran IN ('kader','bidan')", [$v('user')]); break;
    case 'ubah_akun':
      boleh('admin');
      if (!$v('nama') || !in_array($v('role'), ['kader','bidan'])) gagal('Data akun tidak valid');
      q("UPDATE pengguna SET nama = ?, peran = ? WHERE username = ? AND peran IN ('kader','bidan')", [$v('nama'), $v('role'), $v('user')]); break;
    default:
      gagal('Aksi tidak dikenal', 404);
  }
  keluar(['ok' => true]);
} catch (PDOException $e) {
  error_log($e->getMessage());
  gagal($e->getCode() === '23000' ? 'Data sudah terdaftar' : 'Kesalahan database', 500);
}
