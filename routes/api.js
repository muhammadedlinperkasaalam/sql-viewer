const express = require('express');
const multer = require('multer');
const fs = require('fs');
const path = require('path');
const { parseSqlFile } = require('../utils/sqlParser');

const router = express.Router();

// Simpan sementara file upload di folder os/tmp atau uploads
const upload = multer({
  dest: path.join(__dirname, '../uploads'),
  fileFilter: (req, file, cb) => {
    if (!file.originalname.toLowerCase().endsWith('.sql')) {
      return cb(new Error('Hanya file berekstensi .sql yang diperbolehkan.'));
    }
    cb(null, true);
  }
});

// State in-memory untuk menyimpan hasil parsing file .sql yang sedang dibuka
let activeSqlStore = {
  fileName: null,
  databases: {}
};

// 1. Upload dan parse file .sql
router.post('/upload', upload.single('sqlFile'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ success: false, message: 'Silakan pilih file .sql terlebih dahulu.' });
  }

  try {
    const defaultDbName = path.parse(req.file.originalname).name;
    const parsedData = await parseSqlFile(req.file.path, defaultDbName);

    // Hapus file sementara setelah selesai di-parse
    fs.unlink(req.file.path, () => {});

    activeSqlStore = {
      fileName: req.file.originalname,
      databases: parsedData
    };

    const dbNames = Object.keys(parsedData);
    res.json({
      success: true,
      fileName: req.file.originalname,
      databases: dbNames
    });
  } catch (error) {
    if (req.file && req.file.path) fs.unlink(req.file.path, () => {});
    console.error('Error parsing SQL file:', error);
    res.status(500).json({ success: false, message: 'Gagal memproses file .sql.' });
  }
});

// 2. Ambil daftar database dari file yang aktif
router.get('/databases', (req, res) => {
  res.json({
    success: true,
    fileName: activeSqlStore.fileName,
    data: Object.keys(activeSqlStore.databases)
  });
});

// 3. Ambil daftar tabel berdasarkan database yang dipilih
router.get('/databases/:dbName/tables', (req, res) => {
  const { dbName } = req.params;
  const db = activeSqlStore.databases[dbName];

  if (!db) {
    return res.status(404).json({ success: false, message: `Database "${dbName}" tidak ditemukan.` });
  }

  const tables = Object.keys(db.tables).map((tableName) => ({
    name: tableName,
    rowCount: db.tables[tableName].rows.length
  }));

  res.json({
    success: true,
    database: dbName,
    data: tables
  });
});

// 4. Ambil isi tabel dari database & tabel yang dipilih
router.get('/databases/:dbName/tables/:tableName', (req, res) => {
  const { dbName, tableName } = req.params;
  const db = activeSqlStore.databases[dbName];

  if (!db || !db.tables[tableName]) {
    return res.status(404).json({ success: false, message: 'Tabel tidak ditemukan.' });
  }

  const table = db.tables[tableName];
  // Batasi 1000 baris pertama untuk performa render browser
  const limitedRows = table.rows.slice(0, 1000);

  res.json({
    success: true,
    database: dbName,
    tableName,
    columns: table.columns,
    totalRows: table.rows.length,
    displayedRows: limitedRows.length,
    data: limitedRows
  });
});

// 5. Hapus tabel dari database yang dipilih
router.delete('/databases/:dbName/tables/:tableName', (req, res) => {
  const { dbName, tableName } = req.params;
  const db = activeSqlStore.databases[dbName];

  if (!db || !db.tables[tableName]) {
    return res.status(404).json({ success: false, message: 'Tabel tidak ditemukan.' });
  }

  delete db.tables[tableName];

  res.json({
    success: true,
    message: `Tabel "${tableName}" pada database "${dbName}" berhasil dihapus.`
  });
});

module.exports = router;