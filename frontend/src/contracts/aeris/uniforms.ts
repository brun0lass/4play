import { z } from 'zod'

/**
 * A fila de produção de uniformes — F170, migração 0098, ADR-0038.
 *
 * Só existe para a conta com a chave `uniformes`: toda rota que usa este
 * contrato responde 403 `feature_not_enabled` para as outras.
 *
 * As listas abaixo repetem as de `@aeris/uniforms` — o contrato só pode
 * depender de `@aeris/domain` — e o CHECK da migração 0098. O teste de paridade
 * em `apps/api` segura as três juntas.
 *
 * Dinheiro como string (ADR-0016). Datas de despacho e de evento como
 * `AAAA-MM-DD`: são um dia, não um instante.
 */

export const UNIFORM_STAGE_VALUES = [
  'atendimento',
  'arte',
  'iniciar-impressao',
  'imprimindo',
  'impresso',
  'cortando',
  'costurando',
  'embalando',
  'pronto',
] as const

export const UNIFORM_SIZE_VALUES = [
  'PP',
  'P',
  'M',
  'G',
  'GG',
  'XG',
  'EXG',
  'ESP',
  'G1',
  'G2',
  'G3',
  'G4',
  '2',
  '4',
  '6',
  '8',
  '10',
  '12',
  '14',
  '16',
] as const

export const UNIFORM_LOGISTICS_VALUES = [
  'correios',
  'van',
  'uber',
  'retirada',
] as const

export const UNIFORM_PAYMENT_MARK_VALUES = [
  'nao',
  'sinal',
  'total',
  'cortesia',
] as const

/** As funções na produção — F171, migração 0099. */
export const UNIFORM_FUNCTION_VALUES = [
  'atendimento',
  'arte',
  'producao',
] as const

/** O andamento da arte — F171, migração 0099. */
export const UNIFORM_ART_STATUS_VALUES = [
  'aguardando',
  'criando',
  'enviada',
  'ajuste',
  'aprovada',
] as const

/** O que a linha do tempo registra além da etapa — F171, migração 0099. */
export const UNIFORM_EVENT_KIND_VALUES = [
  'ficha',
  'grade',
  'personalizados',
  'arte',
  'imagem-adicionada',
  'imagem-removida',
  'impressoras',
  'repetido',
  'link',
  'ocorrencia',
  'ocorrencia-resolvida',
] as const

export const UniformStageSchema = z.enum(UNIFORM_STAGE_VALUES)
export const UniformFunctionSchema = z.enum(UNIFORM_FUNCTION_VALUES)
export const UniformArtStatusSchema = z.enum(UNIFORM_ART_STATUS_VALUES)
export const UniformEventKindSchema = z.enum(UNIFORM_EVENT_KIND_VALUES)
export const UniformSizeSchema = z.enum(UNIFORM_SIZE_VALUES)
export const UniformLogisticsSchema = z.enum(UNIFORM_LOGISTICS_VALUES)
export const UniformPaymentMarkSchema = z.enum(UNIFORM_PAYMENT_MARK_VALUES)

const DAY = /^\d{4}-\d{2}-\d{2}$/
const Day = z.string().regex(DAY, 'Use a data no formato AAAA-MM-DD.')

/** O acabamento do tecido — "Liso", "Furadinho" (F303). */
const FabricFinish = z
  .string()
  .trim()
  .min(1, 'Dê um nome ao acabamento: "Liso".')
  .max(30, 'Use no máximo 30 caracteres.')

const isTimeZone = (value: string): boolean => {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value })
    return true
  } catch {
    return false
  }
}

const csv = <T extends z.ZodType<unknown, string>>(item: T) =>
  z
    .string()
    .optional()
    .transform((value) =>
      value === undefined || value.trim() === ''
        ? []
        : value.split(',').map((part) => part.trim())
    )
    .pipe(z.array(item).max(50))

const flag = z
  .enum(['true', 'false'])
  .optional()
  .transform((value) => value === 'true')

// ---------------------------------------------------------------------------
// Impressoras
// ---------------------------------------------------------------------------

export const UniformPrinterStatusSchema = z.enum(['active', 'archived'])

export const UniformPrinterSummary = z.object({
  id: z.string(),
  name: z.string(),
  status: UniformPrinterStatusSchema,
  /** Em quantos pedidos foi marcada — arquivar uma máquina usada é outra decisão. */
  usageCount: z.number().int(),
  version: z.number().int(),
})

export type UniformPrinterSummaryType = z.infer<typeof UniformPrinterSummary>

export const UniformPrinterListQuery = z.object({
  status: UniformPrinterStatusSchema.optional(),
})

export const UniformPrinterListResponse = z.object({
  printers: z.array(UniformPrinterSummary),
})

export type UniformPrinterListResponseType = z.infer<
  typeof UniformPrinterListResponse
>

const PrinterName = z
  .string()
  .trim()
  .min(1, 'Dê um nome à impressora.')
  .max(60, 'Use no máximo 60 caracteres.')

export const CreateUniformPrinterRequest = z.object({ name: PrinterName })

export type CreateUniformPrinterBody = z.infer<
  typeof CreateUniformPrinterRequest
>

/** Renomear e arquivar pela mesma rota: o pedido guarda o ID, não o nome. */
export const UpdateUniformPrinterRequest = z
  .object({
    name: PrinterName.optional(),
    status: UniformPrinterStatusSchema.optional(),
    version: z.number().int(),
  })
  .refine(
    (body) => body.name !== undefined || body.status !== undefined,
    'Diga o que mudar: o nome ou a situação.'
  )

export type UpdateUniformPrinterBody = z.infer<
  typeof UpdateUniformPrinterRequest
>

// ---------------------------------------------------------------------------
// A fila
// ---------------------------------------------------------------------------

export const PRODUCTION_SORTS = [
  'dispatchDate',
  'number',
  'customer',
  'total',
  'stage',
  'pieces',
  /** Quando o pedido saiu da fábrica (F462) — a ordem dos entregues. */
  'closedAt',
] as const

export const ProductionQueueQuery = z.object({
  /** Número do pedido ou nome do cliente. */
  search: z.string().trim().max(120).optional(),
  stages: csv(UniformStageSchema),
  designerUserIds: csv(z.uuid()),
  salespersonUserIds: csv(z.uuid()),
  printerIds: csv(z.uuid()),
  /**
   * Os tecidos da loja (F260); `a-definir` é o tecido em branco — o "?" da
   * planilha.
   */
  fabricIds: csv(z.union([z.uuid(), z.literal('a-definir')])),
  logistics: csv(UniformLogisticsSchema),
  paymentMarks: csv(UniformPaymentMarkSchema),
  artStatuses: csv(UniformArtStatusSchema),
  /** "Minha fila": o que as funções de quem pede têm para fazer (F171). */
  mine: flag,
  dispatchFrom: Day.optional(),
  dispatchTo: Day.optional(),
  /** Só os que passaram da data de despacho e ainda não saíram. */
  late: flag,
  /** Os rascunhos, em vez dos confirmados. */
  drafts: flag,
  /**
   * Os que já saíram da fábrica — despachados ou retirados —, em vez dos
   * abertos (F462). Vence `drafts`.
   */
  delivered: flag,
  branchId: z.uuid().optional(),
  /** Decide "hoje" para o atraso — às 22h em São Paulo já é amanhã em UTC. */
  timeZone: z
    .string()
    .trim()
    .max(64)
    .refine(isTimeZone, 'Fuso horário desconhecido.')
    .default('America/Sao_Paulo'),
  sort: z.enum(PRODUCTION_SORTS).default('dispatchDate'),
  direction: z.enum(['asc', 'desc']).default('asc'),
  page: z.coerce.number().int().min(1).default(1),
  /** Até 500: o quadro pede a fila inteira de uma vez (F171). */
  pageSize: z.coerce.number().int().min(1).max(500).default(50),
})

/** O que a tela manda: texto, como numa query string. */
export type ProductionQueueQueryInput = z.input<typeof ProductionQueueQuery>

export const ProductionPrinterRef = z.object({
  id: z.string(),
  name: z.string(),
})

/**
 * Um item do pedido de vendas, como a planilha o lê: "29 Camisa dry" (F220).
 *
 * O preço vem nulo para quem não vê dinheiro (`seesMoney`) — a quantidade e o
 * nome continuam, porque é com eles que a fábrica trabalha.
 */
export const ProductionOrderLine = z.object({
  description: z.string(),
  quantity: z.string(),
  unit: z.string(),
  unitPrice: z.string().nullable(),
  lineTotal: z.string().nullable(),
  /**
   * A linha do frete repassado (F422). Não é peça: a ficha põe e tira, e a
   * conta de peças do pedido não a soma.
   */
  freight: z.boolean().default(false),
})

export type ProductionOrderLineType = z.infer<typeof ProductionOrderLine>

/** Uma quantidade de uma peça — "100 Camisa" (F230). */
/**
 * De quem é a peça personalizada (F263): cada linha de personalizado é a sua
 * célula. `key` identifica a pessoa na peça e no tamanho (nome e número
 * normalizados); `name` vazio é o só-número.
 */
export const PieceOwnerSchema = z.object({
  key: z.string(),
  name: z.string(),
  number: z.string(),
})

export type PieceOwnerType = z.infer<typeof PieceOwnerSchema>

export const ProductionPieceCount = z.object({
  piece: z.string(),
  /** O tamanho da célula (F239). Nulo na leva antiga, que não dizia. */
  size: z.enum(UNIFORM_SIZE_VALUES).nullable().default(null),
  quantity: z.number().int(),
  /** O personalizado (F263); nulo é peça da grade. */
  person: PieceOwnerSchema.nullable().default(null),
  /**
   * A cor, como a grade escreve ("Azul royal"); vazia é sem cor (F630). Na
   * peça da grade, cada cor é uma célula; no personalizado é só para mostrar.
   */
  color: z.string().default(''),
})

export type ProductionPieceCountType = z.infer<typeof ProductionPieceCount>

/**
 * Uma leva separada do pedido — a 2, a 3, … (F230).
 *
 * A leva 1 é o restante: não vem aqui, é a etapa do próprio pedido com as
 * peças de `remainingPieces`.
 */
export const ProductionBatchSchema = z.object({
  id: z.string(),
  number: z.number().int(),
  stage: UniformStageSchema,
  stageChangedAt: z.string(),
  version: z.number().int(),
  pieces: z.array(ProductionPieceCount),
  total: z.number().int(),
  /** As impressoras em que ESTA leva imprimiu. */
  printers: z.array(ProductionPrinterRef),
})

export type ProductionBatchType = z.infer<typeof ProductionBatchSchema>

/**
 * Texto opcional do endereço. Sem `transform`: o esquema também descreve a
 * resposta, e o JSON Schema não representa transformação — o servidor grava
 * o texto em branco como nulo.
 */
const addressText = (max: number) =>
  z.string().trim().max(max).nullable().default(null)

/**
 * O local de entrega do pedido (F280): do pedido, não do cliente — o time
 * que joga fora recebe lá. O CEP vai só com os dígitos.
 *
 * Só a cidade é obrigatória: no atendimento a loja muitas vezes já sabe para
 * onde o pedido vai e ainda não sabe o endereço exato.
 */
export const DeliveryAddressSchema = z.object({
  cep: z
    .string()
    .regex(/^\d{8}$/, 'CEP com 8 números.')
    .nullable()
    .default(null),
  street: addressText(200),
  number: addressText(20),
  complement: addressText(120),
  district: addressText(120),
  city: z.string().trim().min(1, 'Diga a cidade.').max(120),
  uf: z
    .string()
    .regex(/^[A-Z]{2}$/, 'UF com duas letras.')
    .nullable()
    .default(null),
})

export type DeliveryAddressType = z.infer<typeof DeliveryAddressSchema>

/**
 * O frete do pedido (F296): quanto custa e se vai para o cliente. Repassado,
 * a tela soma ao total; o pedido de vendas não muda.
 */
export const OrderFreightSchema = z.object({
  /** Com ponto: "90.00". */
  amount: z
    .string()
    .trim()
    .regex(/^\d{1,9}(\.\d{1,2})?$/, 'Use um valor como 90 ou 90.50.')
    .refine(
      (value) => Number(value) > 0,
      'O frete precisa ser maior que zero.'
    ),
  /**
   * Repassado ao cliente: entra no total do pedido de vendas como a linha do
   * frete (F422) — no sinal, na retirada e no título do despacho.
   */
  charged: z.boolean(),
})

export type OrderFreightType = z.infer<typeof OrderFreightSchema>

