const uploadForm = document.getElementById('upload-form');
const sqlFileInput = document.getElementById('sql-file-input');
const uploadBtn = document.getElementById('upload-btn');
const activeFileLabel = document.getElementById('active-file-label');

const dbListEl = document.getElementById('db-list');
const tableListEl = document.getElementById('table-list');
const tableContainerEl = document.getElementById('table-container');
const activeTableTitleEl = document.getElementById('active-table-title');
const rowCounterEl = document.getElementById('row-counter');

let currentActiveDb = null;
let currentActiveTable = null;

function escapeHtml(value) {
  if (value === null || value === undefined) return '<span class="text-slate-400 italic">NULL</span>';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function resetTableViewer() {
  currentActiveTable = null;
  activeTableTitleEl.textContent = '3. Isi Tabel';
  rowCounterEl.classList.add('hidden');
  tableContainerEl.innerHTML = `<p class="text-sm text-slate-400">Pilih nama tabel untuk melihat isinya.</p>`;
}

// 1. Handle Upload File .sql
uploadForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const file = sqlFileInput.files[0];
  if (!file) return;

  const formData = new FormData();
  formData.append('sqlFile', file);

  uploadBtn.disabled = true;
  uploadBtn.textContent = 'Membaca...';

  try {
    const res = await fetch('/api/upload', {
      method: 'POST',
      body: formData
    });
    const result = await res.json();

    if (!result.success) {
      alert(`Error: ${result.message}`);
      return;
    }

    activeFileLabel.textContent = `File aktif: ${result.fileName}`;
    currentActiveDb = null;
    resetTableViewer();
    tableListEl.innerHTML = `<li class="text-sm text-slate-400">Pilih database di samping.</li>`;
    renderDatabaseList(result.databases);
  } catch (err) {
    alert('Gagal mengunggah atau memproses file .sql.');
  } finally {
    uploadBtn.disabled = false;
    uploadBtn.textContent = 'Buka File';
  }
});

// 2. Render Daftar Database
function renderDatabaseList(databases) {
  if (!databases || databases.length === 0) {
    dbListEl.innerHTML = `<li class="text-sm text-slate-400">Tidak ada database ditemukan dalam file.</li>`;
    return;
  }

  dbListEl.innerHTML = '';
  databases.forEach((dbName) => {
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.textContent = dbName;
    btn.title = dbName;
    btn.className =
      'db-btn w-full truncate text-left px-3 py-2 rounded text-sm font-medium text-slate-700 hover:bg-indigo-50 hover:text-indigo-600 transition';

    btn.addEventListener('click', () => {
      document.querySelectorAll('.db-btn').forEach((b) => {
        b.classList.remove('bg-indigo-600', 'text-white', 'hover:bg-indigo-600', 'hover:text-white');
      });
      btn.classList.add('bg-indigo-600', 'text-white', 'hover:bg-indigo-600', 'hover:text-white');

      loadTablesForDatabase(dbName);
    });

    li.appendChild(btn);
    dbListEl.appendChild(li);
  });

  // Jika hanya ada 1 database, otomatis pilih database tersebut agar praktis
  if (databases.length === 1) {
    dbListEl.querySelector('.db-btn').click();
  }
}

// 3. Ambil & Render Daftar Tabel saat Database diklik
async function loadTablesForDatabase(dbName) {
  currentActiveDb = dbName;
  resetTableViewer();
  tableListEl.innerHTML = `<li class="text-sm text-slate-400">Memuat tabel...</li>`;

  try {
    const res = await fetch(`/api/databases/${encodeURIComponent(dbName)}/tables`);
    const result = await res.json();

    if (!result.success) {
      tableListEl.innerHTML = `<li class="text-sm text-red-500">${escapeHtml(result.message)}</li>`;
      return;
    }

    if (result.data.length === 0) {
      tableListEl.innerHTML = `<li class="text-sm text-slate-400">Database ini tidak memiliki tabel.</li>`;
      return;
    }

    tableListEl.innerHTML = '';
    result.data.forEach((tableObj) => {
      const tableName = tableObj.name;
      const li = document.createElement('li');
      li.className = 'flex items-center gap-1';

      const selectBtn = document.createElement('button');
      selectBtn.innerHTML = `<span class="truncate">${escapeHtml(tableName)}</span> <span class="text-xs opacity-75">(${tableObj.rowCount})</span>`;
      selectBtn.title = `${tableName} (${tableObj.rowCount} baris)`;
      selectBtn.className =
        'table-btn flex-1 flex items-center justify-between overflow-hidden text-left px-3 py-2 rounded text-sm font-medium text-slate-700 hover:bg-blue-50 hover:text-blue-600 transition';

      if (currentActiveTable === tableName) {
        selectBtn.classList.add('bg-blue-600', 'text-white', 'hover:bg-blue-600', 'hover:text-white');
      }

      selectBtn.addEventListener('click', () => {
        document.querySelectorAll('.table-btn').forEach((b) => {
          b.classList.remove('bg-blue-600', 'text-white', 'hover:bg-blue-600', 'hover:text-white');
        });
        selectBtn.classList.add('bg-blue-600', 'text-white', 'hover:bg-blue-600', 'hover:text-white');

        loadTableData(dbName, tableName);
      });

      // Tombol Hapus Tabel
      const deleteBtn = document.createElement('button');
      deleteBtn.innerHTML = '&#128465;';
      deleteBtn.title = `Hapus tabel ${tableName}`;
      deleteBtn.className =
        'px-2 py-2 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 transition text-sm shrink-0';

      deleteBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        deleteTable(dbName, tableName);
      });

      li.appendChild(selectBtn);
      li.appendChild(deleteBtn);
      tableListEl.appendChild(li);
    });
  } catch (err) {
    tableListEl.innerHTML = `<li class="text-sm text-red-500">Gagal memuat daftar tabel.</li>`;
  }
}

