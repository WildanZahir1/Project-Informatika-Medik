-- Jalankan SETELAH 1_kms_digital.sql
-- Mengganti hash SHA-256 menjadi bcrypt supaya cocok dengan password_verify() di api.php.
-- Password tetap sama: Admin#2026, Kader#2026, Bidan#2026
USE kms_digital;
UPDATE pengguna SET password = '$2y$10$5hVrnYk0kEcjkvt06wPDL.mSRen/cZm1/hhC3BrnFzOl.H6nFm.5m' WHERE username = 'admin01';
UPDATE pengguna SET password = '$2y$10$cdWLgFFzQeaQzp2QlWKqheKKr8kNNtRNn9StE7Klc/2i5NvjurI0e' WHERE username = 'kader01';
UPDATE pengguna SET password = '$2y$10$2ffjwO6ehVGpCUuIe3RyGeTxc3a7kEHeUkJyI6C2V0VrHW7CJeApy' WHERE username = 'bidan01';
