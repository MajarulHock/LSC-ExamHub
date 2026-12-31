// ============================================================
// LSC ExamHub - Universal Excel (.xlsx / .xls) & CSV Engine
// Zero-dependency OpenXML (.xlsx) reader/writer + RFC-4180 CSV parser
// Used for Blank/Sample template downloads, previews & bulk imports
// ============================================================

const zlib = require('zlib');
const { parseCsvToRows } = require('./csvParser');

// Precomputed IEEE 802.3 CRC-32 lookup table for ZIP packaging
const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc = CRC32_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function xmlEscape(val) {
  if (val === null || val === undefined) return '';
  return String(val)
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function xmlUnescape(val) {
  if (!val) return '';
  return String(val)
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

function colIndexToLetter(index) {
  let n = index + 1;
  let letters = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    letters = String.fromCharCode(65 + rem) + letters;
    n = Math.floor((n - 1) / 26);
  }
  return letters;
}

function colLetterToIndex(colRef) {
  const letters = String(colRef || '').replace(/[^A-Za-z]/g, '').toUpperCase();
  let idx = 0;
  for (let i = 0; i < letters.length; i++) {
    idx = idx * 26 + (letters.charCodeAt(i) - 64);
  }
  return Math.max(0, idx - 1);
}

/**
 * Convert an Excel serial date number (1900 date system) into a JS Date
 */
function excelSerialToDate(serial) {
  const num = Number(serial);
  if (!Number.isFinite(num) || num < 1000 || num > 100000) return null;
  const utcDays = Math.floor(num - 25569);
  const utcMs = utcDays * 86400 * 1000;
  const fractionalDay = num - Math.floor(num);
  const extraMs = Math.round(fractionalDay * 86400 * 1000);
  const d = new Date(utcMs + extraMs);
  return isNaN(d.getTime()) ? null : d;
}

/**
 * Build a standard ZIP buffer from { name, content } entries
 */
function buildZipBuffer(entries) {
  const localChunks = [];
  const centralChunks = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, 'utf8');
    const rawBuf = Buffer.isBuffer(entry.content)
      ? entry.content
      : Buffer.from(String(entry.content), 'utf8');
    const compressedBuf = zlib.deflateRawSync(rawBuf);
    const sum = crc32(rawBuf);

    // Local File Header (30 bytes + name)
    const lfh = Buffer.alloc(30);
    lfh.writeUInt32LE(0x04034b50, 0);
    lfh.writeUInt16LE(20, 4); // Version needed
    lfh.writeUInt16LE(0x0800, 6); // UTF-8 filename flag
    lfh.writeUInt16LE(8, 8); // Compression: Deflate
    lfh.writeUInt16LE(0x0000, 10); // Mod time
    lfh.writeUInt16LE(0x5421, 12); // Mod date
    lfh.writeUInt32LE(sum, 14);
    lfh.writeUInt32LE(compressedBuf.length, 18);
    lfh.writeUInt32LE(rawBuf.length, 22);
    lfh.writeUInt16LE(nameBuf.length, 26);
    lfh.writeUInt16LE(0, 28); // Extra length

    localChunks.push(lfh, nameBuf, compressedBuf);

    // Central Directory Header (46 bytes + name)
    const cdh = Buffer.alloc(46);
    cdh.writeUInt32LE(0x02014b50, 0);
    cdh.writeUInt16LE(20, 4); // Version made by
    cdh.writeUInt16LE(20, 6); // Version needed
    cdh.writeUInt16LE(0x0800, 8); // UTF-8
    cdh.writeUInt16LE(8, 10); // Deflate
    cdh.writeUInt16LE(0x0000, 12);
    cdh.writeUInt16LE(0x5421, 14);
    cdh.writeUInt32LE(sum, 16);
    cdh.writeUInt32LE(compressedBuf.length, 20);
    cdh.writeUInt32LE(rawBuf.length, 24);
    cdh.writeUInt16LE(nameBuf.length, 28);
    cdh.writeUInt16LE(0, 30); // Extra
    cdh.writeUInt16LE(0, 32); // Comment
    cdh.writeUInt16LE(0, 34); // Disk start
    cdh.writeUInt16LE(0, 36); // Internal attrs
    cdh.writeUInt32LE(0, 38); // External attrs
    cdh.writeUInt32LE(offset, 42); // Local header offset

    centralChunks.push(cdh, nameBuf);
    offset += lfh.length + nameBuf.length + compressedBuf.length;
  }

  const centralDirBuf = Buffer.concat(centralChunks);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDirBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localChunks, centralDirBuf, eocd]);
}

