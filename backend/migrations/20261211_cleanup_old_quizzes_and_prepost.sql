-- Skrip Pembersihan Total Kuis Formatif Lama & Soal Pretest/Posttest Bawaan
-- Jalankan di Supabase SQL Editor

TRUNCATE TABLE quiz_attempts RESTART IDENTITY CASCADE;
TRUNCATE TABLE material_quiz_questions RESTART IDENTITY CASCADE;
TRUNCATE TABLE prepost_results RESTART IDENTITY CASCADE;
TRUNCATE TABLE prepost_questions RESTART IDENTITY CASCADE;
TRUNCATE TABLE control_test_results RESTART IDENTITY CASCADE;