// 4. Ambil & Render Isi Tabel
async function loadTableData(dbName, tableName) {
  currentActiveTable = tableName;
  activeTableTitleEl.textContent = `Memuat: ${dbName}.${tableName}...`;
  tableContainerEl.innerHTML = `<p class="text-sm text-slate-400">Membaca baris data...</p>`;
  rowCounterEl.classList.add('hidden');

  try {
    const res = await fetch(
      `/api/databases/${encodeURIComponent(dbName)}/tables/${encodeURIComponent(tableName)}`
    );
    const result = await res.json();

    if (!result.success) {
      activeTableTitleEl.textContent = `${dbName}.${tableName}`;
      tableContainerEl.innerHTML = `<p class="text-sm text-red-500">${escapeHtml(result.message)}</p>`;
      return;
    }

    const rows = result.data;
    activeTableTitleEl.textContent = `${result.database} → ${result.tableName}`;
    rowCounterEl.textContent =
      result.totalRows > result.displayedRows
        ? `Menampilkan ${result.displayedRows} dari ${result.totalRows} baris`
        : `${result.totalRows} baris`;
    rowCounterEl.classList.remove('hidden');

    // Tentukan kolom dari skema CREATE TABLE atau dari key baris pertama
    const columns =
      result.columns && result.columns.length > 0
        ? result.columns
        : rows.length > 0
        ? Object.keys(rows[0])
        : [];

    if (columns.length === 0 && rows.length === 0) {
      tableContainerEl.innerHTML = `<p class="text-sm text-slate-500">Tabel kosong (tidak ada struktur kolom maupun data).</p>`;
      return;
    }

    let html = `<table class="min-w-full border-collapse border border-slate-200 text-sm">`;
    html += `<thead class="bg-slate-100"><tr>`;
    columns.forEach((col) => {
      html += `<th class="border border-slate-200 px-3 py-2 text-left font-semibold text-slate-700 whitespace-nowrap">${escapeHtml(col)}</th>`;
    });
    html += `</tr></thead>`;

    html += `<tbody class="divide-y divide-slate-200">`;
    if (rows.length === 0) {
      html += `<tr><td colspan="${columns.length}" class="px-3 py-4 text-center text-slate-400">Tabel ini memiliki struktur kolom, tetapi belum ada baris data (0 baris).</td></tr>`;
    } else {
      rows.forEach((row) => {
        html += `<tr class="hover:bg-slate-50">`;
        columns.forEach((col) => {
          html += `<td class="border border-slate-200 px-3 py-2 whitespace-nowrap">${escapeHtml(row[col])}</td>`;
        });
        html += `</tr>`;
      });
    }
    html += `</tbody></table>`;

    tableContainerEl.innerHTML = html;
  } catch (err) {
    activeTableTitleEl.textContent = 'Error';
    tableContainerEl.innerHTML = `<p class="text-sm text-red-500">Gagal memuat isi tabel.</p>`;
  }
}

// 5. Hapus Tabel
async function deleteTable(dbName, tableName) {
  const isConfirmed = confirm(
    `Hapus tabel "${tableName}" dari database "${dbName}"?\n\nTabel akan dihapus dari tampilan sesi ini.`
  );
  if (!isConfirmed) return;

  try {
    const res = await fetch(
      `/api/databases/${encodeURIComponent(dbName)}/tables/${encodeURIComponent(tableName)}`,
      { method: 'DELETE' }
    );
    const result = await res.json();

    if (!result.success) {
      alert(`Gagal: ${result.message}`);
      return;
    }

    if (currentActiveTable === tableName) {
      resetTableViewer();
    }

    await loadTablesForDatabase(dbName);
  } catch (err) {
    alert('Terjadi kesalahan saat menghapus tabel.');
  }
}