export const ProductionOrderSummary = z.object({
  id: z.string(),
  number: z.number().int().nullable(),
  status: z.enum(['draft', 'confirmed', 'fulfilled', 'cancelled']),
  issuedAt: z.string(),
  /**
   * Quando o pedido saiu da fábrica — despachado ou retirado — ou foi
   * cancelado (F462). Nulo no pedido aberto.
   */
  closedAt: z.string().nullable().default(null),
  customerPartyId: z.string(),
  customerName: z.string(),
  customerCity: z.string().nullable(),
  salespersonUserId: z.string().nullable(),
  salespersonName: z.string().nullable(),
  /** Nulo para quem não vê dinheiro (F220). */
  totalAmount: z.string().nullable(),
  /**
   * O que já foi pago no pedido — o sinal de verdade (F173). Nulo para quem
   * não vê dinheiro (F220).
   */
  paidAmount: z.string().nullable(),
  designerUserId: z.string().nullable(),
  designerName: z.string().nullable(),
  dispatchDate: z.string().nullable(),
  /** O tecido da loja (F260); nulo é "a definir". */
  fabricId: z.string().nullable(),
  fabricName: z.string().nullable(),
  /** O acabamento do tecido — "Liso", "Furadinho" (F303); nulo é "não marcado". */
  fabricFinish: z.string().nullable().default(null),
  personalized: z.boolean(),
  logistics: z.array(UniformLogisticsSchema),
  eventDate: z.string().nullable(),
  eventNote: z.string().nullable(),
  /** O local de entrega (F280); nulo é "não informado". */
  deliveryAddress: DeliveryAddressSchema.nullable().default(null),
  /** O frete (F296); nulo é "sem frete" — e para quem não vê dinheiro. */
  freight: OrderFreightSchema.nullable().default(null),
  /**
   * O frete repassado já está no `totalAmount`, como a linha do frete (F422).
   * Falso no pedido de antes, em que a tela ainda soma o frete por fora.
   */
  freightInTotal: z.boolean().default(false),
  /** Anotação, não dinheiro. O sinal recebido de verdade é `paidAmount` (F173). */
  paymentMark: UniformPaymentMarkSchema,
  /** O andamento da arte (F171). */
  artStatus: UniformArtStatusSchema,
  artChangedAt: z.string().nullable(),
  /** 0 quando a arte nunca foi mexida. */
  artVersion: z.number().int(),
  artReady: z.boolean(),
  productionFileReady: z.boolean(),
  /**
   * As marcas da Planilha (F463): o PDF de impressão pronto, o mockup pronto e
   * o pedido de evento (que sobe na Planilha). Não são o "Arte no Drive" e o
   * "Arquivo do Corel" acima.
   */
  printPdf: z.boolean().default(false),
  mockup: z.boolean().default(false),
  event: z.boolean().default(false),
  gradeChecked: z.boolean(),
  notes: z.string().nullable(),
  /** 0 quando o pedido ainda não tem ficha. */
  sheetVersion: z.number().int(),
  stage: UniformStageSchema,
  stageChangedAt: z.string(),
  /** 0 quando a etapa nunca foi trocada. */
  stageVersion: z.number().int(),
  /** Grade + personalizados. */
  pieces: z.number().int(),
  /**
   * Total com o frete repassado ÷ peças, no centavo (F422). Nulo sem peça, ou
   * para quem não vê dinheiro.
   */
  ticketPerPiece: z.string().nullable(),
  /** Os itens do pedido de vendas, na ordem dele (F220). */
  lines: z.array(ProductionOrderLine),
  printers: z.array(ProductionPrinterRef),
  /** A data de despacho passou e o pedido ainda não saiu. */
  late: z.boolean(),
  /**
   * As levas separadas (F230). Vazio no pedido que nunca foi dividido. O
   * `default` deixa a tela nova ler a API de antes.
   */
  batches: z.array(ProductionBatchSchema).default([]),
  /**
   * A leva 1, o restante: o que ainda não foi separado, por peça — está na
   * `stage` do pedido. Sem levas, é a grade inteira por peça.
   */
  remainingPieces: z.array(ProductionPieceCount).default([]),
  /** Quem costura (ou costurou) cada leva, sem as canceladas (F231). */
  sewing: z
    .array(
      z.object({
        jobId: z.string(),
        seamstressId: z.string(),
        seamstressName: z.string(),
        /** 1 é o restante. */
        batchNumber: z.number().int(),
        status: z.enum(['em-andamento', 'entregue']),
        pieces: z.number().int(),
      })
    )
    .default([]),
  /** Ocorrências abertas do pedido: refazer e problemas (F234). */
  openIncidents: z.number().int().default(0),
  /**
   * A miniatura da imagem mais nova do pedido — o mock da arte, como na
   * ficha (F605). Nula sem imagem. O card do quadro mostra.
   */
  mockThumbUrl: z.string().nullable().default(null),
})

export type ProductionOrderSummaryType = z.infer<typeof ProductionOrderSummary>

/** Quantos pedidos uma pessoa tem no filtro — a carga de cada um (F171). */
export const ProductionWorkloadSchema = z.object({
  userId: z.string(),
  name: z.string(),
  as: z.enum(['designer', 'atendente']),
  count: z.number().int(),
  late: z.number().int(),
})

export type ProductionWorkloadType = z.infer<typeof ProductionWorkloadSchema>

export const ProductionQueueResponse = z.object({
  items: z.array(ProductionOrderSummary),
  total: z.number().int(),
  /** As peças do filtro inteiro, não só desta página. */
  pieces: z.number().int(),
  /** Quantos pedidos em cada etapa, no filtro inteiro (F171). */
  byStage: z.partialRecord(UniformStageSchema, z.number().int()),
  /** Só para quem gerencia a produção; vazio para os outros. */
  workload: z.array(ProductionWorkloadSchema),
  page: z.number().int(),
  pageSize: z.number().int(),
})

export type ProductionQueueResponseType = z.infer<
  typeof ProductionQueueResponse
>

// ---------------------------------------------------------------------------
// A ficha
// ---------------------------------------------------------------------------

export const GradeEntrySchema = z.object({
  /** O modelo: "Camisa e Shorts Masc". */
  block: z.string().trim().min(1, 'Dê um nome ao modelo.').max(60),
  piece: z.string().trim().min(1, 'Diga qual é a peça.').max(40),
  size: UniformSizeSchema,
  quantity: z.number().int().min(1).max(100_000),
  /** A linha na tela. A mesma peça pode estar em duas linhas. */
  position: z.number().int().min(0).max(399),
})

export type GradeEntryType = z.infer<typeof GradeEntrySchema>

export const PersonalizationSchema = z.object({
  name: z.string().trim().min(1, 'Falta o nome.').max(80),
  piece: z.string().trim().max(40),
  /** Texto: "07" não é 7. */
  number: z.string().trim().max(10),
  /** A cor da peça. Vazio é sem cor. O mesmo texto da cor da grade. */
  color: z.string().trim().max(60).default(''),
  size: UniformSizeSchema,
  quantity: z.number().int().min(1).max(100_000),
})

export type PersonalizationType = z.infer<typeof PersonalizationSchema>

export const ProductionAttachmentSummary = z.object({
  id: z.string(),
  /** Servida pela API, nunca por URL pré-assinada (ADR-0015). */
  url: z.string(),
  thumbUrl: z.string(),
  width: z.number().int(),
  height: z.number().int(),
  byteSize: z.number().int(),
  caption: z.string().nullable(),
  createdAt: z.string(),
})

export type ProductionAttachmentSummaryType = z.infer<
  typeof ProductionAttachmentSummary
>

/**
 * Uma linha da linha do tempo do pedido (F171): a troca de etapa, o que mudou
 * na ficha, na arte e nas imagens, e o comentário da equipe.
 */
export const ProductionTimelineEntrySchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('stage'),
    id: z.string(),
    from: UniformStageSchema.nullable(),
    to: UniformStageSchema,
    printers: z.array(ProductionPrinterRef),
    /** Foi para a fábrica sem a arte aprovada, por quem gerencia. */
    forced: z.boolean(),
    /** A leva que trocou de etapa; nulo é a leva 1, o restante (F230). */
    batch: z
      .object({ id: z.string(), number: z.number().int() })
      .nullable()
      .default(null),
    /** Quando a troca criou a leva: de qual saiu (1 = o restante) e o que levou. */
    split: z
      .object({
        from: z.number().int(),
        pieces: z.array(ProductionPieceCount),
      })
      .nullable()
      .default(null),
    actorName: z.string().nullable(),
    occurredAt: z.string(),
  }),
  z.object({
    type: z.literal('event'),
    id: z.string(),
    kind: UniformEventKindSchema,
    detail: z.record(z.string(), z.unknown()),
    actorName: z.string().nullable(),
    occurredAt: z.string(),
  }),
  z.object({
    type: z.literal('comment'),
    id: z.string(),
    body: z.string(),
    actorUserId: z.string(),
    actorName: z.string().nullable(),
    occurredAt: z.string(),
  }),
])

export type ProductionTimelineEntryType = z.infer<
  typeof ProductionTimelineEntrySchema
>

export const ProductionOrderResponse = z.object({
  order: ProductionOrderSummary,
  branchId: z.string(),
  grade: z.array(GradeEntrySchema),
  personalization: z.array(PersonalizationSchema),
  attachments: z.array(ProductionAttachmentSummary),
  /** Do mais novo para o mais velho. */
  timeline: z.array(ProductionTimelineEntrySchema),
  /**
   * O pedido de onde este foi repetido, e em quais máquinas ELE saiu.
   *
   * As impressoras não são copiadas para o pedido novo — isso gravaria que ele
   * saiu nelas —, são MOSTRADAS a partir daqui.
   */
  repeatedFrom: z
    .object({
      id: z.string(),
      number: z.number().int().nullable(),
      printers: z.array(ProductionPrinterRef),
    })
    .nullable(),
})

export type ProductionOrderResponseType = z.infer<
  typeof ProductionOrderResponse
>

const nullableText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .transform((value) => (value === null || value === '' ? null : value))

/**
 * O cabeçalho da ficha — a parte do ATENDIMENTO (F171).
 *
 * O designer e os checks do arquivo são da arte (`SaveArtRequest`), e as
 * impressoras da produção (`ReplacePrintersRequest`).
 */
export const UpdateProductionSheetRequest = z.object({
  /** 0 = o pedido ainda não tinha ficha. */
  version: z.number().int().min(0),
  dispatchDate: Day.nullable(),
  /** Um tecido da loja (F260); nulo é "a definir". */
  fabricId: z.uuid().nullable(),
  personalized: z.boolean(),
  logistics: z
    .array(UniformLogisticsSchema)
    .max(UNIFORM_LOGISTICS_VALUES.length)
    .refine(
      (list) => new Set(list).size === list.length,
      'Logística repetida.'
    ),
  eventDate: Day.nullable(),
  eventNote: nullableText(200),
  paymentMark: UniformPaymentMarkSchema,
  gradeChecked: z.boolean(),
  notes: nullableText(2_000),
  /** O local de entrega (F280). Ausente não mexe; nulo apaga. */
  deliveryAddress: DeliveryAddressSchema.nullable().optional(),
  /**
   * O frete (F296). Ausente não mexe; nulo apaga. Só quem vê dinheiro mexe —
   * dos outros, é ignorado.
   */
  freight: OrderFreightSchema.nullable().optional(),
  /**
   * O acabamento do tecido (F303): um dos que o tecido tem. Ausente não mexe;
   * nulo é "não marcado".
   */
  fabricFinish: FabricFinish.nullable().optional(),
})

export type UpdateProductionSheetBody = z.input<
  typeof UpdateProductionSheetRequest
>

/**
 * Só o frete da ficha (F422): o "Editar itens" do pedido mexe nele sem
 * regravar o atendimento. Nulo apaga; repassado, vira a linha do frete.
 */
export const UpdateOrderFreightRequest = z.object({
  /** A versão da ficha; 0 = o pedido ainda não tinha ficha. */
  version: z.number().int().min(0),
  freight: OrderFreightSchema.nullable(),
})

export type UpdateOrderFreightBody = z.input<typeof UpdateOrderFreightRequest>

/**
 * A peça que está na grade e não nos itens vira item do pedido (F422): o
 * manguito do #83. O servidor confere a quantidade com a grade e dá o preço
 * da tabela no tecido do pedido — quem chama diz o produto e, se quiser,
 * quantos.
 */
export const AddGradePieceRequest = z.object({
  productId: z.uuid(),
  /**
   * Quantos, quando a pessoa escolhe (o modal). Ausente: tudo o que a grade
   * tem do produto fora dos itens. No conjunto é obrigatória.
   */
  quantity: z.number().int().min(1).max(100_000).optional(),
})

export type AddGradePieceBody = z.input<typeof AddGradePieceRequest>

export const AddGradePieceResponse = z.object({
  description: z.string(),
  quantity: z.number().int(),
  unitPrice: z.string(),
})

export type AddGradePieceResponseType = z.infer<typeof AddGradePieceResponse>

/**
 * O item do pedido com a quantidade que a grade diz (F464). O sócio, 18/11:
 * "a gente mexe na grade e o item do pedido continua com o valor antigo". A
 * tela mostra a diferença e oferece um clique; o servidor conta a grade de
 * novo e só aceita a quantidade que ela dá — `quantity` é a que a pessoa viu,
 * para não acertar com uma grade que mudou no meio.
 */
export const SetGradeQuantityRequest = z.object({
  productId: z.uuid(),
  quantity: z.number().int().min(1).max(100_000),
})

export type SetGradeQuantityBody = z.input<typeof SetGradeQuantityRequest>

export const SetGradeQuantityResponse = z.object({
  description: z.string(),
  from: z.number(),
  quantity: z.number().int(),
  total: z.string(),
})

