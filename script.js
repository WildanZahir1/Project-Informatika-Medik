/* ===== Data & akun ===== */
const AKUN = {};   // akun sekarang disimpan di MySQL
const MENU = {
  kader:   ['dashboard', 'balita', 'ukur', 'hasil', 'riwayat', 'laporan'],
  bidan:   ['dashboard', 'balita', 'hasil', 'riwayat', 'laporan'],
  admin:   ['dashboard', 'balita', 'ukur', 'hasil', 'riwayat', 'laporan', 'akun'],
  orang_tua: ['riwayat', 'laporan']
};
const LABEL = { dashboard: 'Dashboard', balita: 'Data Balita', ukur: 'Input Pengukuran', hasil: 'Hasil & Status Gizi', riwayat: 'Riwayat & Grafik', laporan: 'Laporan', akun: 'Kelola Akun' };

const lbl = s => s === 'balita' && me.role === 'admin' ? 'Kelola Data Balita' : LABEL[s];
let editReg = null, editU = null, editAk = null;   // mode ubah data (admin)
let db;
db = { balita: [], ukur: [], akun: [] };
async function api(aksi, data) {
  try {
    const r = await fetch('api.php?aksi=' + aksi, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data || {}) });
    const j = await r.json();
    if (!r.ok) throw new Error(j.error);
    return j;
  } catch (e) { toast('Gagal: ' + e.message); return null; }
}
const muat = async () => { const d = await api('data'); if (d) db = d; return !!d; };
function toast(t) { const x = $('toast'); x.textContent = t; x.classList.remove('hide'); clearTimeout(toast.t); toast.t = setTimeout(() => x.classList.add('hide'), 6000); }
let me = null, cur = null;
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const hariIni = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);   // PERBAIKAN 8: tanggal WIB
const tglID = d => d ? d.split('-').reverse().join('-') : '-';
const umurBln = (lahir, tgl) => { const a = new Date(lahir), b = new Date(tgl);
  let m = (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth(); if (b.getDate() < a.getDate()) m--; return Math.max(m, 0); };
const balitaBy = reg => db.balita.find(b => b.reg === reg);
const empty = (t, s) => `<div class="empty"><b>${t}</b>${s || ''}</div>`;
const table = (head, rows) => `<div class="scroll"><table><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr>${rows.join('')}</table></div>`;
const ukurVisible = () => db.ukur;   // data orang tua sudah disaring di api.php


/* ===== Standar antropometri & z-score =====
   Tabel standar ada di standar.js (Permenkes No. 2 Tahun 2020). Z-score dihitung dengan interpolasi linear di antara
   kolom -3, -2, -1, median, +1, +2, +3 SD, sehingga nilai tepat di garis tabel menghasilkan z bulat dan kategori
   selalu sesuai posisi anak terhadap garis SD pada tabel. */
function rowAt(i, jk, x) {
  const t = STD[i][jk], n = t.length; if (x <= t[0][0]) return t[0]; if (x >= t[n - 1][0]) return t[n - 1];
  const k = t.findIndex(r => r[0] >= x), a = t[k - 1], b = t[k], f = (x - a[0]) / (b[0] - a[0]);
  return a.map((v, c) => v + (b[c] - v) * f);
}
const tabelBBTB = umur => umur < 24 ? 'bbpb' : 'bbtb';   // < 24 bulan: BB/PB (berbaring), >= 24 bulan: BB/TB (berdiri)
function zs(i, v, ref, jk, umur) {
  const s = rowAt(i === 'bbtb' ? tabelBBTB(umur) : i, jk, ref).slice(1);   // nilai -3 SD ... +3 SD
  let k = 0; while (k < 5 && v > s[k + 1]) k++;                            // ruas yang memuat nilai ukur
  return k - 3 + (v - s[k]) / (s[k + 1] - s[k]);
}
function kurva(i, jk, z, ref) { return rowAt(i, jk, ref)[z + 4]; }          // nilai garis z (bilangan bulat -3..3)
function kat(i, z) {
  if (i === 'bbu') return z < -3 ? ['Berat badan sangat kurang', 'bd'] : z < -2 ? ['Berat badan kurang', 'wr'] : z <= 1 ? ['Berat badan normal', 'ok'] : ['Risiko berat badan lebih', 'wr'];
  if (i === 'tbu') return z < -3 ? ['Sangat pendek', 'bd'] : z < -2 ? ['Pendek', 'wr'] : z <= 3 ? ['Normal', 'ok'] : ['Tinggi', 'wr'];
  return z < -3 ? ['Gizi buruk', 'bd'] : z < -2 ? ['Gizi kurang', 'wr'] : z <= 1 ? ['Gizi baik (normal)', 'ok'] : z <= 2 ? ['Berisiko gizi lebih', 'wr'] : z <= 3 ? ['Gizi lebih', 'wr'] : ['Obesitas', 'bd'];
}
function analisis(u, b) {
  const m = umurBln(b.lahir, u.tgl), imt = u.bb / Math.pow(u.tb / 100, 2);
  const R = (i, label, hasil, x, ref) => { const z = zs(i, x, ref, b.jk, m), k = kat(i, z); return { i, label, hasil, z, kat: k[0], cls: k[1] }; };
  return [R('bbu', 'BB/U', u.bb + ' kg', u.bb, m), R('tbu', 'TB/U', u.tb + ' cm', u.tb, m),
          R('bbtb', 'BB/TB', u.bb + ' kg / ' + u.tb + ' cm', u.bb, u.tb), R('imtu', 'IMT/U', imt.toFixed(1), imt, m)];
}
const abnormal = a => a.filter(x => x.cls !== 'ok').map(x => x.label);
const ZCFG = { bbu: { name: 'BB/U (KMS)', lv: [-3, -2, 1], y: [0, 26] }, tbu: { name: 'TB/U', lv: [-3, -2, 3], y: [40, 125] } };
const ZCOL = ['#f1948a', '#f9e79f', '#abebc6', '#f9e79f'];
let cIdx = 'bbu';
const zona = (i, z) => { const l = ZCFG[i].lv; return z < l[0] ? ['Zona merah', 'bd'] : z < l[1] ? ['Zona kuning (di bawah standar)', 'wr'] : z <= l[2] ? ['Zona hijau (sesuai standar KMS)', 'ok'] : ['Zona kuning (di atas standar)', 'wr']; };
const naikT = (l, k) => k === 0 ? '-' : (l[k].bb > l[k - 1].bb ? 'Naik (N)' : 'Tidak naik (T)');

/* ===== Login ===== */
async function login() {
  me = await api('login', { user: $('u').value.trim(), pw: $('p').value });
  if (me && !(await muat())) me = null;
  $('loginErr').classList.toggle('hide', !!me);
  if (!me) return;
  $('login').classList.add('hide'); $('app').classList.remove('hide');
  $('uName').textContent = me.nama; $('uRole').textContent = me.label;
  $('nav').innerHTML = MENU[me.role].map(s => `<a href="#" data-s="${s}">${lbl(s)}</a>`).join('');
  $('nav').onclick = e => { const a = e.target.closest('a'); if (a) { e.preventDefault(); go(a.dataset.s); } };
  go(MENU[me.role][0]);
}
function logout() { api('logout'); db = { balita: [], ukur: [], akun: [] }; me = null; cur = null; $('u').value = $('p').value = ''; $('app').classList.add('hide'); $('login').classList.remove('hide'); }

/* ===== Navigasi ===== */
function go(s, keep) {
  if (!MENU[me.role].includes(s)) return;   // hak akses
  if (!keep) { editReg = null; editU = null; editAk = null; }
  document.querySelectorAll('.screen').forEach(e => e.classList.toggle('on', e.id === s));
  document.querySelectorAll('#nav a').forEach(a => a.classList.toggle('on', a.dataset.s === s));
  ({ dashboard: rDash, balita: rBalita, ukur: rUkur, hasil: rHasil, riwayat: rRiwayat, laporan: rLaporan, akun: rAkun })[s]();
}

/* ===== Dashboard ===== */
function rDash() {
  const bln = new Date().toISOString().slice(0, 7);
  const pend = db.ukur.filter(u => !u.tindak);
  $('stats').innerHTML = [[db.balita.length, 'Balita terdaftar'], [db.ukur.filter(u => u.tgl.startsWith(bln)).length, 'Diukur bulan ini'], [pend.length, 'Belum ditinjau']]
    .map(([n, t], i) => `<div class="stat ${i == 2 && n ? 'warn' : ''}"><b>${n}</b><span>${t}</span></div>`).join('');
  $('pending').innerHTML = pend.length ? table(['Nama', 'Tanggal', 'BB / TB', ''], pend.map(u => `<tr><td>${esc(balitaBy(u.reg).nama)}</td><td>${tglID(u.tgl)}</td><td>${u.bb} kg / ${u.tb} cm</td>
    <td>${['bidan', 'admin'].includes(me.role) ? `<button class="btn o" onclick="cur=${u.id};go('hasil')">Tinjau</button>` : ''}</td></tr>`))
    : empty('Belum ada data', 'Data akan muncul setelah kader menginput pengukuran.');
}

/* ===== Data balita ===== */
function rBalita() {
  $('formBalita').classList.toggle('hide', !['kader', 'admin'].includes(me.role));
  $('balita').querySelector('h1').textContent = me.role === 'admin' ? 'Kelola Data Balita' : 'Data Balita';
  modeBalita(); drawBalita();
}
function modeBalita() {   // form yang sama dipakai untuk tambah dan ubah
  const e = !!editReg; $('hBalita').textContent = e ? 'Ubah Data Balita' : 'Daftarkan Balita Baru';
  $('btnSimpanBalita').textContent = e ? 'Simpan Perubahan' : 'Simpan Balita'; $('btnBatalBalita').classList.toggle('hide', !e);
  $('bReg').readOnly = e; $('errBalita').classList.add('hide'); if (!e) return;
  const b = balitaBy(editReg); $('bReg').value = b.reg; $('bNama').value = b.nama; $('bJk').value = b.jk; $('bLahir').value = b.lahir; $('bOrtu').value = b.ortu;
  $('bKontak').value = b.kontak; $('bAlamat').value = b.alamat || ''; $('bBbl').value = b.bbl || ''; $('bPbl').value = b.pbl || '';
}
function editBalita(reg) { editReg = reg; modeBalita(); $('hBalita').scrollIntoView({ behavior: 'smooth' }); }
function batalBalita() { editReg = null; ['bReg', 'bNama', 'bLahir', 'bOrtu', 'bKontak', 'bAlamat', 'bBbl', 'bPbl'].forEach(i => $(i).value = ''); modeBalita(); }
function drawBalita() {
  const q = $('q').value.toLowerCase();
  const l = db.balita.filter(b => (b.nama + b.reg).toLowerCase().includes(q));
  $('balitaList').innerHTML = l.length ? table(['NIK', 'Nama', 'JK', 'Tgl Lahir', 'Orang Tua/Wali', 'Kontak', ''],
    l.map(b => `<tr><td>${b.reg}</td><td>${esc(b.nama)}</td><td>${b.jk}</td><td>${tglID(b.lahir)}</td><td>${esc(b.ortu)}</td><td>${esc(b.kontak)}</td><td>${me.role === 'admin' ? `<button class="btn o" onclick="editBalita('${b.reg}')">Ubah</button> ` : ''}${['kader', 'admin'].includes(me.role) ? `<button class="btn o" onclick="sure(this,'Klik lagi: hapus balita dan semua pengukurannya',()=>hapusBalita('${b.reg}'))">Hapus</button>` : ''}</td></tr>`))
    : empty('Belum ada balita terdaftar', ['kader', 'admin'].includes(me.role) ? 'Daftarkan balita pertama lewat form di bawah.' : 'Menunggu kader mendaftarkan balita.');
}
async function simpanBalita() {
  const v = id => $(id).value.trim(), er = $('errBalita');
  if (editReg) {
    const bad = !v('bNama') || !v('bLahir') ? 'Nama dan tanggal lahir wajib diisi.' : new Date(v('bLahir')) > new Date() ? 'Tanggal lahir tidak boleh di masa depan.' : '';
    if (bad) { er.textContent = bad; er.classList.remove('hide'); return; }
    if (!(await api('ubah_balita', { reg: editReg, nama: v('bNama'), jk: $('bJk').value, lahir: v('bLahir'), ortu: v('bOrtu'), kontak: v('bKontak'), alamat: v('bAlamat'), bbl: v('bBbl'), pbl: v('bPbl') }))) return;
    await muat(); batalBalita(); drawBalita(); toast('Data balita diperbarui. Hasil analisis semua pengukurannya dihitung ulang.'); return;
  }
  if (!/^\d{16}$/.test(v('bReg'))) { er.textContent = 'NIK harus tepat 16 digit angka (sekarang ' + v('bReg').length + ' digit).'; er.classList.remove('hide'); return; }
  if (balitaBy(v('bReg'))) { er.textContent = 'NIK ini sudah terdaftar.'; er.classList.remove('hide'); return; }
  if (!v('bNama') || !v('bLahir')) { er.textContent = 'Nama, jenis kelamin, dan tanggal lahir wajib diisi.'; er.classList.remove('hide'); return; }
  if (new Date(v('bLahir')) > new Date()) { er.textContent = 'Tanggal lahir tidak boleh di masa depan.'; er.classList.remove('hide'); return; }
  er.classList.add('hide');
  const reg = v('bReg');
  const hasil = await api('tambah_balita', { reg, nama: v('bNama'), jk: $('bJk').value, lahir: v('bLahir'), ortu: v('bOrtu'), kontak: v('bKontak'), alamat: v('bAlamat'), bbl: v('bBbl'), pbl: v('bPbl') });
  if (!hasil) return;
  await muat(); ['bReg', 'bNama', 'bLahir', 'bOrtu', 'bKontak', 'bAlamat', 'bBbl', 'bPbl'].forEach(i => $(i).value = '');
  rBalita();
  toast(hasil.username === reg ? 'Balita tersimpan.\nUsername orang tua: ' + reg + ' (NIK)\nPassword: tanggal lahir (ddmmyyyy)' : 'Balita tersimpan pada akun orang tua yang sudah ada.\nUsername: ' + hasil.username + ' (password tidak berubah)');   // PERBAIKAN 7
}

/* ===== Input pengukuran ===== */
function rUkur() {
  $('uBalita').innerHTML = db.balita.length ? db.balita.map(b => `<option value="${b.reg}">${b.reg} - ${esc(b.nama)}</option>`).join('') : '<option value="">(belum ada balita)</option>';
  $('uTgl').value = $('uTgl').max = hariIni(); $('uPetugas').value = me.nama;
  $('errUkur').classList.add('hide'); $('okUkur').classList.add('hide');
  $('uBalita').disabled = !!editU; $('btnSimpanUkur').textContent = editU ? 'Simpan Perubahan' : 'Simpan Pengukuran';
  if (editU) { $('uBalita').value = editU.reg; $('uTgl').value = editU.tgl; $('uBb').value = editU.bb; $('uTb').value = editU.tb; $('uLk').value = editU.lk ?? ''; }
}
function editUkur(id) { editU = db.ukur.find(u => u.id === id); go('ukur', true); toast('Ubah nilai pengukuran, lalu klik Simpan Perubahan.'); }
async function simpanUkur() {
  const er = $('errUkur'), ok = $('okUkur'); ok.classList.add('hide');
  const b = balitaBy($('uBalita').value), tgl = $('uTgl').value;
  const bb = parseFloat($('uBb').value.replace(',', '.')), tb = parseFloat($('uTb').value.replace(',', '.')), lkRaw = $('uLk').value.replace(',', '.'), lk = lkRaw ? parseFloat(lkRaw) : null;
  const err = [];
  const um = b && tgl ? umurBln(b.lahir, tgl) : 0, [tbLo, tbHi] = um < 24 ? [45, 110] : [65, 120];   // rentang tabel BB/PB dan BB/TB
  if (!b) err.push('Pilih balita terlebih dahulu (daftarkan dulu jika belum ada).');
  if (!tgl) err.push('Tanggal pengukuran wajib diisi.');
  if (tgl > hariIni()) err.push('Tanggal pengukuran tidak boleh di masa depan.');
  if (b && tgl && tgl < b.lahir) err.push('Tanggal pengukuran lebih awal dari tanggal lahir.');
  if (b && tgl && umurBln(b.lahir, tgl) > 60) err.push('Umur melebihi 60 bulan (di luar sasaran balita).');
  if (isNaN(bb) || bb < 1 || bb > 25) err.push('Berat badan tidak wajar (harus 1-25 kg). Periksa salah ketik.');
  if (isNaN(tb) || tb < tbLo || tb > tbHi) err.push(`Panjang/tinggi badan harus ${tbLo}-${tbHi} cm untuk umur ${um < 24 ? 'di bawah 24 bulan' : '24-60 bulan'} (rentang tabel standar). Periksa salah ketik.`);
  if (lk !== null && (isNaN(lk) || lk < 30 || lk > 60)) err.push('Lingkar kepala tidak wajar (harus 30-60 cm).');
  if (err.length) { er.innerHTML = err.join('<br>'); er.classList.remove('hide'); return; }
  er.classList.add('hide');
  const ubah = !!editU;
  if (!(await api(ubah ? 'ubah_ukur' : 'tambah_ukur', ubah ? { id: editU.id, tgl, bb, tb, lk } : { reg: b.reg, tgl, bb, tb, lk }))) return;
  await muat(); editU = null;
  ['uBb', 'uTb', 'uLk'].forEach(i => $(i).value = ''); rUkur();
  ok.textContent = ubah ? 'Perubahan pengukuran ' + b.nama + ' tersimpan.' : 'Pengukuran ' + b.nama + ' tersimpan. Menunggu peninjauan bidan/petugas.'; ok.classList.remove('hide');
}

/* ===== Hasil & tindak lanjut ===== */
function rHasil() {
  const l = [...db.ukur].reverse();
  $('hSel').innerHTML = l.length ? l.map(u => `<option value="${u.id}">${esc(balitaBy(u.reg).nama)} - ${tglID(u.tgl)}</option>`).join('') : '<option value="">(belum ada data)</option>';
  if (cur && l.some(u => u.id === cur)) $('hSel').value = cur;
  drawHasil();
}
function drawHasil() {
  const u = db.ukur.find(x => x.id == $('hSel').value), box = $('hasilBody');
  if (!u) { box.innerHTML = `<div class="card">${empty('Belum ada hasil pengukuran')}</div>`; return; }
  cur = u.id; const b = balitaBy(u.reg), umur = umurBln(b.lahir, u.tgl), canEdit = ['bidan', 'admin'].includes(me.role);
  const a = analisis(u, b), abn = abnormal(a);
  box.innerHTML = `<div class="card"><h2>${esc(b.nama)} · ${b.jk === 'L' ? 'Laki-laki' : 'Perempuan'} · ${umur} bulan</h2>
    <p class="sub">Kunjungan ${tglID(u.tgl)} · dicatat ${esc(u.petugas)}${u.lk ? ' · LK ' + u.lk + ' cm' : ''}</p>
    ${table(['Indeks', 'Hasil ukur', 'Z-score', 'Kategori'], a.map(x => `<tr><td>${x.label}</td><td>${x.hasil}</td><td>${x.z.toFixed(2)}</td><td><span class="badge ${x.cls}">${x.kat}</span></td></tr>`))}
    <div class="alert ${abn.length ? 'w' : 'i'}" style="margin-top:14px">${abn.length ? '<b>Ada indeks di luar rentang normal (' + abn.join(', ') + ').</b> Disarankan rujukan ke tenaga kesehatan untuk penilaian lebih lanjut.' : 'Semua indeks berada dalam rentang normal.'}</div>
    <p class="note">Standar rujukan: Permenkes No. 2 Tahun 2020 tentang Standar Antropometri Anak.</p></div>
    <div class="card"><h2>Tindak lanjut</h2>
    <div class="f"><label>Catatan tindak lanjut ${canEdit ? '' : '(hanya bidan/petugas/admin yang dapat mengisi)'}</label>
    <textarea id="tTindak" rows="3" ${canEdit ? '' : 'disabled'} placeholder="Contoh: dirujuk ke Puskesmas, konseling gizi, kontrol 1 bulan">${esc(u.tindak)}</textarea></div>
    ${canEdit ? '<button class="btn" id="btnTindak">Simpan Tindak Lanjut</button>' : ''}
    <p class="note">Sistem ini bukan alat diagnosis dan tidak menggantikan penilaian tenaga kesehatan.</p></div>`;
  if (canEdit) $('btnTindak').onclick = async () => { const t = $('tTindak').value.trim(); if (!(await api('tindak', { id: u.id, tindak: t }))) return; u.tindak = t; toast('Tindak lanjut tersimpan.'); };
}

/* ===== Riwayat & grafik ===== */
function rRiwayat() {
  const ortu = me.role === 'orang_tua';
  $('rPilih').classList.toggle('hide', ortu && db.balita.length < 2);
  $('rSel').innerHTML = db.balita.length ? db.balita.map(b => `<option value="${b.reg}">${b.reg} - ${esc(b.nama)}</option>`).join('') : '<option value="">(belum ada balita)</option>';
  drawRiwayat();
}
function drawRiwayat() {
  const b = balitaBy($('rSel').value);
  $('rSub').textContent = b ? `${b.nama} · NIK ${b.reg}` + (me.role === 'orang_tua' ? ' (hanya lihat)' : '') : 'Belum ada balita terdaftar';
  const l = b ? db.ukur.filter(u => u.reg === b.reg).sort((x, y) => x.tgl.localeCompare(y.tgl)) : [];
  const zb = u => zona('bbu', zs('bbu', u.bb, umurBln(b.lahir, u.tgl), b.jk));
  $('rTabel').innerHTML = l.length ? table(['Tanggal', 'Umur', 'BB (kg)', 'TB (cm)', 'Zona KMS (BB/U)', 'Naik/Tidak', 'Tindak lanjut', ''],
    l.map((u, k) => `<tr><td>${tglID(u.tgl)}</td><td>${umurBln(b.lahir, u.tgl)} bln</td><td>${u.bb}</td><td>${u.tb}</td><td><span class="badge ${zb(u)[1]}">${zb(u)[0].split(' (')[0]}</span></td><td>${naikT(l, k)}</td><td>${esc(u.tindak) || '-'}</td><td>${me.role === 'admin' ? `<button class="btn o" onclick="editUkur(${u.id})">Ubah</button> ` : ''}${['kader', 'admin'].includes(me.role) ? `<button class="btn o" onclick="sure(this,'Klik lagi untuk hapus',()=>hapusUkur(${u.id}))">Hapus</button>` : ''}</td></tr>`).reverse())
    : empty('Belum ada riwayat pengukuran');
  $('rEdu').innerHTML = b && l.length ? edukasi(l.at(-1), b) : empty('Belum ada data pengukuran');
  if (!b || !l.length) { $('chart').innerHTML = empty('Grafik muncul setelah ada data pengukuran'); return; }
  const C = ZCFG[cIdx], [y0, y1] = C.y, X = a => 50 + a / 60 * 520, Y = v => 220 - (Math.min(Math.max(v, y0), y1) - y0) / (y1 - y0) * 200;
  const ages = [...Array(21).keys()].map(k => k * 3), cv = z => ages.map(a => [a, kurva(cIdx, b.jk, z, a)]);
  const bounds = [null, ...C.lv, null];
  const polys = ZCOL.map((col, k) => {
    const lo = bounds[k] === null ? ages.map(a => [a, y0]) : cv(bounds[k]), hi = bounds[k + 1] === null ? ages.map(a => [a, y1]) : cv(bounds[k + 1]);
    return `<polygon points="${[...lo, ...hi.reverse()].map(p => X(p[0]) + ',' + Y(p[1])).join(' ')}" fill="${col}"/>`; }).join('');
  const pts = l.map(u => [umurBln(b.lahir, u.tgl), cIdx === 'bbu' ? u.bb : u.tb]);
  const yt = [0, 1, 2, 3, 4].map(k => y0 + (y1 - y0) * k / 4);
  const lastZ = zs(cIdx, pts.at(-1)[1], pts.at(-1)[0], b.jk), zn = zona(cIdx, lastZ);
  $('chart').innerHTML = `<div class="tabs">${Object.keys(ZCFG).map(k => `<span class="${k === cIdx ? 'on' : ''}" onclick="cIdx='${k}';drawRiwayat()">${ZCFG[k].name}</span>`).join('')}</div>
    <svg class="chart" viewBox="0 0 620 270"><rect x="50" y="20" width="520" height="200"/>${polys}
    ${yt.map(v => `<text x="44" y="${Y(v) + 4}" font-size="10" text-anchor="end">${Math.round(v)}</text>`).join('')}
    ${[0, 12, 24, 36, 48, 60].map(a => `<text x="${X(a)}" y="236" font-size="10" text-anchor="middle">${a}</text>`).join('')}
    ${C.lv.map(z => `<text x="574" y="${Y(kurva(cIdx, b.jk, z, 60)) + 4}" font-size="10">${z > 0 ? '+' : ''}${z} SD</text>`).join('')}
    <text x="310" y="256" font-size="11" text-anchor="middle">Umur (bulan)</text>
    <polyline points="${pts.map(p => X(p[0]) + ',' + Y(p[1])).join(' ')}" fill="none" stroke-width="2.5"/>
    ${pts.map(p => `<circle cx="${X(p[0])}" cy="${Y(p[1])}" r="4.5"/>`).join('')}</svg>
    <div class="legend"><span><i class="sw r"></i>Merah: &lt; -3 SD</span><span><i class="sw y"></i>Kuning: -3 s/d -2 SD dan di atas batas atas</span><span><i class="sw g"></i>Hijau: sesuai standar</span></div>
    <div class="alert ${zn[1] === 'ok' ? 'i' : 'w'}" style="margin-top:12px"><b>Posisi terakhir (${C.name}): ${zn[0]}</b> · z-score ${lastZ.toFixed(2)}${cIdx === 'bbu' ? ' · ' + naikT(l, l.length - 1) : ''}</div>
    <p class="note">Garis batas mengikuti tabel standar Permenkes No. 2 Tahun 2020.</p>`;
}

/* ===== Laporan ===== */
function rLaporan() {
  const l = ukurVisible(), ortu = me.role === 'orang_tua';
  $('lInfo').textContent = ortu ? 'Balita: ' + db.balita.map(b => `${b.nama} · NIK ${b.reg}`).join(', ') : `Semua balita terdaftar (${db.balita.length} balita)`;
  $('lTgl').textContent = new Date().toLocaleDateString('id-ID', { dateStyle: 'long' }); $('lOleh').textContent = me.nama;
  $('lTtd').classList.toggle('hide', ortu);
  $('lTabel').innerHTML = l.length ? table(['Nama', 'Tanggal', 'Umur', 'BB', 'TB', 'Zona KMS', 'Status gizi', 'Tindak lanjut'],
    [...l].reverse().map(u => { const b = balitaBy(u.reg), a = analisis(u, b), ab = abnormal(a), z = zona('bbu', a[0].z);
      return `<tr><td>${esc(b.nama)}</td><td>${tglID(u.tgl)}</td><td>${umurBln(b.lahir, u.tgl)} bln</td><td>${u.bb}</td><td>${u.tb}</td><td><span class="badge ${z[1]}">${z[0].split(' (')[0]}</span></td>
      <td><span class="badge ${ab.length ? 'wr' : 'ok'}">${ab.length ? 'Perlu ditinjau: ' + ab.join(', ') : 'Normal'}</span></td><td>${esc(u.tindak) || '-'}</td></tr>`; }))
    : empty('Belum ada data laporan', 'Laporan terisi otomatis dari data pengukuran.');
}

/* ===== Event ===== */
$('btnLogin').onclick = login; $('p').onkeydown = e => { if (e.key === 'Enter') login(); };
$('btnOut').onclick = logout; $('btnSimpanBalita').onclick = simpanBalita; $('btnSimpanUkur').onclick = simpanUkur;
$('q').oninput = drawBalita; $('bReg').oninput = e => { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 16); }; $('hSel').onchange = drawHasil; $('rSel').onchange = drawRiwayat;

