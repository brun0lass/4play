import type { TeamActivityEventType } from '@/contracts/aeris/uniforms.ts'
import { money } from '@/lib/format'
import { STAGE_META } from '@/lib/uniforms'

/**
 * A atividade da equipe em português: o que cada ação do registro do Aeris
 * quer dizer, os grupos do filtro e as colunas do resumo por pessoa.
 *
 * O registro tem o nome técnico da ação (`uniforms.order.stage_changed`) e o
 * que a rota gravou junto. Uma ação que esta tabela não conhece aparece com o
 * nome técnico — nunca some.
 */

type Data = Record<string, unknown>

const text = (value: unknown): string => (typeof value === 'string' ? value : typeof value === 'number' ? String(value) : '')
const num = (value: unknown): number | null => (typeof value === 'number' ? value : null)
const pair = (value: unknown): { from: string; to: string } | null => {
  if (value === null || typeof value !== 'object') return null
  const v = value as Data
  return { from: text(v.from), to: text(v.to) }
}

const stage = (value: string): string => (STAGE_META as Record<string, { label: string } | undefined>)[value]?.label ?? value

const SECTOR: Record<string, string> = {
  atendimento: 'atendimento',
  arte: 'arte',
  impressao: 'impressão',
  corte: 'corte',
  costura: 'costura',
  embalagem: 'embalagem',
}

const DOC_STATUS: Record<string, string> = {
  draft: 'rascunho',
  confirmed: 'confirmado',
  fulfilled: 'entregue',
  completed: 'concluído',
  cancelled: 'cancelado',
}

const ART: Record<string, string> = {
  aguardando: 'aguardando',
  enviada: 'enviada ao cliente',
  ajustes: 'em ajuste',
  aprovada: 'aprovada',
}

const pieces = (n: number | null) => (n === null ? '' : n === 1 ? ' (1 peça)' : ` (${String(n)} peças)`)

