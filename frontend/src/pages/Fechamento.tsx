import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { clsx } from 'clsx'
import { ArrowLeft, ChevronLeft, ChevronRight, FileSpreadsheet, Server } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'

import { fetchClosing, fetchProductionMonths, type ClosingLine, type ClosingMonth, type ProductionMonth } from '@/api/finance'
import { MonthBars } from '@/components/finance/MonthBars'
import { ErrorBox, PageHeader, Spinner } from '@/components/ui'
import {
  fromCents,
  monthLabel,
  monthShort,
  percentOf,
  perPiece,
  piecesOf,
  shiftMonth,
  splitOutflow,
  toCents,
} from '@/lib/finance-closing'
import { int, money, todaySP } from '@/lib/format'
import { errorMessage } from '@/lib/http'

/**
 * O fechamento do financeiro (F595) — as abas FECHAMENTO e RESUMO da planilha
 * do sócio, no sistema (áudios de 24/11): "os fechamentos [...] por centro de
 * custo" e "um fechamento do que foi feito de valor e de quantidade, de ticket
 * médio em cada mês, fazer um dashboard também".
 *
 * Pelo caixa: o que foi recebido e pago no mês (as baixas e os pagamentos dos
 * pedidos), por centro de custo. O mês que veio da planilha importada mostra a
 * planilha. Empréstimo e lucro dos sócios são os custos fora da operação.
 * Peças: as entregues no mês (pedidos que saíram da fábrica).
 */

const pct = (value: number | null) => (value === null ? '—' : `${value.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`)

/** R$ curto para o eixo: 12 mil, 1,2 mi. */
const shortMoney = (value: number) => {
  const abs = Math.abs(value)
  if (abs >= 1_000_000) return `${(value / 1_000_000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mi`
  if (abs >= 1_000) return `${(value / 1_000).toLocaleString('pt-BR', { maximumFractionDigits: 0 })} mil`
  return value.toLocaleString('pt-BR')
}

type View = 'month' | 'months'
type Span = 12 | 24 | 60

export const FechamentoPage = () => {
  const current = todaySP().slice(0, 7)
  const [view, setView] = useState<View>('month')
  const [month, setMonth] = useState(current)
  const [span, setSpan] = useState<Span>(12)

  const from = shiftMonth(current, -(span - 1))
  const one = useQuery({
    queryKey: ['finance', 'closing', month, month],
    queryFn: ({ signal }) => fetchClosing(month, month, signal),
    placeholderData: keepPreviousData,
  })
  const many = useQuery({
    queryKey: ['finance', 'closing', from, current],
    queryFn: ({ signal }) => fetchClosing(from, current, signal),
    enabled: view === 'months',
    placeholderData: keepPreviousData,
  })
  // As peças entregues e o valor dos pedidos que saíram (o "Entregues").
  const production = useQuery({
    queryKey: ['finance', 'production-months', shiftMonth(current, -59), current],
    queryFn: ({ signal }) => fetchProductionMonths(shiftMonth(current, -59), current, signal),
    staleTime: 60_000,
  })

  const openMonth = (next: string) => {
    setMonth(next)
    setView('month')
  }

  return (
    <div className="ph-no-capture">
      <PageHeader
        kicker="Financeiro"
        title="Fechamento"
        actions={
          <>
            <Link to="/financeiro" className="inline-flex h-10 items-center gap-2 rounded-full px-3 text-sm font-bold text-muted hover:bg-black/5 hover:text-ink">
              <ArrowLeft className="h-4 w-4" /> Contas
            </Link>
            <div className="grid grid-cols-2 gap-1 rounded-full bg-paper p-1">
              {(
                [
                  ['month', 'Mês'],
                  ['months', 'Resumo dos meses'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setView(key)}
                  className={clsx('rounded-full px-4 py-1.5 text-sm font-extrabold transition', view === key ? 'bg-ink text-lime' : 'text-muted hover:text-ink')}
                >
                  {label}
                </button>
              ))}
            </div>
            {view === 'month' ? (
              <div className="flex items-center gap-1 rounded-full border border-line bg-white px-1 py-1">
                <button type="button" onClick={() => setMonth(shiftMonth(month, -1))} className="rounded-full p-1.5 text-muted hover:bg-paper hover:text-ink" aria-label="Mês anterior">
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span className="min-w-40 text-center text-sm font-extrabold">{monthLabel(month)}</span>
                <button
                  type="button"
                  onClick={() => setMonth(shiftMonth(month, 1))}
                  disabled={month >= current}
                  className="rounded-full p-1.5 text-muted hover:bg-paper hover:text-ink disabled:opacity-30"
                  aria-label="Próximo mês"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <select value={span} onChange={(e) => setSpan(Number(e.target.value) as Span)} className="rounded-full border border-line bg-white px-3 py-2 text-sm font-bold" aria-label="Período">
                <option value={12}>Últimos 12 meses</option>
                <option value={24}>Últimos 24 meses</option>
                <option value={60}>Últimos 5 anos</option>
              </select>
            )}
          </>
        }
      />

      {view === 'month' ? (
        one.isPending ? (
          <Spinner />
        ) : one.isError ? (
          <ErrorBox message={errorMessage(one.error)} onRetry={() => void one.refetch()} />
        ) : one.data[0] ? (
          <MonthView data={one.data[0]} production={production.data ?? []} productionError={production.error} />
        ) : null
      ) : many.isPending ? (
        <Spinner />
      ) : many.isError ? (
        <ErrorBox message={errorMessage(many.error)} onRetry={() => void many.refetch()} />
      ) : (
        <MonthsView months={many.data} production={production.data ?? []} onOpen={openMonth} />
      )}
    </div>
  )
}

