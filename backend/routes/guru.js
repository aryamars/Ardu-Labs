const express = require("express");
const router = express.Router();

/**
 * Router khusus role Guru.
 * Mengelompokkan endpoint Guru (Kelola Materi, Proyek, Kuis Formatif, Pretest/Posttest, Penilaian).
 */
router.get("/health", (req, res) => {
  res.json({ success: true, module: "guru" });
});

module.exports = router;
