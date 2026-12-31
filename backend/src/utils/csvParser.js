// ============================================================
// LSC ExamHub - Lightweight RFC-4180 CSV Parser
// Handles UTF-8 BOM, quoted fields, commas inside quotes,
// escaped double quotes (""), and CRLF/LF line endings.
// ============================================================

/**
 * Parse raw CSV string into an array of row objects keyed by header names.
 * Headers are trimmed and normalized (preserving original keys + lowercased trimmed map).
 */
function parseCsvToRows(csvText) {
  if (!csvText || typeof csvText !== 'string') {
    return { headers: [], rows: [] };
  }

  // Strip UTF-8 BOM if present
  const text = csvText.replace(/^\uFEFF/, '');
  const records = [];
  let currentRow = [];
  let currentField = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    const nextChar = text[i + 1];

    if (inQuotes) {
      if (char === '"' && nextChar === '"') {
        currentField += '"';
        i++; // Skip escaped quote
      } else if (char === '"') {
        inQuotes = false;
      } else {
        currentField += char;
      }
    } else {
      if (char === '"') {
        inQuotes = true;
      } else if (char === ',') {
        currentRow.push(currentField.trim());
        currentField = '';
      } else if (char === '\r' && nextChar === '\n') {
        currentRow.push(currentField.trim());
        if (currentRow.some((cell) => cell !== '')) {
          records.push(currentRow);
        }
        currentRow = [];
        currentField = '';
        i++;
      } else if (char === '\n' || char === '\r') {
        currentRow.push(currentField.trim());
        if (currentRow.some((cell) => cell !== '')) {
          records.push(currentRow);
        }
        currentRow = [];
        currentField = '';
      } else {
        currentField += char;
      }
    }
  }

  // Push final field/row if non-empty
  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField.trim());
    if (currentRow.some((cell) => cell !== '')) {
      records.push(currentRow);
    }
  }

  if (records.length === 0) {
    return { headers: [], rows: [] };
  }

  const rawHeaders = records[0].map((h) => h.trim());
  const normalizedHeaders = rawHeaders.map((h) => h.toLowerCase().replace(/[\s_-]+/g, ''));

  const rows = [];
  for (let r = 1; r < records.length; r++) {
    const cells = records[r];
    if (!cells.some((c) => c !== '')) continue;

    const rowObj = {};
    for (let c = 0; c < normalizedHeaders.length; c++) {
      const key = normalizedHeaders[c];
      if (key) {
        rowObj[key] = cells[c] !== undefined ? cells[c].trim() : '';
      }
      if (rawHeaders[c]) {
        rowObj[rawHeaders[c]] = cells[c] !== undefined ? cells[c].trim() : '';
      }
    }
    rows.push(rowObj);
  }

  return { headers: rawHeaders, rows };
}

module.exports = { parseCsvToRows };
