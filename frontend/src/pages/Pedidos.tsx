import { clsx } from 'clsx'
import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  PackageCheck,
  Search,
} from 'lucide-react'
import { useDeferredValue, useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'

import { DispatchChip } from '@/components/OrderCard'
import { Badge, Button, Empty, ErrorBox, Spinner } from '@/components/ui'
import { day, int, money } from '@/lib/format'
import { errorMessage } from '@/lib/http'
import { useAccess } from '@/lib/access'
import { rememberOrderList } from '@/lib/order-nav'
import { useQueue } from '@/lib/queries'
import {
  ART_STATUS_META,
  PAYMENT_MARK_META,
  STAGES,
  STAGE_META,
  logisticsText,
  orderCity,
  orderRef,
  type Stage,
  totalWithFreight,
  fabricLabel,
} from '@/lib/uniforms'

type Sort =
  | 'dispatchDate'
  | 'number'
  | 'customer'
  | 'total'
  | 'stage'
  | 'pieces'
  | 'closedAt'

const PAGE_SIZE = 50

/** O que a lista mostra: a fila, os rascunhos ou os que já saíram (F462). */
type Showing = 'fila' | 'rascunhos' | 'entregues'

const SHOWING: readonly (readonly [Showing, string])[] = [
  ['fila', 'Na fila'],
  ['rascunhos', 'Rascunhos'],
  ['entregues', 'Entregues'],
]

const showingOf = (value: string | null): Showing =>
  value === 'rascunhos' || value === 'entregues' ? value : 'fila'

/** A fila começa pelo despacho mais perto; os entregues, pelo último que saiu. */
const startingSort = (
  showing: Showing
): { sort: Sort; direction: 'asc' | 'desc' } =>
  showing === 'entregues'
    ? { sort: 'closedAt', direction: 'desc' }
    : { sort: 'dispatchDate', direction: 'asc' }

/**
 * A fila em tabela — a outra cara do quadro, com ordenação e paginação. Mostra
 * também os rascunhos e os pedidos que já saíram (despachados ou retirados).
 * A escolha fica na URL (`mostrar`): voltar de um pedido entregue cai de novo
 * nos entregues.
 */
export const OrderList = () => {
  const navigate = useNavigate()
  const { seeMoney } = useAccess()
  const [params, setParams] = useSearchParams()
  const showing = showingOf(params.get('mostrar'))
  const delivered = showing === 'entregues'
  const [search, setSearch] = useState('')
  const [stage, setStage] = useState<Stage | ''>('')
  const [late, setLate] = useState(false)
  const [sort, setSort] = useState<Sort>(() => startingSort(showing).sort)
  const [direction, setDirection] = useState<'asc' | 'desc'>(
    () => startingSort(showing).direction
  )
  const [page, setPage] = useState(1)
  const deferred = useDeferredValue(search.trim())

  const show = (next: Showing) => {
    if (next === showing) return
    setParams(
      (current) => {
        const updated = new URLSearchParams(current)
        if (next === 'fila') updated.delete('mostrar')
        else updated.set('mostrar', next)
        return updated
      },
      { replace: true }
    )
    const start = startingSort(next)
    setSort(start.sort)
    setDirection(start.direction)
    setPage(1)
  }

  const queue = useQueue({
    search: deferred || undefined,
    // Quem já saiu não está em etapa nem atrasado: esses filtros são da fila.
    stages: delivered ? undefined : stage || undefined,
    drafts: showing === 'rascunhos' ? 'true' : undefined,
    delivered: delivered ? 'true' : undefined,
    late: !delivered && late ? 'true' : undefined,
    sort,
    direction,
    page,
    pageSize: PAGE_SIZE,
  })

  const pages = queue.data
    ? Math.max(1, Math.ceil(queue.data.total / PAGE_SIZE))
    : 1

  // As setas da ficha andam na ordem desta página da lista.
  useEffect(() => {
    if (queue.data) rememberOrderList(queue.data.items)
  }, [queue.data])

  const header = (key: Sort, label: string, className?: string) => (
    <th className={clsx('px-3 py-3 font-bold', className)}>
      <button
        type="button"
        className="inline-flex items-center gap-1 hover:text-ink"
        onClick={() => {
          if (sort === key)
            setDirection((value) => (value === 'asc' ? 'desc' : 'asc'))
          else {
            setSort(key)
            setDirection('asc')
          }
          setPage(1)
        }}
      >
        {label}
        {sort === key &&
          (direction === 'asc' ? (
            <ArrowUp className="h-3 w-3" />
          ) : (
            <ArrowDown className="h-3 w-3" />
          ))}
      </button>
    </th>
  )

  return (
    <div>
      {queue.data && (
        <p className="mb-3 text-sm font-semibold text-muted">
          {int(queue.data.total)}{' '}
          {queue.data.total === 1 ? 'pedido' : 'pedidos'}
          {delivered && (queue.data.total === 1 ? ' entregue' : ' entregues')}{' '}
          · {int(queue.data.pieces)} peças no filtro
        </p>
      )}

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div
          className="flex rounded-full bg-black/[0.06] p-1"
          role="tablist"
          aria-label="Quais pedidos mostrar"
        >
          {SHOWING.map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={showing === key}
              onClick={() => show(key)}
              className={clsx(
                'rounded-full px-4 py-1.5 text-xs font-extrabold transition',
                showing === key
                  ? 'bg-white text-ink shadow'
                  : 'text-muted hover:text-ink'
              )}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="relative w-full max-w-xs">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            value={search}
            onChange={(event) => {
              setSearch(event.target.value)
              setPage(1)
            }}
            placeholder="Número ou cliente"
            className="field pl-9"
          />
        </div>
        {!delivered && (
          <>
            <select
              value={stage}
              onChange={(event) => {
                setStage(event.target.value as Stage | '')
                setPage(1)
              }}
              className="field w-auto"
            >
              <option value="">Todas as etapas</option>
              {STAGES.map((value) => (
                <option key={value} value={value}>
                  {STAGE_META[value].label}
                  {queue.data?.byStage[value] !== undefined
                    ? ` (${String(queue.data.byStage[value])})`
                    : ''}
                </option>
              ))}
            </select>
            <label className="inline-flex items-center gap-2 rounded-full border border-line bg-white px-4 py-2 text-xs font-bold">
              <input
                type="checkbox"
                checked={late}
                onChange={(e) => {
                  setLate(e.target.checked)
                  setPage(1)
                }}
                className="accent-ink"
              />
              Só atrasados
            </label>
          </>
        )}
      </div>

      {delivered && (
        <p className="mb-3 text-xs font-semibold text-muted">
          Os pedidos despachados ou retirados, do último que saiu para o
          primeiro. A ficha abre só para consulta.
        </p>
      )}

      {queue.isPending && <Spinner />}
      {queue.isError && (
        <ErrorBox
          message={errorMessage(queue.error)}
          onRetry={() => void queue.refetch()}
        />
      )}
      {queue.data?.items.length === 0 &&
        (delivered ? (
          <Empty title="Nenhum pedido entregue">
            {deferred
              ? 'Nenhum pedido que já saiu com essa busca.'
              : 'Quando um pedido for despachado ou retirado, ele aparece aqui.'}
          </Empty>
        ) : (
          <Empty title="Nenhum pedido">Nada na fila com esses filtros.</Empty>
        ))}

      {queue.data && queue.data.items.length > 0 && (
        <div className="card overflow-hidden">
          <div className="scroll-thin overflow-x-auto">
            <table className="w-full min-w-[1180px] text-left text-sm">
              <thead className="bg-ink text-[11px] tracking-wider text-white/70 uppercase">
                <tr>
                  {header('number', 'Pedido')}
                  {header('customer', 'Cliente')}
                  {delivered
                    ? header('closedAt', 'Saiu em')
                    : header('stage', 'Etapa')}
                  <th className="px-3 py-3 font-bold">Arte</th>
                  {header(
                    'dispatchDate',
                    delivered ? 'Despacho previsto' : 'Despacho'
                  )}
                  {header('pieces', 'Peças', 'text-right')}
                  {seeMoney && header('total', 'Valor', 'text-right')}
                  {seeMoney && <th className="px-3 py-3 font-bold">Pago</th>}
                  <th className="px-3 py-3 font-bold">Tecido</th>
                  <th className="px-3 py-3 font-bold">Logística</th>
                  <th className="px-3 py-3 font-bold">Designer</th>
                </tr>
              </thead>
              <tbody>
                {queue.data.items.map((order) => {
                  const Icon = STAGE_META[order.stage].icon
                  return (
                    <tr
                      key={order.id}
                      onClick={() => void navigate(`/pedidos/${order.id}`)}
                      className={clsx(
                        'cursor-pointer border-t border-line transition hover:bg-lime-50',
                        order.late && 'bg-red-50/60'
                      )}
                    >
                      <td className="px-3 py-3 font-extrabold">
                        {orderRef(order)}
                      </td>
                      <td className="min-w-[220px] px-3 py-3">
                        <p className="font-bold">{order.customerName}</p>
                        {orderCity(order) && (
                          <p className="text-xs text-muted">
                            {orderCity(order)}
                          </p>
                        )}
                      </td>
                      <td className="px-3 py-3">
                        {delivered ? (
                          <span className="inline-flex items-center gap-1.5 font-semibold whitespace-nowrap">
                            <PackageCheck className="h-4 w-4 text-lime-700" />{' '}
                            {day(order.closedAt)}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 font-semibold">
                            <Icon className="h-4 w-4" />{' '}
                            {STAGE_META[order.stage].label}
                          </span>
                        )}
                        {!delivered && order.batches.length > 0 && (
                          <span className="block text-[11px] font-semibold text-muted">
                            +{' '}
                            {order.batches
                              .map(
                                (batch) =>
                                  `leva ${String(batch.number)} em ${STAGE_META[batch.stage].label}`
                              )
                              .join(', ')}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-3">
                        <Badge tone={ART_STATUS_META[order.artStatus].tone}>
                          {ART_STATUS_META[order.artStatus].label}
                        </Badge>
                      </td>
                      <td className="px-3 py-3">
                        {delivered ? (
                          // Já saiu: o "Sai em" e o "Atrasado" não dizem mais nada.
                          <span className="text-xs font-semibold whitespace-nowrap text-muted">
                            {day(order.dispatchDate)}
                          </span>
                        ) : (
                          <DispatchChip order={order} />
                        )}
                      </td>
                      <td className="px-3 py-3 text-right font-bold">
                        {int(order.pieces)}
                      </td>
                      {seeMoney && (
                        <td className="px-3 py-3 text-right">
                          <p className="font-bold">
                            {money(totalWithFreight(order))}
                          </p>
                          {order.ticketPerPiece && (
                            <p className="text-[11px] text-muted">
                              {money(order.ticketPerPiece)}/pç
                            </p>
                          )}
                        </td>
                      )}
                      {seeMoney && (
                        <td className="px-3 py-3">
                          <p className="text-xs font-semibold">
                            {money(order.paidAmount)}
                          </p>
                          {order.paymentMark === 'cortesia' && (
                            <Badge tone={PAYMENT_MARK_META.cortesia.tone}>
                              Cortesia
                            </Badge>
                          )}
                        </td>
                      )}
                      <td className="px-3 py-3">
                        {fabricLabel(order) ?? '?'}
                      </td>
                      <td className="px-3 py-3">
                        {logisticsText(order.logistics)}
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        {order.designerName ?? '—'}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <footer className="flex items-center justify-between border-t border-line px-4 py-3 text-sm">
            <span className="font-semibold text-muted">
              Página {page} de {pages}
            </span>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="outline"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
              >
                <ChevronLeft className="h-4 w-4" /> Anterior
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={page >= pages}
                onClick={() => setPage((p) => p + 1)}
              >
                Próxima <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </footer>
        </div>
      )}
    </div>
  )
}
