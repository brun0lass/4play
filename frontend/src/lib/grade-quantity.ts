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
 *
 * A peça sem produto (F603 do Aeris). O sócio, 30/11: "marcamos 17 no
 * pedido, colocamos 17 na grade e está falando que tem só 16". No #177 um dos
 * nomes estava na "CAMISA INFANTIL MASC", peça que a loja cadastrou sem ligar
 * a produto nenhum, e a conta deixava ela de fora. A peça que nenhum produto
 * reconhece entra no item quando o pedido tem um item só, de peça avulsa; com
 * mais itens, a falta que ela cobre não vira aviso. A tela diz qual é.
 */
import { productOf } from './grade-coverage.ts'

type Line = { readonly description: string; readonly quantity: string; readonly freight?: boolean }
type Piece = {
  readonly id: string
  readonly name: string
  readonly parts: readonly { readonly label: string; readonly sizeChartIds: readonly string[] }[]
}
type Chart = { readonly id: string; readonly name: string; readonly productIds: readonly string[] }
export type Counted = { readonly piece: string; readonly quantity: number }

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

export type GradeCheck = {
  readonly gaps: QuantityGap[]
  /** As peças da grade que nenhum produto da loja reconhece. */
  readonly unclaimed: readonly Counted[]
  /** O item em que elas entraram, quando o pedido tem um só; nulo, não se sabe. */
  readonly unclaimedTo: string | null
}

export const quantityGaps = (input: Parameters<typeof gradeCheck>[0]): QuantityGap[] => gradeCheck(input).gaps

export const gradeCheck = (input: {
  readonly lines: readonly Line[]
  readonly pieces: readonly Piece[]
  readonly charts: readonly Chart[]
  readonly counted: readonly Counted[]
}): GradeCheck => {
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
  const shown = new Map<string, string>()
  for (const entry of input.counted) {
    if (entry.quantity <= 0 || entry.piece.trim() === '') continue
    const k = key(entry.piece)
    count.set(k, (count.get(k) ?? 0) + entry.quantity)
    if (!shown.has(k)) shown.set(k, entry.piece.trim())
  }

  // O que algum produto da loja reconhece; o resto é a peça sem produto.
  const known = new Set(
    input.pieces.flatMap((piece) => [key(piece.name), ...groupsOf(piece).flatMap((group) => [...group.keys])])
  )
  const unclaimed = [...count]
    .filter(([k]) => !known.has(k))
    .map(([k, quantity]) => ({ piece: shown.get(k) ?? k, quantity }))
  const loose = unclaimed.reduce((sum, entry) => sum + entry.quantity, 0)
  // Um item só, de peça avulsa: a peça sem produto só pode ser dele.
  const [onlyEntries] = [...linesOf.values()]
  const only = linesOf.size === 1 && onlyEntries?.length === 1 ? onlyEntries[0] : undefined
  const takes = only !== undefined && only.piece.parts.length <= 1 ? only : undefined

  const gaps: QuantityGap[] = []
  for (const [id, entries] of linesOf) {
    const [entry] = entries
    if (entry === undefined || entries.length > 1) continue
    const groups = groupsOf(entry.piece)
    if (groups.some((group) => [...group.keys].some((k) => (owners.get(k)?.size ?? 0) > 1))) continue
    const extra = takes === undefined ? 0 : loose
    const parts = groups.map((group) => ({
      label: group.label,
      count: [...group.keys].reduce((sum, k) => sum + (count.get(k) ?? 0), 0) + extra,
    }))
    if (parts.every((part) => part.count === 0)) continue
    const first = parts[0]
    const grade = first !== undefined && parts.every((part) => part.count === first.count) ? first.count : null
    const ordered = Number(entry.line.quantity)
    if (grade === ordered) continue
    // Com mais de um item, a peça sem produto pode ser a que falta aqui: na dúvida, nada.
    if (takes === undefined && loose > 0) {
      const missing = parts.reduce((sum, part) => sum + Math.max(0, ordered - part.count), 0)
      if (parts.every((part) => part.count <= ordered) && missing <= loose) continue
    }
    gaps.push({
      productId: id,
      name: entry.piece.name,
      description: entry.line.description,
      ordered,
      grade,
      parts: entry.piece.parts.length > 1 ? parts : [],
    })
  }
  return { gaps, unclaimed, unclaimedTo: takes === undefined ? null : takes.piece.name }
}
