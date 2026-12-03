const express = require('express');
const router = express.Router();
const db = require('../config/db');

// Helper untuk mengambil daftar nama tabel yang valid dari database
async function getValidTables() {
  const [rows] = await db.query('SHOW TABLES');
  // Ambil value pertama dari setiap objek baris (karena key-nya dinamis: Tables_in_namadb)
  return rows.map((row) => Object.values(row)[0]);
}

// 1. Endpoint untuk mendapatkan semua nama tabel
router.get('/tables', async (req, res) => {
  try {
    const tables = await getValidTables();
    res.json({ success: true, data: tables });
  } catch (error) {
    console.error('Error fetching tables:', error);
    res.status(500).json({ success: false, message: 'Gagal mengambil daftar tabel dari database.' });
  }
});

// 2. Endpoint untuk mendapatkan isi tabel tertentu
router.get('/tables/:tableName', async (req, res) => {
  const { tableName } = req.params;

  try {
    // Validasi Whitelist (Mencegah SQL Injection)
    const validTables = await getValidTables();
    if (!validTables.includes(tableName)) {
      return res.status(400).json({ success: false, message: 'Nama tabel tidak valid atau tidak ditemukan.' });
    }

    // Batasi 500 baris pertama agar browser tidak hang jika tabel sangat besar
    const [rows] = await db.query(`SELECT * FROM \`${tableName}\` LIMIT 500`);
    
    res.json({
      success: true,
      tableName,
      totalRows: rows.length,
      data: rows
    });
  } catch (error) {
    console.error(`Error fetching data from ${tableName}:`, error);
    res.status(500).json({ success: false, message: 'Gagal membaca isi tabel.' });
  }
});

module.exports = router;