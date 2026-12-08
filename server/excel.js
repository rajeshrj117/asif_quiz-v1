import ExcelJS from 'exceljs'; // used for writing workbooks only
import readXlsxFile from 'read-excel-file/node';

const strip = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
export const normHeader = (s) => strip(s).trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');

export function cellText(v) {
  if (v == null) return '';
  if (typeof v === 'object') {
    if (v instanceof Date) return v.toISOString();
    if (Array.isArray(v.richText)) return v.richText.map((r) => r.text).join('').trim();
    if ('result' in v) return cellText(v.result);
    if ('text' in v) return cellText(v.text);
    return '';
  }
  return String(v).trim();
}

export async function readSheet(buffer) {
  // .xlsx files are ZIP archives and start with "PK"
  if (buffer.length < 4 || buffer[0] !== 0x50 || buffer[1] !== 0x4b) {
    throw new Error('Please upload a valid .xlsx file (open the sheet in Excel and use Save As .xlsx).');
  }
  let sheets;
  try {
    sheets = await readXlsxFile(buffer);
  } catch {
    throw new Error('This file could not be read. Re-save it as a standard .xlsx workbook and try again.');
  }
  const data = sheets?.[0]?.data;
  if (!data?.length) throw new Error('The workbook has no data.');
  const headers = data[0].map((h) => normHeader(cellText(h)));
  const rows = [];
  data.slice(1).forEach((cells, i) => {
    const obj = { __row: i + 2 };
    headers.forEach((h, col) => { if (h) obj[h] = cellText(cells[col]); });
    if (Object.values(obj).some((v) => v !== '' && typeof v === 'string')) rows.push(obj);
  });
  return rows;
}

export async function workbookBuffer(sheets) {
  const wb = new ExcelJS.Workbook();
  for (const { name, columns, rows } of sheets) {
    const ws = wb.addWorksheet(name);
    ws.columns = columns.map((c) => ({ header: c, key: c, width: Math.max(14, c.length + 4) }));
    ws.getRow(1).font = { bold: true };
    rows.forEach((r) => ws.addRow(r));
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}
