import { z } from 'zod'

/**
 * O link do motoboy (F470). Dinheiro sempre em texto (ADR-0016).
 */

/** Um pedido marcado "Vai entregar", como o motoboy e a loja o veem. */
export const DeliveryReadyItem = z.object({
  documentId: z.string(),
  documentVersion: z.number().int(),
  /** `sale`: a venda de balcão já paga que espera motoboy (F508). */
  kind: z.enum(['quote', 'order', 'sale']),
  number: z.string().nullable(),
  customerName: z.string(),
  /** Rua, número, bairro e cidade numa linha; nulo sem endereço. */
  address: z.string().nullable(),
  district: z.string().nullable(),
  totalAmount: z.string(),
  /** A taxa de entrega, fora do total das peças (F624). */
  deliveryFee: z.string().default('0.00'),
  /** O que já entrou: pago inteiro quando é igual ao total. */
  paidAmount: z.string(),
  /** O que o motoboy cobra na rua: peças e taxa, menos o que já entrou. */
  toCollect: z.string(),
  notes: z.string().nullable(),
  markedAt: z.string(),
  source: z.enum(['staff', 'max']),
  /** A região do bairro, que o admin preencheu (F509); nulo = sem região. */
  region: z.string().nullable().default(null),
})
export type DeliveryReadyItem = z.infer<typeof DeliveryReadyItem>

export const DeliveryReadyListResponse = z.object({
  items: z.array(DeliveryReadyItem),
})
export type DeliveryReadyListResponse = z.infer<
  typeof DeliveryReadyListResponse
>

/** O que o motoboy recebe na porta, por forma, e o troco a levar (F625). */
export const AtTheDoor = z.object({
  cash: z.string(),
  pix: z.string(),
  card: z.string(),
  change: z.string().nullable(),
})
export type AtTheDoor = z.infer<typeof AtTheDoor>

export const CourierTrip = z.object({
  documentId: z.string(),
  number: z.string().nullable(),
  customerName: z.string(),
  district: z.string().nullable(),
  totalAmount: z.string(),
  dispatchedAt: z.string(),
  /** O que falta acertar com a caixa; "0.00" quando já deu baixa. */
  outstanding: z.string(),
  /** Para onde vai: o combinado ao fechar, ou o do cadastro (F625). */
  address: z.string().nullable().default(null),
  notes: z.string().nullable().default(null),
  /** O que cobrar na porta, em que forma, e o troco (F625). */
  collect: AtTheDoor.nullable().default(null),
  /** Esta ida, para o celular sem sinal; nula sem as regras (F625). */
  attemptId: z.string().nullable().default(null),
  attempt: z.number().int().default(1),
  leftAt: z.string().nullable().default(null),
  /** A hora do "Entreguei" (F508); nulo enquanto está na rua. */
  deliveredAt: z.string().nullable().default(null),
  /** O "Não consegui" (F509); nulo se não houve. */
  failedAt: z.string().nullable().default(null),
  /** A saída (rota) que ele pegou no celular (F510); nulo quando saiu sozinho. */
  runId: z.string().nullable().default(null),
  runRegion: z.string().nullable().default(null),
})
export type CourierTrip = z.infer<typeof CourierTrip>

/** A resposta do "Entreguei" (F508), do celular ou da loja. */
export const DeliveredResponse = z.object({
  number: z.string().nullable(),
  deliveredAt: z.string(),
})
export type DeliveredResponse = z.infer<typeof DeliveredResponse>

/** O "Entreguei" do celular, que pode chegar depois, sem sinal (F625). */
export const CourierOutcomeStamp = z.object({
  attemptId: z.uuid().optional(),
  /** A hora do aparelho; o servidor a segura entre a saída e agora. */
  at: z.iso.datetime({ offset: true }).optional(),
})
export type CourierOutcomeStamp = z.input<typeof CourierOutcomeStamp>