/** Uma frase curta do que aconteceu. */
export const describeActivity = (event: Pick<TeamActivityEventType, 'action' | 'data'>): string => {
  const d = event.data
  switch (event.action) {
    case 'uniforms.order.stage_changed': {
      const p = { from: text(d.from), to: text(d.to) }
      return `Mudou a etapa: ${stage(p.from)} → ${stage(p.to)}`
    }
    case 'uniforms.order.batch_stage_changed':
      return `Leva ${text(d.batch)}: ${stage(text(d.from))} → ${stage(text(d.to))}`
    case 'uniforms.order.sector_sent':
      return `Mandou ${text(d.pieces) || 'as'} peças do ${SECTOR[text(d.sector)] ?? text(d.sector)} para ${stage(text(d.to))}${d.moved === 'parte' ? ' (parte)' : ''}`
    case 'uniforms.order.grade_replaced':
      return `Gravou a grade${pieces(num(d.pieces))}`
    case 'uniforms.order.personalization_replaced':
      return `Gravou os personalizados${num(d.rows) === null ? '' : ` (${text(d.rows)} linhas)`}`
    case 'uniforms.order.art_updated': {
      const status = pair(d.status)
      return status && status.from !== status.to
        ? `Arte: ${ART[status.from] ?? status.from} → ${ART[status.to] ?? status.to}`
        : 'Atualizou a arte'
    }
    case 'uniforms.order.designer_assigned':
      return 'Escolheu o designer do pedido'
    case 'uniforms.art_approval.created':
      return 'Mandou a arte para o cliente aprovar'
    case 'uniforms.order.updated':
      return d.freight ? 'Mudou o frete do pedido' : 'Mudou a ficha do pedido'
    case 'uniforms.order.printers_replaced':
      return `Marcou as impressoras${Array.isArray(d.names) && d.names.length > 0 ? `: ${d.names.map(text).join(', ')}` : ''}`
    case 'uniforms.order.sewing_assigned':
      return `Mandou para a costura${d.batch ? ` (leva ${text(d.batch)})` : ''}`
    case 'uniforms.order.sewing_delivered':
      return 'Recebeu da costura'
    case 'uniforms.order.incident_opened':
      return `Abriu uma ocorrência${d.kind ? ` (${text(d.kind)}${d.sector ? `, ${SECTOR[text(d.sector)] ?? text(d.sector)}` : ''})` : ''}`
    case 'uniforms.order.incident_resolved':
      return 'Resolveu uma ocorrência'
    case 'uniforms.order.commented':
      return 'Comentou no pedido'
    case 'uniforms.order.marks_updated':
      return 'Marcou PDF/mockup/evento na Planilha'
    case 'uniforms.attachment.added':
      return 'Anexou um arquivo'
    case 'uniforms.attachment.removed':
      return 'Tirou um anexo'
    case 'uniforms.intake.created':
      return d.targetOrderId ? 'Gerou o link do cliente para o pedido' : 'Gerou um link do cliente'
    case 'uniforms.intake.converted':
      return `Transformou o link em pedido${d.number ? ` nº ${text(d.number)}` : ''}`
    case 'uniforms.intake.cancelled':
      return 'Cancelou um link do cliente'
    case 'uniforms.intake.reopened':
      return 'Reabriu um link do cliente'
    case 'uniforms.quote.created':
      return `Criou o orçamento${d.number ? ` nº ${text(d.number)}` : ''}${d.total ? ` (${money(text(d.total))})` : ''}`
    case 'uniforms.quote.updated':
      return 'Mudou um orçamento'
    case 'uniforms.quote.archived':
      return 'Arquivou um orçamento'
    case 'sales.document.created':
      return d.kind === 'order' ? (d.intakeId ? 'Abriu o pedido (do link do cliente)' : 'Abriu o pedido') : d.kind === 'sale' ? 'Fez uma venda' : 'Criou um documento de venda'
    case 'sales.document.transitioned':
      return `Pedido ${DOC_STATUS[text(d.from)] ?? text(d.from)} → ${DOC_STATUS[text(d.to)] ?? text(d.to)}`
    case 'sales.document.updated':
      return `Mudou os itens do pedido${d.reason ? ` (${text(d.reason)})` : ''}`
    case 'sales.document.deposit_received':
      return `Recebeu o sinal${d.received ? ` de ${money(text(d.received))}` : ''}`
    case 'sales.document.dispatched':
      return 'Despachou o pedido'
    case 'sales.document.picked_up':
      return 'Entregou o pedido na retirada'
    case 'sales.document.cancelled':
      return `Cancelou o pedido${d.reason ? ` (${text(d.reason)})` : ''}`
    case 'party.created':
      return `Cadastrou o cliente ${text(d.legalName)}`.trim()
    case 'party.updated':
      return 'Mudou o cadastro de um cliente'
    case 'finance.entry.created':
      return 'Lançou uma conta'
    case 'finance.entry.updated':
      return 'Mudou uma conta'
    case 'finance.entry.settled':
      return `Deu baixa${d.amount ? ` de ${money(text(d.amount))}` : ''}`
    case 'finance.settlement.reversed':
      return 'Estornou uma baixa (reabriu)'
    case 'finance.entry.cancelled':
      return 'Cancelou uma conta'
    case 'finance.opening_balance.set':
      return 'Gravou o saldo inicial'
    case 'uniforms.member.functions_changed':
      return 'Mudou as funções de alguém na produção'
    case 'identity.member.added':
      return 'Cadastrou um funcionário'
    case 'identity.member.role.changed':
      return 'Mudou o perfil de um funcionário'
    case 'identity.member.disabled':
      return 'Desativou um funcionário'
    case 'identity.member.password.reset':
      return 'Gerou senha nova para um funcionário'
    case 'catalog.product.created':
      return `Cadastrou o produto ${text(d.name)}`.trim()
    case 'uniforms.printer.created':
      return `Cadastrou a impressora ${text(d.name)}`.trim()
    case 'uniforms.seamstress.created':
      return `Cadastrou a costureira ${text(d.name)}`.trim()
    case 'uniforms.seamstress.updated':
      return `Mudou a costureira ${text(d.name)}`.trim()
    case 'uniforms.size_chart.created':
    case 'uniforms.size_chart.updated':
      return `Mexeu na tabela de medidas ${text(d.name)}`.trim()
    case 'uniforms.fabric.updated':
    case 'uniforms.fabric.archived':
      return `Mexeu no tecido ${text(d.name)}`.trim()
    case 'uniforms.payment_term.created':
    case 'uniforms.payment_term.updated':
    case 'uniforms.payment_term.archived':
      return 'Mexeu nas condições de pagamento'
    default:
      return event.action
  }
}

