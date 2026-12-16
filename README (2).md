# KMS Digital (Kartu Menuju Sehat Digital)

Aplikasi web **Kartu Menuju Sehat (KMS) Digital** yang dikembangkan untuk memenuhi tugas akhir mata kuliah **Informatika Medik**. Aplikasi ini dirancang untuk membantu pencatatan, pemantauan, dan evaluasi status gizi serta tumbuh kembang anak secara digital berdasarkan standar antropometri.

---

## 📋 Fitur Utama

- **Pemantauan Pertumbuhan Anak:** Pencatatan data berat badan, tinggi/panjang badan, dan umur anak secara berkala.
- **Evaluasi Status Gizi Otomatis:** Perhitungan dan klasifikasi status pertumbuhan berdasarkan dataset standar antropometri (`standar.js`).
- **Manajemen Data Terintegrasi:** Penyimpanan dan pengelolaan riwayat pemeriksaan menggunakan database MySQL melalui REST API berbasis PHP.
- **Autentikasi Pengguna:** Sistem login untuk menjaga keamanan akses data rekam pertumbuhan.
- **Antarmuka Responsif:** Tampilan web yang mudah digunakan baik melalui desktop maupun perangkat mobile.

---

## 📁 Struktur Direktori

```text
kms-digital/
├── database/
│   ├── 1_kms_digital.sql           # Skema utama dan data awal database
│   └── 2_perbaikan_password.sql    # Pembaruan struktur/data kredensial pengguna
├── api.php                         # Backend API untuk koneksi database & operasi CRUD
├── index.html                      # Halaman utama antarmuka aplikasi
├── script.js                       # Logika interaksi frontend, grafik, dan request API
├── standar.js                      # Data referensi standar antropometri pertumbuhan
└── style.css                       # Styling dan tata letak antarmuka aplikasi
```

---

## 🛠️ Teknologi yang Digunakan

- **Frontend:** HTML5, CSS3, Vanilla JavaScript
- **Backend:** PHP (Native)
- **Database:** MySQL / MariaDB

---

## 🚀 Cara Menjalankan Proyek (Lokal)

1. **Siapkan Web Server Lokal**
   Pastikan kamu sudah menginstal **XAMPP**, **Laragon**, atau web server lokal lainnya yang mendukung PHP dan MySQL.

2. **Pindahkan File Proyek**
   Ekstrak atau salin folder proyek ke dalam direktori root server lokal (misalnya `C:\xampp\htdocs\kms-digital`).

3. **Konfigurasi Database**
   - Buka **phpMyAdmin** (`http://localhost/phpmyadmin`).
   - Buat database baru (sesuaikan nama database dengan konfigurasi yang ada di dalam file `api.php`).
   - Impor file SQL secara berurutan:
     1. `database/1_kms_digital.sql`
     2. `database/2_perbaikan_password.sql`

4. **Sesuaikan Koneksi Database**
   Buka file `api.php` dan pastikan pengaturan `host`, `username`, `password`, serta `dbname` sudah sesuai dengan konfigurasi MySQL di komputer kamu.

5. **Jalankan Aplikasi**
   Buka browser dan akses alamat:
   ```text
   http://localhost/kms-digital/
   ```

---

## 📝 Catatan

Proyek ini dibuat untuk keperluan akademik pada mata kuliah **Informatika Medik**. Silakan sesuaikan kembali kredensial akun maupun konfigurasi server sebelum digunakan di lingkungan produksi.