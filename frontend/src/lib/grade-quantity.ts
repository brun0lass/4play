/**
 * A quantidade de cada item do pedido pela grade — a mesma conta do Aeris
 * (`gradeQuantityGaps`, F464), aqui para a tela mostrar sem perguntar.
 *
 * O sócio, 18/11: o #146 foi para 120 conjuntos na grade (240 peças) e o item
 * continuou em 140, com o total de 140. A grade conta peças pela tabela de
 * medidas; o conjunto conta por parte e só dá um número quando as partes
 * batem (120 camisas e 120 shorts são 120 conjuntos). Na dúvida — a peça que
 * dois itens cobrem, o produto em duas linhas, a grade vazia — não diz nada.
 * Quem confere e grava é o Aeris.
 */
import { productOf } from './grade-coverage.ts'

type Line = { readonly description: string; readonly quantity: string; readonly freight?: boolean }
type Piece = {
  readonly id: string
  readonly name: string
  readonly parts: readonly { readonly label: string; readonly sizeChartIds: readonly string[] }[]
}
type Chart = { readonly id: string; readonly name: string; readonly productIds: readonly string[] }
type Counted = { readonly piece: string; readonly quantity: number }

export type QuantityGap = {
  readonly productId: string
  readonly name: string
  /** A descrição da linha do pedido, como aparece nos itens. */
  readonly description: string
  readonly ordered: number
  /** O que a grade dá; nulo quando as partes do conjunto não batem. */
  readonly grade: number | null
  readonly parts: readonly { readonly label: string; readonly count: number }[]
}

const key = (name: string): string =>
  name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLocaleLowerCase('pt-BR')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 40)

export const quantityGaps = (input: {
  readonly lines: readonly Line[]
  readonly pieces: readonly Piece[]
  readonly charts: readonly Chart[]
  readonly counted: readonly Counted[]
}): QuantityGap[] => {
  const chartName = new Map(input.charts.map((chart) => [chart.id, chart.name]))
  const groupsOf = (piece: Piece) =>
    piece.parts.length > 1
      ? piece.parts.map((part) => ({
          label: part.label,
          keys: new Set(part.sizeChartIds.flatMap((id) => (chartName.has(id) ? [key(chartName.get(id) ?? '')] : []))),
        }))
      : [
          {
            label: piece.name,
            keys: new Set(
              [piece.name, ...input.charts.filter((chart) => chart.productIds.includes(piece.id)).map((chart) => chart.name)].map(key)
            ),
          },
        ]

  const linesOf = new Map<string, { piece: Piece; line: Line }[]>()
  for (const line of input.lines) {
    if (line.freight) continue
    const product = productOf(line.description, input.pieces)
    if (product === null) continue
    const piece = input.pieces.find((entry) => entry.id === product.id)
    if (piece === undefined) continue
    linesOf.set(piece.id, [...(linesOf.get(piece.id) ?? []), { piece, line }])
  }

  const owners = new Map<string, Set<string>>()
  for (const [id, entries] of linesOf) {
    const piece = entries[0]?.piece
    if (piece === undefined) continue
    for (const group of groupsOf(piece)) {
      for (const k of group.keys) owners.set(k, new Set([...(owners.get(k) ?? []), id]))
    }
  }

  const count = new Map<string, number>()
  for (const entry of input.counted) {
    if (entry.quantity <= 0 || entry.piece.trim() === '') continue
    const k = key(entry.piece)
    count.set(k, (count.get(k) ?? 0) + entry.quantity)
  }

  const gaps: QuantityGap[] = []
  for (const [id, entries] of linesOf) {
    const [only] = entries
    if (only === undefined || entries.length > 1) continue
    const groups = groupsOf(only.piece)
    if (groups.some((group) => [...group.keys].some((k) => (owners.get(k)?.size ?? 0) > 1))) continue
    const parts = groups.map((group) => ({
      label: group.label,
      count: [...group.keys].reduce((sum, k) => sum + (count.get(k) ?? 0), 0),
    }))
    if (parts.every((part) => part.count === 0)) continue
    const first = parts[0]
    const grade = first !== undefined && parts.every((part) => part.count === first.count) ? first.count : null
    const ordered = Number(only.line.quantity)
    if (grade === ordered) continue
    gaps.push({
      productId: id,
      name: only.piece.name,
      description: only.line.description,
      ordered,
      grade,
      parts: only.piece.parts.length > 1 ? parts : [],
    })
  }
  return gaps
}
