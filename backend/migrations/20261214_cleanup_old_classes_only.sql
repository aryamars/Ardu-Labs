-- Skrip Pembersihan Data Lama Kelas & Guru Pengajar (Jalankan di Supabase SQL Editor)
-- TIDAK menghapus materials, material_quiz_questions, prepost_questions, maupun akun users

DROP TABLE IF EXISTS class_subjects CASCADE;

CREATE TABLE IF NOT EXISTS class_teachers (
  id SERIAL PRIMARY KEY,
  class_id INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  guru_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (class_id, guru_id)
);

TRUNCATE TABLE class_teachers, class_members, classes RESTART IDENTITY CASCADE;
