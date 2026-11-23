import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { clsx } from 'clsx'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'

import { fetchClientEvents, fetchTeamActivity, fetchTeamActivitySummary } from '@/api/uniforms'
import { Button, Empty, ErrorBox, PageHeader, Spinner } from '@/components/ui'
import type { ClientEventSummaryType } from '@/contracts/aeris/uniforms.ts'
import { ACTIVITY_GROUPS, SUMMARY_COLUMNS, describeActivity, totalActions, type ActivityGroupKey } from '@/lib/activity'
import { dateTime, int } from '@/lib/format'
import { errorMessage } from '@/lib/http'
import { useMembers } from '@/lib/queries'

/**
 * A atividade da equipe (sócio da 4Play, 19/11: "seria interessante a gente
 * ter esse log de tudo que for mexido no sistema [...] saber quem abriu mais
 * pedido, quem fez mais no mês" — só para gerente, administrador e dono).
 *
 * Três abas: o resumo do mês por pessoa e a lista de tudo que foi feito (os
 * dois do registro de auditoria do Aeris, F467), e o diário da ficha (F279),
 * que é outra coisa — o que a TELA da ficha fez, para entender um "não gravou".
 */

type Tab = 'pessoas' | 'tudo' | 'ficha'

const TABS: { key: Tab; label: string }[] = [
  { key: 'pessoas', label: 'Por pessoa no mês' },
  { key: 'tudo', label: 'Tudo que foi feito' },
  { key: 'ficha', label: 'Diário da ficha' },
]

const MONTH = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' })
const pad = (n: number) => String(n).padStart(2, '0')

/** O mês `offset` meses antes do atual: os dias (AAAA-MM-DD) do 1º ao último. */
const monthDays = (offset: number) => {
  const now = new Date()
  const first = new Date(now.getFullYear(), now.getMonth() - offset, 1)
  const last = new Date(now.getFullYear(), now.getMonth() - offset + 1, 0)
  const label = MONTH.format(first)
  return {
    from: `${String(first.getFullYear())}-${pad(first.getMonth() + 1)}-01`,
    to: `${String(last.getFullYear())}-${pad(last.getMonth() + 1)}-${pad(last.getDate())}`,
    label: label.charAt(0).toUpperCase() + label.slice(1),
  }
}

export const DiarioPage = () => {
  const [params, setParams] = useSearchParams()
  const orderId = params.get('pedido') ?? undefined
  const asked = params.get('aba')
  const tab: Tab = asked === 'tudo' || asked === 'ficha' || asked === 'pessoas' ? asked : orderId ? 'ficha' : 'pessoas'

  const go = (next: Tab, extra: Record<string, string> = {}) => setParams({ aba: next, ...extra })

  return (
    <div>
      <PageHeader kicker="Só para gerente, administrador e dono" title="Atividade da equipe">
        <p className="mt-2 max-w-3xl text-sm font-semibold text-muted">
          Quem fez o quê no sistema: pedidos abertos, grades gravadas, artes, etapas movidas, saídas, baixas no financeiro. O
          diário da ficha continua aqui, para entender um &quot;não gravou&quot;.
        </p>
      </PageHeader>

      <div className="mb-5 flex flex-wrap gap-1 rounded-full bg-paper p-1 sm:w-fit">
        {TABS.map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => go(item.key)}
            className={clsx(
              'rounded-full px-4 py-1.5 text-sm font-extrabold transition',
              tab === item.key ? 'bg-ink text-lime' : 'text-muted hover:text-ink'
            )}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'pessoas' && <PeopleSummary onPerson={(userId, from, to) => go('tudo', { pessoa: userId, de: from, ate: to })} />}
      {tab === 'tudo' && <ActivityLog />}
      {tab === 'ficha' && <FichaDiary orderId={orderId} onOrder={(id) => setParams({ aba: 'ficha', pedido: id })} onClearOrder={() => setParams({ aba: 'ficha' })} />}
    </div>
  )
}

