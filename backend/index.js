require("dotenv").config();
const express = require("express");
const mysql = require("mysql2/promise");
const multer = require("multer");
const cors = require("cors");
const path = require("path");
const fs = require("fs");
const { google } = require("googleapis");
const { PassThrough } = require("stream");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET;

//
// 1. KONFIGURASI DASAR SERVER
//

app.use(cors());
app.use(express.json({ limit: "1mb" }));

const MATERIAL_UPLOAD_DIR = path.join(__dirname, "uploads", "materials");
fs.mkdirSync(MATERIAL_UPLOAD_DIR, { recursive: true });
app.use("/uploads", express.static(path.join(__dirname, "uploads")));

const materialStorage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, MATERIAL_UPLOAD_DIR),
  filename: (req, file, cb) => {
    const safeName = path
      .basename(file.originalname)
      .replace(/[^a-zA-Z0-9._-]/g, "_");
    cb(null, `${Date.now()}_${safeName}`);
  },
});

const materialUpload = multer({
  storage: materialStorage,
  limits: { fileSize: 100 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (file.fieldname === "pdf_file") {
      if (
        file.mimetype === "application/pdf" ||
        file.originalname.toLowerCase().endsWith(".pdf")
      ) {
        return cb(null, true);
      }
      return cb(new Error("File materi PDF harus berformat .pdf"));
    }
    if (file.fieldname === "video_file") {
      if (file.mimetype.startsWith("video/")) {
        return cb(null, true);
      }
      return cb(
        new Error("File video harus berformat video (MP4, WebM, dll.)"),
      );
    }
    cb(null, true);
  },
});

function handleMaterialUpload(req, res, next) {
  const ct = req.headers["content-type"] || "";
  if (!ct.includes("multipart/form-data")) return next();
  materialUpload.fields([
    { name: "pdf_file", maxCount: 1 },
    { name: "video_file", maxCount: 1 },
  ])(req, res, (err) => {
    if (err) {
      return res.status(400).json({ success: false, message: err.message });
    }
    next();
  });
}

const PROFILE_UPLOAD_DIR = path.join(__dirname, "uploads", "profiles");
fs.mkdirSync(PROFILE_UPLOAD_DIR, { recursive: true });

const profileStorage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, PROFILE_UPLOAD_DIR),
  filename: (req, file, cb) => {
    const safeName = path
      .basename(file.originalname)
      .replace(/[^a-zA-Z0-9._-]/g, "_");
    cb(null, `${Date.now()}_${safeName}`);
  },
});

const profileUpload = multer({
  storage: profileStorage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (file.mimetype && file.mimetype.startsWith("image/")) {
      return cb(null, true);
    }
    return cb(
      new Error("Foto profil harus berupa file gambar (JPG, PNG, WebP, dll.)"),
    );
  },
});

function handleProfileUpload(req, res, next) {
  const ct = req.headers["content-type"] || "";
  if (!ct.includes("multipart/form-data")) return next();
  profileUpload.single("foto_profil")(req, res, (err) => {
    if (err) {
      return res.status(400).json({ success: false, message: err.message });
    }
    next();
  });
}

//
// 2. KONEKSI DATABASE MYSQL XAMPP
//

const db = mysql.createPool({
  host: "localhost",
  port: 3306,
  user: "root",
  password: "",
  database: "ardulabs_db",
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
});

//
// 3. GOOGLE DRIVE API
//

const KEYFILEPATH = path.join(__dirname, "credentials.json");

const SCOPES = ["https://www.googleapis.com/auth/drive.file"];

const auth = new google.auth.GoogleAuth({
  keyFile: KEYFILEPATH,
  scopes: SCOPES,
});

const drive = google.drive({
  version: "v3",
  auth,
});

// ID folder Google Drive milik Ardu-Labs
const GOOGLE_DRIVE_FOLDER_ID = "1mNKx4sKUAtrjYLDyu1LORLEiBtPjYi_d";

//
// 4. KONFIGURASI UPLOAD FILE
//

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 20 * 1024 * 1024,
  },
});

//
// 5. TEST BACKEND DAN DATABASE
//

app.get("/api/health", async (req, res) => {
  try {
    await db.query("SELECT 1");

    const [tables] = await db.query("SHOW TABLES");

    const tableNames = tables.map((row) => Object.values(row)[0]);

    res.status(200).json({
      success: true,
      message: "Backend aktif dan MySQL terhubung.",
      database: "ardulabs_db",
      tableCount: tableNames.length,
      tables: tableNames,
    });
  } catch (error) {
    console.error("Database error:", error.message);

    res.status(500).json({
      success: false,
      message: "Koneksi database gagal.",
      error: error.message,
    });
  }
});

//
// 6. AUTENTIKASI LOGIN ARDU-LABS
//

app.post("/api/auth/login", async (req, res) => {
  try {
    const { username, password } = req.body;

    // Validasi input
    if (!username || !password) {
      return res.status(400).json({
        success: false,
        message: "Username dan password wajib diisi.",
      });
    }

    if (!JWT_SECRET) {
      return res.status(500).json({
        success: false,
        message: "Konfigurasi JWT_SECRET belum tersedia.",
      });
    }

    // Cari akun berdasarkan username
    const [users] = await db.execute(
      `SELECT id, username, password_hash, role, nama, email, nip, nis, mapel, foto_profil
             FROM users
             WHERE username = ?
             LIMIT 1`,
      [username.trim()],
    );

    if (users.length === 0) {
      return res.status(401).json({
        success: false,
        message: "Username atau password salah.",
      });
    }

    const user = users[0];

    // Verifikasi password menggunakan bcrypt
    const passwordValid = await bcrypt.compare(password, user.password_hash);

    if (!passwordValid) {
      return res.status(401).json({
        success: false,
        message: "Username atau password salah.",
      });
    }

    // Ambil info kelas & kelompok penelitian jika peran adalah siswa
    let studentInfo = null;
    if (user.role === "siswa") {
      const [classInfo] = await db.execute(
        `SELECT c.id AS class_id, c.nama AS nama_kelas, c.kelompok
         FROM class_members cm
         JOIN classes c ON cm.class_id = c.id
         WHERE cm.siswa_id = ?
         LIMIT 1`,
        [user.id],
      );
      if (classInfo.length > 0) {
        studentInfo = classInfo[0];
      }
    }

    // Buat token autentikasi
    const token = jwt.sign(
      {
        id: user.id,
        username: user.username,
        role: user.role,
        class_id: studentInfo ? studentInfo.class_id : null,
        kelompok: studentInfo ? studentInfo.kelompok : null,
      },
      JWT_SECRET,
      {
        expiresIn: "8h",
      },
    );

    return res.status(200).json({
      success: true,
      message: "Login berhasil.",
      token: token,
      user: {
        id: user.id,
        username: user.username,
        nama: user.nama,
        email: user.email,
        role: user.role,
        nip: user.nip || null,
        nis: user.nis || null,
        mapel: user.mapel || null,
        foto_profil: user.foto_profil || null,
        class_id: studentInfo ? studentInfo.class_id : null,
        nama_kelas: studentInfo ? studentInfo.nama_kelas : null,
        kelompok: studentInfo ? studentInfo.kelompok : null,
      },
    });
  } catch (error) {
    console.error("Login error:", error);

    return res.status(500).json({
      success: false,
      message: "Terjadi kesalahan pada server.",
    });
  }
});
//
// MIDDLEWARE AUTENTIKASI JWT
//

function authenticateToken(req, res, next) {
  const authHeader = req.headers.authorization;

  const token = authHeader && authHeader.split(" ")[1];

  if (!token) {
    return res.status(401).json({
      success: false,
      message: "Token autentikasi tidak ditemukan.",
    });
  }

  try {
    req.user = jwt.verify(token, JWT_SECRET);

    next();
  } catch (error) {
    return res.status(403).json({
      success: false,
      message: "Token tidak valid atau sudah kedaluwarsa.",
    });
  }
}

function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: "Akses ditolak. Anda tidak memiliki izin.",
      });
    }

    next();
  };
}
//
// CEK IDENTITAS PENGGUNA LOGIN
//

app.get("/api/auth/me", authenticateToken, async (req, res) => {
  try {
    const [users] = await db.execute(
      `SELECT id, username, nama, email, role, nip, nis, mapel, foto_profil
             FROM users
             WHERE id = ?
             LIMIT 1`,
      [req.user.id],
    );

    if (users.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Pengguna tidak ditemukan.",
      });
    }

    const userData = users[0];
    let studentInfo = null;
    if (userData.role === "siswa") {
      const [classInfo] = await db.execute(
        `SELECT c.id AS class_id, c.nama AS nama_kelas, c.kelompok
         FROM class_members cm
         JOIN classes c ON cm.class_id = c.id
         WHERE cm.siswa_id = ?
         LIMIT 1`,
        [userData.id],
      );
      if (classInfo.length > 0) {
        studentInfo = classInfo[0];
      }
    }

    return res.json({
      success: true,
      user: {
        ...userData,
        class_id: studentInfo ? studentInfo.class_id : null,
        nama_kelas: studentInfo ? studentInfo.nama_kelas : null,
        kelompok: studentInfo ? studentInfo.kelompok : null,
      },
    });
  } catch (error) {
    console.error("Auth verification error:", error);

    return res.status(500).json({
      success: false,
      message: "Gagal memverifikasi pengguna.",
    });
  }
});

// PUT: Ubah profil pribadi (nama, username, email, password, foto_profil)
app.put(
  "/api/auth/profile",
  authenticateToken,
  handleProfileUpload,
  async (req, res) => {
    try {
      const body = req.body || {};
      const [users] = await db.execute(
        `SELECT id, username, password_hash, role, nama, email, nip, nis, mapel, foto_profil
         FROM users WHERE id = ? LIMIT 1`,
        [req.user.id],
      );

      if (users.length === 0) {
        return res.status(404).json({
          success: false,
          message: "Pengguna tidak ditemukan.",
        });
      }

      const currentUser = users[0];
      const nama = String(body.nama ?? currentUser.nama ?? "").trim();
      const username = String(
        body.username ?? currentUser.username ?? "",
      ).trim();
      const email =
        body.email !== undefined
          ? String(body.email || "").trim() || null
          : currentUser.email;
      const currentPassword = String(body.current_password || "");
      const newPassword = String(body.new_password || "");

      if (!nama) {
        return res.status(400).json({
          success: false,
          message: "Nama lengkap wajib diisi.",
        });
      }

      if (!username) {
        return res.status(400).json({
          success: false,
          message: "Username wajib diisi.",
        });
      }

      if (username !== currentUser.username) {
        const [dupUser] = await db.execute(
          `SELECT id FROM users WHERE username = ? AND id != ? LIMIT 1`,
          [username, currentUser.id],
        );
        if (dupUser.length > 0) {
          return res.status(409).json({
            success: false,
            message: "Username tersebut sudah digunakan oleh akun lain.",
          });
        }
      }

      let passwordHash = currentUser.password_hash;
      if (newPassword) {
        if (newPassword.length < 4) {
          return res.status(400).json({
            success: false,
            message: "Password baru minimal 4 karakter.",
          });
        }
        if (!currentPassword) {
          return res.status(400).json({
            success: false,
            message: "Masukkan password saat ini untuk mengubah password.",
          });
        }
        const validOld = await bcrypt.compare(
          currentPassword,
          currentUser.password_hash,
        );
        if (!validOld) {
          return res.status(400).json({
            success: false,
            message: "Password saat ini tidak sesuai.",
          });
        }
        passwordHash = await bcrypt.hash(newPassword, 10);
      }

      let fotoProfil = currentUser.foto_profil;
      if (req.file) {
        fotoProfil = `/uploads/profiles/${req.file.filename}`;
      } else if (body.clear_foto === "true") {
        fotoProfil = null;
      }

      await db.execute(
        `UPDATE users
         SET nama = ?, username = ?, email = ?, password_hash = ?, foto_profil = ?
         WHERE id = ?`,
        [nama, username, email, passwordHash, fotoProfil, currentUser.id],
      );

      let studentInfo = null;
      if (currentUser.role === "siswa") {
        const [classInfo] = await db.execute(
          `SELECT c.id AS class_id, c.nama AS nama_kelas, c.kelompok
           FROM class_members cm
           JOIN classes c ON cm.class_id = c.id
           WHERE cm.siswa_id = ? LIMIT 1`,
          [currentUser.id],
        );
        if (classInfo.length > 0) studentInfo = classInfo[0];
      }

      return res.json({
        success: true,
        message: "Profil berhasil diperbarui.",
        user: {
          id: currentUser.id,
          username,
          nama,
          email,
          role: currentUser.role,
          nip: currentUser.nip || null,
          nis: currentUser.nis || null,
          mapel: currentUser.mapel || null,
          foto_profil: fotoProfil || null,
          class_id: studentInfo ? studentInfo.class_id : null,
          nama_kelas: studentInfo ? studentInfo.nama_kelas : null,
          kelompok: studentInfo ? studentInfo.kelompok : null,
        },
      });
    } catch (error) {
      console.error("Update own profile error:", error);
      return res.status(500).json({
        success: false,
        message: "Gagal memperbarui profil.",
      });
    }
  },
);
//
// 7. API MANAJEMEN DATA GURU
//