export type SetGradeQuantityResponseType = z.infer<
  typeof SetGradeQuantityResponse
>

export const ProductionSheetVersionResponse = z.object({
  version: z.number().int(),
})

export const ReplaceGradeRequest = z.object({
  version: z.number().int().min(0),
  entries: z
    .array(GradeEntrySchema)
    .max(400, 'Uma grade com mais de 400 células não é um pedido.')
    .refine(
      (entries) =>
        new Set(
          entries.map((entry) => `${String(entry.position)}|${entry.size}`)
        ).size === entries.length,
      'A mesma linha tem o mesmo tamanho duas vezes.'
    ),
})

export type ReplaceGradeBody = z.infer<typeof ReplaceGradeRequest>

export const ReplacePersonalizationRequest = z.object({
  version: z.number().int().min(0),
  rows: z.array(PersonalizationSchema).max(2_000),
})

export type ReplacePersonalizationBody = z.infer<
  typeof ReplacePersonalizationRequest
>

export const MoveStageRequest = z.object({
  /** A etapa que a tela mostrava — se mudou, a troca é recusada. */
  from: UniformStageSchema,
  to: UniformStageSchema,
  /** Obrigatório para ir a "imprimindo": em qual máquina. */
  printerIds: z.array(z.uuid()).max(20).default([]),
  /**
   * Mandar para a fábrica sem a arte aprovada (F171, F228). Só quem gerencia
   * a produção, e fica escrito na linha do tempo.
   */
  force: z.boolean().default(false),
})

export type MoveStageBody = z.input<typeof MoveStageRequest>

export const MoveStageResponse = z.object({
  stage: UniformStageSchema,
  stageVersion: z.number().int(),
  stageChangedAt: z.string(),
})

export type MoveStageResponseType = z.infer<typeof MoveStageResponse>

/**
 * Separar uma leva (F230): estas quantidades saem da leva de origem e vão,
 * como uma leva nova, para `to` — que pode ser a mesma etapa (duas
 * costureiras no mesmo pedido).
 *
 * Separar TUDO é recusado (`takes_everything`): isso é mover a leva.
 */
export const SplitBatchRequest = z.object({
  /** A leva de origem; nulo é a leva 1, o restante. */
  sourceBatchId: z.uuid().nullable(),
  /** A etapa que a tela mostrava para a origem. */
  from: UniformStageSchema,
  to: UniformStageSchema,
  pieces: z
    .array(
      z.object({
        piece: z.string().trim().max(40),
        /** O tamanho (F239). Nulo: a peça, saindo na ordem dos tamanhos. */
        size: z.enum(UNIFORM_SIZE_VALUES).nullable().default(null),
        quantity: z.number().int().min(1).max(100_000),
        /** A pessoa do personalizado (`person.key`, F263); só com o tamanho. */
        person: z.string().min(1).max(120).nullable().default(null),
        /**
         * A cor da peça da grade (F630), o texto de `color`. Com o tamanho,
         * nula ou vazia é a célula sem cor; sem o tamanho, nula é a peça em
         * todas as cores.
         */
        color: z.string().trim().max(60).nullable().default(null),
      })
    )
    .min(1, 'Escolha quantas peças vão para a leva nova.')
    // Cada personalizado é uma célula (F263): um time inteiro cabe.
    .max(500),
  printerIds: z.array(z.uuid()).max(20).default([]),
  force: z.boolean().default(false),
})

export type SplitBatchBody = z.input<typeof SplitBatchRequest>

export const BatchResponse = z.object({ batch: ProductionBatchSchema })

export type BatchResponseType = z.infer<typeof BatchResponse>

/**
 * Os pedidos de um cliente — os abertos e os que já saíram (F229).
 *
 * É o que se procura quando o cliente volta um ano depois: em qual máquina
 * saiu, quais levas, e o botão de repetir. Do mais novo para o mais velho.
 */
export const CustomerProductionHistoryResponse = z.object({
  orders: z.array(ProductionOrderSummary),
})

export type CustomerProductionHistoryResponseType = z.infer<
  typeof CustomerProductionHistoryResponse
>

export const RepeatProductionOrderRequest = z.object({
  /** Gerado na tela: o duplo clique cai no mesmo pedido em vez de criar dois. */
  id: z.uuid().optional(),
  /** Quem vende desta vez. Ausente, o mesmo do pedido original. */
  salespersonUserId: z.uuid().nullable().optional(),
})

export type RepeatProductionOrderBody = z.infer<
  typeof RepeatProductionOrderRequest
>

export const RepeatProductionOrderResponse = z.object({
  id: z.string(),
  number: z.number().int().nullable(),
})

export type RepeatProductionOrderResponseType = z.infer<
  typeof RepeatProductionOrderResponse
>

// ---------------------------------------------------------------------------
// A arte, as impressoras, o comentário (F171)
// ---------------------------------------------------------------------------

/** A parte da ARTE, na versão dela — 0 quando a arte nunca foi mexida. */
export const SaveArtRequest = z.object({
  version: z.number().int().min(0),
  status: UniformArtStatusSchema,
  designerUserId: z.uuid().nullable(),
  artReady: z.boolean(),
  productionFileReady: z.boolean(),
})

export type SaveArtBody = z.infer<typeof SaveArtRequest>

export const SaveArtResponse = z.object({
  artVersion: z.number().int(),
  artChangedAt: z.string(),
})

export type SaveArtResponseType = z.infer<typeof SaveArtResponse>

/**
 * Um clique numa marca da Planilha (F463). Só as que vierem mudam; cada uma é
 * o valor novo (marcado ou não), sem versão — a marca não esbarra na arte nem
 * na ficha. O PDF e o mockup são de quem faz a arte; o evento, de quem atende.
 */
export const SaveOrderMarksRequest = z
  .object({
    printPdf: z.boolean().optional(),
    mockup: z.boolean().optional(),
    event: z.boolean().optional(),
  })
  .refine(
    (body) =>
      body.printPdf !== undefined ||
      body.mockup !== undefined ||
      body.event !== undefined,
    { message: 'Diga qual marca mudou.' }
  )

export type SaveOrderMarksBody = z.infer<typeof SaveOrderMarksRequest>

export const OrderMarksResponse = z.object({
  printPdf: z.boolean(),
  mockup: z.boolean(),
  event: z.boolean(),
})

export type OrderMarksResponseType = z.infer<typeof OrderMarksResponse>

/**
 * O designer do pedido escolhido já no atendimento (F317): o pedido chega à
 * arte na fila de quem vai fazer. Nulo tira.
 */
export const AssignDesignerRequest = z.object({
  designerUserId: z.uuid().nullable(),
})

export type AssignDesignerBody = z.infer<typeof AssignDesignerRequest>

export const AssignDesignerResponse = z.object({
  artVersion: z.number().int(),
})

/** O conjunto inteiro de máquinas do pedido — a correção da PRODUÇÃO. */
export const ReplacePrintersRequest = z.object({
  printerIds: z.array(z.uuid()).max(20),
})

export type ReplacePrintersBody = z.infer<typeof ReplacePrintersRequest>

export const AddCommentRequest = z.object({
  body: z
    .string()
    .trim()
    .min(1, 'Escreva o comentário.')
    .max(2_000, 'Use no máximo 2.000 caracteres.'),
})

export type AddCommentBody = z.infer<typeof AddCommentRequest>

// ---------------------------------------------------------------------------
// A equipe e as funções (F171)
// ---------------------------------------------------------------------------

export const UniformMemberSummary = z.object({
  userId: z.string(),
  displayName: z.string(),
  role: z.enum([
    'owner',
    'admin',
    'manager',
    'cashier',
    'trocador',
    'salesperson',
  ]),
  functions: z.array(UniformFunctionSchema),
  /** Pode gerar o link do cliente. Sem marcação, pode. */
  clientLink: z.boolean().default(true),
})

export type UniformMemberSummaryType = z.infer<typeof UniformMemberSummary>

export const UniformMemberListResponse = z.object({
  members: z.array(UniformMemberSummary),
})

export const SetClientLinkRequest = z.object({
  enabled: z.boolean(),
})

export type SetClientLinkBody = z.infer<typeof SetClientLinkRequest>

export const ReplaceMemberFunctionsRequest = z.object({
  functions: z
    .array(UniformFunctionSchema)
    .max(UNIFORM_FUNCTION_VALUES.length)
    .refine((list) => new Set(list).size === list.length, 'Função repetida.'),
})

export type ReplaceMemberFunctionsBody = z.infer<
  typeof ReplaceMemberFunctionsRequest
>

/** Quem está olhando: é o que a tela usa para saber o que pode mexer. */
export const UniformViewerResponse = z.object({
  userId: z.string(),
  /** `uniforms.manage` efetiva — mexe em tudo sem precisar de função. */
  manages: z.boolean(),
  functions: z.array(UniformFunctionSchema),
  /**
   * Vê o valor, o pago e o preço dos itens (F220). Quem a Equipe da produção
   * pôs só na arte e/ou na fábrica não vê — a fila e a ficha mandam nulo.
   */
  seesMoney: z.boolean(),
  /** Pode gerar o link do cliente. Sem marcação, pode. */
  clientLink: z.boolean().default(true),
})

export type UniformViewerResponseType = z.infer<typeof UniformViewerResponse>

// ---------------------------------------------------------------------------
// As costureiras (F231)
// ---------------------------------------------------------------------------

/** Terceirizada trabalha por peça e gera conta a pagar; CLT é da folha. */
export const SEAMSTRESS_KIND_VALUES = ['terceirizada', 'clt'] as const

/** A costura: entregue gera a conta a pagar da terceirizada. */
export const SEWING_STATUS_VALUES = [
  'em-andamento',
  'entregue',
  'cancelada',
] as const

export const SeamstressKindSchema = z.enum(SEAMSTRESS_KIND_VALUES)
export const SewingStatusSchema = z.enum(SEWING_STATUS_VALUES)

/** Até 10 dígitos e 2 casas — `numeric(18, 2)`, sem sinal. */
const PRICE_PATTERN = /^\d{1,10}(\.\d{1,2})?$/
const PriceString = z
  .string()
  .trim()
  .regex(
    PRICE_PATTERN,
    'O preço deve ser um número com ponto, por exemplo 4.50'
  )

const PieceName = z.string().trim().min(1, 'Diga qual é a peça.').max(40)

export const SeamstressPriceSchema = z.object({
  piece: z.string(),
  /** Nulo para quem não vê dinheiro (F220). */
  unitPrice: z.string().nullable(),
})

export const SeamstressSummary = z.object({
  id: z.string(),
  name: z.string(),
  phone: z.string().nullable(),
  kind: SeamstressKindSchema,
  /** Dias depois da entrega para pagar. Nulo para CLT e para quem não vê dinheiro. */
  paymentTermDays: z.number().int().nullable(),
  notes: z.string().nullable(),
  status: z.enum(['active', 'archived']),
  version: z.number().int(),
  /** A tabela dela. Os preços vêm nulos para quem não vê dinheiro. */
  prices: z.array(SeamstressPriceSchema),
  openJobs: z.number().int(),
  openPieces: z.number().int(),
})

export type SeamstressSummaryType = z.infer<typeof SeamstressSummary>

export const SeamstressListQuery = z.object({
  status: z.enum(['active', 'archived']).optional(),
})

export const SeamstressListResponse = z.object({
  seamstresses: z.array(SeamstressSummary),
})

export type SeamstressListResponseType = z.infer<typeof SeamstressListResponse>

const seamstressFields = {
  name: z.string().trim().min(1, 'Diga o nome da costureira.').max(80),
  phone: z
    .string()
    .trim()
    .max(30)
    .nullable()
    .default(null)
    .transform((value) => (value === '' ? null : value)),
  kind: SeamstressKindSchema,
  /** Obrigatório para a terceirizada; ignorado para a CLT. */
  paymentTermDays: z.number().int().min(0).max(180).nullable().default(null),
  notes: z
    .string()
    .trim()
    .max(1000)
    .nullable()
    .default(null)
    .transform((value) => (value === '' ? null : value)),
  prices: z
    .array(z.object({ piece: PieceName, unitPrice: PriceString }))
    .max(60)
    .default([]),
}

const termRequired = (value: {
  kind: 'terceirizada' | 'clt'
  paymentTermDays: number | null
}) => value.kind === 'clt' || value.paymentTermDays !== null

const TERM_MESSAGE = {
  message: 'Diga em quantos dias a terceirizada recebe depois da entrega.',
  path: ['paymentTermDays'],
}

export const CreateSeamstressRequest = z
  .object(seamstressFields)
  .refine(termRequired, TERM_MESSAGE)

export type CreateSeamstressBody = z.input<typeof CreateSeamstressRequest>

export const UpdateSeamstressRequest = z
  .object({
    ...seamstressFields,
    version: z.number().int().positive(),
    status: z.enum(['active', 'archived']).default('active'),
  })
  .refine(termRequired, TERM_MESSAGE)

export type UpdateSeamstressBody = z.input<typeof UpdateSeamstressRequest>

export const SeamstressResponse = z.object({ seamstress: SeamstressSummary })

