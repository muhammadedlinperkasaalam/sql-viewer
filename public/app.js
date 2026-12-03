const tableListEl = document.getElementById('table-list');
const tableContainerEl = document.getElementById('table-container');
const activeTableTitleEl = document.getElementById('active-table-title');
const rowCounterEl = document.getElementById('row-counter');

// Fungsi sanitasi teks untuk mencegah XSS dari isi database
function escapeHtml(value) {
  if (value === null || value === undefined) return '<span class="text-slate-400 italic">NULL</span>';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

// 1. Ambil daftar tabel saat halaman dimuat
async function loadTables() {
  try {
    const res = await fetch('/api/tables');
    const result = await res.json();

    if (!result.success) {
      tableListEl.innerHTML = `<li class="text-sm text-red-500">${escapeHtml(result.message)}</li>`;
      return;
    }

    if (result.data.length === 0) {
      tableListEl.innerHTML = `<li class="text-sm text-slate-400">Database kosong (tidak ada tabel).</li>`;
      return;
    }

    tableListEl.innerHTML = '';
    result.data.forEach((tableName) => {
      const li = document.createElement('li');
      const btn = document.createElement('button');
      btn.textContent = tableName;
      btn.className =
        'table-btn w-full text-left px-3 py-2 rounded text-sm font-medium text-slate-700 hover:bg-blue-50 hover:text-blue-600 transition';
      
      btn.addEventListener('click', () => {
        // Highlight tombol aktif
        document.querySelectorAll('.table-btn').forEach((b) => {
          b.classList.remove('bg-blue-600', 'text-white', 'hover:bg-blue-600', 'hover:text-white');
        });
        btn.classList.add('bg-blue-600', 'text-white', 'hover:bg-blue-600', 'hover:text-white');

        loadTableData(tableName);
      });

      li.appendChild(btn);
      tableListEl.appendChild(li);
    });
  } catch (err) {
    tableListEl.innerHTML = `<li class="text-sm text-red-500">Gagal terhubung ke server.</li>`;
  }
}

// 2. Ambil dan render isi tabel ketika nama tabel diklik
async function loadTableData(tableName) {
  activeTableTitleEl.textContent = `Memuat data: ${tableName}...`;
  tableContainerEl.innerHTML = `<p class="text-sm text-slate-400">Mengambil data...</p>`;
  rowCounterEl.classList.add('hidden');

  try {
    const res = await fetch(`/api/tables/${encodeURIComponent(tableName)}`);
    const result = await res.json();

    if (!result.success) {
      activeTableTitleEl.textContent = `Tabel: ${tableName}`;
      tableContainerEl.innerHTML = `<p class="text-sm text-red-500">${escapeHtml(result.message)}</p>`;
      return;
    }

    const rows = result.data;
    activeTableTitleEl.textContent = `Tabel: ${result.tableName}`;
    rowCounterEl.textContent = `${result.totalRows} baris`;
    rowCounterEl.classList.remove('hidden');

    if (rows.length === 0) {
      tableContainerEl.innerHTML = `<p class="text-sm text-slate-500">Tabel ini belum memiliki data (0 baris).</p>`;
      return;
    }

    // Ambil nama kolom secara otomatis dari baris pertama
    const columns = Object.keys(rows[0]);

    let html = `<table class="min-w-full border-collapse border border-slate-200 text-sm">`;
    
    // Header Tabel
    html += `<thead class="bg-slate-100"><tr>`;
    columns.forEach((col) => {
      html += `<th class="border border-slate-200 px-3 py-2 text-left font-semibold text-slate-700 whitespace-nowrap">${escapeHtml(col)}</th>`;
    });
    html += `</tr></thead>`;

    // Body Tabel
    html += `<tbody class="divide-y divide-slate-200">`;
    rows.forEach((row) => {
      html += `<tr class="hover:bg-slate-50">`;
      columns.forEach((col) => {
        html += `<td class="border border-slate-200 px-3 py-2 whitespace-nowrap">${escapeHtml(row[col])}</td>`;
      });
      html += `</tr>`;
    });
    html += `</tbody></table>`;

    tableContainerEl.innerHTML = html;
  } catch (err) {
    activeTableTitleEl.textContent = `Error`;
    tableContainerEl.innerHTML = `<p class="text-sm text-red-500">Terjadi kesalahan jaringan saat memuat data.</p>`;
  }
}

// Jalankan saat pertama kali dibuka
loadTables();