// GET: Mengambil seluruh data Guru
app.get(
  "/api/admin/guru",
  authenticateToken,
  requireRole("admin"),
  async (req, res) => {
    try {
      const [gurus] = await db.execute(
        `SELECT id, username, nama, nip, email, mapel, foto_profil
                 FROM users
                 WHERE role = 'guru'
                 ORDER BY nama ASC`,
      );

      return res.status(200).json({
        success: true,
        total: gurus.length,
        data: gurus,
      });
    } catch (error) {
      console.error("Get guru error:", error);

      return res.status(500).json({
        success: false,
        message: "Gagal mengambil data Guru.",
      });
    }
  },
);

// POST: Menambahkan akun Guru baru
app.post(
  "/api/admin/guru",
  authenticateToken,
  requireRole("admin"),
  async (req, res) => {
    try {
      const nama = String(req.body.nama || "").trim();
      const nip = String(req.body.nip || "").trim();
      const email = String(req.body.email || "").trim() || null;
      const mapel = String(req.body.mapel || "").trim();

      // Validasi input
      if (!nama || !nip || !mapel) {
        return res.status(400).json({
          success: false,
          message: "Nama, NIP, dan mata pelajaran wajib diisi.",
        });
      }

      // Periksa apakah NIP sudah digunakan
      const [existingGuru] = await db.execute(
        `SELECT id FROM users
                 WHERE nip = ? AND role = 'guru'
                 LIMIT 1`,
        [nip],
      );

      if (existingGuru.length > 0) {
        return res.status(409).json({
          success: false,
          message: "NIP tersebut sudah terdaftar.",
        });
      }

      // Membuat username dari nama Guru
      let baseUsername = nama
        .normalize("NFKD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, ".")
        .replace(/^\.|\.$/g, "");

      if (!baseUsername) {
        baseUsername = "guru";
      }

      // Memastikan username tidak bentrok
      let username = baseUsername;
      let counter = 1;

      while (true) {
        const [existingUsername] = await db.execute(
          `SELECT id FROM users
                     WHERE username = ?
                     LIMIT 1`,
          [username],
        );

        if (existingUsername.length === 0) {
          break;
        }

        username = `${baseUsername}${counter}`;
        counter++;
      }

      // Password awal menggunakan NIP
      const passwordHash = await bcrypt.hash(nip, 10);

      // Simpan akun Guru ke MySQL
      const [result] = await db.execute(
        `INSERT INTO users
                 (username, password_hash, role, nama, email, nip, mapel)
                 VALUES (?, ?, 'guru', ?, ?, ?, ?)`,
        [username, passwordHash, nama, email, nip, mapel],
      );

      return res.status(201).json({
        success: true,
        message: "Akun Guru berhasil dibuat.",
        data: {
          id: result.insertId,
          nama: nama,
          nip: nip,
          email: email,
          mapel: mapel,
          username: username,
          password_awal: nip,
        },
      });
    } catch (error) {
      console.error("Create guru error:", error);

      if (error.code === "ER_DUP_ENTRY") {
        return res.status(409).json({
          success: false,
          message: "Data Guru sudah terdaftar atau terjadi duplikasi.",
        });
      }

      return res.status(500).json({
        success: false,
        message: "Gagal membuat akun Guru.",
      });
    }
  },
);
// PUT: Mengubah data Guru (termasuk foto_profil & reset password opsional)
app.put(
  "/api/admin/guru/:id",
  authenticateToken,
  requireRole("admin"),
  handleProfileUpload,
  async (req, res) => {
    try {
      const id = Number(req.params.id);
      const body = req.body || {};
      const nama = String(body.nama || "").trim();
      const nip = String(body.nip || "").trim();
      const email = String(body.email || "").trim() || null;
      const mapel = String(body.mapel || "").trim();
      const newPassword = String(body.password || "");

      if (!Number.isInteger(id) || id < 1) {
        return res.status(400).json({
          success: false,
          message: "ID Guru tidak valid.",
        });
      }

      if (!nama || !nip || !mapel) {
        return res.status(400).json({
          success: false,
          message: "Nama, NIP, dan mata pelajaran wajib diisi.",
        });
      }

      const [guru] = await db.execute(
        `SELECT id, foto_profil, password_hash FROM users
                 WHERE id = ? AND role = 'guru'
                 LIMIT 1`,
        [id],
      );

      if (guru.length === 0) {
        return res.status(404).json({
          success: false,
          message: "Data Guru tidak ditemukan.",
        });
      }

      const [nipCheck] = await db.execute(
        `SELECT id FROM users
                 WHERE nip = ? AND id != ?
                 LIMIT 1`,
        [nip, id],
      );

      if (nipCheck.length > 0) {
        return res.status(409).json({
          success: false,
          message: "NIP sudah digunakan oleh akun lain.",
        });
      }

      let fotoProfil = guru[0].foto_profil;
      if (req.file) {
        fotoProfil = `/uploads/profiles/${req.file.filename}`;
      } else if (body.clear_foto === "true") {
        fotoProfil = null;
      }

      let passwordHash = guru[0].password_hash;
      if (newPassword) {
        if (newPassword.length < 4) {
          return res.status(400).json({
            success: false,
            message: "Password baru minimal 4 karakter.",
          });
        }
        passwordHash = await bcrypt.hash(newPassword, 10);
      }

      await db.execute(
        `UPDATE users
                 SET nama = ?, nip = ?, email = ?, mapel = ?, foto_profil = ?, password_hash = ?
                 WHERE id = ? AND role = 'guru'`,
        [nama, nip, email, mapel, fotoProfil, passwordHash, id],
      );

      return res.json({
        success: true,
        message: "Data Guru berhasil diperbarui.",
      });
    } catch (error) {
      console.error("Update guru error:", error);

      return res.status(500).json({
        success: false,
        message: "Gagal memperbarui data Guru.",
      });
    }
  },
);
// DELETE: Menghapus akun Guru
app.delete(
  "/api/admin/guru/:id",
  authenticateToken,
  requireRole("admin"),
  async (req, res) => {
    try {
      const id = Number(req.params.id);

      if (!Number.isInteger(id) || id < 1) {
        return res.status(400).json({
          success: false,
          message: "ID Guru tidak valid.",
        });
      }

      const [guru] = await db.execute(
        `SELECT id, nama FROM users
                 WHERE id = ? AND role = 'guru'
                 LIMIT 1`,
        [id],
      );

      if (guru.length === 0) {
        return res.status(404).json({
          success: false,
          message: "Data Guru tidak ditemukan.",
        });
      }

      await db.execute(
        `DELETE FROM users
                 WHERE id = ? AND role = 'guru'`,
        [id],
      );

      return res.json({
        success: true,
        message: `Akun Guru ${guru[0].nama} berhasil dihapus.`,
      });
    } catch (error) {
      console.error("Delete guru error:", error);

      return res.status(500).json({
        success: false,
        message: "Gagal menghapus akun Guru.",
      });
    }
  },
);

//
// API MANAJEMEN DATA SISWA
//

// GET: Mengambil daftar kelas untuk pilihan form Siswa
app.get(
  "/api/admin/siswa/kelas",
  authenticateToken,
  requireRole("admin"),
  async (req, res) => {
    try {
      const [kelas] = await db.execute(
        `SELECT id, nama, kelompok
                 FROM classes
                 ORDER BY nama ASC`,
      );

      return res.json({
        success: true,
        data: kelas,
      });
    } catch (error) {
      console.error("Get kelas siswa error:", error);

      return res.status(500).json({
        success: false,
        message: "Gagal mengambil daftar kelas.",
      });
    }
  },
);

// GET: Mengambil seluruh data Siswa
app.get(
  "/api/admin/siswa",
  authenticateToken,
  requireRole("admin"),
  async (req, res) => {
    try {
      const [siswa] = await db.execute(
        `SELECT
                    u.id,
                    u.nama,
                    u.nis,
                    u.email,
                    u.username,
                    u.foto_profil,
                    cm.class_id,
                    c.nama AS kelas,
                    c.kelompok
                 FROM users u
                 LEFT JOIN class_members cm
                    ON cm.siswa_id = u.id
                 LEFT JOIN classes c
                    ON c.id = cm.class_id
                 WHERE u.role = 'siswa'
                 ORDER BY u.nama ASC`,
      );

      return res.json({
        success: true,
        total: siswa.length,
        data: siswa,
      });
    } catch (error) {
      console.error("Get siswa error:", error);

      return res.status(500).json({
        success: false,
        message: "Gagal mengambil data Siswa.",
      });
    }
  },
);

// POST: Menambahkan akun Siswa baru
app.post(
  "/api/admin/siswa",
  authenticateToken,
  requireRole("admin"),
  async (req, res) => {
    const connection = await db.getConnection();

    try {
      const nama = String(req.body.nama || "").trim();
      const nis = String(req.body.nis || "").trim();
      const classId = Number(req.body.class_id);

      if (!nama || !nis || !Number.isInteger(classId) || classId < 1) {
        return res.status(400).json({
          success: false,
          message: "Nama, NIS, dan kelas wajib diisi.",
        });
      }

      const [existingNis] = await connection.execute(
        `SELECT id FROM users
                 WHERE nis = ?
                 LIMIT 1`,
        [nis],
      );

      if (existingNis.length > 0) {
        return res.status(409).json({
          success: false,
          message: "NIS tersebut sudah terdaftar.",
        });
      }

      const [kelas] = await connection.execute(
        `SELECT id, nama, kelompok
                 FROM classes
                 WHERE id = ?
                 LIMIT 1`,
        [classId],
      );

      if (kelas.length === 0) {
        return res.status(404).json({
          success: false,
          message: "Kelas yang dipilih tidak ditemukan.",
        });
      }

      let baseUsername = nama
        .normalize("NFKD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, ".")
        .replace(/^\.|\.$/g, "");

      if (!baseUsername) {
        baseUsername = "siswa";
      }

      let username = baseUsername;
      let counter = 1;

      while (true) {
        const [existingUsername] = await connection.execute(
          `SELECT id FROM users
                     WHERE username = ?
                     LIMIT 1`,
          [username],
        );

        if (existingUsername.length === 0) {
          break;
        }

        username = `${baseUsername}${counter}`;
        counter++;
      }

      // Password awal menggunakan NIS
      const passwordHash = await bcrypt.hash(nis, 10);

      await connection.beginTransaction();

      const [result] = await connection.execute(
        `INSERT INTO users
                 (username, password_hash, role, nama, nis)
                 VALUES (?, ?, 'siswa', ?, ?)`,
        [username, passwordHash, nama, nis],
      );

      await connection.execute(
        `INSERT INTO class_members
                 (class_id, siswa_id)
                 VALUES (?, ?)`,
        [classId, result.insertId],
      );

      await connection.commit();

      return res.status(201).json({
        success: true,
        message: "Akun Siswa berhasil dibuat.",
        data: {
          id: result.insertId,
          nama,
          nis,
          username,
          class_id: classId,
          kelas: kelas[0].nama,
          kelompok: kelas[0].kelompok,
          password_awal: nis,
        },
      });
    } catch (error) {
      await connection.rollback();

      console.error("Create siswa error:", error);

      if (error.code === "ER_DUP_ENTRY") {
        return res.status(409).json({
          success: false,
          message: "NIS atau username sudah digunakan.",
        });
      }

      return res.status(500).json({
        success: false,
        message: "Gagal membuat akun Siswa.",
      });
    } finally {
      connection.release();
    }
  },
);

// PUT: Mengubah data Siswa (termasuk email, foto_profil & reset password opsional)
app.put(
  "/api/admin/siswa/:id",
  authenticateToken,
  requireRole("admin"),
  handleProfileUpload,
  async (req, res) => {
    const connection = await db.getConnection();

    try {
      const id = Number(req.params.id);
      const body = req.body || {};
      const nama = String(body.nama || "").trim();
      const nis = String(body.nis || "").trim();
      const email =
        body.email !== undefined
          ? String(body.email || "").trim() || null
          : undefined;
      const classId = Number(body.class_id);
      const newPassword = String(body.password || "");

      if (!Number.isInteger(id) || id < 1) {
        return res.status(400).json({
          success: false,
          message: "ID Siswa tidak valid.",
        });
      }

      if (!nama || !nis || !Number.isInteger(classId) || classId < 1) {
        return res.status(400).json({
          success: false,
          message: "Nama, NIS, dan kelas wajib diisi.",
        });
      }

      const [siswa] = await connection.execute(
        `SELECT id, email, foto_profil, password_hash FROM users
                 WHERE id = ? AND role = 'siswa'
                 LIMIT 1`,
        [id],
      );

      if (siswa.length === 0) {
        return res.status(404).json({
          success: false,
          message: "Data Siswa tidak ditemukan.",
        });
      }

      const [nisCheck] = await connection.execute(
        `SELECT id FROM users
                 WHERE nis = ? AND id != ?
                 LIMIT 1`,
        [nis, id],
      );

      if (nisCheck.length > 0) {
        return res.status(409).json({
          success: false,
          message: "NIS sudah digunakan oleh akun lain.",
        });
      }

      const [kelas] = await connection.execute(
        `SELECT id FROM classes
                 WHERE id = ?
                 LIMIT 1`,
        [classId],
      );

      if (kelas.length === 0) {
        return res.status(404).json({
          success: false,
          message: "Kelas yang dipilih tidak ditemukan.",
        });
      }

      let fotoProfil = siswa[0].foto_profil;
      if (req.file) {
        fotoProfil = `/uploads/profiles/${req.file.filename}`;
      } else if (body.clear_foto === "true") {
        fotoProfil = null;
      }

      let passwordHash = siswa[0].password_hash;
      if (newPassword) {
        if (newPassword.length < 4) {
          return res.status(400).json({
            success: false,
            message: "Password baru minimal 4 karakter.",
          });
        }
        passwordHash = await bcrypt.hash(newPassword, 10);
      }

      const finalEmail = email !== undefined ? email : siswa[0].email;

      await connection.beginTransaction();

      await connection.execute(
        `UPDATE users
                 SET nama = ?, nis = ?, email = ?, foto_profil = ?, password_hash = ?
                 WHERE id = ? AND role = 'siswa'`,
        [nama, nis, finalEmail, fotoProfil, passwordHash, id],
      );

      // Satu siswa diasumsikan hanya memiliki satu kelas
      await connection.execute(
        `DELETE FROM class_members
                 WHERE siswa_id = ?`,
        [id],
      );

      await connection.execute(
        `INSERT INTO class_members
                 (class_id, siswa_id)
                 VALUES (?, ?)`,
        [classId, id],
      );

      await connection.commit();

      return res.json({
        success: true,
        message: "Data Siswa berhasil diperbarui.",
      });
    } catch (error) {
      await connection.rollback();

      console.error("Update siswa error:", error);

      if (error.code === "ER_DUP_ENTRY") {
        return res.status(409).json({
          success: false,
          message: "Data Siswa mengalami duplikasi.",
        });
      }

      return res.status(500).json({
        success: false,
        message: "Gagal memperbarui data Siswa.",
      });
    } finally {
      connection.release();
    }
  },
);

// DELETE: Menghapus akun Siswa
app.delete(
  "/api/admin/siswa/:id",
  authenticateToken,
  requireRole("admin"),
  async (req, res) => {
    try {
      const id = Number(req.params.id);

      if (!Number.isInteger(id) || id < 1) {
        return res.status(400).json({
          success: false,
          message: "ID Siswa tidak valid.",
        });
      }

      const [siswa] = await db.execute(
        `SELECT id, nama
                 FROM users
                 WHERE id = ? AND role = 'siswa'
                 LIMIT 1`,
        [id],
      );

      if (siswa.length === 0) {
        return res.status(404).json({
          success: false,
          message: "Data Siswa tidak ditemukan.",
        });
      }

      // Lindungi riwayat pengumpulan dan penilaian tugas
      const [submissions] = await db.execute(
        `SELECT COUNT(*) AS total
                 FROM submission
                 WHERE user_id = ?`,
        [id],
      );

      if (Number(submissions[0].total) > 0) {
        return res.status(409).json({
          success: false,
          message:
            "Siswa tidak dapat dihapus karena sudah memiliki riwayat pengumpulan tugas atau penilaian.",
        });
      }

      await db.execute(
        `DELETE FROM users
                 WHERE id = ? AND role = 'siswa'`,
        [id],
      );

      return res.json({
        success: true,
        message: `Akun Siswa ${siswa[0].nama} berhasil dihapus.`,
      });
    } catch (error) {
      console.error("Delete siswa error:", error);

      return res.status(500).json({
        success: false,
        message: "Gagal menghapus akun Siswa.",
      });
    }
  },
);

/* 
   API MANAJEMEN DATA KELAS
 */

// GET: Mengambil seluruh data kelas
app.get(
  "/api/admin/kelas",
  authenticateToken,
  requireRole("admin"),
  async (req, res) => {
    try {
      const [kelas] = await db.execute(`
                SELECT
                    c.id,
                    c.nama,
                    c.kelompok,
                    c.guru_id,
                    c.mapel,
                    c.kapasitas,
                    u.nama AS nama_guru,
                    COUNT(cm.id) AS jumlah_siswa
                FROM classes c
                LEFT JOIN users u ON c.guru_id = u.id
                LEFT JOIN class_members cm ON c.id = cm.class_id
                GROUP BY
                    c.id,
                    c.nama,
                    c.kelompok,
                    c.guru_id,
                    c.mapel,
                    c.kapasitas,
                    u.nama
                ORDER BY c.nama ASC
            `);

      return res.json({
        success: true,
        total: kelas.length,
        data: kelas,
      });
    } catch (error) {
      console.error("Get kelas error:", error);

      return res.status(500).json({
        success: false,
        message: "Gagal mengambil data kelas.",
      });
    }
  },
);

// GET: Mengambil daftar Guru untuk dropdown
app.get(
  "/api/admin/kelas/guru",
  authenticateToken,
  requireRole("admin"),
  async (req, res) => {
    try {
      const [guru] = await db.execute(`
                SELECT id, nama, mapel
                FROM users
                WHERE role = 'guru'
                ORDER BY nama ASC
            `);

      return res.json({
        success: true,
        data: guru,
      });
    } catch (error) {
      console.error("Get guru kelas error:", error);

      return res.status(500).json({
        success: false,
        message: "Gagal mengambil daftar Guru.",
      });
    }
  },
);

// POST: Menambahkan kelas
app.post(
  "/api/admin/kelas",
  authenticateToken,
  requireRole("admin"),
  async (req, res) => {
    try {
      const nama = String(req.body.nama || "").trim();
      const kelompok = String(req.body.kelompok || "").trim();
      const guru_id = req.body.guru_id ? Number(req.body.guru_id) : null;
      const mapel = String(req.body.mapel || "").trim();
      const kapasitas = Number(req.body.kapasitas);

      if (
        !nama ||
        !["Eksperimen", "Kontrol"].includes(kelompok) ||
        !mapel ||
        !Number.isInteger(kapasitas) ||
        kapasitas < 1
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Periksa kembali nama, kelompok, mata pelajaran, dan kapasitas kelas.",
        });
      }

      if (guru_id !== null && (!Number.isInteger(guru_id) || guru_id < 1)) {
        return res.status(400).json({
          success: false,
          message: "Guru pengampu tidak valid.",
        });
      }

      if (guru_id !== null) {
        const [guru] = await db.execute(
          `SELECT id FROM users
                     WHERE id = ? AND role = 'guru'
                     LIMIT 1`,
          [guru_id],
        );

        if (!guru.length) {
          return res.status(404).json({
            success: false,
            message: "Guru pengampu tidak ditemukan.",
          });
        }
      }

      const [existing] = await db.execute(
        `SELECT id FROM classes
                 WHERE nama = ?
                 LIMIT 1`,
        [nama],
      );

      if (existing.length) {
        return res.status(409).json({
          success: false,
          message: "Nama kelas tersebut sudah digunakan.",
        });
      }

      const [result] = await db.execute(
        `INSERT INTO classes
                 (nama, kelompok, guru_id, mapel, kapasitas)
                 VALUES (?, ?, ?, ?, ?)`,
        [nama, kelompok, guru_id, mapel, kapasitas],
      );

      return res.status(201).json({
        success: true,
        message: "Kelas berhasil ditambahkan.",
        data: {
          id: result.insertId,
          nama,
          kelompok,
          guru_id,
          mapel,
          kapasitas,
        },
      });
    } catch (error) {
      console.error("Create kelas error:", error);

      if (error.code === "ER_DUP_ENTRY") {
        return res.status(409).json({
          success: false,
          message: "Nama kelas sudah digunakan.",
        });
      }

      return res.status(500).json({
        success: false,
        message: "Gagal menambahkan kelas.",
      });
    }
  },
);

