require("dotenv").config();
const express = require("express");
const { Pool } = require("pg");
const multer = require("multer");
const cors = require("cors");
const path = require("path");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { createClient } = require("@supabase/supabase-js");

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET;

//
// 1. KONFIGURASI SUPABASE STORAGE
//
function getSupabaseStorageClient() {
  const supabaseUrl = (process.env.SUPABASE_URL || "").trim();
  const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error(
      "SUPABASE_URL atau SUPABASE_SERVICE_ROLE_KEY belum diatur di Environment Variables.",
    );
  }

  return createClient(supabaseUrl, serviceRoleKey);
}

async function uploadToSupabaseBucket(bucketName, file, subFolder = "") {
  if (!file || !file.buffer) {
    throw new Error("File tidak ditemukan pada request.");
  }

  const supabase = getSupabaseStorageClient();
  const ext = path.extname(file.originalname || "").toLowerCase() || ".bin";
  const baseName = path
    .basename(file.originalname || "file", ext)
    .replace(/[^a-zA-Z0-9_-]/g, "_")
    .slice(0, 40);
  const uniqueName = `${Date.now()}_${Math.round(Math.random() * 1e6)}_${baseName}${ext}`;
  const filePath = subFolder ? `${subFolder}/${uniqueName}` : uniqueName;

  const { error } = await supabase.storage
    .from(bucketName)
    .upload(filePath, file.buffer, {
      contentType: file.mimetype || "application/octet-stream",
      upsert: false,
    });

  if (error) {
    throw new Error(
      `Gagal upload ke Supabase (${bucketName}): ${error.message}`,
    );
  }

  const { data } = supabase.storage.from(bucketName).getPublicUrl(filePath);

  return {
    publicUrl: data.publicUrl,
    filePath,
  };
}

async function removeFromSupabaseBucket(bucketName, filePath) {
  if (!filePath) return;
  try {
    const supabase = getSupabaseStorageClient();
    await supabase.storage.from(bucketName).remove([filePath]);
  } catch (err) {
    console.error(`Gagal cleanup file Supabase (${bucketName}):`, err.message);
  }
}

//
// 2. KONFIGURASI DASAR SERVER
//
app.use(cors());
app.use(express.json({ limit: "4mb" }));
app.use(express.urlencoded({ extended: true, limit: "4mb" }));

//
// 3. KONEKSI DATABASE SUPABASE (POSTGRESQL)
//
if (!process.env.DATABASE_URL) {
  console.warn("Peringatan: DATABASE_URL belum diatur di environment (.env).");
}

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
  max: 1,
  idleTimeoutMillis: 10000,
  connectionTimeoutMillis: 10000,
});

const db = {
  async query(text, params = []) {
    const result = await pool.query(text, params);
    return [result.rows, result];
  },
  async execute(text, params = []) {
    const result = await pool.query(text, params);
    return [result.rows, result];
  },
  async getConnection() {
    const client = await pool.connect();
    let inTx = false;
    return {
      async query(text, params = []) {
        const result = await client.query(text, params);
        return [result.rows, result];
      },
      async execute(text, params = []) {
        const result = await client.query(text, params);
        return [result.rows, result];
      },
      async beginTransaction() {
        await client.query("BEGIN");
        inTx = true;
      },
      async commit() {
        await client.query("COMMIT");
        inTx = false;
      },
      async rollback() {
        if (inTx) {
          await client.query("ROLLBACK");
          inTx = false;
        }
      },
      release() {
        client.release();
      },
    };
  },
};

//
// 4. KONFIGURASI UPLOAD FILE (MEMORY STORAGE -> SUPABASE STORAGE)
// Batas payload Vercel Serverless Function adalah 4.5 MB
//
const MAX_VERCEL_UPLOAD_BYTES = 4 * 1024 * 1024;

const materialUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_VERCEL_UPLOAD_BYTES },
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
      if (file.mimetype && file.mimetype.startsWith("video/")) {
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
      const msg =
        err.code === "LIMIT_FILE_SIZE"
          ? "Ukuran file terlalu besar (maksimal 4 MB di server Vercel). Gunakan tautan YouTube/eksternal untuk video besar."
          : err.message;
      return res.status(400).json({ success: false, message: msg });
    }
    next();
  });
}

const profileUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_VERCEL_UPLOAD_BYTES },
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
      const msg =
        err.code === "LIMIT_FILE_SIZE"
          ? "Ukuran foto profil maksimal 4 MB."
          : err.message;
      return res.status(400).json({ success: false, message: msg });
    }
    next();
  });
}

const submissionUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_VERCEL_UPLOAD_BYTES,
  },
});

function handleSubmissionUpload(req, res, next) {
  submissionUpload.single("file_laporan")(req, res, (err) => {
    if (err) {
      const msg =
        err.code === "LIMIT_FILE_SIZE"
          ? "Ukuran file laporan maksimal 4 MB."
          : err.message;
      return res.status(400).json({ success: false, message: msg });
    }
    next();
  });
}