export const SewingPieceSchema = z.object({
  piece: z.string(),
  quantity: z.number().int(),
  /** Nulo para quem não vê dinheiro (F220). */
  unitPrice: z.string().nullable(),
})

export const SewingJobSummary = z.object({
  id: z.string(),
  salesDocumentId: z.string(),
  orderNumber: z.number().int().nullable(),
  customerName: z.string(),
  batchId: z.string().nullable(),
  /** 1 é o restante. */
  batchNumber: z.number().int(),
  seamstressId: z.string(),
  seamstressName: z.string(),
  seamstressKind: SeamstressKindSchema,
  status: SewingStatusSchema,
  notes: z.string().nullable(),
  assignedAt: z.string(),
  deliveredAt: z.string().nullable(),
  pieces: z.array(SewingPieceSchema),
  quantity: z.number().int(),
  /** Nulo para quem não vê dinheiro. */
  total: z.string().nullable(),
  /** O título a pagar da entrega, quando houve. */
  payable: z
    .object({
      id: z.string(),
      status: z.enum(['open', 'settled', 'cancelled']),
      dueAt: z.string(),
    })
    .nullable(),
  version: z.number().int(),
})

export type SewingJobSummaryType = z.infer<typeof SewingJobSummary>

export const SewingJobListQuery = z.object({
  statuses: csv(SewingStatusSchema),
})

export const SewingJobListResponse = z.object({
  jobs: z.array(SewingJobSummary),
})

export type SewingJobListResponseType = z.infer<typeof SewingJobListResponse>

const sewingPieces = z
  .array(
    z.object({
      piece: PieceName,
      quantity: z.number().int().min(1).max(100_000),
      /**
       * O preço combinado na hora. Ausente, vale a tabela dela (ou zero).
       * Ignorado para quem não vê dinheiro: vale a tabela.
       */
      unitPrice: PriceString.optional(),
    })
  )
  .min(1, 'Escolha quantas peças vão para a costureira.')
  .max(50)

/** Mandar uma leva (ou parte dela) para a costureira. */
export const CreateSewingJobRequest = z.object({
  seamstressId: z.uuid(),
  /** A leva; nulo é a leva 1, o restante. */
  batchId: z.uuid().nullable(),
  pieces: sewingPieces,
  notes: z
    .string()
    .trim()
    .max(1000)
    .nullable()
    .default(null)
    .transform((value) => (value === '' ? null : value)),
})

export type CreateSewingJobBody = z.input<typeof CreateSewingJobRequest>

export const UpdateSewingJobRequest = z.object({
  version: z.number().int().positive(),
  pieces: sewingPieces.optional(),
  notes: z
    .string()
    .trim()
    .max(1000)
    .nullable()
    .optional()
    .transform((value) => (value === '' ? null : value)),
})

export type UpdateSewingJobBody = z.input<typeof UpdateSewingJobRequest>

/** Costura entregue: quem gerencia marca, e nasce a conta a pagar. */
export const DeliverSewingJobRequest = z.object({
  version: z.number().int().positive(),
  /** O dia da entrega, `AAAA-MM-DD`. Ausente, hoje. */
  deliveredOn: Day.optional(),
})

export type DeliverSewingJobBody = z.input<typeof DeliverSewingJobRequest>

export const CancelSewingJobRequest = z.object({
  version: z.number().int().positive(),
})

export const SewingJobResponse = z.object({ job: SewingJobSummary })

export type SewingJobResponseType = z.infer<typeof SewingJobResponse>

// ---------------------------------------------------------------------------
// O link do cliente (F232)
// ---------------------------------------------------------------------------

export const INTAKE_STATUS_VALUES = [
  'aberto',
  'enviado',
  'convertido',
  'cancelado',
] as const

/** Como a tela vê: o aberto vencido é "expirado". */
export const IntakeViewSchema = z.enum([...INTAKE_STATUS_VALUES, 'expirado'])

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .default(null)
    .transform((value) => (value === '' ? null : value))

/** Uma linha que o cliente preenche: nome e número opcionais. */
export const IntakeRowSchema = z.object({
  size: UniformSizeSchema,
  quantity: z.number().int().min(1).max(100_000),
  name: optionalText(80),
  number: optionalText(10),
})

/** O cadastro do cliente novo — o mínimo para o pedido nascer com quem é. */
export const IntakeCustomerSchema = z.object({
  kind: z.enum(['person', 'company']).default('person'),
  name: z.string().trim().min(2, 'Diga o seu nome (ou o do time).').max(200),
  tradeName: optionalText(200),
  /** CPF ou CNPJ, com ou sem pontuação. Conferido no servidor. */
  document: optionalText(20),
  phone: z
    .string()
    .trim()
    .min(8, 'Diga um WhatsApp para falarmos com você.')
    .max(30),
  email: optionalText(200),
  address: z
    .object({
      cep: optionalText(9),
      street: z.string().trim().min(1, 'Diga a rua.').max(200),
      number: optionalText(20),
      complement: optionalText(120),
      district: optionalText(120),
      city: z.string().trim().min(1, 'Diga a cidade.').max(120),
      uf: z
        .string()
        .trim()
        .toUpperCase()
        .regex(/^[A-Z]{2}$/, 'A UF tem duas letras.'),
    })
    .nullable()
    .default(null),
})

export type IntakeCustomerType = z.infer<typeof IntakeCustomerSchema>

const IntakeKitPiece = z.object({
  partId: z.uuid(),
  /** O tipo de peça: uma tabela de medidas da parte. */
  sizeChartId: z.uuid(),
  size: UniformSizeSchema,
  /**
   * A cor desta peça (a 4Play, 10/11): o texto da cor da grade, "Preto e
   * Vermelho". Cada linha tem a sua, como na ficha. Nula: a `color` da peça
   * do envio, se houver (o envio de antes); senão a loja define.
   */
  color: optionalText(60),
})

/** O conjunto preenchido por partes (F300). */
export const IntakeKitSchema = z.object({
  /**
   * Os conjuntos personalizados: uma peça de cada parte, cada uma no seu tipo
   * e tamanho, com o seu nome e número — a camisa "AMANDA 22", o shorts só
   * "22". A peça sem nome nem número vai para a grade.
   */
  people: z
    .array(
      z.object({
        quantity: z.number().int().min(1).max(100_000).default(1),
        pieces: z
          .array(
            IntakeKitPiece.extend({
              name: optionalText(80),
              number: optionalText(10),
            })
          )
          .min(1)
          .max(6),
      })
    )
    .max(2_000)
    .default([]),
  /** As peças sem nome, por parte, tipo e tamanho. */
  counts: z
    .array(
      IntakeKitPiece.extend({
        quantity: z.number().int().min(1).max(100_000),
      })
    )
    .max(400)
    .default([]),
})

export type IntakeKitType = z.infer<typeof IntakeKitSchema>

/** O que o cliente envia — e o que fica gravado no link. */
export const IntakeSubmissionSchema = z.object({
  /** Obrigatório quando o link é de cliente novo; ignorado quando não. */
  customer: IntakeCustomerSchema.nullable().default(null),
  items: z
    .array(
      z.object({
        productId: z.uuid(),
        /** As linhas da peça sem partes; vazio no conjunto por partes (F300). */
        rows: z.array(IntakeRowSchema).max(2_000).default([]),
        /** As personalizações de marcar que o cliente quis nesta peça (F261). */
        options: z.array(z.uuid()).max(20).default([]),
        /**
         * A cor que o cliente escolheu (F302): o texto da cor da grade, "Azul
         * royal #1d4ed8" ou "Preto e Vermelho". Nula: a loja define.
         */
        color: optionalText(60),
        /**
         * A peça com partes (F300): os conjuntos personalizados, peça por
         * peça, e as peças sem nome.
         * Obrigatório na peça com partes; nulo na sem.
         */
        kit: IntakeKitSchema.nullable().default(null),
      })
    )
    .min(1, 'Escolha pelo menos uma peça.')
    .max(30),
  notes: optionalText(1000),
  /**
   * Para um evento: a data e o nome. O despacho fica uma semana antes (F233).
   * Nulo: sem evento, o despacho é o envio mais o prazo do link.
   */
  event: z
    .object({
      date: Day,
      name: optionalText(200),
    })
    .nullable()
    .default(null),
  /** O tecido da loja que o cliente quer (F260); nulo é "não sei, a loja ajuda". */
  fabricId: z.uuid().nullable().default(null),
  /** O acabamento do tecido (F303); nulo é "tanto faz" ou o tecido sem acabamento. */
  fabricFinish: FabricFinish.nullable().default(null),
})

export type IntakeSubmissionBody = z.input<typeof IntakeSubmissionSchema>
export type IntakeSubmissionType = z.infer<typeof IntakeSubmissionSchema>

/** Uma faixa da tabela de preço: o preço a partir desta quantidade (F258). */
export const PriceTierSchema = z.object({
  /** O tecido (F260); nulo é a peça antiga, sem tecido marcado. */
  fabricId: z.string().nullable(),
  minQuantity: z.number().int(),
  unitPrice: z.string(),
})

export type PriceTierType = z.infer<typeof PriceTierSchema>

/** A tabela de medidas como o cliente vê no link (F259). */
export const PublicSizeChartSchema = z.object({
  id: z.string(),
  name: z.string(),
  note: z.string().nullable(),
  sections: z.array(
    z.object({
      title: z.string().nullable(),
      rows: z.array(
        z.object({
          size: z.string(),
          width: z.string().nullable(),
          height: z.string().nullable(),
        })
      ),
    })
  ),
})

export type PublicSizeChartType = z.infer<typeof PublicSizeChartSchema>

/** Um tipo de personalização como o cliente vê no link (F261). */
export const PublicPersonalizationTypeSchema = z.object({
  id: z.string(),
  name: z.string(),
  kind: z.enum(['dados', 'opcao']),
  fields: z.array(z.enum(['nome', 'numero'])),
  charge: z.enum(['por-peca', 'por-pedido', 'nenhuma']),
  /** Nulo quando o link não mostra preço, ou o tipo não cobra. */
  unitPrice: z.string().nullable(),
  description: z.string().nullable(),
})

export type PublicPersonalizationTypeType = z.infer<
  typeof PublicPersonalizationTypeSchema
>

/**
 * O envio de antes, para a página vir preenchida quando o link foi reaberto.
 * Sem o cadastro: ele continua o que o cliente mandou, e CPF e endereço não
 * voltam para uma página aberta só com o link.
 */
const PublicIntakePrevious = z.object({
  items: z.array(
    z.object({
      productId: z.string(),
      rows: z.array(
        z.object({
          size: UniformSizeSchema,
          quantity: z.number().int(),
          name: z.string().nullable(),
          number: z.string().nullable(),
        })
      ),
      options: z.array(z.string()),
      color: z.string().nullable(),
      kit: z
        .object({
          people: z.array(
            z.object({
              quantity: z.number().int(),
              pieces: z.array(
                z.object({
                  partId: z.string(),
                  sizeChartId: z.string(),
                  size: UniformSizeSchema,
                  name: z.string().nullable(),
                  number: z.string().nullable(),
                  // Com default: a tela nova continua de pé sobre a API de antes.
                  color: z.string().nullable().default(null),
                })
              ),
            })
          ),
          counts: z.array(
            z.object({
              partId: z.string(),
              sizeChartId: z.string(),
              size: UniformSizeSchema,
              quantity: z.number().int(),
              color: z.string().nullable().default(null),
            })
          ),
        })
        .nullable(),
    })
  ),
  notes: z.string().nullable(),
  event: z.object({ date: z.string(), name: z.string().nullable() }).nullable(),
  fabricId: z.string().nullable(),
  fabricFinish: z.string().nullable(),
})

/** A página pública do link: o que o cliente vê. */
export const PublicIntakeResponse = z.object({
  status: IntakeViewSchema,
  /** "Olá, Maria" — o primeiro nome do cadastro, ou o que a atendente disse. */
  customerFirstName: z.string().nullable(),
  /** Cliente novo: a página pede o cadastro. */
  needsRegistration: z.boolean(),
  /** Para já vir preenchido no cadastro do cliente novo. */
  contactName: z.string().nullable().default(null),
  contactPhone: z.string().nullable(),
  contactEmail: z.string().nullable(),
  message: z.string().nullable(),
  showPrices: z.boolean(),
  products: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      /** Nulo quando a atendente escolheu não mostrar o preço. */
      unitPrice: z.string().nullable(),
      /**
       * Os tecidos em que a peça existe (F260); nulo é "qualquer um, pelo
       * mesmo preço" (a peça antiga, sem tecido marcado).
       */
      fabricIds: z.array(z.string()).nullable(),
      /**
       * As faixas da tabela: o preço a partir de cada quantidade, por tecido
       * (nulo é a variação padrão — o "não sei"). Vazio quando o preço não
       * aparece.
       */
      tiers: z.array(PriceTierSchema),
      /** As tabelas de medidas da peça (F259), em `sizeCharts`. */
      sizeChartIds: z.array(z.string()),
      /** As personalizações da peça (F261), em `personalizationTypes`. */
      personalizationTypeIds: z.array(z.string()),
      /**
       * As partes da peça (F300): "Camisa", "Shorts" — e os tipos de peça de
       * cada uma. Vazio: a peça é preenchida por linhas, como antes.
       */
      parts: z
        .array(
          z.object({
            id: z.string(),
            label: z.string(),
            options: z.array(
              z.object({ sizeChartId: z.string(), piece: z.string() })
            ),
          })
        )
        .default([]),
      /**
       * O que o cliente preenche em cada peça (F261): os campos do tipo de
       * preencher da peça; vazio quando ela não tem — a grade só por tamanho.
       */
      fields: z.array(z.enum(['nome', 'numero'])),
    })
  ),
  personalizationTypes: z.array(PublicPersonalizationTypeSchema),
  /** As tabelas de medidas das peças do link (F259). */
  sizeCharts: z.array(PublicSizeChartSchema),
  sizes: z.array(UniformSizeSchema),
  /** O prazo de produção do link, em dias depois do envio (F233). */
  leadDays: z.number().int(),
  /** Quantos dias antes do evento o pedido sai. */
  eventLeadDays: z.number().int(),
  /** Os tecidos que o link oferece (F260), com os acabamentos (F303). */
  fabrics: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      finishes: z.array(z.string()).default([]),
    })
  ),
  /** "Hoje" no fuso da loja, para a página mostrar a previsão. */
  today: z.string(),
  expiresAt: z.string(),
  submittedAt: z.string().nullable(),
  /** O link foi reaberto: o que o cliente tinha mandado, para editar. */
  // Com default: a tela nova continua de pé sobre a API de antes (rollback, deploy pela metade).
  previous: PublicIntakePrevious.nullable().default(null),
})