// PUT: Mengubah data kelas
app.put(
  "/api/admin/kelas/:id",
  authenticateToken,
  requireRole("admin"),
  async (req, res) => {
    try {
      const id = Number(req.params.id);
      const nama = String(req.body.nama || "").trim();
      const kelompok = String(req.body.kelompok || "").trim();
      const guru_id = req.body.guru_id ? Number(req.body.guru_id) : null;
      const mapel = String(req.body.mapel || "").trim();
      const kapasitas = Number(req.body.kapasitas);

      if (!Number.isInteger(id) || id < 1) {
        return res.status(400).json({
          success: false,
          message: "ID kelas tidak valid.",
        });
      }

      if (
        !nama ||
        !["Eksperimen", "Kontrol"].includes(kelompok) ||
        !mapel ||
        !Number.isInteger(kapasitas) ||
        kapasitas < 1
      ) {
        return res.status(400).json({
          success: false,
          message: "Periksa kembali data kelas.",
        });
      }

      const [kelas] = await db.execute(
        `SELECT id FROM classes WHERE id = ? LIMIT 1`,
        [id],
      );

      if (!kelas.length) {
        return res.status(404).json({
          success: false,
          message: "Kelas tidak ditemukan.",
        });
      }

      const [duplicate] = await db.execute(
        `SELECT id FROM classes
                 WHERE nama = ? AND id != ?
                 LIMIT 1`,
        [nama, id],
      );

      if (duplicate.length) {
        return res.status(409).json({
          success: false,
          message: "Nama kelas sudah digunakan.",
        });
      }

      if (guru_id !== null) {
        if (!Number.isInteger(guru_id) || guru_id < 1) {
          return res.status(400).json({
            success: false,
            message: "Guru pengampu tidak valid.",
          });
        }

        const [guru] = await db.execute(
          `SELECT id FROM users
                     WHERE id = ? AND role = 'guru'
                     LIMIT 1`,
          [guru_id],
        );

        if (!guru.length) {
          return res.status(404).json({
            success: false,
            message: "Guru pengampu tidak ditemukan.",
          });
        }
      }

      const [members] = await db.execute(
        `SELECT COUNT(*) AS total
                 FROM class_members
                 WHERE class_id = ?`,
        [id],
      );

      if (kapasitas < Number(members[0].total)) {
        return res.status(400).json({
          success: false,
          message: `Kapasitas tidak boleh kurang dari jumlah siswa saat ini (${members[0].total}).`,
        });
      }

      await db.execute(
        `UPDATE classes
                 SET nama = ?,
                     kelompok = ?,
                     guru_id = ?,
                     mapel = ?,
                     kapasitas = ?
                 WHERE id = ?`,
        [nama, kelompok, guru_id, mapel, kapasitas, id],
      );

      return res.json({
        success: true,
        message: "Data kelas berhasil diperbarui.",
      });
    } catch (error) {
      console.error("Update kelas error:", error);

      return res.status(500).json({
        success: false,
        message: "Gagal memperbarui data kelas.",
      });
    }
  },
);

// DELETE: Menghapus kelas
app.delete(
  "/api/admin/kelas/:id",
  authenticateToken,
  requireRole("admin"),
  async (req, res) => {
    try {
      const id = Number(req.params.id);

      if (!Number.isInteger(id) || id < 1) {
        return res.status(400).json({
          success: false,
          message: "ID kelas tidak valid.",
        });
      }

      const [kelas] = await db.execute(
        `SELECT id, nama FROM classes
                 WHERE id = ?
                 LIMIT 1`,
        [id],
      );

      if (!kelas.length) {
        return res.status(404).json({
          success: false,
          message: "Kelas tidak ditemukan.",
        });
      }

      await db.execute(`DELETE FROM classes WHERE id = ?`, [id]);

      return res.json({
        success: true,
        message: `Kelas ${kelas[0].nama} berhasil dihapus.`,
      });
    } catch (error) {
      console.error("Delete kelas error:", error);

      return res.status(500).json({
        success: false,
        message: "Gagal menghapus kelas.",
      });
    }
  },
);

//
// 8. MANAJEMEN MATERI PEMBELAJARAN (MATERIALS)
//

// GET: Opsi kelas untuk pengisian materi guru/admin
app.get(
  "/api/materials/kelas-options",
  authenticateToken,
  requireRole("guru", "admin"),
  async (req, res) => {
    try {
      let query = `
        SELECT id, nama, kelompok, kapasitas
        FROM classes
      `;
      const params = [];

      if (req.user.role === "guru") {
        query += ` WHERE guru_id = ? OR guru_id IS NULL`;
        params.push(req.user.id);
      }

      query += ` ORDER BY nama ASC`;

      const [classes] = await db.execute(query, params);

      return res.status(200).json({
        success: true,
        data: classes,
      });
    } catch (error) {
      console.error("Get materials kelas options error:", error);
      return res.status(500).json({
        success: false,
        message: "Gagal mengambil opsi kelas untuk materi.",
      });
    }
  },
);