const Tile = ({ label, value, hint, tone = 'neutral' }: { label: string; value: string; hint?: string; tone?: 'neutral' | 'good' | 'bad' }) => (
  <div className="card min-w-0 rounded-3xl p-4">
    <p className="text-[11px] font-bold tracking-wider text-muted uppercase">{label}</p>
    <p className={clsx('display mt-1 text-xl break-words 2xl:text-2xl', tone === 'good' && 'text-emerald-700', tone === 'bad' && 'text-red-700')}>{value}</p>
    {hint && <p className="mt-0.5 text-xs font-semibold text-muted">{hint}</p>}
  </div>
)

const SourceNote = ({ data }: { data: ClosingMonth }) =>
  data.source === 'spreadsheet' ? (
    <p className="mb-4 inline-flex items-center gap-2 rounded-full bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-900 ring-1 ring-amber-200">
      <FileSpreadsheet className="h-4 w-4" /> Mês da planilha do financeiro (importado): os totais e os centros são os dela.
    </p>
  ) : (
    <p className="mb-4 inline-flex items-center gap-2 rounded-full bg-paper px-3 py-1.5 text-xs font-bold text-muted">
      <Server className="h-4 w-4" /> Pelo caixa do sistema: o que foi recebido e pago no mês (baixas e pagamentos dos pedidos).
    </p>
  )

