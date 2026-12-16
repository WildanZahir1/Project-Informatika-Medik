# KMS Digital v2 + perbaikan

File `database/1_kms_digital.sql` adalah SQL lama, tidak diubah sama sekali.
`style.css` dan `standar.js` juga tidak diubah.

## Cara memasang
1. Salin folder `kms-digital` ke `C:\xampp\htdocs\`, lalu nyalakan Apache dan MySQL.
2. Di phpMyAdmin, impor `database/1_kms_digital.sql`. File ini menghapus tabel lama di database `kms_digital`, jadi ekspor dulu bila ada datanya.
3. Impor `database/2_perbaikan_password.sql`.
4. Buka http://localhost/kms-digital dan masuk dengan `admin01 / Admin#2026`, `kader01 / Kader#2026`, atau `bidan01 / Bidan#2026`.

## Yang diubah
| No | Masalah di v2 | Perbaikan | File |
|---|---|---|---|
| 1 | Kode mencari database `kms_posyandu6` | Diganti `kms_digital` | api.php |
| 2 | Kode memakai peran `petugas` dan `ortu`, SQL memakai `bidan` dan `orang_tua` | Nama peran di kode disamakan dengan SQL | api.php, script.js, index.html |
| 3 | Kode mengambil nama dan kontak orang tua dari tabel `pengguna`, SQL menyimpannya di `balita` | Query diarahkan ke `balita` | api.php |
| 4 | BB/PB lahir yang kosong atau memakai koma ditolak MySQL | Kosong menjadi NULL, koma menjadi titik | api.php |
| 5 | Kode mengisi empat kolom status, SQL hanya punya `status_gizi` | `status_gizi` diisi kategori BB/PB atau BB/TB | api.php |
| 6 | Kolom `id_peninjau` tidak pernah diisi | Diisi saat tindak lanjut disimpan | api.php |
| 7 | Bug: username anak kedua yang ditampilkan tidak bisa dipakai login | Yang ditampilkan adalah username akun yang sebenarnya | api.php, script.js |
| 8 | Bug: tanggal pengukuran di masa depan diterima | Ditolak, memakai tanggal WIB | api.php, script.js |
| 9 | Bug: pengukuran ganda pada tanggal yang sama diterima | Ditolak | api.php |
| 10 | Hash password di SQL memakai SHA-256, kode memeriksa bcrypt | Diganti lewat `2_perbaikan_password.sql` | SQL tambahan |

Judul tab "KMS Digital Posyandu - Mockup" juga diganti menjadi "KMS Digital Posyandu".