export type PublicIntakeResponseType = z.infer<typeof PublicIntakeResponse>

export const PublicIntakeSubmitResponse = z.object({
  status: IntakeViewSchema,
  submittedAt: z.string(),
})

/** A atendente gera o link: para um cliente já cadastrado, ou pelo nome e telefone/e-mail. */
export const CreateIntakeRequest = z
  .object({
    customerPartyId: z.uuid().nullable().default(null),
    /** O nome do cliente novo: é por ele que a loja acha o link depois. */
    contactName: optionalText(200),
    phone: optionalText(30),
    email: optionalText(200),
    showPrices: z.boolean().default(false),
    /**
     * As peças que o cliente pode escolher. Vazio: as ativas que não estão
     * descontinuadas (F258); escolhida, a descontinuada também entra.
     */
    productIds: z.array(z.uuid()).max(100).default([]),
    /** Os tecidos do link. Vazio: os que não estão descontinuados (F260). */
    fabricIds: z.array(z.uuid()).max(30).default([]),
    /** Os acabamentos que o link oferece; o tecido fora da lista oferece todos. */
    fabricFinishes: z
      .array(
        z.object({
          fabricId: z.uuid(),
          finishes: z.array(FabricFinish).min(1).max(10),
        })
      )
      .max(30)
      .default([]),
    expiresInDays: z.number().int().min(1).max(60).default(7),
    /** O prazo de produção: o despacho sem evento é o envio mais estes dias (F233). */
    leadDays: z.number().int().min(1).max(180).default(30),
    message: optionalText(500),
    /**
     * O link feito de dentro do pedido (F465): o cliente, as peças e o tecido
     * vêm do pedido, e conferir grava a grade e os nomes nele.
     */
    orderId: z.uuid().nullable().default(null),
  })
  .refine(
    (value) =>
      value.orderId !== null ||
      value.customerPartyId !== null ||
      value.phone !== null ||
      value.email !== null,
    {
      message: 'Escolha o cliente, ou diga o telefone ou o e-mail dele.',
      path: ['phone'],
    }
  )
  .refine(
    (value) =>
      value.orderId !== null ||
      value.customerPartyId !== null ||
      (value.contactName?.length ?? 0) >= 2,
    { message: 'Diga o nome do cliente.', path: ['contactName'] }
  )

export type CreateIntakeBody = z.input<typeof CreateIntakeRequest>

export const IntakeSummary = z.object({
  id: z.string(),
  /** O pedaço do endereço do link: `/pedido/<token>` na tela da loja. */
  token: z.string(),
  status: IntakeViewSchema,
  customer: z.object({ id: z.string(), name: z.string() }).nullable(),
  contactName: z.string().nullable().default(null),
  contactPhone: z.string().nullable(),
  contactEmail: z.string().nullable(),
  showPrices: z.boolean(),
  leadDays: z.number().int(),
  products: z.array(z.object({ id: z.string(), name: z.string() })),
  /** Os tecidos escolhidos; vazio é "os não descontinuados" (F260). */
  fabricIds: z.array(z.string()),
  message: z.string().nullable(),
  expiresAt: z.string(),
  createdAt: z.string(),
  createdByName: z.string().nullable(),
  submittedAt: z.string().nullable(),
  /** O nome que o cliente novo escreveu, o do cadastro ou o que a atendente disse. */
  submittedName: z.string().nullable(),
  /** Quantos conjuntos (peças de duas partes ou mais) o cliente pediu. */
  submittedSets: z.number().int().default(0),
  /** Quantas peças o cliente pediu, fora as dos conjuntos. */
  submittedPieces: z.number().int(),
  /** Quando quem atende reabriu o link para o cliente editar. */
  reopenedAt: z.string().nullable().default(null),
  order: z
    .object({ id: z.string(), number: z.number().int().nullable() })
    .nullable(),
  /** O pedido de onde o link foi feito (F465): conferir grava nele. */
  targetOrder: z
    .object({ id: z.string(), number: z.number().int().nullable() })
    .nullable()
    .default(null),
  version: z.number().int(),
})

export type IntakeSummaryType = z.infer<typeof IntakeSummary>

export const IntakeListQuery = z.object({
  statuses: csv(z.enum(INTAKE_STATUS_VALUES)),
  /** Só os links feitos de dentro deste pedido (F465). */
  orderId: z.uuid().optional(),
})

export const IntakeListResponse = z.object({ intakes: z.array(IntakeSummary) })

export const IntakeResponse = z.object({ intake: IntakeSummary })

/** O cadastro e a linha como a conferência os lê — sem transformação (resposta). */
const IntakeRowOut = z.object({
  size: UniformSizeSchema,
  quantity: z.number().int(),
  name: z.string().nullable(),
  number: z.string().nullable(),
})

const IntakeCustomerOut = z.object({
  kind: z.enum(['person', 'company']),
  name: z.string(),
  tradeName: z.string().nullable(),
  document: z.string().nullable(),
  phone: z.string(),
  email: z.string().nullable(),
  address: z
    .object({
      cep: z.string().nullable(),
      street: z.string(),
      number: z.string().nullable(),
      complement: z.string().nullable(),
      district: z.string().nullable(),
      city: z.string(),
      uf: z.string(),
    })
    .nullable(),
})

/** O que o cliente mandou, com o nome de cada peça. */
const IntakeSubmissionOut = z.object({
  customer: IntakeCustomerOut.nullable(),
  items: z.array(
    z.object({
      productId: z.string(),
      productName: z.string(),
      rows: z.array(IntakeRowOut),
      /** A cor que o cliente escolheu (F302); nula, a loja define. */
      color: z.string().nullable().default(null),
      /**
       * O conjunto por partes (F300), com os nomes das partes e das
       * peças e a cor de cada uma (10/11); nulo na peça sem partes.
       */
      kit: z
        .object({
          people: z.array(
            z.object({
              quantity: z.number().int(),
              pieces: z.array(
                z.object({
                  part: z.string(),
                  piece: z.string(),
                  size: z.string(),
                  name: z.string().nullable(),
                  number: z.string().nullable(),
                  color: z.string().nullable().default(null),
                })
              ),
            })
          ),
          counts: z.array(
            z.object({
              part: z.string(),
              piece: z.string(),
              size: z.string(),
              quantity: z.number().int(),
              color: z.string().nullable().default(null),
            })
          ),
        })
        .nullable()
        .default(null),
      /** As personalizações de marcar que o cliente quis (F261). */
      options: z.array(z.object({ id: z.string(), name: z.string() })),
    })
  ),
  notes: z.string().nullable(),
  event: z.object({ date: z.string(), name: z.string().nullable() }).nullable(),
  fabricId: z.string().nullable(),
  fabricName: z.string().nullable(),
  /** O acabamento que o cliente escolheu (F303). */
  fabricFinish: z.string().nullable().default(null),
  /** O despacho que o link calcula (F233); a atendente muda na ficha. */
  dispatchDate: z.string().nullable(),
  /** Evento com menos de uma semana: prazo curto. */
  tight: z.boolean(),
})

/** A conferência: o link, o que o cliente mandou e o que ele tinha mandado antes de editar. */
export const IntakeDetailResponse = z.object({
  intake: IntakeSummary,
  submission: IntakeSubmissionOut.nullable(),
  previous: IntakeSubmissionOut.nullable().default(null),
})

export type IntakeDetailResponseType = z.infer<typeof IntakeDetailResponse>

export const IntakeVersionRequest = z.object({
  version: z.number().int().positive(),
})

/** Reabre o link enviado: ele vale ao menos mais estes dias a partir de agora. */
export const ReopenIntakeRequest = IntakeVersionRequest.extend({
  expiresInDays: z.number().int().min(1).max(60).default(30),
})

export type ReopenIntakeBody = z.input<typeof ReopenIntakeRequest>

export const ConvertIntakeResponse = z.object({
  id: z.string(),
  number: z.number().int().nullable(),
})

// ---------------------------------------------------------------------------
// O orçamento da 4Play: o papel que a loja manda antes do link do cliente
// ---------------------------------------------------------------------------

/** Com ponto: "69.00". */
const QuoteMoney = z
  .string()
  .trim()
  .regex(/^\d{1,9}(\.\d{1,2})?$/, 'Use um valor como 90 ou 90.50.')

const QuoteFields = z.object({
  date: Day,
  /** Quantos dias o orçamento vale, a contar da data dele. */
  validDays: z
    .number()
    .int()
    .min(1, 'A validade é de pelo menos 1 dia.')
    .max(365, 'A validade é de no máximo 365 dias.')
    .default(30),
  customerName: z.string().trim().min(2, 'Diga o nome do cliente.').max(200),
  /**
   * O CPF ou o CNPJ (F604), como a pessoa digita: o servidor tira a
   * pontuação e confere os dígitos. Vazio é sem documento.
   */
  customerDocument: optionalText(20),
  customerAddress: optionalText(300),
  /** O "Cidade/Estado/CEP" do papel: uma linha só. */
  customerCity: optionalText(200),
  customerPhone: optionalText(30),
  customerEmail: optionalText(200),
  salespersonName: optionalText(120),
  project: optionalText(200),
  /** "50% + 50%". */
  paymentTerms: optionalText(200),
  paymentDate: Day.nullable().default(null),
  /** "Esta proposta inclui as seguintes condições". */
  conditions: optionalText(2000),
  otherAmount: QuoteMoney.default('0'),
  freightAmount: QuoteMoney.default('0'),
  lines: z
    .array(
      z.object({
        quantity: z.number().int().min(1).max(1_000_000),
        /** Texto livre: é escrito para o cliente, não é o nome do catálogo. */
        description: z.string().trim().min(1, 'Descreva o item.').max(300),
        /** "VÁRIOS", "P ao GG". */
        size: optionalText(40),
        unitPrice: QuoteMoney,
      })
    )
    .min(1, 'Ponha pelo menos um item.')
    .max(60),
})

export const CreateQuoteRequest = QuoteFields

export type CreateQuoteBody = z.input<typeof CreateQuoteRequest>

export const UpdateQuoteRequest = QuoteFields.extend({
  version: z.number().int().positive(),
})

export type UpdateQuoteBody = z.input<typeof UpdateQuoteRequest>

export const QuoteSummary = z.object({
  id: z.string(),
  number: z.number().int(),
  /** O pedido que o orçamento virou (F465); nulo enquanto é só papel. */
  order: z
    .object({ id: z.string(), number: z.number().int().nullable() })
    .nullable()
    .default(null),
  date: z.string(),
  validDays: z.number().int(),
  /** A data do orçamento mais os dias de validade. */
  validUntil: z.string(),
  customerName: z.string(),
  /** CPF (11 dígitos) ou CNPJ (14), sem pontuação (F604). */
  customerDocument: z.string().nullable().default(null),
  customerAddress: z.string().nullable(),
  customerCity: z.string().nullable(),
  customerPhone: z.string().nullable(),
  customerEmail: z.string().nullable(),
  salespersonName: z.string().nullable(),
  project: z.string().nullable(),
  paymentTerms: z.string().nullable(),
  paymentDate: z.string().nullable(),
  conditions: z.string().nullable(),
  lines: z.array(
    z.object({
      quantity: z.number().int(),
      description: z.string(),
      size: z.string().nullable(),
      unitPrice: z.string(),
      amount: z.string(),
    })
  ),
  subtotal: z.string(),
  otherAmount: z.string(),
  freightAmount: z.string(),
  total: z.string(),
  createdByName: z.string().nullable(),
  createdAt: z.string(),
  version: z.number().int(),
})

export type QuoteSummaryType = z.infer<typeof QuoteSummary>

export const QuoteListResponse = z.object({ quotes: z.array(QuoteSummary) })

