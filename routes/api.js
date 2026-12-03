const express = require('express');
const router = express.Router();
const db = require('../config/db');

// Helper untuk mengambil daftar nama tabel yang valid dari database
async function getValidTables() {
  const [rows] = await db.query('SHOW TABLES');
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
    const validTables = await getValidTables();
    if (!validTables.includes(tableName)) {
      return res.status(400).json({ success: false, message: 'Nama tabel tidak valid atau tidak ditemukan.' });
    }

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

// 3. Endpoint BARU untuk menghapus tabel (DROP TABLE)
router.delete('/tables/:tableName', async (req, res) => {
  const { tableName } = req.params;

  try {
    // Validasi Whitelist (Wajib agar aman dari SQL Injection)
    const validTables = await getValidTables();
    if (!validTables.includes(tableName)) {
      return res.status(404).json({ success: false, message: 'Tabel tidak ditemukan.' });
    }

    await db.query(`DROP TABLE \`${tableName}\``);

    res.json({
      success: true,
      message: `Tabel "${tableName}" berhasil dihapus secara permanen.`
    });
  } catch (error) {
    console.error(`Error dropping table ${tableName}:`, error);
    // Tangani kasus gagal hapus karena relasi Foreign Key
    if (error.code === 'ER_ROW_IS_REFERENCED_2' || error.errno === 1451 || error.errno === 3730) {
      return res.status(409).json({
        success: false,
        message: `Gagal menghapus "${tableName}" karena tabel ini masih direferensikan (Foreign Key) oleh tabel lain.`
      });
    }
    res.status(500).json({ success: false, message: 'Gagal menghapus tabel.' });
  }
});

module.exports = router;