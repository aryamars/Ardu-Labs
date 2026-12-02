
require('dotenv').config();

const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');
const readline = require('readline');

const db = mysql.createPool({
    host: 'localhost',
    port: 3306,
    user: 'root',
    password: '',
    database: 'ardulabs_db'
});

const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
});

function ask(question) {
    return new Promise(resolve => {
        rl.question(question, resolve);
    });
}

async function createAdmin() {
    try {
        console.log('\n=== PEMBUATAN AKUN ADMIN ARDU-LABS ===\n');

        const username = (await ask('Username Admin: ')).trim();
        const nama = (await ask('Nama Admin: ')).trim();
        const email = (await ask('Email Admin: ')).trim();
        const password = await ask('Password Admin: ');

        if (!username || !nama || !password) {
            throw new Error('Username, nama, dan password wajib diisi.');
        }

        if (password.length < 8) {
            throw new Error('Password minimal 8 karakter.');
        }

        const [existing] = await db.execute(
            'SELECT id FROM users WHERE username = ?',
            [username]
        );

        if (existing.length > 0) {
            throw new Error('Username sudah digunakan.');
        }

        const passwordHash = await bcrypt.hash(password, 12);

        const [result] = await db.execute(
            `INSERT INTO users
            (username, password_hash, role, nama, email)
            VALUES (?, ?, 'admin', ?, ?)`,
            [username, passwordHash, nama, email || null]
        );

        console.log('\nAkun Admin berhasil dibuat!');
        console.log('ID:', result.insertId);
        console.log('Username:', username);
        console.log('Role: admin');

    } catch (error) {
        console.error('\nGagal membuat akun:', error.message);
    } finally {
        await db.end();
        rl.close();
    }
}

createAdmin();