// GET: Mengambil daftar materi berdasarkan peran pengguna
// Admin: melihat semua materi
// Guru: melihat materi miliknya
// Siswa eksperimen: melihat materi sesuai kelasnya
// Siswa kontrol: ditolak aksesnya (403)
app.get("/api/materials", authenticateToken, async (req, res) => {
  try {
    const role = req.user.role;

    if (role === "admin") {
      const [materials] = await db.execute(`
        SELECT m.id, m.judul, m.pertemuan, m.tahap_pjbl, m.level_kognitif, m.deskripsi, m.konten,
               m.video_url, m.pdf_url,
               m.guru_id, u.nama AS nama_guru, m.class_id, c.nama AS nama_kelas, c.kelompok AS kelompok_kelas,
               m.created_at, m.updated_at
        FROM materials m
        LEFT JOIN users u ON m.guru_id = u.id
        LEFT JOIN classes c ON m.class_id = c.id
        ORDER BY m.pertemuan ASC, m.id ASC
      `);

      return res.status(200).json({
        success: true,
        total: materials.length,
        data: materials,
      });
    }

    if (role === "guru") {
      const [materials] = await db.execute(
        `
        SELECT m.id, m.judul, m.pertemuan, m.tahap_pjbl, m.level_kognitif, m.deskripsi, m.konten,
               m.video_url, m.pdf_url,
               m.guru_id, u.nama AS nama_guru, m.class_id, c.nama AS nama_kelas, c.kelompok AS kelompok_kelas,
               m.created_at, m.updated_at
        FROM materials m
        LEFT JOIN users u ON m.guru_id = u.id
        LEFT JOIN classes c ON m.class_id = c.id
        WHERE m.guru_id = ?
        ORDER BY m.pertemuan ASC, m.id ASC
      `,
        [req.user.id],
      );

      return res.status(200).json({
        success: true,
        total: materials.length,
        data: materials,
      });
    }

    if (role === "siswa") {
      // Ambil informasi kelas siswa
      const [classInfo] = await db.execute(
        `
        SELECT cm.class_id, c.nama AS nama_kelas, c.kelompok
        FROM class_members cm
        JOIN classes c ON cm.class_id = c.id
        WHERE cm.siswa_id = ?
        LIMIT 1
      `,
        [req.user.id],
      );

      if (classInfo.length === 0) {
        return res.status(403).json({
          success: false,
          message: "Anda belum terdaftar di kelas manapun.",
        });
      }

      const studentClass = classInfo[0];

      // Pembatasan penelitian: Siswa kontrol dilarang mengakses materi
      if (studentClass.kelompok === "Kontrol") {
        return res.status(403).json({
          success: false,
          kelompok: "Kontrol",
          message:
            "Siswa kelompok kontrol tidak memiliki akses ke materi pembelajaran selama perlakuan penelitian.",
        });
      }

      // Ambil progres kuis formatif untuk sistem lock bertahap (step-by-step)
      const [quizRows] = await db.execute(
        `SELECT pertemuan FROM formative_quiz_results WHERE user_id = ?`,
        [req.user.id],
      );
      const completedSet = new Set(quizRows.map((r) => Number(r.pertemuan)));
      let maxUnlocked = 1;
      while (completedSet.has(maxUnlocked)) {
        maxUnlocked++;
      }

      // Siswa eksperimen: melihat materi untuk kelasnya atau materi umum (class_id IS NULL)
      const [materials] = await db.execute(
        `
        SELECT m.id, m.judul, m.pertemuan, m.tahap_pjbl, m.level_kognitif, m.deskripsi, m.konten,
               m.video_url, m.pdf_url,
               m.guru_id, u.nama AS nama_guru, m.class_id, c.nama AS nama_kelas,
               m.created_at, m.updated_at
        FROM materials m
        LEFT JOIN users u ON m.guru_id = u.id
        LEFT JOIN classes c ON m.class_id = c.id
        WHERE m.class_id = ? OR m.class_id IS NULL
        ORDER BY m.pertemuan ASC, m.id ASC
      `,
        [studentClass.class_id],
      );

      const materialsWithLock = materials.map((m) => ({
        ...m,
        is_unlocked: Number(m.pertemuan) <= maxUnlocked,
        is_completed: completedSet.has(Number(m.pertemuan)),
      }));

      return res.status(200).json({
        success: true,
        total: materialsWithLock.length,
        max_unlocked_pertemuan: maxUnlocked,
        data: materialsWithLock,
        kelas: studentClass,
      });
    }

    return res.status(403).json({
      success: false,
      message: "Peran pengguna tidak dikenali.",
    });
  } catch (error) {
    console.error("Get materials error:", error);
    return res.status(500).json({
      success: false,
      message: "Gagal mengambil data materi.",
    });
  }
});

// GET: Mengambil detail satu materi berdasarkan ID
app.get("/api/materials/:id", authenticateToken, async (req, res) => {
  try {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id < 1) {
      return res.status(400).json({
        success: false,
        message: "ID materi tidak valid.",
      });
    }

    const [materials] = await db.execute(
      `
      SELECT m.id, m.judul, m.pertemuan, m.tahap_pjbl, m.level_kognitif, m.deskripsi, m.konten,
             m.video_url, m.pdf_url,
             m.guru_id, u.nama AS nama_guru, m.class_id, c.nama AS nama_kelas, c.kelompok AS kelompok_kelas,
             m.created_at, m.updated_at
      FROM materials m
      LEFT JOIN users u ON m.guru_id = u.id
      LEFT JOIN classes c ON m.class_id = c.id
      WHERE m.id = ?
      LIMIT 1
    `,
      [id],
    );

    if (materials.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Materi pembelajaran tidak ditemukan.",
      });
    }

    const material = materials[0];

    // Cek hak akses jika peran adalah siswa
    if (req.user.role === "siswa") {
      const [classInfo] = await db.execute(
        `
        SELECT cm.class_id, c.nama AS nama_kelas, c.kelompok
        FROM class_members cm
        JOIN classes c ON cm.class_id = c.id
        WHERE cm.siswa_id = ?
        LIMIT 1
      `,
        [req.user.id],
      );

      if (classInfo.length === 0) {
        return res.status(403).json({
          success: false,
          message: "Anda belum terdaftar di kelas manapun.",
        });
      }

      if (classInfo[0].kelompok === "Kontrol") {
        return res.status(403).json({
          success: false,
          kelompok: "Kontrol",
          message:
            "Siswa kelompok kontrol tidak memiliki akses ke materi pembelajaran selama perlakuan penelitian.",
        });
      }

      if (material.class_id && material.class_id !== classInfo[0].class_id) {
        return res.status(403).json({
          success: false,
          message: "Materi ini tidak tersedia untuk kelas Anda.",
        });
      }

      // Cek apakah pertemuan sudah terbuka berdasarkan penyelesaian kuis formatif sebelumnya
      const [quizRows] = await db.execute(
        `SELECT pertemuan FROM formative_quiz_results WHERE user_id = ?`,
        [req.user.id],
      );
      const completedSet = new Set(quizRows.map((r) => Number(r.pertemuan)));
      let maxUnlocked = 1;
      while (completedSet.has(maxUnlocked)) {
        maxUnlocked++;
      }

      if (Number(material.pertemuan) > maxUnlocked) {
        return res.status(403).json({
          success: false,
          locked: true,
          required_pertemuan: maxUnlocked,
          message: `Materi Pertemuan ${material.pertemuan} masih terkunci. Selesaikan kuis formatif Pertemuan ${maxUnlocked} terlebih dahulu.`,
        });
      }

      // Catat materi terakhir yang dibuka siswa
      await db.execute(
        `INSERT INTO student_last_activity (user_id, last_material_id)
         VALUES (?, ?)
         ON DUPLICATE KEY UPDATE last_material_id = VALUES(last_material_id)`,
        [req.user.id, id],
      );
    }

    return res.status(200).json({
      success: true,
      data: material,
    });
  } catch (error) {
    console.error("Get material detail error:", error);
    return res.status(500).json({
      success: false,
      message: "Gagal mengambil detail materi.",
    });
  }
});

