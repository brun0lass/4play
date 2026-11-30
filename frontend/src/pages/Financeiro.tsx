import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { clsx } from 'clsx'
import { ArrowDownLeft, ArrowUpRight, BarChart3, ChevronLeft, ChevronRight, Factory, Plus, ReceiptText, RotateCcw, Search, Tags, X } from 'lucide-react'
import { useDeferredValue, useState } from 'react'
import { Link } from 'react-router'

import {
  fetchAgeing,
  fetchBilled,
  fetchEntries,
  fetchOpenOrders,
  type Agenda,
  type Ageing,
  type Billed,
  type Direction,
  type Entry,
  type OpenOrders,
} from '@/api/finance'
import { useAuth } from '@/auth/AuthProvider'
import { AgendaPanel } from '@/components/finance/AgendaPanel'
import { BalanceBar } from '@/components/finance/BalanceBar'
import { CostCenterOptions, EntryCostCenter, useCostCenters } from '@/components/finance/CostCenterSelect'
import { CostCentersDialog } from '@/components/finance/CostCentersDialog'
import { NewEntryDialog } from '@/components/finance/NewEntryDialog'
import { ReopenDialog } from '@/components/finance/ReopenDialog'
import { SettleDialog } from '@/components/finance/SettleDialog'
import { Badge, Button, Empty, ErrorBox, PageHeader, Spinner } from '@/components/ui'
import { dayRange, dueState, type Period } from '@/lib/finance-closing'
import { day, int, money, todaySP } from '@/lib/format'
import { errorMessage } from '@/lib/http'
import { STAGE_META } from '@/lib/uniforms'

/** `factory`: os pedidos ainda na fábrica, que ainda não viraram título. */
type Filter = 'open' | 'overdue' | 'settled' | 'factory'

const PAGE = 30
/** Até quantos meses para a frente o mês do topo vai: as contas programadas (F594). */
const MONTHS_AHEAD = 12

const contas = (n: number) => (n === 1 ? '1 conta' : `${String(n)} contas`)
const pedidos = (n: number) => (n === 1 ? '1 pedido' : `${String(n)} pedidos`)

/** Soma de decimais em texto, em centavos. */
const plus = (...values: (string | undefined)[]) =>
  (values.reduce((sum, value) => sum + Math.round(Number(value ?? 0) * 100), 0) / 100).toFixed(2)

const MONTH = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' })

/** O mês `offset` meses antes do atual, no fuso daqui: do dia 1 às 23:59:59.999 do último dia. */
const monthRange = (offset: number) => {
  const now = new Date()
  const from = new Date(now.getFullYear(), now.getMonth() - offset, 1)
  const to = new Date(now.getFullYear(), now.getMonth() - offset + 1, 1, 0, 0, 0, -1)
  const label = MONTH.format(from)
  return { from, to, label: label.charAt(0).toUpperCase() + label.slice(1) }
}

const ORIGIN_LABEL: Record<Entry['originType'], string> = {
  sale: 'Pedido/venda',
  purchase: 'Compra',
  manual: 'Lançamento',
  payroll: 'Folha',
  tax: 'Imposto',
  exchange: 'Troca',
  renegotiation: 'Renegociação',
  commission: 'Comissão',
}

const PERIOD_LABEL: Record<Period, string> = {
  overdue: 'vencido',
  today: 'vence hoje',
  week: 'vence até domingo',
  month: 'vence até o fim do mês',
}

/** O dia antes de `day` (`AAAA-MM-DD`). */
const dayBefore = (value: string) => {
  const date = new Date(`${value}T12:00:00Z`)
  date.setUTCDate(date.getUTCDate() - 1)
  return date.toISOString().slice(0, 10)
}

const overdueOf = (ageing: Ageing | undefined) =>
  ageing?.buckets.filter((b) => b.bucket !== 'current').reduce((sum, b) => ({ amount: sum.amount + Number(b.amount), count: sum.count + b.count }), { amount: 0, count: 0 }) ??
  { amount: 0, count: 0 }

