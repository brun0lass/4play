import { z } from 'zod'

/**
 * Contas a pagar e a receber, on the wire.
 *
 * Every amount is a **string**: `"450.00"`, never `450.00`. A JSON number is an
 * IEEE-754 double, and declaring a debt as `z.number()` here would undo
 * ADR-0016 at the boundary — inside `JSON.parse` on a client we do not control,
 * where the damage is done before any of our code runs.
 *
 * The enums are repeated here rather than imported, because this package may
 * depend only on `@aeris/domain`. A unit test guards them against drifting from
 * `@aeris/finance`.
 */

/** Up to twelve integer digits and two decimals — `numeric(18, 2)`, non-negative. */
const AMOUNT_PATTERN = /^\d{1,12}(\.\d{1,2})?$/

const amountString = (label: string) =>
  z
    .string()
    .trim()
    .regex(
      AMOUNT_PATTERN,
      `${label} deve ser um número com ponto decimal, por exemplo 450.00`
    )

const instant = z.iso.datetime({ offset: true })

export const FinanceDirectionSchema = z.enum(['receivable', 'payable'])
export const FinanceStatusSchema = z.enum(['open', 'settled', 'cancelled'])
export const FinanceOriginTypeSchema = z.enum([
  'sale',
  'purchase',
  'manual',
  'payroll',
  'tax',
  // F126: a diferença que o cliente deve numa troca.
  'exchange',
  'renegotiation',
  'commission',
])
export const AgeingBucketSchema = z.enum([
  'current',
  '1-30',
  '31-60',
  '61-90',
  'over-90',
])

export const FinanceSettlementSummary = z.object({
  id: z.string(),
  branchId: z.string(),
  paymentMethodId: z.string().nullable(),
  paymentMethodName: z.string().nullable(),
  /** Principal that came off the debt. */
  amount: z.string(),
  interestAmount: z.string(),
  fineAmount: z.string(),
  discountAmount: z.string(),
  /** What actually moved: principal + juros + multa − desconto. */
  paidAmount: z.string(),
  settledOn: z.string(),
  /** Set on a reversal, naming the baixa it undoes. */
  reversesSettlementId: z.string().nullable(),
  /** True when this row has itself been reversed. Derived, never stored. */
  isReversed: z.boolean(),
  note: z.string().nullable(),
  actorUserId: z.string().nullable(),
  /**
   * O título a prazo que esta baixa fez nascer (F349): estorná-la cancela ele
   * junto, e a tela avisa antes. Nulo quando a baixa não criou nada.
   */
  raisedEntry: z
    .object({
      id: z.string(),
      dueAt: z.string(),
      amount: z.string(),
      status: z.string(),
    })
    .nullable()
    .default(null),
})

export type FinanceSettlementSummary = z.infer<typeof FinanceSettlementSummary>

export const FinanceEntrySummary = z.object({
  id: z.string(),
  branchId: z.string(),
  branchName: z.string(),
  direction: FinanceDirectionSchema,
  partyId: z.string(),
  partyName: z.string(),
  description: z.string(),
  originType: FinanceOriginTypeSchema,
  originId: z.string().nullable(),
  documentNumber: z.string().nullable(),
  instalmentNumber: z.number().int().positive(),
  instalmentCount: z.number().int().positive(),
  issuedAt: z.string(),
  dueAt: z.string(),
  amount: z.string(),
  settledAmount: z.string(),
  /** `amount − settledAmount`. Computed once by the server, never on a screen. */
  outstanding: z.string(),
  status: FinanceStatusSchema,
  /**
   * Whether it is late, as of the moment the server answered.
   *
   * Derived, never stored: a column carrying it would be wrong every midnight
   * until a nightly job rewrote it, and that job's failure mode is a screen
   * that quietly under-reports what the shop is owed.
   */
  isOverdue: z.boolean(),
  daysOverdue: z.number().int().nonnegative(),
  ageingBucket: AgeingBucketSchema,
  settledAt: z.string().nullable(),
  cancelledAt: z.string().nullable(),
  cancellationReason: z.string().nullable(),
  expectedMethodId: z.string().nullable(),
  notes: z.string().nullable(),
  settlementCount: z.number().int().nonnegative(),
  version: z.number().int().positive(),
  /** O centro de custo (F594); nulo quando o título não tem. */
  costCenterId: z.string().nullable().default(null),
  costCenterName: z.string().nullable().default(null),
})

export type FinanceEntrySummary = z.infer<typeof FinanceEntrySummary>