// POST: Menambahkan materi baru (Guru / Admin)
app.post(
  "/api/materials",
  authenticateToken,
  requireRole("guru", "admin"),
  handleMaterialUpload,
  async (req, res) => {
    try {
      const body = req.body || {};
      const judul = String(body.judul || "").trim();
      const pertemuan = Number(body.pertemuan);
      const tahap_pjbl = String(body.tahap_pjbl || "").trim();
      const level_kognitif = String(body.level_kognitif || "").trim();
      const deskripsi = body.deskripsi ? String(body.deskripsi).trim() : null;
      const konten = body.konten ? String(body.konten).trim() : null;
      const class_id = body.class_id ? Number(body.class_id) : null;

      // Opsional: video (file upload atau URL YouTube) & PDF (file upload atau URL)
      const uploadedVideo = req.files?.video_file?.[0];
      const uploadedPdf = req.files?.pdf_file?.[0];
      const video_url = uploadedVideo
        ? `/uploads/materials/${uploadedVideo.filename}`
        : body.video_url
          ? String(body.video_url).trim()
          : null;
      const pdf_url = uploadedPdf
        ? `/uploads/materials/${uploadedPdf.filename}`
        : body.pdf_url
          ? String(body.pdf_url).trim()
          : null;

      if (!judul || judul.length > 180) {
        return res.status(400).json({
          success: false,
          message: "Judul materi wajib diisi dan maksimal 180 karakter.",
        });
      }

      if (!Number.isInteger(pertemuan) || pertemuan < 1 || pertemuan > 255) {
        return res.status(400).json({
          success: false,
          message: "Pertemuan harus berupa angka positif (1-255).",
        });
      }

      if (!tahap_pjbl) {
        return res.status(400).json({
          success: false,
          message: "Tahap PjBL wajib dipilih.",
        });
      }

      if (!level_kognitif) {
        return res.status(400).json({
          success: false,
          message: "Level kognitif wajib dipilih.",
        });
      }

      // Validasi kelas jika dicantumkan
      if (class_id) {
        const [cls] = await db.execute(
          "SELECT id FROM classes WHERE id = ? LIMIT 1",
          [class_id],
        );
        if (cls.length === 0) {
          return res.status(400).json({
            success: false,
            message: "Kelas yang dipilih tidak ditemukan.",
          });
        }
      }

      const guru_id =
        req.user.role === "guru"
          ? req.user.id
          : req.body.guru_id
            ? Number(req.body.guru_id)
            : req.user.id;

      const [result] = await db.execute(
        `INSERT INTO materials
         (judul, pertemuan, tahap_pjbl, level_kognitif, deskripsi, konten, video_url, pdf_url, guru_id, class_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          judul,
          pertemuan,
          tahap_pjbl,
          level_kognitif,
          deskripsi,
          konten,
          video_url,
          pdf_url,
          guru_id,
          class_id,
        ],
      );

      return res.status(201).json({
        success: true,
        message: "Materi pembelajaran berhasil ditambahkan.",
        data: {
          id: result.insertId,
          judul,
          pertemuan,
          tahap_pjbl,
          level_kognitif,
          video_url,
          pdf_url,
          guru_id,
          class_id,
        },
      });
    } catch (error) {
      console.error("Create material error:", error);
      return res.status(500).json({
        success: false,
        message: "Gagal menyimpan materi pembelajaran.",
      });
    }
  },
);

// PUT: Mengubah materi (Guru pemilik atau Admin)
app.put(
  "/api/materials/:id",
  authenticateToken,
  requireRole("guru", "admin"),
  handleMaterialUpload,
  async (req, res) => {
    try {
      const id = Number(req.params.id);

      if (!Number.isInteger(id) || id < 1) {
        return res.status(400).json({
          success: false,
          message: "ID materi tidak valid.",
        });
      }

      const [existing] = await db.execute(
        "SELECT id, guru_id, video_url, pdf_url FROM materials WHERE id = ? LIMIT 1",
        [id],
      );

      if (existing.length === 0) {
        return res.status(404).json({
          success: false,
          message: "Materi pembelajaran tidak ditemukan.",
        });
      }

      // Guru hanya boleh mengubah materi miliknya sendiri
      if (req.user.role === "guru" && existing[0].guru_id !== req.user.id) {
        return res.status(403).json({
          success: false,
          message:
            "Akses ditolak. Anda hanya dapat mengubah materi milik Anda sendiri.",
        });
      }

      const body = req.body || {};
      const judul = String(body.judul || "").trim();
      const pertemuan = Number(body.pertemuan);
      const tahap_pjbl = String(body.tahap_pjbl || "").trim();
      const level_kognitif = String(body.level_kognitif || "").trim();
      const deskripsi = body.deskripsi ? String(body.deskripsi).trim() : null;
      const konten = body.konten ? String(body.konten).trim() : null;
      const class_id = body.class_id ? Number(body.class_id) : null;

      // Opsional: video & PDF (pertahankan nilai lama jika tidak ada input baru, kecuali diminta hapus)
      const uploadedVideo = req.files?.video_file?.[0];
      const uploadedPdf = req.files?.pdf_file?.[0];
      let video_url = existing[0].video_url;
      if (uploadedVideo) {
        video_url = `/uploads/materials/${uploadedVideo.filename}`;
      } else if (body.video_url !== undefined) {
        video_url = body.video_url ? String(body.video_url).trim() : null;
      }

      let pdf_url = existing[0].pdf_url;
      if (uploadedPdf) {
        pdf_url = `/uploads/materials/${uploadedPdf.filename}`;
      } else if (body.clear_pdf === "true") {
        pdf_url = null;
      } else if (body.pdf_url !== undefined) {
        pdf_url = body.pdf_url ? String(body.pdf_url).trim() : null;
      }

      if (!judul || judul.length > 180) {
        return res.status(400).json({
          success: false,
          message: "Judul materi wajib diisi dan maksimal 180 karakter.",
        });
      }

      if (!Number.isInteger(pertemuan) || pertemuan < 1 || pertemuan > 255) {
        return res.status(400).json({
          success: false,
          message: "Pertemuan harus berupa angka positif (1-255).",
        });
      }

      if (!tahap_pjbl) {
        return res.status(400).json({
          success: false,
          message: "Tahap PjBL wajib dipilih.",
        });
      }

      if (!level_kognitif) {
        return res.status(400).json({
          success: false,
          message: "Level kognitif wajib dipilih.",
        });
      }

      if (class_id) {
        const [cls] = await db.execute(
          "SELECT id FROM classes WHERE id = ? LIMIT 1",
          [class_id],
        );
        if (cls.length === 0) {
          return res.status(400).json({
            success: false,
            message: "Kelas yang dipilih tidak ditemukan.",
          });
        }
      }

      await db.execute(
        `UPDATE materials
         SET judul = ?, pertemuan = ?, tahap_pjbl = ?, level_kognitif = ?, deskripsi = ?, konten = ?, video_url = ?, pdf_url = ?, class_id = ?
         WHERE id = ?`,
        [
          judul,
          pertemuan,
          tahap_pjbl,
          level_kognitif,
          deskripsi,
          konten,
          video_url,
          pdf_url,
          class_id,
          id,
        ],
      );

      return res.status(200).json({
        success: true,
        message: "Materi pembelajaran berhasil diperbarui.",
      });
    } catch (error) {
      console.error("Update material error:", error);
      return res.status(500).json({
        success: false,
        message: "Gagal memperbarui materi pembelajaran.",
      });
    }
  },
);

// DELETE: Menghapus materi (Guru pemilik atau Admin)
app.delete(
  "/api/materials/:id",
  authenticateToken,
  requireRole("guru", "admin"),
  async (req, res) => {
    try {
      const id = Number(req.params.id);

      if (!Number.isInteger(id) || id < 1) {
        return res.status(400).json({
          success: false,
          message: "ID materi tidak valid.",
        });
      }

      const [existing] = await db.execute(
        "SELECT id, judul, guru_id FROM materials WHERE id = ? LIMIT 1",
        [id],
      );

      if (existing.length === 0) {
        return res.status(404).json({
          success: false,
          message: "Materi pembelajaran tidak ditemukan.",
        });
      }

      // Guru hanya boleh menghapus materi miliknya sendiri
      if (req.user.role === "guru" && existing[0].guru_id !== req.user.id) {
        return res.status(403).json({
          success: false,
          message:
            "Akses ditolak. Anda hanya dapat menghapus materi milik Anda sendiri.",
        });
      }

      await db.execute("DELETE FROM materials WHERE id = ?", [id]);

      return res.status(200).json({
        success: true,
        message: `Materi "${existing[0].judul}" berhasil dihapus.`,
      });
    } catch (error) {
      console.error("Delete material error:", error);
      return res.status(500).json({
        success: false,
        message: "Gagal menghapus materi pembelajaran.",
      });
    }
  },
);

//
// 6. INTEGRASI DATA PROYEK (PjBL)
//

// GET: Daftar teman sekelas siswa untuk pembentukan kelompok proyek
app.get(
  "/api/projects/classmates",
  authenticateToken,
  requireRole("siswa"),
  async (req, res) => {
    try {
      const [cls] = await db.execute(
        `SELECT class_id FROM class_members WHERE siswa_id = ? LIMIT 1`,
        [req.user.id],
      );
      if (cls.length === 0) {
        return res.json({ success: true, data: [] });
      }
      const [students] = await db.execute(
        `SELECT u.id, u.nama, u.nis
         FROM class_members cm
         JOIN users u ON cm.siswa_id = u.id
         WHERE cm.class_id = ? AND u.role = 'siswa'
         ORDER BY u.nama ASC`,
        [cls[0].class_id],
      );
      return res.json({ success: true, data: students });
    } catch (error) {
      console.error("Get classmates error:", error);
      return res.status(500).json({
        success: false,
        message: "Gagal mengambil daftar teman sekelas.",
      });
    }
  },
);

// GET: Opsi kelas untuk penugasan proyek oleh guru/admin
app.get(
  "/api/projects/kelas-options",
  authenticateToken,
  requireRole("guru", "admin"),
  async (req, res) => {
    try {
      let query = `
        SELECT id, nama, kelompok, kapasitas
        FROM classes
      `;
      const params = [];

      if (req.user.role === "guru") {
        query += ` WHERE guru_id = ? OR guru_id IS NULL`;
        params.push(req.user.id);
      }

      query += ` ORDER BY nama ASC`;

      const [classes] = await db.execute(query, params);

      return res.status(200).json({
        success: true,
        data: classes,
      });
    } catch (error) {
      console.error("Get projects kelas options error:", error);
      return res.status(500).json({
        success: false,
        message: "Gagal mengambil opsi kelas untuk proyek.",
      });
    }
  },
);

// GET: Mengambil daftar proyek berdasarkan peran pengguna
// Admin: melihat semua proyek dan jumlah submission
// Guru: melihat proyek yang dibuatnya sendiri + statistik submission
// Siswa: melihat proyek yang ditujukan ke kelasnya + status pengumpulan pribadi
app.get("/api/projects", authenticateToken, async (req, res) => {
  try {
    const role = req.user.role;

    if (role === "admin") {
      const [projects] = await db.execute(`
        SELECT p.id, p.judul, DATE_FORMAT(p.batas, '%Y-%m-%d') AS batas, p.deskripsi, p.status,
               p.guru_id, u.nama AS nama_guru,
               p.class_id, c.nama AS nama_kelas, c.kelompok AS kelompok_kelas,
               (SELECT COUNT(*) FROM submission s WHERE s.proyek_id = p.id) AS total_submissions,
               p.created_at, p.updated_at
        FROM projects p
        LEFT JOIN users u ON p.guru_id = u.id
        LEFT JOIN classes c ON p.class_id = c.id
        ORDER BY p.batas ASC, p.id DESC
      `);

      return res.status(200).json({
        success: true,
        total: projects.length,
        data: projects,
      });
    }

    if (role === "guru") {
      const [projects] = await db.execute(
        `
        SELECT p.id, p.judul, DATE_FORMAT(p.batas, '%Y-%m-%d') AS batas, p.deskripsi, p.status,
               p.guru_id, u.nama AS nama_guru,
               p.class_id, c.nama AS nama_kelas, c.kelompok AS kelompok_kelas,
               (SELECT COUNT(*) FROM submission s WHERE s.proyek_id = p.id) AS total_submissions,
               p.created_at, p.updated_at
        FROM projects p
        LEFT JOIN users u ON p.guru_id = u.id
        LEFT JOIN classes c ON p.class_id = c.id
        WHERE p.guru_id = ?
        ORDER BY p.batas ASC, p.id DESC
      `,
        [req.user.id],
      );

      return res.status(200).json({
        success: true,
        total: projects.length,
        data: projects,
      });
    }

    if (role === "siswa") {
      // Ambil informasi kelas siswa
      const [classInfo] = await db.execute(
        `
        SELECT cm.class_id, c.nama AS nama_kelas, c.kelompok
        FROM class_members cm
        JOIN classes c ON cm.class_id = c.id
        WHERE cm.siswa_id = ?
        LIMIT 1
      `,
        [req.user.id],
      );

      if (classInfo.length === 0) {
        return res.status(403).json({
          success: false,
          message: "Anda belum terdaftar di kelas manapun.",
        });
      }

      const studentClass = classInfo[0];

      // Ambil proyek yang ditargetkan ke kelas siswa atau untuk semua kelas (class_id IS NULL)
      const [projects] = await db.execute(
        `
        SELECT p.id, p.judul, DATE_FORMAT(p.batas, '%Y-%m-%d') AS batas, p.deskripsi, p.status,
               p.guru_id, u.nama AS nama_guru,
               p.class_id, c.nama AS nama_kelas, c.kelompok AS kelompok_kelas,
               s.id AS submission_id, s.status AS submission_status, s.submitted_at, s.file_laporan, s.tautan_video,
               g.nilai, g.feedback, g.graded_at,
               p.created_at, p.updated_at
        FROM projects p
        LEFT JOIN users u ON p.guru_id = u.id
        LEFT JOIN classes c ON p.class_id = c.id
        LEFT JOIN submission s ON s.proyek_id = p.id AND s.user_id = ?
        LEFT JOIN grades g ON g.submission_id = s.id
        WHERE (p.class_id = ? OR p.class_id IS NULL) AND p.status = 'aktif'
        ORDER BY p.batas ASC, p.id DESC
      `,
        [req.user.id, studentClass.class_id],
      );

      return res.status(200).json({
        success: true,
        total: projects.length,
        data: projects,
        kelas: studentClass,
      });
    }

    return res.status(403).json({
      success: false,
      message: "Peran pengguna tidak dikenali.",
    });
  } catch (error) {
    console.error("Get projects error:", error);
    return res.status(500).json({
      success: false,
      message: "Gagal mengambil data proyek.",
    });
  }
});

// GET: Mengambil detail satu proyek berdasarkan ID
app.get("/api/projects/:id", authenticateToken, async (req, res) => {
  try {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id < 1) {
      return res.status(400).json({
        success: false,
        message: "ID proyek tidak valid.",
      });
    }

    const [projects] = await db.execute(
      `
      SELECT p.id, p.judul, DATE_FORMAT(p.batas, '%Y-%m-%d') AS batas, p.deskripsi, p.status,
             p.guru_id, u.nama AS nama_guru,
             p.class_id, c.nama AS nama_kelas, c.kelompok AS kelompok_kelas,
             p.created_at, p.updated_at
      FROM projects p
      LEFT JOIN users u ON p.guru_id = u.id
      LEFT JOIN classes c ON p.class_id = c.id
      WHERE p.id = ?
      LIMIT 1
    `,
      [id],
    );

    if (projects.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Proyek pembelajaran tidak ditemukan.",
      });
    }

    const project = projects[0];

    // Jika peran siswa: pastikan proyek ditujukan ke kelasnya
    if (req.user.role === "siswa") {
      const [classInfo] = await db.execute(
        `
        SELECT cm.class_id, c.nama AS nama_kelas, c.kelompok
        FROM class_members cm
        JOIN classes c ON cm.class_id = c.id
        WHERE cm.siswa_id = ?
        LIMIT 1
      `,
        [req.user.id],
      );

      if (classInfo.length === 0) {
        return res.status(403).json({
          success: false,
          message: "Anda belum terdaftar di kelas manapun.",
        });
      }

      if (project.class_id && project.class_id !== classInfo[0].class_id) {
        return res.status(403).json({
          success: false,
          message: "Proyek ini tidak ditujukan untuk kelas Anda.",
        });
      }

      // Ambil data submission siswa (baik pengumpul langsung maupun anggota kelompok)
      const [mySubmission] = await db.execute(
        `
        SELECT s.id AS submission_id, s.nama_kelompok, s.status AS submission_status, s.submitted_at, s.file_laporan, s.tautan_video,
               COALESCE(sm.nilai, g.nilai) AS nilai,
               COALESCE(sm.feedback, g.feedback) AS feedback,
               COALESCE(sm.graded_at, g.graded_at) AS graded_at,
               sm.role_kelompok
        FROM submission s
        LEFT JOIN submission_members sm ON sm.submission_id = s.id AND sm.user_id = ?
        LEFT JOIN grades g ON g.submission_id = s.id
        WHERE s.proyek_id = ? AND (s.user_id = ? OR sm.user_id = ?)
        ORDER BY s.submitted_at DESC
        LIMIT 1
      `,
        [req.user.id, id, req.user.id, req.user.id],
      );

      if (mySubmission.length > 0) {
        const subObj = mySubmission[0];
        const [memRows] = await db.execute(
          `SELECT sm.user_id, u.nama, u.nis, sm.role_kelompok, sm.nilai, sm.feedback
           FROM submission_members sm
           JOIN users u ON sm.user_id = u.id
           WHERE sm.submission_id = ?
           ORDER BY FIELD(sm.role_kelompok, 'Ketua', 'Programing', 'Documenting')`,
          [subObj.submission_id],
        );
        subObj.members = memRows;
        project.my_submission = subObj;
      } else {
        project.my_submission = null;
      }

      // Catat proyek terakhir yang dibuka siswa
      await db.execute(
        `INSERT INTO student_last_activity (user_id, last_project_id)
         VALUES (?, ?)
         ON DUPLICATE KEY UPDATE last_project_id = VALUES(last_project_id)`,
        [req.user.id, id],
      );
    }

    // Jika peran guru: sertakan daftar submission siswa untuk proyek ini
    if (req.user.role === "guru" || req.user.role === "admin") {
      const [submissions] = await db.execute(
        `
        SELECT s.id, s.user_id, u.nama AS nama_siswa, u.nis, s.status, s.submitted_at, s.file_laporan, s.tautan_video,
               g.nilai, g.feedback, g.graded_at
        FROM submission s
        JOIN users u ON s.user_id = u.id
        LEFT JOIN grades g ON g.submission_id = s.id
        WHERE s.proyek_id = ?
        ORDER BY s.submitted_at DESC
      `,
        [id],
      );

      project.submissions = submissions;
      project.total_submissions = submissions.length;
    }

    return res.status(200).json({
      success: true,
      data: project,
    });
  } catch (error) {
    console.error("Get project detail error:", error);
    return res.status(500).json({
      success: false,
      message: "Gagal mengambil detail proyek.",
    });
  }
});

// POST: Menambahkan proyek baru (Guru / Admin)
// - Guru membuat proyek atau tugas
// - Proyek ditujukan ke kelas tertentu
app.post(
  "/api/projects",
  authenticateToken,
  requireRole("guru", "admin"),
  async (req, res) => {
    try {
      const judul = String(req.body.judul || "").trim();
      const batas = String(req.body.batas || "").trim();
      const deskripsi = String(req.body.deskripsi || "").trim();
      const class_id = req.body.class_id ? Number(req.body.class_id) : null;
      const status =
        req.body.status && ["aktif", "arsip"].includes(req.body.status)
          ? req.body.status
          : "aktif";

      if (!judul || judul.length > 180) {
        return res.status(400).json({
          success: false,
          message: "Judul proyek wajib diisi dan maksimal 180 karakter.",
        });
      }

      if (!batas || !/^\d{4}-\d{2}-\d{2}$/.test(batas)) {
        return res.status(400).json({
          success: false,
          message: "Batas waktu wajib diisi dengan format tanggal YYYY-MM-DD.",
        });
      }

      if (!deskripsi) {
        return res.status(400).json({
          success: false,
          message: "Deskripsi dan instruksi proyek wajib diisi.",
        });
      }

      // Validasi kelas jika dicantumkan
      if (class_id) {
        const [cls] = await db.execute(
          "SELECT id, nama, kelompok, guru_id FROM classes WHERE id = ? LIMIT 1",
          [class_id],
        );
        if (cls.length === 0) {
          return res.status(400).json({
            success: false,
            message: "Kelas yang dipilih tidak ditemukan.",
          });
        }

        // Guru hanya boleh menugaskan ke kelas miliknya atau kelas umum
        if (
          req.user.role === "guru" &&
          cls[0].guru_id &&
          cls[0].guru_id !== req.user.id
        ) {
          return res.status(403).json({
            success: false,
            message:
              "Anda hanya dapat menugaskan proyek ke kelas yang Anda ampu.",
          });
        }
      }

      const guru_id =
        req.user.role === "guru"
          ? req.user.id
          : req.body.guru_id
            ? Number(req.body.guru_id)
            : req.user.id;

      const [result] = await db.execute(
        `INSERT INTO projects (judul, batas, deskripsi, guru_id, class_id, status)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [judul, batas, deskripsi, guru_id, class_id, status],
      );

      return res.status(201).json({
        success: true,
        message: "Proyek pembelajaran berhasil dibuat.",
        data: {
          id: result.insertId,
          judul,
          batas,
          deskripsi,
          guru_id,
          class_id,
          status,
        },
      });
    } catch (error) {
      console.error("Create project error:", error);
      return res.status(500).json({
        success: false,
        message: "Gagal menyimpan proyek pembelajaran.",
      });
    }
  },
);

