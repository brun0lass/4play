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
  /** O que já entrou: pago inteiro quando é igual ao total. */
  paidAmount: z.string(),
  /** O que o motoboy cobra na rua: o total menos o que já entrou. */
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

export const CourierTrip = z.object({
  documentId: z.string(),
  number: z.string().nullable(),
  customerName: z.string(),
  district: z.string().nullable(),
  totalAmount: z.string(),
  dispatchedAt: z.string(),
  /** O que falta acertar com a caixa; "0.00" quando já deu baixa. */
  outstanding: z.string(),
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
  'other',
])
export type DeliveryFailReason = z.infer<typeof DeliveryFailReason>

export const DeliveryFailedRequest = z.object({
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
})
export type DeliveryConfigResponse = z.infer<typeof DeliveryConfigResponse>

export const SaveDeliveryConfigRequest = z.object({
  regions: z.array(DeliveryRegion).max(30),
  settings: DeliverySettings,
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

/** "Mandar de novo" (F510): a entrega que voltou sai de novo com o mesmo motoboy. */
export const DeliveryRetryResponse = z.object({
  number: z.string().nullable(),
})
export type DeliveryRetryResponse = z.infer<typeof DeliveryRetryResponse>