export const FinanceEntryDetail = FinanceEntrySummary.extend({
  settlements: z.array(FinanceSettlementSummary),
  /** De que título este nasceu, quando veio de uma baixa a prazo (F349). */
  raisedFrom: z
    .object({ id: z.string(), description: z.string(), dueAt: z.string() })
    .nullable()
    .default(null),
})

export type FinanceEntryDetail = z.infer<typeof FinanceEntryDetail>

export const FinanceEntryListResponse = z.object({
  items: z.array(FinanceEntrySummary),
  total: z.number().int().nonnegative(),
  /**
   * The whole filtered set, not this page.
   *
   * A total that changes when somebody turns the page is the sort of thing
   * that ends a shopkeeper's trust in a report permanently.
   */
  outstandingTotal: z.string(),
  offset: z.number().int().nonnegative(),
  limit: z.number().int().positive(),
})

export type FinanceEntryListResponse = z.infer<typeof FinanceEntryListResponse>

export const FinanceEntryResponse = z.object({ entry: FinanceEntryDetail })
export type FinanceEntryResponse = z.infer<typeof FinanceEntryResponse>

/** Creating an agreement answers with every instalment it became. */
export const FinanceEntriesResponse = z.object({
  entries: z.array(FinanceEntrySummary),
})
export type FinanceEntriesResponse = z.infer<typeof FinanceEntriesResponse>

export const AgeingResponse = z.object({
  direction: FinanceDirectionSchema,
  asOf: z.string(),
  buckets: z.array(
    z.object({
      bucket: AgeingBucketSchema,
      amount: z.string(),
      count: z.number().int().nonnegative(),
    })
  ),
  total: z.string(),
})

export type AgeingResponse = z.infer<typeof AgeingResponse>

export const FinanceEntryListQuery = z.object({
  direction: FinanceDirectionSchema.optional(),
  branchId: z.string().optional(),
  partyId: z.string().optional(),
  status: FinanceStatusSchema.optional(),
  // The house pattern for a boolean in a query string: a URL carries text, and
  // `z.coerce.boolean()` would read "false" as true.
  overdueOnly: z
    .enum(['true', 'false'])
    .transform((value) => value === 'true')
    .optional(),
  dueFrom: instant.optional(),
  dueTo: instant.optional(),
  /** Quitado (`settled_at`) dentro do período — a visão por mês de "Recebidos/Pagos" (F468). */
  settledFrom: instant.optional(),
  settledTo: instant.optional(),
  /** Só os títulos deste centro de custo (F594); `none` é "sem centro". */
  costCenterId: z.string().trim().min(1).max(64).optional(),
  search: z.string().trim().max(120).optional(),
  offset: z.coerce.number().int().nonnegative().default(0),
  limit: z.coerce.number().int().positive().max(100).default(20),
  sort: z
    .enum(['due_at', 'amount', 'issued_at', 'settled_at'])
    .default('due_at'),
  order: z.enum(['asc', 'desc']).default('asc'),
})

export type FinanceEntryListQuery = z.infer<typeof FinanceEntryListQuery>

export const CreateFinanceEntryRequest = z.object({
  branchId: z.string(),
  direction: FinanceDirectionSchema,
  partyId: z.string(),
  description: z.string().trim().min(1).max(200),
  documentNumber: z.string().trim().max(60).nullable().default(null),
  issuedAt: instant.optional(),
  /** The agreed whole. The server splits it; the client never does. */
  totalAmount: amountString('O valor'),
  instalmentCount: z.number().int().positive().max(360).default(1),
  firstDueAt: instant,
  interval: z.enum(['monthly', 'days']).default('monthly'),
  intervalDays: z.number().int().positive().max(365).optional(),
  expectedMethodId: z.string().nullable().default(null),
  notes: z.string().trim().max(1000).nullable().default(null),
  /** O centro de custo de todas as parcelas (F594). */
  costCenterId: z.string().nullable().default(null),
})

export type CreateFinanceEntryRequest = z.infer<
  typeof CreateFinanceEntryRequest
>

export const UpdateFinanceEntryRequest = z.object({
  version: z.number().int().positive(),
  description: z.string().trim().min(1).max(200).optional(),
  dueAt: instant.optional(),
  documentNumber: z.string().trim().max(60).nullable().optional(),
  expectedMethodId: z.string().nullable().optional(),
  notes: z.string().trim().max(1000).nullable().optional(),
  /** Refused once anything has been settled — that is a new title, not an edit. */
  amount: amountString('O valor').optional(),
})

