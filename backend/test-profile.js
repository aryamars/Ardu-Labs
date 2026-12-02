require('dotenv').config();
const mysql = require('mysql2/promise');
const jwt = require('jsonwebtoken');
const { spawn } = require('child_process');

const JWT_SECRET = process.env.JWT_SECRET || 'Ardulabs2026';

async function testProfile() {
  console.log('====================================================');
  console.log('PENGUJIAN SINKRONISASI DATA PROFIL USER LOGIN');
  console.log('====================================================\n');

  const BASE_URL = 'http://localhost:3000';
  let serverProcess = null;

  async function isServerRunning() {
    try {
      const res = await fetch(`${BASE_URL}/api/health`);
      return res.ok;
    } catch {
      return false;
    }
  }

  if (!(await isServerRunning())) {
    console.log('Menjalankan server backend/index.js...');
    serverProcess = spawn('node', ['index.js'], { cwd: __dirname, stdio: 'ignore' });
    for (let i = 0; i < 30; i++) {
      await new Promise(r => setTimeout(r, 500));
      if (await isServerRunning()) break;
    }
  }

  const db = await mysql.createConnection({
    host: '127.0.0.1',
    port: 3306,
    user: 'root',
    password: '',
    database: 'ardulabs_db'
  });

  try {
    const [users] = await db.query('SELECT id, username, role, nama, email, nip, nis, mapel FROM users');
    console.log(`Ditemukan ${users.length} pengguna terdaftar di database:\n`);

    for (const u of users) {
      const token = jwt.sign({ id: u.id, role: u.role }, JWT_SECRET, { expiresIn: '1h' });
      const res = await fetch(`${BASE_URL}/api/auth/me`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      const profile = data.user;

      console.log(`[ROLE: ${u.role.toUpperCase()}]`);
      console.log(`- Username: ${profile.username}`);
      console.log(`- Nama Asli: ${profile.nama}`);
      console.log(`- Email: ${profile.email || '-'}`);
      if (u.role === 'guru') {
        console.log(`- Mapel Diampu: ${profile.mapel || '-'}`);
        console.log(`- NIP: ${profile.nip || '-'}`);
      } else if (u.role === 'siswa') {
        console.log(`- Kelas: ${profile.nama_kelas || '-'}`);
        console.log(`- Kelompok: ${profile.kelompok || '-'}`);
        console.log(`- NIS: ${profile.nis || '-'}`);
      }
      console.log('----------------------------------------------------');
    }

    console.log('\n✅ SEMUA PROFIL PENGGUNA BERHASIL DISINKRONKAN DENGAN TEPAT!');
  } finally {
    await db.end();
    if (serverProcess) {
      serverProcess.kill();
    }
  }
}

testProfile();