/**
 * Uma entrega do dia na tela Entregas da loja (F508): o que saiu hoje e o
 * que foi entregue hoje. Sem `deliveredAt`, está na rua.
 */
export const DeliveryDayItem = z.object({
  documentId: z.string(),
  kind: z.enum(['order', 'sale']),
  number: z.string().nullable(),
  customerName: z.string(),
  district: z.string().nullable(),
  totalAmount: z.string(),
  courierPartyId: z.string(),
  courierName: z.string(),
  dispatchedAt: z.string(),
  deliveredAt: z.string().nullable(),
  /** O que falta acertar desta entrega; zero quando acertou ou já era pago. */
  outstanding: z.string(),
  /** A região do bairro (F509); nulo = sem região. */
  region: z.string().nullable().default(null),
  /** O "Não consegui" (F509): quando, o motivo da lista e a observação. */
  failedAt: z.string().nullable().default(null),
  failedReason: z.string().nullable().default(null),
  failedNote: z.string().nullable().default(null),
  /** A saída (rota) que o motoboy pegou no celular (F510). */
  runId: z.string().nullable().default(null),
  runRegion: z.string().nullable().default(null),
  /** Em que ida está, e quando ela saiu (F625). */
  attempt: z.number().int().default(1),
  leftAt: z.string().nullable().default(null),
  /** A parte em dinheiro vivo do que falta acertar (F625). */
  cash: z.string().nullable().default(null),
})
export type DeliveryDayItem = z.infer<typeof DeliveryDayItem>

export const CourierPayMode = z.enum(['per_delivery', 'per_route', 'fixed'])
export type CourierPayMode = z.infer<typeof CourierPayMode>

/**
 * Cada motoboy no dia (F509): o dinheiro que ainda está com ele, se passou do
 * limite da loja, e quanto ganhou pela regra que o admin definiu (só para
 * mostrar; não vira título).
 */
export const DeliveryDayCourier = z.object({
  courierPartyId: z.string(),
  courierName: z.string(),
  cashOnStreet: z.string(),
  overLimit: z.boolean(),
  payMode: CourierPayMode.nullable(),
  /** Nulo quando o admin não definiu a regra. */
  earned: z.string().nullable(),
  delivered: z.number().int(),
  trips: z.number().int(),
})
export type DeliveryDayCourier = z.infer<typeof DeliveryDayCourier>

export const DeliveryDayResponse = z.object({
  items: z.array(DeliveryDayItem),
  couriers: z.array(DeliveryDayCourier).default([]),
  /** O limite de dinheiro na rua da filial; nulo = sem limite. */
  cashLimit: z.string().nullable().default(null),
})
export type DeliveryDayResponse = z.infer<typeof DeliveryDayResponse>

/** Um entregador para o "Quem é você?" do celular da loja (F510). */
export const CourierChoice = z.object({
  partyId: z.string(),
  name: z.string(),
})
export type CourierChoice = z.infer<typeof CourierChoice>

export const CourierDeviceMeResponse = z.object({
  /** Nulo no celular da loja que ainda não sabe quem está com ele (F510). */
  courierName: z.string().nullable(),
  branchName: z.string(),
  /** O limite de dinheiro na rua (F509); nulo = sem limite. */
  cashLimit: z.string().nullable().default(null),
  /** O celular DA LOJA, sem motoboy fixo (F510): pergunta "Quem é você?". */
  shared: z.boolean().default(false),
  /** Os entregadores para escolher; vazio no link de um motoboy. */
  couriers: z.array(CourierChoice).default([]),
  /** O caixa é quem lança: não há lista para pegar (F625). */
  launchedByCashier: z.boolean().default(false),
})
export type CourierDeviceMeResponse = z.infer<typeof CourierDeviceMeResponse>

export const CourierTripsResponse = z.object({
  trips: z.array(CourierTrip),
})
export type CourierTripsResponse = z.infer<typeof CourierTripsResponse>

