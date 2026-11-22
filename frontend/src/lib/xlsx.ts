/**
 * Uma planilha `.xlsx` escrita sem biblioteca — trazida do `xlsx-writer` do
 * Aeris (F131), com mais de uma aba e a largura das colunas.
 *
 * O `.xlsx` é um zip de meia dúzia de XMLs. O zip vai **sem compressão**
 * (método 0, "store"): o Excel, o LibreOffice e o Google Planilhas abrem, e
 * não há algoritmo de compressão para escrever nem para errar.
 *
 * Referência do formato: ECMA-376 (Office Open XML), partes 1 e 2.
 */

// ---------------------------------------------------------------------------
// zip
// ---------------------------------------------------------------------------

const CRC_TABLE = ((): Uint32Array => {
  const table = new Uint32Array(256)
  for (let n = 0; n < 256; n += 1) {
    let c = n
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) === 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    }
    table[n] = c >>> 0
  }
  return table
})()

const crc32 = (bytes: Uint8Array): number => {
  let crc = 0xffffffff
  for (const byte of bytes) {
    crc = (CRC_TABLE[(crc ^ byte) & 0xff] ?? 0) ^ (crc >>> 8)
  }
  return (crc ^ 0xffffffff) >>> 0
}

type ZipFile = { readonly name: string; readonly data: Uint8Array }

/** 1º de janeiro de 1980, 00:00 — a data mínima do formato DOS. */
const DOS_DATE = 0x21
const DOS_TIME = 0
/** Bit 11: nomes em UTF-8. */
const UTF8_FLAG = 0x0800

const zipStore = (files: readonly ZipFile[]): Uint8Array<ArrayBuffer> => {
  const encoder = new TextEncoder()
  const entries = files.map((file) => ({
    name: encoder.encode(file.name),
    data: file.data,
    crc: crc32(file.data),
  }))
  const localSize = entries.reduce(
    (sum, entry) => sum + 30 + entry.name.length + entry.data.length,
    0
  )
  const centralSize = entries.reduce(
    (sum, entry) => sum + 46 + entry.name.length,
    0
  )
  const out = new Uint8Array(localSize + centralSize + 22)
  const view = new DataView(out.buffer)
  let at = 0

  const u16 = (value: number): void => {
    view.setUint16(at, value, true)
    at += 2
  }
  const u32 = (value: number): void => {
    view.setUint32(at, value, true)
    at += 4
  }
  const bytes = (value: Uint8Array): void => {
    out.set(value, at)
    at += value.length
  }

  const offsets: number[] = []
  for (const entry of entries) {
    offsets.push(at)
    u32(0x04034b50)
    u16(20)
    u16(UTF8_FLAG)
    u16(0)
    u16(DOS_TIME)
    u16(DOS_DATE)
    u32(entry.crc)
    u32(entry.data.length)
    u32(entry.data.length)
    u16(entry.name.length)
    u16(0)
    bytes(entry.name)
    bytes(entry.data)
  }

  const centralStart = at
  entries.forEach((entry, index) => {
    u32(0x02014b50)
    u16(20)
    u16(20)
    u16(UTF8_FLAG)
    u16(0)
    u16(DOS_TIME)
    u16(DOS_DATE)
    u32(entry.crc)
    u32(entry.data.length)
    u32(entry.data.length)
    u16(entry.name.length)
    u16(0)
    u16(0)
    u16(0)
    u16(0)
    u32(0)
    u32(offsets[index] ?? 0)
    bytes(entry.name)
  })

  // Medido ANTES de escrever o registro de fim: depois, `at` já andou os
  // bytes dele e o tamanho sairia 12 a mais — o Excel recusa o arquivo.
  const centralLength = at - centralStart

  u32(0x06054b50)
  u16(0)
  u16(0)
  u16(entries.length)
  u16(entries.length)
  u32(centralLength)
  u32(centralStart)
  u16(0)

  return out
}

// ---------------------------------------------------------------------------
// planilha
// ---------------------------------------------------------------------------

/** Texto, número (vai como número, para somar no Excel) ou célula vazia. */
export type XlsxValue = string | number | null

export type XlsxSheet = {
  readonly name: string
  readonly header: readonly string[]
  readonly rows: readonly (readonly XlsxValue[])[]
  /** A largura de cada coluna, em caracteres. Sem ela, a do Excel. */
  readonly widths?: readonly number[]
}

/**
 * O que o XML 1.0 não aceita: controles de U+0000 a U+001F (menos tabulação,
 * quebra de linha e retorno) e U+FFFE/U+FFFF. Montado por código, e não com
 * escapes num literal, para nenhuma ferramenta trocá-los por caracteres
 * invisíveis no arquivo.
 */
const INVALID_XML = new RegExp(
  `[${String.fromCharCode(0)}-${String.fromCharCode(8)}${String.fromCharCode(11, 12)}${String.fromCharCode(14)}-${String.fromCharCode(31)}${String.fromCharCode(0xfffe, 0xffff)}]`,
  'g'
)