// PUT: Mengubah proyek (Guru pemilik atau Admin)
app.put(
  "/api/projects/:id",
  authenticateToken,
  requireRole("guru", "admin"),
  async (req, res) => {
    try {
      const id = Number(req.params.id);

      if (!Number.isInteger(id) || id < 1) {
        return res.status(400).json({
          success: false,
          message: "ID proyek tidak valid.",
        });
      }

      const [existing] = await db.execute(
        "SELECT id, guru_id FROM projects WHERE id = ? LIMIT 1",
        [id],
      );

      if (existing.length === 0) {
        return res.status(404).json({
          success: false,
          message: "Proyek pembelajaran tidak ditemukan.",
        });
      }

      // Guru hanya boleh mengubah proyek miliknya sendiri
      if (req.user.role === "guru" && existing[0].guru_id !== req.user.id) {
        return res.status(403).json({
          success: false,
          message:
            "Akses ditolak. Anda hanya dapat mengubah proyek milik Anda sendiri.",
        });
      }

      const judul = String(req.body.judul || "").trim();
      const batas = String(req.body.batas || "").trim();
      const deskripsi = String(req.body.deskripsi || "").trim();
      const class_id = req.body.class_id ? Number(req.body.class_id) : null;
      const status =
        req.body.status && ["aktif", "arsip"].includes(req.body.status)
          ? req.body.status
          : "aktif";

      if (!judul || judul.length > 180) {
        return res.status(400).json({
          success: false,
          message: "Judul proyek wajib diisi dan maksimal 180 karakter.",
        });
      }

      if (!batas || !/^\d{4}-\d{2}-\d{2}$/.test(batas)) {
        return res.status(400).json({
          success: false,
          message: "Batas waktu wajib diisi dengan format tanggal YYYY-MM-DD.",
        });
      }

      if (!deskripsi) {
        return res.status(400).json({
          success: false,
          message: "Deskripsi dan instruksi proyek wajib diisi.",
        });
      }

      if (class_id) {
        const [cls] = await db.execute(
          "SELECT id, guru_id FROM classes WHERE id = ? LIMIT 1",
          [class_id],
        );
        if (cls.length === 0) {
          return res.status(400).json({
            success: false,
            message: "Kelas yang dipilih tidak ditemukan.",
          });
        }
        if (
          req.user.role === "guru" &&
          cls[0].guru_id &&
          cls[0].guru_id !== req.user.id
        ) {
          return res.status(403).json({
            success: false,
            message:
              "Anda hanya dapat menugaskan proyek ke kelas yang Anda ampu.",
          });
        }
      }

      await db.execute(
        `UPDATE projects
         SET judul = ?, batas = ?, deskripsi = ?, class_id = ?, status = ?
         WHERE id = ?`,
        [judul, batas, deskripsi, class_id, status, id],
      );

      return res.status(200).json({
        success: true,
        message: "Proyek pembelajaran berhasil diperbarui.",
      });
    } catch (error) {
      console.error("Update project error:", error);
      return res.status(500).json({
        success: false,
        message: "Gagal memperbarui proyek pembelajaran.",
      });
    }
  },
);

// DELETE: Menghapus proyek (Guru pemilik atau Admin)
app.delete(
  "/api/projects/:id",
  authenticateToken,
  requireRole("guru", "admin"),
  async (req, res) => {
    try {
      const id = Number(req.params.id);

      if (!Number.isInteger(id) || id < 1) {
        return res.status(400).json({
          success: false,
          message: "ID proyek tidak valid.",
        });
      }

      const [existing] = await db.execute(
        "SELECT id, judul, guru_id FROM projects WHERE id = ? LIMIT 1",
        [id],
      );

      if (existing.length === 0) {
        return res.status(404).json({
          success: false,
          message: "Proyek pembelajaran tidak ditemukan.",
        });
      }

      // Guru hanya boleh menghapus proyek miliknya sendiri
      if (req.user.role === "guru" && existing[0].guru_id !== req.user.id) {
        return res.status(403).json({
          success: false,
          message:
            "Akses ditolak. Anda hanya dapat menghapus proyek milik Anda sendiri.",
        });
      }

      await db.execute("DELETE FROM projects WHERE id = ?", [id]);

      return res.status(200).json({
        success: true,
        message: `Proyek "${existing[0].judul}" berhasil dihapus.`,
      });
    } catch (error) {
      console.error("Delete project error:", error);
      return res.status(500).json({
        success: false,
        message: "Gagal menghapus proyek pembelajaran.",
      });
    }
  },
);

//
// API STATISTIK DASHBOARD (DATA REAL)
//

// GET: Statistik dashboard untuk Admin
app.get(
  "/api/dashboard/admin",
  authenticateToken,
  requireRole("admin"),
  async (req, res) => {
    try {
      const [[{ total_guru }]] = await db.execute(
        `SELECT COUNT(*) AS total_guru FROM users WHERE role = 'guru'`,
      );
      const [[{ total_siswa }]] = await db.execute(
        `SELECT COUNT(*) AS total_siswa FROM users WHERE role = 'siswa'`,
      );
      const [[{ total_materi }]] = await db.execute(
        `SELECT COUNT(*) AS total_materi FROM materials`,
      );
      const [[{ total_proyek }]] = await db.execute(
        `SELECT COUNT(*) AS total_proyek FROM projects`,
      );

      return res.json({
        success: true,
        data: {
          total_guru,
          total_siswa,
          total_materi,
          total_proyek,
        },
      });
    } catch (error) {
      console.error("Dashboard admin stats error:", error);
      return res.status(500).json({
        success: false,
        message: "Gagal mengambil statistik dashboard.",
      });
    }
  },
);

// GET: Statistik dashboard untuk Guru (data milik guru yang login)
app.get(
  "/api/dashboard/guru",
  authenticateToken,
  requireRole("guru"),
  async (req, res) => {
    try {
      const guruId = req.user.id;

      // Jumlah submission menunggu penilaian dari proyek milik guru ini
      const [[{ menunggu_penilaian }]] = await db.execute(
        `SELECT COUNT(*) AS menunggu_penilaian
         FROM submission s
         JOIN projects p ON s.proyek_id = p.id
         WHERE p.guru_id = ? AND s.status = 'menunggu_penilaian'`,
        [guruId],
      );

      // Jumlah materi yang dibuat guru ini
      const [[{ total_materi }]] = await db.execute(
        `SELECT COUNT(*) AS total_materi FROM materials WHERE guru_id = ?`,
        [guruId],
      );

      // Jumlah proyek aktif milik guru ini
      const [[{ proyek_aktif }]] = await db.execute(
        `SELECT COUNT(*) AS proyek_aktif FROM projects WHERE guru_id = ? AND status = 'aktif'`,
        [guruId],
      );

      return res.json({
        success: true,
        data: {
          menunggu_penilaian,
          total_materi,
          proyek_aktif,
        },
      });
    } catch (error) {
      console.error("Dashboard guru stats error:", error);
      return res.status(500).json({
        success: false,
        message: "Gagal mengambil statistik dashboard guru.",
      });
    }
  },
);

// GET: Statistik dashboard untuk Siswa
app.get(
  "/api/dashboard/siswa",
  authenticateToken,
  requireRole("siswa"),
  async (req, res) => {
    try {
      const siswaId = req.user.id;

      // Ambil kelas siswa
      const [classInfo] = await db.execute(
        `SELECT cm.class_id, c.nama AS nama_kelas, c.kelompok
         FROM class_members cm
         JOIN classes c ON cm.class_id = c.id
         WHERE cm.siswa_id = ? LIMIT 1`,
        [siswaId],
      );

      if (classInfo.length === 0) {
        return res.json({
          success: true,
          data: {
            proyek_aktif: null,
            materi_terakhir: null,
            nilai_terbaru: null,
          },
        });
      }

      const { class_id } = classInfo[0];

      // Cek aktivitas terakhir yang dibuka siswa
      const [actRows] = await db.execute(
        `SELECT last_material_id, last_project_id FROM student_last_activity WHERE user_id = ? LIMIT 1`,
        [siswaId],
      );
      const activity = actRows.length > 0 ? actRows[0] : {};

      // Proyek aktif: prioritaskan proyek yang terakhir dibuka siswa
      let proyekAktif = null;
      if (activity.last_project_id) {
        const [lastProj] = await db.execute(
          `SELECT p.id, p.judul, DATE_FORMAT(p.batas, '%d %b %Y') AS batas, 1 AS is_last_opened
           FROM projects p
           WHERE p.id = ? AND (p.class_id = ? OR p.class_id IS NULL) AND p.status = 'aktif'
           LIMIT 1`,
          [activity.last_project_id, class_id],
        );
        if (lastProj.length > 0) proyekAktif = lastProj[0];
      }
      if (!proyekAktif) {
        const [proyekRows] = await db.execute(
          `SELECT p.id, p.judul, DATE_FORMAT(p.batas, '%d %b %Y') AS batas, 0 AS is_last_opened
           FROM projects p
           WHERE (p.class_id = ? OR p.class_id IS NULL) AND p.status = 'aktif'
           ORDER BY p.batas ASC LIMIT 1`,
          [class_id],
        );
        if (proyekRows.length > 0) proyekAktif = proyekRows[0];
      }

      // Materi: prioritaskan materi yang terakhir dibuka siswa
      let materiTerakhir = null;
      if (activity.last_material_id) {
        const [lastMat] = await db.execute(
          `SELECT m.id, m.judul, m.pertemuan, 1 AS is_last_opened
           FROM materials m
           WHERE m.id = ? AND (m.class_id = ? OR m.class_id IS NULL)
           LIMIT 1`,
          [activity.last_material_id, class_id],
        );
        if (lastMat.length > 0) materiTerakhir = lastMat[0];
      }
      if (!materiTerakhir) {
        const [quizRows] = await db.execute(
          `SELECT pertemuan FROM formative_quiz_results WHERE user_id = ?`,
          [siswaId],
        );
        const completedSet = new Set(quizRows.map((r) => Number(r.pertemuan)));
        let maxUnlocked = 1;
        while (completedSet.has(maxUnlocked)) {
          maxUnlocked++;
        }
        const [materiRows] = await db.execute(
          `SELECT m.id, m.judul, m.pertemuan, 0 AS is_last_opened
           FROM materials m
           WHERE (m.class_id = ? OR m.class_id IS NULL) AND m.pertemuan <= ?
           ORDER BY m.pertemuan DESC LIMIT 1`,
          [class_id, maxUnlocked],
        );
        if (materiRows.length > 0) materiTerakhir = materiRows[0];
      }

      // Nilai terbaru siswa (proyek atau akumulasi kuis formatif)
      const [nilaiRows] = await db.execute(
        `SELECT g.nilai, p.judul AS nama_proyek
         FROM grades g
         JOIN submission s ON g.submission_id = s.id
         JOIN projects p ON s.proyek_id = p.id
         WHERE s.user_id = ?
         ORDER BY g.graded_at DESC LIMIT 1`,
        [siswaId],
      );

      let nilaiTerbaru = nilaiRows.length > 0 ? nilaiRows[0] : null;
      if (!nilaiTerbaru && classInfo[0].kelompok === "Kontrol") {
        const [ctrlRows] = await db.execute(
          `SELECT test_type, score, correct_count, total_questions
           FROM control_test_results
           WHERE user_id = ?
           ORDER BY submitted_at DESC LIMIT 1`,
          [siswaId],
        );
        if (ctrlRows.length > 0) {
          const ct = ctrlRows[0];
          nilaiTerbaru = {
            nilai: ct.score,
            nama_proyek: `${ct.test_type === "posttest" ? "Posttest" : "Pretest"} (${ct.correct_count}/${ct.total_questions} benar)`,
          };
        }
      }
      if (!nilaiTerbaru) {
        const [quizRows] = await db.execute(
          `SELECT COALESCE(SUM(correct_count), 0) AS total_benar, COUNT(*) AS pertemuan_selesai
           FROM formative_quiz_results WHERE user_id = ?`,
          [siswaId],
        );
        if (quizRows.length > 0 && Number(quizRows[0].pertemuan_selesai) > 0) {
          const totalBenar = Number(quizRows[0].total_benar);
          nilaiTerbaru = {
            nilai: Math.round((totalBenar / 20) * 100),
            nama_proyek: `Kuis Formatif (${totalBenar}/20 soal, ${quizRows[0].pertemuan_selesai}/8 pertemuan)`,
          };
        }
      }

      return res.json({
        success: true,
        data: {
          proyek_aktif: proyekAktif,
          materi_terakhir: materiTerakhir,
          nilai_terbaru: nilaiTerbaru,
        },
      });
    } catch (error) {
      console.error("Dashboard siswa stats error:", error);
      return res.status(500).json({
        success: false,
        message: "Gagal mengambil statistik dashboard siswa.",
      });
    }
  },
);

