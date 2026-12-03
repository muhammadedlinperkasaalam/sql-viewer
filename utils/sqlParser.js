const fs = require('fs');
const readline = require('readline');

// Helper untuk memecah baris VALUES ('a', 1, 'b, c'), ('d', 2, NULL) menjadi array baris & kolom
function parseValuesBlock(valuesText) {
  const rows = [];
  let currentRow = [];
  let currentVal = '';
  let inString = false;
  let stringChar = '';
  let inTuple = false;

  for (let i = 0; i < valuesText.length; i++) {
    const char = valuesText[i];
    const nextChar = valuesText[i + 1];

    if (inString) {
      if (char === '\\' && nextChar !== undefined) {
        currentVal += char + nextChar;
        i++;
        continue;
      }
      if (char === stringChar) {
        if (nextChar === stringChar) {
          currentVal += char;
          i++;
          continue;
        }
        inString = false;
        continue;
      }
      currentVal += char;
    } else {
      if (char === "'" || char === '"') {
        inString = true;
        stringChar = char;
      } else if (char === '(' && !inTuple) {
        inTuple = true;
        currentRow = [];
        currentVal = '';
      } else if (char === ',' && inTuple) {
        currentRow.push(cleanSqlValue(currentVal));
        currentVal = '';
      } else if (char === ')' && inTuple) {
        currentRow.push(cleanSqlValue(currentVal));
        rows.push(currentRow);
        inTuple = false;
        currentVal = '';
      } else if (inTuple) {
        currentVal += char;
      }
    }
  }

  return rows;
}

function cleanSqlValue(raw) {
  const trimmed = raw.trim();
  if (trimmed.toUpperCase() === 'NULL') return null;
  return trimmed;
}

// Ekstrak nama kolom dari blok CREATE TABLE (...)
function extractColumnsFromCreate(statement) {
  const startIdx = statement.indexOf('(');
  const endIdx = statement.lastIndexOf(')');
  if (startIdx === -1 || endIdx === -1) return [];

  const body = statement.slice(startIdx + 1, endIdx);
  const lines = body.split('\n');
  const columns = [];
  const ignoredKeywords = [
    'PRIMARY KEY',
    'KEY ',
    'INDEX ',
    'UNIQUE ',
    'CONSTRAINT ',
    'FOREIGN KEY',
    'FULLTEXT ',
    'CHECK '
  ];

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    const upper = line.toUpperCase();
    if (ignoredKeywords.some((kw) => upper.startsWith(kw))) continue;

    // Ambil token pertama (nama kolom dengan atau tanpa backtick)
    const match = line.match(/^`?([a-zA-Z0-9_$-]+)`?\s+/);
    if (match) {
      columns.push(match[1]);
    }
  }
  return columns;
}

async function parseSqlFile(filePath, defaultDbName = 'default_db') {
  const databases = {};
  let currentDb = defaultDbName;

  const ensureDb = (dbName) => {
    if (!databases[dbName]) {
      databases[dbName] = { tables: {} };
    }
  };

  const ensureTable = (dbName, tableName) => {
    ensureDb(dbName);
    if (!databases[dbName].tables[tableName]) {
      databases[dbName].tables[tableName] = {
        columns: [],
        rows: []
      };
    }
  };

  const fileStream = fs.createReadStream(filePath, { encoding: 'utf8' });
  const rl = readline.createInterface({ input: fileStream, crlfDelay: Infinity });

  let statementBuffer = '';
  let inString = false;
  let stringChar = '';

  for await (const line of rl) {
    const trimmed = line.trim();
    // Abaikan komentar SQL
    if (!inString && (trimmed.startsWith('--') || trimmed.startsWith('#') || trimmed.startsWith('/*'))) {
      continue;
    }

    for (let i = 0; i < line.length; i++) {
      const char = line[i];
      const nextChar = line[i + 1];
      statementBuffer += char;

      if (inString) {
        if (char === '\\' && nextChar !== undefined) {
          statementBuffer += nextChar;
          i++;
          continue;
        }
        if (char === stringChar) {
          inString = false;
        }
      } else {
        if (char === "'" || char === '"') {
          inString = true;
          stringChar = char;
        } else if (char === ';') {
          processStatement(statementBuffer.trim());
          statementBuffer = '';
        }
      }
    }
    statementBuffer += '\n';
  }

  function processStatement(stmt) {
    if (!stmt) return;

    // 1. Deteksi CREATE DATABASE atau USE `nama_db`
    const dbMatch = stmt.match(/^(?:CREATE\s+DATABASE(?:\s+IF\s+NOT\s+EXISTS)?|USE)\s+`?([a-zA-Z0-9_$-]+)`?/i);
    if (dbMatch) {
      currentDb = dbMatch[1];
      ensureDb(currentDb);
      return;
    }

    // 2. Deteksi CREATE TABLE (mendukung format `db`.`table` maupun `table`)
    const createTableMatch = stmt.match(
      /^CREATE\s+TABLE(?:\s+IF\s+NOT\s+EXISTS)?\s+(?:`?([a-zA-Z0-9_$-]+)`?\.)?`?([a-zA-Z0-9_$-]+)`?/i
    );
    if (createTableMatch) {
      const targetDb = createTableMatch[1] || currentDb;
      const tableName = createTableMatch[2];
      ensureTable(targetDb, tableName);
      databases[targetDb].tables[tableName].columns = extractColumnsFromCreate(stmt);
      return;
    }

    // 3. Deteksi INSERT INTO (mendukung format `db`.`table` maupun `table`)
    const insertMatch = stmt.match(
      /^INSERT\s+(?:IGNORE\s+)?INTO\s+(?:`?([a-zA-Z0-9_$-]+)`?\.)?`?([a-zA-Z0-9_$-]+)`?\s*(?:\(([^)]+)\))?\s*VALUES\s*([\s\S]+);$/i
    );
    if (insertMatch) {
      const targetDb = insertMatch[1] || currentDb;
      const tableName = insertMatch[2];
      const explicitColsRaw = insertMatch[3];
      const valuesBlock = insertMatch[4];

      ensureTable(targetDb, tableName);
      const tableObj = databases[targetDb].tables[tableName];

      let cols = tableObj.columns;
      if (explicitColsRaw) {
        cols = explicitColsRaw.split(',').map((c) => c.trim().replace(/^`|`$/g, ''));
        if (tableObj.columns.length === 0) {
          tableObj.columns = cols;
        }
      }

      const parsedRows = parseValuesBlock(valuesBlock);
      for (const rowValues of parsedRows) {
        const rowObj = {};
        rowValues.forEach((val, idx) => {
          const colName = cols[idx] || `kolom_${idx + 1}`;
          rowObj[colName] = val;
        });
        tableObj.rows.push(rowObj);
      }
    }
  }

  // Hapus default_db jika kosong dan ternyata file punya database bernama eksplisit
  if (
    databases[defaultDbName] &&
    Object.keys(databases[defaultDbName].tables).length === 0 &&
    Object.keys(databases).length > 1
  ) {
    delete databases[defaultDbName];
  }

  return databases;
}

module.exports = { parseSqlFile };