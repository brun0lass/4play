import { z } from 'zod'

/**
 * "Troca vai vir" (F609, pedido do Swat, 30/11): o caixa anota a peça da
 * troca que chegou; o trocador marca feita depois de lançar a troca.
 */

export const ExchangeIncomingStatusSchema = z.enum([
  'waiting',
  'done',
  'cancelled',
])

export const ExchangeIncoming = z.object({
  id: z.string(),
  branchId: z.string(),
  pieceCode: z.string(),
  pieceName: z.string(),
  variantId: z.string().nullable(),
  customerName: z.string().nullable(),
  broughtBy: z.string().nullable(),
  note: z.string().nullable(),
  arrivedAt: z.string(),
  status: ExchangeIncomingStatusSchema,
  createdByName: z.string().nullable(),
  doneAt: z.string().nullable(),
  doneByName: z.string().nullable(),
  cancelledReason: z.string().nullable(),
  version: z.number().int(),
})

export type ExchangeIncoming = z.infer<typeof ExchangeIncoming>

export const ExchangeIncomingListQuery = z.object({
  branchId: z.string().optional(),
  status: z.enum(['waiting', 'done']).default('waiting'),
})

export type ExchangeIncomingListQuery = z.infer<
  typeof ExchangeIncomingListQuery
>

export const ExchangeIncomingListResponse = z.object({
  items: z.array(ExchangeIncoming),
  /** Quantas esperam na filial, para a aba e o menu. */
  waitingCount: z.number().int(),
})

export type ExchangeIncomingListResponse = z.infer<
  typeof ExchangeIncomingListResponse
>

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .default(null)
    .transform((value) => (value === '' ? null : value))

export const CreateExchangeIncomingRequest = z.object({
  branchId: z.string().optional(),
  pieceCode: z.string().trim().min(1, 'Informe o código da peça.').max(40),
  /** Em branco, vem do cadastro pelo código. */
  pieceName: optionalText(160),
  customerName: optionalText(120),
  broughtBy: optionalText(80),
  note: optionalText(300),
  /** O dia e a hora em que a peça chegou; em branco, agora. */
  arrivedAt: z.iso.datetime({ offset: true }).optional(),
})

export type CreateExchangeIncomingRequest = z.input<
  typeof CreateExchangeIncomingRequest
>

export const CloseExchangeIncomingRequest = z.object({
  version: z.number().int().positive(),
  /** Só ao desmarcar uma anotação errada. */
  reason: optionalText(200),
})

export type CloseExchangeIncomingRequest = z.input<
  typeof CloseExchangeIncomingRequest
>

export const ExchangeIncomingResponse = z.object({ item: ExchangeIncoming })

export type ExchangeIncomingResponse = z.infer<typeof ExchangeIncomingResponse>