const MonthSwitcher = ({ offset, onChange, label }: { offset: number; onChange: (next: number) => void; label: string }) => (
  <div className="flex w-fit items-center gap-1 rounded-full border border-line bg-white px-1 py-1">
    <button type="button" onClick={() => onChange(offset + 1)} className="rounded-full p-1.5 text-muted hover:bg-paper hover:text-ink" aria-label="Mês anterior">
      <ChevronLeft className="h-4 w-4" />
    </button>
    <span className="min-w-36 text-center text-sm font-extrabold">{label}</span>
    <button
      type="button"
      onClick={() => onChange(Math.max(0, offset - 1))}
      disabled={offset === 0}
      className="rounded-full p-1.5 text-muted hover:bg-paper hover:text-ink disabled:opacity-30"
      aria-label="Próximo mês"
    >
      <ChevronRight className="h-4 w-4" />
    </button>
  </div>
)

/** O resumo do mês: uma linha por pessoa, uma coluna por tipo de trabalho. */
const PeopleSummary = ({ onPerson }: { onPerson: (userId: string, from: string, to: string) => void }) => {
  const [offset, setOffset] = useState(0)
  const month = monthDays(offset)
  const summary = useQuery({
    queryKey: ['team-activity', 'summary', month.from, month.to],
    queryFn: ({ signal }) => fetchTeamActivitySummary({ from: month.from, to: month.to }, signal),
  })

  const people = summary.data?.people ?? []
  // O maior de cada coluna ganha destaque: é a pergunta "quem fez mais".
  const best = Object.fromEntries(SUMMARY_COLUMNS.map((col) => [col.key, Math.max(0, ...people.map((p) => col.count(p.actions)))]))

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <MonthSwitcher offset={offset} onChange={setOffset} label={month.label} />
        <p className="text-xs font-semibold text-muted">Clique numa pessoa para ver tudo que ela fez no mês.</p>
      </div>
      {summary.isPending && <Spinner />}
      {summary.isError && <ErrorBox message={errorMessage(summary.error)} onRetry={() => void summary.refetch()} />}
      {summary.data && people.length === 0 && (
        <Empty title="Ninguém mexeu no sistema neste mês">
          <p>Troque o mês para ver outro período.</p>
        </Empty>
      )}
      {people.length > 0 && (
        <div className="card scroll-thin overflow-x-auto">
          <table className="w-full min-w-[980px] text-sm">
            <thead>
              <tr className="border-b border-line text-left text-[10px] font-extrabold tracking-wider text-muted uppercase">
                <th className="px-3 py-2">Pessoa</th>
                {SUMMARY_COLUMNS.map((col) => (
                  <th key={col.key} className="px-3 py-2 text-right" title={col.hint}>
                    {col.label}
                  </th>
                ))}
                <th className="px-3 py-2 text-right" title="Tudo que a pessoa fez no mês, de qualquer tipo">
                  Total
                </th>
                <th className="px-3 py-2 text-right" title="Dias do mês em que a pessoa entrou ou fez algo">
                  Dias ativos
                </th>
                <th className="px-3 py-2">Última vez</th>
              </tr>
            </thead>
            <tbody>
              {people.map((person) => (
                <tr
                  key={person.userId}
                  onClick={() => onPerson(person.userId, month.from, month.to)}
                  className="cursor-pointer border-b border-line/60 last:border-0 hover:bg-paper"
                >
                  <td className="px-3 py-2 font-extrabold">{person.userName}</td>
                  {SUMMARY_COLUMNS.map((col) => {
                    const value = col.count(person.actions)
                    return (
                      <td
                        key={col.key}
                        className={clsx(
                          'px-3 py-2 text-right tabular-nums',
                          value === 0 ? 'text-muted/60' : 'font-bold',
                          value > 0 && value === best[col.key] && people.length > 1 && 'text-emerald-700'
                        )}
                      >
                        {value === 0 ? '—' : int(value)}
                      </td>
                    )
                  })}
                  <td className="px-3 py-2 text-right font-extrabold tabular-nums">{int(totalActions(person.actions))}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{int(person.activeDays)}</td>
                  <td className="px-3 py-2 text-xs whitespace-nowrap text-muted">{dateTime(person.lastAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-3 text-[11px] text-muted">
        Conta o que o sistema registra desde que cada função existe. Pedido que veio do link do cliente conta para quem o abriu no
        sistema. Em verde, o maior número de cada coluna.
      </p>
    </div>
  )
}

const PAGE = 100

/** Tudo que foi feito, do mais novo para o mais velho, com "mostrar mais". */
const ActivityLog = () => {
  const [params, setParams] = useSearchParams()
  const members = useMembers()
  const userId = params.get('pessoa') ?? ''
  const group = (params.get('grupo') ?? '') as ActivityGroupKey | ''
  const from = params.get('de') ?? ''
  const to = params.get('ate') ?? ''

  const set = (key: string, value: string) => {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    next.set('aba', 'tudo')
    setParams(next)
  }

  const actions = group ? ACTIVITY_GROUPS.find((g) => g.key === group)?.actions.join(',') : undefined
  const log = useInfiniteQuery({
    queryKey: ['team-activity', 'log', userId, group, from, to],
    queryFn: ({ signal, pageParam }) =>
      fetchTeamActivity(
        { userId: userId || undefined, actions, from: from || undefined, to: to || undefined, before: pageParam, limit: PAGE },
        signal
      ),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => (last.length < PAGE ? undefined : last[last.length - 1]?.occurredAt),
    refetchInterval: 60_000,
  })
  const events = log.data?.pages.flat() ?? []

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <select className="field w-auto" value={userId} onChange={(e) => set('pessoa', e.target.value)} aria-label="Pessoa">
          <option value="">Todas as pessoas</option>
          {(members.data ?? []).map((m) => (
            <option key={m.userId} value={m.userId}>
              {m.displayName}
            </option>
          ))}
        </select>
        <select className="field w-auto" value={group} onChange={(e) => set('grupo', e.target.value)} aria-label="Tipo">
          <option value="">Tudo</option>
          {ACTIVITY_GROUPS.map((g) => (
            <option key={g.key} value={g.key}>
              {g.label}
            </option>
          ))}
        </select>
        <label className="flex items-center gap-1 text-xs font-bold text-muted">
          De
          <input type="date" className="field w-auto" value={from} onChange={(e) => set('de', e.target.value)} />
        </label>
        <label className="flex items-center gap-1 text-xs font-bold text-muted">
          até
          <input type="date" className="field w-auto" value={to} onChange={(e) => set('ate', e.target.value)} />
        </label>
        {(userId || group || from || to) && (
          <button type="button" onClick={() => setParams({ aba: 'tudo' })} className="text-xs font-bold text-muted hover:text-ink hover:underline">
            Limpar filtros
          </button>
        )}
      </div>

      {log.isPending && <Spinner />}
      {log.isError && <ErrorBox message={errorMessage(log.error)} onRetry={() => void log.refetch()} />}
      {log.data && events.length === 0 && (
        <Empty title="Nada por aqui">
          <p>Nenhuma ação com esses filtros.</p>
        </Empty>
      )}
      {events.length > 0 && (
        <div className="card scroll-thin overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead>
              <tr className="border-b border-line text-left text-[10px] font-extrabold tracking-wider text-muted uppercase">
                <th className="px-3 py-2">Quando</th>
                <th className="px-3 py-2">Quem</th>
                <th className="px-3 py-2">O que</th>
                <th className="px-3 py-2">Pedido</th>
              </tr>
            </thead>
            <tbody>
              {events.map((e) => (
                <tr key={e.id} className="border-b border-line/60 align-top last:border-0">
                  <td className="px-3 py-2 whitespace-nowrap">{dateTime(e.occurredAt)}</td>
                  <td className="px-3 py-2 font-semibold">
                    {e.userId ? (
                      <button type="button" className="hover:underline" onClick={() => set('pessoa', e.userId ?? '')}>
                        {e.userName ?? '—'}
                      </button>
                    ) : (
                      <span className="text-muted">Cliente / sistema</span>
                    )}
                  </td>
                  <td className="px-3 py-2">{describeActivity(e)}</td>
                  <td className="px-3 py-2">
                    {e.orderId ? (
                      <Link to={`/pedidos/${e.orderId}`} className="flex flex-col hover:underline">
                        <span className="font-bold">#{e.orderNumber ?? '—'}</span>
                        <span className="text-[11px] text-muted">{e.customerName ?? ''}</span>
                      </Link>
                    ) : (
                      <span className="text-muted">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {log.hasNextPage && (
        <div className="mt-4 flex justify-center">
          <Button variant="outline" busy={log.isFetchingNextPage} onClick={() => void log.fetchNextPage()}>
            Mostrar mais
          </Button>
        </div>
      )}
    </div>
  )
}

/* ------------------------------------------------------------------------ */
/* O diário da ficha (F279 do Aeris)                                         */
/* ------------------------------------------------------------------------ */

type Kind = ClientEventSummaryType['kind']

const KINDS: Record<Kind, { label: string; tone: string }> = {
  editou: { label: 'Começou a editar', tone: 'bg-slate-100 text-slate-700' },
  gravou: { label: 'Gravou', tone: 'bg-emerald-100 text-emerald-800' },
  'erro-ao-gravar': { label: 'Erro ao gravar', tone: 'bg-red-100 text-red-800' },
  'linha-bloqueada': { label: 'Linha incompleta', tone: 'bg-amber-100 text-amber-900' },
  'saiu-sem-gravar': { label: 'Saiu sem gravar', tone: 'bg-orange-100 text-orange-900' },
  'rascunho-recuperado': { label: 'Recuperou o rascunho', tone: 'bg-sky-100 text-sky-800' },
  'rascunho-descartado': { label: 'Descartou o rascunho', tone: 'bg-zinc-200 text-zinc-800' },
}

const SECTIONS: Record<string, string> = {
  grade: 'Grade',
  personalizados: 'Personalizados',
  atendimento: 'Atendimento',
}

const when = (iso: string) =>
  new Date(iso).toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })

/** "Chrome 141 · Windows" — o bastante para saber de que computador veio. */
const browserOf = (ua: string | null): string => {
  if (!ua) return ''
  const browser = /Edg\/(\d+)/.exec(ua)
    ? `Edge ${/Edg\/(\d+)/.exec(ua)?.[1] ?? ''}`
    : /Chrome\/(\d+)/.exec(ua)
      ? `Chrome ${/Chrome\/(\d+)/.exec(ua)?.[1] ?? ''}`
      : /Firefox\/(\d+)/.exec(ua)
        ? `Firefox ${/Firefox\/(\d+)/.exec(ua)?.[1] ?? ''}`
        : 'Navegador'
  const os = /Windows/.test(ua) ? 'Windows' : /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : /Mac OS/.test(ua) ? 'Mac' : ''
  return [browser, os].filter(Boolean).join(' · ')
}

const detailText = (detail: Record<string, unknown>): string =>
  Object.entries(detail)
    .filter(([, value]) => value !== null && value !== '')
    .map(([key, value]) => `${key}: ${String(value)}`)
    .join(' · ')

/**
 * O que a tela de cada pessoa fez na ficha — começou a editar, gravou, deu
 * erro, teve linha bloqueada, saiu sem gravar, recuperou o rascunho. É para
 * responder "por que não gravou?" sem precisar do computador de quem passou
 * pelo problema.
 */
const FichaDiary = ({ orderId, onOrder, onClearOrder }: { orderId: string | undefined; onOrder: (id: string) => void; onClearOrder: () => void }) => {
  const [userId, setUserId] = useState('')
  const [kind, setKind] = useState<Kind | ''>('')
  const members = useMembers()

  const events = useQuery({
    queryKey: ['client-events', orderId, userId, kind],
    queryFn: ({ signal }) =>
      fetchClientEvents({ orderId, userId: userId || undefined, kinds: kind || undefined, limit: 300 }, signal),
    refetchInterval: 30_000,
  })

  return (
    <div>
      <p className="mb-3 max-w-3xl text-sm text-muted">
        Só o que a tela da ficha fez: quando começou a editar, quando gravou, os erros, as linhas incompletas, quem saiu sem gravar e quem
        recuperou o rascunho.
      </p>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <select className="field w-auto" value={userId} onChange={(e) => setUserId(e.target.value)} aria-label="Pessoa">
          <option value="">Todas as pessoas</option>
          {(members.data ?? []).map((m) => (
            <option key={m.userId} value={m.userId}>
              {m.displayName}
            </option>
          ))}
        </select>
        <select className="field w-auto" value={kind} onChange={(e) => setKind(e.target.value as Kind | '')} aria-label="O que aconteceu">
          <option value="">Tudo</option>
          {(Object.keys(KINDS) as Kind[]).map((k) => (
            <option key={k} value={k}>
              {KINDS[k].label}
            </option>
          ))}
        </select>
        {orderId && (
          <button type="button" onClick={onClearOrder} className="rounded-full border-2 border-ink bg-lime px-3 py-1 text-xs font-extrabold">
            Só um pedido · mostrar todos ✕
          </button>
        )}
      </div>

      {events.isPending && <Spinner />}
      {events.isError && <ErrorBox message={errorMessage(events.error)} onRetry={() => void events.refetch()} />}
      {events.data?.length === 0 && (
        <Empty title="Nada registrado ainda">
          <p>O diário começa a encher quando alguém mexe numa ficha.</p>
        </Empty>
      )}
      {events.data && events.data.length > 0 && (
        <div className="card scroll-thin overflow-x-auto">
          <table className="w-full min-w-[860px] text-sm">
            <thead>
              <tr className="border-b border-line text-left text-[10px] font-extrabold tracking-wider text-muted uppercase">
                <th className="px-3 py-2">Quando</th>
                <th className="px-3 py-2">Quem</th>
                <th className="px-3 py-2">Pedido</th>
                <th className="px-3 py-2">Onde</th>
                <th className="px-3 py-2">O que</th>
                <th className="px-3 py-2">Detalhe</th>
                <th className="px-3 py-2">Computador</th>
              </tr>
            </thead>
            <tbody>
              {events.data.map((e) => {
                // Chegou bem depois: a fila ficou no navegador (sessão caiu, sem internet).
                const late = new Date(e.receivedAt).getTime() - new Date(e.occurredAt).getTime() > 60_000
                return (
                  <tr key={e.id} className="border-b border-line/60 align-top last:border-0">
                    <td className="px-3 py-2 whitespace-nowrap">
                      {when(e.occurredAt)}
                      {late && <span className="block text-[10px] text-muted">chegou {when(e.receivedAt)}</span>}
                    </td>
                    <td className="px-3 py-2 font-semibold">
                      <button type="button" className="hover:underline" onClick={() => setUserId(e.userId)}>
                        {e.userName}
                      </button>
                    </td>
                    <td className="px-3 py-2">
                      {e.orderId ? (
                        <span className="flex flex-col">
                          <Link to={`/pedidos/${e.orderId}`} className="font-bold hover:underline">
                            #{e.orderNumber ?? '—'}
                          </Link>
                          <button type="button" className="text-left text-[11px] text-muted hover:underline" onClick={() => onOrder(e.orderId ?? '')}>
                            {e.customerName ?? ''}
                          </button>
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="px-3 py-2">{e.section ? (SECTIONS[e.section] ?? e.section) : '—'}</td>
                    <td className="px-3 py-2">
                      <span className={clsx('rounded px-1.5 py-0.5 text-[11px] font-extrabold whitespace-nowrap', KINDS[e.kind].tone)}>
                        {KINDS[e.kind].label}
                      </span>
                    </td>
                    <td className="max-w-md px-3 py-2 text-xs break-words text-ink/80">{detailText(e.detail)}</td>
                    <td className="px-3 py-2 text-[11px] whitespace-nowrap text-muted">{browserOf(e.userAgent)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