export const QuoteResponse = z.object({ quote: QuoteSummary })

/**
 * O orçamento virou o pedido (F465): a tela cria o pedido pelo "Novo pedido"
 * já preenchido com o orçamento e diz aqui qual foi.
 */
export const LinkQuoteOrderRequest = z.object({
  version: z.number().int().positive(),
  orderId: z.uuid(),
})

export type LinkQuoteOrderBody = z.input<typeof LinkQuoteOrderRequest>

// ---------------------------------------------------------------------------
// O andamento da grade e as ocorrências (F234)
// ---------------------------------------------------------------------------

/** Os setores da fábrica, na ordem em que a peça passa (F239). */
export const FACTORY_SECTOR_VALUES = [
  'impressao',
  'corte',
  'costura',
  'embalagem',
] as const

export const INCIDENT_KIND_VALUES = ['refazer', 'problema'] as const

export const INCIDENT_SECTOR_VALUES = [
  'atendimento',
  'arte',
  'impressao',
  // A prensa entre a impressão e o corte (F278).
  'calandra',
  'corte',
  'costura',
  'embalagem',
  'expedicao',
] as const

export const INCIDENT_STATUS_VALUES = ['aberta', 'resolvida'] as const

export const FactorySectorSchema = z.enum(FACTORY_SECTOR_VALUES)
export const IncidentKindSchema = z.enum(INCIDENT_KIND_VALUES)
export const IncidentSectorSchema = z.enum(INCIDENT_SECTOR_VALUES)
export const IncidentStatusSchema = z.enum(INCIDENT_STATUS_VALUES)

/** Uma célula da leva no setor: o que tem e quantas o setor já fez (F239). */
export const SectorCellSchema = z.object({
  key: z.string(),
  piece: z.string(),
  size: z.enum(UNIFORM_SIZE_VALUES).nullable(),
  quantity: z.number().int(),
  done: z.number().int(),
  /** O personalizado, conferido nome por nome (F263); nulo é peça da grade. */
  person: PieceOwnerSchema.nullable().default(null),
  /**
   * A cor da peça (F630), como a grade escreve; vazia é sem cor. Na grade,
   * cada cor é uma célula (a chave tem a cor); no personalizado, só mostra.
   */
  color: z.string().default(''),
})

export type SectorCellType = z.infer<typeof SectorCellSchema>

/** Uma leva na tela do setor: o pedido, a grade dela e o feito (F239). */
export const SectorPartSchema = z.object({
  orderId: z.string(),
  orderNumber: z.number().int().nullable(),
  customerName: z.string(),
  dispatchDate: z.string().nullable(),
  late: z.boolean(),
  eventDate: z.string().nullable(),
  fabricName: z.string().nullable(),
  /** O acabamento do tecido (F303); nulo é "não marcado". */
  fabricFinish: z.string().nullable().default(null),
  /** Nula é a leva 1, o restante. */
  batchId: z.string().nullable(),
  batchNumber: z.number().int(),
  /** O pedido dividido em levas: mostra "leva N". */
  split: z.boolean(),
  stage: UniformStageSchema,
  stageChangedAt: z.string(),
  cells: z.array(SectorCellSchema),
  total: z.number().int(),
  done: z.number().int(),
  printers: z.array(ProductionPrinterRef),
  /** Quem costura esta leva agora (F231). */
  seamstresses: z.array(z.string()),
  /** Os nomes do pedido, para consulta: a impressão precisa deles. */
  names: z.array(
    z.object({
      name: z.string(),
      number: z.string(),
      piece: z.string(),
      size: UniformSizeSchema,
      quantity: z.number().int(),
    })
  ),
  openIncidents: z.number().int(),
  /** A posição na fila da impressão (F242); nula fora da fila. */
  queuePosition: z.number().int().nullable(),
})

export type SectorPartType = z.infer<typeof SectorPartSchema>

export const SectorResponse = z.object({
  sector: FactorySectorSchema,
  /** As etapas que são deste setor, e para onde ele manda. */
  stages: z.array(UniformStageSchema),
  nextStage: UniformStageSchema,
  parts: z.array(SectorPartSchema),
})

export type SectorResponseType = z.infer<typeof SectorResponse>

/** Marca quantas peças de cada célula da leva o setor já fez. */
export const SetSectorDoneRequest = z.object({
  batchId: z.uuid().nullable().default(null),
  cells: z
    .array(
      z.object({
        // Peça, tamanho e, no personalizado, a pessoa (F263).
        key: z.string().min(1).max(200),
        done: z.number().int().min(0).max(100_000),
      })
    )
    .min(1)
    .max(500),
})

export type SetSectorDoneBody = z.input<typeof SetSectorDoneRequest>

/**
 * Manda as feitas para a próxima etapa: separa a leva com elas, ou move a leva
 * inteira quando tudo foi feito. A impressão diz em qual máquina.
 */
export const SendSectorRequest = z.object({
  batchId: z.uuid().nullable().default(null),
  /** A etapa que a tela mostrava para a leva. */
  from: UniformStageSchema,
  printerIds: z.array(z.uuid()).max(20).default([]),
})

export type SendSectorBody = z.input<typeof SendSectorRequest>

export const SendSectorResponse = z.object({
  /** `tudo`: a leva inteira andou; `parte`: as feitas viraram uma leva nova. */
  moved: z.enum(['tudo', 'parte']),
  to: UniformStageSchema,
  pieces: z.number().int(),
  /**
   * A leva que chegou ao próximo setor (F285): a nova, quando as feitas viraram
   * leva; a mesma, quando andou inteira. Nulo é a leva 1, o restante. Serve
   * para já ligar a costureira a ela.
   */
  batchId: z.string().nullable().default(null),
})

export type SendSectorResponseType = z.infer<typeof SendSectorResponse>

export const IncidentSummary = z.object({
  id: z.string(),
  salesDocumentId: z.string(),
  orderNumber: z.number().int().nullable(),
  customerName: z.string(),
  batchId: z.string().nullable(),
  /** 1 é o restante; nulo quando a ocorrência é do pedido todo. */
  batchNumber: z.number().int().nullable(),
  kind: IncidentKindSchema,
  sector: IncidentSectorSchema,
  description: z.string(),
  lines: z.array(
    z.object({
      lineKey: z.string(),
      label: z.string(),
      quantity: z.number().int(),
    })
  ),
  /** A impressora da leva, ou as do pedido quando a ocorrência é do restante. */
  printers: z.array(ProductionPrinterRef).default([]),
  status: IncidentStatusSchema,
  resolution: z.string().nullable(),
  createdAt: z.string(),
  createdByName: z.string().nullable(),
  resolvedAt: z.string().nullable(),
  resolvedByName: z.string().nullable(),
  version: z.number().int(),
})

export type IncidentSummaryType = z.infer<typeof IncidentSummary>

export const IncidentListQuery = z.object({
  statuses: csv(IncidentStatusSchema),
  sectors: csv(IncidentSectorSchema),
})

export const IncidentListResponse = z.object({
  incidents: z.array(IncidentSummary),
})

export type IncidentListResponseType = z.infer<typeof IncidentListResponse>

export const IncidentResponse = z.object({ incident: IncidentSummary })

/** Abrir uma ocorrência: refazer (as linhas voltam) ou um problema qualquer. */
export const CreateIncidentRequest = z.object({
  kind: IncidentKindSchema,
  sector: IncidentSectorSchema,
  /** A leva (F230); nulo é o pedido, ou a leva 1. */
  batchId: z.uuid().nullable().default(null),
  description: z.string().trim().min(1, 'Diga o que aconteceu.').max(1000),
  lines: z
    .array(
      z.object({
        lineKey: z.string().min(1).max(200),
        quantity: z.number().int().min(1).max(100_000),
      })
    )
    .max(500)
    .default([]),
})

export type CreateIncidentBody = z.input<typeof CreateIncidentRequest>

export const ResolveIncidentRequest = z.object({
  version: z.number().int().positive(),
  resolution: z
    .string()
    .trim()
    .max(1000)
    .nullable()
    .default(null)
    .transform((value) => (value === '' ? null : value)),
})

export type ResolveIncidentBody = z.input<typeof ResolveIncidentRequest>

// ---------------------------------------------------------------------------
// A produção por setor (F240)
// ---------------------------------------------------------------------------

/** Os setores com estatística: o atendimento, a arte e os da fábrica. */
export const STATS_SECTOR_VALUES = [
  'atendimento',
  'arte',
  'impressao',
  'corte',
  'costura',
  'embalagem',
] as const

export const StatsSectorSchema = z.enum(STATS_SECTOR_VALUES)

export const STATS_GROUP_VALUES = ['day', 'week', 'month'] as const

const DayText = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Data no formato AAAA-MM-DD.')

export const SectorStatsQuery = z.object({
  from: DayText,
  to: DayText,
  group: z.enum(STATS_GROUP_VALUES).default('day'),
})

export type SectorStatsQueryType = z.input<typeof SectorStatsQuery>

const SectorCount = z.object({
  sector: StatsSectorSchema,
  /** As peças que saíram do setor para a frente. */
  pieces: z.number().int(),
  /** Quantas vezes (levas ou pedidos) saíram. */
  moves: z.number().int(),
})

export const SectorStatsResponse = z.object({
  from: z.string(),
  to: z.string(),
  group: z.enum(STATS_GROUP_VALUES),
  /** Um período (dia, semana ou mês) por linha, do mais velho ao mais novo; sem os vazios. */
  buckets: z.array(
    z.object({ start: z.string(), sectors: z.array(SectorCount) })
  ),
  totals: z.array(SectorCount),
  /** Por pessoa — só para quem gerencia. */
  people: z.array(
    SectorCount.extend({
      userId: z.string().nullable(),
      name: z.string().nullable(),
    })
  ),
})

export type SectorStatsResponseType = z.infer<typeof SectorStatsResponse>

// ---------------------------------------------------------------------------
// O consumo por peça e a baixa do dia (F241)
// ---------------------------------------------------------------------------

/** Quantidade de estoque: até 6 casas, com ponto, maior que zero. */
const MaterialQuantity = z
  .string()
  .trim()
  .regex(
    /^\d{1,12}(\.\d{1,6})?$/,
    'Informe uma quantidade com até 6 casas decimais, usando ponto.'
  )
  .refine(
    (value) => /[1-9]/.test(value),
    'A quantidade deve ser maior que zero.'
  )

export const MaterialRateSchema = z.object({
  variantId: z.string(),
  name: z.string(),
  unit: z.string().nullable(),
  /** De qual setor são as peças que gastam este material. */
  sector: FactorySectorSchema,
  perPiece: z.string(),
})

export type MaterialRateType = z.infer<typeof MaterialRateSchema>

export const MaterialRatesResponse = z.object({
  rates: z.array(MaterialRateSchema),
})

export const SaveMaterialRatesRequest = z.object({
  rates: z
    .array(
      z.object({
        variantId: z.uuid(),
        sector: FactorySectorSchema,
        perPiece: MaterialQuantity,
      })
    )
    .max(100),
})

export type SaveMaterialRatesBody = z.input<typeof SaveMaterialRatesRequest>

export const DayCloseRequest = z.object({
  day: DayText,
  /** A filial; sem ela, a da sessão. */
  branchId: z.uuid().optional(),
  lines: z
    .array(z.object({ variantId: z.uuid(), quantity: MaterialQuantity }))
    .min(1)
    .max(50),
  note: z
    .string()
    .trim()
    .max(500)
    .nullable()
    .default(null)
    .transform((value) => (value === '' ? null : value)),
})

export type DayCloseBody = z.input<typeof DayCloseRequest>

export const DayCloseSchema = z.object({
  id: z.string(),
  branchId: z.string(),
  branchName: z.string(),
  day: z.string(),
  lines: z.array(
    z.object({
      variantId: z.string(),
      name: z.string(),
      unit: z.string().nullable(),
      quantity: z.string(),
      movementId: z.string(),
    })
  ),
  note: z.string().nullable(),
  closedByName: z.string().nullable(),
  closedAt: z.string(),
})

export type DayCloseType = z.infer<typeof DayCloseSchema>

export const DayCloseResponse = z.object({ close: DayCloseSchema })
export const DayCloseListResponse = z.object({
  closes: z.array(DayCloseSchema),
})

// ---------------------------------------------------------------------------
// A fila da impressão (F242)
// ---------------------------------------------------------------------------

/** A fila inteira, na ordem em que vai ser impressa. */
export const SetPrintQueueRequest = z.object({
  parts: z
    .array(
      z.object({
        orderId: z.uuid(),
        batchId: z.uuid().nullable().default(null),
      })
    )
    .max(200),
})

export type SetPrintQueueBody = z.input<typeof SetPrintQueueRequest>

// ---------------------------------------------------------------------------
// Os tecidos da loja (F260)
// ---------------------------------------------------------------------------

const FabricName = z
  .string()
  .trim()
  .min(1, 'Dê um nome ao tecido: "92% poliéster 8% elastano".')
  .max(60, 'Use no máximo 60 caracteres.')

