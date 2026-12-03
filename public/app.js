const tableListEl = document.getElementById('table-list');
const tableContainerEl = document.getElementById('table-container');
const activeTableTitleEl = document.getElementById('active-table-title');
const rowCounterEl = document.getElementById('row-counter');

// Menyimpan nama tabel yang sedang aktif dilihat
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

// Reset tampilan area konten utama
function resetMainContent() {
  currentActiveTable = null;
  activeTableTitleEl.textContent = 'Pilih tabel di samping untuk melihat data';
  rowCounterEl.classList.add('hidden');
  tableContainerEl.innerHTML = `<p class="text-sm text-slate-400">Belum ada tabel yang dipilih.</p>`;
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
      li.className = 'flex items-center gap-1 group';

      // Tombol pilih tabel
      const selectBtn = document.createElement('button');
      selectBtn.textContent = tableName;
      selectBtn.title = tableName;
      selectBtn.dataset.table = tableName;
      selectBtn.className =
        'table-btn flex-1 truncate text-left px-3 py-2 rounded text-sm font-medium text-slate-700 hover:bg-blue-50 hover:text-blue-600 transition';
      
      // Pertahankan highlight jika tabel ini sedang aktif
      if (currentActiveTable === tableName) {
        selectBtn.classList.add('bg-blue-600', 'text-white', 'hover:bg-blue-600', 'hover:text-white');
      }

      selectBtn.addEventListener('click', () => {
        document.querySelectorAll('.table-btn').forEach((b) => {
          b.classList.remove('bg-blue-600', 'text-white', 'hover:bg-blue-600', 'hover:text-white');
        });
        selectBtn.classList.add('bg-blue-600', 'text-white', 'hover:bg-blue-600', 'hover:text-white');

        loadTableData(tableName);
      });

      // Tombol hapus tabel
      const deleteBtn = document.createElement('button');
      deleteBtn.innerHTML = '&#128465;'; // Ikon tempat sampah
      deleteBtn.title = `Hapus tabel ${tableName}`;
      deleteBtn.setAttribute('aria-label', `Hapus tabel ${tableName}`);
      deleteBtn.className =
        'px-2 py-2 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 transition text-sm shrink-0';

      deleteBtn.addEventListener('click', (e) => {
        e.stopPropagation(); // Mencegah memicu klik pada tombol pilih tabel
        deleteTable(tableName);
      });

      li.appendChild(selectBtn);
      li.appendChild(deleteBtn);
      tableListEl.appendChild(li);
    });
  } catch (err) {
    tableListEl.innerHTML = `<li class="text-sm text-red-500">Gagal terhubung ke server.</li>`;
  }
}

// 2. Ambil dan render isi tabel ketika nama tabel diklik
async function loadTableData(tableName) {
  currentActiveTable = tableName;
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

    const columns = Object.keys(rows[0]);

    let html = `<table class="min-w-full border-collapse border border-slate-200 text-sm">`;
    
    html += `<thead class="bg-slate-100"><tr>`;
    columns.forEach((col) => {
      html += `<th class="border border-slate-200 px-3 py-2 text-left font-semibold text-slate-700 whitespace-nowrap">${escapeHtml(col)}</th>`;
    });
    html += `</tr></thead>`;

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

// 3. Fungsi BARU untuk menghapus tabel
async function deleteTable(tableName) {
  const isConfirmed = confirm(
    `PERINGATAN: Anda yakin ingin menghapus tabel "${tableName}" beserta seluruh isinya secara permanen?\n\nTindakan ini tidak dapat dibatalkan.`
  );

  if (!isConfirmed) return;

  try {
    const res = await fetch(`/api/tables/${encodeURIComponent(tableName)}`, {
      method: 'DELETE'
    });
    const result = await res.json();

    if (!result.success) {
      alert(`Gagal: ${result.message}`);
      return;
    }

    // Jika tabel yang dihapus sedang dibuka, bersihkan tampilan kanan
    if (currentActiveTable === tableName) {
      resetMainContent();
    }

    // Muat ulang daftar tabel di sidebar
    await loadTables();
  } catch (err) {
    alert('Terjadi kesalahan jaringan saat mencoba menghapus tabel.');
  }
}

// Jalankan saat pertama kali dibuka
loadTables();