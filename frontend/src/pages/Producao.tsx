import { clsx } from 'clsx'
import { AlertTriangle, ChevronLeft, ChevronRight, Eye, EyeOff, KanbanSquare, List, PackageCheck, Plus, RefreshCw, Search, Sheet, SlidersHorizontal, User } from 'lucide-react'
import { useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'

import { OrderCard } from '@/components/OrderCard'
import { useStageMover } from '@/components/StageMover'
import { Link, useSearchParams } from 'react-router'

import { useNewOrder } from '@/components/NewOrderContext'
import { Button, Empty, ErrorBox, Modal, PageHeader, Spinner } from '@/components/ui'
import { OrderList } from '@/pages/Pedidos'
import { Planilha } from '@/pages/Planilha'
import { int } from '@/lib/format'
import { errorMessage } from '@/lib/http'
import { useBoardPrefs } from '@/lib/board-prefs'
import { rememberOrderList } from '@/lib/order-nav'
import { useQueue, useViewer } from '@/lib/queries'
import { DELIVERED_LIST, STAGES, STAGE_META, partsOf, type Part, type Stage } from '@/lib/uniforms'

/** O que fica abaixo da lista de cards dentro da tela: o topo da coluna, o "Ver os que já saíram", a barra. */
const BELOW_LIST = 132
/** A lista de cards nunca fica mais baixa que isto, nem numa tela pequena. */
const MIN_LIST = 260

/**
 * Ir para o lado no quadro (o sócio, 18/11: "estou pesquisando um pedido e ele
 * não dá a opção de ir lateralmente"). As colunas eram mais altas que a tela,
 * então a barra de rolagem de lado ficava lá embaixo, fora da vista. Agora:
 *  - a altura das colunas cabe na tela, e a barra (mais grossa) aparece;
 *  - as setas ‹ › em cima andam de duas em duas etapas;
 *  - arrastar o fundo do quadro (fora dos cards) leva para o lado, como num mapa.
 */
const useBoardScroll = (deps: readonly unknown[]) => {
  const ref = useRef<HTMLDivElement | null>(null)
  const [height, setHeight] = useState(480)
  const [edges, setEdges] = useState({ canLeft: false, canRight: false })
  const [panning, setPanning] = useState(false)
  const start = useRef<{ x: number; left: number } | null>(null)

  useLayoutEffect(() => {
    const element = ref.current
    if (!element) return
    const measure = () => {
      const top = element.getBoundingClientRect().top + window.scrollY
      setHeight(Math.max(MIN_LIST, window.innerHeight - top - BELOW_LIST))
      setEdges({
        canLeft: element.scrollLeft > 4,
        canRight: element.scrollLeft + element.clientWidth < element.scrollWidth - 4,
      })
    }
    measure()
    element.addEventListener('scroll', measure, { passive: true })
    window.addEventListener('resize', measure)
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    if (element.firstElementChild) observer.observe(element.firstElementChild)
    return () => {
      element.removeEventListener('scroll', measure)
      window.removeEventListener('resize', measure)
      observer.disconnect()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)

  const by = (direction: 1 | -1) => {
    const element = ref.current
    if (!element) return
    // Duas colunas (w-72 + o espaço entre elas) por clique.
    element.scrollBy({ left: direction * 2 * (288 + 16), behavior: 'smooth' })
  }

  const pan = {
    onPointerDown: (event: React.PointerEvent<HTMLDivElement>) => {
      if (event.button !== 0 || event.pointerType !== 'mouse') return
      const target = event.target as HTMLElement
      // O card arrasta para mudar de etapa; link, botão e campo fazem o deles.
      if (target.closest('[draggable="true"], a, button, input, select, textarea, label')) return
      start.current = { x: event.clientX, left: ref.current?.scrollLeft ?? 0 }
    },
    onPointerMove: (event: React.PointerEvent<HTMLDivElement>) => {
      const from = start.current
      const element = ref.current
      if (!from || !element) return
      const moved = event.clientX - from.x
      if (!panning && Math.abs(moved) < 6) return
      if (!panning) {
        setPanning(true)
        element.setPointerCapture(event.pointerId)
      }
      element.scrollLeft = from.left - moved
    },
    onPointerUp: (event: React.PointerEvent<HTMLDivElement>) => {
      start.current = null
      if (panning) ref.current?.releasePointerCapture(event.pointerId)
      setPanning(false)
    },
    onPointerCancel: () => {
      start.current = null
      setPanning(false)
    },
  }

  return { ref, height, ...edges, by, pan, panning }
}

/**
 * O quadro da fábrica: uma coluna por etapa, o pedido anda arrastando.
 * Pede a fila inteira de uma vez (até 500), como o quadro do Aeris.
 */
const Board = () => {
  const [search, setSearch] = useState('')
  const [mine, setMine] = useState(false)
  const [lateOnly, setLateOnly] = useState(false)
  const deferred = useDeferredValue(search.trim())
  const viewer = useViewer().data

  const queue = useQueue({
    search: deferred === '' ? undefined : deferred,
    mine: mine ? 'true' : undefined,
    late: lateOnly ? 'true' : undefined,
    pageSize: 500,
    sort: 'dispatchDate',
    direction: 'asc',
  })
  const mover = useStageMover()
  const [dragOver, setDragOver] = useState<Stage | null>(null)
  const { prefs, update } = useBoardPrefs()
  const [customizing, setCustomizing] = useState(false)
  const scroll = useBoardScroll([queue.data === undefined, prefs.hidden.length, prefs.collapseEmpty, prefs.compact])

  // Um card por leva (F230): o pedido dividido aparece em cada etapa em que tem peça.
  const columns = useMemo(() => {
    const map = new Map<Stage, Part[]>(STAGES.map((stage) => [stage, []]))
    for (const order of queue.data?.items ?? []) {
      for (const part of partsOf(order)) map.get(part.stage)?.push(part)
    }
    return map
  }, [queue.data])

  // As setas da ficha andam coluna por coluna, de cima para baixo, como o
  // quadro mostra (o pedido dividido entra uma vez, na primeira leva).
  useEffect(() => {
    if (!queue.data) return
    const seen = new Set<string>()
    const ordered: Part['order'][] = []
    for (const stage of STAGES) {
      if (prefs.hidden.includes(stage)) continue
      for (const part of columns.get(stage) ?? []) {
        if (seen.has(part.order.id)) continue
        seen.add(part.order.id)
        ordered.push(part.order)
      }
    }
    rememberOrderList(ordered)
  }, [columns, prefs.hidden, queue.data])

  const openNewOrder = useNewOrder()
  const late = queue.data?.items.filter((order) => order.late).length ?? 0
  const filtered = deferred !== '' || mine || lateOnly
  const byKey = (key: string) => {
    for (const order of queue.data?.items ?? []) {
      const found = partsOf(order).find((part) => part.key === key)
      if (found) return found
    }
    return undefined
  }
  const drop = (key: string, stage: Stage) => {
    const part = byKey(key)
    if (part) mover.requestMove(part.order, stage, part.batch)
  }

  return (
    <div>
      {queue.data && (
        <div className="mb-4 flex flex-wrap items-center gap-2 text-sm font-bold">
          <span className="rounded-full bg-ink px-3 py-1 text-white">
            {int(queue.data.total)} pedidos
          </span>
          <span className="rounded-full bg-lime px-3 py-1 text-ink">
            {int(queue.data.pieces)} peças
          </span>
          {late > 0 && (
            <button
              type="button"
              onClick={() => setLateOnly(true)}
              className="inline-flex items-center gap-1 rounded-full bg-red-600 px-3 py-1 text-white"
            >
              <AlertTriangle className="h-3.5 w-3.5" /> {late} atrasados
            </button>
          )}
          <button
            type="button"
            onClick={() => void queue.refetch()}
            className="ml-1 inline-flex items-center gap-1 text-xs font-bold text-muted hover:text-ink"
            title="O quadro também se atualiza sozinho a cada 30 segundos"
          >
            <RefreshCw className={clsx('h-3.5 w-3.5', queue.isFetching && 'animate-spin')} /> Atualizar
          </button>
        </div>
      )}

      <div className="mb-5 flex flex-wrap items-center gap-2">
        <div className="relative w-full max-w-xs">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Número ou cliente"
            className="field pl-9"
          />
        </div>
        <Toggle on={mine} onClick={() => setMine((value) => !value)}>
          <User className="h-3.5 w-3.5" /> Minha fila
          {viewer && !viewer.manages && viewer.functions.length === 0 && ' (sem função)'}
        </Toggle>
        <Toggle on={lateOnly} onClick={() => setLateOnly((value) => !value)}>
          <AlertTriangle className="h-3.5 w-3.5" /> Só atrasados
        </Toggle>
        <Toggle on={prefs.hidden.length > 0 || prefs.collapseEmpty || prefs.compact} onClick={() => setCustomizing(true)}>
          <SlidersHorizontal className="h-3.5 w-3.5" /> Personalizar quadro
        </Toggle>
      </div>

      {mover.lastError && (
        <div className="mb-4">
          <ErrorBox message={mover.lastError} onRetry={mover.clearError} />
        </div>
      )}

      {queue.isPending && <Spinner label="Carregando a fila…" />}
      {queue.isError && (
        <ErrorBox message={errorMessage(queue.error)} onRetry={() => void queue.refetch()} />
      )}

      {queue.data?.total === 0 && !filtered && (
        <Empty title="A fila está vazia">
          <p>Todo pedido novo entra aqui na etapa Atendimento e vai andando até Pronto.</p>
{openNewOrder && (
          <Button variant="lime" className="mt-4" icon={<Plus className="h-4 w-4" />} onClick={() => openNewOrder()}>
            Criar o primeiro pedido
          </Button>
)}
        </Empty>
      )}

      {queue.data && (queue.data.total > 0 || filtered) && (
        <div className="mb-3 flex items-center gap-3">
          <p className="flex-1 text-xs font-semibold text-muted">
            Para mudar a etapa, <strong className="text-ink">arraste o card</strong> para outra coluna ou use o
            botão preto no pé do card. Clique no card para abrir a ficha.
          </p>
          {(scroll.canLeft || scroll.canRight) && (
            <div className="flex shrink-0 items-center gap-1.5">
              <span className="hidden text-xs font-bold text-muted sm:inline">Ver as outras etapas</span>
              <button
                type="button"
                onClick={() => scroll.by(-1)}
                disabled={!scroll.canLeft}
                aria-label="Etapas anteriores"
                title="Etapas anteriores"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-ink text-lime transition hover:bg-ink/85 disabled:bg-black/10 disabled:text-muted"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={() => scroll.by(1)}
                disabled={!scroll.canRight}
                aria-label="Próximas etapas"
                title="Próximas etapas"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-ink text-lime transition hover:bg-ink/85 disabled:bg-black/10 disabled:text-muted"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </div>
          )}
        </div>
      )}

      {queue.data && prefs.hidden.length > 0 && (() => {
        const hiddenCount = prefs.hidden.reduce((sum, stage) => sum + (columns.get(stage)?.length ?? 0), 0)
        return (
          <p className="mb-3 inline-flex flex-wrap items-center gap-2 rounded-full bg-black/[0.05] px-3 py-1.5 text-xs font-semibold">
            <EyeOff className="h-3.5 w-3.5" />
            {prefs.hidden.length} etapa(s) oculta(s) neste navegador{hiddenCount > 0 ? `, com ${String(hiddenCount)} pedido(s)` : ''}.
            <button type="button" className="font-bold underline" onClick={() => update({ hidden: [] })}>Mostrar todas</button>
          </p>
        )
      })()}

      {queue.data && (queue.data.total > 0 || filtered) && (
        <div
          ref={scroll.ref}
          {...scroll.pan}
          className={clsx('scroll-board -mx-4 overflow-x-auto px-4 pb-3 sm:-mx-8 sm:px-8', scroll.panning && 'cursor-grabbing select-none')}
          style={{ '--board-h': `${String(scroll.height)}px` } as React.CSSProperties}
        >
          <div className="flex min-w-max gap-4">
            {STAGES.filter((stage) => !prefs.hidden.includes(stage)).map((stage) => {
              const meta = STAGE_META[stage]
              const Icon = meta.icon
              const parts = columns.get(stage) ?? []
              const pieces = parts.reduce((sum, part) => sum + part.total, 0)
              if (prefs.collapseEmpty && parts.length === 0) {
                // Recolhida, mas ainda recebe um card arrastado.
                return (
                  <section
                    key={stage}
                    title={`${meta.label} — vazia`}
                    onDragOver={(event) => {
                      event.preventDefault()
                      setDragOver(stage)
                    }}
                    onDragLeave={() => setDragOver((current) => (current === stage ? null : current))}
                    onDrop={(event) => {
                      event.preventDefault()
                      setDragOver(null)
                      drop(event.dataTransfer.getData('text/part-key'), stage)
                    }}
                    className={clsx(
                      'flex w-12 shrink-0 flex-col items-center gap-3 rounded-3xl py-3 transition',
                      dragOver === stage ? 'bg-lime/40 ring-2 ring-ink' : 'bg-black/[0.04]'
                    )}
                  >
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-ink text-lime"><Icon className="h-3.5 w-3.5" /></span>
                    <span className="text-xs font-extrabold tracking-wide uppercase [writing-mode:vertical-rl]">{meta.label}</span>
                    {stage === 'pronto' && (
                      <Link
                        to={DELIVERED_LIST}
                        title="Ver os que já saíram"
                        aria-label="Ver os que já saíram"
                        className="flex h-7 w-7 items-center justify-center rounded-full text-muted transition hover:bg-white hover:text-ink"
                      >
                        <PackageCheck className="h-4 w-4" />
                      </Link>
                    )}
                  </section>
                )
              }
              return (
                <section
                  key={stage}
                  onDragOver={(event) => {
                    event.preventDefault()
                    setDragOver(stage)
                  }}
                  onDragLeave={() => setDragOver((current) => (current === stage ? null : current))}
                  onDrop={(event) => {
                    event.preventDefault()
                    setDragOver(null)
                    drop(event.dataTransfer.getData('text/part-key'), stage)
                  }}
                  className={clsx(
                    'flex w-72 shrink-0 flex-col rounded-3xl p-2 transition',
                    dragOver === stage ? 'bg-lime/40 ring-2 ring-ink' : 'bg-black/[0.04]',
                    stage === 'pronto' && dragOver !== stage && 'bg-lime/15'
                  )}
                >
                  <header className="flex items-center justify-between px-2 pt-1.5 pb-3" title={meta.what}>
                    <div className="flex items-center gap-2">
                      <span
                        className={clsx(
                          'flex h-7 w-7 items-center justify-center rounded-full',
                          stage === 'pronto' ? 'bg-lime text-ink' : 'bg-ink text-lime'
                        )}
                      >
                        <Icon className="h-3.5 w-3.5" />
                      </span>
                      <h2 className="text-sm font-extrabold tracking-wide uppercase">{meta.label}</h2>
                    </div>
                    <div className="text-right leading-tight">
                      <span className="block text-sm font-extrabold">{parts.length}</span>
                      <span className="block text-[10px] font-semibold text-muted">{int(pieces)} pç</span>
                    </div>
                  </header>
                  <div className="scroll-thin flex max-h-[var(--board-h)] min-h-24 flex-col gap-2 overflow-y-auto px-0.5 pb-1">
                    {parts.map((part) => (
                      <OrderCard
                        key={part.key}
                        order={part.order}
                        part={part}
                        compact={prefs.compact}
                        mockup={prefs.mockups}
                        draggable
                        moving={mover.isMoving(part.order.id)}
                        onAdvance={(to) => mover.requestMove(part.order, to, part.batch)}
                      />
                    ))}
                    {parts.length === 0 && (
                      <p className="px-2 py-6 text-center text-xs font-semibold text-muted">Nada aqui</p>
                    )}
                  </div>
                  {stage === 'pronto' && (
                    // Quem sai da fábrica some do quadro; a lista dos entregues guarda (F462).
                    <Link
                      to={DELIVERED_LIST}
                      className="mx-2 mt-2 inline-flex items-center gap-1 self-start text-xs font-bold text-muted underline-offset-2 hover:text-ink hover:underline"
                    >
                      <PackageCheck className="h-3.5 w-3.5" /> Ver os que já saíram
                    </Link>
                  )}
                </section>
              )
            })}
          </div>
        </div>
      )}
      {mover.dialog}

      <Modal
        open={customizing}
        title="Personalizar quadro"
        onClose={() => setCustomizing(false)}
        footer={<Button variant="ink" onClick={() => setCustomizing(false)}>Fechar</Button>}
      >
        <p className="mb-4 text-sm text-muted">
          Vale só para você, neste navegador. Cada pessoa monta o quadro do jeito que trabalha — o operador da costura
          pode esconder a Arte, por exemplo.
        </p>
        <span className="label">Etapas visíveis</span>
        <ul className="mb-5 divide-y divide-line rounded-2xl border border-line">
          {STAGES.map((stage) => {
            const meta = STAGE_META[stage]
            const Icon = meta.icon
            const visible = !prefs.hidden.includes(stage)
            return (
              <li key={stage}>
                <button
                  type="button"
                  onClick={() =>
                    update({ hidden: visible ? [...prefs.hidden, stage] : prefs.hidden.filter((s) => s !== stage) })
                  }
                  className={clsx('flex w-full items-center gap-3 px-4 py-2.5 text-left', !visible && 'opacity-50')}
                >
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-ink text-lime"><Icon className="h-3.5 w-3.5" /></span>
                  <span className="flex-1 text-sm font-bold">{meta.label}</span>
                  <span className="text-xs font-semibold text-muted">{columns.get(stage)?.length ?? 0} pedidos</span>
                  {visible ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                </button>
              </li>
            )
          })}
        </ul>
        <label className="mb-2 flex items-center gap-2 text-sm font-semibold">
          <input type="checkbox" className="h-4 w-4 accent-ink" checked={prefs.collapseEmpty} onChange={(e) => update({ collapseEmpty: e.target.checked })} />
          Recolher colunas vazias (continuam recebendo cards arrastados)
        </label>
        <label className="flex items-center gap-2 text-sm font-semibold">
          <input type="checkbox" className="h-4 w-4 accent-ink" checked={prefs.compact} onChange={(e) => update({ compact: e.target.checked })} />
          Cards compactos (cabem mais pedidos na tela)
        </label>
        <label className="mt-2 flex items-center gap-2 text-sm font-semibold">
          <input type="checkbox" className="h-4 w-4 accent-ink" checked={prefs.mockups} onChange={(e) => update({ mockups: e.target.checked })} />
          Mostrar o mockup do pedido no card
        </label>
      </Modal>
    </div>
  )
}

const Toggle = ({
  on,
  onClick,
  children,
}: {
  on: boolean
  onClick: () => void
  children: React.ReactNode
}) => (
  <button
    type="button"
    onClick={onClick}
    aria-pressed={on}
    className={clsx(
      'inline-flex h-10 items-center gap-1.5 rounded-full border px-4 text-xs font-bold transition',
      on ? 'border-ink bg-ink text-lime' : 'border-line bg-white text-ink hover:border-ink/40'
    )}
  >
    {children}
  </button>
)

type View = 'quadro' | 'lista' | 'planilha'

const readView = (): View => {
  try {
    const saved = localStorage.getItem('4play.producao.vista')
    return saved === 'lista' || saved === 'planilha' ? saved : 'quadro'
  } catch {
    return 'quadro'
  }
}

/**
 * Pedidos e produção: a mesma fila em quadro (chão de fábrica) ou lista
 * (escritório). A escolha fica lembrada neste navegador.
 */
export const ProducaoPage = () => {
  const [params, setParams] = useSearchParams()
  const openNewOrder = useNewOrder()
  const view: View = (params.get('vista') as View | null) ?? readView()

  const choose = (next: View) => {
    try {
      localStorage.setItem('4play.producao.vista', next)
    } catch {
      /* navegador sem armazenamento: só não lembra */
    }
    setParams(next === 'quadro' ? {} : { vista: next }, { replace: true })
  }

  return (
    <div>
      <div className="no-print">
      <PageHeader
        kicker="Fila de produção"
        title="Pedidos"
        actions={
          <>
            <div className="flex rounded-full bg-black/[0.06] p-1" role="tablist" aria-label="Como ver os pedidos">
              {(
                [
                  ['quadro', 'Quadro', KanbanSquare],
                  ['lista', 'Lista', List],
                  ['planilha', 'Planilha', Sheet],
                ] as const
              ).map(([key, label, Icon]) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={view === key}
                  onClick={() => choose(key)}
                  className={clsx(
                    'inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-extrabold transition',
                    view === key ? 'bg-white text-ink shadow' : 'text-muted hover:text-ink'
                  )}
                >
                  <Icon className="h-4 w-4" /> {label}
                </button>
              ))}
            </div>
{openNewOrder && (
            <Button variant="lime" icon={<Plus className="h-4 w-4" strokeWidth={3} />} onClick={() => openNewOrder()}>
              Novo pedido
            </Button>
)}
          </>
        }
      />
      </div>
      {view === 'quadro' ? <Board /> : view === 'lista' ? <OrderList /> : <Planilha />}
    </div>
  )
}