const MonthView = ({ data, production, productionError }: { data: ClosingMonth; production: ProductionMonth[]; productionError: unknown }) => {
  const pieces = piecesOf(data, production)
  const delivered = production.find((item) => item.month === data.month)
  const { operating, debt, profit } = splitOutflow(data.outflowLines)
  const result = toCents(data.result)
  const nothing = toCents(data.inflow) === 0 && toCents(data.outflow) === 0

  return (
    <>
      <SourceNote data={data} />
      {nothing && (
        <p className="card mb-4 rounded-3xl p-4 text-sm text-muted">
          Nada recebido nem pago em {monthLabel(data.month).toLowerCase()} pelo sistema. As contas entram aqui quando recebem a baixa.
        </p>
      )}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Tile label="Entradas (receita)" value={money(data.inflow)} />
        <Tile label="Saídas" value={money(data.outflow)} hint="com empréstimo e lucro" />
        <Tile
          label="Resultado (geração de caixa)"
          value={money(data.result)}
          hint={`${pct(percentOf(data.result, data.inflow))} da receita`}
          tone={result < 0 ? 'bad' : result > 0 ? 'good' : 'neutral'}
        />
        <Tile label="Lucro com caixa" value={money(data.profitWithCash)} hint={`lucro ${money(data.profit)} + resultado · ${pct(percentOf(data.profitWithCash, data.inflow))}`} />
      </div>

      <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Tile label="Peças entregues" value={pieces === null ? '—' : int(pieces)} hint={data.source === 'spreadsheet' && data.deliveredPieces !== null ? 'da planilha' : delivered ? `${int(delivered.orders)} pedidos saíram` : 'nenhum pedido saiu'} />
        <Tile label="Ticket médio por peça" value={money(perPiece(data.inflow, pieces))} hint="entradas ÷ peças entregues" />
        <Tile label="Custo por peça" value={money(perPiece(data.costs, pieces))} hint="custos da operação ÷ peças" />
        <Tile
          label="Pedidos que saíram"
          value={delivered ? money(delivered.total) : '—'}
          hint={delivered && delivered.pieces > 0 ? `${money(perPiece(delivered.total, delivered.pieces))} por peça` : productionError ? errorMessage(productionError) : undefined}
        />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <section className="card rounded-3xl p-5">
          <h2 className="mb-3 text-sm font-extrabold tracking-wider uppercase">Custos da operação</h2>
          <LinesTable lines={operating} total={data.costs} pieces={pieces} showPerPiece totalLabel="Total dos custos" />
          <h2 className="mt-6 mb-3 text-sm font-extrabold tracking-wider uppercase">Fora da operação</h2>
          <LinesTable
            lines={[...debt, ...profit]}
            total={fromCents(toCents(data.debt) + toCents(data.profit))}
            pieces={pieces}
            totalLabel="Subtotal fora da operação"
            percentBase={data.inflow}
            percentLabel="% da receita"
            fallback={toCents(data.profit) > 0 && profit.length === 0 ? [{ key: 'profit', name: 'Lucro distribuído (da planilha)', amount: data.profit }] : []}
          />
        </section>

        <section className="space-y-6">
          <div className="card rounded-3xl p-5">
            <h2 className="mb-3 text-sm font-extrabold tracking-wider uppercase">O mês</h2>
            <dl className="space-y-2 text-sm">
              {(
                [
                  ['Custos da operação', data.costs, null],
                  ['Fora da operação (empréstimo e lucro)', fromCents(toCents(data.debt) + toCents(data.profit)), null],
                  ['Custos total geral', data.outflow, null],
                  ['Receita', data.inflow, null],
                  ['Resultado (geração de caixa)', data.result, percentOf(data.result, data.inflow)],
                  ['Lucro com caixa', data.profitWithCash, percentOf(data.profitWithCash, data.inflow)],
                ] as const
              ).map(([label, value, share]) => (
                <div key={label} className="flex items-baseline justify-between gap-3 border-b border-line pb-2 last:border-0">
                  <dt className="font-semibold text-muted">{label}</dt>
                  <dd className={clsx('text-right font-extrabold tabular-nums', toCents(value) < 0 && 'text-red-700')}>
                    {money(value)}
                    {share !== null && <span className="ml-2 text-xs font-bold text-muted">{pct(share)}</span>}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
          <div className="card rounded-3xl p-5">
            <h2 className="mb-3 text-sm font-extrabold tracking-wider uppercase">Entradas</h2>
            <LinesTable lines={data.inflowLines} total={data.inflow} pieces={pieces} totalLabel="Total das entradas" percentLabel="% da receita" />
          </div>
        </section>
      </div>
    </>
  )
}

const LinesTable = ({
  lines,
  total,
  pieces,
  totalLabel,
  showPerPiece = false,
  percentBase,
  percentLabel = '% dos custos',
  fallback = [],
}: {
  lines: readonly ClosingLine[]
  total: string
  pieces: number | null
  totalLabel: string
  showPerPiece?: boolean
  percentBase?: string
  percentLabel?: string
  fallback?: { key: string; name: string; amount: string }[]
}) => {
  const rows = [...lines.map((line) => ({ key: line.key, name: line.name, amount: line.amount })), ...fallback]
  if (rows.length === 0) return <p className="text-sm text-muted">Nada neste mês.</p>
  const base = percentBase ?? total
  return (
    <div className="scroll-thin -mx-5 overflow-x-auto">
      <table className="w-full min-w-[420px] text-left text-sm">
        <thead className="text-[11px] tracking-wider text-muted uppercase">
          <tr className="border-b border-line">
            <th className="px-5 py-2 font-bold">Centro de custo</th>
            <th className="px-3 py-2 text-right font-bold">Valor</th>
            <th className="px-3 py-2 text-right font-bold">{percentLabel}</th>
            {showPerPiece && <th className="px-5 py-2 text-right font-bold">Custo por peça</th>}
          </tr>
        </thead>
        <tbody className="tabular-nums">
          {rows.map((row) => (
            <tr key={row.key} className="border-b border-line last:border-0">
              <td className="px-5 py-2 font-bold">{row.name}</td>
              <td className={clsx('px-3 py-2 text-right', toCents(row.amount) < 0 && 'text-red-700')}>{money(row.amount)}</td>
              <td className="px-3 py-2 text-right text-muted">{pct(percentOf(row.amount, base))}</td>
              {showPerPiece && <td className="px-5 py-2 text-right text-muted">{money(perPiece(row.amount, pieces))}</td>}
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t-2 border-ink/20">
            <td className="px-5 py-2 font-extrabold">{totalLabel}</td>
            <td className="px-3 py-2 text-right font-extrabold tabular-nums">{money(total)}</td>
            <td className="px-3 py-2 text-right text-muted tabular-nums">{percentBase ? pct(percentOf(total, percentBase)) : ''}</td>
            {showPerPiece && <td className="px-5 py-2 text-right font-bold tabular-nums">{money(perPiece(total, pieces))}</td>}
          </tr>
        </tfoot>
      </table>
    </div>
  )
}

const MonthsView = ({ months, production, onOpen }: { months: ClosingMonth[]; production: ProductionMonth[]; onOpen: (month: string) => void }) => {
  // Os meses do começo sem nada (antes da planilha e do sistema) não entram.
  const first = months.findIndex((month) => toCents(month.inflow) !== 0 || toCents(month.outflow) !== 0)
  const shown = first === -1 ? [] : months.slice(first)
  if (shown.length === 0) return <p className="card rounded-3xl p-5 text-sm text-muted">Nenhum mês com movimento neste período.</p>
  const rows = shown.map((month) => {
    const pieces = piecesOf(month, production)
    return { month, pieces, resultShare: percentOf(month.result, month.inflow) }
  })
  const totals = rows.reduce(
    (sum, row) => ({
      inflow: sum.inflow + toCents(row.month.inflow),
      outflow: sum.outflow + toCents(row.month.outflow),
      profit: sum.profit + toCents(row.month.profit),
      result: sum.result + toCents(row.month.result),
      pieces: sum.pieces + (row.pieces ?? 0),
    }),
    { inflow: 0, outflow: 0, profit: 0, result: 0, pieces: 0 }
  )

  return (
    <>
      <div className="grid gap-6 xl:grid-cols-2">
        <section className="card min-w-0 rounded-3xl p-5">
          <h2 className="text-sm font-extrabold tracking-wider uppercase">Resultado de cada mês</h2>
          <p className="mb-3 text-xs text-muted">Entradas menos saídas (a geração de caixa). Azul acima de zero, vermelho abaixo. Clique num mês para abrir.</p>
          <MonthBars
            signed
            formatTick={shortMoney}
            onPick={onOpen}
            bars={rows.map((row) => ({
              key: row.month.month,
              label: monthShort(row.month.month),
              value: toCents(row.month.result) / 100,
              title: money(row.month.result),
              lines: [`entradas ${money(row.month.inflow)}`, `saídas ${money(row.month.outflow)}`, `lucro distribuído ${money(row.month.profit)}`],
            }))}
          />
        </section>
        <section className="card min-w-0 rounded-3xl p-5">
          <h2 className="text-sm font-extrabold tracking-wider uppercase">Peças entregues por mês</h2>
          <p className="mb-3 text-xs text-muted">Os pedidos que saíram da fábrica (nos meses da planilha, as peças dela).</p>
          <MonthBars
            formatTick={(value) => int(Math.round(value))}
            onPick={onOpen}
            bars={rows.map((row) => ({
              key: row.month.month,
              label: monthShort(row.month.month),
              value: row.pieces ?? 0,
              title: row.pieces === null ? 'sem peças' : `${int(row.pieces)} peças`,
              lines: row.pieces ? [`ticket médio ${money(perPiece(row.month.inflow, row.pieces))} por peça`, `custo ${money(perPiece(row.month.costs, row.pieces))} por peça`] : [],
            }))}
          />
        </section>
      </div>

      <section className="card mt-6 rounded-3xl p-5">
        <h2 className="mb-3 text-sm font-extrabold tracking-wider uppercase">Valores mensais</h2>
        <div className="scroll-thin -mx-5 overflow-x-auto">
          <table className="w-full min-w-[900px] text-left text-sm">
            <thead className="text-[11px] tracking-wider text-muted uppercase">
              <tr className="border-b border-line">
                <th className="px-5 py-2 font-bold">Mês</th>
                <th className="px-3 py-2 text-right font-bold">Saídas</th>
                <th className="px-3 py-2 text-right font-bold">Entradas</th>
                <th className="px-3 py-2 text-right font-bold">Resultado %</th>
                <th className="px-3 py-2 text-right font-bold">Lucro distribuído</th>
                <th className="px-3 py-2 text-right font-bold">Caixa gerado + lucro</th>
                <th className="px-3 py-2 text-right font-bold">Peças</th>
                <th className="px-3 py-2 text-right font-bold">Ticket médio</th>
                <th className="px-5 py-2 font-bold">De onde</th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {[...rows].reverse().map(({ month, pieces, resultShare }) => (
                <tr key={month.month} onClick={() => onOpen(month.month)} className="cursor-pointer border-b border-line last:border-0 hover:bg-paper">
                  <td className="px-5 py-2 font-bold whitespace-nowrap">
                    <button type="button" onClick={() => onOpen(month.month)} className="hover:underline">
                      {monthLabel(month.month)}
                    </button>
                  </td>
                  <td className="px-3 py-2 text-right">{money(month.outflow)}</td>
                  <td className="px-3 py-2 text-right">{money(month.inflow)}</td>
                  <td className={clsx('px-3 py-2 text-right font-bold', toCents(month.result) < 0 && 'text-red-700')}>{pct(resultShare)}</td>
                  <td className="px-3 py-2 text-right">{money(month.profit)}</td>
                  <td className="px-3 py-2 text-right">{money(month.profitWithCash)}</td>
                  <td className="px-3 py-2 text-right">{pieces === null ? '—' : int(pieces)}</td>
                  <td className="px-3 py-2 text-right">{money(perPiece(month.inflow, pieces))}</td>
                  <td className="px-5 py-2 text-xs font-bold text-muted">{month.source === 'spreadsheet' ? 'planilha' : 'sistema'}</td>
                </tr>
              ))}
            </tbody>
            <tfoot className="tabular-nums">
              <tr className="border-t-2 border-ink/20 font-extrabold">
                <td className="px-5 py-2">Total</td>
                <td className="px-3 py-2 text-right">{money(fromCents(totals.outflow))}</td>
                <td className="px-3 py-2 text-right">{money(fromCents(totals.inflow))}</td>
                <td className="px-3 py-2 text-right">{pct(percentOf(fromCents(totals.result), fromCents(totals.inflow)))}</td>
                <td className="px-3 py-2 text-right">{money(fromCents(totals.profit))}</td>
                <td className="px-3 py-2 text-right">{money(fromCents(totals.profit + totals.result))}</td>
                <td className="px-3 py-2 text-right">{int(totals.pieces)}</td>
                <td className="px-3 py-2 text-right">{money(perPiece(fromCents(totals.inflow), totals.pieces))}</td>
                <td />
              </tr>
            </tfoot>
          </table>
        </div>
      </section>
    </>
  )
}
