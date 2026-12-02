const mysql = require('mysql2/promise');

async function seed() {
  const db = await mysql.createConnection({
    host: '127.0.0.1',
    port: 3306,
    user: 'root',
    password: '',
    database: 'ardulabs_db'
  });

  try {
    const [rows] = await db.query('SELECT COUNT(*) AS total FROM projects');
    if (rows[0].total > 0) {
      console.log('Tabel projects sudah memiliki data (' + rows[0].total + ' baris). Seeding dilewati.');
      return;
    }

    // Cari guru dan kelas default
    const [gurus] = await db.query("SELECT id FROM users WHERE role = 'guru' LIMIT 1");
    const [classes] = await db.query("SELECT id FROM classes LIMIT 1");

    const guruId = gurus.length > 0 ? gurus[0].id : null;
    const classId = classes.length > 0 ? classes[0].id : null;

    const projects = [
      {
        judul: 'Smart Home Controller - Kendali Lampu Otomatis Berbasis Arduino Uno & Sensor',
        batas: '2026-12-25',
        deskripsi: 'Rancang dan implementasikan sistem kendali lampu pintar (Smart Home Controller) menggunakan mikrokontroler Arduino Uno, sensor LDR/PIR, serta aktuator modul relay 5V. Proyek mencakup perakitan perangkat keras pada breadboard, penulisan sketch kode pada Arduino IDE, pengujian otomatis, serta penyusunan laporan ilmiah dan video demonstrasi.',
        guru_id: guruId,
        class_id: classId,
        status: 'aktif'
      },
      {
        judul: 'Sistem Monitoring Suhu & Kelembaban Ruang Server Berbasis DHT11 dan LCD 16x2',
        batas: '2026-12-30',
        deskripsi: 'Bangun sistem pemantauan kondisi lingkungan ruang server secara real-time. Sistem menggunakan sensor DHT11 untuk mendeteksi suhu dan kelembaban, menampilkan data pada LCD 16x2 I2C, serta mengaktifkan indikator alarm buzzer jika suhu melebihi batas 28 derajat Celcius.',
        guru_id: guruId,
        class_id: classId,
        status: 'aktif'
      },
      {
        judul: 'Sistem Palang Pintu Kereta Api Otomatis Berbasis Sensor Ultrasonik dan Servo',
        batas: '2027-01-10',
        deskripsi: 'Kembangkan prototipe palang pintu otomatis yang mendeteksi kedatangan miniatur kereta menggunakan sensor ultrasonik HC-SR04, menggerakkan palang menggunakan motor servo SG90, serta membunyikan sirine peringatan dengan LED strobo.',
        guru_id: guruId,
        class_id: classId,
        status: 'aktif'
      }
    ];

    for (const p of projects) {
      await db.execute(
        `INSERT INTO projects (judul, batas, deskripsi, guru_id, class_id, status)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [p.judul, p.batas, p.deskripsi, p.guru_id, p.class_id, p.status]
      );
    }

    console.log(`Berhasil menambahkan ${projects.length} proyek awal pembelajaran.`);
  } catch (err) {
    console.error('Error saat seeding projects:', err);
  } finally {
    await db.end();
  }
}

seed();
