/**
 * As contas do painel e do fechamento do financeiro (F594/F595 do Aeris), sem
 * React e sem `@/`, para o teste rodar no Node.
 *
 * Dinheiro chega como texto decimal; as somas daqui são em centavos inteiros.
 */

export type CostCenterKind = 'revenue' | 'cost' | 'debt' | 'profit'

export const KIND_LABEL: Record<CostCenterKind, string> = {
  revenue: 'Receita',
  cost: 'Custo da operação',
  debt: 'Empréstimo (fora da operação)',
  profit: 'Lucro dos sócios (fora da operação)',
}

/** A ordem dos grupos na escolha: o que a conta costuma ser vem primeiro. */
export const kindOrder = (direction: 'receivable' | 'payable'): CostCenterKind[] =>
  direction === 'receivable' ? ['revenue', 'cost', 'debt', 'profit'] : ['cost', 'debt', 'profit', 'revenue']

export const toCents = (value: string | null | undefined): number =>
  value === null || value === undefined || value === '' ? 0 : Math.round(Number(value) * 100)

export const fromCents = (cents: number): string => (cents / 100).toFixed(2)

/** `part` como % de `whole`, com uma casa; nulo quando `whole` é zero. */
export const percentOf = (part: string, whole: string): number | null => {
  const total = toCents(whole)
  if (total === 0) return null
  return Math.round((toCents(part) / total) * 1000) / 10
}

/** Quanto custa cada peça: `amount ÷ pieces`; nulo sem peças. */
export const perPiece = (amount: string, pieces: number | null): string | null =>
  pieces === null || pieces <= 0 ? null : fromCents(Math.round(toCents(amount) / pieces))

// ---------------------------------------------------------------------------
// Meses
// ---------------------------------------------------------------------------

const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
const SHORT = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']

/** `2026-11` → `Novembro de 2026`. */
export const monthLabel = (month: string): string => {
  const name = MONTHS[Number(month.slice(5, 7)) - 1] ?? month
  return `${name.charAt(0).toUpperCase()}${name.slice(1)} de ${month.slice(0, 4)}`
}

/** `2026-11` → `nov/26`. */
export const monthShort = (month: string): string => `${SHORT[Number(month.slice(5, 7)) - 1] ?? '?'}/${month.slice(2, 4)}`

/** O mês `delta` meses depois (negativo: antes). */
export const shiftMonth = (month: string, delta: number): string => {
  const index = Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1 + delta
  return `${String(Math.floor(index / 12))}-${String((index % 12) + 1).padStart(2, '0')}`
}

// ---------------------------------------------------------------------------
// O painel
// ---------------------------------------------------------------------------

/** O dia `AAAA-MM-DD` de um instante, em São Paulo. */
export const dayInSaoPaulo = (instant: string): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date(instant))

/** Vencida (antes de hoje), vence hoje, ou mais para frente. */
export const dueState = (dueAt: string, today: string): 'overdue' | 'today' | 'later' => {
  const due = dayInSaoPaulo(dueAt)
  return due < today ? 'overdue' : due === today ? 'today' : 'later'
}

export type Bucket = { amount: string; count: number }
export type Period = 'overdue' | 'today' | 'week' | 'month'

/** Um pedido na fábrica com o que falta receber e o dia de sair. */
export type FactoryOrder = { dispatchDate: string | null; outstanding: string }

/**
 * O que os pedidos na fábrica ainda vão pagar no período: o resto é pago quando
 * o pedido sai, então conta pelo dia de despacho — de hoje até o fim do
 * período. O pedido atrasado (despacho antes de hoje) não entra: não é conta
 * vencida, é produção atrasada, e já aparece no Quadro.
 */
export const ordersLeaving = (
  orders: readonly FactoryOrder[],
  period: Exclude<Period, 'overdue'>,
  bounds: { today: string; weekEnd: string; monthEnd: string }
): Bucket => {
  const end = period === 'today' ? bounds.today : period === 'week' ? bounds.weekEnd : bounds.monthEnd
  const inside = orders.filter(
    (order) => order.dispatchDate !== null && order.dispatchDate >= bounds.today && order.dispatchDate <= end
  )
  return {
    amount: fromCents(inside.reduce((sum, order) => sum + toCents(order.outstanding), 0)),
    count: inside.length,
  }
}

/** O começo do dia e o fim do último dia, em São Paulo (para o filtro da lista). */
export const dayRange = (from: string, to: string): { from: string; to: string } => ({
  from: `${from}T00:00:00-03:00`,
  to: `${to}T23:59:59.999-03:00`,
})

// ---------------------------------------------------------------------------
// O fechamento
// ---------------------------------------------------------------------------

export type ClosingLineLike = { key: string; name: string; kind: CostCenterKind | null; amount: string }

/** Separa o que saiu: custos da operação, empréstimo e lucro. */
export const splitOutflow = <T extends ClosingLineLike>(lines: readonly T[]) => ({
  operating: lines.filter((line) => line.kind !== 'debt' && line.kind !== 'profit'),
  debt: lines.filter((line) => line.kind === 'debt'),
  profit: lines.filter((line) => line.kind === 'profit'),
})

/** As peças entregues do mês: as da planilha, quando o mês veio dela; senão, as do sistema. */
export const piecesOf = (
  month: { month: string; deliveredPieces: number | null },
  production: readonly { month: string; pieces: number }[]
): number | null => month.deliveredPieces ?? production.find((item) => item.month === month.month)?.pieces ?? null
