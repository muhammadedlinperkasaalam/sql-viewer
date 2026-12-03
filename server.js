const express = require('express');
const path = require('path');
require('dotenv').config();

const apiRoutes = require('./routes/api');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());

// Sajikan file front-end dari folder public
app.use(express.static(path.join(__dirname, 'public')));

// Daftarkan endpoint API
app.use('/api', apiRoutes);

app.listen(PORT, () => {
  console.log(`Server SQL Viewer berjalan mandiri di http://localhost:${PORT}`);
});