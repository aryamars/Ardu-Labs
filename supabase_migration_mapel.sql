-- =====================================================================
-- ARDU-LABS: Migrasi & Backfill Isolasi Data per (class_id + mapel + guru_id)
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

-- 2. Tambahkan kolom mapel & guru_id yang diperlukan untuk isolasi per guru
ALTER TABLE materials ADD COLUMN IF NOT EXISTS mapel VARCHAR(120);
ALTER TABLE projects ADD COLUMN IF NOT EXISTS mapel VARCHAR(120);
ALTER TABLE formative_quiz_results ADD COLUMN IF NOT EXISTS mapel VARCHAR(120);
ALTER TABLE formative_quiz_results ADD COLUMN IF NOT EXISTS guru_id INTEGER REFERENCES users(id) ON DELETE SET NULL;

-- 3. Backfill kolom mapel pada materials lama berdasarkan users.mapel dari guru_id
--    (Aman: hanya mengisi baris yang mapel-nya masih NULL/kosong)
UPDATE materials m
SET mapel = TRIM(u.mapel)
FROM users u
WHERE m.guru_id = u.id
  AND (m.mapel IS NULL OR TRIM(m.mapel) = '')
  AND u.mapel IS NOT NULL
  AND TRIM(u.mapel) <> '';

-- 4. Backfill kolom mapel pada projects lama berdasarkan users.mapel dari guru_id
--    (Aman: hanya mengisi baris yang mapel-nya masih NULL/kosong)
UPDATE projects p
SET mapel = TRIM(u.mapel)
FROM users u
WHERE p.guru_id = u.id
  AND (p.mapel IS NULL OR TRIM(p.mapel) = '')
  AND u.mapel IS NOT NULL
  AND TRIM(u.mapel) <> '';

-- 5. Cek data lama yang guru_id-nya masih NULL (tidak ditimpa otomatis agar aman)
-- SELECT id, judul, class_id, mapel, guru_id FROM materials WHERE guru_id IS NULL;
-- SELECT id, judul, class_id, mapel, guru_id FROM projects WHERE guru_id IS NULL;
-- Jika ingin menetapkan manual setelah memeriksa hasil SELECT di atas:
-- UPDATE materials SET guru_id = <ID_GURU> WHERE id IN (<ID_MATERI>);
-- UPDATE projects  SET guru_id = <ID_GURU> WHERE id IN (<ID_PROYEK>);

-- 6. Indeks komposit untuk mempercepat filter (class_id + mapel + guru_id)
CREATE INDEX IF NOT EXISTS idx_class_teachers_class_id ON class_teachers (class_id);
CREATE INDEX IF NOT EXISTS idx_class_teachers_guru_id ON class_teachers (guru_id);
CREATE INDEX IF NOT EXISTS idx_materials_guru_class_mapel
  ON materials (guru_id, class_id, LOWER(TRIM(COALESCE(mapel, ''))));
CREATE INDEX IF NOT EXISTS idx_projects_guru_class_mapel
  ON projects (guru_id, class_id, LOWER(TRIM(COALESCE(mapel, ''))));
CREATE INDEX IF NOT EXISTS idx_formative_quiz_user_guru_mapel
  ON formative_quiz_results (user_id, guru_id, LOWER(TRIM(COALESCE(mapel, ''))));

-- 7. Opsional: jika formative_quiz_results punya UNIQUE constraint lama
--    pada (user_id, pertemuan), ganti agar siswa dapat mengerjakan Pertemuan 1
--    secara terpisah untuk Guru A (DPK TKJ) maupun Guru B (DPK TKJ):
--    SELECT conname FROM pg_constraint WHERE conrelid = 'formative_quiz_results'::regclass;
--    ALTER TABLE formative_quiz_results DROP CONSTRAINT <nama_constraint_lama>;
--    CREATE UNIQUE INDEX IF NOT EXISTS uq_formative_quiz_user_pertemuan_guru
--      ON formative_quiz_results (user_id, pertemuan, COALESCE(guru_id, 0), LOWER(TRIM(COALESCE(mapel, ''))));