//
// API KUIS FORMATIF (AKUMULASI 8 PERTEMUAN / 20 SOAL) & NILAI SISWA
//

async function getFormativeQuizSummary(userId) {
  const [rows] = await db.execute(
    `SELECT pertemuan, correct_count, total_questions, score, answers_json, submitted_at
     FROM formative_quiz_results
     WHERE user_id = ?
     ORDER BY pertemuan ASC`,
    [userId],
  );

  const TOTAL_SOAL_AKUMULASI = 20;
  const TOTAL_PERTEMUAN = 8;
  const totalBenar = rows.reduce(
    (acc, r) => acc + Number(r.correct_count || 0),
    0,
  );
  const totalDikerjakan = rows.reduce(
    (acc, r) => acc + Number(r.total_questions || 0),
    0,
  );
  const nilaiAkumulasi = Math.round((totalBenar / TOTAL_SOAL_AKUMULASI) * 100);

  return {
    total_benar: totalBenar,
    total_soal_dikerjakan: totalDikerjakan,
    total_soal_keseluruhan: TOTAL_SOAL_AKUMULASI,
    total_pertemuan: TOTAL_PERTEMUAN,
    pertemuan_selesai: rows.length,
    nilai_akumulasi: nilaiAkumulasi,
    per_pertemuan: rows,
  };
}

// POST: Simpan hasil kuis formatif per pertemuan siswa
app.post(
  "/api/quiz/submit",
  authenticateToken,
  requireRole("siswa"),
  async (req, res) => {
    try {
      const pertemuan = Number(req.body.pertemuan);
      const correct_count = Number(req.body.correct_count);
      const total_questions = Number(req.body.total_questions);
      const answers_json = req.body.answers
        ? JSON.stringify(req.body.answers)
        : null;

      if (!Number.isInteger(pertemuan) || pertemuan < 1 || pertemuan > 8) {
        return res.status(400).json({
          success: false,
          message: "Nomor pertemuan tidak valid (1-8).",
        });
      }

      if (
        !Number.isInteger(total_questions) ||
        total_questions < 1 ||
        !Number.isInteger(correct_count) ||
        correct_count < 0 ||
        correct_count > total_questions
      ) {
        return res.status(400).json({
          success: false,
          message: "Data skor kuis tidak valid.",
        });
      }

      const [existingAttempt] = await db.execute(
        `SELECT id FROM formative_quiz_results WHERE user_id = ? AND pertemuan = ? LIMIT 1`,
        [req.user.id, pertemuan],
      );

      if (existingAttempt.length > 0) {
        return res.status(409).json({
          success: false,
          already_submitted: true,
          message:
            "Kuis formatif pertemuan ini sudah pernah dikerjakan dan jawaban tidak dapat diperbarui.",
        });
      }

      const score = Math.round((correct_count / total_questions) * 100);

      await db.execute(
        `INSERT INTO formative_quiz_results (user_id, pertemuan, correct_count, total_questions, score, answers_json)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          req.user.id,
          pertemuan,
          correct_count,
          total_questions,
          score,
          answers_json,
        ],
      );

      const summary = await getFormativeQuizSummary(req.user.id);

      return res.json({
        success: true,
        message: "Jawaban kuis formatif berhasil disimpan.",
        attempt: {
          pertemuan,
          correct_count,
          total_questions,
          score,
        },
        summary,
      });
    } catch (error) {
      console.error("Quiz submit error:", error);
      return res.status(500).json({
        success: false,
        message: "Gagal menyimpan hasil kuis formatif.",
      });
    }
  },
);

// GET: Ringkasan akumulasi kuis formatif siswa
app.get(
  "/api/quiz/summary",
  authenticateToken,
  requireRole("siswa"),
  async (req, res) => {
    try {
      const summary = await getFormativeQuizSummary(req.user.id);
      return res.json({
        success: true,
        data: summary,
      });
    } catch (error) {
      console.error("Quiz summary error:", error);
      return res.status(500).json({
        success: false,
        message: "Gagal mengambil ringkasan kuis formatif.",
      });
    }
  },
);

// GET: Daftar nilai lengkap siswa (Akumulasi Kuis Formatif + Nilai Proyek)
app.get(
  "/api/student/grades",
  authenticateToken,
  requireRole("siswa"),
  async (req, res) => {
    try {
      const formativeSummary = await getFormativeQuizSummary(req.user.id);

      const [projectGrades] = await db.execute(
        `SELECT DISTINCT p.id AS proyek_id, p.judul AS nama_proyek, s.nama_kelompok, s.status AS submission_status,
                sm.role_kelompok,
                COALESCE(sm.nilai, g.nilai) AS nilai,
                COALESCE(sm.feedback, g.feedback) AS feedback,
                COALESCE(sm.graded_at, g.graded_at) AS graded_at,
                u.nama AS nama_guru
         FROM submission s
         JOIN projects p ON s.proyek_id = p.id
         LEFT JOIN submission_members sm ON sm.submission_id = s.id AND sm.user_id = ?
         LEFT JOIN grades g ON g.submission_id = s.id
         LEFT JOIN users u ON COALESCE(sm.guru_id, g.guru_id) = u.id
         WHERE s.user_id = ? OR sm.user_id = ?
         ORDER BY s.submitted_at DESC`,
        [req.user.id, req.user.id, req.user.id],
      );

      const [controlRows] = await db.execute(
        `SELECT test_type, correct_count, total_questions, score, submitted_at
         FROM control_test_results
         WHERE user_id = ?`,
        [req.user.id],
      );
      const controlTests = {
        pretest: controlRows.find((r) => r.test_type === "pretest") || null,
        posttest: controlRows.find((r) => r.test_type === "posttest") || null,
      };

      return res.json({
        success: true,
        data: {
          formative: formativeSummary,
          projects: projectGrades,
          control_tests: controlTests,
        },
      });
    } catch (error) {
      console.error("Student grades error:", error);
      return res.status(500).json({
        success: false,
        message: "Gagal mengambil data nilai siswa.",
      });
    }
  },
);

//
// API TES KELAS KONTROL (PRETEST & POSTTEST 20 SOAL)
//

async function ensureControlTestFeedbackColumns() {
  const cols = [
    "ADD COLUMN IF NOT EXISTS feedback TEXT NULL",
    "ADD COLUMN IF NOT EXISTS guru_id INT NULL",
    "ADD COLUMN IF NOT EXISTS feedback_at TIMESTAMP NULL",
  ];
  for (const col of cols) {
    try {
      await db.execute(`ALTER TABLE control_test_results ${col}`);
    } catch (_) {
      // Ignore if column already exists on older MySQL
    }
  }
}

async function getControlTestSummary(userId) {
  await ensureControlTestFeedbackColumns();
  const [rows] = await db.execute(
    `SELECT c.id, c.test_type, c.correct_count, c.total_questions, c.score, c.answers_json, c.submitted_at,
            c.feedback, c.feedback_at, g.nama AS guru_nama
     FROM control_test_results c
     LEFT JOIN users g ON g.id = c.guru_id
     WHERE c.user_id = ?`,
    [userId],
  );
  return {
    pretest: rows.find((r) => r.test_type === "pretest") || null,
    posttest: rows.find((r) => r.test_type === "posttest") || null,
  };
}

app.get(
  "/api/control-test/summary",
  authenticateToken,
  requireRole("siswa"),
  async (req, res) => {
    try {
      const summary = await getControlTestSummary(req.user.id);
      return res.json({ success: true, data: summary });
    } catch (error) {
      console.error("Control test summary error:", error);
      return res
        .status(500)
        .json({ success: false, message: "Gagal mengambil data tes." });
    }
  },
);

app.post(
  "/api/control-test/submit",
  authenticateToken,
  requireRole("siswa"),
  async (req, res) => {
    try {
      const test_type = String(req.body.test_type || "").toLowerCase();
      const correct_count = Number(req.body.correct_count);
      const total_questions = Number(req.body.total_questions || 20);
      const answers_json = req.body.answers
        ? JSON.stringify(req.body.answers)
        : null;

      if (!["pretest", "posttest"].includes(test_type)) {
        return res
          .status(400)
          .json({
            success: false,
            message: "Jenis tes harus pretest atau posttest.",
          });
      }
      if (
        !Number.isInteger(total_questions) ||
        total_questions < 1 ||
        !Number.isInteger(correct_count) ||
        correct_count < 0 ||
        correct_count > total_questions
      ) {
        return res
          .status(400)
          .json({ success: false, message: "Data skor tes tidak valid." });
      }

      const [existing] = await db.execute(
        `SELECT id FROM control_test_results WHERE user_id = ? AND test_type = ? LIMIT 1`,
        [req.user.id, test_type],
      );
      if (existing.length > 0) {
        return res.status(409).json({
          success: false,
          already_submitted: true,
          message: `${test_type === "pretest" ? "Pretest" : "Posttest"} sudah pernah dikerjakan dan tidak dapat diperbarui.`,
        });
      }

      if (test_type === "posttest") {
        const [preRows] = await db.execute(
          `SELECT id FROM control_test_results WHERE user_id = ? AND test_type = 'pretest' LIMIT 1`,
          [req.user.id],
        );
        if (preRows.length === 0) {
          return res.status(403).json({
            success: false,
            message:
              "Selesaikan Pretest terlebih dahulu sebelum mengerjakan Posttest.",
          });
        }
      }

      const score = Math.round((correct_count / total_questions) * 100);
      await db.execute(
        `INSERT INTO control_test_results (user_id, test_type, correct_count, total_questions, score, answers_json)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          req.user.id,
          test_type,
          correct_count,
          total_questions,
          score,
          answers_json,
        ],
      );

      const summary = await getControlTestSummary(req.user.id);
      return res.json({
        success: true,
        message: `${test_type === "pretest" ? "Pretest" : "Posttest"} berhasil disimpan!`,
        attempt: { test_type, correct_count, total_questions, score },
        summary,
      });
    } catch (error) {
      console.error("Control test submit error:", error);
      return res
        .status(500)
        .json({ success: false, message: "Gagal menyimpan hasil tes." });
    }
  },
);

app.get(
  "/api/guru/control-tests",
  authenticateToken,
  requireRole("guru", "admin"),
  async (req, res) => {
    try {
      await ensureControlTestFeedbackColumns();
      const [rows] = await db.execute(
        `SELECT c.id, c.user_id, u.nama AS siswa_nama, u.nis, cl.nama_kelas,
                c.test_type, c.correct_count, c.total_questions, c.score,
                c.submitted_at, c.feedback, c.feedback_at, g.nama AS guru_nama
         FROM control_test_results c
         JOIN users u ON u.id = c.user_id
         LEFT JOIN classes cl ON cl.id = u.kelas_id
         LEFT JOIN users g ON g.id = c.guru_id
         ORDER BY c.submitted_at DESC`,
      );
      return res.json({ success: true, data: rows });
    } catch (error) {
      console.error("Guru control tests error:", error);
      return res
        .status(500)
        .json({ success: false, message: "Gagal mengambil data tes kontrol." });
    }
  },
);

app.post(
  "/api/guru/control-test/feedback",
  authenticateToken,
  requireRole("guru", "admin"),
  async (req, res) => {
    try {
      await ensureControlTestFeedbackColumns();
      const id = Number(req.body.id);
      const feedback = req.body.feedback ? String(req.body.feedback).trim() : "";
      if (!Number.isInteger(id) || id <= 0) {
        return res
          .status(400)
          .json({ success: false, message: "ID hasil tes tidak valid." });
      }
      await db.execute(
        `UPDATE control_test_results
         SET feedback = ?, guru_id = ?, feedback_at = CURRENT_TIMESTAMP
         WHERE id = ?`,
        [feedback || null, req.user.id, id],
      );
      return res.json({
        success: true,
        message: "Feedback guru berhasil disimpan.",
      });
    } catch (error) {
      console.error("Save control test feedback error:", error);
      return res
        .status(500)
        .json({ success: false, message: "Gagal menyimpan feedback." });
    }
  },
);

//
// 6. TEST API
//