export type UpdateFinanceEntryRequest = z.infer<
  typeof UpdateFinanceEntryRequest
>

export const SettleFinanceEntryRequest = z.object({
  version: z.number().int().positive(),
  branchId: z.string(),
  paymentMethodId: z.string(),
  amount: amountString('O valor'),
  interestAmount: amountString('Os juros').default('0.00'),
  fineAmount: amountString('A multa').default('0.00'),
  discountAmount: amountString('O desconto').default('0.00'),
  settledOn: instant.optional(),
  note: z.string().trim().max(500).nullable().default(null),
  /**
   * A gaveta onde este dinheiro entrou (ADR-0021, decisão 9).
   *
   * Exigida quando a forma de pagamento é **dinheiro**, e ignorada em todas as
   * outras: uma baixa em espécie é dinheiro que está fisicamente dentro de um
   * caixa, e um livro de caixa que não a registra faz o fechamento acusar uma
   * sobra que o próprio sistema inventou.
   *
   * Um cartão não entra em gaveta nenhuma e por isso não pede caixa aberto —
   * exigi-lo obrigaria a loja a abrir um turno para receber um PIX.
   */
  cashSessionId: z.string().min(1).nullable().default(null),
  /**
   * O gerente liberou o fiado deste cliente com vencido (F293): o id do
   * `/auth/authorize` com a ação `finance.credit.manage`, alvo o cliente.
   */
  creditAuthorisationId: z.string().min(1).nullable().default(null),
})

export type SettleFinanceEntryRequest = z.infer<
  typeof SettleFinanceEntryRequest
>

/**
 * Várias baixas de uma vez, numa transação só (F161).
 *
 * O motoboy volta e diz "esse cliente pagou 50 no cartão e 50 em dinheiro". O
 * caixa marca as duas formas e confirma UMA vez: ou as duas entram, ou nenhuma.
 * Duas chamadas a `/settle` deixariam o título pela metade se a segunda falhasse.
 */
export const SettleSplitRequest = z.object({
  version: z.number().int().positive(),
  branchId: z.string(),
  parts: z
    .array(
      z.object({
        paymentMethodId: z.string(),
        amount: amountString('O valor'),
      })
    )
    .min(1)
    .max(6),
  cashSessionId: z.string().min(1).nullable().default(null),
  /** F293: a liberação do gerente, como no `/settle`. */
  creditAuthorisationId: z.string().min(1).nullable().default(null),
  note: z.string().trim().max(500).nullable().default(null),
})

export type SettleSplitRequest = z.infer<typeof SettleSplitRequest>

/**
 * Pagar vários títulos de uma vez, em uma ou mais formas (F607).
 *
 * Na cobrança, quem paga marca os títulos e diz "metade no Pix, o resto no
 * dinheiro". As formas cobrem os títulos do vencimento mais antigo para o mais
 * novo, na ordem em que foram informadas; o que faltar fica em aberto no
 * último. Tudo numa transação: ou entra tudo, ou nada.
 */
export const SettleManyRequest = z.object({
  entries: z
    .array(
      z.object({
        id: z.string(),
        version: z.number().int().positive(),
      })
    )
    .min(1)
    .max(60),
  parts: z
    .array(
      z.object({
        paymentMethodId: z.string(),
        amount: amountString('O valor'),
      })
    )
    .min(1)
    .max(6),
  cashSessionId: z.string().min(1).nullable().default(null),
  /** F293: a liberação do gerente, como no `/settle`. */
  creditAuthorisationId: z.string().min(1).nullable().default(null),
  note: z.string().trim().max(500).nullable().default(null),
})

export type SettleManyRequest = z.infer<typeof SettleManyRequest>

export const SettleManyResponse = z.object({
  /** O que entrou, somando as formas. */
  paidAmount: z.string(),
  entries: z.array(
    z.object({
      id: z.string(),
      status: z.string(),
      outstanding: z.string(),
    })
  ),
})

export type SettleManyResponse = z.infer<typeof SettleManyResponse>

export const ReverseSettlementRequest = z.object({
  version: z.number().int().positive(),
  note: z.string().trim().max(500).nullable().default(null),
})

export type ReverseSettlementRequest = z.infer<typeof ReverseSettlementRequest>

/**
 * O saldo inicial do financeiro (F468): o dia em que foi contado e o valor —
 * negativo quando a conta começa no vermelho.
 */
