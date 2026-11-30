import { useQuery } from '@tanstack/react-query'
import { clsx } from 'clsx'
import { AlertTriangle, CalendarClock, CalendarDays, CalendarRange } from 'lucide-react'

import { fetchAgenda, type Agenda, type OpenOrders } from '@/api/finance'
import { ErrorBox } from '@/components/ui'
import { day, money } from '@/lib/format'
import { errorMessage } from '@/lib/http'
import { fromCents, ordersLeaving, toCents, type Bucket, type Period } from '@/lib/finance-closing'

const contas = (n: number) => (n === 1 ? '1 conta' : `${String(n)} contas`)
const pedidos = (n: number) => (n === 1 ? '1 pedido' : `${String(n)} pedidos`)

/**
 * O painel do financeiro (sócio, 24/11): "contas do dia a pagar a vencer,
 * contas a receber [...] da semana [...] do mês", com o saldo de cada uma, e
 * "as contas que vencerem no dia [...] em vermelho".
 *
 * Vencido = antes de hoje e não pago. Hoje, até domingo e até o fim do mês
 * contam de hoje em diante. A receber soma os títulos e, para quem vê a
 * produção, o que os pedidos ainda vão pagar ao sair da fábrica no período
 * (pelo dia de despacho). Clicar num quadro filtra a lista embaixo.
 */
export const AgendaPanel = ({
  orders,
  active,
  onPick,
}: {
  /** `null`: quem não vê a produção — só os títulos. */
  orders: OpenOrders | undefined | null
  active: { period: Period; direction: 'receivable' | 'payable' } | null
  onPick: (period: Period, direction: 'receivable' | 'payable', agenda: Agenda) => void
}) => {
  const agenda = useQuery({
    queryKey: ['finance', 'agenda'],
    queryFn: ({ signal }) => fetchAgenda(signal),
    refetchInterval: 5 * 60_000,
  })

  if (agenda.isError) return <ErrorBox message={errorMessage(agenda.error)} onRetry={() => void agenda.refetch()} />
  const data = agenda.data

  const columns: { period: Period; title: string; hint: string; icon: React.ReactNode }[] = [
    { period: 'overdue', title: 'Vencido', hint: 'antes de hoje, não pago', icon: <AlertTriangle className="h-4 w-4" /> },
    { period: 'today', title: 'Hoje', hint: data ? day(data.today) : '', icon: <CalendarClock className="h-4 w-4" /> },
    {
      period: 'week',
      title: 'Esta semana',
      hint: data ? (data.weekEnd === data.today ? 'hoje é domingo' : `de hoje a domingo ${day(data.weekEnd)}`) : '',
      icon: <CalendarDays className="h-4 w-4" />,
    },
    {
      period: 'month',
      title: 'Este mês',
      hint: data ? `de hoje a ${day(data.monthEnd)}` : '',
      icon: <CalendarRange className="h-4 w-4" />,
    },
  ]

  return (
    <section className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="O que vence">
      {columns.map((column) => {
        const titles: { receivable: Bucket; payable: Bucket } | null = data
          ? { receivable: data.receivable[column.period], payable: data.payable[column.period] }
          : null
        const leaving =
          data && orders && column.period !== 'overdue' ? ordersLeaving(orders.orders, column.period, data) : null
        const receive = titles ? toCents(titles.receivable.amount) + toCents(leaving?.amount) : 0
        const pay = titles ? toCents(titles.payable.amount) : 0
        const balance = receive - pay
        // Em vermelho: o vencido, e o que vence hoje a pagar.
        const alarm =
          titles !== null &&
          ((column.period === 'overdue' && titles.receivable.count + titles.payable.count > 0) ||
            (column.period === 'today' && titles.payable.count > 0))
        const isActive = (direction: 'receivable' | 'payable') =>
          active?.period === column.period && active.direction === direction
        return (
          <div
            key={column.period}
            className={clsx(
              'rounded-3xl border p-4',
              alarm ? 'border-red-300 bg-red-50' : 'border-line bg-white'
            )}
          >
            <div className={clsx('flex items-center gap-2', alarm && 'text-red-700')}>
              {column.icon}
              <h2 className="text-sm font-extrabold tracking-wider uppercase">{column.title}</h2>
              <span className={clsx('ml-auto text-[11px] font-bold', alarm ? 'text-red-700/80' : 'text-muted')}>{column.hint}</span>
            </div>
            {titles === null || data === undefined ? (
              <p className="mt-3 text-sm text-muted">…</p>
            ) : (
              <div className="mt-3 space-y-1.5">
                <button
                  type="button"
                  onClick={() => onPick(column.period, 'receivable', data)}
                  className={clsx(
                    'flex w-full items-baseline justify-between gap-2 rounded-xl px-2 py-1 text-left transition hover:bg-black/5',
                    isActive('receivable') && 'bg-lime/40 ring-1 ring-ink/20'
                  )}
                >
                  <span className="text-xs font-bold text-muted">
                    A receber
                    <span className="block text-[10px] font-semibold">
                      {contas(titles.receivable.count)}
                      {leaving && leaving.count > 0 ? ` + ${pedidos(leaving.count)} saindo` : ''}
                    </span>
                  </span>
                  <span className={clsx('font-extrabold', column.period === 'overdue' && titles.receivable.count > 0 && 'text-red-700')}>
                    {money(fromCents(receive))}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => onPick(column.period, 'payable', data)}
                  className={clsx(
                    'flex w-full items-baseline justify-between gap-2 rounded-xl px-2 py-1 text-left transition hover:bg-black/5',
                    isActive('payable') && 'bg-lime/40 ring-1 ring-ink/20'
                  )}
                >
                  <span className="text-xs font-bold text-muted">
                    A pagar
                    <span className="block text-[10px] font-semibold">{contas(titles.payable.count)}</span>
                  </span>
                  <span className={clsx('font-extrabold', (column.period === 'overdue' || column.period === 'today') && titles.payable.count > 0 && 'text-red-700')}>
                    {money(titles.payable.amount)}
                  </span>
                </button>
                <div className="mt-1 flex items-baseline justify-between gap-2 border-t border-line px-2 pt-2">
                  <span className="text-xs font-bold text-muted">Saldo</span>
                  <span className={clsx('display text-xl', balance < 0 ? 'text-red-700' : 'text-emerald-700')}>
                    {money(fromCents(balance))}
                  </span>
                </div>
              </div>
            )}
          </div>
        )
      })}
    </section>
  )
}
