require("dotenv").config();
const mysql = require("mysql2/promise");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { spawn } = require("child_process");

const JWT_SECRET = process.env.JWT_SECRET || "Ardulabs2026";

async function runTests() {
  console.log("===");
  console.log("MEMULAI PENGUJIAN INTEGRASI DATA PROYEK ARDU-LABS");
  console.log("===\n");

  let serverProcess = null;
  const BASE_URL = "http://localhost:3000";

  // 1. Cek apakah backend server sudah berjalan, jika belum jalankan child process
  async function isServerRunning() {
    try {
      const res = await fetch(`${BASE_URL}/api/health`);
      return res.ok;
    } catch {
      return false;
    }
  }

  const runningInitially = await isServerRunning();
  if (!runningInitially) {
    console.log("Server backend belum aktif. Menjalankan backend/index.js...");
    serverProcess = spawn("node", ["index.js"], {
      cwd: __dirname,
      stdio: "inherit",
    });
    let ready = false;
    for (let i = 0; i < 30; i++) {
      await new Promise((r) => setTimeout(r, 500));
      if (await isServerRunning()) {
        ready = true;
        break;
      }
    }
    if (!ready) {
      throw new Error("Gagal memulai server backend untuk pengujian.");
    }
    console.log("Server backend berhasil aktif di port 3000.\n");
  } else {
    console.log("Server backend sudah aktif di port 3000.\n");
  }

  const db = await mysql.createConnection({
    host: "127.0.0.1",
    port: 3306,
    user: "root",
    password: "",
    database: "ardulabs_db",
  });

  let testClass2Id = null;
  let testSiswa2Id = null;
  let createdProjectId = null;

  try {
    // 2. Ambil user admin, guru, dan siswa kelas 1
    const [admins] = await db.query(
      "SELECT id, username, role FROM users WHERE role = 'admin' LIMIT 1",
    );
    const [gurus] = await db.query(
      "SELECT id, username, role FROM users WHERE role = 'guru' LIMIT 1",
    );
    const [siswa1List] = await db.query(
      "SELECT id, username, role FROM users WHERE role = 'siswa' LIMIT 1",
    );
    const [classes] = await db.query(
      "SELECT id, nama, kelompok FROM classes LIMIT 1",
    );

    if (
      !admins.length ||
      !gurus.length ||
      !siswa1List.length ||
      !classes.length
    ) {
      throw new Error(
        "Data dasar (admin, guru, siswa, kelas) belum ada di database.",
      );
    }

    const admin = admins[0];
    const guru = gurus[0];
    const siswa1 = siswa1List[0];
    const targetClass = classes[0];

    // Buat Kelas 2 & Siswa 2 sementara untuk pengujian isolasi kelas
    const [cls2Res] = await db.execute(
      `INSERT INTO classes (nama, kelompok, guru_id, mapel, kapasitas)
       VALUES ('X TKJ 2 Uji Isolasi', 'Eksperimen', ?, 'DPK TKJ', 30)`,
      [guru.id],
    );
    testClass2Id = cls2Res.insertId;

    const pwHash = await bcrypt.hash("password123", 10);
    const [user2Res] = await db.execute(
      `INSERT INTO users (username, password_hash, role, nama, email)
       VALUES ('siswa.isolasi.uji', ?, 'siswa', 'Siswa Isolasi Uji', 'isolasi@test.com')`,
      [pwHash],
    );
    testSiswa2Id = user2Res.insertId;

    await db.execute(
      `INSERT INTO class_members (class_id, siswa_id) VALUES (?, ?)`,
      [testClass2Id, testSiswa2Id],
    );

    console.log("Konfigurasi aktor pengujian:");
    console.log(`- Admin ID: ${admin.id} (${admin.username})`);
    console.log(`- Guru ID: ${guru.id} (${guru.username})`);
    console.log(
      `- Siswa 1 (Target Kelas ID ${targetClass.id}): ID ${siswa1.id} (${siswa1.username})`,
    );
    console.log(
      `- Siswa 2 (Kelas Lain ID ${testClass2Id}): ID ${testSiswa2Id} (siswa.isolasi.uji)\n`,
    );

    const adminToken = jwt.sign(
      { id: admin.id, username: admin.username, role: "admin" },
      JWT_SECRET,
      { expiresIn: "1h" },
    );
    const guruToken = jwt.sign(
      { id: guru.id, username: guru.username, role: "guru" },
      JWT_SECRET,
      { expiresIn: "1h" },
    );
    const siswa1Token = jwt.sign(
      { id: siswa1.id, username: siswa1.username, role: "siswa" },
      JWT_SECRET,
      { expiresIn: "1h" },
    );
    const siswa2Token = jwt.sign(
      { id: testSiswa2Id, username: "siswa.isolasi.uji", role: "siswa" },
      JWT_SECRET,
      { expiresIn: "1h" },
    );

    async function apiCall(
      endpoint,
      method = "GET",
      token = null,
      body = null,
    ) {
      const headers = {};
      if (token) headers["Authorization"] = `Bearer ${token}`;
      if (body) headers["Content-Type"] = "application/json";

      const res = await fetch(`${BASE_URL}${endpoint}`, {
        method,
        headers,
        body: body ? JSON.stringify(body) : undefined,
      });
      const data = await res.json().catch(() => ({}));
      return { status: res.status, data };
    }

    // UJI 1: Guru Mengambil Opsi Kelas untuk Penugasan
    console.log("--- UJI 1: Guru Mengambil Opsi Kelas ---");
    const test1 = await apiCall(
      "/api/projects/kelas-options",
      "GET",
      guruToken,
    );
    console.log(`GET /api/projects/kelas-options: Status ${test1.status}`);
    if (
      test1.status === 200 &&
      Array.isArray(test1.data.data) &&
      test1.data.data.length > 0
    ) {
      console.log(
        `=> BERHASIL: Opsi kelas tersedia (${test1.data.data.length} kelas ditemukan).\n`,
      );
    } else {
      throw new Error("GAGAL: Guru tidak dapat mengambil opsi kelas.");
    }

    // UJI 2: Guru Membuat Proyek Baru Ditujukan ke Kelas Tertentu
    console.log(
      "--- UJI 2: Guru Membuat Proyek Baru Ditujukan ke Kelas Tertentu ---",
    );
    const newProjectPayload = {
      judul: "Uji Coba Otomasi Pompa Air Tanaman Berbasis Sensor Soil Moisture",
      batas: "2026-12-31",
      class_id: targetClass.id,
      status: "aktif",
      deskripsi:
        "Rancang sistem penyiraman tanaman otomatis menggunakan Arduino Uno, sensor kelembaban tanah (soil moisture), dan mini submersible pump 5V.",
    };
    const test2 = await apiCall(
      "/api/projects",
      "POST",
      guruToken,
      newProjectPayload,
    );
    console.log(`POST /api/projects: Status ${test2.status}`);
    console.log("Respons:", test2.data);
    if (test2.status === 201 && test2.data.data?.id) {
      createdProjectId = test2.data.data.id;
      console.log(
        `=> BERHASIL: Proyek tersimpan dengan ID: ${createdProjectId} untuk Kelas ID: ${targetClass.id}.\n`,
      );
    } else {
      throw new Error("GAGAL: Guru gagal membuat proyek.");
    }

    // UJI 3: Guru Melihat Daftar Proyek yang Dibuat
    console.log("--- UJI 3: Guru Melihat Daftar Proyek yang Dibuat ---");
    const test3 = await apiCall("/api/projects", "GET", guruToken);
    console.log(
      `GET /api/projects (Guru): Status ${test3.status}, Total proyek: ${test3.data.total}`,
    );
    const foundByGuru = test3.data.data?.find((p) => p.id === createdProjectId);
    if (test3.status === 200 && foundByGuru) {
      console.log(
        `=> BERHASIL: Proyek "${foundByGuru.judul}" muncul dalam daftar proyek guru.`,
      );
      console.log(
        `   Target Kelas: ${foundByGuru.nama_kelas} (${foundByGuru.kelompok_kelas}), Submissions: ${foundByGuru.total_submissions}\n`,
      );
    } else {
      throw new Error(
        "GAGAL: Proyek yang dibuat tidak ditemukan di daftar proyek guru.",
      );
    }

    // UJI 4: Siswa di Kelas Target (Siswa 1) Melihat Proyek Tersebut
    console.log("--- UJI 4: Siswa di Kelas Target Melihat Proyek ---");
    const test4 = await apiCall("/api/projects", "GET", siswa1Token);
    console.log(
      `GET /api/projects (Siswa 1): Status ${test4.status}, Total proyek diterima: ${test4.data.total}`,
    );
    const foundBySiswa1 = test4.data.data?.find(
      (p) => p.id === createdProjectId,
    );
    if (test4.status === 200 && foundBySiswa1) {
      console.log(
        `=> BERHASIL: Siswa di kelas target dapat melihat proyek "${foundBySiswa1.judul}".`,
      );
      console.log(
        `   Status pengumpulan pribadi: ${foundBySiswa1.submission_status || "Belum dikumpulkan"}\n`,
      );
    } else {
      throw new Error("GAGAL: Siswa di kelas target tidak menemukan proyek.");
    }

    // UJI 5: Siswa di Kelas Lain (Siswa 2) TIDAK Melihat Proyek Kelas 1 (Isolasi Kelas)
    console.log(
      "--- UJI 5: Siswa di Kelas Lain Tidak Melihat Proyek Kelas 1 ---",
    );
    const test5 = await apiCall("/api/projects", "GET", siswa2Token);
    console.log(
      `GET /api/projects (Siswa 2): Status ${test5.status}, Total proyek: ${test5.data.total}`,
    );
    const foundBySiswa2 = test5.data.data?.find(
      (p) => p.id === createdProjectId,
    );
    if (test5.status === 200 && !foundBySiswa2) {
      console.log(
        "=> BERHASIL: Proyek kelas 1 terisolasi dengan baik dan TIDAK muncul untuk siswa di kelas lain.\n",
      );
    } else {
      throw new Error(
        "GAGAL: Isolasi kelas bocor! Siswa di kelas lain dapat melihat proyek yang bukan untuk kelasnya.",
      );
    }

    // UJI 6: Siswa di Kelas Target Membuka Detail Proyek
    console.log("--- UJI 6: Siswa Membuka Detail Proyek ---");
    const test6 = await apiCall(
      `/api/projects/${createdProjectId}`,
      "GET",
      siswa1Token,
    );
    console.log(
      `GET /api/projects/${createdProjectId} (Siswa 1): Status ${test6.status}`,
    );
    if (test6.status === 200 && test6.data.data?.id === createdProjectId) {
      console.log(
        `=> BERHASIL: Detail proyek berhasil dibuka oleh siswa kelas target.`,
      );
      console.log(
        `   Deskripsi: "${test6.data.data.deskripsi.slice(0, 60)}..."\n`,
      );
    } else {
      throw new Error("GAGAL: Siswa target gagal membuka detail proyek.");
    }

    // UJI 7: Siswa di Kelas Lain Ditolak Saat Membuka Detail Proyek Kelas 1
    console.log(
      "--- UJI 7: Siswa Kelas Lain Ditolak Membuka Detail Proyek ---",
    );
    const test7 = await apiCall(
      `/api/projects/${createdProjectId}`,
      "GET",
      siswa2Token,
    );
    console.log(
      `GET /api/projects/${createdProjectId} (Siswa 2): Status ${test7.status}`,
    );
    console.log(`Pesan respons: "${test7.data.message}"`);
    if (test7.status === 403) {
      console.log(
        "=> BERHASIL: Akses detail ditolak (403 Forbidden) untuk siswa di luar kelas target.\n",
      );
    } else {
      throw new Error(
        "GAGAL: Siswa luar kelas seharusnya mendapat 403 Forbidden.",
      );
    }

    // UJI 8: Siswa Dilarang Membuat Proyek
    console.log("--- UJI 8: Siswa Dilarang Membuat Proyek ---");
    const test8 = await apiCall("/api/projects", "POST", siswa1Token, {
      judul: "Proyek Ilegal",
      batas: "2026-12-31",
      deskripsi: "Percobaan siswa membuat proyek",
    });
    console.log(`POST /api/projects (Siswa): Status ${test8.status}`);
    if (test8.status === 403) {
      console.log(
        "=> BERHASIL: Siswa tidak diizinkan membuat proyek (403 Forbidden).\n",
      );
    } else {
      throw new Error("GAGAL: Siswa seharusnya ditolak membuat proyek.");
    }

    // UJI 9: Guru Mengubah Proyek Miliknya
    console.log("--- UJI 9: Guru Mengubah Proyek ---");
    const updatePayload = {
      judul: "Uji Coba Otomasi Pompa Air Cerdas Berbasis Soil Moisture & Relay",
      batas: "2027-01-05",
      class_id: targetClass.id,
      status: "aktif",
      deskripsi:
        "Deskripsi diperbarui: Tambahkan indikator LED merah saat tanah kering dan hijau saat tanah lembab.",
    };
    const test9 = await apiCall(
      `/api/projects/${createdProjectId}`,
      "PUT",
      guruToken,
      updatePayload,
    );
    console.log(
      `PUT /api/projects/${createdProjectId} (Guru): Status ${test9.status}`,
    );
    if (test9.status === 200) {
      console.log(
        "=> BERHASIL: Proyek berhasil diperbarui oleh guru pembuat.\n",
      );
    } else {
      throw new Error("GAGAL: Guru gagal mengubah proyek miliknya.");
    }

    // UJI 10: Guru Menghapus Proyek
    console.log("--- UJI 10: Guru Menghapus Proyek ---");
    const test10 = await apiCall(
      `/api/projects/${createdProjectId}`,
      "DELETE",
      guruToken,
    );
    console.log(
      `DELETE /api/projects/${createdProjectId} (Guru): Status ${test10.status}`,
    );
    if (test10.status === 200) {
      console.log("=> BERHASIL: Proyek pengujian berhasil dihapus.\n");
      createdProjectId = null;
    } else {
      throw new Error("GAGAL: Guru gagal menghapus proyek.");
    }

    // UJI 11: Admin Monitoring Seluruh Proyek
    console.log("--- UJI 11: Admin Monitoring Seluruh Proyek ---");
    const test11 = await apiCall("/api/projects", "GET", adminToken);
    console.log(
      `GET /api/projects (Admin): Status ${test11.status}, Total proyek: ${test11.data.total}`,
    );
    if (test11.status === 200 && Array.isArray(test11.data.data)) {
      console.log(
        "=> BERHASIL: Administrator dapat memonitor seluruh proyek pembelajaran.\n",
      );
    } else {
      throw new Error("GAGAL: Admin gagal mengambil daftar seluruh proyek.");
    }

    console.log("===");
    console.log("SEMUA 11 PENGUJIAN INTEGRASI PROYEK BERHASIL (100% PASS)");
    console.log("===");
  } catch (err) {
    console.error("\n❌ PENGUJIAN GAGAL DENGAN KESALAHAN:", err.message);
    process.exitCode = 1;
  } finally {
    // Bersihkan data sementara
    if (createdProjectId) {
      await db
        .execute("DELETE FROM projects WHERE id = ?", [createdProjectId])
        .catch(() => {});
    }
    if (testSiswa2Id) {
      await db
        .execute("DELETE FROM class_members WHERE siswa_id = ?", [testSiswa2Id])
        .catch(() => {});
      await db
        .execute("DELETE FROM users WHERE id = ?", [testSiswa2Id])
        .catch(() => {});
    }
    if (testClass2Id) {
      await db
        .execute("DELETE FROM classes WHERE id = ?", [testClass2Id])
        .catch(() => {});
    }
    await db.end();

    if (serverProcess) {
      serverProcess.kill();
    }
  }
}

runTests();