/* ===== Konfirmasi dua langkah, hapus data, edukasi ===== */
const sure = (btn, txt, fn) => { if (btn.dataset.s) { fn(); return; } btn.dataset.s = 1; const old = btn.textContent; btn.textContent = txt;
  setTimeout(() => { delete btn.dataset.s; btn.textContent = old; }, 4000); };
async function hapusBalita(reg) { if (!(await api('hapus_balita', { reg }))) return; await muat(); drawBalita(); toast('Data balita dan seluruh pengukurannya dihapus.'); }
async function hapusUkur(id) { if (!(await api('hapus_ukur', { id }))) return; await muat(); drawRiwayat(); toast('Pengukuran dihapus.'); }
const EDU = { ok: 'Pertumbuhan sesuai standar. Teruskan pemberian makan bergizi seimbang dan tetap timbang setiap bulan.',
  wr: 'Perlu perhatian. Konsultasikan dengan bidan atau kader, perbaiki asupan gizi sesuai anjuran, dan timbang ulang bulan depan.',
  bd: 'Perlu segera diperiksa. Bawa anak ke Puskesmas atau tenaga kesehatan secepatnya untuk pemeriksaan lebih lanjut.' };
const ARTI = { 'BB/U': 'berat badan menurut umur', 'TB/U': 'tinggi badan menurut umur', 'BB/TB': 'berat badan dibanding tinggi badan', 'IMT/U': 'proporsi tubuh menurut umur' };
function edukasi(u, b) {
  const a = analisis(u, b), w = a.some(x => x.cls === 'bd') ? 'bd' : a.some(x => x.cls === 'wr') ? 'wr' : 'ok';
  const nx = new Date(u.tgl); nx.setMonth(nx.getMonth() + 1);
  return `<div class="alert ${w === 'ok' ? 'i' : 'w'}"><b>${w === 'ok' ? 'Pertumbuhan baik' : w === 'wr' ? 'Perlu perhatian' : 'Perlu segera diperiksa'}</b><br>${EDU[w]}</div>
    <ul class="note">${a.map(x => `<li>${x.label} (${ARTI[x.label]}): ${x.kat}</li>`).join('')}</ul>
    <p class="note">Jadwal timbang berikutnya: sekitar ${tglID(nx.toISOString().slice(0, 10))}. Hijau berarti sesuai standar, kuning perlu perhatian, merah perlu segera diperiksa.</p>`;
}

