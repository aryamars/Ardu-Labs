const express = require("express");
const router = express.Router();

/**
 * Router khusus role Siswa (Eksperimen & Kontrol).
 * Mengelompokkan endpoint Siswa (Mapel, Materi, Kuis, Proyek, Submission, Pretest/Posttest, Nilai).
 */
router.get("/health", (req, res) => {
  res.json({ success: true, module: "siswa" });
});

module.exports = router;