export const SetOpeningBalanceRequest = z.object({
  asOf: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data no formato AAAA-MM-DD.'),
  amount: z
    .string()
    .trim()
    .regex(
      /^-?\d{1,12}(\.\d{1,2})?$/,
      'O saldo deve ser um número com ponto decimal, por exemplo 1500.00'
    ),
  /** A versão que a tela leu; nula quando ainda não existe saldo inicial. */
  version: z.number().int().positive().nullable(),
})

export type SetOpeningBalanceRequest = z.infer<typeof SetOpeningBalanceRequest>

/**
 * O saldo do dia: o inicial mais o que entrou menos o que saiu desde a data
 * dele. Sem saldo inicial, `opening` e `balance` vêm nulos.
 */
export const FinanceBalanceResponse = z.object({
  opening: z
    .object({
      asOf: z.string(),
      amount: z.string(),
      version: z.number().int().positive(),
      updatedAt: z.string(),
      updatedByName: z.string().nullable(),
    })
    .nullable(),
  /** Baixas dos títulos a receber desde o saldo inicial, líquidas dos estornos. */
  received: z.string(),
  /** Pagamentos das vendas (sinal, retirada, balcão), líquidos das devoluções. */
  sales: z.string(),
  /** Baixas dos títulos a pagar desde o saldo inicial, líquidas dos estornos. */
  paid: z.string(),
  balance: z.string().nullable(),
  computedAt: z.string(),
})

export type FinanceBalanceResponse = z.infer<typeof FinanceBalanceResponse>

export const CancelFinanceEntryRequest = z.object({
  version: z.number().int().positive(),
  /** Required. "Why is this gone" is the first thing anybody asks. */
  reason: z.string().trim().min(1).max(500),
})

export type CancelFinanceEntryRequest = z.infer<
  typeof CancelFinanceEntryRequest
>

// ---------------------------------------------------------------------------
// Crédito do cliente
// ---------------------------------------------------------------------------

export const CreditStandingResponse = z.object({
  partyId: z.string(),
  partyName: z.string(),
  /** Null means NO credit granted — never unlimited. */
  limit: z.string().nullable(),
  blocked: z.boolean(),
  blockReason: z.string().nullable(),
  /** Everything open against this customer right now. */
  outstanding: z.string(),
  /** `limit − outstanding`, never below zero. `"0.00"` when no limit is set. */
  available: z.string(),
  overdueCount: z.number().int().nonnegative(),
  oldestOverdueDays: z.number().int().nonnegative(),
  /** Vencido há até estes dias não recusa (F293). */
  overdueToleranceDays: z.number().int().nonnegative().default(0),
  /** The party's optimistic-concurrency token, for the next write. */
  version: z.number().int().positive(),
})

export type CreditStandingResponse = z.infer<typeof CreditStandingResponse>

export const SetCreditRequest = z.object({
  version: z.number().int().positive(),
  /** Absent leaves it alone; null revokes credit entirely. */
  limit: amountString('O limite').nullable().optional(),
  blocked: z.boolean().optional(),
  blockReason: z.string().trim().max(500).nullable().optional(),
})

export type SetCreditRequest = z.infer<typeof SetCreditRequest>

export const AgeingQuery = z.object({
  direction: FinanceDirectionSchema,
  branchId: z.string().optional(),
  partyId: z.string().optional(),
})

export type AgeingQuery = z.infer<typeof AgeingQuery>

// ---------------------------------------------------------------------------
// Centros de custo, painel e fechamento (F594/F595)
// ---------------------------------------------------------------------------

/**
 * Como o fechamento soma o centro: receita, custo da operação, empréstimo e
 * lucro distribuído — os dois últimos são os "custos fora da operação".
 */
export const CostCenterKindSchema = z.enum([
  'revenue',
  'cost',
  'debt',
  'profit',
])
export type CostCenterKind = z.infer<typeof CostCenterKindSchema>

export const CostCenterSummary = z.object({
  id: z.string(),
  name: z.string(),
  kind: CostCenterKindSchema,
  position: z.number().int(),
  archived: z.boolean(),
  /** Quantos títulos usam este centro. */
  entryCount: z.number().int().nonnegative(),
  version: z.number().int().positive(),
})
export type CostCenterSummary = z.infer<typeof CostCenterSummary>

export const CostCenterListResponse = z.object({
  items: z.array(CostCenterSummary),
})
export type CostCenterListResponse = z.infer<typeof CostCenterListResponse>

