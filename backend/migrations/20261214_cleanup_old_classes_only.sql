-- Skrip Pembersihan Sisa Data Lama Kelas Saja (Jalankan di Supabase SQL Editor)
-- TIDAK menghapus materials, material_quiz_questions, prepost_questions, maupun akun users

DROP TABLE IF EXISTS class_subjects CASCADE;

-- Opsional: jika ingin mereset seluruh anggota kelas & data kelas lama tanpa menghapus materi/soal:
-- TRUNCATE TABLE class_members, classes RESTART IDENTITY CASCADE;