const xmlText = (value: string): string =>
  value
    .replace(INVALID_XML, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')

/** 0 → `A`, 25 → `Z`, 26 → `AA`. */
const columnName = (index: number): string => {
  let name = ''
  let rest = index + 1
  while (rest > 0) {
    const letter = (rest - 1) % 26
    name = String.fromCharCode(65 + letter) + name
    rest = Math.floor((rest - 1) / 26)
  }
  return name
}

/** Estilo 0 é o normal; 1 é o cabeçalho em negrito. */
const cellXml = (value: XlsxValue, reference: string, style: number): string => {
  const styleAttribute = style === 0 ? '' : ` s="${String(style)}"`
  if (value === null || value === '') return ''
  if (typeof value === 'number' && Number.isFinite(value)) {
    return `<c r="${reference}"${styleAttribute}><v>${String(value)}</v></c>`
  }
  return `<c r="${reference}"${styleAttribute} t="inlineStr"><is><t xml:space="preserve">${xmlText(String(value))}</t></is></c>`
}

/** Até 31 caracteres, sem `[]:*?/\` — as regras do Excel para nome de aba. */
const sheetTitle = (name: string): string => {
  const cleaned = name.replace(/[[\]:*?/\\]/g, ' ').trim()
  return (cleaned === '' ? 'Planilha' : cleaned).slice(0, 31)
}

const contentTypes = (count: number): string =>
  `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${Array.from(
    { length: count },
    (_, index) =>
      `<Override PartName="/xl/worksheets/sheet${String(index + 1)}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
  ).join(
    ''
  )}<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`

const ROOT_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`

const workbookRels = (count: number): string =>
  `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${Array.from(
    { length: count },
    (_, index) =>
      `<Relationship Id="rId${String(index + 1)}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${String(index + 1)}.xml"/>`
  ).join(
    ''
  )}<Relationship Id="rId${String(count + 1)}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`

const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`

const workbook = (names: readonly string[]): string =>
  `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${names
    .map(
      (name, index) =>
        `<sheet name="${xmlText(name)}" sheetId="${String(index + 1)}" r:id="rId${String(index + 1)}"/>`
    )
    .join('')}</sheets></workbook>`

const worksheet = (sheet: XlsxSheet): string => {
  const lines: string[] = [
    `<row r="1">${sheet.header
      .map((label, index) => cellXml(label, `${columnName(index)}1`, 1))
      .join('')}</row>`,
  ]
  sheet.rows.forEach((row, rowIndex) => {
    const number = String(rowIndex + 2)
    lines.push(
      `<row r="${number}">${row
        .map((value, index) =>
          cellXml(value, `${columnName(index)}${number}`, 0)
        )
        .join('')}</row>`
    )
  })
  const cols =
    sheet.widths && sheet.widths.length > 0
      ? `<cols>${sheet.widths
          .map(
            (width, index) =>
              `<col min="${String(index + 1)}" max="${String(index + 1)}" width="${String(width)}" customWidth="1"/>`
          )
          .join('')}</cols>`
      : ''
  // O cabeçalho fica parado ao rolar.
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>${cols}<sheetData>${lines.join('')}</sheetData></worksheet>`
}

export const xlsxBytes = (
  sheets: readonly XlsxSheet[]
): Uint8Array<ArrayBuffer> => {
  const encoder = new TextEncoder()
  // Duas abas com o mesmo nome o Excel não abre.
  const names: string[] = []
  for (const sheet of sheets) {
    const base = sheetTitle(sheet.name)
    let name = base
    for (let n = 2; names.includes(name); n += 1)
      name = `${base.slice(0, 28)} ${String(n)}`
    names.push(name)
  }
  return zipStore([
    {
      name: '[Content_Types].xml',
      data: encoder.encode(contentTypes(sheets.length)),
    },
    { name: '_rels/.rels', data: encoder.encode(ROOT_RELS) },
    { name: 'xl/workbook.xml', data: encoder.encode(workbook(names)) },
    {
      name: 'xl/_rels/workbook.xml.rels',
      data: encoder.encode(workbookRels(sheets.length)),
    },
    { name: 'xl/styles.xml', data: encoder.encode(STYLES) },
    ...sheets.map((sheet, index) => ({
      name: `xl/worksheets/sheet${String(index + 1)}.xml`,
      data: encoder.encode(worksheet(sheet)),
    })),
  ])
}

/** Entrega o arquivo para a pessoa salvar (vai para a pasta Downloads). */
export const saveFile = (
  name: string,
  type: string,
  content: Uint8Array<ArrayBuffer>
): void => {
  const url = URL.createObjectURL(new Blob([content], { type }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.style.display = 'none'
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

export const XLSX_TYPE =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
