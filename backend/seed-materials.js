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
    const [rows] = await db.query('SELECT COUNT(*) AS total FROM materials');
    if (rows[0].total > 0) {
      console.log('Tabel materials sudah memiliki data (' + rows[0].total + ' baris). Seeding dilewati.');
      return;
    }

    // Cari guru dan kelas default
    const [gurus] = await db.query("SELECT id FROM users WHERE role = 'guru' LIMIT 1");
    const [classes] = await db.query("SELECT id FROM classes LIMIT 1");

    const guruId = gurus.length > 0 ? gurus[0].id : null;
    const classId = classes.length > 0 ? classes[0].id : null;

    const materials = [
      {
        judul: 'Pengenalan Mikrokontroler (+ pretest)',
        pertemuan: 1,
        tahap_pjbl: 'Orientasi masalah',
        level_kognitif: 'C1-C2',
        deskripsi: 'Memahami konsep dasar sistem mikrokontroler, arsitektur komputasi tertanam, dan perbedaannya dengan mikroprosesor konvensional.',
        konten: 'Mikrokontroler adalah sebuah chip tunggal terintegrasi (SoC sederhana) yang memuat mikroprosesor, RAM, ROM/Flash memory, timer, serta jalur input/output (I/O). Mikrokontroler dirancang khusus untuk mengendalikan tugas-tugas spesifik pada perangkat elektronika mandiri seperti peralatan otomatis, sistem kendali otomotif, hingga perangkat IoT.',
        video_url: 'https://www.youtube.com/watch?v=ROlCYtuvUV0',
        pdf_url: null
      },
      {
        judul: 'Pengenalan Arduino Uno',
        pertemuan: 2,
        tahap_pjbl: 'Orientasi masalah',
        level_kognitif: 'C1-C2',
        deskripsi: 'Mengenal papan pengembangan Arduino Uno berbasis ATmega328P, bagian-bagian board, pin digital, pin analog, dan sistem catu daya.',
        konten: 'Arduino Uno adalah papan pengembangan (development board) mikrokontroler berbasis chip ATmega328P. Dilengkapi dengan 14 pin I/O digital (pin 0-13, 6 di antaranya mendukung sinyal modulasi PWM), 6 pin input analog (A0-A5), kristal osilator 16 MHz, port USB type B untuk koneksi data dan pemrograman, tombol reset, serta soket DC power.',
        video_url: 'https://www.youtube.com/watch?v=EN0Et74bBrU',
        pdf_url: null
      },
      {
        judul: 'Instalasi dan Konfigurasi Arduino IDE',
        pertemuan: 3,
        tahap_pjbl: 'Orientasi masalah',
        level_kognitif: 'C1-C2',
        deskripsi: 'Menyiapkan perangkat lunak Arduino IDE, instalasi driver USB CH340 / ATmega16U2, serta konfigurasi board dan COM Port.',
        konten: 'Arduino IDE merupakan lingkungan pengembangan terpadu untuk menulis, mengompilasi (mengubah kode menjadi format biner/hex), dan mengunggah kode C/C++ (disebut sketch) langsung ke mikrokontroler Arduino Uno melalui kabel USB.',
        video_url: 'https://www.youtube.com/watch?v=e0TnhDRL9PM',
        pdf_url: null
      },
      {
        judul: 'Struktur Dasar Program Arduino',
        pertemuan: 4,
        tahap_pjbl: 'Perencanaan proyek',
        level_kognitif: 'C3-C4',
        deskripsi: 'Memahami dua fungsi pokok program Arduino yaitu void setup() dan void loop(), tipe data dasar, serta variabel kontrol.',
        konten: 'Setiap program Arduino wajib memiliki dua fungsi utama: 1) void setup(), dieksekusi tepat satu kali saat Arduino pertama kali dinyalakan atau setelah di-reset; 2) void loop(), dieksekusi terus-menerus tanpa henti selama daya tersambung. Di sini siswa mulai merencanakan alur logika kode untuk proyek kelompok mereka.',
        video_url: 'https://www.youtube.com/watch?v=y2umEZuKdhw',
        pdf_url: null
      },
      {
        judul: 'Input dan Output Digital',
        pertemuan: 5,
        tahap_pjbl: 'Pelaksanaan proyek',
        level_kognitif: 'C3-C4',
        deskripsi: 'Menerapkan fungsi pinMode(), digitalWrite(), dan digitalRead() untuk kendali LED serta pembacaan tombol tekan (push button).',
        konten: 'Pin digital Arduino Uno dapat bekerja dalam dua mode: OUTPUT (mengirim tegangan logika HIGH 5V atau LOW 0V) dan INPUT (membaca status tegangan eksternal dari tombol atau sensor biner). Pembacaan nilai digital menggunakan perintah digitalRead(pin) yang menghasilkan nilai 1 (HIGH) atau 0 (LOW).',
        video_url: 'https://www.youtube.com/watch?v=4atQZb2w2wI',
        pdf_url: null
      },
      {
        judul: 'Sensor dan Aktuator',
        pertemuan: 6,
        tahap_pjbl: 'Pelaksanaan proyek',
        level_kognitif: 'C3-C4',
        deskripsi: 'Mengintegrasikan modul sensor ultrasonik, sensor cahaya LDR, dan aktuator relay untuk sistem kendali otomatis.',
        konten: 'Sensor berfungsi sebagai indra penerima rangsangan fisik (cahaya, jarak, suhu), sedangkan aktuator seperti relay dan motor servo bertindak sebagai eksekutor mekanik/elektrik. Integrasi sensor dan aktuator adalah inti dari proyek PjBL Smart Home Controller.',
        video_url: 'https://www.youtube.com/watch?v=hcQHbjPkZzw',
        pdf_url: null
      },
      {
        judul: 'Project Arduino Sederhana: Smart Home Controller',
        pertemuan: 7,
        tahap_pjbl: 'Monitoring proyek',
        level_kognitif: 'C4-C6',
        deskripsi: 'Perakitan prototipe Smart Home Controller di breadboard, integrasi hardware-software, serta monitoring progres bersama guru.',
        konten: 'Pada tahap monitoring ini, siswa menguji coba respon relay saat sensor mendeteksi perubahan kondisi, memeriksa stabilitas suplai daya, serta melakukan debugging kode sketch di Arduino IDE untuk memastikan seluruh indikator kinerja terpenuhi.',
        video_url: 'https://www.youtube.com/watch?v=XgOAsn_DQvQ',
        pdf_url: null
      },
      {
        judul: 'Presentasi dan Evaluasi (+ posttest)',
        pertemuan: 8,
        tahap_pjbl: 'Presentasi dan evaluasi',
        level_kognitif: 'C4-C6',
        deskripsi: 'Presentasi karya kelompok, pengujian prototipe di depan kelas, refleksi evaluasi proyek, dan pengerjaan posttest akhir.',
        konten: 'Setiap kelompok mempresentasikan cara kerja prototipe, kendala yang dihadapi selama perakitan, dan solusi rekayasa yang diterapkan. Dilanjutkan dengan evaluasi rubrik penilaian PjBL dan evaluasi kognitif akhir melalui posttest.',
        video_url: 'https://www.youtube.com/watch?v=zlGsL9LLb8Y',
        pdf_url: null
      }
    ];

    for (const m of materials) {
      await db.execute(
        `INSERT INTO materials
         (judul, pertemuan, tahap_pjbl, level_kognitif, deskripsi, konten, video_url, pdf_url, guru_id, class_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [m.judul, m.pertemuan, m.tahap_pjbl, m.level_kognitif, m.deskripsi, m.konten, m.video_url, m.pdf_url, guruId, classId]
      );
    }

    console.log(`Berhasil melakukan seeding ${materials.length} materi pembelajaran default.`);
  } catch (err) {
    console.error('Seeding error:', err);
  } finally {
    await db.end();
  }
}

seed();