/**
 * Parse ZIP buffer via Central Directory (supports streaming data descriptors from Excel/LibreOffice)
 */
function parseZipEntries(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 22) {
    throw new Error('Invalid XLSX/ZIP buffer.');
  }

  const minEocd = Math.max(0, buffer.length - 65557);
  let eocdOffset = -1;
  for (let i = buffer.length - 22; i >= minEocd; i--) {
    if (buffer.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) {
    throw new Error('Uploaded file is not a valid .xlsx Excel workbook.');
  }

  const totalEntries = buffer.readUInt16LE(eocdOffset + 10);
  const cdOffset = buffer.readUInt32LE(eocdOffset + 16);
  const files = new Map();

  let cursor = cdOffset;
  for (let i = 0; i < totalEntries && cursor + 46 <= buffer.length; i++) {
    if (buffer.readUInt32LE(cursor) !== 0x02014b50) break;

    const method = buffer.readUInt16LE(cursor + 10);
    const compressedSize = buffer.readUInt32LE(cursor + 20);
    const uncompressedSize = buffer.readUInt32LE(cursor + 24);
    const nameLen = buffer.readUInt16LE(cursor + 28);
    const extraLen = buffer.readUInt16LE(cursor + 30);
    const commentLen = buffer.readUInt16LE(cursor + 32);
    const localHeaderOffset = buffer.readUInt32LE(cursor + 42);

    const fileName = buffer.slice(cursor + 46, cursor + 46 + nameLen).toString('utf8');
    cursor += 46 + nameLen + extraLen + commentLen;

    if (fileName.endsWith('/')) continue;
    if (localHeaderOffset + 30 > buffer.length || buffer.readUInt32LE(localHeaderOffset) !== 0x04034b50) {
      continue;
    }

    const localNameLen = buffer.readUInt16LE(localHeaderOffset + 26);
    const localExtraLen = buffer.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
    const dataSlice = buffer.slice(dataStart, dataStart + compressedSize);

    let extracted = null;
    if (method === 0) {
      extracted = dataSlice;
    } else if (method === 8) {
      extracted = zlib.inflateRawSync(dataSlice);
    }

    if (extracted) {
      if (uncompressedSize > 0 && extracted.length !== uncompressedSize) {
        // Ignore strict length check for zip tools without exact size hint
      }
      files.set(fileName.replace(/^\//, ''), extracted);
    }
  }

  return files;
}

/**
 * Normalize headers and map 2D cell matrix into [{ ...keys, _rowNumber }]
 * Automatically skips decorative single-cell / merged banner rows before table headers.
 */
function matrixToRowObjects(rawMatrix) {
  if (!Array.isArray(rawMatrix) || rawMatrix.length === 0) {
    return { headers: [], normalizedHeaders: [], rows: [], totalRows: 0 };
  }

  const nonEmptyCount = (row) =>
    Array.isArray(row) ? row.filter((c) => String(c ?? '').trim() !== '').length : 0;

  // Find first non-empty row, and check up to 4 following rows in case row 1 is a banner title
  let headerRowIdx = 0;
  while (headerRowIdx < rawMatrix.length && nonEmptyCount(rawMatrix[headerRowIdx]) === 0) {
    headerRowIdx++;
  }

  if (headerRowIdx >= rawMatrix.length) {
    return { headers: [], normalizedHeaders: [], rows: [], totalRows: 0 };
  }

  if (nonEmptyCount(rawMatrix[headerRowIdx]) <= 1) {
    const scanLimit = Math.min(rawMatrix.length, headerRowIdx + 5);
    for (let probe = headerRowIdx + 1; probe < scanLimit; probe++) {
      if (nonEmptyCount(rawMatrix[probe]) >= 2) {
        headerRowIdx = probe;
        break;
      }
    }
  }

  const rawHeaders = (rawMatrix[headerRowIdx] || []).map((h) => String(h ?? '').trim());
  const normalizedHeaders = rawHeaders.map((h) =>
    h
      .replace(/\*+$/, '')
      .toLowerCase()
      .replace(/[\s_-]+/g, '')
  );

  const rows = [];
  for (let r = headerRowIdx + 1; r < rawMatrix.length; r++) {
    const cells = rawMatrix[r] || [];
    if (!cells.some((c) => String(c ?? '').trim() !== '')) continue;

    const rowObj = { _rowNumber: r + 1 };
    const maxCols = Math.max(normalizedHeaders.length, cells.length);
    for (let c = 0; c < maxCols; c++) {
      const val = cells[c] !== undefined && cells[c] !== null ? String(cells[c]).trim() : '';
      const normKey = normalizedHeaders[c];
      const rawKey = rawHeaders[c];
      if (normKey) rowObj[normKey] = val;
      if (rawKey) rowObj[rawKey] = val;
    }
    rows.push(rowObj);
  }

  return {
    headers: rawHeaders.filter(Boolean),
    normalizedHeaders: normalizedHeaders.filter(Boolean),
    rows,
    totalRows: rows.length,
  };
}

/**
 * Extract shared strings array from xl/sharedStrings.xml
 */
function parseSharedStringsXml(xmlText) {
  const strings = [];
  if (!xmlText) return strings;
  const siRegex = /<si(?:\s[^>]*)?>([\s\S]*?)<\/si>/gi;
  let siMatch;
  while ((siMatch = siRegex.exec(xmlText)) !== null) {
    const inner = siMatch[1];
    const tRegex = /<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/gi;
    let combined = '';
    let tMatch;
    while ((tMatch = tRegex.exec(inner)) !== null) {
      combined += xmlUnescape(tMatch[1]);
    }
    strings.push(combined);
  }
  return strings;
}

/**
 * Resolve first worksheet path inside .xlsx package
 */
function resolveFirstWorksheetPath(files) {
  const wbBuf = files.get('xl/workbook.xml');
  const relsBuf = files.get('xl/_rels/workbook.xml.rels');

  if (wbBuf && relsBuf) {
    const wbXml = wbBuf.toString('utf8');
    const relsXml = relsBuf.toString('utf8');

    const firstSheetMatch = wbXml.match(/<sheet\b[^>]*?r:id=["']([^"']+)["'][^>]*?\/?>/i);
    if (firstSheetMatch) {
      const rId = firstSheetMatch[1];
      const relRegex = /<Relationship\b([^>]*?)\/?>/gi;
      let rm;
      while ((rm = relRegex.exec(relsXml)) !== null) {
        const attrs = rm[1];
        const idMatch = attrs.match(/\bId=["']([^"']+)["']/i);
        const targetMatch = attrs.match(/\bTarget=["']([^"']+)["']/i);
        if (idMatch && targetMatch && idMatch[1] === rId) {
          let target = targetMatch[1].replace(/^\/+/, '');
          if (!target.startsWith('xl/')) {
            target = `xl/${target}`;
          }
          if (files.has(target)) return target;
        }
      }
    }
  }

  for (const key of files.keys()) {
    if (/^xl\/worksheets\/sheet\d+\.xml$/i.test(key)) {
      return key;
    }
  }
  return null;
}

/**
 * Parse a cell coordinate (e.g. "B12") -> { rowIdx, colIdx }
 */
function parseCellCoord(ref) {
  const m = String(ref || '').match(/^([A-Za-z]+)(\d+)$/);
  if (!m) return null;
  return { colIdx: colLetterToIndex(m[1]), rowIdx: Math.max(0, parseInt(m[2], 10) - 1) };
}

/**
 * Evaluate simple un-cached formula expressions safely (no eval)
 */
function evaluateSimpleFormula(formulaText, matrix) {
  const expr = String(formulaText || '').trim().replace(/^=/, '');
  if (!expr) return '';

  // Pure numeric arithmetic (e.g. 10+5*2)
  if (/^[0-9+\-*/().\s]+$/.test(expr)) {
    try {
      const tokens = expr.match(/\d+(?:\.\d+)?|[+\-*/()]/g) || [];
      if (tokens.length > 0 && tokens.length < 32) {
        // Recursive descent safe evaluator
        let pos = 0;
        const parseExpr = () => {
          let left = parseTerm();
          while (tokens[pos] === '+' || tokens[pos] === '-') {
            const op = tokens[pos++];
            const right = parseTerm();
            left = op === '+' ? left + right : left - right;
          }
          return left;
        };
        const parseTerm = () => {
          let left = parseFactor();
          while (tokens[pos] === '*' || tokens[pos] === '/') {
            const op = tokens[pos++];
            const right = parseFactor();
            left = op === '*' ? left * right : right !== 0 ? left / right : NaN;
          }
          return left;
        };
        const parseFactor = () => {
          if (tokens[pos] === '(') {
            pos++;
            const val = parseExpr();
            if (tokens[pos] === ')') pos++;
            return val;
          }
          if (tokens[pos] === '-') {
            pos++;
            return -parseFactor();
          }
          return parseFloat(tokens[pos++]);
        };
        const res = parseExpr();
        if (Number.isFinite(res) && pos === tokens.length) return String(res);
      }
    } catch {
      return '';
    }
  }

  // SUM(A1:A5) or CONCAT(A1,B1)
  const sumMatch = expr.match(/^SUM\(([A-Za-z]+\d+):([A-Za-z]+\d+)\)$/i);
  if (sumMatch) {
    const start = parseCellCoord(sumMatch[1]);
    const end = parseCellCoord(sumMatch[2]);
    if (start && end) {
      let total = 0;
      for (let r = Math.min(start.rowIdx, end.rowIdx); r <= Math.max(start.rowIdx, end.rowIdx); r++) {
        for (let c = Math.min(start.colIdx, end.colIdx); c <= Math.max(start.colIdx, end.colIdx); c++) {
          const n = parseFloat(matrix[r]?.[c]);
          if (Number.isFinite(n)) total += n;
        }
      }
      return String(total);
    }
  }

  const refOnly = parseCellCoord(expr);
  if (refOnly) {
    return String(matrix[refOnly.rowIdx]?.[refOnly.colIdx] ?? '');
  }
  return '';
}

/**
 * Parse a worksheet XML string into a 2D array (preserving row indices, merged cells & formulas)
 */
function parseWorksheetXml(sheetXml, sharedStrings = []) {
  const matrix = [];
  const rowRegex = /<row\b([^>]*)>([\s\S]*?)<\/row>/gi;
  let rowMatch;
  let seqRow = 0;

  while ((rowMatch = rowRegex.exec(sheetXml)) !== null) {
    const rowAttrs = rowMatch[1];
    const rowInner = rowMatch[2];
    const rAttr = rowAttrs.match(/\br=["'](\d+)["']/i);
    const rowIdx = rAttr ? Math.max(0, parseInt(rAttr[1], 10) - 1) : seqRow;
    seqRow = rowIdx + 1;

    if (!matrix[rowIdx]) matrix[rowIdx] = [];

    const cellRegex = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/gi;
    let cellMatch;
    let seqCol = 0;

    while ((cellMatch = cellRegex.exec(rowInner)) !== null) {
      const cellAttrs = cellMatch[1];
      const cellInner = cellMatch[2] || '';
      const refMatch = cellAttrs.match(/\br=["']([A-Za-z]+)\d+["']/i);
      const colIdx = refMatch ? colLetterToIndex(refMatch[1]) : seqCol;
      seqCol = colIdx + 1;

      const typeMatch = cellAttrs.match(/\bt=["']([^"']+)["']/i);
      const cellType = typeMatch ? typeMatch[1] : '';

      let value = '';
      if (cellType === 'inlineStr') {
        const tRegex = /<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/gi;
        let tMatch;
        while ((tMatch = tRegex.exec(cellInner)) !== null) {
          value += xmlUnescape(tMatch[1]);
        }
      } else {
        const vMatch = cellInner.match(/<v(?:\s[^>]*)?>([\s\S]*?)<\/v>/i);
        const fMatch = cellInner.match(/<f(?:\s[^>]*)?>([\s\S]*?)<\/f>/i);
        const rawV = vMatch ? xmlUnescape(vMatch[1]) : '';
        if (cellType === 's') {
          const sIdx = parseInt(rawV, 10);
          value = !isNaN(sIdx) && sharedStrings[sIdx] !== undefined ? sharedStrings[sIdx] : '';
        } else if (cellType === 'b') {
          value = rawV === '1' || rawV.toLowerCase() === 'true' ? 'TRUE' : 'FALSE';
        } else if (cellType === 'd') {
          value = rawV.includes('T') ? rawV.split('T')[0] : rawV;
        } else if (rawV === '' && fMatch) {
          value = evaluateSimpleFormula(xmlUnescape(fMatch[1]), matrix);
        } else {
          value = rawV;
        }
      }

      matrix[rowIdx][colIdx] = value;
    }
  }

  // Fill empty rows sequentially as sparse empty arrays so _rowNumber never shifts
  for (let i = 0; i < matrix.length; i++) {
    if (!matrix[i]) matrix[i] = [];
  }

  // Respect <mergeCells> vertical/data propagation cleanly (skip row 0 title banners)
  const mergeRegex = /<mergeCell\b[^>]*ref=["']([A-Za-z]+\d+):([A-Za-z]+\d+)["'][^>]*\/?>/gi;
  let mm;
  while ((mm = mergeRegex.exec(sheetXml)) !== null) {
    const start = parseCellCoord(mm[1]);
    const end = parseCellCoord(mm[2]);
    if (!start || !end) continue;
    const topLeftVal = String(matrix[start.rowIdx]?.[start.colIdx] ?? '');
    // Only propagate down across vertical merges on data rows (rowIdx >= 1) when single column merged
    if (topLeftVal && start.colIdx === end.colIdx && start.rowIdx >= 1) {
      for (let r = start.rowIdx + 1; r <= end.rowIdx; r++) {
        if (!matrix[r]) matrix[r] = [];
        if (matrix[r][start.colIdx] === undefined || matrix[r][start.colIdx] === '') {
          matrix[r][start.colIdx] = topLeftVal;
        }
      }
    }
  }

  return matrix;
}

/**
 * Parse SpreadsheetML XML 2003 (.xls XML)
 */
function parseSpreadsheetMlXml(xmlText) {
  const matrix = [];
  const rowRegex = /<Row\b[^>]*>([\s\S]*?)<\/Row>/gi;
  let rMatch;
  while ((rMatch = rowRegex.exec(xmlText)) !== null) {
    const rowArr = [];
    const cellRegex = /<Cell\b([^>]*?)(?:\/>|>([\s\S]*?)<\/Cell>)/gi;
    let cMatch;
    let colIdx = 0;
    while ((cMatch = cellRegex.exec(rMatch[1])) !== null) {
      const idxAttr = cMatch[1].match(/\bss:Index=["'](\d+)["']/i);
      if (idxAttr) colIdx = Math.max(0, parseInt(idxAttr[1], 10) - 1);
      const cellBody = cMatch[2] || '';
      const dataMatch = cellBody.match(/<Data\b[^>]*>([\s\S]*?)<\/Data>/i);
      rowArr[colIdx] = dataMatch ? xmlUnescape(dataMatch[1].replace(/<[^>]+>/g, '')) : '';
      colIdx++;
    }
    matrix.push(rowArr);
  }
  return matrixToRowObjects(matrix);
}

/**
 * Parse HTML Table .xls export back into structured rows
 */
function parseHtmlTableSpreadsheet(htmlText) {
  const matrix = [];
  const trRegex = /<tr\b[^>]*>([\s\S]*?)<\/tr>/gi;
  let trMatch;
  while ((trMatch = trRegex.exec(htmlText)) !== null) {
    const rowArr = [];
    const tdRegex = /<(?:th|td)\b[^>]*>([\s\S]*?)<\/(?:th|td)>/gi;
    let tdMatch;
    while ((tdMatch = tdRegex.exec(trMatch[1])) !== null) {
      const text = xmlUnescape(tdMatch[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());
      rowArr.push(text);
    }
    if (rowArr.length > 0) matrix.push(rowArr);
  }
  return matrixToRowObjects(matrix);
}

/**
 * Universal parser for uploaded .xlsx, .xls (XML/HTML), .csv, .tsv, or pasted text
 */
function parseSpreadsheetUpload({ buffer, fileName = '', fallbackText = '' }) {
  const lowerName = String(fileName || '').toLowerCase();

  if (buffer && Buffer.isBuffer(buffer) && buffer.length > 0) {
    // 1. Check ZIP magic bytes (PK..) -> genuine .xlsx workbook
    const isZip = buffer.length >= 4 && buffer[0] === 0x50 && buffer[1] === 0x4b;
    if (isZip || lowerName.endsWith('.xlsx')) {
      const files = parseZipEntries(buffer);
      const sheetPath = resolveFirstWorksheetPath(files);
      if (!sheetPath) {
        throw new Error('Could not locate a worksheet inside the uploaded Excel (.xlsx) file.');
      }
      const ssBuf = files.get('xl/sharedStrings.xml');
      const sharedStrings = ssBuf ? parseSharedStringsXml(ssBuf.toString('utf8')) : [];
      const sheetXml = files.get(sheetPath).toString('utf8');
      const matrix = parseWorksheetXml(sheetXml, sharedStrings);
      const parsed = matrixToRowObjects(matrix);
      return { format: 'xlsx', ...parsed };
    }

    // 2. Check legacy XML / HTML table .xls export vs plain text CSV/TSV
    const textContent = buffer.toString('utf8');
    const trimmed = textContent.replace(/^\uFEFF/, '').trimStart();

    if (/^<\?xml/i.test(trimmed) || /<Workbook\b/i.test(trimmed.slice(0, 600))) {
      return { format: 'xls-xml', ...parseSpreadsheetMlXml(textContent) };
    }

    if (/^<(?:html|table|!doctype html)/i.test(trimmed.slice(0, 600)) || /<table\b/i.test(trimmed.slice(0, 1200))) {
      return { format: 'xls-html', ...parseHtmlTableSpreadsheet(textContent) };
    }

    return parseDelimitedText(textContent, lowerName.endsWith('.tsv'));
  }

  if (fallbackText && typeof fallbackText === 'string' && fallbackText.trim()) {
    return parseDelimitedText(fallbackText, false);
  }

  return { format: 'csv', headers: [], normalizedHeaders: [], rows: [], totalRows: 0 };
}

function parseDelimitedText(rawText, forceTsv = false) {
  const clean = rawText.replace(/^\uFEFF/, '');
  const firstLine = clean.split(/\r?\n/, 1)[0] || '';
  const looksLikeTsv = forceTsv || (firstLine.includes('\t') && !firstLine.includes(','));

  if (looksLikeTsv) {
    const lines = clean.split(/\r?\n/).filter((l) => l.trim() !== '');
    const matrix = lines.map((l) => l.split('\t').map((c) => c.trim().replace(/^"|"$/g, '')));
    return { format: 'tsv', ...matrixToRowObjects(matrix) };
  }

  const { headers, rows } = parseCsvToRows(clean);
  const numberedRows = rows.map((row, idx) => ({
    _rowNumber: idx + 2,
    ...row,
  }));
  const normalizedHeaders = headers.map((h) => h.toLowerCase().replace(/[\s_-]+/g, ''));
  return {
    format: 'csv',
    headers,
    normalizedHeaders,
    rows: numberedRows,
    totalRows: numberedRows.length,
  };
}

/**
 * Serialize a sheet grid cleanly into worksheet XML using shared strings table
 */
function buildWorksheetXml({ columns, dataRows, sharedStringMap, sharedStringsList, freezeFirstRow = true }) {
  const internString = (str) => {
    const val = String(str ?? '');
    if (sharedStringMap.has(val)) return sharedStringMap.get(val);
    const idx = sharedStringsList.length;
    sharedStringsList.push(val);
    sharedStringMap.set(val, idx);
    return idx;
  };

  const colsXml = columns
    .map((col, idx) => {
      const colNum = idx + 1;
      const width = col.width || Math.min(46, Math.max(16, String(col.header || col.key).length + 6));
      return `<col min="${colNum}" max="${colNum}" width="${width}" customWidth="1"/>`;
    })
    .join('');

  const buildRowXml = (rowIdx1Based, cells, isHeader = false) => {
    const cellXmls = cells.map((rawVal, cIdx) => {
      const cellRef = `${colIndexToLetter(cIdx)}${rowIdx1Based}`;
      const styleIdx = isHeader ? 1 : 2;
      if (rawVal === null || rawVal === undefined || rawVal === '') {
        return `<c r="${cellRef}" s="${styleIdx}"/>`;
      }
      if (!isHeader && typeof rawVal === 'number' && Number.isFinite(rawVal)) {
        return `<c r="${cellRef}" s="${styleIdx}"><v>${rawVal}</v></c>`;
      }
      const sIdx = internString(rawVal);
      return `<c r="${cellRef}" s="${styleIdx}" t="s"><v>${sIdx}</v></c>`;
    });
    const htAttr = isHeader ? ' ht="24" customHeight="1"' : '';
    return `<row r="${rowIdx1Based}"${htAttr}>${cellXmls.join('')}</row>`;
  };

  const headerCells = columns.map((c) => c.key || c.header);
  const rowsXmlParts = [buildRowXml(1, headerCells, true)];

  dataRows.forEach((rowObj, i) => {
    const rowCells = columns.map((col) => {
      if (Array.isArray(rowObj)) return rowObj[columns.indexOf(col)] ?? '';
      return rowObj[col.key] ?? '';
    });
    rowsXmlParts.push(buildRowXml(i + 2, rowCells, false));
  });

  const sheetViews = freezeFirstRow
    ? '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>'
    : '<sheetViews><sheetView workbookViewId="0"/></sheetViews>';

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  ${sheetViews}
  <sheetFormatPr defaultRowHeight="20"/>
  <cols>${colsXml}</cols>
  <sheetData>${rowsXmlParts.join('')}</sheetData>
</worksheet>`;
}

/**
 * Generate a genuine OpenXML .xlsx workbook Buffer
 * mode: 'blank' (header-only Sheet 1 + Guide Sheet 2) | 'sample' (headers + sample rows + Guide Sheet 2)
 */
function buildWorkbookBuffer({
  sheetName = 'Upload_Data',
  columns = [],
  sampleRows = [],
  mode = 'blank',
}) {
  const safeSheet1Name = String(sheetName || 'Data').replace(/[\\/?*[\]:]/g, '_').slice(0, 31) || 'Data';
  const sharedStringMap = new Map();
  const sharedStringsList = [];

  const sheet1Data = mode === 'sample' ? sampleRows : [];
  const sheet1Xml = buildWorksheetXml({
    columns,
    dataRows: sheet1Data,
    sharedStringMap,
    sharedStringsList,
    freezeFirstRow: true,
  });

  const guideColumns = [
    { key: 'Column Name', width: 24 },
    { key: 'Required', width: 12 },
    { key: 'Accepted Values / Format', width: 42 },
    { key: 'Notes & Rules', width: 52 },
  ];
  const guideRows = columns.map((c) => ({
    'Column Name': c.key,
    Required: c.required ? 'REQUIRED' : 'Optional',
    'Accepted Values / Format': c.format || 'Text',
    'Notes & Rules': c.notes || c.label || '',
  }));

  const sheet2Xml = buildWorksheetXml({
    columns: guideColumns,
    dataRows: guideRows,
    sharedStringMap,
    sharedStringsList,
    freezeFirstRow: true,
  });

  const sharedStringsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="${sharedStringsList.length}" uniqueCount="${sharedStringsList.length}">
${sharedStringsList.map((s) => `<si><t xml:space="preserve">${xmlEscape(s)}</t></si>`).join('')}
</sst>`;

  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="2">
    <font><sz val="11"/><color rgb="FF0F172A"/><name val="Calibri"/></font>
    <font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
  </fonts>
  <fills count="3">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF065F46"/><bgColor indexed="64"/></patternFill></fill>
  </fills>
  <borders count="2">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FFCBD5E1"/></left>
      <right style="thin"><color rgb="FFCBD5E1"/></right>
      <top style="thin"><color rgb="FFCBD5E1"/></top>
      <bottom style="thin"><color rgb="FFCBD5E1"/></bottom>
    </border>
  </borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="3">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment vertical="center" horizontal="left"/>
    </xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1">
      <alignment vertical="top" wrapText="1"/>
    </xf>
  </cellXfs>
</styleSheet>`;

  const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="${xmlEscape(safeSheet1Name)}" sheetId="1" r:id="rId1"/>
    <sheet name="Field_Instructions" sheetId="2" r:id="rId2"/>
  </sheets>
</workbook>`;

  const workbookRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
  <Relationship Id="rId4" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/>
</Relationships>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-package.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  <Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/>
</Types>`;

  return buildZipBuffer([
    { name: '[Content_Types].xml', content: contentTypesXml },
    { name: '_rels/.rels', content: rootRelsXml },
    { name: 'xl/workbook.xml', content: workbookXml },
    { name: 'xl/_rels/workbook.xml.rels', content: workbookRelsXml },
    { name: 'xl/styles.xml', content: stylesXml },
    { name: 'xl/sharedStrings.xml', content: sharedStringsXml },
    { name: 'xl/worksheets/sheet1.xml', content: sheet1Xml },
    { name: 'xl/worksheets/sheet2.xml', content: sheet2Xml },
  ]);
}

function csvEscapeCell(val) {
  const s = String(val ?? '');
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

/**
 * Generate a UTF-8 BOM CSV Buffer (blank header-only or sample rows)
 */
function buildCsvBuffer({ columns = [], sampleRows = [], mode = 'blank' }) {
  const headerLine = columns.map((c) => csvEscapeCell(c.key)).join(',');
  const lines = [headerLine];
  if (mode === 'sample' && Array.isArray(sampleRows)) {
    for (const row of sampleRows) {
      lines.push(columns.map((c) => csvEscapeCell(row[c.key] ?? '')).join(','));
    }
  }
  return Buffer.from('\uFEFF' + lines.join('\r\n') + '\r\n', 'utf8');
}

module.exports = {
  parseSpreadsheetUpload,
  buildWorkbookBuffer,
  buildCsvBuffer,
  excelSerialToDate,
  matrixToRowObjects,
};