export const CourierTakeResponse = z.object({
  number: z.string().nullable(),
  customerName: z.string(),
  toCollect: z.string(),
})
export type CourierTakeResponse = z.infer<typeof CourierTakeResponse>

/** "Sou eu": quem está com o celular da loja agora (F510). */
export const ChooseCourierRequest = z.object({
  courierPartyId: z.uuid(),
})
export type ChooseCourierRequest = z.input<typeof ChooseCourierRequest>

/**
 * "Levar esta rota" (F510): os pedidos de uma região que o celular mostrou
 * juntos, com o nome da região. Sai tudo ou nada.
 */
export const TakeRunRequest = z.object({
  documentIds: z
    .array(z.uuid())
    .min(1)
    .max(15)
    .refine((ids) => new Set(ids).size === ids.length, 'Pedido repetido.'),
  region: z.string().trim().max(40).nullable(),
})
export type TakeRunRequest = z.input<typeof TakeRunRequest>

export const TakeRunResponse = z.object({
  runId: z.string(),
  stops: z.array(CourierTakeResponse),
  /** O que cobrar na rota inteira. */
  toCollect: z.string(),
})
export type TakeRunResponse = z.infer<typeof TakeRunResponse>

/** Um link de motoboy, como o gerente o vê (o token nunca volta). */
export const CourierLinkSummary = z.object({
  id: z.string(),
  /** Nulo no celular da loja (F510); aí `courierName` é quem está com ele. */
  courierPartyId: z.string().nullable(),
  courierName: z.string().nullable(),
  /** O celular DA LOJA, sem motoboy fixo (F510). */
  shared: z.boolean().default(false),
  branchName: z.string(),
  createdAt: z.string(),
  lastSeenAt: z.string().nullable(),
  revokedAt: z.string().nullable(),
})
export type CourierLinkSummary = z.infer<typeof CourierLinkSummary>

export const CourierLinkListResponse = z.object({
  links: z.array(CourierLinkSummary),
})
export type CourierLinkListResponse = z.infer<typeof CourierLinkListResponse>

export const CreateCourierLinkRequest = z.object({
  branchId: z.uuid().optional(),
})
export type CreateCourierLinkRequest = z.input<typeof CreateCourierLinkRequest>

/** O link é mostrado UMA vez: o banco só guarda o hash. */
export const CreateCourierLinkResponse = z.object({
  link: CourierLinkSummary,
  url: z.string(),
})
export type CreateCourierLinkResponse = z.infer<
  typeof CreateCourierLinkResponse
>

// ---------------------------------------------------------------------------
// F509 — regiões, limite, taxa, pagamento do motoboy e o "Não consegui"
// ---------------------------------------------------------------------------

export const DeliveryFailReason = z.enum([
  'not-home',
  'wrong-address',
  'refused',
  'no-money',
  // Não é do cliente (F625): não cobra taxa de novo.
  'store',
  'courier',
  'other',
])
export type DeliveryFailReason = z.infer<typeof DeliveryFailReason>

export const DeliveryFailedRequest = CourierOutcomeStamp.extend({
  reason: DeliveryFailReason,
  note: z.string().trim().max(300).nullable().optional(),
})
export type DeliveryFailedRequest = z.input<typeof DeliveryFailedRequest>

export const DeliveryFailedResponse = z.object({
  number: z.string().nullable(),
  failedAt: z.string(),
})
export type DeliveryFailedResponse = z.infer<typeof DeliveryFailedResponse>

const MoneyText = z
  .string()
  .regex(/^\d{1,12}(\.\d{1,2})?$/, 'Valor em reais, com ponto: 5.00')

export const DeliverySettings = z.object({
  cashLimit: MoneyText.nullable(),
  feeEnabled: z.boolean(),
  feeAmount: MoneyText.nullable(),
  feeBelow: MoneyText.nullable(),
})
export type DeliverySettings = z.infer<typeof DeliverySettings>

