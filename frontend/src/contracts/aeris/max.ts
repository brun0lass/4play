import { z } from 'zod'

/**
 * O MAX, o atendente com IA (F433, plano em docs/features/MAX_PLAN.md).
 *
 * Dinheiro de IA em micros de dólar, como string de dígitos (bigint no
 * banco) — nunca número com vírgula.
 */

/** Até US$ 1.000 por dia — o mesmo limite do banco. */
const Micros = z
  .string()
  .regex(/^\d{1,10}$/, 'Valor em micros de dólar, só dígitos.')
  .refine((value) => BigInt(value) <= 1_000_000_000n, {
    message: 'O teto do dia vai até US$ 1.000 (1000000000 micros).',
  })

const MaxConfigBody = z
  .object({
    enabled: z.boolean(),
    /** O nome em negrito no começo da mensagem. Sem `*`, `_`, `~` e crase. */
    signature: z
      .string()
      .trim()
      .min(1)
      .max(24)
      .refine((value) => !/[*_~`]/.test(value), {
        message: 'O nome não pode ter *, _, ~ nem crase.',
      }),
    liveModel: z.string().trim().min(1).max(80),
    shadowModels: z.array(z.string().trim().min(1).max(80)).max(3),
    livePartyTagId: z.uuid().nullable(),
    shadowPartyTagId: z.uuid().nullable(),
    dedicatedAccountIds: z.array(z.uuid()).max(10),
    /** Onde o MAX atende os clientes com a etiqueta do teste (dono, 18/11). */
    liveAccountIds: z.array(z.uuid()).max(10),
    /**
     * Onde o MAX atende todo mundo no dia marcado como Feriado na escala do
     * ponto (F459, dono, 20/11).
     */
    holidayAccountIds: z.array(z.uuid()).max(10).default([]),
    dailyCapLiveMicros: Micros,
    dailyCapShadowMicros: Micros,
    debounceSeconds: z.number().int().min(0).max(300),
    debounceMaxSeconds: z.number().int().min(0).max(600),
    humanPauseMinutes: z.number().int().min(1).max(1440),
    autoConvert: z.boolean(),
  })
  .refine((body) => body.debounceMaxSeconds >= body.debounceSeconds, {
    message: 'A espera máxima não pode ser menor que a espera.',
    path: ['debounceMaxSeconds'],
  })
  .refine(
    (body) =>
      body.livePartyTagId === null ||
      body.livePartyTagId !== body.shadowPartyTagId,
    {
      message: 'A etiqueta do teste e a da sombra precisam ser diferentes.',
      path: ['shadowPartyTagId'],
    }
  )

export const MaxConfigResponse = z.object({
  config: z.object({
    enabled: z.boolean(),
    signature: z.string(),
    liveModel: z.string(),
    shadowModels: z.array(z.string()),
    livePartyTagId: z.uuid().nullable(),
    shadowPartyTagId: z.uuid().nullable(),
    dedicatedAccountIds: z.array(z.uuid()),
    liveAccountIds: z.array(z.uuid()),
    holidayAccountIds: z.array(z.uuid()),
    dailyCapLiveMicros: z.string(),
    dailyCapShadowMicros: z.string(),
    debounceSeconds: z.number().int(),
    debounceMaxSeconds: z.number().int(),
    humanPauseMinutes: z.number().int(),
    autoConvert: z.boolean(),
  }),
  version: z.number().int().nullable(),
  /** O que já foi gasto hoje (dia de Brasília), por modo. */
  spentToday: z.object({ live: z.string(), shadow: z.string() }),
})
export type MaxConfigResponse = z.infer<typeof MaxConfigResponse>

export const SaveMaxConfigRequest = z.object({
  config: MaxConfigBody,
  /** Nulo na primeira gravação. */
  version: z.number().int().nullable(),
  /**
   * F596: ligar, desligar ou mudar os números do MAX no WhatsApp pede a
   * senha da loja (cadeado).
   */
  authorisationId: z.uuid().optional(),
})
export type SaveMaxConfigRequest = z.input<typeof SaveMaxConfigRequest>

export const MaxTurnListQuery = z.object({
  /** Dias para trás (1 = hoje e ontem até esta hora). */
  days: z.coerce.number().int().min(1).max(31).default(2),
  conversationId: z.uuid().optional(),
  limit: z.coerce.number().int().min(1).max(500).default(200),
})
export type MaxTurnListQuery = z.input<typeof MaxTurnListQuery>

export const MaxTurnSchema = z.object({
  id: z.uuid(),
  conversationId: z.uuid(),
  turnKey: z.string(),
  model: z.string(),
  mode: z.enum(['shadow', 'live']),
  source: z.enum(['live', 'shadow', 'replay']),
  inputText: z.string(),
  replyText: z.string().nullable(),
  outcome: z.string(),
  handoffReason: z.string().nullable(),
  costMicrosUsd: z.string(),
  latencyMs: z.number().int().nullable(),
  humanReplyText: z.string().nullable(),
  rating: z.number().int().nullable(),
  ratingNote: z.string().nullable(),
  createdAt: z.iso.datetime({ offset: true }),
  customerName: z.string().nullable(),
})
export type MaxTurn = z.infer<typeof MaxTurnSchema>

export const MaxTurnListResponse = z.object({
  turns: z.array(MaxTurnSchema),
})
export type MaxTurnListResponse = z.infer<typeof MaxTurnListResponse>

export const RateMaxTurnRequest = z.object({
  /** 1 = 👍, -1 = 👎, nulo apaga a nota. */
  rating: z.union([z.literal(1), z.literal(-1)]).nullable(),
  note: z.string().trim().max(500).nullable().default(null),
})
export type RateMaxTurnRequest = z.input<typeof RateMaxTurnRequest>

export const MaxSpendQuery = z.object({
  days: z.coerce.number().int().min(1).max(92).default(14),
})
export type MaxSpendQuery = z.input<typeof MaxSpendQuery>

export const MaxSpendResponse = z.object({
  rows: z.array(
    z.object({
      /** Dia de Brasília, `AAAA-MM-DD`. */
      day: z.string(),
      mode: z.enum(['shadow', 'live']),
      model: z.string(),
      turns: z.number().int(),
      costMicrosUsd: z.string(),
    })
  ),
})
export type MaxSpendResponse = z.infer<typeof MaxSpendResponse>

/**
 * As conversas do MAX e o que viraram (F516). "Resolveu sozinho" = ninguém
 * da loja escreveu na conversa (decisão do dono, 28/11).
 */
export const MaxSummaryQuery = z.object({
  days: z.coerce.number().int().min(1).max(92).default(30),
})
export type MaxSummaryQuery = z.input<typeof MaxSummaryQuery>

export const MaxSummaryResponse = z.object({
  conversations: z.number().int(),
  alone: z.number().int(),
  storeJoined: z.number().int(),
  askedAndUnanswered: z.number().int(),
  orders: z.number().int(),
  ordersAmount: z.string(),
  cancelledOrders: z.number().int(),
  acceptMedianMinutes: z.number().int().nullable(),
})
export type MaxSummaryResponse = z.infer<typeof MaxSummaryResponse>

/** O usuário MAX (F437): existe? o token está ativo? quando agiu por último? */
export const MaxAgentResponse = z.object({
  agent: z
    .object({
      userId: z.uuid(),
      displayName: z.string(),
      active: z.boolean(),
      branchId: z.uuid().nullable(),
      lastUsedAt: z.iso.datetime({ offset: true }).nullable(),
      createdAt: z.iso.datetime({ offset: true }).nullable(),
    })
    .nullable(),
})
export type MaxAgentResponse = z.infer<typeof MaxAgentResponse>

export const IssueMaxAgentRequest = z.object({
  /** A filial em que ele lança. Ausente: a do robô de preço, senão a matriz. */
  branchId: z.uuid().nullable().default(null),
})
export type IssueMaxAgentRequest = z.input<typeof IssueMaxAgentRequest>

/** O MAX numa conversa (F439): a faixa do inbox lê isto. */
export const MaxConversationResponse = z.object({
  conversation: z
    .object({
      mode: z.enum(['shadow', 'live']),
      state: z.enum([
        'idle',
        'searching',
        'confirming',
        'quote_sent',
        'approved',
        'order_created',
        'handoff',
      ]),
      quoteDocumentId: z.uuid().nullable(),
      orderDocumentId: z.uuid().nullable(),
      pixChargeId: z.uuid().nullable(),
      pausedUntil: z.iso.datetime({ offset: true }).nullable(),
      handoffReason: z.string().nullable(),
      /**
       * O MAX responde esta conversa AGORA pela regra de hoje (F459). Uma
       * conversa que era dele só pelo feriado continua com a faixa (o pedido
       * a confirmar), mas no dia seguinte a vendedora escreve sem "Assumir".
       * Ausente (API antiga) vale como sim.
       */
      active: z.boolean().optional(),
    })
    .nullable(),
})
export type MaxConversationResponse = z.infer<typeof MaxConversationResponse>

/**
 * "Passar pro MAX" / "MAX, responde aqui" (dono, 19/11): cola a etiqueta do
 * teste no cliente e, se ele está esperando resposta, o MAX responde já.
 */
/**
 * O recado da loja ao MAX (dono, 19/11): o que ele deve fazer ao assumir —
 * "ele cancelou porque não entregamos, reconquiste". O cliente não vê.
 */
export const MaxAnswerRequest = z.object({
  brief: z.string().trim().max(500).optional(),
})
export type MaxAnswerRequest = z.infer<typeof MaxAnswerRequest>

export const MaxAnswerResponse = MaxConversationResponse.extend({
  /** O cliente estava sem resposta e o turno foi para a fila. */
  answerNow: z.boolean(),
})
export type MaxAnswerResponse = z.infer<typeof MaxAnswerResponse>

/** Os clientes que o MAX passou para uma pessoa e esperam (dono, 19/11). */
export const MaxHandoffsResponse = z.object({
  items: z.array(
    z.object({
      conversationId: z.string(),
      name: z.string(),
      reason: z.string().nullable(),
      since: z.iso.datetime({ offset: true }),
      mine: z.boolean(),
      /** F555: orçamentos e pedidos abertos do cliente, e o total deles. */
      openQuotes: z.number().int().nonnegative().optional(),
      openOrders: z.number().int().nonnegative().optional(),
      openTotal: z.string().optional(),
    })
  ),
})
export type MaxHandoffsResponse = z.infer<typeof MaxHandoffsResponse>

/** O "Confirmar pedido" (F438): o orçamento aprovado vira pedido, e o Pix sai. */
export const ConfirmMaxOrderResponse = z.object({
  orderId: z.uuid(),
  orderNumber: z.number().int().nullable(),
  pixChargeId: z.string().nullable(),
  paymentUrl: z.string().nullable(),
  messageSent: z.boolean(),
  /** Já tinha sido confirmado antes (segundo toque). */
  alreadyDone: z.boolean(),
})
export type ConfirmMaxOrderResponse = z.infer<typeof ConfirmMaxOrderResponse>

/**
 * Pedidos do MAX (F460, Eduardo e dono, 20/11): a página com "A aceitar",
 * "Em andamento" e os avisos.
 */
export const MaxOrderListQuery = z.object({
  tab: z.enum(['waiting', 'accepted']).default('waiting'),
})
export type MaxOrderListQuery = z.input<typeof MaxOrderListQuery>

export const MaxOrderCardSchema = z.object({
  documentId: z.uuid(),
  /**
   * O pedido do MAX é o orçamento (Eduardo, 20/11: fica em Orçamentos, onde o
   * caixa dá baixa); `order` são os pedidos antigos, de antes disso.
   */
  kind: z.enum(['quote', 'order', 'sale']),
  /**
   * `approved`: o cliente disse sim e ninguém confirmou; `waiting`: espera
   * aceite; `cashier`: aceito, em Orçamentos esperando a baixa;
   * `separating`: baixa para entrega, esperando sair; `dispatched`: saiu;
   * `done`: retirado no balcão.
   */
  stage: z.enum([
    'approved',
    'waiting',
    'cashier',
    'separating',
    'dispatched',
    'done',
  ]),
  number: z.number().int().nullable(),
  status: z.string(),
  conversationId: z.uuid(),
  customerName: z.string(),
  /** Dinheiro como texto decimal. */
  totalAmount: z.string(),
  notes: z.string().nullable(),
  lines: z.array(
    z.object({
      code: z.string().nullable(),
      description: z.string(),
      quantity: z.string(),
      unitPrice: z.string(),
      lineTotal: z.string(),
    })
  ),
  since: z.iso.datetime({ offset: true }),
  acceptedAt: z.iso.datetime({ offset: true }).nullable(),
  acceptedByName: z.string().nullable(),
  dispatchedAt: z.iso.datetime({ offset: true }).nullable(),
})
export type MaxOrderCard = z.infer<typeof MaxOrderCardSchema>

export const MaxOrderListResponse = z.object({
  orders: z.array(MaxOrderCardSchema),
})
export type MaxOrderListResponse = z.infer<typeof MaxOrderListResponse>

/** O selo da sidebar. */
export const MaxOrderCountResponse = z.object({
  waiting: z.number().int(),
})
export type MaxOrderCountResponse = z.infer<typeof MaxOrderCountResponse>

/** "Aceitar": a loja pegou o pedido, e o MAX avisa que está separando. */
export const AcceptMaxOrderResponse = z.object({
  orderId: z.uuid(),
  orderNumber: z.number().int().nullable(),
  messageSent: z.boolean(),
  /** Já tinha sido aceito antes (segundo toque). */
  alreadyDone: z.boolean(),
})
export type AcceptMaxOrderResponse = z.infer<typeof AcceptMaxOrderResponse>

export const MaxNoticeListQuery = z.object({
  /** Dias para trás: 2 = desde anteontem a esta hora. */
  days: z.coerce.number().int().min(1).max(7).default(2),
})
export type MaxNoticeListQuery = z.input<typeof MaxNoticeListQuery>

export const MaxNoticeSchema = z.object({
  id: z.string(),
  kind: z.enum(['order', 'handoff', 'cancel', 'problem']),
  at: z.iso.datetime({ offset: true }),
  conversationId: z.uuid(),
  customerName: z.string(),
  text: z.string(),
  customerText: z.string().nullable(),
})
export type MaxNotice = z.infer<typeof MaxNoticeSchema>

export const MaxNoticeListResponse = z.object({
  notices: z.array(MaxNoticeSchema),
})
export type MaxNoticeListResponse = z.infer<typeof MaxNoticeListResponse>