export const CostCenterResponse = z.object({ center: CostCenterSummary })
export type CostCenterResponse = z.infer<typeof CostCenterResponse>

const costCenterName = z
  .string()
  .trim()
  .min(1, 'Dê um nome ao centro de custo.')
  .max(60, 'O nome tem no máximo 60 letras.')

export const CreateCostCenterRequest = z.object({
  name: costCenterName,
  kind: CostCenterKindSchema,
  position: z.number().int().min(0).max(9999).optional(),
})
export type CreateCostCenterRequest = z.infer<typeof CreateCostCenterRequest>

export const UpdateCostCenterRequest = z.object({
  version: z.number().int().positive(),
  name: costCenterName.optional(),
  kind: CostCenterKindSchema.optional(),
  position: z.number().int().min(0).max(9999).optional(),
  /** Arquivado some da escolha; os títulos que já têm continuam com ele. */
  archived: z.boolean().optional(),
})
export type UpdateCostCenterRequest = z.infer<typeof UpdateCostCenterRequest>

/** Trocar o centro de um título, aberto ou quitado (não mexe em dinheiro). */
export const SetEntryCostCenterRequest = z.object({
  version: z.number().int().positive(),
  costCenterId: z.string().nullable(),
})
export type SetEntryCostCenterRequest = z.infer<
  typeof SetEntryCostCenterRequest
>

const AgendaBucket = z.object({
  amount: z.string(),
  count: z.number().int().nonnegative(),
})

const AgendaDirection = z.object({
  /** Venceu antes de hoje e não foi pago. */
  overdue: AgendaBucket,
  /** Vence hoje. */
  today: AgendaBucket,
  /** Vence de hoje até domingo. */
  week: AgendaBucket,
  /** Vence de hoje até o fim do mês. */
  month: AgendaBucket,
})

/**
 * O painel do financeiro (F594): o que está em aberto, pelo dia do vencimento
 * no fuso da loja. A semana e o mês contam de hoje em diante.
 */
export const FinanceAgendaResponse = z.object({
  today: z.string(),
  weekEnd: z.string(),
  monthEnd: z.string(),
  receivable: AgendaDirection,
  payable: AgendaDirection,
  computedAt: z.string(),
})
export type FinanceAgendaResponse = z.infer<typeof FinanceAgendaResponse>

const monthString = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'O mês vem como AAAA-MM.')

export const FinanceClosingQuery = z.object({
  from: monthString,
  to: monthString,
})
export type FinanceClosingQuery = z.infer<typeof FinanceClosingQuery>

/**
 * Uma linha do fechamento: um centro de custo, ou "recebido dos pedidos", ou
 * "sem centro de custo". `kind` nulo quando não é um centro.
 */
export const FinanceClosingLine = z.object({
  key: z.string(),
  costCenterId: z.string().nullable(),
  name: z.string(),
  kind: CostCenterKindSchema.nullable(),
  amount: z.string(),
})
export type FinanceClosingLine = z.infer<typeof FinanceClosingLine>

/**
 * Um mês fechado pelo caixa (F595): o que entrou e o que saiu, pelo dia da
 * baixa. `source` diz de onde veio — do sistema ou da planilha importada.
 */
export const FinanceClosingMonth = z.object({
  month: z.string(),
  source: z.enum(['system', 'spreadsheet']),
  /** Tudo o que entrou. */
  inflow: z.string(),
  /** Tudo o que saiu, inclusive empréstimo e lucro. */
  outflow: z.string(),
  /** Os custos da operação: o que saiu menos empréstimo e lucro. */
  costs: z.string(),
  /** Empréstimos pagos no mês. */
  debt: z.string(),
  /** Lucro distribuído no mês. */
  profit: z.string(),
  /** Receita menos tudo o que saiu: a geração de caixa. */
  result: z.string(),
  /** Lucro distribuído mais a geração de caixa. */
  profitWithCash: z.string(),
  /** As peças entregues, quando o mês veio da planilha e ela tinha. */
  deliveredPieces: z.number().int().nonnegative().nullable(),
  inflowLines: z.array(FinanceClosingLine),
  outflowLines: z.array(FinanceClosingLine),
})
export type FinanceClosingMonth = z.infer<typeof FinanceClosingMonth>

export const FinanceClosingResponse = z.object({
  months: z.array(FinanceClosingMonth),
  computedAt: z.string(),
})
export type FinanceClosingResponse = z.infer<typeof FinanceClosingResponse>
