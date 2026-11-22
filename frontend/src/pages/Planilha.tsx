import type { ProductionQueueResponseType } from '@/contracts/aeris/uniforms.ts'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { clsx } from 'clsx'
import { Check, Columns3, FileStack, Printer, Search } from 'lucide-react'
import {
  useDeferredValue,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { useNavigate } from 'react-router'

import { saveOrderMarks } from '@/api/uniforms'
import { useStageMover } from '@/components/StageMover'
import { Button, ErrorBox, Modal, Spinner } from '@/components/ui'
import { useAccess } from '@/lib/access'
import { money } from '@/lib/format'
import { linesText } from '@/lib/order-lines'
import { eventsFirst, rememberOrderList } from '@/lib/order-nav'
import { keys, useQueue, useViewer } from '@/lib/queries'
import {
  STAGES,
  STAGE_META,
  canWork,
  logisticsText,
  orderCity,
  type Order,
  type Stage,
  type UniformFunction,
  totalWithFreight,
  fabricLabel,
} from '@/lib/uniforms'
import { errorMessage } from '@/lib/http'

/**
 * A FILA DE PRODUÇÃO como a planilha da 4Play: as mesmas colunas, na mesma
 * ordem e com os mesmos nomes — só que alimentada pelo que o atendimento, a
 * arte e a produção lançam no sistema. Na tela vão todas as colunas; na
 * impressão, só as escolhidas (o padrão é a folha que a fábrica imprime).
 */

type Col = {
  key: string
  label: ReactNode
  print: boolean
  /** Coluna de dinheiro: só para quem vê valores. */
  money?: boolean
  className?: string
  cell: (o: Order, dados: string) => ReactNode
}

const SIM = (
  <span className="rounded bg-red-600 px-1.5 py-0.5 text-[10px] font-extrabold text-white">
    SIM
  </span>
)
const NAO = <span className="text-[11px] font-bold text-ink/60">NÃO</span>
const OK = (
  <span className="rounded bg-emerald-600 px-1.5 py-0.5 text-[10px] font-extrabold text-white">
    OK
  </span>
)
const VAZIO = <span className="text-ink/30">—</span>

const DESIGNER_TONES = [
  'bg-pink-100 text-pink-800',
  'bg-violet-100 text-violet-800',
  'bg-sky-100 text-sky-800',
  'bg-amber-100 text-amber-800',
]
const tone = (name: string) =>
  DESIGNER_TONES[
    [...name].reduce((a, c) => a + c.charCodeAt(0), 0) % DESIGNER_TONES.length
  ]

const STAGE_TONE: Record<Stage, string> = {
  atendimento: 'bg-slate-100 text-slate-700',
  arte: 'bg-zinc-200 text-zinc-800',
  'iniciar-impressao': 'bg-red-100 text-red-800',
  imprimindo: 'bg-[#3b2f1e] text-amber-200',
  impresso: 'bg-sky-100 text-sky-800',
  cortando: 'bg-zinc-100 text-zinc-700',
  costurando: 'bg-emerald-100 text-emerald-800',
  embalando: 'bg-cyan-100 text-cyan-800',
  pronto: 'bg-lime text-ink',
}

const fullDate = (day: string | null) => {
  if (!day) return '—'
  const [y, m, d] = day.split('-')
  return `${String(Number(d))}/${String(Number(m))}/${y ?? ''}`
}

const COLUMNS: Col[] = [
  {
    key: 'pedido',
    label: 'PEDIDO',
    print: true,
    cell: (o) => <span className="font-extrabold">{o.number ?? 'RASC.'}</span>,
  },
  {
    key: 'cliente',
    label: 'CLIENTE',
    print: true,
    className: 'min-w-36',
    cell: (o) => <span className="font-bold uppercase">{o.customerName}</span>,
  },
  {
    key: 'cidade',
    label: 'CIDADE',
    print: true,
    cell: (o) => <span className="uppercase">{orderCity(o) ?? '—'}</span>,
  },
  {
    key: 'designer',
    label: 'DESIGNER',
    print: true,
    cell: (o) =>
      o.designerName ? (
        <span
          className={clsx(
            'rounded px-2 py-0.5 text-[11px] font-bold uppercase',
            tone(o.designerName)
          )}
        >
          {o.designerName.split(' ')[0]}
        </span>
      ) : (
        VAZIO
      ),
  },
  {
    key: 'despacho',
    label: (
      <>
        DATA DE
        <br />
        DESPACHO
      </>
    ),
    print: true,
    className: 'bg-sky-100/60 print:bg-transparent',
    cell: (o) => (
      <span
        className={clsx(
          'text-base font-extrabold whitespace-nowrap',
          o.late && 'text-red-600'
        )}
      >
        {fullDate(o.dispatchDate)}
      </span>
    ),
  },
  {
    key: 'tecido',
    label: 'TIPO TECIDO',
    print: true,
    cell: (o) =>
      o.fabricName ? (
        <span className="uppercase">{fabricLabel(o)}</span>
      ) : (
        <span className="rounded bg-ink px-2 text-white">?</span>
      ),
  },
  {
    key: 'personalizacao',
    label: (
      <>
        PERSONA
        <br />
        LIZAÇÃO
      </>
    ),
    print: true,
    cell: (o) => (o.personalized ? SIM : NAO),
  },
  {
    key: 'qtde',
    label: 'QTDE.',
    print: true,
    cell: (o) => <span className="font-bold">{o.pieces}</span>,
  },
  {
    key: 'dados',
    label: 'DADOS DO PEDIDO',
    print: true,
    className: 'min-w-72 max-w-md',
    cell: (_, dados) => (
      <span className="text-[11px] uppercase">{dados || VAZIO}</span>
    ),
  },
  {
    key: 'valor',
    label: (
      <>
        VALOR
        <br />
        FECHADO
      </>
    ),
    print: false,
    money: true,
    cell: (o) => (
      <span className="whitespace-nowrap">{money(totalWithFreight(o))}</span>
    ),
  },
  {
    key: 'sinal',
    label: (
      <>
        SINAL
        <br />
        PAGO?
      </>
    ),
    print: false,
    money: true,
    cell: (o) => {
      const paid = Number(o.paidAmount)
      if (o.paymentMark === 'cortesia')
        return (
          <span className="rounded bg-violet-200 px-1.5 text-[10px] font-extrabold text-violet-900">
            MKT
          </span>
        )
      if (
        o.paymentMark === 'total' ||
        (paid > 0 && paid >= Number(totalWithFreight(o)))
      )
        return (
          <span className="rounded bg-sky-600 px-1.5 text-[10px] font-extrabold text-white">
            100%
          </span>
        )
      if (o.paymentMark === 'sinal' || paid > 0)
        return (
          <span className="rounded bg-emerald-600 px-1.5 text-[10px] font-extrabold text-white">
            SIM
          </span>
        )
      return (
        <span className="rounded bg-orange-400 px-1.5 text-[10px] font-extrabold text-white">
          NÃO
        </span>
      )
    },
  },
  {
    key: 'tkt',
    label: (
      <>
        TKT MÉDIO/
        <br />
        PEÇA
      </>
    ),
    print: false,
    money: true,
    cell: (o) => (
      <span className="whitespace-nowrap">{money(o.ticketPerPiece)}</span>
    ),
  },
  {
    key: 'resp',
    label: 'RESP.',
    print: false,
    cell: (o) => (
      <span className="uppercase">
        {o.salespersonName?.split(' ')[0] ?? '—'}
      </span>
    ),
  },
  {
    key: 'impres',
    label: 'IMPRES.',
    print: false,
    cell: (o) =>
      o.printers.length ? (
        <span className="uppercase">
          {o.printers.map((p) => p.name).join(', ')}
        </span>
      ) : (
        VAZIO
      ),
  },
  {
    key: 'arte',
    label: (
      <>
        ARTE
        <br />
        DRIVE
      </>
    ),
    print: false,
    cell: (o) => (o.artReady ? OK : VAZIO),
  },
  {
    key: 'corel',
    label: 'COREL',
    print: false,
    cell: (o) => (o.productionFileReady ? OK : VAZIO),
  },
  {
    key: 'grade',
    label: (
      <>
        EXCEL
        <br />
        (GRADE)
      </>
    ),
    print: false,
    cell: (o) =>
      o.gradeChecked ? (
        OK
      ) : (
        <span className="rounded bg-orange-200 px-1.5 text-[10px] font-bold text-orange-900">
          FALTA
        </span>
      ),
  },
  {
    key: 'logistica',
    label: 'LOGÍSTICA',
    print: false,
    cell: (o) => (
      <span className="uppercase">{logisticsText(o.logistics)}</span>
    ),
  },
  {
    key: 'obs',
    label: 'OBSERVAÇÕES',
    print: false,
    className: 'min-w-32',
    cell: (o) => (
      <span className="text-[11px]">
        {[
          o.eventNote &&
            `${o.eventNote}${o.eventDate ? ` ${fullDate(o.eventDate)}` : ''}`,
          o.notes,
        ]
          .filter(Boolean)
          .join(' · ') || ''}
      </span>
    ),
  },
]

/**
 * As marcas do sócio (F463 do Aeris), antes do número do pedido: "só um
 * quadradinho" para o PDF de impressão, o mockup e o evento. O evento sobe
 * na tabela.
 */
type MarkKey = 'printPdf' | 'mockup' | 'event'

const MARKS: {
  key: MarkKey
  label: ReactNode
  what: string
  /** Quem marca, pela regra do Aeris (quem gerencia marca todas). */
  fn: UniformFunction
  refusal: string
}[] = [
  {
    key: 'printPdf',
    label: 'PDF',
    what: 'PDF de impressão pronto',
    fn: 'arte',
    refusal: 'Só quem faz a arte (ou gerencia) marca o PDF.',
  },
  {
    key: 'mockup',
    label: (
      <>
        MOCK
        <br />
        UP
      </>
    ),
    what: 'Mockup pronto',
    fn: 'arte',
    refusal: 'Só quem faz a arte (ou gerencia) marca o mockup.',
  },
  {
    key: 'event',
    label: (
      <>
        EVEN
        <br />
        TO
      </>
    ),
    what: 'Pedido de evento: fica no topo da Planilha',
    fn: 'atendimento',
    refusal: 'Só quem atende (ou gerencia) marca o evento.',
  },
]

/**
 * O clique grava na hora e a linha já mostra a marca (e o evento já sobe);
 * se o Aeris recusar, volta como estava e diz por quê.
 */
const useMarkToggle = () => {
  const queryClient = useQueryClient()
  const [error, setError] = useState<string | null>(null)
  const mutation = useMutation({
    mutationFn: (input: { id: string; key: MarkKey; value: boolean }) =>
      saveOrderMarks(input.id, { [input.key]: input.value }),
    onMutate: async ({ id, key, value }) => {
      setError(null)
      await queryClient.cancelQueries({ queryKey: keys.queueAll })
      const before = queryClient.getQueriesData<ProductionQueueResponseType>({
        queryKey: keys.queueAll,
      })
      queryClient.setQueriesData<ProductionQueueResponseType>(
        { queryKey: keys.queueAll },
        (page) =>
          page && {
            ...page,
            items: page.items.map((order) =>
              order.id === id ? { ...order, [key]: value } : order
            ),
          }
      )
      return { before }
    },
    onError: (failure, _input, context) => {
      for (const [key, data] of context?.before ?? [])
        queryClient.setQueryData(key, data)
      setError(errorMessage(failure))
    },
    onSettled: (_data, _failure, { id }) => {
      void queryClient.invalidateQueries({ queryKey: keys.queueAll })
      void queryClient.invalidateQueries({ queryKey: keys.order(id) })
    },
  })
  return {
    toggle: (order: Order, key: MarkKey) =>
      mutation.mutate({ id: order.id, key, value: !order[key] }),
    error,
    clearError: () => setError(null),
  }
}

const MarkBox = ({
  on,
  label,
  disabledReason,
  onToggle,
}: {
  on: boolean
  label: string
  disabledReason: string | null
  onToggle: () => void
}) => (
  <button
    type="button"
    role="checkbox"
    aria-checked={on}
    aria-label={label}
    title={disabledReason ?? label}
    disabled={disabledReason !== null}
    onClick={onToggle}
    className={clsx(
      'inline-flex h-5 w-5 items-center justify-center rounded border-2 align-middle transition print:h-4 print:w-4',
      on
        ? 'border-emerald-600 bg-emerald-600 text-white'
        : 'border-ink/30 bg-white',
      disabledReason === null
        ? on
          ? 'cursor-pointer hover:bg-emerald-700'
          : 'cursor-pointer hover:border-ink'
        : 'cursor-default opacity-60'
    )}
  >
    {on && <Check className="h-3.5 w-3.5" strokeWidth={3.5} aria-hidden />}
  </button>
)

const PRINT_KEY = '4play.planilha.impressao'
const readPrint = (): string[] => {
  try {
    const raw = localStorage.getItem(PRINT_KEY)
    if (raw) return JSON.parse(raw) as string[]
  } catch {
    /* sem armazenamento */
  }
  return [...COLUMNS.filter((c) => c.print).map((c) => c.key), 'status']
}

const MONTHS = [
  'JAN',
  'FEV',
  'MAR',
  'ABR',
  'MAI',
  'JUN',
  'JUL',
  'AGO',
  'SET',
  'OUT',
  'NOV',
  'DEZ',
]
const monthOptions = () => {
  const now = new Date()
  return [-1, 0, 1, 2].map((offset) => {
    const first = new Date(now.getFullYear(), now.getMonth() + offset, 1)
    const last = new Date(first.getFullYear(), first.getMonth() + 1, 0)
    const iso = (d: Date) =>
      `${String(d.getFullYear())}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    return {
      value: iso(first),
      from: iso(first),
      to: iso(last),
      label: `${MONTHS[first.getMonth()] ?? ''}/${String(first.getFullYear()).slice(2)}`,
    }
  })
}

export const Planilha = () => {
  const navigate = useNavigate()
  const months = useMemo(monthOptions, [])
  const [month, setMonth] = useState('')
  // A busca do Quadro e da Lista (o sócio, 11/11): número do pedido ou cliente.
  const [search, setSearch] = useState('')
  const deferred = useDeferredValue(search.trim())
  const [printCols, setPrintCols] = useState<string[]>(readPrint)
  const [choosing, setChoosing] = useState(false)
  // Os pedidos marcados para imprimir as fichas de uma vez.
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set())
  const mover = useStageMover()
  const marks = useMarkToggle()
  const viewer = useViewer().data
  const { seeMoney } = useAccess()
  const columns = COLUMNS.filter((c) => seeMoney || !c.money)
  const range = months.find((m) => m.value === month)

  const queue = useQueue({
    search: deferred === '' ? undefined : deferred,
    pageSize: 500,
    sort: 'dispatchDate',
    direction: 'asc',
    dispatchFrom: range?.from,
    dispatchTo: range?.to,
  })
  // Os itens vêm na própria fila (F220): uma chamada só, e sem preço para
  // quem não vê dinheiro. O evento em cima (o sócio, 19/11).
  const items = useMemo(
    () => eventsFirst(queue.data?.items ?? []),
    [queue.data]
  )
  // As setas da ficha andam nesta ordem (o sócio, 17/11).
  useEffect(() => {
    if (queue.data) rememberOrderList(items)
  }, [items, queue.data])
  // Só conta o que está na lista: trocar o filtro não imprime pedido escondido.
  const pickedIds = items.filter((o) => picked.has(o.id)).map((o) => o.id)
  const allPicked = items.length > 0 && pickedIds.length === items.length
  const togglePick = (id: string) =>
    setPicked((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  const printFichas = () => {
    const ids = pickedIds.length > 0 ? pickedIds : items.map((o) => o.id)
    if (ids.length > 0) void navigate(`/fichas?ids=${ids.join(',')}`)
  }

  const togglePrint = (key: string) => {
    const next = printCols.includes(key)
      ? printCols.filter((k) => k !== key)
      : [...printCols, key]
    setPrintCols(next)
    try {
      localStorage.setItem(PRINT_KEY, JSON.stringify(next))
    } catch {
      /* sem armazenamento */
    }
  }
  const hidePrint = (key: string) =>
    printCols.includes(key) ? '' : 'print:hidden'

  return (
    <div>
      <div className="no-print mb-4 flex flex-wrap items-center gap-2">
        <div className="relative w-full max-w-xs">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Número ou cliente"
            aria-label="Buscar pedido pelo número ou pelo cliente"
            className="field pl-9"
          />
        </div>
        <select
          className="field w-auto"
          value={month}
          onChange={(e) => setMonth(e.target.value)}
          aria-label="Mês de despacho"
        >
          <option value="">Todos os pedidos em aberto</option>
          {months.map((m) => (
            <option key={m.value} value={m.value}>
              Despacho em {m.label}
            </option>
          ))}
        </select>
        <Button
          variant="outline"
          icon={<Columns3 className="h-4 w-4" />}
          onClick={() => setChoosing(true)}
        >
          Colunas da impressão ({printCols.length})
        </Button>
        <Button
          variant="ink"
          icon={<Printer className="h-4 w-4" />}
          onClick={() => window.print()}
        >
          Imprimir
        </Button>
        <Button
          variant="outline"
          icon={<FileStack className="h-4 w-4" />}
          disabled={items.length === 0}
          title="Uma ficha por folha. Marque os pedidos na primeira coluna, ou imprima todas as da lista."
          onClick={printFichas}
        >
          {pickedIds.length > 0
            ? `Imprimir fichas (${String(pickedIds.length)})`
            : `Imprimir todas as fichas (${String(items.length)})`}
        </Button>
        {pickedIds.length > 0 && (
          <button
            type="button"
            className="text-xs font-bold text-muted hover:text-ink"
            onClick={() => setPicked(new Set())}
          >
            Desmarcar
          </button>
        )}
        {mover.lastError && (
          <span className="text-xs font-bold text-red-600">
            {mover.lastError}
          </span>
        )}
        {marks.error && (
          <button
            type="button"
            onClick={marks.clearError}
            className="text-left text-xs font-bold text-red-600"
            title="Fechar"
          >
            Não marcou: {marks.error}
          </button>
        )}
      </div>

      {queue.isPending && <Spinner />}
      {queue.isError && (
        <ErrorBox
          message={errorMessage(queue.error)}
          onRetry={() => void queue.refetch()}
        />
      )}

      {queue.data && (
        <div className="planilha card overflow-hidden print:rounded-none print:border-0">
          {/* Cabeçalho da folha, como o da planilha */}
          <div className="flex items-stretch border-b-2 border-ink">
            <div className="flex items-center gap-2 border-r-2 border-ink bg-lime px-4 py-2">
              <span className="text-3xl font-black text-red-600">
                {queue.data.total}
              </span>
              <span className="text-[10px] leading-tight font-extrabold">
                QTDE DE
                <br />
                PEDIDOS
              </span>
            </div>
            <h2 className="flex flex-1 items-center px-4 text-xl font-black tracking-tight uppercase sm:text-2xl">
              Fila de produção - 4 Play{range ? ` - ${range.label}` : ''}
            </h2>
          </div>
          {/* Rola aqui dentro: é assim que a linha dos nomes das colunas fica no topo. */}
          <div className="scroll-thin max-h-[calc(100dvh-6rem)] overflow-auto print:max-h-none print:overflow-visible">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="bg-paper text-[10px] font-extrabold tracking-wide print:bg-transparent">
                  <th className="no-print w-8 border border-line px-1 text-center">
                    <input
                      type="checkbox"
                      className="h-4 w-4 cursor-pointer align-middle accent-ink"
                      aria-label="Marcar todos os pedidos para imprimir as fichas"
                      title="Marcar todos para imprimir as fichas"
                      checked={allPicked}
                      onChange={() =>
                        setPicked(
                          allPicked ? new Set() : new Set(items.map((o) => o.id))
                        )
                      }
                    />
                  </th>
                  {MARKS.map((m) => (
                    <th
                      key={m.key}
                      title={m.what}
                      className={clsx(
                        'w-10 border border-line bg-emerald-50 px-1 py-1.5 text-center align-middle text-[9px] leading-tight print:bg-transparent',
                        hidePrint(m.key)
                      )}
                    >
                      {m.label}
                    </th>
                  ))}
                  {columns.map((c) => (
                    <th
                      key={c.key}
                      className={clsx(
                        'border border-line px-2 py-1.5 text-center align-middle',
                        hidePrint(c.key)
                      )}
                    >
                      {c.label}
                    </th>
                  ))}
                  <th
                    className={clsx(
                      'border border-line px-2 py-1.5 text-center',
                      hidePrint('status')
                    )}
                  >
                    STATUS
                  </th>
                </tr>
              </thead>
              <tbody>
                {items.map((o) => (
                  <tr
                    key={o.id}
                    onClick={() => void navigate(`/pedidos/${o.id}`)}
                    className={clsx(
                      'cursor-pointer hover:bg-lime-50 print:break-inside-avoid',
                      o.event && 'bg-amber-50/70',
                      o.late && 'bg-red-50/50',
                      picked.has(o.id) && 'bg-lime-50'
                    )}
                  >
                    <td
                      className="no-print border border-line px-1 text-center"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <input
                        type="checkbox"
                        className="h-4 w-4 cursor-pointer align-middle accent-ink"
                        aria-label={`Marcar o pedido ${String(o.number ?? '')} para imprimir a ficha`}
                        checked={picked.has(o.id)}
                        onChange={() => togglePick(o.id)}
                      />
                    </td>
                    {MARKS.map((m) => (
                      <td
                        key={m.key}
                        className={clsx(
                          'border border-line px-1 text-center align-middle',
                          hidePrint(m.key)
                        )}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <MarkBox
                          on={o[m.key]}
                          label={`${m.what}, pedido ${String(o.number ?? '')}`}
                          disabledReason={
                            canWork(viewer, m.fn) ? null : m.refusal
                          }
                          onToggle={() => marks.toggle(o, m.key)}
                        />
                      </td>
                    ))}
                    {columns.map((c) => (
                      <td
                        key={c.key}
                        className={clsx(
                          'border border-line px-2 py-1 text-center align-middle',
                          c.className,
                          hidePrint(c.key)
                        )}
                      >
                        {c.cell(o, linesText(o.lines, seeMoney))}
                      </td>
                    ))}
                    <td
                      className={clsx(
                        'border border-line px-1 py-1 text-center',
                        hidePrint('status')
                      )}
                      onClick={(e) => e.stopPropagation()}
                    >
                      <select
                        aria-label={`Etapa do pedido ${String(o.number ?? '')}`}
                        value={o.stage}
                        onChange={(e) =>
                          mover.requestMove(o, e.target.value as Stage)
                        }
                        className={clsx(
                          'w-full cursor-pointer appearance-none rounded px-1.5 py-1 text-center text-[10px] font-extrabold uppercase print:bg-transparent print:text-ink',
                          STAGE_TONE[o.stage]
                        )}
                      >
                        {STAGES.map((s) => (
                          <option key={s} value={s}>
                            {STAGE_META[s].label}
                          </option>
                        ))}
                      </select>
                      {o.batches.length > 0 && (
                        <span
                          className="mt-0.5 block text-[9px] font-bold text-muted"
                          title={o.batches
                            .map(
                              (b) =>
                                `Leva ${String(b.number)}: ${STAGE_META[b.stage].label}`
                            )
                            .join(', ')}
                        >
                          +{o.batches.length}{' '}
                          {o.batches.length === 1 ? 'leva' : 'levas'}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
                {items.length === 0 && (
                  <tr>
                    <td
                      colSpan={columns.length + MARKS.length + 2}
                      className="p-8 text-center text-sm text-muted"
                    >
                      Nenhum pedido neste filtro.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {mover.dialog}

      <Modal
        open={choosing}
        title="Colunas da impressão"
        onClose={() => setChoosing(false)}
        footer={
          <Button variant="ink" onClick={() => setChoosing(false)}>
            Fechar
          </Button>
        }
      >
        <p className="mb-3 text-sm text-muted">
          Na tela aparecem todas. Marque as que vão para o papel — fica lembrado
          neste navegador.
        </p>
        <div className="grid grid-cols-2 gap-1.5">
          {[
            ...MARKS.map((m) => ({ key: m.key, label: m.label })),
            ...columns.map((c) => ({ key: c.key, label: c.label })),
            { key: 'status', label: 'STATUS' },
          ].map((c) => (
            <label
              key={c.key}
              className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-xs font-bold hover:bg-paper"
            >
              <input
                type="checkbox"
                className="h-4 w-4 accent-ink"
                checked={printCols.includes(c.key)}
                onChange={() => togglePrint(c.key)}
              />
              <span className="[&_br]:hidden">{c.label}</span>
            </label>
          ))}
        </div>
      </Modal>
    </div>
  )
}