app.get("/api", (req, res) => {
  res.json({
    success: true,
    message: "Selamat datang di Ardu-Labs API!",
  });
});

//
// 7. API PENGUMPULAN TUGAS
//

app.post("/api/submission", upload.single("file_laporan"), async (req, res) => {
  const user_id = Number(req.body.user_id);
  const proyek_id = Number(req.body.proyek_id);
  const tautan_video = req.body.tautan_video || null;

  if (
    !Number.isInteger(user_id) ||
    user_id < 1 ||
    !Number.isInteger(proyek_id) ||
    proyek_id < 1
  ) {
    return res.status(400).json({
      success: false,
      message: "ID pengguna atau proyek tidak valid.",
    });
  }

  if (!req.file) {
    return res.status(400).json({
      success: false,
      message: "File laporan wajib diunggah.",
    });
  }

  let uploadedFileId = null;

  try {
    // A. Upload file ke Google Drive

    const bufferStream = new PassThrough();

    bufferStream.end(req.file.buffer);

    const driveResponse = await drive.files.create({
      requestBody: {
        name: `${Date.now()}_${path.basename(req.file.originalname)}`,
        parents: [GOOGLE_DRIVE_FOLDER_ID],
      },

      media: {
        mimeType: req.file.mimetype,
        body: bufferStream,
      },

      fields: "id, webViewLink",
    });

    uploadedFileId = driveResponse.data.id;

    const file_laporan_url = driveResponse.data.webViewLink;

    if (!file_laporan_url) {
      throw new Error("Link file Google Drive tidak ditemukan.");
    }

    // B. Simpan data ke MySQL (termasuk nama_kelompok & anggota per role)
    const nama_kelompok = req.body.nama_kelompok
      ? String(req.body.nama_kelompok).trim()
      : null;
    let parsedMembers = [];
    if (req.body.members) {
      try {
        const raw =
          typeof req.body.members === "string"
            ? JSON.parse(req.body.members)
            : req.body.members;
        if (Array.isArray(raw)) {
          parsedMembers = raw.filter(
            (m) =>
              Number.isInteger(Number(m.user_id)) &&
              Number(m.user_id) > 0 &&
              ["Ketua", "Programing", "Documenting"].includes(m.role_kelompok),
          );
        }
      } catch (e) {}
    }

    const sql = `
                INSERT INTO submission
                (
                    user_id,
                    proyek_id,
                    nama_kelompok,
                    tautan_video,
                    file_laporan,
                    status
                )
                VALUES (?, ?, ?, ?, ?, 'menunggu_penilaian')
            `;

    const [result] = await db.execute(sql, [
      user_id,
      proyek_id,
      nama_kelompok,
      tautan_video,
      file_laporan_url,
    ]);

    const submissionId = result.insertId;

    if (parsedMembers.length === 0) {
      parsedMembers = [{ user_id, role_kelompok: "Ketua" }];
    }

    const seenUsers = new Set();
    for (const mem of parsedMembers) {
      const uid = Number(mem.user_id);
      if (seenUsers.has(uid)) continue;
      seenUsers.add(uid);
      await db.execute(
        `INSERT INTO submission_members (submission_id, user_id, role_kelompok)
         VALUES (?, ?, ?)`,
        [submissionId, uid, mem.role_kelompok],
      );
    }

    // C. Berikan respons berhasil

    return res.status(201).json({
      success: true,
      message: "Tugas berhasil dikumpulkan!",
      submission_id: submissionId,
      file_link: file_laporan_url,
    });
  } catch (error) {
    console.error("Submission error:", error.message);

    // Hapus file Drive jika penyimpanan database gagal

    if (uploadedFileId) {
      try {
        await drive.files.delete({
          fileId: uploadedFileId,
        });
      } catch (cleanupError) {
        console.error("Gagal menghapus file Drive:", cleanupError.message);
      }
    }

    return res.status(500).json({
      success: false,
      message: "Gagal memproses pengumpulan tugas.",
    });
  }
});

//
// API PENILAIAN & MONITORING PROGRESS GURU
//

// GET: Monitoring progress kuis formatif siswa & daftar penugasan kelompok
app.get(
  "/api/guru/penilaian",
  authenticateToken,
  requireRole("guru", "admin"),
  async (req, res) => {
    try {
      const guruId = req.user.id;
      const isGuru = req.user.role === "guru";

      // 1. Progress Kuis Formatif per Siswa (20 soal across 8 pertemuan)
      const [students] = await db.execute(
        `SELECT u.id, u.nama, u.nis, c.id AS class_id, c.nama AS nama_kelas, c.kelompok
         FROM users u
         JOIN class_members cm ON cm.siswa_id = u.id
         JOIN classes c ON cm.class_id = c.id
         WHERE u.role = 'siswa'
           ${isGuru ? "AND (c.guru_id = ? OR c.guru_id IS NULL)" : ""}
         ORDER BY c.nama ASC, u.nama ASC`,
        isGuru ? [guruId] : [],
      );

      const [allQuizRows] = await db.execute(
        `SELECT user_id, pertemuan, correct_count, total_questions, score, submitted_at
         FROM formative_quiz_results
         ORDER BY pertemuan ASC`,
      );

      const quizByUser = {};
      for (const r of allQuizRows) {
        if (!quizByUser[r.user_id]) quizByUser[r.user_id] = [];
        quizByUser[r.user_id].push(r);
      }

      const quizProgress = students.map((st) => {
        const rows = quizByUser[st.id] || [];
        const totalBenar = rows.reduce(
          (acc, r) => acc + Number(r.correct_count || 0),
          0,
        );
        return {
          ...st,
          pertemuan_selesai: rows.length,
          total_pertemuan: 8,
          total_benar: totalBenar,
          total_soal: 20,
          nilai_akumulasi: Math.round((totalBenar / 20) * 100),
          per_pertemuan: rows,
        };
      });

      // 2. Penugasan Kelompok & Anggota per Role (Ketua, Programing, Documenting)
      const [submissions] = await db.execute(
        `SELECT s.id AS submission_id, s.proyek_id, p.judul AS judul_proyek,
                s.nama_kelompok, s.user_id AS pengumpul_id, u.nama AS pengumpul_nama, u.nis AS pengumpul_nis,
                c.nama AS nama_kelas, s.tautan_video, s.file_laporan, s.status, s.submitted_at,
                g.nilai AS nilai_umum, g.feedback AS feedback_umum
         FROM submission s
         JOIN projects p ON s.proyek_id = p.id
         JOIN users u ON s.user_id = u.id
         LEFT JOIN class_members cm ON cm.siswa_id = u.id
         LEFT JOIN classes c ON cm.class_id = c.id
         LEFT JOIN grades g ON g.submission_id = s.id
         ${isGuru ? "WHERE p.guru_id = ?" : ""}
         ORDER BY s.submitted_at DESC`,
        isGuru ? [guruId] : [],
      );

      const subIds = submissions.map((s) => s.submission_id);
      let membersBySub = {};
      if (subIds.length > 0) {
        const placeholders = subIds.map(() => "?").join(",");
        const [memRows] = await db.execute(
          `SELECT sm.submission_id, sm.user_id, u.nama, u.nis, sm.role_kelompok, sm.nilai, sm.feedback, sm.graded_at
           FROM submission_members sm
           JOIN users u ON sm.user_id = u.id
           WHERE sm.submission_id IN (${placeholders})
           ORDER BY FIELD(sm.role_kelompok, 'Ketua', 'Programing', 'Documenting'), u.nama ASC`,
          subIds,
        );
        for (const m of memRows) {
          if (!membersBySub[m.submission_id])
            membersBySub[m.submission_id] = [];
          membersBySub[m.submission_id].push(m);
        }
      }

      const groupSubmissions = submissions.map((s) => {
        const members = membersBySub[s.submission_id] || [
          {
            submission_id: s.submission_id,
            user_id: s.pengumpul_id,
            nama: s.pengumpul_nama,
            nis: s.pengumpul_nis,
            role_kelompok: "Ketua",
            nilai: s.nilai_umum,
            feedback: s.feedback_umum,
          },
        ];
        return {
          ...s,
          members,
        };
      });

      return res.json({
        success: true,
        data: {
          quiz_progress: quizProgress,
          group_submissions: groupSubmissions,
        },
      });
    } catch (error) {
      console.error("Get guru penilaian error:", error);
      return res.status(500).json({
        success: false,
        message: "Gagal mengambil data penilaian dan progress siswa.",
      });
    }
  },
);

// POST: Simpan nilai per role anggota kelompok
app.post(
  "/api/guru/penilaian/grade",
  authenticateToken,
  requireRole("guru", "admin"),
  async (req, res) => {
    const connection = await db.getConnection();
    try {
      const submission_id = Number(req.body.submission_id);
      const member_grades = Array.isArray(req.body.member_grades)
        ? req.body.member_grades
        : [];
      const status = ["dinilai", "revisi"].includes(req.body.status)
        ? req.body.status
        : "dinilai";

      if (!Number.isInteger(submission_id) || submission_id < 1) {
        return res
          .status(400)
          .json({ success: false, message: "ID submission tidak valid." });
      }
      if (member_grades.length === 0) {
        return res
          .status(400)
          .json({
            success: false,
            message: "Data nilai anggota kelompok wajib diisi.",
          });
      }

      for (const mg of member_grades) {
        const n = Number(mg.nilai);
        if (Number.isNaN(n) || n < 0 || n > 100) {
          return res
            .status(400)
            .json({
              success: false,
              message: "Setiap skor anggota harus berada di antara 0 dan 100.",
            });
        }
      }

      const [subRows] = await connection.execute(
        `SELECT s.id, p.guru_id FROM submission s JOIN projects p ON s.proyek_id = p.id WHERE s.id = ? LIMIT 1`,
        [submission_id],
      );
      if (subRows.length === 0) {
        return res
          .status(404)
          .json({
            success: false,
            message: "Data submission tidak ditemukan.",
          });
      }
      if (
        req.user.role === "guru" &&
        subRows[0].guru_id &&
        subRows[0].guru_id !== req.user.id
      ) {
        return res
          .status(403)
          .json({
            success: false,
            message: "Anda tidak memiliki izin menilai proyek ini.",
          });
      }

      await connection.beginTransaction();

      for (const mg of member_grades) {
        const uid = Number(mg.user_id);
        const nilai = Number(mg.nilai);
        const feedback = mg.feedback ? String(mg.feedback).trim() : null;
        const role = ["Ketua", "Programing", "Documenting"].includes(
          mg.role_kelompok,
        )
          ? mg.role_kelompok
          : "Ketua";

        await connection.execute(
          `INSERT INTO submission_members (submission_id, user_id, role_kelompok, nilai, feedback, guru_id, graded_at)
           VALUES (?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
           ON DUPLICATE KEY UPDATE
             nilai = VALUES(nilai),
             feedback = VALUES(feedback),
             guru_id = VALUES(guru_id),
             graded_at = CURRENT_TIMESTAMP`,
          [submission_id, uid, role, nilai, feedback, req.user.id],
        );
      }

      const avgNilai =
        Math.round(
          (member_grades.reduce((acc, m) => acc + Number(m.nilai), 0) /
            member_grades.length) *
            100,
        ) / 100;
      const summaryFeedback =
        member_grades
          .filter((m) => m.feedback)
          .map(
            (m) =>
              `${m.role_kelompok || "Anggota"}: ${String(m.feedback).trim()}`,
          )
          .join(" | ") || null;

      const [existingGrade] = await connection.execute(
        `SELECT id FROM grades WHERE submission_id = ? LIMIT 1`,
        [submission_id],
      );
      if (existingGrade.length > 0) {
        await connection.execute(
          `UPDATE grades SET guru_id = ?, nilai = ?, feedback = ?, graded_at = CURRENT_TIMESTAMP WHERE submission_id = ?`,
          [req.user.id, avgNilai, summaryFeedback, submission_id],
        );
      } else {
        await connection.execute(
          `INSERT INTO grades (submission_id, guru_id, nilai, feedback) VALUES (?, ?, ?, ?)`,
          [submission_id, req.user.id, avgNilai, summaryFeedback],
        );
      }

      await connection.execute(
        `UPDATE submission SET status = ? WHERE id = ?`,
        [status, submission_id],
      );
      await connection.commit();

      return res.json({
        success: true,
        message: "Penilaian kelompok per role berhasil disimpan.",
        avg_nilai: avgNilai,
      });
    } catch (error) {
      await connection.rollback();
      console.error("Save group grade error:", error);
      return res.status(500).json({
        success: false,
        message: "Gagal menyimpan penilaian kelompok.",
      });
    } finally {
      connection.release();
    }
  },
);

//
// 8. MENJALANKAN SERVER
//

async function startServer() {
  try {
    // Tes koneksi MySQL sebelum server berjalan

    await db.query("SELECT 1");

    console.log("====");
    console.log("ARDU-LABS BACKEND");
    console.log("====");
    console.log("MySQL berhasil terhubung!");
    console.log("Database: ardulabs_db");

    const [tables] = await db.query("SHOW TABLES");

    console.log(`Jumlah tabel: ${tables.length}`);

    app.listen(PORT, () => {
      console.log("====");
      console.log(`Server berjalan di http://localhost:${PORT}`);
      console.log("====");
    });
  } catch (error) {
    console.error("====");
    console.error("GAGAL MENJALANKAN BACKEND");
    console.error(error.message);
    console.error("====");
  }
}

startServer();
