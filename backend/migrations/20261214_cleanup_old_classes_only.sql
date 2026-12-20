-- Skrip Pembersihan Relasi Guru Pengajar Lama (Jalankan di Supabase SQL Editor)
-- Membersihkan relasi class_teachers lama agar hanya guru yang baru dicentang yang tampil

TRUNCATE TABLE class_teachers RESTART IDENTITY CASCADE;