export const UniformFabricSchema = z.object({
  id: z.string(),
  name: z.string(),
  /** Fora do link por padrão; quem gera o link ainda pode marcar. */
  discontinued: z.boolean(),
  /** Quantas peças têm preço neste tecido. */
  productCount: z.number().int(),
  /** Os acabamentos do tecido — "Liso", "Furadinho" (F303). */
  finishes: z.array(z.string()).default([]),
  version: z.number().int(),
})

export type UniformFabricType = z.infer<typeof UniformFabricSchema>

export const UniformFabricListResponse = z.object({
  fabrics: z.array(UniformFabricSchema),
})

export const UniformFabricResponse = z.object({ fabric: UniformFabricSchema })

const FabricFinishes = z
  .array(FabricFinish)
  .max(10, 'No máximo 10 acabamentos.')
  .refine(
    (list) =>
      new Set(list.map((name) => name.toLocaleLowerCase('pt-BR'))).size ===
      list.length,
    'Acabamento repetido.'
  )

export const CreateUniformFabricRequest = z.object({
  name: FabricName,
  discontinued: z.boolean().default(false),
  /** Os acabamentos (F303); vazio é sem acabamento a escolher. */
  finishes: FabricFinishes.default([]),
})

export type CreateUniformFabricBody = z.input<typeof CreateUniformFabricRequest>

export const UpdateUniformFabricRequest = z.object({
  name: FabricName,
  discontinued: z.boolean(),
  /** Ausente não mexe (F303). */
  finishes: FabricFinishes.optional(),
  version: z.number().int().positive(),
})

export type UpdateUniformFabricBody = z.input<typeof UpdateUniformFabricRequest>

export const UniformVersionRequest = z.object({
  version: z.number().int().positive(),
})

/** As condições de pagamento do orçamento (0195): a lista é da loja. */
export const UniformPaymentTermSchema = z.object({
  id: z.string(),
  name: z.string(),
  /** A que já vem marcada no orçamento novo: uma só, ou nenhuma. */
  isDefault: z.boolean(),
  version: z.number().int(),
})

export type UniformPaymentTermType = z.infer<typeof UniformPaymentTermSchema>

export const UniformPaymentTermListResponse = z.object({
  terms: z.array(UniformPaymentTermSchema),
})

export const UniformPaymentTermResponse = z.object({
  term: UniformPaymentTermSchema,
})

const PaymentTermName = z
  .string()
  .trim()
  .min(1, 'Escreva a condição de pagamento.')
  .max(200, 'Use no máximo 200 caracteres.')

export const CreateUniformPaymentTermRequest = z.object({
  name: PaymentTermName,
})

export type CreateUniformPaymentTermBody = z.input<
  typeof CreateUniformPaymentTermRequest
>

export const UpdateUniformPaymentTermRequest = z.object({
  name: PaymentTermName,
  isDefault: z.boolean(),
  version: z.number().int().positive(),
})

export type UpdateUniformPaymentTermBody = z.input<
  typeof UpdateUniformPaymentTermRequest
>

// ---------------------------------------------------------------------------
// As personalizações da loja (F261)
// ---------------------------------------------------------------------------

export const PERSONALIZATION_KIND_VALUES = ['dados', 'opcao'] as const
export const PERSONALIZATION_FIELD_VALUES = ['nome', 'numero'] as const
export const PERSONALIZATION_CHARGE_VALUES = [
  'por-peca',
  'por-pedido',
  'nenhuma',
] as const

export const PersonalizationKindSchema = z.enum(PERSONALIZATION_KIND_VALUES)
export const PersonalizationFieldSchema = z.enum(PERSONALIZATION_FIELD_VALUES)
export const PersonalizationChargeSchema = z.enum(PERSONALIZATION_CHARGE_VALUES)

const Price = z
  .string()
  .trim()
  .regex(/^\d{1,9}([.,]\d{1,2})?$/, 'Use um valor como 6 ou 6,50.')
  .transform((value) => value.replace(',', '.'))

export const PersonalizationTypeSchema = z.object({
  id: z.string(),
  name: z.string(),
  kind: PersonalizationKindSchema,
  fields: z.array(PersonalizationFieldSchema),
  charge: PersonalizationChargeSchema,
  /** Nulo quando o tipo não cobra. */
  unitPrice: z.string().nullable(),
  description: z.string().nullable(),
  /** Em quantas peças o tipo vale. */
  productCount: z.number().int(),
  version: z.number().int(),
})

export type PersonalizationTypeType = z.infer<typeof PersonalizationTypeSchema>

export const PersonalizationTypeListResponse = z.object({
  types: z.array(PersonalizationTypeSchema),
})

export const PersonalizationTypeResponse = z.object({
  type: PersonalizationTypeSchema,
})

const personalizationTypeFields = {
  name: z
    .string()
    .trim()
    .min(1, 'Dê um nome: "Nome e número", "Sem o logo".')
    .max(60),
  kind: PersonalizationKindSchema,
  /** Só no tipo `dados`: o que o cliente preenche em cada peça. */
  fields: z.array(PersonalizationFieldSchema).max(2).default([]),
  charge: PersonalizationChargeSchema,
  /** Obrigatório quando cobra. */
  unitPrice: Price.nullable().default(null),
  description: z
    .string()
    .trim()
    .max(200)
    .nullable()
    .default(null)
    .transform((value) => (value === '' ? null : value)),
}

const checkPersonalizationType = (
  value: {
    kind: 'dados' | 'opcao'
    fields: readonly string[]
    charge: string
    unitPrice: string | null
  },
  context: z.RefinementCtx
): void => {
  if (value.kind === 'dados' && value.fields.length === 0) {
    context.addIssue({
      code: 'custom',
      path: ['fields'],
      message: 'Diga o que o cliente preenche: o nome, o número ou os dois.',
    })
  }
  if (value.charge !== 'nenhuma' && value.unitPrice === null) {
    context.addIssue({
      code: 'custom',
      path: ['unitPrice'],
      message: 'Diga o preço (ou escolha "não cobra no pedido").',
    })
  }
}

export const CreatePersonalizationTypeRequest = z
  .object(personalizationTypeFields)
  .superRefine(checkPersonalizationType)

export type CreatePersonalizationTypeBody = z.input<
  typeof CreatePersonalizationTypeRequest
>

export const UpdatePersonalizationTypeRequest = z
  .object({
    ...personalizationTypeFields,
    version: z.number().int().positive(),
  })
  .superRefine(checkPersonalizationType)

export type UpdatePersonalizationTypeBody = z.input<
  typeof UpdatePersonalizationTypeRequest
>

// ---------------------------------------------------------------------------
// As peças: o preço por tecido (F260), a personalização (F261), as medidas
// ---------------------------------------------------------------------------

export const PieceFabricSchema = z.object({
  fabricId: z.string(),
  fabricName: z.string(),
  /** O tecido foi apagado depois: a peça ainda tem preço nele. */
  fabricArchived: z.boolean(),
  variantId: z.string(),
  /** A faixa base é a de `minQuantity` 1. */
  tiers: z.array(
    z.object({ minQuantity: z.number().int(), unitPrice: z.string() })
  ),
  cost: z.string().nullable(),
})

/**
 * Uma parte da peça no link (F300): "Camisa", "Shorts" — e os tipos de peça
 * que ela aceita, pelas tabelas de medidas.
 */
export const PiecePartSchema = z.object({
  id: z.string(),
  label: z.string(),
  /** As tabelas de medidas da parte, na ordem do link. */
  sizeChartIds: z.array(z.string()),
})

export type PiecePartType = z.infer<typeof PiecePartSchema>

export const UniformPieceSchema = z.object({
  id: z.string(),
  name: z.string(),
  discontinued: z.boolean(),
  /** "Tem personalização?" */
  personalized: z.boolean(),
  personalizationTypeIds: z.array(z.string()),
  sizeChartIds: z.array(z.string()),
  /** As partes para o cliente escolher no link (F300). */
  parts: z.array(PiecePartSchema).default([]),
  fabrics: z.array(PieceFabricSchema),
  version: z.number().int(),
})

export type UniformPieceType = z.infer<typeof UniformPieceSchema>

export const UniformPieceListResponse = z.object({
  pieces: z.array(UniformPieceSchema),
})

export const UniformPieceResponse = z.object({ piece: UniformPieceSchema })

const PieceTier = z.object({
  minQuantity: z.number().int().min(1).max(1_000_000),
  unitPrice: Price,
})

export const SavePieceRequest = z
  .object({
    name: z.string().trim().min(1, 'Dê um nome à peça.').max(120),
    discontinued: z.boolean().default(false),
    personalized: z.boolean().default(false),
    personalizationTypeIds: z.array(z.uuid()).max(20).default([]),
    sizeChartIds: z.array(z.uuid()).max(20).default([]),
    /**
     * As partes (F300), trocadas inteiras. Ausente não mexe. Os tipos de cada
     * parte saem das tabelas da peça.
     */
    parts: z
      .array(
        z.object({
          /** A parte que já existia; ausente é uma nova. */
          id: z.uuid().optional(),
          label: z
            .string()
            .trim()
            .min(1, 'Dê um nome à parte (Camisa, Shorts…).')
            .max(30),
          sizeChartIds: z
            .array(z.uuid())
            .min(1, 'Escolha os tipos de peça da parte.')
            .max(10),
        })
      )
      .max(6)
      .optional(),
    fabrics: z
      .array(
        z.object({
          fabricId: z.uuid(),
          tiers: z.array(PieceTier).min(1, 'Diga o preço.').max(10),
          cost: Price.nullable().default(null),
        })
      )
      .min(1, 'Escolha pelo menos um tecido e diga o preço.')
      .max(30),
    /** Ausente ao criar; a versão lida ao editar. */
    version: z.number().int().positive().optional(),
  })
  .superRefine((value, context) => {
    const labels = (value.parts ?? []).map((part) =>
      part.label.trim().replace(/\s+/g, ' ').toLowerCase()
    )
    if (new Set(labels).size !== labels.length) {
      context.addIssue({
        code: 'custom',
        path: ['parts'],
        message: 'Duas partes com o mesmo nome.',
      })
    }
    const fabrics = value.fabrics.map((entry) => entry.fabricId)
    if (new Set(fabrics).size !== fabrics.length) {
      context.addIssue({
        code: 'custom',
        path: ['fabrics'],
        message: 'O mesmo tecido apareceu duas vezes.',
      })
    }
    value.fabrics.forEach((entry, index) => {
      const mins = entry.tiers.map((tier) => tier.minQuantity)
      if (mins[0] !== 1) {
        context.addIssue({
          code: 'custom',
          path: ['fabrics', index, 'tiers'],
          message: 'A primeira faixa começa em 1 peça.',
        })
      }
      if (mins.some((min, at) => at > 0 && min <= (mins[at - 1] ?? 0))) {
        context.addIssue({
          code: 'custom',
          path: ['fabrics', index, 'tiers'],
          message: 'Cada faixa começa numa quantidade maior que a anterior.',
        })
      }
    })
  })

export type SavePieceBody = z.input<typeof SavePieceRequest>

// ---------------------------------------------------------------------------
// Os rolos de tecido (F262)
// ---------------------------------------------------------------------------

export const ROLL_UNIT_VALUES = ['kg', 'm'] as const
export const RollUnitSchema = z.enum(ROLL_UNIT_VALUES)

const RollQuantity = z
  .string()
  .trim()
  .regex(/^\d{1,8}([.,]\d{1,3})?$/, 'Use um número como 20 ou 18,5.')
  .transform((value) => value.replace(',', '.'))

export const FabricRollSchema = z.object({
  id: z.string(),
  number: z.number().int(),
  fabricId: z.string(),
  fabricName: z.string(),
  color: z.string().nullable(),
  unit: RollUnitSchema,
  initialQuantity: z.string(),
  /** O que veio menos as baixas. */
  remaining: z.string(),
  cost: z.string().nullable(),
  supplier: z.string().nullable(),
  receivedOn: z.string(),
  note: z.string().nullable(),
  finishedAt: z.string().nullable(),
  /** A última baixa. */
  lastUseOn: z.string().nullable(),
  version: z.number().int(),
})

export type FabricRollType = z.infer<typeof FabricRollSchema>

export const FabricRollListQuery = z.object({
  status: z.enum(['abertos', 'acabados']).default('abertos'),
})

export const FabricRollListResponse = z.object({
  rolls: z.array(FabricRollSchema),
})

export const FabricRollResponse = z.object({ roll: FabricRollSchema })

const rollFields = {
  fabricId: z.uuid(),
  color: z
    .string()
    .trim()
    .max(60)
    .nullable()
    .default(null)
    .transform((value) => (value === '' ? null : value)),
  unit: RollUnitSchema,
  initialQuantity: RollQuantity,
  cost: Price.nullable().default(null),
  supplier: z
    .string()
    .trim()
    .max(120)
    .nullable()
    .default(null)
    .transform((value) => (value === '' ? null : value)),
  receivedOn: Day,
  note: z
    .string()
    .trim()
    .max(300)
    .nullable()
    .default(null)
    .transform((value) => (value === '' ? null : value)),
}

export const CreateFabricRollRequest = z.object({
  ...rollFields,
  /** Vários rolos iguais de uma vez (a compra de 5 rolos). */
  copies: z.number().int().min(1).max(50).default(1),
})

