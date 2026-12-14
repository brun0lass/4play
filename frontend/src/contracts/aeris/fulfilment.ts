import { z } from 'zod'

import { ClosingSummary } from './closing.ts'

/**
 * A etapa do pedido e a tela "Pedidos de hoje" (F621, ADR-0056).
 */

export const FulfilmentStageSchema = z.enum([
  'quote',
  'closed',
  'separated',
  'waiting_pickup',
  'with_courier',
  'returned',
  'picked_up',
  'delivered',
  'settled',
  'cancelled',
  'expired',
])

export type FulfilmentStageKey = z.infer<typeof FulfilmentStageSchema>

/** Os nomes que a loja lê, iguais no site e no celular. */
export const FULFILMENT_STAGE_LABELS: Readonly<
  Record<FulfilmentStageKey, string>
> = {
  quote: 'Orçamento',
  closed: 'Fechado',
  separated: 'Separado',
  waiting_pickup: 'Esperando retirada',
  with_courier: 'Com o motoboy',
  returned: 'Voltou',
  picked_up: 'Retirado',
  delivered: 'Entregue',
  settled: 'Acertado',
  cancelled: 'Cancelado',
  expired: 'Vencido',
}

/** As colunas do quadro, na ordem do caminho. */
export const FULFILMENT_COLUMNS: readonly {
  readonly key: string
  readonly label: string
  readonly stages: readonly FulfilmentStageKey[]
}[] = [
  { key: 'quote', label: 'Orçamento', stages: ['quote'] },
  { key: 'closed', label: 'Fechado', stages: ['closed'] },
  { key: 'separated', label: 'Separado', stages: ['separated'] },
  {
    key: 'waiting_pickup',
    label: 'Esperando retirada',
    stages: ['waiting_pickup'],
  },
  { key: 'with_courier', label: 'Com o motoboy', stages: ['with_courier'] },
  { key: 'returned', label: 'Voltou', stages: ['returned'] },
  {
    key: 'done',
    label: 'Encerrados hoje',
    stages: ['picked_up', 'delivered', 'settled'],
  },
]

export const FulfilmentCard = z.object({
  documentId: z.string(),
  /** O orçamento de onde veio; igual a `documentId` quando nasceu direto. */
  originDocumentId: z.string(),
  kind: z.enum(['quote', 'order', 'sale']),
  number: z.string().nullable(),
  customerName: z.string(),
  totalAmount: z.string(),
  salespersonName: z.string().nullable(),
  courierPartyId: z.string().nullable(),
  courierName: z.string().nullable(),
  mode: z.enum(['pickup', 'delivery']).nullable(),
  stage: FulfilmentStageSchema,
  stageAt: z.string(),
})

export type FulfilmentCard = z.infer<typeof FulfilmentCard>

export const FulfilmentBoardQuery = z.object({
  /** Só os meus. Quem só vende recebe os dele de qualquer jeito. */
  mine: z.enum(['true', 'false']).optional(),
  courierPartyId: z.uuid().optional(),
  mode: z.enum(['pickup', 'delivery', 'undecided']).optional(),
})

export type FulfilmentBoardQuery = z.infer<typeof FulfilmentBoardQuery>

export const FulfilmentBoardResponse = z.object({
  items: z.array(FulfilmentCard),
  /** Quantos há em cada etapa, mesmo quando a lista vem cortada. */
  totals: z.array(
    z.object({ stage: FulfilmentStageSchema, total: z.number().int() })
  ),
  /** Falso para quem só enxerga os próprios pedidos. */
  seesAll: z.boolean(),
})

export type FulfilmentBoardResponse = z.infer<typeof FulfilmentBoardResponse>

export const FulfilmentTimelineResponse = z.object({
  order: FulfilmentCard,
  /** O combinado ao fechar (F622). */
  closing: ClosingSummary.nullable().default(null),
  events: z.array(
    z.object({
      from: FulfilmentStageSchema.nullable(),
      to: FulfilmentStageSchema,
      at: z.string(),
      actorName: z.string().nullable(),
      source: z.enum(['staff', 'courier', 'system', 'initial-load']),
    })
  ),
})

export type FulfilmentTimelineResponse = z.infer<
  typeof FulfilmentTimelineResponse
>