/* ===== Kelola akun (khusus admin) ===== */
const ROLE_LABEL = { kader: 'Kader Posyandu', bidan: 'Bidan/Petugas Kesehatan' };
function rAkun() {
  modeAkun();
  const rows = [...Object.entries(AKUN).map(([u, a]) => [u, a, true]), ...db.akun.map(a => [a.user, a, a.role === 'admin'])];
  $('akunList').innerHTML = table(['Username', 'Nama', 'Peran', ''], rows.map(([u, a, tetap]) => `<tr><td>${esc(u)}</td><td>${esc(a.nama)}</td><td>${esc(a.label)}</td>
    <td>${tetap ? '<small>akun bawaan</small>' : `<button class="btn o" onclick="editAkun('${esc(u)}')">Ubah</button> <button class="btn o" onclick="resetPw('${esc(u)}')">Reset password</button> <button class="btn o" onclick="sure(this,'Klik lagi untuk hapus',()=>hapusAkun('${esc(u)}'))">Hapus</button>`}</td></tr>`));
}
async function simpanAkun() {
  const u = $('aUser').value.trim().toLowerCase(), n = $('aNama').value.trim(), pw = $('aPw').value, er = $('errAkun');
  if (editAk) {
    if (!n) { er.textContent = 'Nama wajib diisi.'; er.classList.remove('hide'); return; }
    if (!(await api('ubah_akun', { user: editAk, nama: n, role: $('aRole').value }))) return;
    await muat(); batalAkun(); rAkun(); toast('Akun diperbarui.'); return;
  }
  const msg = !/^[a-z0-9_.]{4,20}$/.test(u) ? 'Username 4-20 karakter: huruf kecil, angka, titik, atau garis bawah.'
    : (AKUN[u] || db.akun.some(a => a.user === u) || db.balita.some(b => b.reg.toLowerCase() === u)) ? 'Username sudah dipakai.'
    : !n ? 'Nama wajib diisi.' : pw.length < 6 ? 'Password minimal 6 karakter.' : '';
  er.textContent = msg; er.classList.toggle('hide', !msg); if (msg) return;
  if (!(await api('tambah_akun', { user: u, nama: n, pw, role: $('aRole').value }))) return;
  await muat(); ['aUser', 'aNama', 'aPw'].forEach(i => $(i).value = ''); rAkun(); toast('Akun ' + u + ' dibuat.');
}
async function resetPw(u) { const r = await api('reset_pw', { user: u }); if (r) toast('Password baru untuk ' + u + ': ' + r.pw); }
async function hapusAkun(u) { if (!(await api('hapus_akun', { user: u }))) return; await muat(); rAkun(); }
$('btnAkun').onclick = simpanAkun;
function modeAkun() {
  const e = !!editAk; $('hAkun').textContent = e ? 'Ubah Akun' : 'Tambah Akun'; $('btnAkun').textContent = e ? 'Simpan Perubahan' : 'Simpan Akun';
  $('btnBatalAkun').classList.toggle('hide', !e); $('aUser').readOnly = e; $('aPw').disabled = e; $('errAkun').classList.add('hide');
  if (e) { const a = db.akun.find(x => x.user === editAk); $('aUser').value = a.user; $('aNama').value = a.nama; $('aRole').value = a.role; }
}
function editAkun(u) { editAk = u; modeAkun(); $('hAkun').scrollIntoView({ behavior: 'smooth' }); }
function batalAkun() { editAk = null; ['aUser', 'aNama', 'aPw'].forEach(i => $(i).value = ''); modeAkun(); }
$('btnBatalBalita').onclick = batalBalita; $('btnBatalAkun').onclick = batalAkun;