export type CreateFabricRollBody = z.input<typeof CreateFabricRollRequest>

export const UpdateFabricRollRequest = z.object({
  ...rollFields,
  version: z.number().int().positive(),
})

export type UpdateFabricRollBody = z.input<typeof UpdateFabricRollRequest>

/** A baixa do fim do dia: quanto saiu de cada rolo, e quais acabaram. */
export const RollDayUseRequest = z
  .object({
    day: Day,
    uses: z
      .array(
        z.object({
          rollId: z.uuid(),
          quantity: RollQuantity,
          finished: z.boolean().default(false),
        })
      )
      .min(1, 'Diga quanto saiu de pelo menos um rolo.')
      .max(200),
  })
  .refine(
    (value) =>
      new Set(value.uses.map((use) => use.rollId)).size === value.uses.length,
    'O mesmo rolo apareceu duas vezes. Some numa linha só.'
  )

export type RollDayUseBody = z.input<typeof RollDayUseRequest>

export const RollUseSchema = z.object({
  id: z.string(),
  rollId: z.string(),
  rollNumber: z.number().int(),
  fabricName: z.string(),
  unit: RollUnitSchema,
  day: z.string(),
  quantity: z.string(),
  finished: z.boolean(),
  createdByName: z.string().nullable(),
  createdAt: z.string(),
})

export type RollUseType = z.infer<typeof RollUseSchema>

export const RollUseListQuery = z.object({ day: Day })

export const RollUseListResponse = z.object({ uses: z.array(RollUseSchema) })

// ---------------------------------------------------------------------------
// A tabela de medidas (F259)
// ---------------------------------------------------------------------------

/** Centímetros: "52", "52,5" ou "52.5"; gravado com ponto. */
const Measure = z
  .string()
  .trim()
  .regex(/^\d{1,4}([.,]\d{1,2})?$/, 'Use centímetros: 52 ou 52,5.')
  .transform((value) => value.replace(',', '.'))

export const SizeChartRowSchema = z.object({
  /** O tamanho como a tabela escreve: "PP", "10", "1" (a bandeira). */
  size: z.string().trim().min(1, 'Diga o tamanho.').max(10),
  width: Measure.nullable(),
  height: Measure.nullable(),
})

export const SizeChartSectionSchema = z.object({
  /** "Infantil", "Adulto"; nulo na tabela de uma parte só. */
  title: z
    .string()
    .trim()
    .max(40)
    .nullable()
    .default(null)
    .transform((value) => (value === '' ? null : value)),
  rows: z
    .array(SizeChartRowSchema)
    .min(1, 'Ponha pelo menos um tamanho.')
    .max(30),
})

export const SizeChartSchema = PublicSizeChartSchema.extend({
  /** As peças que mostram esta tabela. */
  productIds: z.array(z.string()),
  version: z.number().int(),
})

export type SizeChartType = z.infer<typeof SizeChartSchema>

export const SizeChartListResponse = z.object({
  charts: z.array(SizeChartSchema),
})

export type SizeChartListResponseType = z.infer<typeof SizeChartListResponse>

export const SizeChartResponse = z.object({ chart: SizeChartSchema })

const sizeChartFields = {
  name: z
    .string()
    .trim()
    .min(1, 'Dê um nome à tabela: "Camiseta masculina".')
    .max(60),
  note: z
    .string()
    .trim()
    .max(300)
    .nullable()
    .default(null)
    .transform((value) => (value === '' ? null : value)),
  sections: z
    .array(SizeChartSectionSchema)
    .min(1, 'Ponha pelo menos uma parte com tamanhos.')
    .max(5),
}

export const CreateSizeChartRequest = z.object(sizeChartFields)

export type CreateSizeChartBody = z.input<typeof CreateSizeChartRequest>

export const UpdateSizeChartRequest = z.object({
  ...sizeChartFields,
  version: z.number().int().positive(),
})

export type UpdateSizeChartBody = z.input<typeof UpdateSizeChartRequest>

export const DeleteSizeChartRequest = z.object({
  version: z.number().int().positive(),
})

// ---------------------------------------------------------------------------
// O diário da ficha (F279)
// ---------------------------------------------------------------------------

/** O que a tela da ficha registra para diagnóstico. */
export const CLIENT_EVENT_KIND_VALUES = [
  'editou',
  'gravou',
  'erro-ao-gravar',
  'linha-bloqueada',
  'saiu-sem-gravar',
  'rascunho-recuperado',
  'rascunho-descartado',
] as const

export const ClientEventKindSchema = z.enum(CLIENT_EVENT_KIND_VALUES)

/** Um detalhe pequeno e plano: "status": 409, "linhas": 3, "bloco": "grade". */
const ClientEventDetail = z
  .record(
    z.string().max(40),
    z.union([z.string().max(300), z.number(), z.boolean(), z.null()])
  )
  .refine((value) => Object.keys(value).length <= 20, 'Detalhe grande demais.')

export const ClientEventInput = z.object({
  kind: ClientEventKindSchema,
  orderId: z.uuid().nullable().default(null),
  section: z.string().trim().max(40).nullable().default(null),
  detail: ClientEventDetail.default({}),
  /** A hora do navegador. */
  occurredAt: z.iso.datetime({ offset: true }),
})

export type ClientEventInputType = z.input<typeof ClientEventInput>

/** Os eventos vão em lote: a tela junta alguns segundos e manda de uma vez. */
export const RecordClientEventsRequest = z.object({
  events: z.array(ClientEventInput).min(1).max(50),
})

export type RecordClientEventsBody = z.input<typeof RecordClientEventsRequest>

export const RecordClientEventsResponse = z.object({
  accepted: z.number().int(),
})

export const ClientEventListQuery = z.object({
  orderId: z.uuid().optional(),
  userId: z.uuid().optional(),
  kinds: csv(ClientEventKindSchema),
  /** AAAA-MM-DD, no fuso da loja. */
  from: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Data no formato AAAA-MM-DD.')
    .optional(),
  limit: z.coerce.number().int().min(1).max(500).default(200),
})

export const ClientEventSummary = z.object({
  id: z.string(),
  kind: ClientEventKindSchema,
  orderId: z.string().nullable(),
  orderNumber: z.number().int().nullable(),
  customerName: z.string().nullable(),
  section: z.string().nullable(),
  detail: z.record(z.string(), z.unknown()),
  occurredAt: z.string(),
  receivedAt: z.string(),
  userId: z.string(),
  userName: z.string(),
  userAgent: z.string().nullable(),
})

export type ClientEventSummaryType = z.infer<typeof ClientEventSummary>

export const ClientEventListResponse = z.object({
  events: z.array(ClientEventSummary),
})

export type ClientEventListResponseType = z.infer<
  typeof ClientEventListResponse
>

// ---------------------------------------------------------------------------
// O link de aprovação da arte (F466)
// ---------------------------------------------------------------------------

/** "expirado" é só da leitura: o link aberto que passou da validade. */
export const ArtApprovalViewSchema = z.enum([
  'aberto',
  'aprovado',
  'ajuste',
  'cancelado',
  'expirado',
])

export type ArtApprovalView = z.infer<typeof ArtApprovalViewSchema>

export const ArtApprovalSummary = z.object({
  id: z.string(),
  /** O pedaço do endereço: `/arte/<token>` na tela da loja. */
  token: z.string(),
  status: ArtApprovalViewSchema,
  /** As imagens que o cliente vê, na ordem; a primeira é a grande. */
  attachmentIds: z.array(z.string()),
  message: z.string().nullable(),
  expiresAt: z.string(),
  respondedName: z.string().nullable(),
  respondedComment: z.string().nullable(),
  respondedAt: z.string().nullable(),
  createdByName: z.string().nullable(),
  createdAt: z.string(),
})

export type ArtApprovalSummaryType = z.infer<typeof ArtApprovalSummary>

export const ArtApprovalListResponse = z.object({
  approvals: z.array(ArtApprovalSummary),
})

export const ArtApprovalResponse = z.object({ approval: ArtApprovalSummary })

export const CreateArtApprovalRequest = z.object({
  attachmentIds: z
    .array(z.uuid())
    .min(1, 'Escolha pelo menos uma imagem da arte.')
    .max(12, 'No máximo 12 imagens.')
    .refine(
      (ids) => new Set(ids).size === ids.length,
      'A mesma imagem duas vezes.'
    ),
  message: optionalText(500),
  expiresInDays: z.number().int().min(1).max(60).default(7),
})

export type CreateArtApprovalBody = z.input<typeof CreateArtApprovalRequest>

export const PublicArtApprovalResponse = z.object({
  status: ArtApprovalViewSchema,
  orderNumber: z.number().int().nullable(),
  customerName: z.string().nullable(),
  message: z.string().nullable(),
  images: z.array(
    z.object({
      id: z.string(),
      url: z.string(),
      thumbUrl: z.string(),
      caption: z.string().nullable(),
    })
  ),
  expiresAt: z.string(),
  respondedName: z.string().nullable(),
  respondedComment: z.string().nullable(),
  respondedAt: z.string().nullable(),
})

export type PublicArtApprovalResponseType = z.infer<
  typeof PublicArtApprovalResponse
>

export const AnswerArtApprovalRequest = z
  .object({
    decision: z.enum(['aprovado', 'ajuste']),
    name: z
      .string()
      .trim()
      .min(2, 'Diga o seu nome.')
      .max(120, 'O nome tem no máximo 120 letras.'),
    comment: optionalText(2000),
  })
  .refine(
    (value) =>
      value.decision === 'aprovado' || (value.comment?.length ?? 0) >= 3,
    { message: 'Diga o que precisa mudar na arte.', path: ['comment'] }
  )

export type AnswerArtApprovalBody = z.input<typeof AnswerArtApprovalRequest>

export const ArtApprovalImageParams = z.object({
  token: z.string().min(32).max(64),
  attachmentId: z.uuid(),
  rendition: z.string(),
})

/**
 * A atividade da equipe (F467): o que cada pessoa fez na conta, lido do
 * registro de auditoria. Só quem gerencia (`uniforms.manage`) lê.
 */
const activityDay = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Data no formato AAAA-MM-DD.')

export const TeamActivityQuery = z.object({
  userId: z.uuid().optional(),
  orderId: z.uuid().optional(),
  /** As ações (`uniforms.order.stage_changed`) ou prefixos (`uniforms.order.*`); vazio = todas. */
  actions: csv(z.string().trim().min(1).max(80)),
  /** AAAA-MM-DD, inclusive, no fuso da loja. */
  from: activityDay.optional(),
  /** AAAA-MM-DD, inclusive, no fuso da loja. */
  to: activityDay.optional(),
  /** A página seguinte: o `occurredAt` do último item recebido. */
  before: z.iso.datetime({ offset: true }).optional(),
  limit: z.coerce.number().int().min(1).max(300).default(100),
})

export const TeamActivityEvent = z.object({
  id: z.string(),
  occurredAt: z.string(),
  action: z.string(),
  userId: z.string().nullable(),
  userName: z.string().nullable(),
  subjectType: z.string().nullable(),
  subjectId: z.string().nullable(),
  orderId: z.string().nullable(),
  orderNumber: z.number().int().nullable(),
  customerName: z.string().nullable(),
  /** O que a rota gravou junto (nunca senha nem token — regra do 0003). */
  data: z.record(z.string(), z.unknown()),
})

export type TeamActivityEventType = z.infer<typeof TeamActivityEvent>

export const TeamActivityResponse = z.object({
  events: z.array(TeamActivityEvent),
})

export const TeamActivitySummaryQuery = z.object({
  from: activityDay,
  to: activityDay,
})

export const TeamActivitySummaryResponse = z.object({
  from: z.string(),
  to: z.string(),
  people: z.array(
    z.object({
      userId: z.string(),
      userName: z.string(),
      /** Dias em que a pessoa apareceu no período, acessos incluídos. */
      activeDays: z.number().int().nonnegative(),
      lastAt: z.string(),
      actions: z.array(
        z.object({
          action: z.string(),
          /** O tipo do documento de venda (`order`, `sale`…); nulo nas demais. */
          kind: z.string().nullable(),
          count: z.number().int().positive(),
        })
      ),
    })
  ),
})

export type TeamActivitySummaryResponseType = z.infer<
  typeof TeamActivitySummaryResponse
>

// ---------------------------------------------------------------------------
// O que saiu da fábrica em cada mês (F595)
// ---------------------------------------------------------------------------

const productionMonth = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'O mês vem como AAAA-MM.')

export const UniformProductionMonthsQuery = z.object({
  from: productionMonth,
  to: productionMonth,
})

/**
 * Os pedidos que saíram (despachados ou retirados) em cada mês, pela data de
 * saída: quantos, quantas peças e quanto valiam (o total, com o frete
 * repassado). Só os meses com algum pedido.
 */
export const UniformProductionMonthsResponse = z.object({
  months: z.array(
    z.object({
      month: z.string(),
      orders: z.number().int().nonnegative(),
      pieces: z.number().int().nonnegative(),
      total: z.string(),
    })
  ),
})

export type UniformProductionMonthsResponseType = z.infer<
  typeof UniformProductionMonthsResponse
>
