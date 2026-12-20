const express = require("express");
const router = express.Router();

/**
 * Router khusus role Admin.
 * Route utama saat ini dimuat melalui backend/index.js;
 * file ini disiapkan untuk pengelompokan endpoint Admin (Data Guru, Kelas, Siswa, Dashboard).
 */
router.get("/health", (req, res) => {
  res.json({ success: true, module: "admin" });
});

module.exports = router;
