import { z } from 'zod'

/** O vendedor fecha o pedido (F622): o combinado com o cliente. */

export const ClosingPaymentKindSchema = z.enum([
  'pix-paid',
  'cash',
  'pix',
  'card',
  'voucher',
  'account',
])

export type ClosingPaymentKindKey = z.infer<typeof ClosingPaymentKindSchema>

/** Os nomes que a loja lê, iguais no site e no celular. */
export const CLOSING_PAYMENT_LABELS: Readonly<
  Record<ClosingPaymentKindKey, string>
> = {
  'pix-paid': 'Já pago no Pix',
  cash: 'Dinheiro',
  pix: 'Pix na hora',
  card: 'Cartão',
  voucher: 'Vale',
  account: 'Crediário',
}

const Amount = z.string().regex(/^\d{1,16}(\.\d{1,2})?$/, 'Valor inválido.')

const ClosingPaymentSchema = z.object({
  kind: ClosingPaymentKindSchema,
  amount: Amount,
})

const text = (max: number) => z.string().trim().min(1).max(max)

export const DeliveryFeeRuleSchema = z.enum([
  'none',
  'no-table',
  'region',
  'free-above',
  'same-trip',
  'typed',
  'waived',
  'pending',
])

export const ClosingFee = z
  .object({
    /** Nulo: falta o gerente dizer o valor, e o pedido não sai. */
    amount: z.string().nullable(),
    rule: DeliveryFeeRuleSchema,
    regionName: z.string().nullable(),
    reason: z.string().nullable(),
    setByName: z.string().nullable(),
    /** O pedido que paga a taxa desta saída. */
    sharedWithNumber: z.string().nullable(),
  })
  .default({
    amount: '0.00',
    rule: 'none',
    regionName: null,
    reason: null,
    setByName: null,
    sharedWithNumber: null,
  })

export type ClosingFee = z.infer<typeof ClosingFee>

export const ClosingSummary = z.object({
  mode: z.enum(['pickup', 'delivery']),
  payments: z.array(
    z.object({ kind: ClosingPaymentKindSchema, amount: z.string() })
  ),
  totalAmount: z.string(),
  dueAmount: z.string(),
  changeFor: z.string().nullable(),
  /** A taxa de entrega combinada (F624). */
  fee: ClosingFee,
  address: z
    .object({
      id: z.string().nullable(),
      street: z.string(),
      number: z.string().nullable(),
      complement: z.string().nullable(),
      district: z.string(),
      city: z.string(),
      uf: z.string(),
    })
    .nullable(),
  closedAt: z.string(),
  closedByName: z.string(),
  version: z.number().int(),
  /** O total mudou depois de fechado: precisa fechar de novo. */
  stale: z.boolean(),
})

export type ClosingSummary = z.infer<typeof ClosingSummary>

export const ClosingDraftResponse = z.object({
  documentVersion: z.number().int(),
  open: z.boolean(),
  customerIsSystem: z.boolean(),
  totalAmount: z.string(),
  /** O que falta das peças; as formas somam isto mais a taxa. */
  dueAmount: z.string(),
  closing: ClosingSummary.nullable(),
  addresses: z.array(
    z.object({
      id: z.string(),
      street: z.string(),
      number: z.string().nullable(),
      complement: z.string().nullable(),
      district: z.string().nullable(),
      city: z.string(),
      uf: z.string(),
    })
  ),
  districts: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      city: z.string(),
      uf: z.string(),
    })
  ),
})

export type ClosingDraftResponse = z.infer<typeof ClosingDraftResponse>

export const CloseOrderRequest = z.object({
  documentVersion: z.number().int(),
  /** Nulo no primeiro fechamento. */
  closingVersion: z.number().int().nullable(),
  mode: z.enum(['pickup', 'delivery']),
  payments: z.array(ClosingPaymentSchema).max(6),
  changeFor: Amount.nullable(),
  address: z
    .object({
      /** Nulo: endereço novo, que vai para o cadastro do cliente. */
      id: z.uuid().nullable(),
      street: text(200),
      number: text(20).nullable(),
      complement: text(120).nullable(),
      district: text(80),
      city: text(120),
      uf: z.string().regex(/^[A-Z]{2}$/),
    })
    .nullable(),
  /**
   * Só o gerente: o valor à mão com o motivo, zero para isentar, ou `amount`
   * nulo para voltar à tabela.
   */
  fee: z
    .object({
      amount: Amount.nullable(),
      reason: z.string().trim().max(200).nullable(),
    })
    .nullable()
    .optional(),
})

export type CloseOrderRequest = z.infer<typeof CloseOrderRequest>

/** A taxa para o endereço que está na janela (F624). */
export const DeliveryFeeQuery = z.object({
  street: z.string().trim().max(200).default(''),
  number: z.string().trim().max(20).optional(),
  district: text(80),
  city: text(120),
  /** A da tabela, mesmo que o gerente já tenha digitado outra. */
  fromTable: z.enum(['true', 'false']).optional(),
})

export type DeliveryFeeQuery = z.input<typeof DeliveryFeeQuery>

export const DeliveryFeeResponse = z.object({
  fee: ClosingFee,
  /** A partir de quanto em peças esta região não paga. */
  freeFrom: z.string().nullable(),
})

export type DeliveryFeeResponse = z.infer<typeof DeliveryFeeResponse>

export const CloseOrderResponse = z.object({ closing: ClosingSummary })

export type CloseOrderResponse = z.infer<typeof CloseOrderResponse>

/** O caixa separa (F623): todas as linhas, com a quantidade de cada uma. */
export const SeparateOrderRequest = z.object({
  documentVersion: z.number().int(),
  lines: z
    .array(
      z.object({
        lineId: z.uuid(),
        quantity: z.string().regex(/^\d{1,12}(\.\d{1,6})?$/),
      })
    )
    .min(1)
    .max(500),
})

export type SeparateOrderRequest = z.infer<typeof SeparateOrderRequest>

export const ReopenOrderQuery = z.object({
  closingVersion: z.coerce.number().int(),
})

export const DeliveryDistrictListResponse = z.object({
  districts: ClosingDraftResponse.shape.districts,
})

export type DeliveryDistrictListResponse = z.infer<
  typeof DeliveryDistrictListResponse
>

export const MergeDistrictsRequest = z.object({
  fromId: z.uuid(),
  intoId: z.uuid(),
})

export type MergeDistrictsRequest = z.infer<typeof MergeDistrictsRequest>
