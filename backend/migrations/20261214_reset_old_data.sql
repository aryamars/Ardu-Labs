-- Skrip Pembersihan Data Lama (Jalankan di Supabase SQL Editor)
-- Membersihkan materi, proyek, submission, nilai, kuis, dan tes lama tanpa menghapus akun users & classes

TRUNCATE TABLE
  grades,
  submission_members,
  submission,
  material_quiz_questions,
  prepost_results,
  prepost_questions,
  control_test_results,
  materials,
  projects
RESTART IDENTITY CASCADE;

-- Sinkronkan ulang master mata pelajaran (subjects) dari data guru yang aktif saat ini
TRUNCATE TABLE subjects RESTART IDENTITY CASCADE;
INSERT INTO subjects (nama)
SELECT DISTINCT TRIM(mapel)
FROM users
WHERE role = 'guru' AND mapel IS NOT NULL AND TRIM(mapel) <> ''
ON CONFLICT (nama) DO NOTHING;