export const DeliveryRegion = z.object({
  name: z.string().trim().min(1).max(40),
  isCenter: z.boolean(),
  /** Quanto o cliente paga nesta região (F624); ausente: não mexe. */
  feeAmount: MoneyText.nullable().optional(),
  /** A partir de quanto em peças a entrega sai de graça. */
  feeFreeFrom: MoneyText.nullable().optional(),
  /** Quanto a loja paga ao motoboy (F626); só para quem opera o caixa. */
  payMoto: MoneyText.nullable().optional(),
  payFoot: MoneyText.nullable().optional(),
  /** Os bairros como a tela os mostra; o servidor guarda sem acento. */
  districts: z.array(z.string().trim().min(1).max(80)).max(500),
})
export type DeliveryRegion = z.infer<typeof DeliveryRegion>

export const DeliveryDistrict = z.object({
  key: z.string(),
  label: z.string(),
  deliveries: z.number().int(),
  /** A região em que o admin pôs este bairro; nulo = sem região. */
  region: z.string().nullable(),
})
export type DeliveryDistrict = z.infer<typeof DeliveryDistrict>

export const DeliveryConfigResponse = z.object({
  branchId: z.string(),
  regions: z.array(DeliveryRegion),
  /** Os bairros que recebem entrega, do que mais recebe para o que menos. */
  districts: z.array(DeliveryDistrict),
  settings: DeliverySettings,
  /** Fora desta cidade o gerente digita a taxa (F624). */
  homeCity: z.string().nullable().default(null),
  /** Busca de troca de graça com pedido acima disto (F626). */
  exchangeFreeAbove: z.string().nullable().default(null),
})
export type DeliveryConfigResponse = z.infer<typeof DeliveryConfigResponse>

export const SaveDeliveryConfigRequest = z.object({
  regions: z.array(DeliveryRegion).max(30),
  settings: DeliverySettings,
  homeCity: z.string().trim().min(1).max(120).nullable().optional(),
  exchangeFreeAbove: MoneyText.nullable().optional(),
})
export type SaveDeliveryConfigRequest = z.input<
  typeof SaveDeliveryConfigRequest
>

export const CourierPayRule = z.object({
  courierPartyId: z.string(),
  courierName: z.string(),
  mode: CourierPayMode.nullable(),
  amount: z.string().nullable(),
})
export type CourierPayRule = z.infer<typeof CourierPayRule>

export const CourierPayRuleListResponse = z.object({
  couriers: z.array(CourierPayRule),
})
export type CourierPayRuleListResponse = z.infer<
  typeof CourierPayRuleListResponse
>

export const SaveCourierPayRuleRequest = z.object({
  /** Nulo apaga a regra. */
  rule: z.object({ mode: CourierPayMode, amount: MoneyText }).nullable(),
})
export type SaveCourierPayRuleRequest = z.input<
  typeof SaveCourierPayRuleRequest
>

/**
 * A segunda ida com as regras ligadas (F625): quem leva, e a taxa nova quando
 * o gerente digita. Sem corpo, vai com o mesmo motoboy e a taxa da tabela.
 */
export const DeliveryRetryRequest = z.object({
  courierPartyId: z.uuid().optional(),
  fee: z
    .object({ amount: MoneyText, reason: z.string().trim().min(1).max(200) })
    .optional(),
})
export type DeliveryRetryRequest = z.infer<typeof DeliveryRetryRequest>

export const SecondTripResponse = z.object({
  reason: z.string().nullable(),
  /** Nulo: falta o gerente dizer. */
  fee: z.string().nullable(),
  why: z.enum([
    'customer',
    'not-customer',
    'unknown',
    'same-trip',
    'free',
    'ask-manager',
  ]),
})
export type SecondTripResponse = z.infer<typeof SecondTripResponse>

/** "Mandar de novo" (F510): a entrega que voltou sai de novo com o mesmo motoboy. */
export const DeliveryRetryResponse = z.object({
  number: z.string().nullable(),
})
export type DeliveryRetryResponse = z.infer<typeof DeliveryRetryResponse>