/**
 * O financeiro da 4Play: o que entra e o que sai.
 *
 * O título a receber de um pedido aparece quando o pedido sai (despachado ou
 * retirado). O sinal pago antes disso já desconta dele. Até sair, o que o
 * pedido tem a receber (total − sinal) vem da fila da produção — "A receber"
 * soma os dois, para o número não ficar parado enquanto o pedido é feito.
 *
 * Faturado: o que foi fechado no mês (pedidos confirmados em diante e vendas),
 * pela data do pedido; cancelado e rascunho não contam.
 */
export const FinanceiroPage = () => {
  const { can } = useAuth()
  const [direction, setDirection] = useState<Direction>('receivable')
  const [filter, setFilter] = useState<Filter>('open')
  const [search, setSearch] = useState('')
  const [offset, setOffset] = useState(0)
  const [settling, setSettling] = useState<Entry | null>(null)
  const [reopening, setReopening] = useState<Entry | null>(null)
  const [creating, setCreating] = useState(false)
  // O mês da tela (sócio, 19/11: "trabalhar com o mês na tela"): vale para o
  // Faturado e para a lista. `allMonths` desliga o recorte da lista.
  const [monthOffset, setMonthOffset] = useState(0)
  const [allMonths, setAllMonths] = useState(false)
  // Um quadro do painel escolhido (F594): a lista mostra só aquele recorte.
  const [picked, setPicked] = useState<{ period: Period; direction: Direction; until: string; today: string } | null>(null)
  // O centro de custo da lista: '' = todos, 'none' = sem centro.
  const [costFilter, setCostFilter] = useState('')
  const [managingCenters, setManagingCenters] = useState(false)
  const deferred = useDeferredValue(search.trim())
  const month = monthRange(monthOffset)
  const centers = useCostCenters()
  const today = todaySP()

  const receivable = useQuery({ queryKey: ['finance', 'ageing', 'receivable'], queryFn: ({ signal }) => fetchAgeing('receivable', signal) })
  const payable = useQuery({ queryKey: ['finance', 'ageing', 'payable'], queryFn: ({ signal }) => fetchAgeing('payable', signal) })
  // A fila é de quem lê a produção; o caixa sem `uniforms.read` vê só os títulos.
  const seesFactory = can('uniforms.read')
  const openOrders = useQuery({
    queryKey: ['finance', 'open-orders'],
    queryFn: ({ signal }) => fetchOpenOrders(signal),
    enabled: seesFactory,
  })
  const billed = useQuery({
    queryKey: ['finance', 'billed', month.from.toISOString()],
    queryFn: ({ signal }) => fetchBilled(month.from, month.to, signal),
    enabled: can('sales.read'),
    placeholderData: keepPreviousData,
  })

  // Vencidos ignora o mês: uma conta atrasada de outubro não pode sumir em novembro.
  // O quadro do painel também: ele já diz o período.
  const byMonth = !allMonths && filter !== 'overdue' && picked === null
  const range = { from: month.from.toISOString(), to: month.to.toISOString() }
  // Vencido = venceu ANTES de hoje (o de hoje fica em vermelho, mas ainda não venceu), como o painel.
  const overdueUntil = dayRange(dayBefore(today), dayBefore(today)).to
  const pickedRange = picked && picked.period !== 'overdue' ? dayRange(picked.today, picked.until) : null
  const entries = useQuery({
    queryKey: ['finance', 'entries', direction, filter, deferred, offset, byMonth ? range.from : 'all', picked, costFilter, today],
    queryFn: ({ signal }) =>
      fetchEntries(
        {
          direction,
          status: filter === 'settled' ? 'settled' : 'open',
          search: deferred || undefined,
          offset,
          limit: PAGE,
          order: filter === 'settled' ? 'desc' : 'asc',
          costCenterId: costFilter || undefined,
          ...(filter === 'overdue' ? { dueTo: overdueUntil } : {}),
          ...(pickedRange && filter === 'open' ? { dueFrom: pickedRange.from, dueTo: pickedRange.to } : {}),
          // Em aberto: o que vence no mês. Recebidos/Pagos: o que foi quitado no mês.
          ...(byMonth && filter === 'settled' ? { settledFrom: range.from, settledTo: range.to, sort: 'settled_at' as const } : {}),
          ...(byMonth && filter === 'open' ? { dueFrom: range.from, dueTo: range.to } : {}),
        },
        signal
      ),
    placeholderData: keepPreviousData,
    enabled: filter !== 'factory',
  })

  const choose = (next: Direction, nextFilter: Filter = 'open') => {
    setDirection(next)
    setFilter(next === 'payable' && nextFilter === 'factory' ? 'open' : nextFilter)
    setOffset(0)
    setPicked(null)
  }

  /** Um quadro do painel: a lista mostra o que vence naquele período, daquele lado. */
  const pick = (period: Period, next: Direction, agenda: Agenda) => {
    setDirection(next)
    setFilter(period === 'overdue' ? 'overdue' : 'open')
    setOffset(0)
    setPicked({
      period,
      direction: next,
      today: agenda.today,
      until: period === 'today' ? agenda.today : period === 'week' ? agenda.weekEnd : agenda.monthEnd,
    })
  }

  const canSettle = can('finance.settle')
  const receiving = direction === 'receivable'
  const changeMonth = (next: number) => {
    setMonthOffset(Math.max(-MONTHS_AHEAD, next))
    setAllMonths(false)
    setOffset(0)
    setPicked(null)
  }

  return (
    <div className="ph-no-capture">
      <PageHeader
        kicker="Contas a receber e a pagar"
        title="Financeiro"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <MonthSwitcher label={month.label} canNext={monthOffset > -MONTHS_AHEAD} onPrevious={() => changeMonth(monthOffset + 1)} onNext={() => changeMonth(monthOffset - 1)} />
            {can('report.read') && (
              <Link
                to="/financeiro/fechamento"
                className="inline-flex h-10 items-center gap-2 rounded-full border border-ink/15 bg-white px-4 text-sm font-bold hover:border-ink/40"
              >
                <BarChart3 className="h-4 w-4" /> Fechamento
              </Link>
            )}
            {can('finance.write') && (
              <Button variant="outline" icon={<Tags className="h-4 w-4" />} onClick={() => setManagingCenters(true)}>
                Centros de custo
              </Button>
            )}
            {can('finance.write') && (
              <Button variant="lime" icon={<Plus className="h-4 w-4" strokeWidth={3} />} onClick={() => setCreating(true)}>
                Lançar conta
              </Button>
            )}
          </div>
        }
      />

      {/* O que vence: vencido, hoje, semana e mês (sócio, 24/11) */}
      <AgendaPanel orders={seesFactory ? openOrders.data : null} active={picked} onPick={pick} />

      {/* Resumo */}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <ReceivableCard
          ageing={receivable.data}
          orders={seesFactory ? openOrders.data : null}
          error={receivable.error ?? openOrders.error}
          onTitles={() => choose('receivable')}
          onFactory={() => choose('receivable', 'factory')}
          onOverdue={() => choose('receivable', 'overdue')}
        />
        {can('sales.read') && (
          <BilledCard
            billed={billed.data}
            error={billed.error}
            label={month.label}
            loading={billed.isFetching}
          />
        )}
        <SummaryCard
          title="A pagar"
          icon={<ArrowUpRight className="h-5 w-5" />}
          ageing={payable.data}
          error={payable.error}
          onOpen={() => choose('payable')}
          onOverdue={() => choose('payable', 'overdue')}
        />
      </div>

      <BalanceBar />

      {/* Lista */}
      <section className="card mt-6 p-5">
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <div className="grid grid-cols-2 gap-1 rounded-full bg-paper p-1">
            {(
              [
                ['receivable', 'A receber'],
                ['payable', 'A pagar'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => choose(key, filter)}
                className={clsx('rounded-full px-5 py-1.5 text-sm font-extrabold transition', direction === key ? 'bg-ink text-lime' : 'text-muted hover:text-ink')}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="flex gap-1">
            {(
              [
                ['open', receiving && seesFactory ? 'Títulos em aberto' : 'Em aberto'],
                ...(receiving && seesFactory ? ([['factory', 'Na fábrica']] as const) : []),
                ['overdue', 'Vencidos'],
                ['settled', receiving ? 'Recebidos' : 'Pagos'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setFilter(key)
                  setOffset(0)
                  setPicked(null)
                }}
                className={clsx(
                  'rounded-full border px-3.5 py-1.5 text-xs font-bold transition',
                  filter === key ? (key === 'overdue' ? 'border-red-600 bg-red-600 text-white' : 'border-ink bg-ink text-white') : 'border-line hover:border-ink/40'
                )}
              >
                {label}
              </button>
            ))}
          </div>
          {filter !== 'factory' && (
            <div className="flex items-center gap-1 text-xs font-bold">
              {picked !== null ? (
                <button
                  type="button"
                  onClick={() => setPicked(null)}
                  className="inline-flex items-center gap-1 rounded-full border border-ink bg-lime px-3 py-1.5 text-ink"
                  title="Voltar para o mês do topo"
                >
                  {PERIOD_LABEL[picked.period]}
                  {picked.period === 'week' || picked.period === 'month' ? ` (${day(picked.until)})` : ''} <X className="h-3 w-3" />
                </button>
              ) : filter === 'overdue' ? (
                <span className="text-muted">de todos os meses</span>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setAllMonths((v) => !v)
                    setOffset(0)
                  }}
                  className={clsx('rounded-full border px-3 py-1.5 transition', allMonths ? 'border-line text-muted hover:border-ink/40' : 'border-lime bg-lime/30 text-ink')}
                  title={allMonths ? 'Mostrar só o mês escolhido no topo' : 'Mostrar todos os meses'}
                >
                  {allMonths ? 'Todos os meses' : `Só ${month.label.toLowerCase()}`}
                </button>
              )}
            </div>
          )}
          {filter !== 'factory' && centers.data && centers.data.length > 0 && (
            <select
              aria-label="Centro de custo"
              value={costFilter}
              onChange={(event) => {
                setCostFilter(event.target.value)
                setOffset(0)
              }}
              className={clsx(
                'rounded-full border px-3 py-1.5 text-xs font-bold',
                costFilter === '' ? 'border-line bg-white' : 'border-ink bg-ink text-white'
              )}
            >
              <option value="">Todos os centros</option>
              <option value="none">Sem centro de custo</option>
              <CostCenterOptions centers={centers.data} direction={direction} current={null} />
            </select>
          )}
          <div className="relative ml-auto w-full max-w-xs">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted" />
            <input value={search} onChange={(e) => { setSearch(e.target.value); setOffset(0) }} placeholder="Cliente, fornecedor ou descrição" className="field pl-9" />
          </div>
        </div>

        {filter === 'factory' ? (
          <FactoryOrders query={openOrders} search={deferred} />
        ) : (
          <>
        {entries.isPending && <Spinner />}
        {entries.isError && <ErrorBox message={errorMessage(entries.error)} onRetry={() => void entries.refetch()} />}
        {entries.data?.items.length === 0 && (
          <Empty title={filter === 'overdue' ? 'Nada vencido' : 'Nenhuma conta aqui'}>
            {picked !== null
              ? `Nenhuma conta ${receiving ? 'a receber' : 'a pagar'} que ${PERIOD_LABEL[picked.period]}.`
              : costFilter !== ''
                ? 'Nenhuma conta deste centro de custo aqui. Troque o centro ou o filtro.'
                : byMonth
              ? `Nada ${filter === 'settled' ? (receiving ? 'recebido' : 'pago') : 'vencendo'} em ${month.label.toLowerCase()}. Troque o mês no topo ou veja todos os meses.`
              : receiving && filter === 'open'
                ? `O título de um pedido nasce quando ele sai da fábrica (despachado ou retirado).${seesFactory ? ' Até lá, o que ele tem a receber está em "Na fábrica".' : ''}`
                : 'Tente outro filtro.'}
          </Empty>
        )}

        {entries.data && entries.data.items.length > 0 && (
          <>
            <p className="mb-2 text-sm font-semibold text-muted">
              {contas(entries.data.total)} · {filter === 'settled' ? 'em aberto no filtro' : 'somando'}{' '}
              <strong className="text-ink">{money(entries.data.outstandingTotal)}</strong> em aberto
            </p>
            <div className="scroll-thin -mx-5 overflow-x-auto">
              <table className="w-full min-w-[960px] text-left text-sm">
                <thead className="text-[11px] tracking-wider text-muted uppercase">
                  <tr className="border-b border-line">
                    <th className="px-5 py-2 font-bold">Vencimento</th>
                    <th className="px-3 py-2 font-bold">{receiving ? 'Cliente' : 'Fornecedor'}</th>
                    <th className="px-3 py-2 font-bold">Descrição</th>
                    <th className="px-3 py-2 font-bold">Centro de custo</th>
                    <th className="px-3 py-2 text-right font-bold">Valor</th>
                    <th className="px-3 py-2 text-right font-bold">Em aberto</th>
                    <th className="px-5 py-2" />
                  </tr>
                </thead>
                <tbody>
                  {entries.data.items.map((entry) => {
                    // Vencida (antes de hoje) e a que vence hoje ficam em vermelho (sócio, 24/11).
                    const state = entry.status === 'open' ? dueState(entry.dueAt, today) : 'later'
                    return (
                    <tr
                      key={entry.id}
                      className={clsx(
                        'border-b border-line last:border-0',
                        state === 'overdue' && 'bg-red-100/70 text-red-900',
                        state === 'today' && 'bg-red-50 text-red-800 shadow-[inset_4px_0_0_0_rgb(220_38_38)]'
                      )}
                    >
                      <td className="px-5 py-3 whitespace-nowrap">
                        <p className={clsx('font-bold', state !== 'later' && 'text-red-700')}>{day(entry.dueAt)}</p>
                        {state === 'overdue' && <Badge tone="danger">{Math.max(1, entry.daysOverdue)}d em atraso</Badge>}
                        {state === 'today' && <Badge tone="danger">Vence hoje</Badge>}
                        {entry.status === 'settled' && entry.settledAt && (
                          <span className="text-[11px] text-emerald-700">{receiving ? 'recebido' : 'pago'} {day(entry.settledAt)}</span>
                        )}
                      </td>
                      <td className="px-3 py-3 font-bold">{entry.partyName}</td>
                      <td className="px-3 py-3">
                        <p>{entry.description}</p>
                        <p className="text-[11px] text-muted">
                          {ORIGIN_LABEL[entry.originType]}
                          {entry.documentNumber ? ` · nº ${entry.documentNumber}` : ''}
                          {entry.instalmentCount > 1 ? ` · parcela ${String(entry.instalmentNumber)}/${String(entry.instalmentCount)}` : ''}
                        </p>
                      </td>
                      <td className="px-3 py-3">
                        <EntryCostCenter entry={entry} centers={centers.data} canEdit={can('finance.write')} />
                      </td>
                      <td className="px-3 py-3 text-right">{money(entry.amount)}</td>
                      <td className="px-3 py-3 text-right font-extrabold">{entry.status === 'open' ? money(entry.outstanding) : '—'}</td>
                      <td className="px-5 py-3 text-right whitespace-nowrap">
                        {entry.status === 'open' && canSettle && (
                          <Button size="sm" variant={state === 'later' ? 'outline' : 'danger'} onClick={() => setSettling(entry)}>
                            {receiving ? 'Receber' : 'Pagar'}
                          </Button>
                        )}
                        {/* Quitado, ou com baixa parcial: dá para desfazer a baixa. */}
                        {canSettle && entry.status !== 'cancelled' && Number(entry.settledAmount) > 0 && (
                          <button
                            type="button"
                            onClick={() => setReopening(entry)}
                            className="ml-2 inline-flex items-center gap-1 rounded-full border border-line px-2.5 py-1 text-[11px] font-bold text-muted hover:border-ink/40 hover:text-ink"
                            title="Desfaz a baixa e volta o lançamento para em aberto"
                          >
                            <RotateCcw className="h-3 w-3" /> Reabrir
                          </button>
                        )}
                      </td>
                    </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            {entries.data.total > PAGE && (
              <div className="mt-4 flex items-center justify-between text-sm">
                <span className="font-semibold text-muted">
                  {offset + 1}–{Math.min(offset + PAGE, entries.data.total)} de {entries.data.total}
                </span>
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" disabled={offset === 0} onClick={() => setOffset((o) => Math.max(0, o - PAGE))}>
                    <ChevronLeft className="h-4 w-4" /> Anterior
                  </Button>
                  <Button size="sm" variant="outline" disabled={offset + PAGE >= entries.data.total} onClick={() => setOffset((o) => o + PAGE)}>
                    Próxima <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
          </>
        )}
      </section>

      <SettleDialog entry={settling} onClose={() => setSettling(null)} />
      <ReopenDialog entry={reopening} onClose={() => setReopening(null)} />
      <NewEntryDialog open={creating} initialDirection={direction} onClose={() => setCreating(false)} />
      <CostCentersDialog open={managingCenters} onClose={() => setManagingCenters(false)} />
    </div>
  )
}

const SummaryCard = ({
  title,
  icon,
  ageing,
  error,
  dark = false,
  onOpen,
  onOverdue,
}: {
  title: string
  icon: React.ReactNode
  ageing: Ageing | undefined
  error: unknown
  dark?: boolean
  onOpen: () => void
  onOverdue: () => void
}) => {
  const overdue = overdueOf(ageing)
  const count = ageing?.buckets.reduce((sum, b) => sum + b.count, 0) ?? 0
  return (
    <div className={clsx('rounded-3xl p-5', dark ? 'brush-bg text-white' : 'card')}>
      <div className="flex items-center gap-2">
        <span className={clsx('flex h-9 w-9 items-center justify-center rounded-full', dark ? 'bg-lime text-ink' : 'bg-ink text-lime')}>{icon}</span>
        <h2 className="text-sm font-extrabold tracking-wider uppercase">{title}</h2>
      </div>
      {error ? (
        <p className="mt-4 text-sm">{errorMessage(error)}</p>
      ) : (
        <>
          <button type="button" onClick={onOpen} className="mt-4 block text-left">
            <p className={clsx('display text-4xl', dark && 'text-lime')}>{ageing ? money(ageing.total) : '…'}</p>
            <p className={clsx('text-xs font-bold', dark ? 'text-white/60' : 'text-muted')}>em aberto · {contas(count)}</p>
          </button>
          <button
            type="button"
            onClick={onOverdue}
            disabled={overdue.count === 0}
            className={clsx(
              'mt-4 inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-extrabold',
              overdue.count > 0 ? 'bg-red-600 text-white hover:bg-red-700' : dark ? 'bg-white/10 text-white/60' : 'bg-paper text-muted'
            )}
          >
            {overdue.count > 0 ? `${money(overdue.amount.toFixed(2))} vencido · ${contas(overdue.count)}` : 'Nada vencido'}
          </button>
        </>
      )}
    </div>
  )
}

/** A receber = títulos em aberto (o que já saiu) + o que os pedidos na fábrica ainda devem. */
const ReceivableCard = ({
  ageing,
  orders,
  error,
  onTitles,
  onFactory,
  onOverdue,
}: {
  ageing: Ageing | undefined
  /** `null`: quem não lê a produção — só os títulos. */
  orders: OpenOrders | undefined | null
  error: unknown
  onTitles: () => void
  onFactory: () => void
  onOverdue: () => void
}) => {
  const overdue = overdueOf(ageing)
  const count = ageing?.buckets.reduce((sum, b) => sum + b.count, 0) ?? 0
  const loading = ageing === undefined || orders === undefined
  const total = loading ? null : plus(ageing.total, orders?.outstanding)
  return (
    <div className="brush-bg rounded-3xl p-5 text-white">
      <div className="flex items-center gap-2">
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-lime text-ink">
          <ArrowDownLeft className="h-5 w-5" />
        </span>
        <h2 className="text-sm font-extrabold tracking-wider uppercase">A receber</h2>
      </div>
      {error ? (
        <p className="mt-4 text-sm">{errorMessage(error)}</p>
      ) : (
        <>
          <p className="display mt-4 text-4xl text-lime">{total === null ? '…' : money(total)}</p>
          <div className="mt-2 space-y-1 text-xs font-bold text-white/70">
            {orders !== null && (
              <button type="button" onClick={onFactory} className="flex w-full items-center gap-2 text-left hover:text-white">
                <Factory className="h-3.5 w-3.5 shrink-0" />
                <span>
                  {orders ? money(orders.outstanding) : '…'} em pedidos na fábrica · {orders ? pedidos(orders.count) : '…'}
                </span>
              </button>
            )}
            <button type="button" onClick={onTitles} className="flex w-full items-center gap-2 text-left hover:text-white">
              <ReceiptText className="h-3.5 w-3.5 shrink-0" />
              <span>
                {ageing ? money(ageing.total) : '…'} em títulos (já saíram) · {contas(count)}
              </span>
            </button>
          </div>
          <button
            type="button"
            onClick={onOverdue}
            disabled={overdue.count === 0}
            className={clsx(
              'mt-4 inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-extrabold',
              overdue.count > 0 ? 'bg-red-600 text-white hover:bg-red-700' : 'bg-white/10 text-white/60'
            )}
          >
            {overdue.count > 0 ? `${money(overdue.amount.toFixed(2))} vencido · ${contas(overdue.count)}` : 'Nada vencido'}
          </button>
        </>
      )}
    </div>
  )
}

/** O mês da tela: muda o Faturado e a lista juntos. */
const MonthSwitcher = ({
  label,
  canNext,
  onPrevious,
  onNext,
}: {
  label: string
  canNext: boolean
  onPrevious: () => void
  onNext: () => void
}) => (
  <div className="flex items-center gap-1 rounded-full border border-line bg-white px-1 py-1">
    <button type="button" onClick={onPrevious} className="rounded-full p-1.5 text-muted hover:bg-paper hover:text-ink" aria-label="Mês anterior">
      <ChevronLeft className="h-4 w-4" />
    </button>
    <span className="min-w-36 text-center text-sm font-extrabold">{label}</span>
    <button
      type="button"
      onClick={onNext}
      disabled={!canNext}
      className="rounded-full p-1.5 text-muted hover:bg-paper hover:text-ink disabled:opacity-30"
      aria-label="Próximo mês"
    >
      <ChevronRight className="h-4 w-4" />
    </button>
  </div>
)

/** O faturado do mês: o que foi fechado, separado entre o que já saiu e o que está na fábrica. */
const BilledCard = ({
  billed,
  error,
  label,
  loading,
}: {
  billed: Billed | undefined
  error: unknown
  label: string
  loading: boolean
}) => (
  <div className="card rounded-3xl p-5">
    <div className="flex flex-wrap items-center gap-2">
      <span className="flex h-9 w-9 items-center justify-center rounded-full bg-ink text-lime">
        <ReceiptText className="h-5 w-5" />
      </span>
      <h2 className="text-sm font-extrabold tracking-wider uppercase">Faturado</h2>
      <span className="ml-auto text-xs font-bold text-muted">{label}</span>
    </div>
    {error ? (
      <p className="mt-4 text-sm">{errorMessage(error)}</p>
    ) : (
      <>
        <p className={clsx('display mt-4 text-4xl', loading && 'opacity-60')}>{billed ? money(billed.total) : '…'}</p>
        <p className="text-xs font-bold text-muted">{billed ? `${pedidos(billed.count)} fechados no mês` : ''}</p>
        {billed && (
          <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-xl bg-paper px-3 py-2">
              <p className="font-bold text-muted">Já saiu</p>
              <p className="font-extrabold">{money(billed.shipped)}</p>
            </div>
            <div className="rounded-xl bg-paper px-3 py-2">
              <p className="font-bold text-muted">Na fábrica</p>
              <p className="font-extrabold">{money(billed.inProduction)}</p>
            </div>
          </div>
        )}
      </>
    )}
  </div>
)

/** Os pedidos que ainda não saíram e têm o que receber: total, sinal e o que falta. */
const FactoryOrders = ({
  query,
  search,
}: {
  query: { data: OpenOrders | undefined; isPending: boolean; isError: boolean; error: unknown; refetch: () => unknown }
  search: string
}) => {
  if (query.isPending) return <Spinner />
  if (query.isError) return <ErrorBox message={errorMessage(query.error)} onRetry={() => void query.refetch()} />
  const needle = search.toLowerCase()
  const orders = (query.data?.orders ?? []).filter(
    (order) => needle === '' || order.customerName.toLowerCase().includes(needle) || String(order.number ?? '').includes(needle)
  )
  if (orders.length === 0)
    return <Empty title="Nenhum pedido aqui">{needle ? 'Tente outra busca.' : 'Todo pedido na fábrica já está pago.'}</Empty>
  const outstanding = plus(...orders.map((order) => order.outstanding))
  return (
    <>
      <p className="mb-2 text-sm font-semibold text-muted">
        {pedidos(orders.length)} na fábrica · faltam <strong className="text-ink">{money(outstanding)}</strong>. Cada um vira título quando sai (despachado
        ou retirado).
      </p>
      <div className="scroll-thin -mx-5 overflow-x-auto">
        <table className="w-full min-w-[820px] text-left text-sm">
          <thead className="text-[11px] tracking-wider text-muted uppercase">
            <tr className="border-b border-line">
              <th className="px-5 py-2 font-bold">Pedido</th>
              <th className="px-3 py-2 font-bold">Cliente</th>
              <th className="px-3 py-2 font-bold">Etapa</th>
              <th className="px-3 py-2 font-bold">Despacho</th>
              <th className="px-3 py-2 text-right font-bold">Total</th>
              <th className="px-3 py-2 text-right font-bold">Já pago</th>
              <th className="px-5 py-2 text-right font-bold">Falta</th>
            </tr>
          </thead>
          <tbody>
            {orders.map((order) => (
              <tr key={order.id} className="border-b border-line last:border-0">
                <td className="px-5 py-3 font-extrabold">
                  <Link to={`/pedidos/${order.id}`} className="hover:underline">
                    {order.number === null ? 'Rascunho' : `nº ${int(order.number)}`}
                  </Link>
                </td>
                <td className="px-3 py-3 font-bold">{order.customerName}</td>
                <td className="px-3 py-3">{STAGE_META[order.stage].label}</td>
                <td className="px-3 py-3 whitespace-nowrap">{day(order.dispatchDate)}</td>
                <td className="px-3 py-3 text-right">{money(order.total)}</td>
                <td className="px-3 py-3 text-right">{Number(order.paid) > 0 ? money(order.paid) : '—'}</td>
                <td className="px-5 py-3 text-right font-extrabold">{money(order.outstanding)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}
