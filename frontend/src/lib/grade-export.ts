import type {
  GradeEntryType,
  PersonalizationType,
} from '@/contracts/aeris/uniforms.ts'

import { colorLabel } from '@/lib/grade-color'
import { SIZES, UNNAMED_PERSON, type Order, type Size } from '@/lib/uniforms'
import { XLSX_TYPE, saveFile, xlsxBytes, type XlsxSheet } from '@/lib/xlsx'

/**
 * A grade e os nomes do pedido em Excel, para o designer ir marcando o que já
 * fez (o sócio, 18/11: "ele queria pegar o pedido e passar para Excel"). A
 * coluna FEITO vem vazia para ele marcar. É o que está gravado na ficha.
 */

const gradeSheet = (grade: readonly GradeEntryType[]): XlsxSheet => {
  const rows = new Map<
    string,
    { block: string; piece: string; q: Partial<Record<Size, number>> }
  >()
  for (const entry of [...grade].sort((a, b) => a.position - b.position)) {
    const key = `${entry.block}\u0000${String(entry.position)}`
    const row = rows.get(key) ?? {
      block: entry.block,
      piece: entry.piece,
      q: {},
    }
    row.q[entry.size] = (row.q[entry.size] ?? 0) + entry.quantity
    rows.set(key, row)
  }
  const sizes = SIZES.filter((size) =>
    grade.some((entry) => entry.size === size)
  )
  return {
    name: 'Grade',
    header: ['FEITO', 'COR', 'PEÇA', ...sizes, 'TOTAL'],
    rows: [...rows.values()].map((row) => [
      '',
      // A grade sem cor guarda "—" no modelo: no Excel, a célula vazia.
      colorLabel(row.block),
      row.piece,
      ...sizes.map((size) => row.q[size] ?? null),
      sizes.reduce((sum, size) => sum + (row.q[size] ?? 0), 0),
    ]),
    widths: [8, 18, 24, ...sizes.map(() => 6), 8],
  }
}

const namesSheet = (rows: readonly PersonalizationType[]): XlsxSheet => ({
  name: 'Nomes',
  header: ['FEITO', 'NOME', 'NÚMERO', 'PEÇA', 'COR', 'TAMANHO', 'QTD'],
  rows: rows.map((row) => [
    '',
    row.name === UNNAMED_PERSON ? '' : row.name,
    // Texto: "07" não é 7.
    row.number,
    row.piece,
    row.color,
    row.size,
    row.quantity,
  ]),
  widths: [8, 30, 9, 24, 16, 10, 6],
})

const fileName = (order: Pick<Order, 'number' | 'customerName'>) =>
  `${[
    order.number === null ? 'Rascunho' : `Pedido ${String(order.number)}`,
    order.customerName,
  ]
    .join(' - ')
    .replace(/[\\/:*?"<>|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 90)}.xlsx`

export const downloadGradeXlsx = (
  order: Pick<Order, 'number' | 'customerName'>,
  grade: readonly GradeEntryType[],
  personalization: readonly PersonalizationType[]
): void => {
  const sheets = [
    ...(personalization.length > 0 ? [namesSheet(personalization)] : []),
    ...(grade.length > 0 || personalization.length === 0
      ? [gradeSheet(grade)]
      : []),
  ]
  saveFile(fileName(order), XLSX_TYPE, xlsxBytes(sheets))
}
