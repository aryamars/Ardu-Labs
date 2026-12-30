-- =====================================================================
-- ARDU-LABS: Migrasi & Backfill Sinkronisasi Mata Pelajaran (Mapel)
-- Jalankan query ini di Supabase SQL Editor.
-- =====================================================================

-- 1. Pastikan tabel relasi guru pengajar per kelas tersedia
CREATE TABLE IF NOT EXISTS class_teachers (
  id SERIAL PRIMARY KEY,
  class_id INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  guru_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (class_id, guru_id)
);

-- Seed Guru Wali (classes.guru_id) yang sudah ada ke class_teachers
INSERT INTO class_teachers (class_id, guru_id)
SELECT id, guru_id
FROM classes
WHERE guru_id IS NOT NULL
ON CONFLICT (class_id, guru_id) DO NOTHING;

-- 2. Tambahkan kolom mapel pada tabel materials, projects, dan formative_quiz_results
ALTER TABLE materials ADD COLUMN IF NOT EXISTS mapel VARCHAR(120);
ALTER TABLE projects ADD COLUMN IF NOT EXISTS mapel VARCHAR(120);
ALTER TABLE formative_quiz_results ADD COLUMN IF NOT EXISTS mapel VARCHAR(120);

-- 3. Backfill kolom mapel pada materials lama berdasarkan users.mapel dari guru_id
UPDATE materials m
SET mapel = TRIM(u.mapel)
FROM users u
WHERE m.guru_id = u.id
  AND (m.mapel IS NULL OR TRIM(m.mapel) = '')
  AND u.mapel IS NOT NULL
  AND TRIM(u.mapel) <> '';

-- 4. Backfill kolom mapel pada projects lama berdasarkan users.mapel dari guru_id
UPDATE projects p
SET mapel = TRIM(u.mapel)
FROM users u
WHERE p.guru_id = u.id
  AND (p.mapel IS NULL OR TRIM(p.mapel) = '')
  AND u.mapel IS NOT NULL
  AND TRIM(u.mapel) <> '';

-- 5. Indeks untuk mempercepat filter per mapel & per kelas
CREATE INDEX IF NOT EXISTS idx_class_teachers_class_id ON class_teachers (class_id);
CREATE INDEX IF NOT EXISTS idx_class_teachers_guru_id ON class_teachers (guru_id);
CREATE INDEX IF NOT EXISTS idx_materials_mapel_lower ON materials (LOWER(TRIM(COALESCE(mapel, ''))));
CREATE INDEX IF NOT EXISTS idx_projects_mapel_lower ON projects (LOWER(TRIM(COALESCE(mapel, ''))));
CREATE INDEX IF NOT EXISTS idx_formative_quiz_user_mapel ON formative_quiz_results (user_id, LOWER(TRIM(COALESCE(mapel, ''))));

-- Opsional: jika tabel formative_quiz_results memiliki UNIQUE constraint lama
-- pada (user_id, pertemuan) yang mencegah siswa mengerjakan Pertemuan 1
-- pada dua mapel berbeda (mis. DPK TKJ dan RPL), cek dulu nama constraint:
--   SELECT conname FROM pg_constraint WHERE conrelid = 'formative_quiz_results'::regclass;
-- Lalu ganti constraint tersebut dengan:
--   ALTER TABLE formative_quiz_results DROP CONSTRAINT <nama_constraint_lama>;
--   CREATE UNIQUE INDEX IF NOT EXISTS uq_formative_quiz_user_pertemuan_mapel
--     ON formative_quiz_results (user_id, pertemuan, LOWER(TRIM(COALESCE(mapel, ''))));
