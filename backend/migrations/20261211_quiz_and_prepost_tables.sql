-- Migrasi Tabel Kuis Formatif Dinamis & Pretest/Posttest (Eksperimen & Kontrol)
-- Jalankan di Supabase SQL Editor atau otomatis melalui ensureResearchTables()

CREATE TABLE IF NOT EXISTS material_quiz_questions (
  id SERIAL PRIMARY KEY,
  material_id INTEGER NOT NULL REFERENCES materials(id) ON DELETE CASCADE,
  pertanyaan TEXT NOT NULL,
  opsi_a TEXT NOT NULL,
  opsi_b TEXT NOT NULL,
  opsi_c TEXT NOT NULL,
  opsi_d TEXT NOT NULL,
  kunci_jawaban CHAR(1) NOT NULL CHECK (kunci_jawaban IN ('A', 'B', 'C', 'D')),
  bobot INTEGER NOT NULL DEFAULT 10,
  urutan INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS prepost_questions (
  id SERIAL PRIMARY KEY,
  test_type VARCHAR(20) NOT NULL CHECK (test_type IN ('pretest', 'posttest')),
  target_kelompok VARCHAR(20) NOT NULL DEFAULT 'all' CHECK (target_kelompok IN ('all', 'eksperimen', 'kontrol')),
  class_id INTEGER NULL REFERENCES classes(id) ON DELETE SET NULL,
  pertanyaan TEXT NOT NULL,
  opsi_a TEXT NOT NULL,
  opsi_b TEXT NOT NULL,
  opsi_c TEXT NOT NULL,
  opsi_d TEXT NOT NULL,
  kunci_jawaban CHAR(1) NOT NULL CHECK (kunci_jawaban IN ('A', 'B', 'C', 'D')),
  poin INTEGER NOT NULL DEFAULT 5,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by INTEGER NULL REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS prepost_results (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  test_type VARCHAR(20) NOT NULL CHECK (test_type IN ('pretest', 'posttest')),
  correct_count INTEGER NOT NULL DEFAULT 0,
  total_questions INTEGER NOT NULL DEFAULT 0,
  score INTEGER NOT NULL DEFAULT 0,
  answers_json TEXT NULL,
  feedback TEXT NULL,
  guru_id INTEGER NULL REFERENCES users(id) ON DELETE SET NULL,
  feedback_at TIMESTAMP NULL,
  submitted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (user_id, test_type)
);