//
// 5. TEST BACKEND DAN DATABASE
//
app.get("/api/health", async (req, res) => {
  try {
    await db.query("SELECT 1");

    const [tables] = await db.query(
      `SELECT tablename
       FROM pg_tables
       WHERE schemaname = 'public'
       ORDER BY tablename ASC`,
    );

    const tableNames = tables.map((row) => row.tablename);

    res.status(200).json({
      success: true,
      message: "Backend aktif dan Supabase PostgreSQL terhubung.",
      database: "postgres (supabase)",
      storageProvider: "supabase-storage",
      storageConfigured: Boolean(
        process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY,
      ),
      buckets: ["avatars", "materials", "submissions"],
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
    const { username, password } = req.body || {};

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

    const [users] = await db.execute(
      `SELECT id, username, password_hash, role, nama, email, nip, nis, mapel, foto_profil
       FROM users
       WHERE LOWER(username) = LOWER($1)
       LIMIT 1`,
      [String(username).trim()],
    );

    if (users.length === 0) {
      return res.status(401).json({
        success: false,
        message: "Username atau password salah.",
      });
    }

    const user = users[0];
    const passwordValid = await bcrypt.compare(password, user.password_hash);

    if (!passwordValid) {
      return res.status(401).json({
        success: false,
        message: "Username atau password salah.",
      });
    }

    let studentInfo = null;
    if (user.role === "siswa") {
      const [classInfo] = await db.execute(
        `SELECT c.id AS class_id, c.nama AS nama_kelas, c.kelompok
         FROM class_members cm
         JOIN classes c ON cm.class_id = c.id
         WHERE cm.siswa_id = $1
         LIMIT 1`,
        [user.id],
      );
      if (classInfo.length > 0) {
        studentInfo = classInfo[0];
      }
    }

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
       WHERE id = $1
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
         WHERE cm.siswa_id = $1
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
         FROM users WHERE id = $1 LIMIT 1`,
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
          `SELECT id FROM users WHERE username = $1 AND id != $2 LIMIT 1`,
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
        const uploaded = await uploadToSupabaseBucket(
          "avatars",
          req.file,
          `user_${currentUser.id}`,
        );
        fotoProfil = uploaded.publicUrl;
      } else if (body.clear_foto === "true") {
        fotoProfil = null;
      }

      await db.execute(
        `UPDATE users
         SET nama = $1, username = $2, email = $3, password_hash = $4, foto_profil = $5
         WHERE id = $6`,
        [nama, username, email, passwordHash, fotoProfil, currentUser.id],
      );

      let studentInfo = null;
      if (currentUser.role === "siswa") {
        const [classInfo] = await db.execute(
          `SELECT c.id AS class_id, c.nama AS nama_kelas, c.kelompok
           FROM class_members cm
           JOIN classes c ON cm.class_id = c.id
           WHERE cm.siswa_id = $1 LIMIT 1`,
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
        message: `Gagal memperbarui profil: ${error.message}`,
      });
    }
  },
);

//
// 7. API MANAJEMEN DATA GURU
//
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

      if (!nama || !nip || !mapel) {
        return res.status(400).json({
          success: false,
          message: "Nama, NIP, dan mata pelajaran wajib diisi.",
        });
      }

      const [existingGuru] = await db.execute(
        `SELECT id FROM users
         WHERE nip = $1 AND role = 'guru'
         LIMIT 1`,
        [nip],
      );

      if (existingGuru.length > 0) {
        return res.status(409).json({
          success: false,
          message: "NIP tersebut sudah terdaftar.",
        });
      }

      let baseUsername = nama
        .normalize("NFKD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, ".")
        .replace(/^\.|\.$/g, "");

      if (!baseUsername) {
        baseUsername = "guru";
      }

      let username = baseUsername;
      let counter = 1;

      while (true) {
        const [existingUsername] = await db.execute(
          `SELECT id FROM users
           WHERE LOWER(username) = LOWER($1)
           LIMIT 1`,
          [username],
        );

        if (existingUsername.length === 0) {
          break;
        }

        username = `${baseUsername}${counter}`;
        counter++;
      }

      const passwordHash = await bcrypt.hash(nip, 10);

      const [rows] = await db.execute(
        `INSERT INTO users
         (username, password_hash, role, nama, email, nip, mapel)
         VALUES ($1, $2, 'guru', $3, $4, $5, $6)
         RETURNING id`,
        [username, passwordHash, nama, email, nip, mapel],
      );

      return res.status(201).json({
        success: true,
        message: "Akun Guru berhasil dibuat.",
        data: {
          id: rows[0].id,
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

      if (error.code === "23505" || error.code === "ER_DUP_ENTRY") {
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
         WHERE id = $1 AND role = 'guru'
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
         WHERE nip = $1 AND id != $2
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
        const uploaded = await uploadToSupabaseBucket(
          "avatars",
          req.file,
          `guru_${id}`,
        );
        fotoProfil = uploaded.publicUrl;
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
         SET nama = $1, nip = $2, email = $3, mapel = $4, foto_profil = $5, password_hash = $6
         WHERE id = $7 AND role = 'guru'`,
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
        message: `Gagal memperbarui data Guru: ${error.message}`,
      });
    }
  },
);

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
         WHERE id = $1 AND role = 'guru'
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
         WHERE id = $1 AND role = 'guru'`,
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
         WHERE nis = $1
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
         WHERE id = $1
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
           WHERE LOWER(username) = LOWER($1)
           LIMIT 1`,
          [username],
        );

        if (existingUsername.length === 0) {
          break;
        }

        username = `${baseUsername}${counter}`;
        counter++;
      }

      const passwordHash = await bcrypt.hash(nis, 10);

      await connection.beginTransaction();

      const [insertedRows] = await connection.execute(
        `INSERT INTO users
         (username, password_hash, role, nama, nis)
         VALUES ($1, $2, 'siswa', $3, $4)
         RETURNING id`,
        [username, passwordHash, nama, nis],
      );

      const newStudentId = insertedRows[0].id;

      await connection.execute(
        `INSERT INTO class_members
         (class_id, siswa_id)
         VALUES ($1, $2)`,
        [classId, newStudentId],
      );

      await connection.commit();

      return res.status(201).json({
        success: true,
        message: "Akun Siswa berhasil dibuat.",
        data: {
          id: newStudentId,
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

      if (error.code === "23505" || error.code === "ER_DUP_ENTRY") {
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
         WHERE id = $1 AND role = 'siswa'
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
         WHERE nis = $1 AND id != $2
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
         WHERE id = $1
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
        const uploaded = await uploadToSupabaseBucket(
          "avatars",
          req.file,
          `siswa_${id}`,
        );
        fotoProfil = uploaded.publicUrl;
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
         SET nama = $1, nis = $2, email = $3, foto_profil = $4, password_hash = $5
         WHERE id = $6 AND role = 'siswa'`,
        [nama, nis, finalEmail, fotoProfil, passwordHash, id],
      );

      await connection.execute(
        `DELETE FROM class_members
         WHERE siswa_id = $1`,
        [id],
      );

      await connection.execute(
        `INSERT INTO class_members
         (class_id, siswa_id)
         VALUES ($1, $2)`,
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

      if (error.code === "23505" || error.code === "ER_DUP_ENTRY") {
        return res.status(409).json({
          success: false,
          message: "Data Siswa mengalami duplikasi.",
        });
      }

      return res.status(500).json({
        success: false,
        message: `Gagal memperbarui data Siswa: ${error.message}`,
      });
    } finally {
      connection.release();
    }
  },
);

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
         WHERE id = $1 AND role = 'siswa'
         LIMIT 1`,
        [id],
      );

      if (siswa.length === 0) {
        return res.status(404).json({
          success: false,
          message: "Data Siswa tidak ditemukan.",
        });
      }

      const [submissions] = await db.execute(
        `SELECT COUNT(*) AS total
         FROM submission
         WHERE user_id = $1`,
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
         WHERE id = $1 AND role = 'siswa'`,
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
           WHERE id = $1 AND role = 'guru'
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
         WHERE nama = $1
         LIMIT 1`,
        [nama],
      );

      if (existing.length) {
        return res.status(409).json({
          success: false,
          message: "Nama kelas tersebut sudah digunakan.",
        });
      }

      const [rows] = await db.execute(
        `INSERT INTO classes
         (nama, kelompok, guru_id, mapel, kapasitas)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id`,
        [nama, kelompok, guru_id, mapel, kapasitas],
      );

      return res.status(201).json({
        success: true,
        message: "Kelas berhasil ditambahkan.",
        data: {
          id: rows[0].id,
          nama,
          kelompok,
          guru_id,
          mapel,
          kapasitas,
        },
      });
    } catch (error) {
      console.error("Create kelas error:", error);

      if (error.code === "23505" || error.code === "ER_DUP_ENTRY") {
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
        `SELECT id FROM classes WHERE id = $1 LIMIT 1`,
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
         WHERE nama = $1 AND id != $2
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
           WHERE id = $1 AND role = 'guru'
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
         WHERE class_id = $1`,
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
         SET nama = $1,
             kelompok = $2,
             guru_id = $3,
             mapel = $4,
             kapasitas = $5
         WHERE id = $6`,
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
         WHERE id = $1
         LIMIT 1`,
        [id],
      );

      if (!kelas.length) {
        return res.status(404).json({
          success: false,
          message: "Kelas tidak ditemukan.",
        });
      }

      await db.execute(`DELETE FROM classes WHERE id = $1`, [id]);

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
        await ensureClassTeachersTable();
        query += ` WHERE guru_id = $1 OR guru_id IS NULL OR id IN (SELECT class_id FROM class_teachers WHERE guru_id = $1)`;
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

// Helper cache untuk memeriksa kolom opsional (mis. mapel) tanpa menimbulkan error 500
const _columnCache = new Map();
async function hasColumn(tableName, columnName) {
  const key = `${tableName}.${columnName}`;
  if (_columnCache.get(key) === true) return true;
  try {
    const [rows] = await db.execute(
      `SELECT 1 FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = $1 AND column_name = $2
       LIMIT 1`,
      [tableName, columnName],
    );
    const exists = rows.length > 0;
    if (exists) _columnCache.set(key, true);
    return exists;
  } catch (_) {
    return false;
  }
}

async function ensureMapelColumns() {
  try {
    if (!(await hasColumn("materials", "mapel"))) {
      await db.execute(`ALTER TABLE materials ADD COLUMN IF NOT EXISTS mapel VARCHAR(120)`);
      _columnCache.set("materials.mapel", true);
    }
  } catch (_) {}
  try {
    if (!(await hasColumn("projects", "mapel"))) {
      await db.execute(`ALTER TABLE projects ADD COLUMN IF NOT EXISTS mapel VARCHAR(120)`);
      _columnCache.set("projects.mapel", true);
    }
  } catch (_) {}
}

async function resolveGuruMapel(guruId, explicitMapel = "") {
  const cleaned = String(explicitMapel || "").trim();
  if (cleaned) return cleaned;
  if (!guruId) return null;
  try {
    const [rows] = await db.execute(
      `SELECT mapel FROM users WHERE id = $1 LIMIT 1`,
      [guruId],
    );
    const m = String(rows[0]?.mapel || "").trim();
    return m || null;
  } catch (_) {
    return null;
  }
}

async function isGuruAssignedToClass(guruId, classId) {
  if (!guruId || !classId) return false;
  await ensureClassTeachersTable();
  const [rows] = await db.execute(
    `SELECT 1 FROM classes c
     WHERE c.id = $1 AND (
       c.guru_id = $2
       OR c.guru_id IS NULL
       OR EXISTS (
         SELECT 1 FROM class_teachers ct
         WHERE ct.class_id = c.id AND ct.guru_id = $2
       )
     )
     LIMIT 1`,
    [classId, guruId],
  );
  return rows.length > 0;
}

function parsePositiveInt(val) {
  const n = Number(val);
  return Number.isInteger(n) && n > 0 ? n : null;
}

function buildGuruMapelFilter({ alias, mapelExpr, guruId, mapel, params }) {
  const parts = [];
  if (Number.isInteger(guruId) && guruId > 0) {
    params.push(guruId);
    parts.push(`${alias}.guru_id = $${params.length}`);
  }
  if (mapel) {
    params.push(mapel);
    parts.push(
      `LOWER(TRIM(COALESCE(${mapelExpr}, ''))) = LOWER(TRIM($${params.length}))`,
    );
  }
  return parts.length ? `AND ${parts.join(" AND ")}` : "";
}

async function getCompletedPertemuanSet(userId, guruId = null, mapel = "") {
  const hasQuizGuru = await hasColumn("formative_quiz_results", "guru_id");
  const hasQuizMapel = await hasColumn("formative_quiz_results", "mapel");
  const params = [userId];
  const parts = [];
  if (hasQuizGuru && Number.isInteger(guruId) && guruId > 0) {
    params.push(guruId);
    parts.push(`guru_id = $${params.length}`);
  }
  if (hasQuizMapel && mapel) {
    params.push(mapel);
    parts.push(
      `LOWER(TRIM(COALESCE(mapel, ''))) = LOWER(TRIM($${params.length}))`,
    );
  }
  const extraSql = parts.length ? ` AND ${parts.join(" AND ")}` : "";
  const [quizRows] = await db.execute(
    `SELECT pertemuan FROM formative_quiz_results WHERE user_id = $1${extraSql}`,
    params,
  );
  return new Set(quizRows.map((r) => Number(r.pertemuan)));
}

app.get("/api/materials", authenticateToken, async (req, res) => {
  try {
    await ensureMapelColumns();
    const role = req.user.role;
    const hasMatMapel = await hasColumn("materials", "mapel");
    const matMapelExpr = hasMatMapel
      ? "COALESCE(NULLIF(TRIM(m.mapel), ''), NULLIF(TRIM(u.mapel), ''))"
      : "NULLIF(TRIM(u.mapel), '')";
    const filterMapel = String(req.query.mapel || "").trim();
    const filterGuruId = parsePositiveInt(req.query.guru_id ?? req.query.guruId);
    const filterClassId = parsePositiveInt(req.query.class_id ?? req.query.classId);

    if (role === "admin") {
      const whereParts = [];
      const params = [];
      if (filterGuruId) {
        params.push(filterGuruId);
        whereParts.push(`m.guru_id = $${params.length}`);
      }
      if (filterMapel) {
        params.push(filterMapel);
        whereParts.push(`LOWER(TRIM(COALESCE(${matMapelExpr}, ''))) = LOWER(TRIM($${params.length}))`);
      }
      if (filterClassId) {
        params.push(filterClassId);
        whereParts.push(`(m.class_id = $${params.length} OR m.class_id IS NULL)`);
      }
      const whereClause = whereParts.length ? `WHERE ${whereParts.join(" AND ")}` : "";

      const [materials] = await db.execute(
        `
        SELECT m.id, m.judul, m.pertemuan, m.tahap_pjbl, m.level_kognitif, m.deskripsi, m.konten,
               m.video_url, m.pdf_url, ${matMapelExpr} AS mapel,
               m.guru_id, u.nama AS nama_guru, m.class_id, c.nama AS nama_kelas, c.kelompok AS kelompok_kelas,
               m.created_at, m.updated_at
        FROM materials m
        LEFT JOIN users u ON m.guru_id = u.id
        LEFT JOIN classes c ON m.class_id = c.id
        ${whereClause}
        ORDER BY m.pertemuan ASC, m.id ASC
      `,
        params,
      );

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
               m.video_url, m.pdf_url, ${matMapelExpr} AS mapel,
               m.guru_id, u.nama AS nama_guru, m.class_id, c.nama AS nama_kelas, c.kelompok AS kelompok_kelas,
               m.created_at, m.updated_at
        FROM materials m
        LEFT JOIN users u ON m.guru_id = u.id
        LEFT JOIN classes c ON m.class_id = c.id
        WHERE m.guru_id = $1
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
      const [classInfo] = await db.execute(
        `
        SELECT cm.class_id, c.nama AS nama_kelas, c.kelompok
        FROM class_members cm
        JOIN classes c ON cm.class_id = c.id
        WHERE cm.siswa_id = $1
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

      if (studentClass.kelompok === "Kontrol") {
        return res.status(403).json({
          success: false,
          kelompok: "Kontrol",
          message:
            "Siswa kelompok kontrol tidak memiliki akses ke materi pembelajaran selama perlakuan penelitian.",
        });
      }

      // Resolve konteks (class_id + mapel + guru_id)
      let activeMapel = filterMapel;
      if (!activeMapel && filterGuruId) {
        activeMapel = (await resolveGuruMapel(filterGuruId)) || "";
      }

      const completedSet = await getCompletedPertemuanSet(
        req.user.id,
        filterGuruId,
        activeMapel,
      );
      let maxUnlocked = 1;
      while (completedSet.has(maxUnlocked)) {
        maxUnlocked++;
      }

      const params = [studentClass.class_id];
      const strictFilterSql = buildGuruMapelFilter({
        alias: "m",
        mapelExpr: matMapelExpr,
        guruId: filterGuruId,
        mapel: activeMapel,
        params,
      });

      const [materials] = await db.execute(
        `
        SELECT m.id, m.judul, m.pertemuan, m.tahap_pjbl, m.level_kognitif, m.deskripsi, m.konten,
               m.video_url, m.pdf_url, ${matMapelExpr} AS mapel,
               m.guru_id, u.nama AS nama_guru, m.class_id, c.nama AS nama_kelas,
               m.created_at, m.updated_at
        FROM materials m
        LEFT JOIN users u ON m.guru_id = u.id
        LEFT JOIN classes c ON m.class_id = c.id
        WHERE (m.class_id = $1 OR m.class_id IS NULL)
          ${strictFilterSql}
        ORDER BY m.pertemuan ASC, m.id ASC
      `,
        params,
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
        active_mapel: activeMapel || null,
        active_guru_id: filterGuruId || null,
        active_class_id: studentClass.class_id,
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

app.get("/api/materials/:id", authenticateToken, async (req, res) => {
  try {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id < 1) {
      return res.status(400).json({
        success: false,
        message: "ID materi tidak valid.",
      });
    }

    await ensureMapelColumns();
    const hasMatMapel = await hasColumn("materials", "mapel");
    const matMapelExpr = hasMatMapel
      ? "COALESCE(NULLIF(TRIM(m.mapel), ''), NULLIF(TRIM(u.mapel), ''))"
      : "NULLIF(TRIM(u.mapel), '')";

    const [materials] = await db.execute(
      `
      SELECT m.id, m.judul, m.pertemuan, m.tahap_pjbl, m.level_kognitif, m.deskripsi, m.konten,
             m.video_url, m.pdf_url, ${matMapelExpr} AS mapel,
             m.guru_id, u.nama AS nama_guru, m.class_id, c.nama AS nama_kelas, c.kelompok AS kelompok_kelas,
             m.created_at, m.updated_at
      FROM materials m
      LEFT JOIN users u ON m.guru_id = u.id
      LEFT JOIN classes c ON m.class_id = c.id
      WHERE m.id = $1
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

    if (req.user.role === "siswa") {
      const [classInfo] = await db.execute(
        `
        SELECT cm.class_id, c.nama AS nama_kelas, c.kelompok
        FROM class_members cm
        JOIN classes c ON cm.class_id = c.id
        WHERE cm.siswa_id = $1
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

      const reqGuruId = parsePositiveInt(req.query.guru_id ?? req.query.guruId);
      if (
        reqGuruId &&
        material.guru_id &&
        Number(material.guru_id) !== reqGuruId
      ) {
        return res.status(403).json({
          success: false,
          message: "Materi ini bukan milik guru pengampu yang sedang Anda buka.",
        });
      }

      const completedSet = await getCompletedPertemuanSet(
        req.user.id,
        material.guru_id ? Number(material.guru_id) : reqGuruId,
        material.mapel || "",
      );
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

      await db.execute(
        `INSERT INTO student_last_activity (user_id, last_material_id)
         VALUES ($1, $2)
         ON CONFLICT (user_id)
         DO UPDATE SET last_material_id = EXCLUDED.last_material_id`,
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

      const uploadedVideo = req.files?.video_file?.[0];
      const uploadedPdf = req.files?.pdf_file?.[0];

      let video_url = body.video_url ? String(body.video_url).trim() : null;
      if (uploadedVideo) {
        const upVid = await uploadToSupabaseBucket(
          "materials",
          uploadedVideo,
          "videos",
        );
        video_url = upVid.publicUrl;
      }

      let pdf_url = body.pdf_url ? String(body.pdf_url).trim() : null;
      if (uploadedPdf) {
        const upPdf = await uploadToSupabaseBucket(
          "materials",
          uploadedPdf,
          "pdfs",
        );
        pdf_url = upPdf.publicUrl;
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
          "SELECT id FROM classes WHERE id = $1 LIMIT 1",
          [class_id],
        );
        if (cls.length === 0) {
          return res.status(400).json({
            success: false,
            message: "Kelas yang dipilih tidak ditemukan.",
          });
        }
      }

      await ensureMapelColumns();
      const guru_id =
        req.user.role === "guru"
          ? req.user.id
          : req.body.guru_id
            ? Number(req.body.guru_id)
            : req.user.id;
      const mapel = await resolveGuruMapel(guru_id, body.mapel);
      const hasMatMapel = await hasColumn("materials", "mapel");

      const [rows] = hasMatMapel
        ? await db.execute(
            `INSERT INTO materials
             (judul, pertemuan, tahap_pjbl, level_kognitif, deskripsi, konten, video_url, pdf_url, guru_id, class_id, mapel)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
             RETURNING id`,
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
              mapel,
            ],
          )
        : await db.execute(
            `INSERT INTO materials
             (judul, pertemuan, tahap_pjbl, level_kognitif, deskripsi, konten, video_url, pdf_url, guru_id, class_id)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
             RETURNING id`,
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
          id: rows[0].id,
          judul,
          pertemuan,
          tahap_pjbl,
          level_kognitif,
          video_url,
          pdf_url,
          guru_id,
          class_id,
          mapel,
        },
      });
    } catch (error) {
      console.error("Create material error:", error);
      return res.status(500).json({
        success: false,
        message: `Gagal menyimpan materi pembelajaran: ${error.message}`,
      });
    }
  },
);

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
        "SELECT id, guru_id, video_url, pdf_url FROM materials WHERE id = $1 LIMIT 1",
        [id],
      );

      if (existing.length === 0) {
        return res.status(404).json({
          success: false,
          message: "Materi pembelajaran tidak ditemukan.",
        });
      }

      if (
        req.user.role === "guru" &&
        !(await canGuruAccessRecord(req.user, existing[0].guru_id))
      ) {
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

      const uploadedVideo = req.files?.video_file?.[0];
      const uploadedPdf = req.files?.pdf_file?.[0];

      let video_url = existing[0].video_url;
      if (uploadedVideo) {
        const upVid = await uploadToSupabaseBucket(
          "materials",
          uploadedVideo,
          "videos",
        );
        video_url = upVid.publicUrl;
      } else if (body.video_url !== undefined) {
        video_url = body.video_url ? String(body.video_url).trim() : null;
      }

      let pdf_url = existing[0].pdf_url;
      if (uploadedPdf) {
        const upPdf = await uploadToSupabaseBucket(
          "materials",
          uploadedPdf,
          "pdfs",
        );
        pdf_url = upPdf.publicUrl;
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
          "SELECT id FROM classes WHERE id = $1 LIMIT 1",
          [class_id],
        );
        if (cls.length === 0) {
          return res.status(400).json({
            success: false,
            message: "Kelas yang dipilih tidak ditemukan.",
          });
        }
      }

      await ensureMapelColumns();
      const mapel = await resolveGuruMapel(existing[0].guru_id, body.mapel);
      const hasMatMapel = await hasColumn("materials", "mapel");

      if (hasMatMapel) {
        await db.execute(
          `UPDATE materials
           SET judul = $1, pertemuan = $2, tahap_pjbl = $3, level_kognitif = $4, deskripsi = $5, konten = $6, video_url = $7, pdf_url = $8, class_id = $9, mapel = $10
           WHERE id = $11`,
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
            mapel,
            id,
          ],
        );
      } else {
        await db.execute(
          `UPDATE materials
           SET judul = $1, pertemuan = $2, tahap_pjbl = $3, level_kognitif = $4, deskripsi = $5, konten = $6, video_url = $7, pdf_url = $8, class_id = $9
           WHERE id = $10`,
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
      }

      return res.status(200).json({
        success: true,
        message: "Materi pembelajaran berhasil diperbarui.",
      });
    } catch (error) {
      console.error("Update material error:", error);
      return res.status(500).json({
        success: false,
        message: `Gagal memperbarui materi pembelajaran: ${error.message}`,
      });
    }
  },
);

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
        "SELECT id, judul, guru_id FROM materials WHERE id = $1 LIMIT 1",
        [id],
      );

      if (existing.length === 0) {
        return res.status(404).json({
          success: false,
          message: "Materi pembelajaran tidak ditemukan.",
        });
      }

      if (
        req.user.role === "guru" &&
        !(await canGuruAccessRecord(req.user, existing[0].guru_id))
      ) {
        return res.status(403).json({
          success: false,
          message:
            "Akses ditolak. Anda hanya dapat menghapus materi milik Anda sendiri.",
        });
      }

      await db.execute("DELETE FROM materials WHERE id = $1", [id]);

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
// 9. INTEGRASI DATA PROYEK (PjBL)
//
app.get(
  "/api/projects/classmates",
  authenticateToken,
  requireRole("siswa"),
  async (req, res) => {
    try {
      const [cls] = await db.execute(
        `SELECT class_id FROM class_members WHERE siswa_id = $1 LIMIT 1`,
        [req.user.id],
      );
      if (cls.length === 0) {
        return res.json({ success: true, data: [] });
      }
      const [students] = await db.execute(
        `SELECT u.id, u.nama, u.nis
         FROM class_members cm
         JOIN users u ON cm.siswa_id = u.id
         WHERE cm.class_id = $1 AND u.role = 'siswa'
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
        await ensureClassTeachersTable();
        query += ` WHERE guru_id = $1 OR guru_id IS NULL OR id IN (SELECT class_id FROM class_teachers WHERE guru_id = $1)`;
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

app.get("/api/projects", authenticateToken, async (req, res) => {
  try {
    await ensureMapelColumns();
    const role = req.user.role;
    const hasProjMapel = await hasColumn("projects", "mapel");
    const projMapelExpr = hasProjMapel
      ? "COALESCE(NULLIF(TRIM(p.mapel), ''), NULLIF(TRIM(u.mapel), ''))"
      : "NULLIF(TRIM(u.mapel), '')";
    const filterMapel = String(req.query.mapel || "").trim();
    const filterGuruId = parsePositiveInt(req.query.guru_id ?? req.query.guruId);
    const filterClassId = parsePositiveInt(req.query.class_id ?? req.query.classId);

    if (role === "admin") {
      const whereParts = [];
      const params = [];
      if (filterGuruId) {
        params.push(filterGuruId);
        whereParts.push(`p.guru_id = $${params.length}`);
      }
      if (filterMapel) {
        params.push(filterMapel);
        whereParts.push(`LOWER(TRIM(COALESCE(${projMapelExpr}, ''))) = LOWER(TRIM($${params.length}))`);
      }
      if (filterClassId) {
        params.push(filterClassId);
        whereParts.push(`(p.class_id = $${params.length} OR p.class_id IS NULL)`);
      }
      const whereClause = whereParts.length ? `WHERE ${whereParts.join(" AND ")}` : "";

      const [projects] = await db.execute(
        `
        SELECT p.id, p.judul, TO_CHAR(p.batas, 'YYYY-MM-DD') AS batas, p.deskripsi, p.status,
               ${projMapelExpr} AS mapel,
               p.guru_id, u.nama AS nama_guru,
               p.class_id, c.nama AS nama_kelas, c.kelompok AS kelompok_kelas,
               (SELECT COUNT(*) FROM submission s WHERE s.proyek_id = p.id) AS total_submissions,
               p.created_at, p.updated_at
        FROM projects p
        LEFT JOIN users u ON p.guru_id = u.id
        LEFT JOIN classes c ON p.class_id = c.id
        ${whereClause}
        ORDER BY p.batas ASC, p.id DESC
      `,
        params,
      );

      return res.status(200).json({
        success: true,
        total: projects.length,
        data: projects,
      });
    }

    if (role === "guru") {
      const [projects] = await db.execute(
        `
        SELECT p.id, p.judul, TO_CHAR(p.batas, 'YYYY-MM-DD') AS batas, p.deskripsi, p.status,
               ${projMapelExpr} AS mapel,
               p.guru_id, u.nama AS nama_guru,
               p.class_id, c.nama AS nama_kelas, c.kelompok AS kelompok_kelas,
               (SELECT COUNT(*) FROM submission s WHERE s.proyek_id = p.id) AS total_submissions,
               p.created_at, p.updated_at
        FROM projects p
        LEFT JOIN users u ON p.guru_id = u.id
        LEFT JOIN classes c ON p.class_id = c.id
        WHERE p.guru_id = $1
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
      const [classInfo] = await db.execute(
        `
        SELECT cm.class_id, c.nama AS nama_kelas, c.kelompok
        FROM class_members cm
        JOIN classes c ON cm.class_id = c.id
        WHERE cm.siswa_id = $1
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

      let activeMapel = filterMapel;
      if (!activeMapel && filterGuruId) {
        activeMapel = (await resolveGuruMapel(filterGuruId)) || "";
      }

      const params = [req.user.id, studentClass.class_id];
      const strictFilterSql = buildGuruMapelFilter({
        alias: "p",
        mapelExpr: projMapelExpr,
        guruId: filterGuruId,
        mapel: activeMapel,
        params,
      });

      const [projects] = await db.execute(
        `
        SELECT p.id, p.judul, TO_CHAR(p.batas, 'YYYY-MM-DD') AS batas, p.deskripsi, p.status,
               ${projMapelExpr} AS mapel,
               p.guru_id, u.nama AS nama_guru,
               p.class_id, c.nama AS nama_kelas, c.kelompok AS kelompok_kelas,
               s.id AS submission_id, s.status AS submission_status, s.submitted_at, s.file_laporan, s.tautan_video,
               g.nilai, g.feedback, g.graded_at,
               p.created_at, p.updated_at
        FROM projects p
        LEFT JOIN users u ON p.guru_id = u.id
        LEFT JOIN classes c ON p.class_id = c.id
        LEFT JOIN submission s ON s.proyek_id = p.id AND s.user_id = $1
        LEFT JOIN grades g ON g.submission_id = s.id
        WHERE (p.class_id = $2 OR p.class_id IS NULL) AND p.status = 'aktif'
          ${strictFilterSql}
        ORDER BY p.batas ASC, p.id DESC
      `,
        params,
      );

      return res.status(200).json({
        success: true,
        total: projects.length,
        active_mapel: activeMapel || null,
        active_guru_id: filterGuruId || null,
        active_class_id: studentClass.class_id,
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
      SELECT p.id, p.judul, TO_CHAR(p.batas, 'YYYY-MM-DD') AS batas, p.deskripsi, p.status,
             p.guru_id, u.nama AS nama_guru,
             p.class_id, c.nama AS nama_kelas, c.kelompok AS kelompok_kelas,
             p.created_at, p.updated_at
      FROM projects p
      LEFT JOIN users u ON p.guru_id = u.id
      LEFT JOIN classes c ON p.class_id = c.id
      WHERE p.id = $1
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

    if (req.user.role === "siswa") {
      const [classInfo] = await db.execute(
        `
        SELECT cm.class_id, c.nama AS nama_kelas, c.kelompok
        FROM class_members cm
        JOIN classes c ON cm.class_id = c.id
        WHERE cm.siswa_id = $1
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

      const [mySubmission] = await db.execute(
        `
        SELECT s.id AS submission_id, s.nama_kelompok, s.status AS submission_status, s.submitted_at, s.file_laporan, s.tautan_video,
               COALESCE(sm.nilai, g.nilai) AS nilai,
               COALESCE(sm.feedback, g.feedback) AS feedback,
               COALESCE(sm.graded_at, g.graded_at) AS graded_at,
               sm.role_kelompok
        FROM submission s
        LEFT JOIN submission_members sm ON sm.submission_id = s.id AND sm.user_id = $1
        LEFT JOIN grades g ON g.submission_id = s.id
        WHERE s.proyek_id = $2 AND (s.user_id = $3 OR sm.user_id = $4)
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
           WHERE sm.submission_id = $1
           ORDER BY CASE sm.role_kelompok
             WHEN 'Ketua' THEN 1
             WHEN 'Programing' THEN 2
             WHEN 'Documenting' THEN 3
             ELSE 4
           END`,
          [subObj.submission_id],
        );
        subObj.members = memRows;
        project.my_submission = subObj;
      } else {
        project.my_submission = null;
      }

      await db.execute(
        `INSERT INTO student_last_activity (user_id, last_project_id)
         VALUES ($1, $2)
         ON CONFLICT (user_id)
         DO UPDATE SET last_project_id = EXCLUDED.last_project_id`,
        [req.user.id, id],
      );
    }

    if (req.user.role === "guru" || req.user.role === "admin") {
      const [submissions] = await db.execute(
        `
        SELECT s.id, s.user_id, u.nama AS nama_siswa, u.nis, s.status, s.submitted_at, s.file_laporan, s.tautan_video,
               g.nilai, g.feedback, g.graded_at
        FROM submission s
        JOIN users u ON s.user_id = u.id
        LEFT JOIN grades g ON g.submission_id = s.id
        WHERE s.proyek_id = $1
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

      if (class_id) {
        const [cls] = await db.execute(
          "SELECT id, nama, kelompok, guru_id FROM classes WHERE id = $1 LIMIT 1",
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
          !(await isGuruAssignedToClass(req.user.id, class_id))
        ) {
          return res.status(403).json({
            success: false,
            message:
              "Anda hanya dapat menugaskan proyek ke kelas yang Anda ampu.",
          });
        }
      }

      await ensureMapelColumns();
      const guru_id =
        req.user.role === "guru"
          ? req.user.id
          : req.body.guru_id
            ? Number(req.body.guru_id)
            : req.user.id;
      const mapel = await resolveGuruMapel(guru_id, req.body.mapel);
      const hasProjMapel = await hasColumn("projects", "mapel");

      const [rows] = hasProjMapel
        ? await db.execute(
            `INSERT INTO projects (judul, batas, deskripsi, guru_id, class_id, status, mapel)
             VALUES ($1, $2, $3, $4, $5, $6, $7)
             RETURNING id`,
            [judul, batas, deskripsi, guru_id, class_id, status, mapel],
          )
        : await db.execute(
            `INSERT INTO projects (judul, batas, deskripsi, guru_id, class_id, status)
             VALUES ($1, $2, $3, $4, $5, $6)
             RETURNING id`,
            [judul, batas, deskripsi, guru_id, class_id, status],
          );

      return res.status(201).json({
        success: true,
        message: "Proyek pembelajaran berhasil dibuat.",
        data: {
          id: rows[0].id,
          judul,
          batas,
          deskripsi,
          guru_id,
          class_id,
          status,
          mapel,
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
        "SELECT id, guru_id FROM projects WHERE id = $1 LIMIT 1",
        [id],
      );

      if (existing.length === 0) {
        return res.status(404).json({
          success: false,
          message: "Proyek pembelajaran tidak ditemukan.",
        });
      }

      if (
        req.user.role === "guru" &&
        !(await canGuruAccessRecord(req.user, existing[0].guru_id))
      ) {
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
          "SELECT id, guru_id FROM classes WHERE id = $1 LIMIT 1",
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
          !(await isGuruAssignedToClass(req.user.id, class_id))
        ) {
          return res.status(403).json({
            success: false,
            message:
              "Anda hanya dapat menugaskan proyek ke kelas yang Anda ampu.",
          });
        }
      }

      await ensureMapelColumns();
      const mapel = await resolveGuruMapel(existing[0].guru_id, req.body.mapel);
      const hasProjMapel = await hasColumn("projects", "mapel");

      if (hasProjMapel) {
        await db.execute(
          `UPDATE projects
           SET judul = $1, batas = $2, deskripsi = $3, class_id = $4, status = $5, mapel = $6
           WHERE id = $7`,
          [judul, batas, deskripsi, class_id, status, mapel, id],
        );
      } else {
        await db.execute(
          `UPDATE projects
           SET judul = $1, batas = $2, deskripsi = $3, class_id = $4, status = $5
           WHERE id = $6`,
          [judul, batas, deskripsi, class_id, status, id],
        );
      }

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
        "SELECT id, judul, guru_id FROM projects WHERE id = $1 LIMIT 1",
        [id],
      );

      if (existing.length === 0) {
        return res.status(404).json({
          success: false,
          message: "Proyek pembelajaran tidak ditemukan.",
        });
      }

      if (
        req.user.role === "guru" &&
        !(await canGuruAccessRecord(req.user, existing[0].guru_id))
      ) {
        return res.status(403).json({
          success: false,
          message:
            "Akses ditolak. Anda hanya dapat menghapus proyek milik Anda sendiri.",
        });
      }

      await db.execute("DELETE FROM projects WHERE id = $1", [id]);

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
// 10. API STATISTIK DASHBOARD (DATA REAL)
//
app.get(
  "/api/dashboard/admin",
  authenticateToken,
  requireRole("admin"),
  async (req, res) => {
    try {
      const [[{ total_guru }]] = await db.execute(
        `SELECT COUNT(*)::int AS total_guru FROM users WHERE role = 'guru'`,
      );
      const [[{ total_siswa }]] = await db.execute(
        `SELECT COUNT(*)::int AS total_siswa FROM users WHERE role = 'siswa'`,
      );
      const [[{ total_materi }]] = await db.execute(
        `SELECT COUNT(*)::int AS total_materi FROM materials`,
      );
      const [[{ total_proyek }]] = await db.execute(
        `SELECT COUNT(*)::int AS total_proyek FROM projects`,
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

app.get(
  "/api/dashboard/guru",
  authenticateToken,
  requireRole("guru"),
  async (req, res) => {
    try {
      const guruId = req.user.id;

      const [[{ menunggu_penilaian }]] = await db.execute(
        `SELECT COUNT(*)::int AS menunggu_penilaian
         FROM submission s
         JOIN projects p ON s.proyek_id = p.id
         WHERE p.guru_id = $1 AND s.status = 'menunggu_penilaian'`,
        [guruId],
      );

      const [[{ total_materi }]] = await db.execute(
        `SELECT COUNT(*)::int AS total_materi FROM materials WHERE guru_id = $1`,
        [guruId],
      );

      const [[{ proyek_aktif }]] = await db.execute(
        `SELECT COUNT(*)::int AS proyek_aktif FROM projects WHERE guru_id = $1 AND status = 'aktif'`,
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

app.get(
  "/api/dashboard/siswa",
  authenticateToken,
  requireRole("siswa"),
  async (req, res) => {
    try {
      const siswaId = req.user.id;
      const filterMapel = String(req.query.mapel || "").trim();
      const filterGuruId = parsePositiveInt(req.query.guru_id ?? req.query.guruId);
      let activeMapel = filterMapel;
      if (!activeMapel && filterGuruId) {
        activeMapel = (await resolveGuruMapel(filterGuruId)) || "";
      }

      const [classInfo] = await db.execute(
        `SELECT cm.class_id, c.nama AS nama_kelas, c.kelompok
         FROM class_members cm
         JOIN classes c ON cm.class_id = c.id
         WHERE cm.siswa_id = $1 LIMIT 1`,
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
      await ensureMapelColumns();
      const hasMatMapel = await hasColumn("materials", "mapel");
      const hasProjMapel = await hasColumn("projects", "mapel");
      const hasQuizMapel = await hasColumn("formative_quiz_results", "mapel");
      const hasQuizGuru = await hasColumn("formative_quiz_results", "guru_id");
      const matMapelExpr = hasMatMapel
        ? "COALESCE(NULLIF(TRIM(m.mapel), ''), NULLIF(TRIM(u.mapel), ''))"
        : "NULLIF(TRIM(u.mapel), '')";
      const projMapelExpr = hasProjMapel
        ? "COALESCE(NULLIF(TRIM(p.mapel), ''), NULLIF(TRIM(u.mapel), ''))"
        : "NULLIF(TRIM(u.mapel), '')";

      const [actRows] = await db.execute(
        `SELECT last_material_id, last_project_id FROM student_last_activity WHERE user_id = $1 LIMIT 1`,
        [siswaId],
      );
      const activity = actRows.length > 0 ? actRows[0] : {};

      let proyekAktif = null;
      if (activity.last_project_id) {
        const pParams = [activity.last_project_id, class_id];
        const pFilterSql = buildGuruMapelFilter({
          alias: "p",
          mapelExpr: projMapelExpr,
          guruId: filterGuruId,
          mapel: activeMapel,
          params: pParams,
        });
        const [lastProj] = await db.execute(
          `SELECT p.id, p.judul, TO_CHAR(p.batas, 'DD Mon YYYY') AS batas, ${projMapelExpr} AS mapel, p.guru_id, 1 AS is_last_opened
           FROM projects p
           LEFT JOIN users u ON p.guru_id = u.id
           WHERE p.id = $1 AND (p.class_id = $2 OR p.class_id IS NULL) AND p.status = 'aktif'
             ${pFilterSql}
           LIMIT 1`,
          pParams,
        );
        if (lastProj.length > 0) proyekAktif = lastProj[0];
      }
      if (!proyekAktif) {
        const pParams = [class_id];
        const pFilterSql = buildGuruMapelFilter({
          alias: "p",
          mapelExpr: projMapelExpr,
          guruId: filterGuruId,
          mapel: activeMapel,
          params: pParams,
        });
        const [proyekRows] = await db.execute(
          `SELECT p.id, p.judul, TO_CHAR(p.batas, 'DD Mon YYYY') AS batas, ${projMapelExpr} AS mapel, p.guru_id, 0 AS is_last_opened
           FROM projects p
           LEFT JOIN users u ON p.guru_id = u.id
           WHERE (p.class_id = $1 OR p.class_id IS NULL) AND p.status = 'aktif'
             ${pFilterSql}
           ORDER BY p.batas ASC LIMIT 1`,
          pParams,
        );
        if (proyekRows.length > 0) proyekAktif = proyekRows[0];
      }

      let materiTerakhir = null;
      if (activity.last_material_id) {
        const mParams = [activity.last_material_id, class_id];
        const mFilterSql = buildGuruMapelFilter({
          alias: "m",
          mapelExpr: matMapelExpr,
          guruId: filterGuruId,
          mapel: activeMapel,
          params: mParams,
        });
        const [lastMat] = await db.execute(
          `SELECT m.id, m.judul, m.pertemuan, ${matMapelExpr} AS mapel, m.guru_id, 1 AS is_last_opened
           FROM materials m
           LEFT JOIN users u ON m.guru_id = u.id
           WHERE m.id = $1 AND (m.class_id = $2 OR m.class_id IS NULL)
             ${mFilterSql}
           LIMIT 1`,
          mParams,
        );
        if (lastMat.length > 0) materiTerakhir = lastMat[0];
      }
      if (!materiTerakhir) {
        const completedSet = await getCompletedPertemuanSet(
          siswaId,
          filterGuruId,
          activeMapel,
        );
        let maxUnlocked = 1;
        while (completedSet.has(maxUnlocked)) {
          maxUnlocked++;
        }
        const mParams = [class_id, maxUnlocked];
        const mFilterSql = buildGuruMapelFilter({
          alias: "m",
          mapelExpr: matMapelExpr,
          guruId: filterGuruId,
          mapel: activeMapel,
          params: mParams,
        });
        const [materiRows] = await db.execute(
          `SELECT m.id, m.judul, m.pertemuan, ${matMapelExpr} AS mapel, m.guru_id, 0 AS is_last_opened
           FROM materials m
           LEFT JOIN users u ON m.guru_id = u.id
           WHERE (m.class_id = $1 OR m.class_id IS NULL) AND m.pertemuan <= $2
             ${mFilterSql}
           ORDER BY m.pertemuan DESC LIMIT 1`,
          mParams,
        );
        if (materiRows.length > 0) materiTerakhir = materiRows[0];
      }

      const nParams = [siswaId];
      const nFilterSql = buildGuruMapelFilter({
        alias: "p",
        mapelExpr: projMapelExpr,
        guruId: filterGuruId,
        mapel: activeMapel,
        params: nParams,
      });
      const [nilaiRows] = await db.execute(
        `SELECT g.nilai, p.judul AS nama_proyek
         FROM grades g
         JOIN submission s ON g.submission_id = s.id
         JOIN projects p ON s.proyek_id = p.id
         LEFT JOIN users u ON p.guru_id = u.id
         WHERE s.user_id = $1 ${nFilterSql}
         ORDER BY g.graded_at DESC LIMIT 1`,
        nParams,
      );

      let nilaiTerbaru = nilaiRows.length > 0 ? nilaiRows[0] : null;
      if (!nilaiTerbaru && classInfo[0].kelompok === "Kontrol") {
        const [ctrlRows] = await db.execute(
          `SELECT test_type, score, correct_count, total_questions
           FROM control_test_results
           WHERE user_id = $1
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
        const dynSummary = await getFormativeQuizSummary(
          siswaId,
          activeMapel,
          filterGuruId,
          class_id,
        );
        if (dynSummary.pertemuan_selesai > 0 && dynSummary.nilai_akumulasi !== null) {
          nilaiTerbaru = {
            nilai: dynSummary.nilai_akumulasi,
            nama_proyek: `Kuis Formatif (${dynSummary.pertemuan_selesai}/${dynSummary.total_pertemuan || dynSummary.pertemuan_selesai} pertemuan)`,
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
// 11. API KUIS FORMATIF (AKUMULASI 8 PERTEMUAN / 20 SOAL) & NILAI SISWA
//
async function getFormativeQuizSummary(userId, mapel = "", guruId = null, classId = null) {
  await ensureMapelColumns();
  const hasQuizMapel = await hasColumn("formative_quiz_results", "mapel");
  const hasQuizGuru = await hasColumn("formative_quiz_results", "guru_id");
  const hasMatMapel = await hasColumn("materials", "mapel");
  const cleanMapel = String(mapel || "").trim();
  const cleanGuruId = parsePositiveInt(guruId);
  const cleanClassId = parsePositiveInt(classId);

  const selectCols = [
    "pertemuan",
    "correct_count",
    "total_questions",
    "score",
    "answers_json",
    "submitted_at",
    ...(hasQuizMapel ? ["mapel"] : []),
    ...(hasQuizGuru ? ["guru_id"] : []),
  ].join(", ");

  const params = [userId];
  const whereParts = [];
  if (hasQuizGuru && cleanGuruId) {
    params.push(cleanGuruId);
    whereParts.push(`guru_id = $${params.length}`);
  }
  if (hasQuizMapel && cleanMapel) {
    params.push(cleanMapel);
    whereParts.push(
      `LOWER(TRIM(COALESCE(mapel, ''))) = LOWER(TRIM($${params.length}))`,
    );
  }
  const extraSql = whereParts.length ? ` AND ${whereParts.join(" AND ")}` : "";
  const [rows] = await db.execute(
    `SELECT ${selectCols}
     FROM formative_quiz_results
     WHERE user_id = $1${extraSql}
     ORDER BY pertemuan ASC`,
    params,
  );

  // Hitung jumlah materi/pertemuan aktual yang diunggah guru sesuai konteks (class_id + mapel + guru_id)
  let studentClassId = cleanClassId;
  if (!studentClassId) {
    try {
      const [cmRows] = await db.execute(
        `SELECT class_id FROM class_members WHERE siswa_id = $1 LIMIT 1`,
        [userId],
      );
      studentClassId = cmRows[0]?.class_id || null;
    } catch (_) {}
  }

  const matMapelExpr = hasMatMapel
    ? "COALESCE(NULLIF(TRIM(m.mapel), ''), NULLIF(TRIM(u.mapel), ''))"
    : "NULLIF(TRIM(u.mapel), '')";
  const mParams = [];
  const mWhere = [];
  if (studentClassId) {
    mParams.push(studentClassId);
    mWhere.push(`(m.class_id = $${mParams.length} OR m.class_id IS NULL)`);
  }
  if (cleanGuruId) {
    mParams.push(cleanGuruId);
    mWhere.push(`m.guru_id = $${mParams.length}`);
  }
  if (cleanMapel) {
    mParams.push(cleanMapel);
    mWhere.push(
      `LOWER(TRIM(COALESCE(${matMapelExpr}, ''))) = LOWER(TRIM($${mParams.length}))`,
    );
  }
  const mWhereSql = mWhere.length ? `WHERE ${mWhere.join(" AND ")}` : "";

  let totalPertemuan = 0;
  let totalSoalTersedia = 0;
  try {
    const [matCountRows] = await db.execute(
      `SELECT COUNT(DISTINCT m.pertemuan)::int AS total_pertemuan,
              COUNT(DISTINCT m.id)::int AS total_materi
       FROM materials m
       LEFT JOIN users u ON m.guru_id = u.id
       ${mWhereSql}`,
      mParams,
    );
    totalPertemuan = Number(matCountRows[0]?.total_pertemuan || 0);

    const [qCountRows] = await db.execute(
      `SELECT COUNT(qf.id)::int AS total_soal
       FROM quiz_formative qf
       JOIN materials m ON m.id = qf.material_id
       LEFT JOIN users u ON m.guru_id = u.id
       ${mWhereSql}`,
      mParams,
    );
    totalSoalTersedia = Number(qCountRows[0]?.total_soal || 0);
  } catch (_) {}

  const totalBenar = rows.reduce(
    (acc, r) => acc + Number(r.correct_count || 0),
    0,
  );
  const totalDikerjakan = rows.reduce(
    (acc, r) => acc + Number(r.total_questions || 0),
    0,
  );
  const sumScores = rows.reduce((acc, r) => acc + Number(r.score || 0), 0);
  const effectivePertemuan = Math.max(totalPertemuan, rows.length);
  const nilaiAkumulasi =
    rows.length > 0
      ? effectivePertemuan > 0
        ? Math.round(sumScores / effectivePertemuan)
        : totalDikerjakan > 0
          ? Math.round((totalBenar / totalDikerjakan) * 100)
          : 0
      : null;

  return {
    total_benar: totalBenar,
    total_soal_dikerjakan: totalDikerjakan,
    total_soal_keseluruhan: Math.max(totalSoalTersedia, totalDikerjakan),
    total_pertemuan: totalPertemuan,
    pertemuan_selesai: rows.length,
    nilai_akumulasi: nilaiAkumulasi,
    nilai_rata_rata:
      totalDikerjakan > 0
        ? Math.round((totalBenar / totalDikerjakan) * 100)
        : null,
    per_pertemuan: rows,
  };
}

app.post(
  "/api/quiz/submit",
  authenticateToken,
  requireRole("siswa"),
  async (req, res) => {
    try {
      const pertemuan = Number(req.body.pertemuan);
      const correct_count = Number(req.body.correct_count);
      const total_questions = Number(req.body.total_questions);
      const mapel = String(req.body.mapel || "").trim() || null;
      const guru_id = parsePositiveInt(req.body.guru_id ?? req.body.guruId);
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

      const hasQuizMapel = await hasColumn("formative_quiz_results", "mapel");
      const hasQuizGuru = await hasColumn("formative_quiz_results", "guru_id");
      const dupParams = [req.user.id, pertemuan];
      const dupParts = [];
      if (hasQuizGuru && guru_id) {
        dupParams.push(guru_id);
        dupParts.push(`guru_id = $${dupParams.length}`);
      }
      if (hasQuizMapel && mapel) {
        dupParams.push(mapel);
        dupParts.push(
          `LOWER(TRIM(COALESCE(mapel, ''))) = LOWER(TRIM($${dupParams.length}))`,
        );
      }
      const dupExtra = dupParts.length ? ` AND ${dupParts.join(" AND ")}` : "";
      const [existingAttempt] = await db.execute(
        `SELECT id FROM formative_quiz_results
         WHERE user_id = $1 AND pertemuan = $2${dupExtra}
         LIMIT 1`,
        dupParams,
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

      const insCols = [
        "user_id",
        "pertemuan",
        "correct_count",
        "total_questions",
        "score",
        "answers_json",
      ];
      const insVals = [
        req.user.id,
        pertemuan,
        correct_count,
        total_questions,
        score,
        answers_json,
      ];
      if (hasQuizMapel) {
        insCols.push("mapel");
        insVals.push(mapel);
      }
      if (hasQuizGuru) {
        insCols.push("guru_id");
        insVals.push(guru_id);
      }
      const placeholders = insVals.map((_, i) => `$${i + 1}`).join(", ");
      await db.execute(
        `INSERT INTO formative_quiz_results (${insCols.join(", ")}) VALUES (${placeholders})`,
        insVals,
      );

      const summary = await getFormativeQuizSummary(
        req.user.id,
        mapel,
        guru_id,
      );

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

app.get(
  "/api/quiz/summary",
  authenticateToken,
  requireRole("siswa"),
  async (req, res) => {
    try {
      const mapel = String(req.query.mapel || "").trim();
      const guruId = parsePositiveInt(req.query.guru_id ?? req.query.guruId);
      const summary = await getFormativeQuizSummary(req.user.id, mapel, guruId);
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

app.get(
  "/api/student/grades",
  authenticateToken,
  requireRole("siswa"),
  async (req, res) => {
    try {
      await ensureMapelColumns();
      const filterMapel = String(req.query.mapel || "").trim();
      const filterGuruId = parsePositiveInt(req.query.guru_id ?? req.query.guruId);
      let activeMapel = filterMapel;
      if (!activeMapel && filterGuruId) {
        activeMapel = (await resolveGuruMapel(filterGuruId)) || "";
      }

      const filterClassId = parsePositiveInt(req.query.class_id ?? req.query.classId);
      const formativeSummary = await getFormativeQuizSummary(
        req.user.id,
        activeMapel,
        filterGuruId,
        filterClassId,
      );
      const hasProjMapel = await hasColumn("projects", "mapel");
      const projMapelExpr = hasProjMapel
        ? "COALESCE(NULLIF(TRIM(p.mapel), ''), NULLIF(TRIM(po.mapel), ''))"
        : "NULLIF(TRIM(po.mapel), '')";

      const pParams = [req.user.id, req.user.id, req.user.id];
      const pFilterSql = buildGuruMapelFilter({
        alias: "p",
        mapelExpr: projMapelExpr,
        guruId: filterGuruId,
        mapel: activeMapel,
        params: pParams,
      });

      const [projectGrades] = await db.execute(
        `SELECT DISTINCT p.id AS proyek_id, p.judul AS nama_proyek, s.nama_kelompok, s.status AS submission_status,
                s.submitted_at,
                p.guru_id,
                po.nama AS nama_guru_pengampu,
                ${projMapelExpr} AS mapel,
                sm.role_kelompok,
                COALESCE(sm.nilai, g.nilai) AS nilai,
                COALESCE(sm.feedback, g.feedback) AS feedback,
                COALESCE(sm.graded_at, g.graded_at) AS graded_at,
                COALESCE(u.nama, po.nama) AS nama_guru
         FROM submission s
         JOIN projects p ON s.proyek_id = p.id
         LEFT JOIN users po ON po.id = p.guru_id
         LEFT JOIN submission_members sm ON sm.submission_id = s.id AND sm.user_id = $1
         LEFT JOIN grades g ON g.submission_id = s.id
         LEFT JOIN users u ON COALESCE(sm.guru_id, g.guru_id) = u.id
         WHERE (s.user_id = $2 OR sm.user_id = $3) ${pFilterSql}
         ORDER BY s.submitted_at DESC`,
        pParams,
      );

      const [controlRows] = await db.execute(
        `SELECT test_type, correct_count, total_questions, score, submitted_at
         FROM control_test_results
         WHERE user_id = $1`,
        [req.user.id],
      );
      const controlTests = {
        pretest: controlRows.find((r) => r.test_type === "pretest") || null,
        posttest: controlRows.find((r) => r.test_type === "posttest") || null,
      };

      let prepostTests = { pretest: null, posttest: null };
      try {
        await ensureResearchTables();
        const [ppRows] = await db.execute(
          `SELECT r.test_type, r.correct_count, r.total_questions, r.score, r.submitted_at,
                  r.feedback, r.feedback_at, g.nama AS guru_nama
           FROM prepost_results r
           LEFT JOIN users g ON g.id = r.guru_id
           WHERE r.user_id = $1`,
          [req.user.id],
        );
        prepostTests = {
          pretest: ppRows.find((r) => r.test_type === "pretest") || null,
          posttest: ppRows.find((r) => r.test_type === "posttest") || null,
        };
      } catch (_) {}

      return res.json({
        success: true,
        data: {
          formative: formativeSummary,
          projects: projectGrades,
          prepost_tests: prepostTests,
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
// 12. API TES KELAS KONTROL (PRETEST & POSTTEST 20 SOAL)
//
async function ensureControlTestFeedbackColumns() {
  const cols = [
    "ADD COLUMN IF NOT EXISTS feedback TEXT NULL",
    "ADD COLUMN IF NOT EXISTS guru_id BIGINT NULL",
    "ADD COLUMN IF NOT EXISTS feedback_at TIMESTAMPTZ NULL",
  ];
  for (const col of cols) {
    try {
      await db.execute(`ALTER TABLE control_test_results ${col}`);
    } catch (_) {}
  }
}

async function getControlTestSummary(userId) {
  await ensureControlTestFeedbackColumns();
  const [rows] = await db.execute(
    `SELECT c.id, c.test_type, c.correct_count, c.total_questions, c.score, c.answers_json, c.submitted_at,
            c.feedback, c.feedback_at, g.nama AS guru_nama
     FROM control_test_results c
     LEFT JOIN users g ON g.id = c.guru_id
     WHERE c.user_id = $1`,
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
        return res.status(400).json({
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
        `SELECT id FROM control_test_results WHERE user_id = $1 AND test_type = $2 LIMIT 1`,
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
          `SELECT id FROM control_test_results WHERE user_id = $1 AND test_type = 'pretest' LIMIT 1`,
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
         VALUES ($1, $2, $3, $4, $5, $6)`,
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
        `SELECT c.id, c.user_id, u.nama AS siswa_nama, u.nis, cl.nama AS nama_kelas,
                c.test_type, c.correct_count, c.total_questions, c.score,
                c.submitted_at, c.feedback, c.feedback_at, g.nama AS guru_nama
         FROM control_test_results c
         JOIN users u ON u.id = c.user_id
         LEFT JOIN class_members cm ON cm.siswa_id = u.id
         LEFT JOIN classes cl ON cl.id = cm.class_id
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
      const feedback = req.body.feedback
        ? String(req.body.feedback).trim()
        : "";
      if (!Number.isInteger(id) || id <= 0) {
        return res
          .status(400)
          .json({ success: false, message: "ID hasil tes tidak valid." });
      }
      await db.execute(
        `UPDATE control_test_results
         SET feedback = $1, guru_id = $2, feedback_at = CURRENT_TIMESTAMP
         WHERE id = $3`,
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
// 13. TEST API
//
app.get("/api", (req, res) => {
  res.json({
    success: true,
    message: "Selamat datang di Ardu-Labs API!",
  });
});

//
// 14. API PENGUMPULAN TUGAS
//
app.post("/api/submission", handleSubmissionUpload, async (req, res) => {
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

  let uploadedStoragePath = null;

  try {
    const uploaded = await uploadToSupabaseBucket(
      "submissions",
      req.file,
      `project_${proyek_id}`,
    );

    uploadedStoragePath = uploaded.filePath;
    const file_laporan_url = uploaded.publicUrl;

    if (!file_laporan_url) {
      throw new Error("Link file Supabase Storage tidak ditemukan.");
    }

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
      VALUES ($1, $2, $3, $4, $5, 'menunggu_penilaian')
      RETURNING id
    `;

    const [rows] = await db.execute(sql, [
      user_id,
      proyek_id,
      nama_kelompok,
      tautan_video,
      file_laporan_url,
    ]);

    const submissionId = rows[0].id;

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
         VALUES ($1, $2, $3)`,
        [submissionId, uid, mem.role_kelompok],
      );
    }

    return res.status(201).json({
      success: true,
      message: "Tugas berhasil dikumpulkan!",
      submission_id: submissionId,
      file_link: file_laporan_url,
    });
  } catch (error) {
    console.error("Submission error:", error.message);

    if (uploadedStoragePath) {
      await removeFromSupabaseBucket("submissions", uploadedStoragePath);
    }

    return res.status(500).json({
      success: false,
      message: `Gagal memproses pengumpulan tugas: ${error.message}`,
    });
  }
});

//
// 15. API PENILAIAN & MONITORING PROGRESS GURU
//
app.get(
  "/api/guru/penilaian",
  authenticateToken,
  requireRole("guru", "admin"),
  async (req, res) => {
    try {
      const guruId = req.user.id;
      const isGuru = req.user.role === "guru";

      await ensureClassTeachersTable();
      const [students] = await db.execute(
        `SELECT DISTINCT u.id, u.nama, u.nis, c.id AS class_id, c.nama AS nama_kelas, c.kelompok
         FROM users u
         JOIN class_members cm ON cm.siswa_id = u.id
         JOIN classes c ON cm.class_id = c.id
         WHERE u.role = 'siswa'
           ${isGuru ? "AND (c.guru_id = $1 OR c.guru_id IS NULL OR EXISTS (SELECT 1 FROM class_teachers ct WHERE ct.class_id = c.id AND ct.guru_id = $1))" : ""}
         ORDER BY c.nama ASC, u.nama ASC`,
        isGuru ? [guruId] : [],
      );

      // Hitung jumlah pertemuan materi aktual milik guru ini (bukan hardcoded 8)
      const [matCountRows] = await db.execute(
        `SELECT COUNT(DISTINCT pertemuan)::int AS total_pertemuan
         FROM materials
         ${isGuru ? "WHERE guru_id = $1" : ""}`,
        isGuru ? [guruId] : [],
      );
      const totalPertemuanGuru = Number(matCountRows[0]?.total_pertemuan || 0);

      const hasQuizGuru = await hasColumn("formative_quiz_results", "guru_id");
      const [allQuizRows] = hasQuizGuru && isGuru
        ? await db.execute(
            `SELECT user_id, pertemuan, correct_count, total_questions, score, submitted_at
             FROM formative_quiz_results
             WHERE guru_id = $1
             ORDER BY pertemuan ASC`,
            [guruId],
          )
        : await db.execute(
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
        const totalDikerjakan = rows.reduce(
          (acc, r) => acc + Number(r.total_questions || 0),
          0,
        );
        const sumScores = rows.reduce((acc, r) => acc + Number(r.score || 0), 0);
        const effectivePertemuan = Math.max(totalPertemuanGuru, rows.length);
        const nilaiAkumulasi =
          rows.length > 0 && effectivePertemuan > 0
            ? Math.round(sumScores / effectivePertemuan)
            : null;
        return {
          ...st,
          pertemuan_selesai: rows.length,
          total_pertemuan: totalPertemuanGuru,
          total_benar: totalBenar,
          total_soal: totalDikerjakan,
          nilai_akumulasi: nilaiAkumulasi,
          per_pertemuan: rows,
        };
      });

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
         ${isGuru ? "WHERE p.guru_id = $1" : ""}
         ORDER BY s.submitted_at DESC`,
        isGuru ? [guruId] : [],
      );

      const subIds = submissions.map((s) => s.submission_id);
      let membersBySub = {};
      if (subIds.length > 0) {
        const placeholders = subIds.map((_, idx) => `$${idx + 1}`).join(",");
        const [memRows] = await db.execute(
          `SELECT sm.submission_id, sm.user_id, u.nama, u.nis, sm.role_kelompok, sm.nilai, sm.feedback, sm.graded_at
           FROM submission_members sm
           JOIN users u ON sm.user_id = u.id
           WHERE sm.submission_id IN (${placeholders})
           ORDER BY CASE sm.role_kelompok
             WHEN 'Ketua' THEN 1
             WHEN 'Programing' THEN 2
             WHEN 'Documenting' THEN 3
             ELSE 4
           END, u.nama ASC`,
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
        return res.status(400).json({
          success: false,
          message: "Data nilai anggota kelompok wajib diisi.",
        });
      }

      for (const mg of member_grades) {
        const n = Number(mg.nilai);
        if (Number.isNaN(n) || n < 0 || n > 100) {
          return res.status(400).json({
            success: false,
            message: "Setiap skor anggota harus berada di antara 0 dan 100.",
          });
        }
      }

      const [subRows] = await connection.execute(
        `SELECT s.id, p.guru_id FROM submission s JOIN projects p ON s.proyek_id = p.id WHERE s.id = $1 LIMIT 1`,
        [submission_id],
      );
      if (subRows.length === 0) {
        return res.status(404).json({
          success: false,
          message: "Data submission tidak ditemukan.",
        });
      }
      if (
        req.user.role === "guru" &&
        subRows[0].guru_id &&
        subRows[0].guru_id !== req.user.id
      ) {
        return res.status(403).json({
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
           VALUES ($1, $2, $3, $4, $5, $6, CURRENT_TIMESTAMP)
           ON CONFLICT (submission_id, user_id)
           DO UPDATE SET
             role_kelompok = EXCLUDED.role_kelompok,
             nilai = EXCLUDED.nilai,
             feedback = EXCLUDED.feedback,
             guru_id = EXCLUDED.guru_id,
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
        `SELECT id FROM grades WHERE submission_id = $1 LIMIT 1`,
        [submission_id],
      );
      if (existingGrade.length > 0) {
        await connection.execute(
          `UPDATE grades SET guru_id = $1, nilai = $2, feedback = $3, graded_at = CURRENT_TIMESTAMP WHERE submission_id = $4`,
          [req.user.id, avgNilai, summaryFeedback, submission_id],
        );
      } else {
        await connection.execute(
          `INSERT INTO grades (submission_id, guru_id, nilai, feedback) VALUES ($1, $2, $3, $4)`,
          [submission_id, req.user.id, avgNilai, summaryFeedback],
        );
      }

      await connection.execute(
        `UPDATE submission SET status = $1 WHERE id = $2`,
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
// 16. MENJALANKAN SERVER LOKAL & EKSPOR HANDLER VERCEL
//
//
// 7B. KUIS FORMATIF DINAMIS, PRETEST/POSTTEST (EKSPERIMEN & KONTROL), & REKAP PENILAIAN
//
async function ensureResearchTables() {
  await db.query(`
    CREATE TABLE IF NOT EXISTS quiz_formative (
      id SERIAL PRIMARY KEY,
      material_id INTEGER NOT NULL REFERENCES materials(id) ON DELETE CASCADE,
      pertanyaan TEXT NOT NULL,
      opsi_a TEXT NOT NULL,
      opsi_b TEXT NOT NULL,
      opsi_c TEXT NOT NULL,
      opsi_d TEXT NOT NULL,
      kunci_jawaban CHAR(1) NOT NULL,
      bobot INTEGER NOT NULL DEFAULT 10,
      urutan INTEGER NOT NULL DEFAULT 1,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);
  await db.query(`
    CREATE TABLE IF NOT EXISTS prepost_questions (
      id SERIAL PRIMARY KEY,
      test_type VARCHAR(20) NOT NULL,
      target_kelompok VARCHAR(20) NOT NULL DEFAULT 'all',
      class_id INTEGER NULL REFERENCES classes(id) ON DELETE SET NULL,
      pertanyaan TEXT NOT NULL,
      opsi_a TEXT NOT NULL,
      opsi_b TEXT NOT NULL,
      opsi_c TEXT NOT NULL,
      opsi_d TEXT NOT NULL,
      kunci_jawaban CHAR(1) NOT NULL,
      poin INTEGER NOT NULL DEFAULT 5,
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      created_by INTEGER NULL REFERENCES users(id) ON DELETE SET NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);
  await db.query(`
    CREATE TABLE IF NOT EXISTS prepost_results (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      test_type VARCHAR(20) NOT NULL,
      correct_count INTEGER NOT NULL DEFAULT 0,
      total_questions INTEGER NOT NULL DEFAULT 0,
      score INTEGER NOT NULL DEFAULT 0,
      answers_json TEXT NULL,
      feedback TEXT NULL,
      guru_id INTEGER NULL REFERENCES users(id) ON DELETE SET NULL,
      feedback_at TIMESTAMP NULL,
      submitted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      UNIQUE (user_id, test_type)
    )
  `);
}

app.get("/api/materials/:id/quiz", authenticateToken, async (req, res) => {
  try {
    await ensureResearchTables();
    const materialId = Number(req.params.id);
    if (!Number.isInteger(materialId) || materialId <= 0) {
      return res
        .status(400)
        .json({ success: false, message: "ID materi tidak valid." });
    }
    const isStaff = ["guru", "admin"].includes(req.user.role);
    const cols = isStaff
      ? "id, material_id, pertanyaan, opsi_a, opsi_b, opsi_c, opsi_d, kunci_jawaban, bobot, urutan"
      : "id, material_id, pertanyaan, opsi_a, opsi_b, opsi_c, opsi_d, bobot, urutan";
    const [rows] = await db.execute(
      `SELECT ${cols} FROM quiz_formative WHERE material_id = $1 ORDER BY urutan ASC, id ASC`,
      [materialId],
    );
    return res.json({ success: true, data: rows });
  } catch (error) {
    console.error("Get material quiz error:", error);
    return res
      .status(500)
      .json({ success: false, message: "Gagal mengambil soal kuis materi." });
  }
});

app.put(
  "/api/materials/:id/quiz",
  authenticateToken,
  requireRole("guru", "admin"),
  async (req, res) => {
    try {
      await ensureResearchTables();
      const materialId = Number(req.params.id);
      const questions = Array.isArray(req.body.questions)
        ? req.body.questions
        : [];
      if (!Number.isInteger(materialId) || materialId <= 0) {
        return res
          .status(400)
          .json({ success: false, message: "ID materi tidak valid." });
      }
      await db.execute(
        `DELETE FROM quiz_formative WHERE material_id = $1`,
        [materialId],
      );
      for (let i = 0; i < questions.length; i++) {
        const q = questions[i];
        if (!q.pertanyaan || !q.opsi_a || !q.opsi_b || !q.opsi_c || !q.opsi_d)
          continue;
        const kunci = ["A", "B", "C", "D"].includes(
          String(q.kunci_jawaban || "").toUpperCase(),
        )
          ? String(q.kunci_jawaban).toUpperCase()
          : "A";
        const bobot = Number(q.bobot) > 0 ? Number(q.bobot) : 10;
        await db.execute(
          `INSERT INTO quiz_formative
         (material_id, pertanyaan, opsi_a, opsi_b, opsi_c, opsi_d, kunci_jawaban, bobot, urutan)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
          [
            materialId,
            String(q.pertanyaan).trim(),
            String(q.opsi_a).trim(),
            String(q.opsi_b).trim(),
            String(q.opsi_c).trim(),
            String(q.opsi_d).trim(),
            kunci,
            bobot,
            i + 1,
          ],
        );
      }
      return res.json({
        success: true,
        message: "Soal kuis formatif berhasil disimpan.",
      });
    } catch (error) {
      console.error("Save material quiz error:", error);
      return res.status(500).json({
        success: false,
        message: "Gagal menyimpan soal kuis formatif.",
      });
    }
  },
);

app.get(
  "/api/guru/prepost-questions",
  authenticateToken,
  requireRole("guru", "admin"),
  async (req, res) => {
    try {
      await ensureResearchTables();
      const [rows] = await db.execute(
        `SELECT q.*, c.nama AS nama_kelas
       FROM prepost_questions q
       LEFT JOIN classes c ON c.id = q.class_id
       ORDER BY q.test_type ASC, q.id ASC`,
      );
      return res.json({ success: true, data: rows });
    } catch (error) {
      console.error("Get prepost questions error:", error);
      return res.status(500).json({
        success: false,
        message: "Gagal mengambil soal Pretest/Posttest.",
      });
    }
  },
);

app.post(
  "/api/guru/prepost-questions",
  authenticateToken,
  requireRole("guru", "admin"),
  async (req, res) => {
    try {
      await ensureResearchTables();
      const b = req.body || {};
      const test_type = ["pretest", "posttest"].includes(
        String(b.test_type).toLowerCase(),
      )
        ? String(b.test_type).toLowerCase()
        : "pretest";
      const target_kelompok = ["all", "eksperimen", "kontrol"].includes(
        String(b.target_kelompok).toLowerCase(),
      )
        ? String(b.target_kelompok).toLowerCase()
        : "all";
      const class_id = b.class_id ? Number(b.class_id) : null;
      const kunci = ["A", "B", "C", "D"].includes(
        String(b.kunci_jawaban || "").toUpperCase(),
      )
        ? String(b.kunci_jawaban).toUpperCase()
        : "A";
      const poin = Number(b.poin) > 0 ? Number(b.poin) : 5;
      const is_active = b.is_active !== false;

      if (!b.pertanyaan || !b.opsi_a || !b.opsi_b || !b.opsi_c || !b.opsi_d) {
        return res.status(400).json({
          success: false,
          message: "Pertanyaan dan semua opsi (A-D) wajib diisi.",
        });
      }

      const [rows] = await db.execute(
        `INSERT INTO prepost_questions
       (test_type, target_kelompok, class_id, pertanyaan, opsi_a, opsi_b, opsi_c, opsi_d, kunci_jawaban, poin, is_active, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
       RETURNING *`,
        [
          test_type,
          target_kelompok,
          class_id,
          String(b.pertanyaan).trim(),
          String(b.opsi_a).trim(),
          String(b.opsi_b).trim(),
          String(b.opsi_c).trim(),
          String(b.opsi_d).trim(),
          kunci,
          poin,
          is_active,
          req.user.id,
        ],
      );
      return res.json({
        success: true,
        message: "Soal berhasil ditambahkan.",
        data: rows[0],
      });
    } catch (error) {
      console.error("Create prepost question error:", error);
      return res
        .status(500)
        .json({ success: false, message: "Gagal menambahkan soal." });
    }
  },
);

app.put(
  "/api/guru/prepost-questions/:id",
  authenticateToken,
  requireRole("guru", "admin"),
  async (req, res) => {
    try {
      await ensureResearchTables();
      const id = Number(req.params.id);
      const b = req.body || {};
      const test_type = ["pretest", "posttest"].includes(
        String(b.test_type).toLowerCase(),
      )
        ? String(b.test_type).toLowerCase()
        : "pretest";
      const target_kelompok = ["all", "eksperimen", "kontrol"].includes(
        String(b.target_kelompok).toLowerCase(),
      )
        ? String(b.target_kelompok).toLowerCase()
        : "all";
      const class_id = b.class_id ? Number(b.class_id) : null;
      const kunci = ["A", "B", "C", "D"].includes(
        String(b.kunci_jawaban || "").toUpperCase(),
      )
        ? String(b.kunci_jawaban).toUpperCase()
        : "A";
      const poin = Number(b.poin) > 0 ? Number(b.poin) : 5;
      const is_active = b.is_active !== false;

      await db.execute(
        `UPDATE prepost_questions
       SET test_type = $1, target_kelompok = $2, class_id = $3, pertanyaan = $4,
           opsi_a = $5, opsi_b = $6, opsi_c = $7, opsi_d = $8, kunci_jawaban = $9,
           poin = $10, is_active = $11
       WHERE id = $12`,
        [
          test_type,
          target_kelompok,
          class_id,
          String(b.pertanyaan || "").trim(),
          String(b.opsi_a || "").trim(),
          String(b.opsi_b || "").trim(),
          String(b.opsi_c || "").trim(),
          String(b.opsi_d || "").trim(),
          kunci,
          poin,
          is_active,
          id,
        ],
      );
      return res.json({ success: true, message: "Soal berhasil diperbarui." });
    } catch (error) {
      console.error("Update prepost question error:", error);
      return res
        .status(500)
        .json({ success: false, message: "Gagal memperbarui soal." });
    }
  },
);

app.delete(
  "/api/guru/prepost-questions/:id",
  authenticateToken,
  requireRole("guru", "admin"),
  async (req, res) => {
    try {
      await ensureResearchTables();
      const id = Number(req.params.id);
      await db.execute(`DELETE FROM prepost_questions WHERE id = $1`, [id]);
      return res.json({ success: true, message: "Soal berhasil dihapus." });
    } catch (error) {
      console.error("Delete prepost question error:", error);
      return res
        .status(500)
        .json({ success: false, message: "Gagal menghapus soal." });
    }
  },
);

function shuffleForSeed(items, seedStr) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  const rand = () => {
    h = (h + 0x6d2b79f5) >>> 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const arr = items.slice();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

app.get(
  "/api/prepost/questions",
  authenticateToken,
  requireRole("siswa"),
  async (req, res) => {
    try {
      await ensureResearchTables();
      const testType = String(req.query.type || "pretest").toLowerCase();

      const [existingAttempt] = await db.execute(
        `SELECT id FROM prepost_results WHERE user_id = $1 AND test_type = $2 LIMIT 1`,
        [req.user.id, testType],
      );
      if (existingAttempt.length > 0) {
        return res.json({ success: true, locked: true, data: [] });
      }
      const [clsRows] = await db.execute(
        `SELECT c.id AS class_id, LOWER(COALESCE(c.kelompok::text, '')) AS kelompok
       FROM class_members cm
       JOIN classes c ON c.id = cm.class_id
       WHERE cm.siswa_id = $1 LIMIT 1`,
        [req.user.id],
      );
      const kelompok = clsRows[0]?.kelompok || "eksperimen";
      const classId = clsRows[0]?.class_id || null;

      const [rows] = await db.execute(
        `SELECT id, test_type, pertanyaan, opsi_a, opsi_b, opsi_c, opsi_d, poin
       FROM prepost_questions
       WHERE test_type = $1
         AND is_active = TRUE
         AND (target_kelompok = 'all' OR target_kelompok = $2)
         AND (class_id IS NULL OR class_id = $3)
       ORDER BY id ASC`,
        [testType, kelompok, classId],
      );
      // Acak urutan soal secara konsisten per siswa & jenis tes
      const shuffled = shuffleForSeed(
        rows,
        `${req.user.id}:${testType}:ardulabs`,
      );
      return res.json({ success: true, data: shuffled });
    } catch (error) {
      console.error("Get student prepost questions error:", error);
      return res
        .status(500)
        .json({ success: false, message: "Gagal mengambil soal tes." });
    }
  },
);

app.get(
  "/api/prepost/summary",
  authenticateToken,
  requireRole("siswa"),
  async (req, res) => {
    try {
      await ensureResearchTables();
      const [rows] = await db.execute(
        `SELECT r.id, r.test_type, r.correct_count, r.total_questions, r.score, r.answers_json, r.submitted_at,
              r.feedback, r.feedback_at, g.nama AS guru_nama
       FROM prepost_results r
       LEFT JOIN users g ON g.id = r.guru_id
       WHERE r.user_id = $1`,
        [req.user.id],
      );
      return res.json({
        success: true,
        data: {
          pretest: rows.find((r) => r.test_type === "pretest") || null,
          posttest: rows.find((r) => r.test_type === "posttest") || null,
        },
      });
    } catch (error) {
      console.error("Prepost summary error:", error);
      return res
        .status(500)
        .json({ success: false, message: "Gagal mengambil ringkasan tes." });
    }
  },
);

app.post(
  "/api/prepost/submit",
  authenticateToken,
  requireRole("siswa"),
  async (req, res) => {
    try {
      await ensureResearchTables();
      const test_type = String(req.body.test_type || "").toLowerCase();
      const answers = req.body.answers || {};
      if (!["pretest", "posttest"].includes(test_type)) {
        return res
          .status(400)
          .json({ success: false, message: "Jenis tes tidak valid." });
      }
      const [existing] = await db.execute(
        `SELECT id FROM prepost_results WHERE user_id = $1 AND test_type = $2 LIMIT 1`,
        [req.user.id, test_type],
      );
      if (existing.length > 0) {
        return res.status(409).json({
          success: false,
          message: `${test_type === "pretest" ? "Pretest" : "Posttest"} sudah pernah dikerjakan.`,
        });
      }

      const [questions] = await db.execute(
        `SELECT id, kunci_jawaban, poin FROM prepost_questions WHERE test_type = $1 AND is_active = TRUE`,
        [test_type],
      );

      let correctCount = 0;
      let totalQuestions = questions.length;
      if (totalQuestions === 0) {
        return res.status(400).json({
          success: false,
          message: `Belum ada soal ${test_type === "pretest" ? "Pretest" : "Posttest"} yang aktif.`,
        });
      }
      for (const q of questions) {
        const ans = String(answers[q.id] || "").toUpperCase();
        if (ans === String(q.kunci_jawaban).toUpperCase()) correctCount++;
      }

      const score =
        totalQuestions > 0
          ? Math.round((correctCount / totalQuestions) * 100)
          : 0;
      await db.execute(
        `INSERT INTO prepost_results (user_id, test_type, correct_count, total_questions, score, answers_json)
       VALUES ($1, $2, $3, $4, $5, $6)`,
        [
          req.user.id,
          test_type,
          correctCount,
          totalQuestions,
          score,
          JSON.stringify(answers),
        ],
      );

      return res.json({
        success: true,
        message: `${test_type === "pretest" ? "Pretest" : "Posttest"} berhasil disimpan!`,
        attempt: {
          test_type,
          correct_count: correctCount,
          total_questions: totalQuestions,
          score,
        },
      });
    } catch (error) {
      console.error("Prepost submit error:", error);
      return res
        .status(500)
        .json({ success: false, message: "Gagal menyimpan hasil tes." });
    }
  },
);

app.get(
  "/api/guru/penilaian-rekap",
  authenticateToken,
  requireRole("guru", "admin"),
  async (req, res) => {
    try {
      await ensureResearchTables();
      const targetGuruId =
        req.user.role === "guru"
          ? Number(req.user.id)
          : parsePositiveInt(req.query.guru_id ?? req.query.guruId);
      const prParams = [];
      const prWhere = targetGuruId
        ? (prParams.push(targetGuruId), `WHERE p.guru_id = $${prParams.length}`)
        : "";
      const [students] = await db.execute(
        `SELECT u.id, u.nama, u.nis, c.nama AS nama_kelas, c.kelompok::text AS kelompok,
              pre.score AS pretest_score, pre.correct_count AS pretest_correct, pre.total_questions AS pretest_total,
              post.score AS posttest_score, post.correct_count AS posttest_correct, post.total_questions AS posttest_total,
              COALESCE(qz.avg_quiz, NULL) AS kuis_avg, COALESCE(qz.quiz_count, 0) AS kuis_count,
              COALESCE(pr.avg_proyek, NULL) AS proyek_avg, COALESCE(pr.proyek_count, 0) AS proyek_count
       FROM users u
       LEFT JOIN class_members cm ON cm.siswa_id = u.id
       LEFT JOIN classes c ON c.id = cm.class_id
       LEFT JOIN prepost_results pre ON pre.user_id = u.id AND pre.test_type = 'pretest'
       LEFT JOIN prepost_results post ON post.user_id = u.id AND post.test_type = 'posttest'
       LEFT JOIN (
         SELECT user_id, ROUND(AVG(score)) AS avg_quiz, COUNT(*) AS quiz_count
         FROM formative_quiz_results GROUP BY user_id
       ) qz ON qz.user_id = u.id
       LEFT JOIN (
         SELECT s.user_id, ROUND(AVG(g.nilai)) AS avg_proyek, COUNT(*) AS proyek_count
         FROM submission s
         JOIN projects p ON p.id = s.proyek_id
         JOIN grades g ON g.submission_id = s.id
         ${prWhere}
         GROUP BY s.user_id
       ) pr ON pr.user_id = u.id
       WHERE u.role = 'siswa'
       ORDER BY c.kelompok ASC NULLS LAST, c.nama ASC NULLS LAST, u.nama ASC`,
        prParams,
      );
      return res.json({ success: true, data: students });
    } catch (error) {
      console.error("Get penilaian rekap error:", error);
      return res
        .status(500)
        .json({ success: false, message: "Gagal mengambil rekap penilaian." });
    }
  },
);

app.get(
  "/api/guru/prepost-detail/:userId",
  authenticateToken,
  requireRole("guru", "admin"),
  async (req, res) => {
    try {
      await ensureResearchTables();
      const userId = parsePositiveInt(req.params.userId);
      if (!userId) {
        return res
          .status(400)
          .json({ success: false, message: "ID siswa tidak valid." });
      }

      const [results] = await db.execute(
        `SELECT r.id, r.test_type, r.correct_count, r.total_questions, r.score,
                r.answers_json, r.submitted_at, r.feedback, r.feedback_at, g.nama AS guru_nama
         FROM prepost_results r
         LEFT JOIN users g ON g.id = r.guru_id
         WHERE r.user_id = $1`,
        [userId],
      );

      const [allQuestions] = await db.execute(
        `SELECT id, test_type, pertanyaan, opsi_a, opsi_b, opsi_c, opsi_d, kunci_jawaban, poin
         FROM prepost_questions
         ORDER BY id ASC`,
      );

      const qByType = { pretest: [], posttest: [] };
      for (const q of allQuestions) {
        const t = String(q.test_type || "").toLowerCase();
        if (qByType[t]) qByType[t].push(q);
      }

      const LETTERS = ["A", "B", "C", "D"];
      const buildDetail = (type) => {
        const r = results.find(
          (row) => String(row.test_type || "").toLowerCase() === type,
        );
        if (!r) return null;

        let parsed = {};
        try {
          parsed =
            typeof r.answers_json === "string"
              ? JSON.parse(r.answers_json)
              : r.answers_json || {};
        } catch (e) {
          parsed = {};
        }

        const questions = qByType[type] || [];
        const items = questions
          .map((q, idx) => {
            const rawAns = Array.isArray(parsed)
              ? LETTERS[parsed[idx]] || ""
              : parsed && typeof parsed === "object"
                ? parsed[q.id] ?? parsed[String(q.id)] ?? ""
                : "";
            const studentAnswer = String(rawAns || "").trim().toUpperCase();
            const key = String(q.kunci_jawaban || "").trim().toUpperCase();
            return {
              id: q.id,
              pertanyaan: q.pertanyaan,
              opsi_a: q.opsi_a,
              opsi_b: q.opsi_b,
              opsi_c: q.opsi_c,
              opsi_d: q.opsi_d,
              poin: q.poin,
              kunci_jawaban: key,
              student_answer: studentAnswer,
              is_correct: Boolean(studentAnswer) && studentAnswer === key,
            };
          })
          .filter((item) => item.student_answer || true);

        return {
          id: r.id,
          test_type: type,
          correct_count: r.correct_count,
          total_questions: r.total_questions,
          score: r.score,
          submitted_at: r.submitted_at,
          feedback: r.feedback,
          feedback_at: r.feedback_at,
          guru_nama: r.guru_nama,
          items,
        };
      };

      return res.json({
        success: true,
        data: {
          pretest: buildDetail("pretest"),
          posttest: buildDetail("posttest"),
        },
      });
    } catch (error) {
      console.error("Get prepost detail error:", error);
      return res.status(500).json({
        success: false,
        message: "Gagal mengambil rincian jawaban Pretest/Posttest.",
      });
    }
  },
);

//
// 7C. MASTER MATA PELAJARAN (SUBJECTS) & DAFTAR MAPEL SISWA
//
async function ensureSubjectsTable() {
  await db.query(`
    CREATE TABLE IF NOT EXISTS subjects (
      id SERIAL PRIMARY KEY,
      nama VARCHAR(120) NOT NULL UNIQUE,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);
  await db.query(`
    INSERT INTO subjects (nama)
    SELECT DISTINCT TRIM(mapel)
    FROM users
    WHERE role = 'guru' AND mapel IS NOT NULL AND TRIM(mapel) <> ''
    ON CONFLICT (nama) DO NOTHING
  `);
}

app.get("/api/subjects", authenticateToken, async (req, res) => {
  try {
    await ensureSubjectsTable();
    const [rows] = await db.execute(
      `SELECT id, nama FROM subjects ORDER BY nama ASC`,
    );
    return res.json({ success: true, data: rows });
  } catch (error) {
    console.error("Get subjects error:", error);
    return res.status(500).json({
      success: false,
      message: "Gagal mengambil daftar mata pelajaran.",
    });
  }
});

app.post(
  "/api/subjects",
  authenticateToken,
  requireRole("admin", "guru"),
  async (req, res) => {
    try {
      await ensureSubjectsTable();
      const nama = String(req.body?.nama || "").trim();
      if (!nama) {
        return res.status(400).json({
          success: false,
          message: "Nama mata pelajaran wajib diisi.",
        });
      }
      const [rows] = await db.execute(
        `INSERT INTO subjects (nama) VALUES ($1)
       ON CONFLICT (nama) DO UPDATE SET nama = EXCLUDED.nama
       RETURNING id, nama`,
        [nama],
      );
      return res.json({
        success: true,
        message: "Mata pelajaran berhasil disimpan.",
        data: rows[0],
      });
    } catch (error) {
      console.error("Create subject error:", error);
      return res
        .status(500)
        .json({ success: false, message: "Gagal menambahkan mata pelajaran." });
    }
  },
);

app.get(
  "/api/student/subjects",
  authenticateToken,
  requireRole("siswa"),
  async (req, res) => {
    try {
      await ensureClassTeachersTable();
      const [rows] = await db.execute(
        `SELECT DISTINCT
           c.id AS class_id,
           c.nama AS nama_kelas,
           c.kelompok,
           g.id AS guru_id,
           g.id AS subject_id,
           COALESCE(NULLIF(TRIM(g.mapel), ''), NULLIF(TRIM(c.mapel), ''), 'Mata Pelajaran') AS mapel,
           g.nama AS guru_nama
         FROM class_members cm
         JOIN classes c ON c.id = cm.class_id
         JOIN (
           SELECT ct.class_id, ct.guru_id
           FROM class_teachers ct
           UNION
           SELECT c2.id AS class_id, c2.guru_id
           FROM classes c2
           WHERE c2.guru_id IS NOT NULL
         ) assigned ON assigned.class_id = c.id
         JOIN users g ON g.id = assigned.guru_id
         WHERE cm.siswa_id = $1
         ORDER BY mapel ASC, g.nama ASC`,
        [req.user.id],
      );
      return res.json({ success: true, data: rows });
    } catch (error) {
      console.error("Get student subjects error:", error);
      return res.status(500).json({
        success: false,
        message: "Gagal mengambil daftar mapel siswa.",
      });
    }
  },
);

async function canGuruAccessRecord(reqUser, recordGuruId) {
  if (!reqUser || reqUser.role !== "guru") return true;
  if (!recordGuruId) return false;
  return Number(recordGuruId) === Number(reqUser.id);
}

async function ensureClassTeachersTable() {
  await db.query(`
    CREATE TABLE IF NOT EXISTS class_teachers (
      id SERIAL PRIMARY KEY,
      class_id INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
      guru_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      UNIQUE (class_id, guru_id)
    )
  `);
}

app.get(
  "/api/classes/:id/teachers",
  authenticateToken,
  requireRole("admin", "guru"),
  async (req, res) => {
    try {
      await ensureClassTeachersTable();
      const classId = Number(req.params.id);
      const [rows] = await db.execute(
        `SELECT ct.guru_id, u.nama, u.mapel
       FROM class_teachers ct
       JOIN users u ON u.id = ct.guru_id
       WHERE ct.class_id = $1
       ORDER BY u.nama ASC`,
        [classId],
      );
      return res.json({ success: true, data: rows });
    } catch (error) {
      console.error("Get class teachers error:", error);
      return res
        .status(500)
        .json({
          success: false,
          message: "Gagal mengambil guru pengajar kelas.",
        });
    }
  },
);

app.put(
  "/api/classes/:id/teachers",
  authenticateToken,
  requireRole("admin"),
  async (req, res) => {
    try {
      await ensureClassTeachersTable();
      const classId = Number(req.params.id);
      const guruIds = Array.isArray(req.body?.guru_ids)
        ? req.body.guru_ids.map(Number).filter((x) => x > 0)
        : [];
      await db.execute(`DELETE FROM class_teachers WHERE class_id = $1`, [
        classId,
      ]);
      for (const gid of guruIds) {
        await db.execute(
          `INSERT INTO class_teachers (class_id, guru_id) VALUES ($1, $2) ON CONFLICT (class_id, guru_id) DO NOTHING`,
          [classId, gid],
        );
      }
      return res.json({
        success: true,
        message: "Guru pengajar kelas berhasil disimpan.",
      });
    } catch (error) {
      console.error("Save class teachers error:", error);
      return res
        .status(500)
        .json({
          success: false,
          message: "Gagal menyimpan guru pengajar kelas.",
        });
    }
  },
);

const adminRouter = require("./routes/admin");
const guruRouter = require("./routes/guru");
const siswaRouter = require("./routes/siswa");

app.use("/api/admin-module", adminRouter);
app.use("/api/guru-module", guruRouter);
app.use("/api/siswa-module", siswaRouter);

if (require.main === module) {
  (async () => {
    try {
      await db.query("SELECT 1");
      console.log("====");
      console.log("ARDU-LABS BACKEND");
      console.log("====");
      console.log("Supabase PostgreSQL berhasil terhubung!");
      app.listen(PORT, () => {
        console.log(`Server berjalan di http://localhost:${PORT}`);
      });
    } catch (error) {
      console.error("GAGAL MENJALANKAN BACKEND:", error.message);
    }
  })();
}

module.exports = app;