/** Os grupos do filtro da lista. `*` no fim é prefixo (o Aeris entende). */
export const ACTIVITY_GROUPS = [
  {
    key: 'pedidos',
    label: 'Pedidos e clientes',
    actions: ['sales.document.created', 'sales.document.transitioned', 'sales.document.updated', 'sales.document.cancelled', 'uniforms.intake.*', 'uniforms.quote.*', 'party.*', 'uniforms.order.updated', 'uniforms.order.commented'],
  },
  {
    key: 'arte',
    label: 'Grade e arte',
    actions: ['uniforms.order.grade_replaced', 'uniforms.order.personalization_replaced', 'uniforms.order.art_updated', 'uniforms.order.designer_assigned', 'uniforms.art_approval.*', 'uniforms.attachment.*', 'uniforms.order.marks_updated'],
  },
  {
    key: 'producao',
    label: 'Produção',
    actions: ['uniforms.order.stage_changed', 'uniforms.order.batch_stage_changed', 'uniforms.order.sector_sent', 'uniforms.order.printers_replaced', 'uniforms.order.sewing_*', 'uniforms.order.incident_*', 'sales.document.dispatched', 'sales.document.picked_up'],
  },
  {
    key: 'financeiro',
    label: 'Financeiro',
    actions: ['finance.*', 'sales.document.deposit_received'],
  },
  {
    key: 'cadastros',
    label: 'Cadastros e equipe',
    actions: ['identity.*', 'catalog.*', 'product_category.*', 'organization.*', 'uniforms.member.*', 'uniforms.printer.*', 'uniforms.seamstress.*', 'uniforms.size_chart.*', 'uniforms.fabric.*', 'uniforms.payment_term.*'],
  },
] as const

export type ActivityGroupKey = (typeof ACTIVITY_GROUPS)[number]['key']

type Counted = { action: string; kind: string | null; count: number }

/** As colunas do resumo do mês por pessoa: cada uma soma algumas ações. */
export const SUMMARY_COLUMNS: { key: string; label: string; hint: string; count: (actions: readonly Counted[]) => number }[] = [
  {
    key: 'pedidos',
    label: 'Pedidos abertos',
    hint: 'Pedidos que a pessoa abriu (inclusive os que vieram do link do cliente)',
    count: (a) => sum(a, (x) => x.action === 'sales.document.created' && x.kind === 'order'),
  },
  { key: 'orcamentos', label: 'Orçamentos', hint: 'Orçamentos criados', count: (a) => sum(a, (x) => x.action === 'uniforms.quote.created') },
  { key: 'links', label: 'Links', hint: 'Links do cliente gerados', count: (a) => sum(a, (x) => x.action === 'uniforms.intake.created') },
  { key: 'clientes', label: 'Clientes novos', hint: 'Clientes cadastrados', count: (a) => sum(a, (x) => x.action === 'party.created') },
  {
    key: 'grade',
    label: 'Grade e personalizados',
    hint: 'Vezes que gravou a grade ou os personalizados',
    count: (a) => sum(a, (x) => x.action === 'uniforms.order.grade_replaced' || x.action === 'uniforms.order.personalization_replaced'),
  },
  {
    key: 'arte',
    label: 'Arte',
    hint: 'Mudanças na arte, artes mandadas para aprovação e arquivos anexados',
    count: (a) => sum(a, (x) => ['uniforms.order.art_updated', 'uniforms.art_approval.created', 'uniforms.attachment.added'].includes(x.action)),
  },
  {
    key: 'producao',
    label: 'Produção',
    hint: 'Etapas e levas movidas, peças mandadas de setor, costura e impressoras marcadas',
    count: (a) =>
      sum(a, (x) =>
        [
          'uniforms.order.stage_changed',
          'uniforms.order.batch_stage_changed',
          'uniforms.order.sector_sent',
          'uniforms.order.sewing_assigned',
          'uniforms.order.sewing_delivered',
          'uniforms.order.printers_replaced',
        ].includes(x.action)
      ),
  },
  {
    key: 'saidas',
    label: 'Saídas',
    hint: 'Pedidos despachados ou entregues na retirada',
    count: (a) => sum(a, (x) => x.action === 'sales.document.dispatched' || x.action === 'sales.document.picked_up'),
  },
  {
    key: 'financeiro',
    label: 'Financeiro',
    hint: 'Baixas, sinais recebidos e contas lançadas',
    count: (a) => sum(a, (x) => x.action.startsWith('finance.') || x.action === 'sales.document.deposit_received'),
  },
]

const sum = (actions: readonly Counted[], pick: (item: Counted) => boolean) =>
  actions.reduce((total, item) => (pick(item) ? total + item.count : total), 0)

export const totalActions = (actions: readonly Counted[]) => actions.reduce((total, item) => total + item.count, 0)
