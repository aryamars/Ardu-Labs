require("dotenv").config();
const mysql = require("mysql2/promise");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

const JWT_SECRET = process.env.JWT_SECRET || "Ardulabs2026";

async function runTests() {
  console.log("===");
  console.log("MEMULAI PENGUJIAN INTEGRASI API MATERI ARDU-LABS");
  console.log("===\n");

  const db = await mysql.createConnection({
    host: "127.0.0.1",
    port: 3306,
    user: "root",
    password: "",
    database: "ardulabs_db",
  });

  let testClassKontrolId = null;
  let testSiswaKontrolId = null;
  let createdMaterialId = null;

  try {
    // 1. Ambil akun Admin, Guru, dan Siswa Eksperimen
    const [admins] = await db.query(
      "SELECT id, username, role FROM users WHERE role = 'admin' LIMIT 1",
    );
    const [gurus] = await db.query(
      "SELECT id, username, role FROM users WHERE role = 'guru' LIMIT 1",
    );
    const [siswaEks] = await db.query(
      "SELECT id, username, role FROM users WHERE role = 'siswa' LIMIT 1",
    );

    if (!admins.length || !gurus.length || !siswaEks.length) {
      throw new Error(
        "Data user admin, guru, atau siswa belum lengkap di database.",
      );
    }

    const admin = admins[0];
    const guru = gurus[0];
    const siswaEksperimen = siswaEks[0];

    // Buat kelas Kontrol & siswa kontrol untuk pengujian pembatasan penelitian
    const [clsKontrolRes] = await db.execute(
      `INSERT INTO classes (nama, kelompok, guru_id, mapel, kapasitas)
       VALUES ('X TKJ Kontrol Uji', 'Kontrol', ?, 'DPK TKJ', 30)`,
      [guru.id],
    );
    testClassKontrolId = clsKontrolRes.insertId;

    const pwHash = await bcrypt.hash("password123", 10);
    const [userKontrolRes] = await db.execute(
      `INSERT INTO users (username, password_hash, role, nama, email)
       VALUES ('siswa.kontrol.uji', ?, 'siswa', 'Siswa Kontrol Uji', 'kontrol@test.com')`,
      [pwHash],
    );
    testSiswaKontrolId = userKontrolRes.insertId;

    await db.execute(
      `INSERT INTO class_members (class_id, siswa_id) VALUES (?, ?)`,
      [testClassKontrolId, testSiswaKontrolId],
    );

    console.log("Data pengujian berhasil disiapkan.");
    console.log(`- Admin ID: ${admin.id} (${admin.username})`);
    console.log(`- Guru ID: ${guru.id} (${guru.username})`);
    console.log(
      `- Siswa Eksperimen ID: ${siswaEksperimen.id} (${siswaEksperimen.username})`,
    );
    console.log(
      `- Siswa Kontrol ID: ${testSiswaKontrolId} (Kelas Kontrol ID: ${testClassKontrolId})\n`,
    );

    // Buat token autentikasi untuk masing-masing peran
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
    const siswaEksToken = jwt.sign(
      {
        id: siswaEksperimen.id,
        username: siswaEksperimen.username,
        role: "siswa",
      },
      JWT_SECRET,
      { expiresIn: "1h" },
    );
    const siswaKontrolToken = jwt.sign(
      { id: testSiswaKontrolId, username: "siswa.kontrol.uji", role: "siswa" },
      JWT_SECRET,
      { expiresIn: "1h" },
    );

    const BASE_URL = "http://localhost:3000";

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

    // UJI 1: Hak Akses Siswa Kontrol Ditolak
    console.log("--- UJI 1: Hak Akses Siswa Kontrol Ditolak ---");
    const test1 = await apiCall("/api/materials", "GET", siswaKontrolToken);
    console.log(`GET /api/materials (Siswa Kontrol): Status ${test1.status}`);
    console.log(`Pesan respons: "${test1.data.message}"`);
    if (test1.status === 403 && test1.data.message.includes("kontrol")) {
      console.log(
        "=> BERHASIL: Siswa kelompok kontrol diblokir mengakses materi.\n",
      );
    } else {
      throw new Error(
        "GAGAL: Siswa kontrol seharusnya mendapat status 403 Forbidden.",
      );
    }

    // UJI 2: Hak Akses Siswa Eksperimen Diizinkan
    console.log("--- UJI 2: Hak Akses Siswa Eksperimen Diizinkan ---");
    const test2 = await apiCall("/api/materials", "GET", siswaEksToken);
    console.log(
      `GET /api/materials (Siswa Eksperimen): Status ${test2.status}`,
    );
    console.log(`Total materi diterima: ${test2.data.total}`);
    if (
      test2.status === 200 &&
      Array.isArray(test2.data.data) &&
      test2.data.total > 0
    ) {
      console.log(
        "=> BERHASIL: Siswa kelompok eksperimen dapat melihat materi kelasnya.\n",
      );
    } else {
      throw new Error(
        "GAGAL: Siswa eksperimen seharusnya menerima daftar materi kelas.",
      );
    }

    // UJI 3: Siswa Dilarang Membuat Materi
    console.log("--- UJI 3: Siswa Dilarang Menambah Materi ---");
    const test3 = await apiCall("/api/materials", "POST", siswaEksToken, {
      judul: "Materi Ilegal",
      pertemuan: 99,
      tahap_pjbl: "Orientasi masalah",
      level_kognitif: "C1-C2",
    });
    console.log(`POST /api/materials (Siswa): Status ${test3.status}`);
    if (test3.status === 403) {
      console.log(
        "=> BERHASIL: Siswa tidak diizinkan menambah materi (403 Forbidden).\n",
      );
    } else {
      throw new Error("GAGAL: Peran siswa seharusnya ditolak membuat materi.");
    }

    // UJI 4: Guru Menambah Materi Baru (Penyimpanan)
    console.log("--- UJI 4: Guru Menambah Materi Baru ---");
    const newMaterialPayload = {
      judul: "Uji Coba Integrasi Sensor Suhu TMP36",
      pertemuan: 9,
      tahap_pjbl: "Pelaksanaan proyek",
      level_kognitif: "C3-C4",
      deskripsi:
        "Pengujian integrasi pembacaan sinyal analog sensor suhu TMP36 pada Arduino Uno.",
      konten:
        "Gunakan pin A0 untuk membaca tegangan output sensor TMP36 dan konversikan ke derajat Celcius.",
      class_id: null,
    };
    const test4 = await apiCall(
      "/api/materials",
      "POST",
      guruToken,
      newMaterialPayload,
    );
    console.log(`POST /api/materials (Guru): Status ${test4.status}`);
    console.log(`Respons:`, test4.data);
    if (test4.status === 201 && test4.data.data?.id) {
      createdMaterialId = test4.data.data.id;
      console.log(
        `=> BERHASIL: Materi baru tersimpan dengan ID: ${createdMaterialId}.\n`,
      );
    } else {
      throw new Error("GAGAL: Guru gagal menambah materi.");
    }

    // UJI 5: Guru Mengedit Materi Milik Sendiri (Pengeditan)
    console.log("--- UJI 5: Guru Mengedit Materi Milik Sendiri ---");
    const updatePayload = {
      judul: "Uji Coba Integrasi Sensor Suhu DHT11 & Kelembaban",
      pertemuan: 9,
      tahap_pjbl: "Pelaksanaan proyek",
      level_kognitif: "C3-C4",
      deskripsi:
        "Deskripsi berhasil diperbarui untuk modul sensor digital DHT11.",
      konten:
        "Gunakan pustaka DHT.h untuk membaca kelembaban relatif dan temperatur.",
      class_id: null,
    };
    const test5 = await apiCall(
      `/api/materials/${createdMaterialId}`,
      "PUT",
      guruToken,
      updatePayload,
    );
    console.log(
      `PUT /api/materials/${createdMaterialId} (Guru): Status ${test5.status}`,
    );
    console.log(`Pesan: "${test5.data.message}"`);
    if (test5.status === 200) {
      console.log("=> BERHASIL: Materi berhasil diperbarui.\n");
    } else {
      throw new Error("GAGAL: Guru gagal mengedit materi.");
    }

    // UJI 6: Admin Memantau Seluruh Materi
    console.log("--- UJI 6: Admin Memantau Seluruh Materi ---");
    const test6 = await apiCall("/api/materials", "GET", adminToken);
    console.log(
      `GET /api/materials (Admin): Status ${test6.status}, Total: ${test6.data.total}`,
    );
    const foundUpdated = test6.data.data.find(
      (m) => m.id === createdMaterialId,
    );
    if (
      test6.status === 200 &&
      foundUpdated &&
      foundUpdated.judul.includes("DHT11")
    ) {
      console.log(
        `=> BERHASIL: Admin dapat memantau seluruh materi (termasuk materi ID ${createdMaterialId} dengan guru "${foundUpdated.nama_guru}").\n`,
      );
    } else {
      throw new Error(
        "GAGAL: Admin tidak dapat melihat materi yang baru diperbarui.",
      );
    }

    // UJI 7: Detail Materi Dapat Diakses
    console.log("--- UJI 7: Ambil Detail Materi ---");
    const test7 = await apiCall(
      `/api/materials/${createdMaterialId}`,
      "GET",
      guruToken,
    );
    console.log(
      `GET /api/materials/${createdMaterialId}: Status ${test7.status}, Judul: "${test7.data.data?.judul}"`,
    );
    if (test7.status === 200 && test7.data.data?.judul.includes("DHT11")) {
      console.log("=> BERHASIL: Detail materi berhasil diambil.\n");
    } else {
      throw new Error("GAGAL: Gagal mengambil detail materi.");
    }

    // UJI 8: Guru Menghapus Materi (Penghapusan)
    console.log("--- UJI 8: Guru Menghapus Materi Milik Sendiri ---");
    const test8 = await apiCall(
      `/api/materials/${createdMaterialId}`,
      "DELETE",
      guruToken,
    );
    console.log(
      `DELETE /api/materials/${createdMaterialId} (Guru): Status ${test8.status}`,
    );
    console.log(`Pesan: "${test8.data.message}"`);
    if (test8.status === 200) {
      console.log("=> BERHASIL: Materi berhasil dihapus.\n");
      createdMaterialId = null;
    } else {
      throw new Error("GAGAL: Guru gagal menghapus materi.");
    }

    console.log("===");
    console.log("SEMUA PENGUJIAN API MATERI BERHASIL 100%!");
    console.log("===");
  } catch (err) {
    console.error("\n❌ KESALAHAN PADA PENGUJIAN:", err.message);
  } finally {
    // Bersihkan data dummy pengujian jika masih ada
    if (createdMaterialId) {
      await db.execute("DELETE FROM materials WHERE id = ?", [
        createdMaterialId,
      ]);
    }
    if (testSiswaKontrolId) {
      await db.execute("DELETE FROM class_members WHERE siswa_id = ?", [
        testSiswaKontrolId,
      ]);
      await db.execute("DELETE FROM users WHERE id = ?", [testSiswaKontrolId]);
    }
    if (testClassKontrolId) {
      await db.execute("DELETE FROM classes WHERE id = ?", [
        testClassKontrolId,
      ]);
    }
    await db.end();
  }
}

runTests();
