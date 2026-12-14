-- Migrasi Master Mata Pelajaran (Subjects) untuk Data Guru & Akses Bersama Mapel
CREATE TABLE IF NOT EXISTS subjects (
  id SERIAL PRIMARY KEY,
  nama VARCHAR(120) NOT NULL UNIQUE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Seed awal dari mapel guru yang sudah ada
INSERT INTO subjects (nama)
SELECT DISTINCT TRIM(mapel)
FROM users
WHERE role = 'guru' AND mapel IS NOT NULL AND TRIM(mapel) <> ''
ON CONFLICT (nama) DO NOTHING;
