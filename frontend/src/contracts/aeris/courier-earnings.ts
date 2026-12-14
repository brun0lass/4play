import { z } from 'zod'

/**
 * O ganho do motoboy (F626), atrás da chave `fluxo-regras`. Dinheiro sempre em
 * texto (ADR-0016).
 */

const MoneyInput = z.string().regex(/^\d{1,9}(\.\d{1,2})?$/)
const Reason = z.string().trim().min(3).max(200)

export const CourierVehicle = z.enum(['motorcycle', 'foot'])
export type CourierVehicle = z.infer<typeof CourierVehicle>

export const CourierEarningKind = z.enum([
  'delivered',
  'failed',
  'cancelled',
  'exchange',
  'extra',
])
export type CourierEarningKind = z.infer<typeof CourierEarningKind>

const CourierEarningRule = z.enum(['region', 'same-stop', 'typed', 'pending'])

export const CourierEarning = z.object({
  id: z.string(),
  kind: CourierEarningKind,
  documentNumber: z.string().nullable(),
  customerName: z.string().nullable(),
  district: z.string().nullable(),
  regionName: z.string().nullable(),
  rule: CourierEarningRule,
  /** Nulo: falta o gerente dizer. */
  amount: z.string().nullable(),
  note: z.string().nullable(),
  /** Por que o gerente mudou o valor. */
  setReason: z.string().nullable(),
  /** A taxa cobrada do cliente pela busca da troca. */
  chargedAmount: z.string(),
  earnedAt: z.string(),
  version: z.number().int(),
})
export type CourierEarning = z.infer<typeof CourierEarning>

export const CourierEarningsOf = z.object({
  courierPartyId: z.string(),
  name: z.string(),
  /** Falso: fichado, recebe na folha. Nulo: ninguém disse ainda. */
  perTrip: z.boolean().nullable(),
  vehicle: CourierVehicle,
  /** O que falta pagar, sem contar as corridas que esperam valor. */
  total: z.string(),
  /** Corridas que esperam o gerente dizer o valor. */
  pending: z.number().int(),
  items: z.array(CourierEarning),
})
export type CourierEarningsOf = z.infer<typeof CourierEarningsOf>

export const CourierEarningsResponse = z.object({
  couriers: z.array(CourierEarningsOf),
})
export type CourierEarningsResponse = z.infer<typeof CourierEarningsResponse>

export const SaveCourierPayProfileRequest = z.object({
  perTrip: z.boolean(),
  vehicle: CourierVehicle,
})
export type SaveCourierPayProfileRequest = z.infer<
  typeof SaveCourierPayProfileRequest
>

export const ExtraTripQuery = z.object({
  branchId: z.uuid().optional(),
  courierPartyId: z.uuid(),
  customerPartyId: z.uuid(),
  kind: z.enum(['exchange', 'extra']),
})
export type ExtraTripQuery = z.infer<typeof ExtraTripQuery>

export const ExtraTripQuoteResponse = z.object({
  district: z.string().nullable(),
  regionName: z.string().nullable(),
  /** Nulo: o gerente diz. */
  amount: z.string().nullable(),
  charge: z.string().nullable(),
  /** O pedido de hoje que deixa a busca de graça. */
  freeWithNumber: z.string().nullable(),
  /** Outra corrida de há pouco para este cliente já paga a parada. */
  sharesStop: z.boolean(),
})
export type ExtraTripQuoteResponse = z.infer<typeof ExtraTripQuoteResponse>

export const ExtraTripRequest = ExtraTripQuery.extend({
  /** Gerado na tela: o mesmo id duas vezes é a mesma corrida. */
  id: z.uuid(),
  note: Reason,
  /** Só do gerente. Ausentes, valem os da tabela. */
  amount: MoneyInput.optional(),
  charge: MoneyInput.optional(),
})
export type ExtraTripRequest = z.infer<typeof ExtraTripRequest>

export const ExtraTripResponse = z.object({
  id: z.string(),
  amount: z.string().nullable(),
  charged: z.string(),
})
export type ExtraTripResponse = z.infer<typeof ExtraTripResponse>

export const ChangeEarningRequest = z.object({
  version: z.number().int(),
  /** Nulo tira a corrida da conta. */
  amount: MoneyInput.nullable(),
  reason: Reason,
})
export type ChangeEarningRequest = z.infer<typeof ChangeEarningRequest>

export const PayCourierRequest = z.object({
  branchId: z.uuid().optional(),
  courierPartyId: z.uuid(),
  /** O que a tela mostrou: se mudou, o pagamento é recusado. */
  expectedAmount: MoneyInput,
  expectedTrips: z.number().int().positive(),
  paymentSource: z.enum(['cash', 'other']),
  cashSessionId: z.uuid().nullable().default(null),
  /** A senha do gerente, quando quem paga é o caixa. */
  authorisationId: z.uuid().optional(),
})
export type PayCourierRequest = z.input<typeof PayCourierRequest>

export const CourierPayout = z.object({
  id: z.string(),
  courierPartyId: z.string(),
  courierName: z.string(),
  amount: z.string(),
  paymentSource: z.enum(['cash', 'other']),
  paidAt: z.string(),
  paidByName: z.string().nullable(),
  approvedByName: z.string().nullable(),
  /** Quando o gasto foi desfeito. */
  undoneAt: z.string().nullable(),
  items: z.array(CourierEarning),
})
export type CourierPayout = z.infer<typeof CourierPayout>

export const PayCourierResponse = z.object({ payout: CourierPayout })
export type PayCourierResponse = z.infer<typeof PayCourierResponse>

export const DeliveryPeriodQuery = z.object({
  branchId: z.uuid().optional(),
  /** Os dois dias entram. */
  from: z.iso.date(),
  to: z.iso.date(),
})
export type DeliveryPeriodQuery = z.infer<typeof DeliveryPeriodQuery>

export const CourierPayoutListResponse = z.object({
  payouts: z.array(CourierPayout),
})
export type CourierPayoutListResponse = z.infer<
  typeof CourierPayoutListResponse
>

export const DeliveryReportResponse = z.object({
  couriers: z.array(
    z.object({
      name: z.string(),
      trips: z.number().int(),
      earned: z.string(),
      unpaid: z.string(),
    })
  ),
  regions: z.array(
    z.object({
      /** Nulo: sem região. */
      name: z.string().nullable(),
      trips: z.number().int(),
      charged: z.string(),
      paid: z.string(),
    })
  ),
  districts: z.array(
    z.object({ name: z.string().nullable(), trips: z.number().int() })
  ),
  stages: z.array(
    z.object({
      stage: z.string(),
      orders: z.number().int(),
      minutes: z.number().int(),
    })
  ),
})
export type DeliveryReportResponse = z.infer<typeof DeliveryReportResponse>
