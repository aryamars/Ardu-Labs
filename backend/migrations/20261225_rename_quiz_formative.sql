-- Rename tabel material_quiz_questions menjadi quiz_formative jika sudah terlanjur dibuat
ALTER TABLE IF EXISTS material_quiz_questions RENAME TO quiz_formative;
