import XLSX from 'xlsx-js-style'

export const EXCEL_BORDER_THIN = {
  top: { style: 'thin', color: { rgb: 'CBD5E1' } },
  bottom: { style: 'thin', color: { rgb: 'CBD5E1' } },
  left: { style: 'thin', color: { rgb: 'CBD5E1' } },
  right: { style: 'thin', color: { rgb: 'CBD5E1' } }
}

export const EXCEL_STYLES = {
  banner: (bgRgb = '0369A1') => ({
    font: { name: 'Calibri', sz: 14, bold: true, color: { rgb: 'FFFFFF' } },
    fill: { fgColor: { rgb: bgRgb } },
    alignment: { horizontal: 'center', vertical: 'center', wrapText: true }
  }),
  subBanner: (bgRgb = 'E0F2FE', textRgb = '0369A1') => ({
    font: { name: 'Calibri', sz: 10, italic: true, bold: true, color: { rgb: textRgb } },
    fill: { fgColor: { rgb: bgRgb } },
    alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
    border: EXCEL_BORDER_THIN
  }),
  sectionTitle: (bgRgb = '0F172A') => ({
    font: { name: 'Calibri', sz: 11, bold: true, color: { rgb: 'FFFFFF' } },
    fill: { fgColor: { rgb: bgRgb } },
    alignment: { horizontal: 'left', vertical: 'center' },
    border: EXCEL_BORDER_THIN
  }),
  tableHeader: (bgRgb = '0369A1') => ({
    font: { name: 'Calibri', sz: 10.5, bold: true, color: { rgb: 'FFFFFF' } },
    fill: { fgColor: { rgb: bgRgb } },
    alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
    border: EXCEL_BORDER_THIN
  }),
  metaLabel: {
    font: { name: 'Calibri', sz: 10, bold: true, color: { rgb: '1E293B' } },
    fill: { fgColor: { rgb: 'F1F5F9' } },
    alignment: { horizontal: 'left', vertical: 'center' },
    border: EXCEL_BORDER_THIN
  },
  metaValue: {
    font: { name: 'Calibri', sz: 10, color: { rgb: '0F172A' } },
    fill: { fgColor: { rgb: 'FFFFFF' } },
    alignment: { horizontal: 'left', vertical: 'center' },
    border: EXCEL_BORDER_THIN
  },
  cell: ({ zebra = false, align = 'left', bold = false, bgRgb = null, textRgb = '0F172A', wrap = true } = {}) => ({
    font: { name: 'Calibri', sz: 10, bold, color: { rgb: textRgb } },
    fill: { fgColor: { rgb: bgRgb || (zebra ? 'F8FAFC' : 'FFFFFF') } },
    alignment: { horizontal: align, vertical: 'center', wrapText: wrap },
    border: EXCEL_BORDER_THIN
  }),
  badge: (bgRgb, textRgb, align = 'center') => ({
    font: { name: 'Calibri', sz: 10, bold: true, color: { rgb: textRgb } },
    fill: { fgColor: { rgb: bgRgb } },
    alignment: { horizontal: align, vertical: 'center', wrapText: true },
    border: EXCEL_BORDER_THIN
  }),
  totalRow: (align = 'left') => ({
    font: { name: 'Calibri', sz: 10.5, bold: true, color: { rgb: '0F172A' } },
    fill: { fgColor: { rgb: 'E2E8F0' } },
    alignment: { horizontal: align, vertical: 'center' },
    border: EXCEL_BORDER_THIN
  })
}

/**
 * Terapkan style ke rentang sel (baris & kolom 0-indexed)
 */
export function styleCell(ws, rowIdx, colIdx, style) {
  const addr = XLSX.utils.encode_cell({ r: rowIdx, c: colIdx })
  if (!ws[addr]) ws[addr] = { t: 's', v: '' }
  ws[addr].s = style
}

export function styleRange(ws, startRow, startCol, endRow, endCol, styleOrFn) {
  for (let r = startRow; r <= endRow; r++) {
    for (let c = startCol; c <= endCol; c++) {
      const style = typeof styleOrFn === 'function' ? styleOrFn(r, c) : styleOrFn
      styleCell(ws, r, c, style)
    }
  }
}

/**
 * Buat diagram batang horizontal di dalam sel Excel (kompatibel di Excel, Google Sheets, WPS)
 */
export function makeInCellBar(value, total, barWidth = 14) {
  const val = Number(value) || 0
  const sum = Number(total) || 0
  if (sum <= 0 || val <= 0) {
    return `${'░'.repeat(barWidth)} 0%`
  }
  const ratio = Math.min(1, Math.max(0, val / sum))
  const filled = Math.max(1, Math.round(ratio * barWidth))
  const empty = Math.max(0, barWidth - filled)
  const pct = ((val / sum) * 100).toFixed(1)
  return `${'█'.repeat(filled)}${'░'.repeat(empty)} ${pct}%`
}

export { XLSX }
